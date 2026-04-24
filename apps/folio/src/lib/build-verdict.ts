export interface BacktestTradeLite {
  side: 'long' | 'short'
  pnl: string
  entry_time: string
  exit_time: string
  exit_reason: string | null
}

export interface VerdictParams {
  max_holding_bars: number
  divergence_lookback: number
  slope_n: number
}

export interface VerdictInput {
  starting_capital: string
  final_equity: string
  trades: BacktestTradeLite[]
  params: VerdictParams
}

export type VerdictKind = 'profitable' | 'time_stop' | 'whipsaw' | 'noisy' | 'insufficient_data'

export interface Verdict {
  kind: VerdictKind
  headline: string
  suggestion: string
  paramDelta: Partial<VerdictParams> | null
}

function minutesHeld(t: BacktestTradeLite): number {
  return (new Date(t.exit_time).getTime() - new Date(t.entry_time).getTime()) / 60_000
}

export function buildVerdict(input: VerdictInput): Verdict {
  const start = parseFloat(input.starting_capital)
  const end = parseFloat(input.final_equity)
  const losing = input.trades.filter((t) => parseFloat(t.pnl) < 0)

  if (input.trades.length === 0) {
    return {
      kind: 'insufficient_data',
      headline: 'No trades generated for this run.',
      suggestion: 'Widen the date range or lower divergence_lookback so the signal can fire.',
      paramDelta: null,
    }
  }

  if (end >= start) {
    return {
      kind: 'profitable',
      headline: `Profitable run — final equity ${end.toFixed(0)} vs start ${start.toFixed(0)}.`,
      suggestion: 'Keep the current params; try extending the window to confirm it is not window-specific.',
      paramDelta: null,
    }
  }

  if (losing.length === 0) {
    return {
      kind: 'insufficient_data',
      headline: 'Losing run but no closed losing trades — likely an open-position edge case.',
      suggestion: 'Re-run after the next code change that flushes positions at end-of-window.',
      paramDelta: null,
    }
  }

  const countReason = (r: string) => losing.filter((t) => t.exit_reason === r).length
  const timeStopFrac = countReason('time_stop') / losing.length
  const oppositeFrac = countReason('opposite_signal') / losing.length
  const avgMinutes = losing.reduce((acc, t) => acc + minutesHeld(t), 0) / losing.length

  if (timeStopFrac > 0.6) {
    const next = input.params.max_holding_bars * 2
    return {
      kind: 'time_stop',
      headline: `Losing run — ${(timeStopFrac * 100).toFixed(0)}% of losing trades hit the time-stop, not an opposite signal.`,
      suggestion: `Raise max_holding_bars from ${input.params.max_holding_bars} → ${next}.`,
      paramDelta: { max_holding_bars: next },
    }
  }

  // avg < 3 minutes (3 bars at 1-minute candles)
  if (oppositeFrac > 0.6 && avgMinutes < 3) {
    const next = input.params.divergence_lookback * 2
    return {
      kind: 'whipsaw',
      headline: `Losing run — most losing trades flipped to the opposite signal within ${avgMinutes.toFixed(1)} bars.`,
      suggestion: `Raise divergence_lookback from ${input.params.divergence_lookback} → ${next} to filter out noise.`,
      paramDelta: { divergence_lookback: next },
    }
  }

  const next = input.params.divergence_lookback * 2
  return {
    kind: 'noisy',
    headline: 'Losing run with mixed exit reasons — the signal is likely firing in the noise window.',
    suggestion: `Raise divergence_lookback from ${input.params.divergence_lookback} → ${next}.`,
    paramDelta: { divergence_lookback: next },
  }
}
