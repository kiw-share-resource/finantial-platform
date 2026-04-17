import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()

  // Verify ownership via account
  const txn = await db.transaction.findUnique({
    where: { id },
    include: { account: { select: { userId: true } } },
  })

  if (!txn || txn.account.userId !== session.user.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const updated = await db.transaction.update({
    where: { id },
    data: {
      ...(body.category !== undefined && { category: body.category || null }),
      ...(body.description !== undefined && { description: body.description }),
    },
  })

  return NextResponse.json(updated)
}
