import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { createFingerprint } from '@/lib/dedup'
import { logActivity } from '@/lib/activity'
import type { ExtractedTransaction } from '@/types'

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const accountId = searchParams.get('accountId')

  // Per-account: require ownership check, cap at 50 recent.
  if (accountId) {
    const account = await db.account.findUnique({
      where: { id: accountId },
      select: { userId: true },
    })

    if (!account || account.userId !== session.user.id) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 })
    }

    const transactions = await db.transaction.findMany({
      where: { accountId },
      orderBy: { date: 'desc' },
      take: 50,
    })

    return NextResponse.json(transactions)
  }

  // No accountId: return all transactions across the user's accounts with
  // account + platform context attached so dashboard widgets can filter/group.
  const transactions = await db.transaction.findMany({
    where: { account: { userId: session.user.id } },
    orderBy: { date: 'desc' },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          type: true,
          currency: true,
          platform: { select: { id: true, name: true, brandColor: true, type: true } },
        },
      },
    },
  })

  return NextResponse.json(transactions)
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const {
    accountId,
    transactions,
    metadata,
  }: {
    accountId: string
    transactions: ExtractedTransaction[]
    metadata?: {
      dueDate?: string
      minPayment?: number
      creditLimit?: number
    }
  } = body

  if (!accountId) {
    return NextResponse.json({ error: 'Missing required field: accountId' }, { status: 400 })
  }

  if (!Array.isArray(transactions) || transactions.length === 0) {
    return NextResponse.json({ error: 'Missing or empty transactions array' }, { status: 400 })
  }

  // Verify account ownership
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: { userId: true, currency: true, initialBalance: true },
  })

  if (!account || account.userId !== session.user.id) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  }

  // Create transactions with fingerprints
  const created = await db.$transaction(
    transactions.map((t) =>
      db.transaction.create({
        data: {
          accountId,
          date: new Date(t.date),
          description: t.description,
          amount: t.amount,
          currency: t.currency ?? account.currency,
          foreignAmount: t.foreignAmount ?? null,
          foreignCurrency: t.foreignCurrency ?? null,
          fxRate: t.fxRate ?? null,
          fxFee: t.fxFee ?? null,
          category: t.category ?? null,
          fingerprint: createFingerprint(t.date, t.amount, t.description, accountId),
          source: 'scan',
        },
      })
    )
  )

  // Recalculate account balance — initialBalance + sum of all transactions
  const aggregate = await db.transaction.aggregate({
    where: { accountId },
    _sum: { amount: true },
  })

  const newBalance = (account.initialBalance ?? 0) + (aggregate._sum.amount ?? 0)

  // Update account with new balance, lastUpdated, and optional metadata
  const updatedAccount = await db.account.update({
    where: { id: accountId },
    data: {
      balance: newBalance,
      lastUpdated: new Date(),
      ...(metadata?.dueDate !== undefined && { dueDate: new Date(metadata.dueDate) }),
      ...(metadata?.minPayment !== undefined && { minPayment: metadata.minPayment }),
      ...(metadata?.creditLimit !== undefined && { creditLimit: metadata.creditLimit }),
    },
  })

  await logActivity(session.user.id, 'transactions.imported', `Imported ${created.length} transactions`, {
    accountId, count: created.length, newBalance,
  })

  return NextResponse.json(
    { transactions: created, account: updatedAccount },
    { status: 201 }
  )
}
