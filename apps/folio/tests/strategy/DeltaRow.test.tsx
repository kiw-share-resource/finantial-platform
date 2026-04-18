/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildDeltaRowOption, DeltaRow } from '@/components/strategy/DeltaRow'
import { makeCandle } from './fixtures'

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        seriesType: (option as any)?.series?.[0]?.type,
        dataLen: Array.isArray((option as any)?.series?.[0]?.data) ? (option as any).series[0].data.length : 0,
      })}
    />
  ),
}))

describe('buildDeltaRowOption', () => {
  it('x-axis length matches candle count', () => {
    const candles = [0, 1, 2, 3].map((i) => makeCandle(`t${i}`, { delta: i - 1 }))
    const option = buildDeltaRowOption(candles)
    expect((option.xAxis as any).data).toHaveLength(4)
  })

  it('produces two scatter series (delta + total volume), one point per candle in each', () => {
    const candles = [0, 1, 2].map((i) => makeCandle(`t${i}`))
    const option = buildDeltaRowOption(candles)
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series[0].type).toBe('scatter')
    expect(series[1].type).toBe('scatter')
    expect(series[0].data).toHaveLength(3)
    expect(series[1].data).toHaveLength(3)
  })

  it('handles empty candle list', () => {
    const option = buildDeltaRowOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })
})

describe('DeltaRow', () => {
  it('renders two scatter series with per-candle points', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`t${i}`, { delta: i - 2 }))
    const { getByTestId } = render(<DeltaRow candles={candles} />)
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(2)
    expect(parsed.seriesType).toBe('scatter')
    expect(parsed.dataLen).toBe(5)
  })
})
