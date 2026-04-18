import { describe, it, expect } from 'vitest'
import { convertToTHB, formatCurrency, formatThb } from '@/lib/currency'

describe('convertToTHB', () => {
  it('returns same amount for THB', () => {
    expect(convertToTHB(1000, 'THB', {})).toBe(1000)
  })
  it('converts USD to THB', () => {
    expect(convertToTHB(100, 'USD', { USD: 35.1 })).toBeCloseTo(3510)
  })
  it('throws on unknown currency with no rate', () => {
    expect(() => convertToTHB(100, 'EUR', {})).toThrow()
  })
})

describe('formatCurrency', () => {
  it('formats THB', () => {
    expect(formatCurrency(1234567, 'THB')).toBe('฿1,234,567.00')
  })
  it('formats USD', () => {
    expect(formatCurrency(1985.5, 'USD')).toBe('$1,985.50')
  })
})

describe('formatThb', () => {
  it('formats with baht sign', () => {
    expect(formatThb(450000)).toBe('฿450,000.00')
  })
  it('handles negative', () => {
    expect(formatThb(-45000)).toBe('-฿45,000.00')
  })
})
