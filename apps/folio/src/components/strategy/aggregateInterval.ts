import type { FPCandle, FPLevel } from './types'

/**
 * Client-side re-aggregation of 1-minute FPCandles into larger intervals.
 * Groups are keyed by absolute wall-clock minutes (epoch minutes floored
 * to the target interval) so bars align with standard bar boundaries
 * regardless of where the buffer starts.
 *
 * `intervalMinutes = 1` is a pass-through.
 *
 * Volume, delta, total_volume, and level ask/bid are summed; open, close,
 * open_time, close_time follow the first/last source candle; high/low are
 * max/min across sources; `is_closed` is true only when every source
 * candle in the group is closed.
 */
export function aggregateByInterval(
  candles: FPCandle[],
  intervalMinutes: number,
  bucketSize = 10,
): FPCandle[] {
  if (intervalMinutes <= 1 || candles.length === 0) return candles

  const groups = new Map<number, FPCandle[]>()
  const order: number[] = []
  for (const c of candles) {
    const t = new Date(c.open_time).getTime()
    if (!Number.isFinite(t)) continue
    const bucketMs = intervalMinutes * 60 * 1000
    const groupKey = Math.floor(t / bucketMs) * bucketMs
    if (!groups.has(groupKey)) {
      groups.set(groupKey, [])
      order.push(groupKey)
    }
    groups.get(groupKey)!.push(c)
  }

  return order.map((key) => {
    const group = groups.get(key)!
    const first = group[0]
    const last = group[group.length - 1]
    const priceFormat = first.open // preserve decimal shape

    let high = parseFloat(first.high)
    let low = parseFloat(first.low)
    let totalVol = 0
    let delta = 0
    const levelMap = new Map<string, { ask: number; bid: number; askCount: number; bidCount: number }>()
    let allClosed = true

    for (const c of group) {
      const hi = parseFloat(c.high)
      const lo = parseFloat(c.low)
      if (Number.isFinite(hi) && hi > high) high = hi
      if (Number.isFinite(lo) && lo < low) low = lo
      totalVol += parseFloat(c.total_volume) || 0
      delta += parseFloat(c.delta) || 0
      if (!c.is_closed) allClosed = false
      for (const lv of c.levels) {
        const entry = levelMap.get(lv.price) ?? { ask: 0, bid: 0, askCount: 0, bidCount: 0 }
        entry.ask += parseFloat(lv.buy_vol) || 0
        entry.bid += parseFloat(lv.sell_vol) || 0
        entry.askCount += lv.buy_count ?? 0
        entry.bidCount += lv.sell_count ?? 0
        levelMap.set(lv.price, entry)
      }
    }

    // Re-bucket fine 1m levels into coarse levels of width bucketSize×intervalMinutes.
    // Use round→floor on the original bucket index so coarse floors stay on the
    // same grid as the 1m data (multiples of bucketSize).
    const coarseMap = new Map<number, { ask: number; bid: number; askCount: number; bidCount: number }>()
    for (const [price, entry] of levelMap) {
      const p = parseFloat(price)
      const bucketIdx = Math.round(p / bucketSize)
      const coarseIdx = Math.floor(bucketIdx / intervalMinutes) * intervalMinutes
      const coarsePrice = coarseIdx * bucketSize
      const slot = coarseMap.get(coarsePrice) ?? { ask: 0, bid: 0, askCount: 0, bidCount: 0 }
      slot.ask += entry.ask
      slot.bid += entry.bid
      slot.askCount += entry.askCount
      slot.bidCount += entry.bidCount
      coarseMap.set(coarsePrice, slot)
    }

    const levels: FPLevel[] = Array.from(coarseMap.entries())
      .map(([coarsePrice, { ask, bid, askCount, bidCount }]) => ({
        price: coarsePrice.toString(),
        buy_vol: ask.toString(),
        sell_vol: bid.toString(),
        buy_count: askCount,
        sell_count: bidCount,
      }))
      .sort((a, b) => parseFloat(a.price) - parseFloat(b.price))

    void priceFormat // not used currently but kept for future precision work
    return {
      open_time: first.open_time,
      close_time: last.close_time,
      open: first.open,
      close: last.close,
      high: high.toString(),
      low: low.toString(),
      total_volume: totalVol.toString(),
      delta: delta.toString(),
      is_closed: allClosed,
      levels,
    }
  })
}
