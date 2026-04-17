import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import type { DashboardConfig } from '@/types'

export async function PUT(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body: DashboardConfig = await request.json()

  if (!body || !Array.isArray(body.widgets)) {
    return NextResponse.json({ error: 'Invalid dashboard config' }, { status: 400 })
  }

  const user = await db.user.update({
    where: { id: session.user.id },
    data: { dashboardConfig: body },
    select: { dashboardConfig: true },
  })

  return NextResponse.json(user.dashboardConfig)
}
