import { describe, it, expect } from 'vitest'
import { computePriceRange } from '@/components/strategy/priceRange'
import { makeCandle } from './fixtures'

describe('computePriceRange', () => {
  it('returns {0, 0} for an empty candle list', () => {
    expect(computePriceRange([])).toEqual({ priceMin: 0, priceMax: 0 })
  })

  it('spans all level prices with a 2% pad', () => {
    const candles = [makeCandle('t0', { levels: [[100, 1, 1], [200, 1, 1]], low: 100, high: 200 })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThan(100)
    expect(out.priceMax).toBeGreaterThan(200)
    expect(out.priceMax - out.priceMin).toBeCloseTo(100 + 2 * 2, 5)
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
