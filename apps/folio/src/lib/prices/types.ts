import type { PriceData } from '@/types'

export interface IPriceProvider {
  id: string
  fetchPrice(symbol: string): Promise<PriceData>
  fetchPrices(symbols: string[]): Promise<PriceData[]>
}
