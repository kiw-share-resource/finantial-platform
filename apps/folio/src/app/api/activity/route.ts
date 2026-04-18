import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const accountId = request.nextUrl.searchParams.get('accountId')
  const limit = parseInt(request.nextUrl.searchParams.get('limit') ?? '50')

  const where: Record<string, unknown> = { userId: session.user.id }

  // If accountId is specified, filter activities related to that account
  if (accountId) {
    where.metadata = { path: ['accountId'], equals: accountId }
  }

  const activities = await db.activityLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
  })

  return NextResponse.json(activities)
}
