/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import {
  buildVolumeProfileOption,
  VolumeProfileChart,
} from '@/components/strategy/VolumeProfileChart'
import { makeCandle } from './fixtures'

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        seriesTypes: (option as any)?.series?.map((s: any) => s.type) ?? [],
        yMin: (option as any)?.yAxis?.min,
        yMax: (option as any)?.yAxis?.max,
        xInverse: (option as any)?.xAxis?.inverse,
      })}
    />
  ),
}))

describe('buildVolumeProfileOption', () => {
  it('produces two bar series: ask + bid', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 1, 1]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 110 },
    )
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series.every((s) => s.type === 'bar')).toBe(true)
  })

  it('locks yAxis to the provided priceMin/priceMax', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0')],
      { bucketSize: 10, priceMin: 42, priceMax: 420 },
    )
    expect((option.yAxis as any).min).toBe(42)
    expect((option.yAxis as any).max).toBe(420)
  })

  it('uses inverse xAxis so bars grow from right to left', () => {
    const option = buildVolumeProfileOption([makeCandle('t0')], { bucketSize: 10 })
    expect((option.xAxis as any).inverse).toBe(true)
  })

  it('handles empty candle list', () => {
    const option = buildVolumeProfileOption([], { bucketSize: 10 })
    const series = option.series as any[]
    expect(series[0].data).toEqual([])
    expect(series[1].data).toEqual([])
  })
})

describe('VolumeProfileChart', () => {
  it('renders two bar series with locked yAxis', () => {
    const { getByTestId } = render(
      <VolumeProfileChart
        candles={[makeCandle('t0', { levels: [[100, 1, 1]] })]}
        priceMin={50}
        priceMax={150}
      />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.seriesLen).toBe(2)
    expect(parsed.seriesTypes).toEqual(['bar', 'bar'])
    expect(parsed.yMin).toBe(50)
    expect(parsed.yMax).toBe(150)
    expect(parsed.xInverse).toBe(true)
  })
})
