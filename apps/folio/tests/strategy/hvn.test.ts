import { describe, it, expect } from 'vitest'
import { findHVNIndex } from '@/components/strategy/hvn'
import type { FPLevel } from '@/components/strategy/types'

const lv = (price: number, buy: number, sell: number): FPLevel => ({
  price: String(price),
  buy_vol: String(buy),
  sell_vol: String(sell),
})

describe('findHVNIndex', () => {
  it('returns null for an empty level list', () => {
    expect(findHVNIndex([])).toBeNull()
  })

  it('returns null when all levels have roughly equal volume', () => {
    const levels = [lv(100, 10, 10), lv(110, 11, 9), lv(120, 9, 11)]
    expect(findHVNIndex(levels)).toBeNull()
  })

  it('returns the index of the dominant level', () => {
    const levels = [lv(100, 1, 1), lv(110, 50, 50), lv(120, 1, 1)]
    expect(findHVNIndex(levels)).toBe(1)
  })

  it('respects the minRatio threshold', () => {
    const levels = [
      lv(100, 5, 5),    // total 10
      lv(110, 6, 6),    // total 12
      lv(120, 14, 14),  // total 28 → sorted [10, 12, 28], median 12, ratio ≈ 2.33
    ]
    expect(findHVNIndex(levels, 1.5)).toBe(2)
    expect(findHVNIndex(levels, 2.0)).toBe(2)
    expect(findHVNIndex(levels, 2.5)).toBeNull()
  })

  it('returns null when median is zero to avoid divide-by-zero', () => {
    const levels = [lv(100, 0, 0), lv(110, 0, 0), lv(120, 5, 5)]
    expect(findHVNIndex(levels)).toBeNull()
  })
})
