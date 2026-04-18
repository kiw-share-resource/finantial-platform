import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildChartOption, FootprintChart } from '@/components/strategy/FootprintChart'
import type { FPCandle } from '@/components/strategy/types'

// Mock echarts-for-react — we don't render a canvas in jsdom.
vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="chart" data-option-json={JSON.stringify({
      xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
      seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
    })} />
  ),
}))

function makeCandle(openTime: string, overrides: Partial<FPCandle> = {}): FPCandle {
  return {
    open_time: openTime,
    close_time: openTime,
    open: '65000',
    high: '65050',
    low: '64950',
    close: '65010',
    total_volume: '1.5',
    delta: '0.3',
    is_closed: true,
    levels: [{ price: '65000', buy_vol: '0.9', sell_vol: '0.6' }],
    ...overrides,
  }
}

describe('buildChartOption', () => {
  it('xAxis.data length matches candle count', () => {
    const candles = [0, 1, 2, 3, 4].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    expect((option.xAxis as any).data).toHaveLength(5)
  })

  it('candlestick series data uses [open, close, low, high] order', () => {
    const option = buildChartOption([makeCandle('2024-01-01T00:00:00Z')])
    const series = (option.series as any[])[0]
    expect(series.type).toBe('candlestick')
    expect(series.data[0]).toEqual([65000, 65010, 64950, 65050])
  })

  it('custom series has one data item per candle', () => {
    const candles = [0, 1, 2].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    const footprint = (option.series as any[])[1]
    expect(footprint.type).toBe('custom')
    expect(footprint.data).toHaveLength(3)
  })

  it('handles empty candle list without crashing', () => {
    const option = buildChartOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })
})

describe('FootprintChart', () => {
  it('renders without crashing given a 5-candle fixture', () => {
    const candles = [0, 1, 2, 3, 4].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const { getByTestId } = render(<FootprintChart candles={candles} />)
    const chart = getByTestId('chart')
    expect(chart).toBeInTheDocument()
    const parsed = JSON.parse(chart.getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(2)
  })
})
