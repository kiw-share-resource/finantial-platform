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
        dataLen: Array.isArray((option as any)?.series?.[0]?.data) ? (option as any).series[0].data.length : 0,
        yMin: (option as any)?.yAxis?.min,
        yMax: (option as any)?.yAxis?.max,
        xInverse: (option as any)?.xAxis?.inverse,
      })}
    />
  ),
}))

describe('buildVolumeProfileOption', () => {
  it('produces one custom series containing all bucket data', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 1, 1]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 110 },
    )
    const series = option.series as any[]
    expect(series).toHaveLength(1)
    expect(series[0].type).toBe('custom')
    expect(series[0].data).toHaveLength(1)
  })

  it('encodes each bucket as [ask, bid, price]', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 3, 7]] })],
      { bucketSize: 10 },
    )
    const series = (option.series as any[])[0]
    // buy_vol → ask (aggressor lifted ask), sell_vol → bid
    expect(series.data[0]).toEqual([3, 7, 100])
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
    const series = (option.series as any[])[0]
    expect(series.data).toEqual([])
  })
})

describe('VolumeProfileChart', () => {
  it('renders a single custom series with locked yAxis', () => {
    const { getByTestId } = render(
      <VolumeProfileChart
        candles={[makeCandle('t0', { levels: [[100, 1, 1]] })]}
        priceMin={50}
        priceMax={150}
      />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.seriesLen).toBe(1)
    expect(parsed.seriesTypes).toEqual(['custom'])
    expect(parsed.dataLen).toBe(1)
    expect(parsed.yMin).toBe(50)
    expect(parsed.yMax).toBe(150)
    expect(parsed.xInverse).toBe(true)
  })
})
