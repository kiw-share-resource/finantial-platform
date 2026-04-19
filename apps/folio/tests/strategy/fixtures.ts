import type { FPCandle, FPLevel } from '@/components/strategy/types'

export interface MakeCandleOpts {
  levels?: Array<[price: number, buyVol: number, sellVol: number, buyCount?: number, sellCount?: number]>
  open?: number
  high?: number
  low?: number
  close?: number
  delta?: number
  totalVolume?: number
  isClosed?: boolean
}

export function makeCandle(openTime: string, opts: MakeCandleOpts = {}): FPCandle {
  const levels: FPLevel[] = (opts.levels ?? [[65000, 0.9, 0.6]]).map(([p, b, s, bc = 0, sc = 0]) => ({
    price: String(p),
    buy_vol: String(b),
    sell_vol: String(s),
    buy_count: bc,
    sell_count: sc,
  }))
  const totalVol = opts.totalVolume ?? levels.reduce(
    (acc, lv) => acc + parseFloat(lv.buy_vol) + parseFloat(lv.sell_vol),
    0,
  )
  const delta = opts.delta ?? levels.reduce(
    (acc, lv) => acc + parseFloat(lv.buy_vol) - parseFloat(lv.sell_vol),
    0,
  )
  return {
    open_time: openTime,
    close_time: openTime,
    open: String(opts.open ?? 65000),
    high: String(opts.high ?? 65050),
    low: String(opts.low ?? 64950),
    close: String(opts.close ?? 65010),
    total_volume: String(totalVol),
    delta: String(delta),
    is_closed: opts.isClosed ?? true,
    levels,
  }
}
