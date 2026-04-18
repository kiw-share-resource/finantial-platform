import { describe, it, expect } from 'vitest'
import { computePriceRange } from '@/components/strategy/priceRange'
import { makeCandle } from './fixtures'

describe('computePriceRange', () => {
  it('returns {0, 0} for an empty candle list', () => {
    expect(computePriceRange([])).toEqual({ priceMin: 0, priceMax: 0 })
  })

  it('spans all level prices with default 15% pad on each side', () => {
    const candles = [makeCandle('t0', { levels: [[100, 1, 1], [200, 1, 1]], low: 100, high: 200 })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThan(100)
    expect(out.priceMax).toBeGreaterThan(200)
    // range 100 + 15 on each side = 130
    expect(out.priceMax - out.priceMin).toBeCloseTo(130, 5)
  })

  it('honours a custom padFraction', () => {
    const candles = [makeCandle('t0', { levels: [[100, 1, 1], [200, 1, 1]], low: 100, high: 200 })]
    const out = computePriceRange(candles, { padFraction: 0.05 })
    // range 100 + 5 on each side = 110
    expect(out.priceMax - out.priceMin).toBeCloseTo(110, 5)
  })

  it('uses a minimum pad of 1 when the range is zero', () => {
    const candles = [makeCandle('t0', { levels: [[500, 1, 1]] })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThanOrEqual(499)
    expect(out.priceMax).toBeGreaterThanOrEqual(501)
  })

  it('covers both level prices and explicit candle high/low', () => {
    const candles = [makeCandle('t0', {
      levels: [[100, 1, 1]],
      low: 90,
      high: 110,
    })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThanOrEqual(90)
    expect(out.priceMax).toBeGreaterThanOrEqual(110)
  })
})
