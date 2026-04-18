/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildChartOption, FootprintChart } from '@/components/strategy/FootprintChart'
import { makeCandle } from './fixtures'

// Mock echarts-for-react — no canvas in jsdom.
vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        firstSeriesType: (option as any)?.series?.[0]?.type,
        yMin: (option as any)?.yAxis?.min,
        yMax: (option as any)?.yAxis?.max,
      })}
    />
  ),
}))

describe('buildChartOption', () => {
  it('xAxis.data length matches candle count', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    expect((option.xAxis as any).data).toHaveLength(5)
  })

  it('produces exactly one custom series and no candlestick series', () => {
    const option = buildChartOption([makeCandle('2024-01-01T00:00:00Z')])
    const series = option.series as any[]
    expect(series).toHaveLength(1)
    expect(series[0].type).toBe('custom')
  })

  it('custom series has one data item per candle', () => {
    const candles = [0, 1, 2].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    const footprint = (option.series as any[])[0]
    expect(footprint.data).toHaveLength(3)
  })

  it('handles empty candle list without crashing', () => {
    const option = buildChartOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })

  it('locks yAxis min/max when priceMin and priceMax are provided', () => {
    const option = buildChartOption([makeCandle('t0')], { priceMin: 100, priceMax: 200 })
    expect((option.yAxis as any).min).toBe(100)
    expect((option.yAxis as any).max).toBe(200)
  })

  it('leaves yAxis auto-scaling when priceMin/priceMax are omitted', () => {
    const option = buildChartOption([makeCandle('t0')])
    expect((option.yAxis as any).min).toBeUndefined()
    expect((option.yAxis as any).max).toBeUndefined()
  })
})

describe('FootprintChart', () => {
  it('renders a single custom series', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const { getByTestId } = render(<FootprintChart candles={candles} />)
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(1)
    expect(parsed.firstSeriesType).toBe('custom')
  })

  it('passes priceMin/priceMax through to the yAxis', () => {
    const { getByTestId } = render(
      <FootprintChart candles={[makeCandle('t0')]} priceMin={50} priceMax={150} />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.yMin).toBe(50)
    expect(parsed.yMax).toBe(150)
  })
})
