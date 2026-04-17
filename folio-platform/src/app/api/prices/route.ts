import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import type { PriceData } from '@/types'

// Fetch stock/ETF price from Yahoo Finance
async function fetchYahooPrice(symbol: string): Promise<PriceData | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) return null

    const data = await res.json()
    const result = data?.chart?.result?.[0]
    if (!result) return null

    const meta = result.meta
    const price = meta?.regularMarketPrice ?? meta?.previousClose
    if (price == null) return null

    return {
      symbol,
      price,
      currency: (meta.currency ?? 'USD').toUpperCase(),
      date: new Date(),
      source: 'yahoo',
    }
  } catch {
    return null
  }
}

// Fetch crypto prices from CoinGecko (batch multiple ids)
async function fetchCoinGeckoPrices(
  symbols: string[]
): Promise<Map<string, PriceData>> {
  const results = new Map<string, PriceData>()
  if (symbols.length === 0) return results

  try {
    // CoinGecko uses lowercase coin ids; we use symbols as ids (best-effort)
    const ids = symbols.map((s) => s.toLowerCase()).join(',')
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`
    const res = await fetch(url)
    if (!res.ok) return results

    const data: Record<string, { usd?: number }> = await res.json()
    for (const symbol of symbols) {
      const entry = data[symbol.toLowerCase()]
      if (entry?.usd != null) {
        results.set(symbol, {
          symbol,
          price: entry.usd,
          currency: 'USD',
          date: new Date(),
          source: 'coingecko',
        })
      }
    }
  } catch {
    // ignore fetch errors
  }

  return results
}

// Fetch gold price from Gold API
async function fetchGoldPrice(symbol: string): Promise<PriceData | null> {
  try {
    const apiKey = process.env.GOLD_API_KEY
    if (!apiKey) return null

    const res = await fetch(`https://www.goldapi.io/api/XAU/USD`, {
      headers: { 'x-access-token': apiKey, 'Content-Type': 'application/json' },
    })
    if (!res.ok) return null

    const data = await res.json()
    if (data?.price == null) return null

    return {
      symbol,
      price: data.price,
      currency: 'USD',
      date: new Date(),
      source: 'goldapi',
    }
  } catch {
    return null
  }
}

export async function POST() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Get all holdings for the authenticated user
  const holdings = await db.holding.findMany({
    where: { userId: session.user.id },
    select: { assetSymbol: true, assetType: true },
  })

  if (holdings.length === 0) {
    return NextResponse.json({ updated: 0, prices: [] })
  }

  // Group holdings by asset type
  const stockSymbols: string[] = []
  const cryptoSymbols: string[] = []
  const goldSymbols: string[] = []

  for (const h of holdings) {
    const type = h.assetType.toLowerCase()
    if (type === 'stock' || type === 'etf') {
      stockSymbols.push(h.assetSymbol)
    } else if (type === 'crypto') {
      cryptoSymbols.push(h.assetSymbol)
    } else if (type === 'gold') {
      goldSymbols.push(h.assetSymbol)
    }
  }

  const priceMap = new Map<string, PriceData>()

  // Fetch stock/ETF prices from Yahoo Finance (one at a time)
  for (const symbol of stockSymbols) {
    const price = await fetchYahooPrice(symbol)
    if (price) priceMap.set(symbol, price)
  }

  // Fetch crypto prices from CoinGecko (batched)
  const cryptoPrices = await fetchCoinGeckoPrices(cryptoSymbols)
  for (const [symbol, price] of cryptoPrices) {
    priceMap.set(symbol, price)
  }

  // Fetch gold prices
  for (const symbol of goldSymbols) {
    const price = await fetchGoldPrice(symbol)
    if (price) priceMap.set(symbol, price)
  }

  // Persist prices to PriceHistory
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  for (const priceData of priceMap.values()) {
    await db.priceHistory.create({
      data: {
        assetSymbol: priceData.symbol,
        price: priceData.price,
        currency: priceData.currency,
        date: priceData.date,
        source: priceData.source,
      },
    })
  }

  const prices = Array.from(priceMap.values())

  return NextResponse.json({ updated: prices.length, prices })
}
