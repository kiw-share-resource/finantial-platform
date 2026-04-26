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
  | { type: "snapshot"; candles: FPCandle[]; features?: FeatureSnapshot }
  | { type: "forming"; candle: FPCandle; features?: FeatureSnapshot }
  | { type: "closed"; candle: FPCandle; features?: FeatureSnapshot };

// ---------------------------------------------------------------------------
// Spec #2 — Order-flow features
// ---------------------------------------------------------------------------

export type DivergenceState = "bullish" | "bearish" | "none";

export interface FeatureCurrent {
  delta_trade: string;
  cvd: string;
  delta_bar: string;
  poc_bar: string | null;
  value_area_bar: [string, string] | null;
  stacked_imb_len_bar: number;
  cvd_slope_n: string;
  divergence: DivergenceState;
}

export interface FeatureSnapshot {
  current: FeatureCurrent;
  history: Record<string, string[]>; // up to 30 values per feature
}

export interface StorageStatus {
  healthy: boolean;
  backend: string;
}
