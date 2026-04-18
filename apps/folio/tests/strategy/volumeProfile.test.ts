import { describe, it, expect } from 'vitest'
import { aggregateVolumeProfile, bucketDecimals } from '@/components/strategy/volumeProfile'
import { makeCandle } from './fixtures'

describe('aggregateVolumeProfile', () => {
  it('returns an empty array for no candles', () => {
    expect(aggregateVolumeProfile([], 10)).toEqual([])
  })

  it('sums bid/ask volume per price bucket across candles', () => {
    const candles = [
      makeCandle('t0', { levels: [[100, 1, 2], [110, 3, 4]] }),
      makeCandle('t1', { levels: [[100, 5, 6], [110, 7, 8]] }),
    ]
    const result = aggregateVolumeProfile(candles, 10)
    expect(result).toHaveLength(2)
    // buy_vol is ask, sell_vol is bid (per spec §3)
    expect(result[0]).toMatchObject({ price: 100, ask: 6, bid: 8 })
    expect(result[1]).toMatchObject({ price: 110, ask: 10, bid: 12 })
  })

  it('floors prices into bucket_size multiples', () => {
    const candles = [makeCandle('t0', { levels: [[103, 1, 1], [108, 2, 2]] })]
    const result = aggregateVolumeProfile(candles, 10)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ price: 100, ask: 3, bid: 3 })
  })

  it('returns buckets sorted ascending by price', () => {
    const candles = [makeCandle('t0', { levels: [[300, 1, 1], [100, 1, 1], [200, 1, 1]] })]
    const prices = aggregateVolumeProfile(candles, 10).map((b) => b.price)
    expect(prices).toEqual([100, 200, 300])
  })

  it('handles fractional bucket sizes without FP-key collisions', () => {
    // ETHUSDT at ~$2347 with $0.20 buckets — the point of this test is that
    // consecutive prices landing in distinct buckets each get their own row,
    // even though 0.20 isn't exactly representable in IEEE-754.
    const candles = [
      makeCandle('t0', {
        levels: [
          [2347.0, 1, 1],
          [2347.2, 2, 2],
          [2347.4, 3, 3],
        ],
      }),
    ]
    const result = aggregateVolumeProfile(candles, 0.2)
    expect(result).toHaveLength(3)
    expect(result.map((b) => b.ask)).toEqual([1, 2, 3])
  })
})

describe('bucketDecimals', () => {
  it('derives display precision from bucket size', () => {
    expect(bucketDecimals(10)).toBe(0)
    expect(bucketDecimals(1)).toBe(0)
    expect(bucketDecimals(0.2)).toBe(1)
    expect(bucketDecimals(0.02)).toBe(2)
    expect(bucketDecimals(0.001)).toBe(3)
  })
})
