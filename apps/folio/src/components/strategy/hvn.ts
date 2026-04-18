import type { FPLevel } from './types'

/**
 * Identify the High Volume Node within a single footprint (one candle's levels).
 * Returns the index of the level whose total volume dominates the median by at
 * least `minRatio`. Returns `null` when there is no clear HVN (flat volume
 * distribution, empty list, or all zeros).
 */
export function findHVNIndex(levels: FPLevel[], minRatio = 1.5): number | null {
  if (levels.length === 0) return null
  const totals = levels.map((lv) => parseFloat(lv.buy_vol) + parseFloat(lv.sell_vol))
  const sorted = [...totals].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  if (median <= 0) return null
  const max = Math.max(...totals)
  if (max < median * minRatio) return null
  return totals.indexOf(max)
}
