import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })

  const config = user?.dashboardConfig as Record<string, unknown> | null
  return NextResponse.json({
    widgets: config?.widgets ?? [],
    preset: config?.preset ?? 'balanced',
  })
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()

  if (!body || !Array.isArray(body.widgets)) {
    return NextResponse.json({ error: 'Invalid widget config' }, { status: 400 })
  }

  // Merge with existing config to preserve AI settings
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })

  const existingConfig = (user?.dashboardConfig as Record<string, unknown>) ?? {}

  await db.user.update({
    where: { id: session.user.id },
    data: {
      dashboardConfig: {
        ...existingConfig,
        widgets: body.widgets,
        preset: body.preset ?? 'custom',
      },
    },
  })

  return NextResponse.json({ success: true })
}
