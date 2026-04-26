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
  const scanType = formData.get('scanType') as string | null // 'balance' | 'holdings' | 'transactions' | null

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

  // Get user's AI config from DB
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })
  const aiConfig = (user?.dashboardConfig as Record<string, string>) ?? {}

  // Build ScannerRegistry — user settings override env vars
  const registry = new ScannerRegistry()

  const geminiKey = aiConfig.geminiKey || process.env.GEMINI_API_KEY
  if (geminiKey) {
    registry.register(new GeminiScanner(geminiKey))
  }

  const minimaxKey = aiConfig.minimaxKey || process.env.MINIMAX_API_KEY
  if (minimaxKey) {
    registry.register(new MinimaxScanner(minimaxKey))
  }

  const ollamaUrl = aiConfig.ollamaUrl || process.env.OLLAMA_URL
  if (ollamaUrl) {
    registry.register(new OllamaScanner(ollamaUrl))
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
  } else if (scanType === 'balance' || scanType === 'balance_thb' || scanType === 'balance_usd' || scanType === 'balance_fcd') {
    const currencyHint = scanType === 'balance_thb' ? 'THB' : 'USD'
    prompt = `Extract all deposit and withdrawal transactions from this investment app screenshot. The currency is ${currencyHint}. Return JSON:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "deposit description or withdrawal description",
      "amount": number (positive for deposit/interest, negative for withdrawal),
      "currency": "${currencyHint}"
    }
  ]
}
Only return valid JSON. No markdown, no explanation.`
  } else if (scanType === 'holdings') {
    prompt = `Extract all stock/ETF/fund holdings from this investment app screenshot. Return JSON:
{
  "holdings": [
    {
      "assetName": "full name",
      "ticker": "AAPL",
      "quantity": number,
      "costBasis": total cost,
      "currentValue": current market value,
      "currency": "THB" or "USD",
      "assetType": "stock" or "etf" or "mutual_fund",
      "unrealizedPnL": profit/loss or null
    }
  ]
}
Only return valid JSON. No markdown, no explanation.`
  } else if (scanType === 'transactions') {
    prompt = `Extract all buy/sell stock order information from this investment app screenshot. Return BOTH transactions and holdings. Return JSON:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "BUY AAPL 10 shares at $185.00",
      "amount": number (negative total cost for buy, positive total proceeds for sell),
      "currency": "THB" or "USD"
    }
  ],
  "holdings": [
    {
      "assetName": "Apple Inc",
      "ticker": "AAPL",
      "quantity": number (positive for buy, negative for sell),
      "costBasis": total cost (price per share * quantity),
      "currentValue": same as costBasis for new orders,
      "currency": "THB" or "USD",
      "assetType": "stock" or "etf" or "mutual_fund",
      "unrealizedPnL": 0
    }
  ]
}
For each order: create a transaction (the cash flow) AND a holding (the stock position).
A BUY order: transaction amount is negative (money spent), holding quantity is positive (shares gained).
A SELL order: transaction amount is positive (money received), holding quantity is negative (shares sold).
Only return valid JSON. No markdown, no explanation.`
  } else {
    prompt = getInvestmentPrompt()
  }

  // Override platformType for balance scans to route to transaction review
  const isBalanceScan = scanType === 'balance' || scanType === 'balance_thb' || scanType === 'balance_usd' || scanType === 'balance_fcd'
  const isStockOrderScan = scanType === 'transactions'
  const effectivePlatformType = isBalanceScan ? 'bank' as const : platformType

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
      type: effectivePlatformType,
      prompt: effectivePrompt,
      extractFields: [],
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Scan failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }

  // Handle stock orders — return both transactions and holdings
  if (isStockOrderScan && scanResult.transactions && scanResult.holdings) {
    const transactions = scanResult.transactions ?? []
    const holdings = scanResult.holdings ?? []

    // Dedup transactions
    let txResults = transactions.map((t: any) => ({ item: t, status: 'new' as const }))
    if (accountId) {
      const existing = await db.transaction.findMany({
        where: { accountId },
        select: { date: true, description: true, amount: true, fingerprint: true },
      })
      const existingNormalized = existing.map((t) => ({
        date: t.date.toISOString().split('T')[0],
        description: t.description,
        amount: t.amount,
        fingerprint: t.fingerprint,
      }))
      txResults = dedupTransactions(transactions, existingNormalized, accountId)
        .filter((r) => r.status === 'new')
        .map((r) => ({ item: r.item, status: 'new' as const }))
    }

    // Dedup holdings
    const existingHoldings = await db.holding.findMany({
      where: { userId: session.user.id, platformId },
      select: { assetSymbol: true },
    })
    const holdingDedup = dedupHoldings(holdings, existingHoldings)

    return NextResponse.json({
      type: 'stock_orders',
      results: txResults,
      holdings,
      holdingDedup,
      metadata: scanResult.metadata,
    })
  }

  // Handle investment platform (holdings only)
  if (platformType === 'investment' && !isBalanceScan && !isStockOrderScan) {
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
        .filter((r) => r.status === 'new')
        .map((r) => ({ item: r.item, status: 'new' as const }))
  }

  return NextResponse.json({
    type: 'transactions',
    results,
    metadata: scanResult.metadata,
  })
}
