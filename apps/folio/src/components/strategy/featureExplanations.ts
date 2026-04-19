export type FeatureKey =
  | "delta_trade"
  | "cvd"
  | "delta_bar"
  | "poc_bar"
  | "value_area_bar"
  | "stacked_imb_len_bar"
  | "cvd_slope_n"
  | "divergence";

export interface FeatureExplanation {
  name: string;
  formula: string;
  meaning: string;
  howToRead: string;
  profit: string;
  loss: string;
  guideAnchor: string;
}

export const FEATURE_EXPLANATIONS: Record<FeatureKey, FeatureExplanation> = {
  delta_trade: {
    name: "Δ per trade",
    formula: "Δ_t = +qty if buyer-initiated else −qty",
    meaning: "Signed size of the most recent aggTrade.",
    howToRead:
      "Sign tells you who was the aggressor on the latest print. Magnitude tells you how urgent that aggressor was.",
    profit:
      'Useful only in combination — flashes "someone just took X lots at the ask" in real time.',
    loss: "Alone it's noise. One print proves nothing.",
    guideAnchor: "delta",
  },
  cvd: {
    name: "CVD",
    formula: "CVD_t = Σ sign(trade) · qty  over the live session",
    meaning: "Running cumulative volume delta since the strategy-api booted.",
    howToRead:
      "Slope is the signal, not the level. Sustained rise = cumulative buying pressure; fall = selling.",
    profit:
      "Rising CVD during a pullback = buyers absorbing → continuation likely.",
    loss:
      "Divergences can persist for hours before price follows; tight stops get hit first.",
    guideAnchor: "cumulative-delta",
  },
  delta_bar: {
    name: "Δ per bar",
    formula: "Δ_bar = Σ (buy_vol − sell_vol) over all price levels in the bar",
    meaning: "Net aggression inside the last 1-minute candle.",
    howToRead:
      "Sign vs candle direction: matching = healthy; mismatched = absorption / weakness.",
    profit: "Strong matching-sign delta confirms the move is real.",
    loss:
      "High delta + no price movement = absorption; the opposite side is eating flow and a reversal is often near.",
    guideAnchor: "delta",
  },
  poc_bar: {
    name: "PoC",
    formula: "argmax_price( buy_vol(price) + sell_vol(price) )",
    meaning:
      "Point of control — price bucket with maximum volume inside the last closed bar.",
    howToRead:
      "PoCs act as magnets; price returns to them. Aligned PoCs across bars form strong S/R.",
    profit: "Fade moves away from aligned PoCs; enter bounces at them.",
    loss: "A standalone PoC can be a liquidity grab before a reversal.",
    guideAnchor: "hvn",
  },
  value_area_bar: {
    name: "Value Area",
    formula: "Smallest contiguous [VAL, VAH] such that ∑ volume ≥ 0.7 · total",
    meaning: "Price range holding 70% of the bar's volume.",
    howToRead:
      "Outside VAH → overbought short-term; outside VAL → oversold. Inside = fair value.",
    profit:
      "Fade moves into VAL/VAH at S/R levels — they act like soft resistance to price discovery.",
    loss:
      "On low-volume bars the VA is tiny and meaningless; filter by total_volume first.",
    guideAnchor: "value-area",
  },
  stacked_imb_len_bar: {
    name: "Stacked imbalance",
    formula:
      "longest run of consecutive levels with one side ≥ 3 × the other",
    meaning:
      "3+ stacked cells with dominant flow = one side in total control of that price run.",
    howToRead:
      "Sage stacking upward from the low = aggressive buying. Terracotta downward from the high = aggressive selling.",
    profit: "Strong trend confirmation; often early trend initiation.",
    loss:
      "Stacks at trend extremes = exhaustion (trapped aggressors about to reverse).",
    guideAnchor: "stacked-imbalance",
  },
  cvd_slope_n: {
    name: "CVD slope (N bars)",
    formula: "(CVD_now − CVD_{t−N}) / N",
    meaning:
      "Average CVD change per bar over the last N closed candles (default N = 20).",
    howToRead:
      "Sustained positive slope = persistent buying. Flips sign = regime change.",
    profit: "Trade in the direction of slope while slope is consistent.",
    loss:
      "Low slope magnitude is chop — signals have low information content.",
    guideAnchor: "cumulative-delta",
  },
  divergence: {
    name: "Δ divergence",
    formula: "bullish: price LL + CVD HL.  bearish: price HH + CVD LH.  else none.",
    meaning: "Opposing slopes of price and CVD — the reversal tell.",
    howToRead:
      "Bullish at support or bearish at resistance = high-probability reversal.",
    profit:
      "Fade the price extreme in the direction of the divergence at a known S/R level.",
    loss:
      "News spikes create fake divergences. Mid-range divergences are low-probability.",
    guideAnchor: "delta-divergence",
  },
};
