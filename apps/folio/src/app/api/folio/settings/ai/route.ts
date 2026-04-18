import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })

  const config = user?.dashboardConfig as Record<string, unknown> | null
  return NextResponse.json({
    geminiKey: config?.geminiKey ?? '',
    minimaxKey: config?.minimaxKey ?? '',
    ollamaUrl: config?.ollamaUrl ?? 'http://localhost:11434',
    defaultModel: config?.defaultModel ?? 'gemini',
  })
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { geminiKey, minimaxKey, ollamaUrl, defaultModel } = body

  // Get existing config and merge AI settings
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
        geminiKey: geminiKey || undefined,
        minimaxKey: minimaxKey || undefined,
        ollamaUrl: ollamaUrl || 'http://localhost:11434',
        defaultModel: defaultModel || 'gemini',
      },
    },
  })

  return NextResponse.json({ success: true })
}
