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

  const existing = await db.holding.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!existing) {
    return NextResponse.json({ error: 'Holding not found' }, { status: 404 })
  }

  const body = await request.json()
  const { quantity, costBasis } = body

  const holding = await db.holding.update({
    where: { id },
    data: {
      ...(quantity !== undefined && { quantity }),
      ...(costBasis !== undefined && { costBasis }),
    },
    include: { platform: true },
  })

  return NextResponse.json(holding)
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

  const existing = await db.holding.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!existing) {
    return NextResponse.json({ error: 'Holding not found' }, { status: 404 })
  }

  await db.holding.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
