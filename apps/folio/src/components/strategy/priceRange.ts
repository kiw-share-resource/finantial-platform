import type { FPCandle } from './types'

export interface PriceRange {
  priceMin: number
  priceMax: number
}

export function computePriceRange(candles: FPCandle[]): PriceRange {
  if (candles.length === 0) return { priceMin: 0, priceMax: 0 }
  let min = Infinity
  let max = -Infinity
  for (const c of candles) {
    for (const lv of c.levels) {
      const p = parseFloat(lv.price)
      if (Number.isFinite(p)) {
        if (p < min) min = p
        if (p > max) max = p
      }
    }
    const lo = parseFloat(c.low)
    const hi = parseFloat(c.high)
    if (Number.isFinite(lo) && lo < min) min = lo
    if (Number.isFinite(hi) && hi > max) max = hi
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { priceMin: 0, priceMax: 0 }
  }
  const pad = Math.max((max - min) * 0.02, 1)
  return { priceMin: min - pad, priceMax: max + pad }
}
