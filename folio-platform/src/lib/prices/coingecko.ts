import type { PriceData } from '@/types'
import type { IPriceProvider } from './types'

const COIN_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  ADA: 'cardano',
  XRP: 'ripple',
  DOT: 'polkadot',
  DOGE: 'dogecoin',
  AVAX: 'avalanche-2',
  MATIC: 'matic-network',
  LINK: 'chainlink',
  LTC: 'litecoin',
  UNI: 'uniswap',
  ATOM: 'cosmos',
  XLM: 'stellar',
}

export class CoinGeckoProvider implements IPriceProvider {
  id = 'coingecko'

  private getCoinId(symbol: string): string {
    const coinId = COIN_MAP[symbol.toUpperCase()]
    if (!coinId) {
      throw new Error(`Unknown coin symbol: ${symbol}. Add it to COIN_MAP in coingecko.ts`)
    }
    return coinId
  }

  async fetchPrice(symbol: string): Promise<PriceData> {
    const coinId = this.getCoinId(symbol)
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`CoinGecko request failed for ${symbol}: ${response.status}`)
    }

    const data = await response.json()
    const price: number | undefined = data?.[coinId]?.usd
    if (price === undefined) {
      throw new Error(`No price data returned from CoinGecko for ${symbol}`)
    }

    return {
      symbol,
      price,
      currency: 'USD',
      date: new Date(),
      source: this.id,
    }
  }

  async fetchPrices(symbols: string[]): Promise<PriceData[]> {
    const symbolToCoinId: Record<string, string> = {}
    for (const symbol of symbols) {
      symbolToCoinId[symbol] = this.getCoinId(symbol)
    }

    const coinIds = Object.values(symbolToCoinId).join(',')
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${coinIds}&vs_currencies=usd`
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`CoinGecko batch request failed: ${response.status}`)
    }

    const data = await response.json()
    const now = new Date()

    return symbols.map((symbol) => {
      const coinId = symbolToCoinId[symbol]
      const price: number | undefined = data?.[coinId]?.usd
      if (price === undefined) {
        throw new Error(`No price data returned from CoinGecko for ${symbol}`)
      }
      return {
        symbol,
        price,
        currency: 'USD',
        date: now,
        source: this.id,
      }
    })
  }
}
