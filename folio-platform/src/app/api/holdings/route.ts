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
    holdings,
    cashBalances,
  }: {
    platformId: string
    holdings: ExtractedHolding[]
    cashBalances: ExtractedCash[]
  } = body

  if (!platformId) {
    return NextResponse.json(
      { error: 'Missing required field: platformId' },
      { status: 400 }
    )
  }

  const upsertedHoldings = []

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
      },
      create: {
        userId: session.user.id,
        platformId,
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
        currency: cash.currency,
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
}
