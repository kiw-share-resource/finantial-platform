import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import type { ExtractedHolding, ExtractedCash } from '@/types'

export async function GET() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const holdings = await db.holding.findMany({
    where: { userId: session.user.id },
    include: { platform: true },
    orderBy: { assetType: 'asc' },
  })

  return NextResponse.json(holdings)
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const {
    platformId,
    accountId,
    holdings,
    cashBalances,
  }: {
    platformId: string
    accountId?: string
    holdings: ExtractedHolding[]
    cashBalances: ExtractedCash[]
  } = body

  if (!platformId) {
    return NextResponse.json(
      { error: 'Missing required field: platformId' },
      { status: 400 }
    )
  }

  if (accountId) {
    const owned = await db.account.findFirst({
      where: { id: accountId, userId: session.user.id, platformId },
      select: { id: true },
    })
    if (!owned) {
      return NextResponse.json(
        { error: 'accountId does not match platform or user' },
        { status: 400 }
      )
    }
  }

  const upsertedHoldings = []

  try {
  // Process each holding: upsert Asset then upsert Holding
  for (const h of holdings ?? []) {
    // Upsert Asset by symbol
    await db.asset.upsert({
      where: { symbol: h.ticker },
      update: { name: h.assetName, type: h.assetType, currency: h.currency },
      create: {
        symbol: h.ticker,
        name: h.assetName,
        type: h.assetType,
        currency: h.currency,
      },
    })

    // Upsert Holding by compound unique (userId, platformId, assetSymbol)
    const holding = await db.holding.upsert({
      where: {
        userId_platformId_assetSymbol: {
          userId: session.user.id,
          platformId,
          assetSymbol: h.ticker,
        },
      },
      update: {
        quantity: h.quantity,
        costBasis: h.costBasis,
        assetName: h.assetName,
        assetType: h.assetType,
        currency: h.currency,
        ...(accountId && { accountId }),
      },
      create: {
        userId: session.user.id,
        platformId,
        ...(accountId && { accountId }),
        assetSymbol: h.ticker,
        assetName: h.assetName,
        quantity: h.quantity,
        costBasis: h.costBasis,
        currency: h.currency,
        assetType: h.assetType,
      },
      include: { platform: true },
    })

    upsertedHoldings.push(holding)
  }

  // Process each cash balance: find or create Account (type 'cash'), update balance
  for (const cash of cashBalances ?? []) {
    const accountName = cash.label || `Cash ${cash.currency}`

    const existing = await db.account.findFirst({
      where: {
        userId: session.user.id,
        platformId,
        type: 'cash',
        name: accountName,
      },
    })

    if (existing) {
      await db.account.update({
        where: { id: existing.id },
        data: { balance: cash.amount, lastUpdated: new Date() },
      })
    } else {
      await db.account.create({
        data: {
          userId: session.user.id,
          platformId,
          name: accountName,
          type: 'cash',
          balance: cash.amount,
          currency: cash.currency,
        },
      })
    }
  }

  return NextResponse.json(
    { holdings: upsertedHoldings, count: upsertedHoldings.length },
    { status: 201 }
  )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save holdings'
    console.error('[POST /api/holdings]', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
