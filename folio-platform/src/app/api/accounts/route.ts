import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { logActivity } from '@/lib/activity'

export async function GET() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const accounts = await db.account.findMany({
    where: { userId: session.user.id },
    include: { platform: true },
    orderBy: { name: 'asc' },
  })

  return NextResponse.json(accounts)
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { platformId, name, type, balance, currency, creditLimit, dueDate, accountNumber } = body

  if (!platformId || !name || !type) {
    return NextResponse.json(
      { error: 'Missing required fields: platformId, name, type' },
      { status: 400 }
    )
  }

  try {
    const account = await db.account.create({
      data: {
        userId: session.user.id,
        platformId,
        name,
        type,
        ...(accountNumber && { accountNumber }),
        ...(balance !== undefined && { balance, initialBalance: balance }),
        ...(currency !== undefined && { currency }),
        ...(creditLimit !== undefined && { creditLimit }),
        ...(dueDate !== undefined && { dueDate: new Date(dueDate) }),
      },
      include: { platform: true },
    })

    await logActivity(session.user.id, 'account.created', `Created account "${name}" on ${account.platform.name}`, {
      accountId: account.id, platformName: account.platform.name, type, balance,
    })

    return NextResponse.json(account, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create account'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
