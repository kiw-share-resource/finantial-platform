import type { PriceData } from '@/types'
import type { IPriceProvider } from './types'

// Thai gold สลึง (salung) unit conversion
// 1 Thai baht weight = 15.244 grams
// 1 สลึง = 1/4 Thai baht weight = 3.811 grams
// Thai gold standard purity = 96.5% (23.16 karat)
const SALUNG_GRAMS = 3.811
const THAI_GOLD_PURITY = 0.965

// XAU price is typically in troy ounces; 1 troy oz = 31.1035 grams
const TROY_OZ_GRAMS = 31.1035

export class GoldProvider implements IPriceProvider {
  id = 'gold'

  /**
   * Fetches XAU spot price in USD from a free metals API (metals-api via open.er-api),
   * then converts to THB price per สลึง using exchange rates.
   *
   * Returns PriceData where:
   *   symbol = 'XAU_SALUNG'
   *   price  = THB price per 1 สลึง of Thai-standard (96.5% purity) gold
   *   currency = 'THB'
   */
  async fetchPrice(_symbol: string): Promise<PriceData> {
    // Step 1: Fetch gold spot price in USD per troy oz
    const goldUrl = 'https://api.metals.dev/v1/latest?api_key=demo&base=USD&currencies=XAU'
    const goldResponse = await fetch(goldUrl)
    if (!goldResponse.ok) {
      throw new Error(`Gold API request failed: ${goldResponse.status}`)
    }
    const goldData = await goldResponse.json()
    // metals.dev returns { metals: { XAU: <price per troy oz in base currency> } }
    const xauPerTroyOzUSD: number = goldData?.metals?.XAU
    if (!xauPerTroyOzUSD) {
      throw new Error('No gold price data returned from metals API')
    }

    // Step 2: Fetch USD→THB exchange rate
    const fxResponse = await fetch('https://api.exchangerate-api.com/v4/latest/USD')
    if (!fxResponse.ok) {
      throw new Error(`FX API request failed: ${fxResponse.status}`)
    }
    const fxData = await fxResponse.json()
    const usdToThb: number = fxData?.rates?.THB
    if (!usdToThb) {
      throw new Error('No USD/THB exchange rate returned')
    }

    // Step 3: Convert to THB per สลึง at Thai gold purity
    // Price per gram (USD) = xauPerTroyOzUSD / TROY_OZ_GRAMS
    // Price per สลึง (USD, pure) = (xauPerTroyOzUSD / TROY_OZ_GRAMS) * SALUNG_GRAMS
    // Price per สลึง (USD, 96.5% purity) = above * THAI_GOLD_PURITY
    // Price per สลึง (THB) = above * usdToThb
    const pricePerSalungTHB =
      (xauPerTroyOzUSD / TROY_OZ_GRAMS) * SALUNG_GRAMS * THAI_GOLD_PURITY * usdToThb

    return {
      symbol: 'XAU_SALUNG',
      price: Math.round(pricePerSalungTHB),
      currency: 'THB',
      date: new Date(),
      source: this.id,
    }
  }

  async fetchPrices(_symbols: string[]): Promise<PriceData[]> {
    // Gold has only one product — Thai สลึง price
    return [await this.fetchPrice('XAU_SALUNG')]
  }
}
