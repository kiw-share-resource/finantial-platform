/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import { buildCumulativeDeltaOption } from '@/components/strategy/CumulativeDeltaChart'
import { makeCandle } from './fixtures'

describe('buildCumulativeDeltaOption', () => {
  it('produces two line series (up + down) sharing x-axis length', () => {
    const candles = [0, 1, 2, 3].map((i) => makeCandle(`t${i}`, { delta: i - 1 }))
    const option = buildCumulativeDeltaOption(candles)
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series.every((s) => s.type === 'line')).toBe(true)
    expect(series[0].data).toHaveLength(4)
    expect(series[1].data).toHaveLength(4)
  })

  it('marks direction-change junction points in both series for continuity', () => {
    // deltas: +1 → cum 1 (up), -2 → cum -1 (down), +3 → cum 2 (up)
    // Transition at index 1 should have values in BOTH series.
    const candles = [
      makeCandle('t0', { delta: 1 }),
      makeCandle('t1', { delta: -2 }),
      makeCandle('t2', { delta: 3 }),
    ]
    const option = buildCumulativeDeltaOption(candles)
    const [up, down] = option.series as any[]
    // at index 1 (the turn-down point), both should have a value
    expect(up.data[1]).not.toBeNull()
    expect(down.data[1]).not.toBeNull()
  })

  it('includes a markLine at y=0 on the up series', () => {
    const option = buildCumulativeDeltaOption([makeCandle('t0', { delta: 1 })])
    const up = (option.series as any[])[0]
    expect(up.markLine?.data).toEqual([{ yAxis: 0 }])
  })

  it('uses inside-only dataZoom', () => {
    const option = buildCumulativeDeltaOption([makeCandle('t0')])
    const zoom = option.dataZoom as any[]
    expect(zoom).toHaveLength(1)
    expect(zoom[0].type).toBe('inside')
  })
})
