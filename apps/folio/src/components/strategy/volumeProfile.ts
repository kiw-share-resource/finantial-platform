import type { FPCandle } from './types'

export interface ProfileBucket {
  price: number  // bucket floor, e.g. 100 for bucket [100, 110)
  ask: number    // sum of buy_vol (aggressor lifted ask)
  bid: number    // sum of sell_vol (aggressor hit bid)
}

export function aggregateVolumeProfile(
  candles: FPCandle[],
  bucketSize: number,
): ProfileBucket[] {
  if (candles.length === 0) return []
  const buckets = new Map<number, { ask: number; bid: number }>()
  for (const c of candles) {
    for (const lv of c.levels) {
      const p = parseFloat(lv.price)
      if (!Number.isFinite(p)) continue
      const bucket = Math.floor(p / bucketSize) * bucketSize
      const entry = buckets.get(bucket) ?? { ask: 0, bid: 0 }
      entry.ask += parseFloat(lv.buy_vol)
      entry.bid += parseFloat(lv.sell_vol)
      buckets.set(bucket, entry)
    }
  }
  return Array.from(buckets.entries())
    .map(([price, { ask, bid }]) => ({ price, ask, bid }))
    .sort((a, b) => a.price - b.price)
}
