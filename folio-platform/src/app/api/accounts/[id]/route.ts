import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { logActivity } from '@/lib/activity'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const account = await db.account.findFirst({
    where: { id, userId: session.user.id },
    include: {
      platform: true,
      transactions: {
        orderBy: { date: 'desc' },
        take: 50,
      },
    },
  })

  if (!account) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  }

  return NextResponse.json(account)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const existing = await db.account.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!existing) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  }

  const body = await request.json()
  const { balance, initialBalance, subBalances, dueDate, minPayment, lastUpdated, initialSetupAt } = body

  try {
    const account = await db.account.update({
      where: { id },
      data: {
        ...(balance !== undefined && { balance }),
        ...(initialBalance !== undefined && { initialBalance }),
        ...(subBalances !== undefined && { subBalances }),
        ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
        ...(minPayment !== undefined && { minPayment }),
        ...(lastUpdated !== undefined && { lastUpdated: new Date(lastUpdated) }),
        ...(initialSetupAt !== undefined && { initialSetupAt: initialSetupAt ? new Date(initialSetupAt) : null }),
      },
      include: { platform: true },
    })

    return NextResponse.json(account)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update account'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const existing = await db.account.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!existing) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  }

  await db.account.delete({ where: { id } })

  await logActivity(session.user.id, 'account.deleted', `Deleted account "${existing.name}"`, {
    accountId: id, accountName: existing.name,
  })

  return NextResponse.json({ success: true })
}
