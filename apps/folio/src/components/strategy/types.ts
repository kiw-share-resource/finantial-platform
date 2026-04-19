// Wire-format types for footprint candles. Decimals are strings to preserve precision.

export interface FPLevel {
  price: string;
  buy_vol: string;
  sell_vol: string;
  buy_count: number;
  sell_count: number;
}

export interface FPCandle {
  open_time: string;  // ISO 8601, e.g. "2024-01-01T00:00:00Z"
  close_time: string;
  open: string;
  high: string;
  low: string;
  close: string;
  total_volume: string;
  delta: string;
  levels: FPLevel[];
  is_closed: boolean;
}

export type WSMessage =
  | { type: "snapshot"; candles: FPCandle[] }
  | { type: "forming"; candle: FPCandle }
  | { type: "closed"; candle: FPCandle };
