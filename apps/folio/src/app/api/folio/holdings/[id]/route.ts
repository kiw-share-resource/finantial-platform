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
  const { quantity, costBasis, assetName, assetSymbol } = body

  try {
    // If symbol is changing, ensure the target Asset exists and check for conflict
    // on (userId, platformId, assetSymbol) unique constraint.
    if (assetSymbol && assetSymbol !== existing.assetSymbol) {
      const conflict = await db.holding.findFirst({
        where: {
          userId: session.user.id,
          platformId: existing.platformId,
          assetSymbol,
          NOT: { id },
        },
        select: { id: true },
      })
      if (conflict) {
        return NextResponse.json(
          { error: `A holding with symbol ${assetSymbol} already exists on this platform` },
          { status: 409 }
        )
      }
      await db.asset.upsert({
        where: { symbol: assetSymbol },
        update: {},
        create: {
          symbol: assetSymbol,
          name: assetName ?? existing.assetName,
          type: existing.assetType,
          currency: existing.currency,
        },
      })
    }

    const holding = await db.holding.update({
      where: { id },
      data: {
        ...(quantity !== undefined && { quantity }),
        ...(costBasis !== undefined && { costBasis }),
        ...(assetName !== undefined && { assetName }),
        ...(assetSymbol !== undefined && { assetSymbol }),
      },
      include: { platform: true },
    })

    return NextResponse.json(holding)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update holding'
    console.error('[PATCH /api/holdings/:id]', error)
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

  const existing = await db.holding.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!existing) {
    return NextResponse.json({ error: 'Holding not found' }, { status: 404 })
  }

  await db.holding.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
