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
        yAxisType: (option as any)?.yAxis?.type,
        yCategories: (option as any)?.yAxis?.data,
        xInverse: (option as any)?.xAxis?.inverse,
      })}
    />
  ),
}))

describe('buildVolumeProfileOption', () => {
  it('produces two bar series (ask + bid) stacked', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 1, 1]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 110 },
    )
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series.every((s) => s.type === 'bar')).toBe(true)
    expect(series[0].stack).toBe(series[1].stack)
  })

  it('builds a dense category yAxis covering priceMin..priceMax by bucketSize', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 1, 1]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 120 },
    )
    expect((option.yAxis as any).type).toBe('category')
    expect((option.yAxis as any).data).toEqual(['90', '100', '110', '120'])
  })

  it('fills empty buckets with zero', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 3, 7]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 110 },
    )
    const series = option.series as any[]
    // categories: ['90', '100', '110']; data aligned by index
    expect(series[0].data).toEqual([0, 3, 0]) // ask (buy_vol)
    expect(series[1].data).toEqual([0, 7, 0]) // bid (sell_vol)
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
  it('renders two bar series with a category yAxis', () => {
    const { getByTestId } = render(
      <VolumeProfileChart
        candles={[makeCandle('t0', { levels: [[100, 1, 1]] })]}
        priceMin={90}
        priceMax={110}
      />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.seriesLen).toBe(2)
    expect(parsed.seriesTypes).toEqual(['bar', 'bar'])
    expect(parsed.yAxisType).toBe('category')
    expect(parsed.xInverse).toBe(true)
  })
})
