import { describe, it, expect } from 'vitest'
import { buildVerdict, type VerdictInput } from '@/lib/build-verdict'

function trade(side: 'long' | 'short', pnl: number, reason: string | null, bars: number) {
  const t0 = new Date('2026-04-22T00:00:00Z').getTime()
  return {
    entry_time: new Date(t0).toISOString(),
    exit_time: new Date(t0 + bars * 60_000).toISOString(),
    side, entry_price: '100', exit_price: '100', size: '1',
    pnl: String(pnl), fees: '0', entry_snapshot: null, exit_snapshot: null,
    exit_reason: reason,
  }
}

const baseParams = { max_holding_bars: 30, divergence_lookback: 8, slope_n: 20 }

describe('buildVerdict', () => {
  it('profitable run returns profitable kind with no paramDelta', () => {
    const r = buildVerdict({
      starting_capital: '10000',
      final_equity: '11000',
      trades: [trade('long', 500, 'opposite_signal', 10)],
      params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('profitable')
    expect(r.paramDelta).toBeNull()
  })

  it('mostly time-stop losing exits suggests raising max_holding_bars', () => {
    const trades = [
      ...Array.from({ length: 8 }, () => trade('long', -10, 'time_stop', 30)),
      ...Array.from({ length: 2 }, () => trade('long', -5, 'opposite_signal', 8)),
    ]
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '9000', trades, params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('time_stop')
    expect(r.paramDelta).toEqual({ max_holding_bars: 60 })
  })

  it('mostly opposite-signal losing exits with short holding suggests raising lookback', () => {
    const trades = Array.from({ length: 10 }, () => trade('long', -5, 'opposite_signal', 2))
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '9000', trades, params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('whipsaw')
    expect(r.paramDelta).toEqual({ divergence_lookback: 16 })
  })

  it('profitable run with only wins returns profitable kind', () => {
    const r = buildVerdict({
      starting_capital: '10000',
      final_equity: '10500',
      trades: [trade('long', 500, 'opposite_signal', 10)],
      params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('profitable')
    expect(r.paramDelta).toBeNull()
  })

  it('no trades at all returns insufficient_data', () => {
    const r = buildVerdict({
      starting_capital: '10000',
      final_equity: '10000',
      trades: [],
      params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('insufficient_data')
    expect(r.paramDelta).toBeNull()
  })

  it('mixed exit reasons returns noisy kind', () => {
    const trades = [
      ...Array.from({ length: 4 }, () => trade('long', -5, 'time_stop', 10)),
      ...Array.from({ length: 4 }, () => trade('long', -5, 'opposite_signal', 5)),
      ...Array.from({ length: 2 }, () => trade('long', -5, 'end_of_window', 15)),
    ]
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '9000', trades, params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('noisy')
    expect(r.paramDelta).toEqual({ divergence_lookback: 16 })
  })
})
