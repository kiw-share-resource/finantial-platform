/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import { aggregateByInterval } from '@/components/strategy/aggregateInterval'
import { makeCandle } from './fixtures'

describe('aggregateByInterval', () => {
  it('returns input unchanged for intervalMinutes = 1', () => {
    const candles = [
      makeCandle('2024-01-01T00:00:00Z'),
      makeCandle('2024-01-01T00:01:00Z'),
    ]
    expect(aggregateByInterval(candles, 1)).toBe(candles)
  })

  it('groups 5 consecutive 1m candles into one 5m candle', () => {
    const candles = [0, 1, 2, 3, 4].map((i) =>
      makeCandle(`2024-01-01T00:0${i}:00Z`, {
        levels: [[100 + i, 1, 2]],
        high: 110 + i,
        low: 95 + i,
        totalVolume: 3,
        delta: -1,
      }),
    )
    // bucketSize=1 → coarseBucket=5; prices 100–104 all floor to 100 → 1 merged level
    const agg = aggregateByInterval(candles, 5, 1)
    expect(agg).toHaveLength(1)
    const c = agg[0]
    expect(c.open_time).toBe('2024-01-01T00:00:00Z')
    expect(c.close_time).toBe('2024-01-01T00:04:00Z')
    expect(parseFloat(c.high)).toBe(114)
    expect(parseFloat(c.low)).toBe(95)
    expect(parseFloat(c.total_volume)).toBe(15)
    expect(parseFloat(c.delta)).toBe(-5)
    expect(c.levels).toHaveLength(1)
    expect(parseFloat(c.levels[0].buy_vol)).toBe(5)
    expect(parseFloat(c.levels[0].sell_vol)).toBe(10)
  })

  it('sums ask/bid per price across levels in the group', () => {
    const candles = [
      makeCandle('2024-01-01T00:00:00Z', { levels: [[100, 1, 2], [110, 3, 4]] }),
      makeCandle('2024-01-01T00:01:00Z', { levels: [[100, 5, 6], [110, 7, 8]] }),
    ]
    // bucketSize=1 → coarseBucket=5; prices 100 and 110 floor to 100 and 110 → 2 separate levels
    const agg = aggregateByInterval(candles, 5, 1)
    expect(agg).toHaveLength(1)
    const lv100 = agg[0].levels.find((l) => parseFloat(l.price) === 100)!
    const lv110 = agg[0].levels.find((l) => parseFloat(l.price) === 110)!
    expect(parseFloat(lv100.buy_vol)).toBe(6)
    expect(parseFloat(lv100.sell_vol)).toBe(8)
    expect(parseFloat(lv110.buy_vol)).toBe(10)
    expect(parseFloat(lv110.sell_vol)).toBe(12)
  })

  it('splits into multiple groups when candles span multiple interval windows', () => {
    const candles = [
      makeCandle('2024-01-01T00:00:00Z'),
      makeCandle('2024-01-01T00:04:00Z'),
      makeCandle('2024-01-01T00:05:00Z'),
      makeCandle('2024-01-01T00:09:00Z'),
    ]
    const agg = aggregateByInterval(candles, 5)
    expect(agg).toHaveLength(2)
    expect(agg[0].open_time).toBe('2024-01-01T00:00:00Z')
    expect(agg[1].open_time).toBe('2024-01-01T00:05:00Z')
  })

  it('marks aggregated candle as not-closed if any source is still forming', () => {
    const candles = [
      makeCandle('2024-01-01T00:00:00Z', { isClosed: true }),
      makeCandle('2024-01-01T00:01:00Z', { isClosed: false }),
    ]
    const agg = aggregateByInterval(candles, 5)
    expect(agg[0].is_closed).toBe(false)
  })

  it('returns empty array for empty input', () => {
    expect(aggregateByInterval([], 5)).toEqual([])
  })
})
