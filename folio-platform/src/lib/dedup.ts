import { createHash } from 'crypto'
import type { ExtractedTransaction, DedupResult } from '@/types'

export function normalizeDescription(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[-\u2014\u2013]/g, ' ')
    .replace(/[^a-z0-9\u0E00-\u0E7F\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function createFingerprint(date: string, amount: number, description: string, accountId: string): string {
  const normalized = normalizeDescription(description)
  const input = `${date}|${amount}|${normalized}|${accountId}`
  return createHash('sha256').update(input).digest('hex')
}

interface ExistingTransaction {
  date: string
  description: string
  amount: number
  fingerprint: string
}

export function dedupTransactions(
  incoming: ExtractedTransaction[],
  existing: ExistingTransaction[],
  accountId: string
): DedupResult<ExtractedTransaction>[] {
  const existingFingerprints = new Set(existing.map((t) => t.fingerprint))

  // Build a set of date|amount|accountId keys for exact date+amount matching
  const existingExactKeys = new Set(
    existing.map((t) => `${t.date}|${t.amount}|${accountId}`)
  )

  return incoming.map((item) => {
    const fingerprint = createFingerprint(item.date, item.amount, item.description, accountId)
    const exactKey = `${item.date}|${item.amount}|${accountId}`

    if (existingFingerprints.has(fingerprint) || existingExactKeys.has(exactKey)) {
      return { item, status: 'duplicate' as const }
    }

    const incomingDate = new Date(item.date).getTime()
    const similarMatch = existing.find((e) => {
      if (e.amount !== item.amount) return false
      const existingDate = new Date(e.date).getTime()
      const daysDiff = Math.abs(incomingDate - existingDate) / (1000 * 60 * 60 * 24)
      return daysDiff <= 3 && daysDiff > 0
    })

    if (similarMatch) {
      return {
        item,
        status: 'similar' as const,
        existingMatch: {
          date: similarMatch.date,
          description: similarMatch.description,
          amount: similarMatch.amount,
          currency: item.currency,
        },
      }
    }

    return { item, status: 'new' as const }
  })
}

export function dedupHoldings(
  incoming: { ticker: string; [key: string]: unknown }[],
  existing: { assetSymbol: string; [key: string]: unknown }[]
): { ticker: string; isUpdate: boolean }[] {
  const existingTickers = new Set(existing.map((h) => h.assetSymbol))
  return incoming.map((item) => ({
    ticker: item.ticker,
    isUpdate: existingTickers.has(item.ticker),
  }))
}
