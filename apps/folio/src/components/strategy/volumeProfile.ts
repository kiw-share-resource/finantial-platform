import type { FPCandle } from './types'

export interface ProfileBucket {
  /** Integer step index (price / bucketSize, rounded). Stable under FP arithmetic. */
  step: number
  /** Bucket floor price, rounded to bucketSize's precision. */
  price: number
  /** Sum of buy_vol (aggressor lifted ask). */
  ask: number
  /** Sum of sell_vol (aggressor hit bid). */
  bid: number
  /** Sum of buy_count (trade count, aggressors lifting ask). */
  askCount: number
  /** Sum of sell_count (trade count, aggressors hitting bid). */
  bidCount: number
}

/** Decimal places needed to losslessly display a multiple of `bucketSize`. */
export function bucketDecimals(bucketSize: number): number {
  if (!Number.isFinite(bucketSize) || bucketSize <= 0) return 0
  const d = -Math.floor(Math.log10(bucketSize))
  return d > 0 ? d : 0
}

function roundToBucket(price: number, bucketSize: number, decimals: number): number {
  // Round to bucketSize's decimal precision so keys don't drift.
  const factor = 10 ** decimals
  return Math.round(price * factor) / factor
}

export function aggregateVolumeProfile(
  candles: FPCandle[],
  bucketSize: number,
): ProfileBucket[] {
  if (candles.length === 0) return []
  const decimals = bucketDecimals(bucketSize)
  const byStep = new Map<number, ProfileBucket>()
  for (const c of candles) {
    for (const lv of c.levels) {
      const p = parseFloat(lv.price)
      if (!Number.isFinite(p)) continue
      const step = Math.floor(p / bucketSize + 1e-9)
      const price = roundToBucket(step * bucketSize, bucketSize, decimals)
      let entry = byStep.get(step)
      if (!entry) {
        entry = { step, price, ask: 0, bid: 0, askCount: 0, bidCount: 0 }
        byStep.set(step, entry)
      }
      entry.ask += parseFloat(lv.buy_vol)
      entry.bid += parseFloat(lv.sell_vol)
      entry.askCount += lv.buy_count ?? 0
      entry.bidCount += lv.sell_count ?? 0
    }
  }
  return Array.from(byStep.values()).sort((a, b) => a.step - b.step)
}
