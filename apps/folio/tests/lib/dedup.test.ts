import { describe, it, expect } from 'vitest'
import { normalizeDescription, createFingerprint, dedupTransactions } from '@/lib/dedup'
import type { ExtractedTransaction } from '@/types'

describe('normalizeDescription', () => {
  it('lowercases and strips special chars', () => {
    expect(normalizeDescription('Shopee — Electronics')).toBe('shopee electronics')
  })
  it('collapses whitespace', () => {
    expect(normalizeDescription('  CENTRAL   DEPT   STORE  ')).toBe('central dept store')
  })
  it('handles Thai text', () => {
    expect(normalizeDescription('โอนเงิน — ref#123')).toBe('โอนเงิน ref123')
  })
})

describe('createFingerprint', () => {
  it('creates consistent hash', () => {
    const fp1 = createFingerprint('2026-04-01', 1299, 'Shopee — Electronics', 'acc1')
    const fp2 = createFingerprint('2026-04-01', 1299, 'SHOPEE-ELECTRONICS', 'acc1')
    expect(fp1).toBe(fp2)
  })
  it('different amounts produce different fingerprints', () => {
    const fp1 = createFingerprint('2026-04-01', 1299, 'Shopee', 'acc1')
    const fp2 = createFingerprint('2026-04-01', 1300, 'Shopee', 'acc1')
    expect(fp1).not.toBe(fp2)
  })
})

describe('dedupTransactions', () => {
  const existing = [
    { date: '2026-04-01', description: 'Shopee', amount: -1299, fingerprint: '' },
    { date: '2026-04-02', description: 'Transfer from SCB', amount: 15000, fingerprint: '' },
  ]
  const existingWithFp = existing.map((t) => ({
    ...t,
    fingerprint: createFingerprint(t.date, t.amount, t.description, 'acc1'),
  }))

  it('marks exact matches as duplicate', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-01', description: 'Shopee — Electronics', amount: -1299, currency: 'THB' },
    ]
    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('duplicate')
  })

  it('marks new transactions as new', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-05', description: 'Tops Supermarket', amount: -2340, currency: 'THB' },
    ]
    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('new')
  })

  it('marks same amount within 3 days as similar', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-04', description: 'Transfer ref#442910', amount: 15000, currency: 'THB' },
    ]
    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('similar')
    expect(results[0].existingMatch).toBeDefined()
  })
})
