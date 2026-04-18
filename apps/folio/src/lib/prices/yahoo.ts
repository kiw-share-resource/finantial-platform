import type { PriceData } from '@/types'
import type { IPriceProvider } from './types'

export class YahooFinanceProvider implements IPriceProvider {
  id = 'yahoo'

  async fetchPrice(symbol: string): Promise<PriceData> {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    if (!response.ok) {
      throw new Error(`Yahoo Finance request failed for ${symbol}: ${response.status}`)
    }

    const data = await response.json()
    const result = data?.chart?.result?.[0]
    if (!result) {
      throw new Error(`No data returned from Yahoo Finance for ${symbol}`)
    }

    const price: number = result.meta.regularMarketPrice
    const currency: string = result.meta.currency ?? 'USD'

    return {
      symbol,
      price,
      currency,
      date: new Date(),
      source: this.id,
    }
  }

  async fetchPrices(symbols: string[]): Promise<PriceData[]> {
    return Promise.all(symbols.map((s) => this.fetchPrice(s)))
  }
}
