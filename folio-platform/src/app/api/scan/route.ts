import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { ScannerRegistry } from '@/lib/scanner/registry'
import { GeminiScanner } from '@/lib/scanner/gemini'
import { MinimaxScanner } from '@/lib/scanner/minimax'
import { OllamaScanner } from '@/lib/scanner/ollama'
import { getBankPrompt, getCreditCardPrompt, getInvestmentPrompt } from '@/lib/scanner/prompts'
import { dedupTransactions, dedupHoldings } from '@/lib/dedup'

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const formData = await request.formData()
  const files = formData.getAll('files') as File[]
  const model = formData.get('model') as string | null
  const accountId = formData.get('accountId') as string | null
  const platformId = formData.get('platformId') as string

  if (!platformId) {
    return NextResponse.json({ error: 'Missing required field: platformId' }, { status: 400 })
  }

  if (!files || files.length === 0) {
    return NextResponse.json({ error: 'No files provided' }, { status: 400 })
  }

  // Get platform info from DB to determine type
  const platform = await db.platform.findUnique({
    where: { id: platformId },
  })

  if (!platform) {
    return NextResponse.json({ error: 'Platform not found' }, { status: 404 })
  }

  // Build ScannerRegistry with available providers based on env vars
  const registry = new ScannerRegistry()

  if (process.env.GEMINI_API_KEY) {
    registry.register(new GeminiScanner(process.env.GEMINI_API_KEY))
  }

  if (process.env.MINIMAX_API_KEY) {
    registry.register(new MinimaxScanner(process.env.MINIMAX_API_KEY))
  }

  if (process.env.OLLAMA_URL) {
    registry.register(new OllamaScanner(process.env.OLLAMA_URL))
  }

  // Select the requested model or default
  let scanner
  try {
    scanner = model ? registry.get(model) : registry.getDefault()
  } catch {
    return NextResponse.json({ error: 'No scanner providers configured or model not found' }, { status: 503 })
  }

  // Determine platform type and prompt
  const platformType = platform.type as 'bank' | 'credit_card' | 'investment'
  let prompt: string

  if (platformType === 'bank') {
    prompt = getBankPrompt()
  } else if (platformType === 'credit_card') {
    prompt = getCreditCardPrompt()
  } else {
    prompt = getInvestmentPrompt()
  }

  // Use custom scanPrompt from DB if set
  const effectivePrompt = platform.scanPrompt && platform.scanPrompt.trim() !== ''
    ? platform.scanPrompt
    : prompt

  // Convert files to Buffers
  const buffers: Buffer[] = await Promise.all(
    files.map(async (file) => {
      const arrayBuffer = await file.arrayBuffer()
      return Buffer.from(arrayBuffer)
    })
  )

  // Call scanner.scan() with platform-specific config
  let scanResult
  try {
    scanResult = await scanner.scan(buffers, {
      type: platformType,
      prompt: effectivePrompt,
      extractFields: [],
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Scan failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }

  // Handle investment platform (holdings)
  if (platformType === 'investment') {
    const existingHoldings = accountId
      ? []
      : await db.holding.findMany({
          where: { userId: session.user.id, platformId },
          select: { assetSymbol: true, assetName: true, quantity: true, costBasis: true, currency: true, assetType: true },
        })

    const holdings = scanResult.holdings ?? []
    const cashBalances = scanResult.cashBalances ?? []

    const holdingDedup = dedupHoldings(holdings, existingHoldings)

    return NextResponse.json({
      type: 'holdings',
      holdings,
      cashBalances,
      holdingDedup,
      metadata: scanResult.metadata,
    })
  }

  // Handle bank / credit_card (transactions)
  const transactions = scanResult.transactions ?? []

  // Run dedupTransactions against existing DB transactions
  let results = transactions.map((t) => ({ item: t, status: 'new' as const }))

  if (accountId) {
    const existing = await db.transaction.findMany({
      where: { accountId },
      select: {
        date: true,
        description: true,
        amount: true,
        fingerprint: true,
      },
    })

    const existingNormalized = existing.map((t) => ({
      date: t.date.toISOString().split('T')[0],
      description: t.description,
      amount: t.amount,
      fingerprint: t.fingerprint,
    }))

    results = dedupTransactions(transactions, existingNormalized, accountId)
  }

  return NextResponse.json({
    type: 'transactions',
    results,
    metadata: scanResult.metadata,
  })
}
