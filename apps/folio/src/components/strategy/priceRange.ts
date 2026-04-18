import type { FPCandle } from './types'

export interface PriceRange {
  priceMin: number
  priceMax: number
}

export interface PriceRangeOptions {
  /** Fraction of (max-min) to add on each side. Default 0.15 (15%). */
  padFraction?: number
  /** Absolute floor for padding. Default 1. */
  minPad?: number
}

/**
 * Compute the price envelope for a set of candles with extra head/foot room
 * so the chart shows context above and below the traded range. Defaults give
 * 15% padding each side (or a minimum of `minPad`), which matches the
 * "recalculate with breathing room" behavior expected for an order-flow chart.
 */
export function computePriceRange(
  candles: FPCandle[],
  opts: PriceRangeOptions = {},
): PriceRange {
  const padFraction = opts.padFraction ?? 0.15
  const minPad = opts.minPad ?? 1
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
  const pad = Math.max((max - min) * padFraction, minPad)
  return { priceMin: min - pad, priceMax: max + pad }
}
