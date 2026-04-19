import Link from 'next/link'

// -----------------------------------------------------------------------------
// Muji theme — all colours come from globals.css custom properties so the
// guide follows the site's light/dark theme automatically.
// -----------------------------------------------------------------------------

const TYPE = {
  h1: {
    fontSize: 32,
    fontWeight: 300,
    letterSpacing: '-0.02em',
    lineHeight: 1.2,
    margin: 0,
    color: 'var(--text)',
  },
  h2: {
    fontSize: 18,
    fontWeight: 400,
    letterSpacing: '-0.01em',
    lineHeight: 1.3,
    margin: 0,
    color: 'var(--text)',
  },
  h3: { fontSize: 15, fontWeight: 500, lineHeight: 1.35, margin: 0, color: 'var(--text)' },
  eyebrow: {
    fontSize: 10,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.12em',
    color: 'var(--text-muted)',
    fontWeight: 500,
  },
  body: { fontSize: 13.5, lineHeight: 1.7, color: 'var(--text)', margin: 0, fontWeight: 400 },
  bodyMuted: { fontSize: 13, lineHeight: 1.7, color: 'var(--text-subtle)', margin: 0, fontWeight: 400 },
  small: { fontSize: 12, lineHeight: 1.55, color: 'var(--text-muted)', margin: 0 },
  mono: {
    fontSize: 12.5,
    lineHeight: 1.7,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: 'var(--text)',
    margin: 0,
    fontWeight: 400,
  },
}

// -----------------------------------------------------------------------------
// Data
// -----------------------------------------------------------------------------

interface Indicator {
  id: string
  name: string
  oneLiner: string
  chartElement: string
  what: string
  howToIdentify: string
  example: string
  profit: string
  loss: string
}

const INDICATORS: Indicator[] = [
  {
    id: 'footprint-cells',
    name: 'Footprint cells (Bid × Ask)',
    oneLiner: 'The bid/ask volume at every price inside every candle.',
    chartElement:
      'Each rectangle inside a candle column — `15 × 24` format shows bid volume on the left, ask volume on the right.',
    what:
      'One cell per price bucket. Left number = volume sold at that price (aggressors hit the bid). Right number = volume bought at that price (aggressors lifted the ask). Sage when ask > bid, terracotta when bid > ask.',
    howToIdentify:
      'Compare the two numbers in each cell. RIGHT bigger → sage tint → buyers pressed. LEFT bigger → terracotta tint → sellers pressed. The larger the difference, the stronger the sentiment. Near-zero on one side with a big number on the other = extreme one-way flow.',
    example:
      'Cell at 65,020 shows `8 × 47` — 6:1 buyers. Next candle\u2019s 65,020 cell shows `3 × 52` — still buyer dominant. Two buyer-dominated cells at the same level = building support. Bias: long on the next retest.',
    profit:
      'Cells where ask \u226B bid mark accumulation (support candidates). Cells where bid \u226B ask mark distribution (resistance candidates). Enter in the direction of dominance when price retests the level.',
    loss:
      'A single imbalanced cell is noise. Trading off one cell without price-structure confirmation loses often. Single imbalances can also be stop-runs that immediately reverse.',
  },
  {
    id: 'hvn',
    name: 'High Volume Node (HVN)',
    oneLiner: 'The most-traded price inside a single candle.',
    chartElement: 'The outlined cell inside a candle — the price bucket with the most total volume.',
    what:
      'Marks the price where most trades happened that interval. Represents where participants were most willing to transact. Aligned HVNs across consecutive candles form strong S/R zones.',
    howToIdentify:
      'Each candle has one cell with a dark outline — that\u2019s the HVN. Look horizontally: if the same price row has outlined cells across 2+ adjacent candles, you have an aligned HVN. Cross-check the volume profile on the left: the longest bar is the session-wide Point of Control.',
    example:
      'Candles at 10:03, 10:04, 10:05 all have their HVN at 65,000 — a Triple Node. Strong support. Price pulls back to 65,000 at 10:08: long entry, stop just below the HVN candles\u2019 low.',
    profit:
      'HVNs act as magnets — price tends to return to them. Aligned HVNs form strong S/R zones. Fade moves away from aligned HVNs; buy/sell bounces at them.',
    loss:
      'A standalone HVN can be a liquidity-grab before a reversal. Avoid trading a single HVN without adjacent-candle alignment or other confluence.',
  },
  {
    id: 'stacked-imbalance',
    name: 'Stacked imbalance',
    oneLiner: '3+ adjacent cells with 3:1+ dominance — one side in total control.',
    chartElement:
      'Cells rendered at higher saturation when one side is \u2265 3\u00D7 the other.',
    what:
      'When one side of the order flow dominates a cell by 3:1+, the cell highlights. Three or more stacked imbalance cells in a row = one side in complete control of the level.',
    howToIdentify:
      'Saturated cells stand out from muted defaults. 3+ such cells stacked vertically and contiguously in one candle = stacked imbalance. Direction matters: sage stacking upward from the low = aggressive buying; terracotta stacking downward from the high = aggressive selling.',
    example:
      'Candle at 11:15 has 4 saturated sage cells from 65,080 up to 65,120, each `5 × 60`-ish (\u226512:1 ask dominance). Next candle opens 65,125: long that open, target next resistance, stop inside the stack at 65,080.',
    profit:
      'Early trend initiation. Stacked sage cells confirm aggressive buyer control; enter with the trend. Strong reversal confirmation when stacks appear near a major level.',
    loss:
      'Stacks at trend extremes = exhaustion — the last aggressors getting trapped before a reversal. Buying a stacked-sage setup at resistance often ends with the move failing immediately.',
  },
  {
    id: 'volume-profile',
    name: 'Volume Profile',
    oneLiner: 'Where price spent its time — aggregated volume per price across the window.',
    chartElement:
      'Horizontal bars on the left — sage (ask) + terracotta (bid) per price bucket — aggregated across all visible candles. Totals on the far left.',
    what:
      'Sums every cell across the visible window. Shows which prices received the most activity across the whole session (not just one candle). The longest bar is the Point of Control (POC).',
    howToIdentify:
      'Longest bar = POC (most-traded price). Peaks = High Volume Nodes. Short bars or gaps = Low Volume Nodes (LVN). Color split on each bar tells you which side dominated that price level.',
    example:
      'Profile shows a long bar at 65,050 (total 1,840) — POC. Bar at 65,120 is tiny (total 95) — LVN. Price spent most of its time accepted at 65,050, flew through 65,120. When above 65,120 and retracing, expect a quick snap-back through the LVN toward 65,050.',
    profit:
      'POC is a fair-value anchor — price returns to it. Targets beyond LVNs execute fast (price moves through low-volume zones quickly).',
    loss:
      'Profile is backward-looking. Yesterday\u2019s clusters may not hold today if the regime changed. Buying POC during a strong trend reversal = catching a falling knife.',
  },
  {
    id: 'value-area',
    name: 'Value Area (VAH / VAL)',
    oneLiner: 'The narrowest price range containing 70% of a bar\u2019s volume.',
    chartElement:
      'Two horizontal lines per bar marking VAL (low) and VAH (high); the band between them is where 70% of the volume actually traded.',
    what:
      'Starting from the PoC, widen outward — taking the heavier neighbor each step — until the cumulative volume reaches 70% of the bar\u2019s total. The low and high of that span are VAL and VAH.',
    howToIdentify:
      'Price inside [VAL, VAH] = accepted / fair value. Outside = provisional — the market hasn\u2019t confirmed price at these levels yet. Narrow VA on low volume is noise; wide VA on high volume is a real regime.',
    example:
      'Bar totals 1,000. PoC at 65,020 with 320. Expand: 65,010 (180), 65,030 (150), 65,000 (90)\u2026 cumulative 740 \u2265 700 \u2192 VAL=65,000, VAH=65,030. Price above 65,030 is provisional \u2014 fade or wait for VA to shift.',
    profit:
      'Fade price back to VA when it extends outside at a known S/R. Target VAL/VAH from the opposite extreme.',
    loss:
      'Low-volume bars have tiny, meaningless VAs. Filter by total_volume first, or require alignment across consecutive bars.',
  },
  {
    id: 'delta',
    name: 'Delta (per candle)',
    oneLiner: 'Net aggression for one candle: ask volume minus bid volume.',
    chartElement: 'The coloured number directly under each candle column — `+42` (sage) or `\u221218` (terracotta).',
    what:
      'Sum of ask \u2212 bid across every level in the candle. Positive = net buyers dominant that minute. Negative = net sellers dominant. Sign comparison vs price direction reveals health.',
    howToIdentify:
      'Read the SIGN (sage `+` = buyers won, terracotta `\u2212` = sellers won). Compare to the candle\u2019s price direction: matching = trend is healthy; mismatched = absorption / weakness. Check magnitude vs total volume: delta near zero on big volume = balanced fight.',
    example:
      'Green price candle + `+280` delta = clean up-move, buyers in control. Green price candle + `\u2212180` delta = warning — price went up despite sellers, meaning a bigger passive buyer absorbed the sellers; reversal risk.',
    profit:
      'Strong matching-sign delta confirms the move is real. Enter in the direction of alignment.',
    loss:
      'High delta without price movement = absorption. Aggressors are getting filled but price isn\u2019t progressing; the opposite side is eating the flow and a reversal is often imminent.',
  },
  {
    id: 'total-volume',
    name: 'Total volume (per candle)',
    oneLiner: 'How much activity the market saw that minute.',
    chartElement: 'The muted number under each candle (below the delta).',
    what:
      'Sum of all trades in the candle. Context for how meaningful the move was — low volume = noise; high volume = conviction.',
    howToIdentify:
      'Compare across candles. A candle with 2\u20133\u00D7 the recent average volume is a spike — usually at reversals or breakouts. Low-volume candles are easily reversed. Pair with delta: high volume + strong delta = conviction; high volume + flat delta = fight.',
    example:
      'Recent candles average ~400 volume. New candle prints 1,150 — 2.9\u00D7 spike. Closes sage with delta `+620`: conviction breakout, follow-through likely. Same spike with delta `+12`: battle candle, wait.',
    profit: 'Breakouts on high volume are more reliable than breakouts on low volume.',
    loss:
      'High volume alone isn\u2019t directional — a huge volume bar with balanced delta is a fight. Don\u2019t assume direction without confirmation.',
  },
  {
    id: 'cumulative-delta',
    name: 'Cumulative delta',
    oneLiner: 'Running sum of every candle\u2019s delta across the session.',
    chartElement: 'The line panel below the footprint — sage when rising, terracotta when falling, dashed line at zero.',
    what:
      'Tracks which side has been in control cumulatively over time — independent of price. The slope of the line, not any single point, is the signal.',
    howToIdentify:
      'Follow the SLOPE, not individual points. Sustained sage up-slope = cumulative buying pressure. Terracotta down-slope = cumulative selling. Zero-line crossings mark regime shifts. Sharp vertical spikes = sudden large aggressors.',
    example:
      'Over 30 min CumΔ rises 0 \u2192 +1,250 (sage throughout). Price pulls back 0.15%, CumΔ only dips to +1,180 — buyers still net-positive. This pullback is a dip-buy, not a reversal.',
    profit:
      'Rising cumulative delta during a pullback = buyers absorbing — continuation likely. Use direction to confirm or reject price setups.',
    loss:
      'Divergences can persist for a long time before price follows. A rising CumΔ while price falls warns of reversal but can persist for hours — tight stops get hit first.',
  },
  {
    id: 'delta-divergence',
    name: 'Delta divergence',
    oneLiner: 'Price and cumulative delta moving in opposite directions — the reversal tell.',
    chartElement:
      'Bottom panel — price line (left axis) + sage/terracotta cumulative-delta line (right axis). Watch for opposing slopes.',
    what:
      'Price vs cumΔ overlaid on one chart. A visual divergence alarm: when they trend opposite directions, the price move lacks order-flow support.',
    howToIdentify:
      'Draw mental lines through recent pivots on PRICE and on CUMULATIVE DELTA. Same slope = aligned. Opposite slopes = divergence. Classic: price higher-high while cumΔ lower-high = bearish div. Price lower-low while cumΔ higher-low = bullish div. Need 2+ matching pivots; one pivot is noise.',
    example:
      'Price lows: 64,850 \u2192 64,810 (lower low). Over the same span CumΔ: \u2212420 \u2192 \u2212280 (higher low). Bullish divergence confirmed. Long on the next retest of 64,810, stop below 64,800, target the prior swing high.',
    profit:
      'Bullish div at support or bearish div at resistance = high-probability reversal entry.',
    loss:
      'News spikes create fake divergences. Trading divergences mid-range (no S/R anchor) is low-probability. Wait for the divergence to resolve at a known level.',
  },
]

// -----------------------------------------------------------------------------
// Cell sizing — price-bucket width methods for footprint / VP aggregation
// -----------------------------------------------------------------------------

interface SizingMethod {
  id: string
  name: string
  oneLiner: string
  formula: string
  pros: string
  cons: string
  whenToUse: string
}

const SIZING_METHODS: SizingMethod[] = [
  {
    id: 'sizing-tick-multiple',
    name: '1. Tick-size multiple',
    oneLiner: 'Exchange-native, simplest. Use a multiple of the symbol\u2019s minimum price increment.',
    formula: 'cell_size = tick_size \u00D7 N\n\n# Binance futures: GET /fapi/v1/exchangeInfo\n# \u2192 symbols[].filters[type=PRICE_FILTER].tickSize\n\n# BTCUSDT tick 0.10 \u2192 cells 0.10, 1.0, 5.0, 10.0\n# ETHUSDT tick 0.01 \u2192 cells 0.01, 0.10, 1.0',
    pros: 'Aligns with the actual price grid \u2014 no "half-cells" at weird boundaries.',
    cons: 'Doesn\u2019t adapt to volatility regime. A single N value doesn\u2019t cover calm vs. wild days.',
    whenToUse:
      'Default for deepest-zoom footprints. This is what Bookmap and most pro footprint tools do.',
  },
  {
    id: 'sizing-atr',
    name: '2. ATR-based (volatility-adaptive)',
    oneLiner:
      'Scales with the asset\u2019s true range. Recommended for multi-asset dashboards.',
    formula:
      'cell_size = ATR(14, timeframe) \u00D7 k\n\n# k typically 0.01 \u2013 0.05\n# Always snap to tick size afterwards:\nraw_cell  = atr * k\ncell_size = round(raw_cell / tick_size) * tick_size',
    pros:
      'Asset-agnostic. BTC at $60k/$800 ATR \u2192 $8\u2013$40 cells; ETH at $3k/$60 ATR \u2192 $0.60\u2013$3 cells \u2014 same visual density across symbols.',
    cons:
      'Cell size drifts over time, so historical footprints aren\u2019t directly comparable bar-to-bar.',
    whenToUse:
      'Multi-asset, multi-regime systems. Footprint timeframe should match the ATR window (1m chart \u2192 1m ATR).',
  },
  {
    id: 'sizing-pct',
    name: '3. Percentage of price',
    oneLiner: 'Brain-dead simple cross-asset. A flat basis-point width of current price.',
    formula:
      'cell_size = price \u00D7 p\n\n# p = 0.0005 (5 bps)  \u2192  0.002 (20 bps)\n# BTC  $60k  \u00D7 0.001 \u2192 $60\n# ETH  $3k   \u00D7 0.001 \u2192 $3\n# HYPE $30   \u00D7 0.001 \u2192 $0.03',
    pros:
      'Universal, deterministic. Cells are comparable in *percentage* terms across every symbol.',
    cons:
      'Ignores volatility regime \u2014 same width in a dead market as a volatile one; footprints go sparse when calm and clipped when wild.',
    whenToUse: 'Multi-asset comparison where consistency of units beats optimal resolution.',
  },
  {
    id: 'sizing-fixed-count',
    name: '4. Fixed cells per visible range',
    oneLiner: 'Pick a target cell count and divide the current range.',
    formula:
      'cell_size = (max_price \u2212 min_price) / target_cells\n\n# target_cells typically 50 \u2013 200\n# snap to tick size after',
    pros:
      'Guarantees good visual density no matter the asset or timeframe \u2014 always fills the chart.',
    cons:
      'Cell boundaries shift as the visible range shifts. A trade at $60,105 may land in cell A now, cell B after a scroll \u2014 bad for reconciliable analytics.',
    whenToUse:
      'Volume profile overlays where a nice-looking histogram beats stable bucket math. This is what strategy-api does today via BUCKET_TARGET_ROWS.',
  },
  {
    id: 'sizing-stdev',
    name: '5. Standard deviation of returns',
    oneLiner: 'Quant-flavored. Width scales with \u03C3 of log-returns over a lookback.',
    formula:
      'cell_size = price \u00D7 \u03C3(returns, N) \u00D7 k\n\n# \u03C3 = stdev of log-returns over N bars\n# Responds to volatility clustering (like GARCH)',
    pros: 'Theoretically cleaner for statistical backtests and model features.',
    cons: 'Overkill for visualization. Dominated by volatility clustering, not range.',
    whenToUse: 'Model input features, not cell sizing for a chart. Save this for your feature store.',
  },
]

interface SizingParamRow {
  chart: string
  k: string
  minBps: string
}

const SIZING_PARAMS: SizingParamRow[] = [
  { chart: '1m footprint', k: '0.02', minBps: '2' },
  { chart: '5m footprint', k: '0.03', minBps: '3' },
  { chart: 'Session VP', k: '0.05', minBps: '5' },
  { chart: 'Multi-day heatmap', k: '0.10', minBps: '10' },
]

interface SizingExampleRow {
  symbol: string
  price: string
  tick: string
  atr: string
  raw: string
  snapped: string
}

const SIZING_EXAMPLES: SizingExampleRow[] = [
  { symbol: 'BTCUSDT', price: '$60,000', tick: '0.10', atr: '$50', raw: '$1.00', snapped: '$1.00' },
  { symbol: 'ETHUSDT', price: '$3,000', tick: '0.01', atr: '$3', raw: '$0.06', snapped: '$0.06' },
  { symbol: 'HYPEUSDT', price: '$30', tick: '0.001', atr: '$0.08', raw: '$0.0016', snapped: '$0.002' },
]

const HYBRID_CODE = `def calculate_cell_size(
    price: float,
    tick_size: float,
    atr: float,
    k: float = 0.02,
    min_bps: float = 5,
) -> float:
    """
    Hybrid ATR-based cell size with a percentage floor,
    snapped to the exchange tick grid.

    k        : fraction of ATR per cell (0.01\u20130.05 typical)
    min_bps  : basis-point floor (prevents degenerate cells in low-vol)
    """
    atr_cell  = atr * k
    pct_floor = price * (min_bps / 10_000)
    raw       = max(atr_cell, pct_floor)
    snapped   = round(raw / tick_size) * tick_size
    return max(snapped, tick_size)  # never smaller than one tick
`

interface Strategy {
  id: string
  title: string
  oneLiner: string
  howToIdentify: string
  example: string
  setup: string[]
  entry: string
  wins: string
  loses: string
}

const STRATEGIES: Strategy[] = [
  {
    id: 'volume-cluster-pullback',
    title: 'Volume Cluster Pullback',
    oneLiner: 'Use heavy volume zones as S/R; enter on pullback.',
    howToIdentify:
      'In Volume mode, scan for a vertical run of cells with numbers \u2265 2\u00D7 surrounding cells (or a dominant bar in the profile). After the cluster forms, wait 1\u20132 candles for price to move away, then watch for a return toward the cluster.',
    example:
      'Uptrend. 14:30 cluster at 65,000\u201365,020 with cells 280, 340, 290 (surroundings ~80). Price rallies to 65,110 over 2 candles. 14:33 pulls back and touches 65,010. Long at 65,010, stop 64,990, target 65,110.',
    setup: [
      'Switch FootprintChart to Volume mode.',
      'Identify a cluster of dark/heavy cells at a price.',
      'Wait for price to move away by 1\u20132 candles, then return.',
    ],
    entry:
      'Enter in the direction of the prior trend when price touches the cluster. Up-trend + cluster retest \u2192 Long. Down-trend \u2192 Short.',
    wins: 'Institutions defend the level, price bounces, you ride the continuation.',
    loses:
      'Price slices through the cluster without reaction \u2192 the level is already consumed. Stop out quickly; don\u2019t add to a loser.',
  },
  {
    id: 'stacked-imbalance-breakout',
    title: 'Stacked-Imbalance Breakout',
    oneLiner: 'Follow directional control when 3+ adjacent cells show 3:1 imbalance.',
    howToIdentify:
      'Inside one candle, 3+ cells vertically saturated sage or terracotta at high opacity, contiguous (no neutral cell breaking the run). Near or breaking a known level = breakout signal.',
    example:
      'Range 64,950\u201365,050 for 20 min. 09:47 candle prints 4 contiguous saturated-sage cells at 65,050 \u2192 65,080, each `4 \u00D7 55`-ish. Closes at 65,085. Long on the 09:48 open, stop 65,040, target 65,200.',
    setup: [
      'Watch for saturated sage cells stacking vertically at the top of a candle\u2019s range (or terracotta at the bottom).',
      'Confirm the imbalance appears AT or BREAKING a known level.',
    ],
    entry: 'Enter on the close of the candle that completes the stack, in the direction of the dominant side.',
    wins: 'The stack signals one side in total control; the move usually extends for several candles.',
    loses:
      'Stacks at trend extremes = exhaustion. After a big extended run, stacks often mark the last trapped aggressors — fade the trend instead.',
  },
  {
    id: 'absorption-at-sr',
    title: 'Absorption at S/R',
    oneLiner: 'Bilateral heavy volume at a level — a bigger player absorbing aggression.',
    howToIdentify:
      'At a known S/R price, find a cell with LARGE numbers on BOTH sides (e.g. `180 \u00D7 165`). Volume is high, delta is near zero, price isn\u2019t progressing past the level.',
    example:
      'Prior-day high 65,200 = resistance. 11:20 candle cell at 65,200 shows `240 \u00D7 265` (total 505); delta only `+25`. Price fails to close above. Short at 65,195 next candle, stop 65,215, target 65,080.',
    setup: [
      'Identify a strong S/R zone (prior HVN, round number, prior day H/L).',
      'As price approaches, watch the footprint at the level.',
      'Look for unusually heavy volume on BOTH bid and ask simultaneously.',
    ],
    entry: 'Enter in the direction the level should hold (long at support, short at resistance) once absorption is confirmed.',
    wins: 'Absorber exhausts the aggressor; price rejects the level and reverses strongly.',
    loses:
      'Absorption fails when the aggressor is deeper than the absorber — level breaks and accelerates through. Stops must be just beyond the level.',
  },
  {
    id: 'cumdelta-divergence',
    title: 'Cumulative-Delta Divergence',
    oneLiner: 'Price makes a new extreme, cumΔ does not — reversal setup.',
    howToIdentify:
      'Lines through pivots on the price line and the sage/terracotta CUMULATIVE DELTA line. Bearish: price higher-high + cumΔ lower-high. Bullish: price lower-low + cumΔ higher-low. Require 2+ matching pivots; wait for a known level.',
    example:
      'Price swings: high 65,180 (cumΔ +1,400) \u2192 pullback \u2192 new high 65,220 but cumΔ only +1,180 (lower high). Bearish divergence at prior-day high. Short 65,210 on the next weak candle, stop 65,240, target 65,080.',
    setup: [
      'Watch the bottom divergence panel.',
      'Price line makes a new high (or low).',
      'CumΔ line does NOT make a matching new high (or low).',
    ],
    entry: 'Enter in the direction of the divergence (fading the price extreme) at the next touch of a S/R level.',
    wins: 'Smart money is positioned opposite retail; reversal catches trapped traders.',
    loses:
      'Divergences without structural level are low-probability. News-spike divergences are unreliable. Delta can diverge for hours — use tight invalidation.',
  },
]

// -----------------------------------------------------------------------------
// Reusable UI bits
// -----------------------------------------------------------------------------

type Tone = 'positive' | 'negative' | 'warning' | 'muted'

function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  // Use color-mix to get a soft, muji-calm backing colour from each token.
  const bgVar: Record<Tone, string> = {
    positive: 'color-mix(in srgb, var(--positive) 14%, var(--card))',
    negative: 'color-mix(in srgb, var(--negative) 14%, var(--card))',
    warning: 'color-mix(in srgb, var(--warning) 14%, var(--card))',
    muted: 'color-mix(in srgb, var(--text-muted) 10%, var(--card))',
  }
  const fgVar: Record<Tone, string> = {
    positive: 'var(--positive)',
    negative: 'var(--negative)',
    warning: 'var(--warning)',
    muted: 'var(--text-muted)',
  }
  return (
    <span
      style={{
        display: 'inline-block',
        fontSize: 9.5,
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        fontWeight: 600,
        padding: '3px 8px',
        borderRadius: 3,
        background: bgVar[tone],
        color: fgVar[tone],
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  )
}

function Field({ label, tone, children }: { label: string; tone: Tone; children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 12, marginTop: 10 }}>
      <div style={{ paddingTop: 2 }}>
        <Pill tone={tone}>{label}</Pill>
      </div>
      <div style={TYPE.bodyMuted}>{children}</div>
    </div>
  )
}

function ExampleBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        marginTop: 14,
        padding: '12px 14px',
        background: 'color-mix(in srgb, var(--warning) 7%, var(--bg))',
        border: '1px solid var(--border)',
        borderLeft: '2px solid var(--warning)',
        borderRadius: 4,
      }}
    >
      <div style={{ marginBottom: 6 }}>
        <Pill tone="warning">Example</Pill>
      </div>
      <div style={TYPE.mono}>{children}</div>
    </div>
  )
}

// -----------------------------------------------------------------------------
// Page
// -----------------------------------------------------------------------------

export default function OrderFlowGuidePage() {
  return (
    <section style={{ maxWidth: 1180, margin: '0 auto', padding: '16px 24px 64px', color: 'var(--text)' }}>
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 0',
        }}
      >
        <Link href="/strategy" className="ofx-link" style={TYPE.small}>
          ← strategy
        </Link>
        <Link
          href="/strategy/BTCUSDT"
          className="ofx-link"
          style={{ ...TYPE.small, color: 'var(--positive)' }}
        >
          Open live chart →
        </Link>
      </nav>

      {/* Hero */}
      <header style={{ padding: '40px 0 32px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ ...TYPE.eyebrow, marginBottom: 10 }}>Strategy · Order Flow</div>
        <h1 style={TYPE.h1}>Order Flow Guide</h1>
        <p style={{ ...TYPE.bodyMuted, marginTop: 12, maxWidth: 640 }}>
          Everything on the live chart, explained. Each indicator has a concrete identification
          rule, a worked example, and a clear picture of how it makes money and how it loses.
        </p>
        <p style={{ ...TYPE.small, marginTop: 10, maxWidth: 640 }}>
          Source:{' '}
          <a
            href="https://www.trader-dale.com/beginners-guide-to-order-flow-part-1-what-is-order-flow/"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--positive)' }}
          >
            Trader Dale — Beginners Guide to Order Flow
          </a>{' '}
          (Parts 1–3).
        </p>
      </header>

      {/* Main grid: sticky TOC + content */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)',
          gap: 48,
          marginTop: 32,
        }}
      >
        <Toc />
        <main style={{ minWidth: 0 }}>
          <Section id="indicators" eyebrow="Part 1" title="Indicators on the chart">
            <p style={{ ...TYPE.bodyMuted, marginBottom: 20 }}>
              Eight readings drawn directly from the order flow. Each is a single, concrete
              observation — combine two or more before acting.
            </p>
            {INDICATORS.map((ind) => (
              <IndicatorCard key={ind.id} ind={ind} />
            ))}
          </Section>

          <Section id="strategies" eyebrow="Part 2" title="Trading strategies">
            <p style={{ ...TYPE.bodyMuted, marginBottom: 20 }}>
              Four setups that combine indicators into repeatable trades. Each lists identification,
              a worked example, explicit setup steps, and the entry rule.
            </p>
            {STRATEGIES.map((s) => (
              <StrategyCard key={s.id} s={s} />
            ))}
          </Section>

          <Section id="cell-sizing" eyebrow="Part 3" title="Cell price range (bucket math)">
            <p style={{ ...TYPE.bodyMuted, marginBottom: 8 }}>
              You have tick data. You need to aggregate it into price buckets (cells) so you can
              draw footprints, heatmaps, and volume profile. The question: <strong>how wide should
              each bucket be?</strong>
            </p>
            <p style={{ ...TYPE.bodyMuted, marginBottom: 8 }}>
              Too small \u2192 sparse cells, noisy heatmap, most cells hold 1\u20132 trades. Too large \u2192
              everything clumps into 2\u20133 cells and you lose resolution. The trap: a <em>fixed</em>
              {' '}price bucket doesn\u2019t work across assets. $1 is nothing on BTC (0.0017%) and
              catastrophic on a $0.50 altcoin (200%). You need a <em>relative</em> sizing method.
            </p>
            <p style={{ ...TYPE.bodyMuted, marginBottom: 20 }}>
              Five standard methods, ranked roughly by how often you&apos;ll actually reach for them:
            </p>
            {SIZING_METHODS.map((m) => (
              <SizingCard key={m.id} m={m} />
            ))}

            {/* Recommended hybrid */}
            <article
              id="sizing-hybrid"
              className="ofx-card"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderLeft: '2px solid var(--positive)',
                borderRadius: 6,
                padding: '20px 22px',
                marginBottom: 14,
                scrollMarginTop: 16,
              }}
            >
              <header style={{ marginBottom: 8 }}>
                <div style={{ marginBottom: 6 }}><Pill tone="positive">Recommended</Pill></div>
                <h3 style={TYPE.h3}>Hybrid: ATR \u00D7 k, floored by bps, snapped to tick</h3>
                <p style={{ ...TYPE.bodyMuted, marginTop: 4, fontStyle: 'italic' }}>
                  Volatility-adaptive (ATR) with a percentage floor so calm markets don&apos;t
                  collapse to single-tick cells. Snap to tick size so boundaries stay grid-aligned.
                </p>
              </header>
              <pre
                style={{
                  ...TYPE.mono,
                  marginTop: 12,
                  padding: '14px 16px',
                  background: 'var(--section-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {HYBRID_CODE}
              </pre>

              {/* Parameter table */}
              <div style={{ marginTop: 18 }}>
                <div style={{ ...TYPE.eyebrow, marginBottom: 8 }}>Parameters per chart type</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 90px 90px',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    overflow: 'hidden',
                    fontSize: 12.5,
                  }}
                >
                  {['Chart type', 'k', 'min_bps'].map((h) => (
                    <div
                      key={h}
                      style={{
                        padding: '8px 12px',
                        background: 'var(--section-bg)',
                        borderBottom: '1px solid var(--border)',
                        fontWeight: 500,
                        color: 'var(--text)',
                      }}
                    >
                      {h}
                    </div>
                  ))}
                  {SIZING_PARAMS.map((row, i) => (
                    <div key={row.chart} style={{ display: 'contents' }}>
                      <div
                        style={{
                          padding: '8px 12px',
                          color: 'var(--text)',
                          borderBottom: i === SIZING_PARAMS.length - 1 ? 'none' : '1px solid var(--border)',
                        }}
                      >
                        {row.chart}
                      </div>
                      <div
                        style={{
                          padding: '8px 12px',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          color: 'var(--text-muted)',
                          borderBottom: i === SIZING_PARAMS.length - 1 ? 'none' : '1px solid var(--border)',
                        }}
                      >
                        {row.k}
                      </div>
                      <div
                        style={{
                          padding: '8px 12px',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          color: 'var(--text-muted)',
                          borderBottom: i === SIZING_PARAMS.length - 1 ? 'none' : '1px solid var(--border)',
                        }}
                      >
                        {row.minBps}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live examples */}
              <div style={{ marginTop: 18 }}>
                <div style={{ ...TYPE.eyebrow, marginBottom: 8 }}>Live values (k=0.02, 1m ATR)</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 90px 90px 1fr 1fr',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    overflow: 'hidden',
                    fontSize: 12,
                  }}
                >
                  {['Symbol', 'Price', 'Tick', 'ATR', 'Raw', 'Snapped'].map((h) => (
                    <div
                      key={h}
                      style={{
                        padding: '8px 12px',
                        background: 'var(--section-bg)',
                        borderBottom: '1px solid var(--border)',
                        fontWeight: 500,
                        color: 'var(--text)',
                      }}
                    >
                      {h}
                    </div>
                  ))}
                  {SIZING_EXAMPLES.map((row, i) => (
                    <div key={row.symbol} style={{ display: 'contents' }}>
                      {[row.symbol, row.price, row.tick, row.atr, row.raw, row.snapped].map((v, j) => (
                        <div
                          key={j}
                          style={{
                            padding: '8px 12px',
                            fontFamily:
                              j === 0
                                ? 'inherit'
                                : 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            color: j === 0 ? 'var(--text)' : 'var(--text-muted)',
                            borderBottom:
                              i === SIZING_EXAMPLES.length - 1 ? 'none' : '1px solid var(--border)',
                          }}
                        >
                          {v}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p style={{ ...TYPE.small, marginTop: 8 }}>
                  All three produce roughly the same visual density (\u224850\u2013100 cells per ATR),
                  which is exactly the goal for multi-asset consistency.
                </p>
              </div>
            </article>

            {/* Implementation note */}
            <article
              style={{
                background: 'color-mix(in srgb, var(--warning) 7%, var(--bg))',
                border: '1px solid var(--border)',
                borderLeft: '2px solid var(--warning)',
                borderRadius: 4,
                padding: '14px 16px',
                marginBottom: 14,
              }}
            >
              <div style={{ marginBottom: 6 }}><Pill tone="warning">Pipeline note</Pill></div>
              <p style={{ ...TYPE.bodyMuted, marginTop: 4 }}>
                Don&apos;t recalculate cell size per tick. Do it <strong>once per bar</strong> (every
                1m for a 1m chart) and broadcast it as part of the bar event. The frontend snaps
                incoming trades to the current cell size. Otherwise cells drift <em>inside</em> a
                bar and you get alignment artifacts at the edges.
              </p>
            </article>

            {/* Multi-asset normalization */}
            <article
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '20px 22px',
                marginBottom: 14,
              }}
            >
              <header style={{ marginBottom: 8 }}>
                <h3 style={TYPE.h3}>Multi-asset caveat: normalize what you compare</h3>
                <p style={{ ...TYPE.bodyMuted, marginTop: 4, fontStyle: 'italic' }}>
                  If you show several symbols side-by-side and want their footprints to look
                  visually comparable, cell-sizing alone isn&apos;t enough.
                </p>
              </header>
              <Field label="Option A" tone="muted">
                <strong>Normalize by cell count.</strong> Force every symbol to exactly 100 cells,
                sized to its own volatility. Shapes match, but cells across symbols represent
                different absolute dollar amounts.
              </Field>
              <Field label="Option B" tone="muted">
                <strong>Normalize by colour intensity.</strong> Keep absolute cell sizes; colour-scale
                volumes against each symbol\u2019s own recent max (not a global max). This is what most
                multi-asset heatmaps actually do.
              </Field>
            </article>
          </Section>

          <Section id="principles" eyebrow="Part 4" title="General principles">
            <ul style={{ ...TYPE.body, paddingLeft: 20, lineHeight: 1.85, marginTop: 8 }}>
              <li>
                <strong>Confluence is critical.</strong> Never trade one signal — combine order flow
                with price structure (support/resistance, broken levels, prior day H/L).
              </li>
              <li>
                <strong>Context changes meaning.</strong> The same pattern is opposite signals at
                support vs resistance, or at trend start vs trend end.
              </li>
              <li>
                <strong>Order flow leads price.</strong> Delta, imbalance, and absorption often show
                the winning side before the candle closes — use it for early entries, but validate.
              </li>
              <li>
                <strong>Absorption beats aggression at levels.</strong> Heavy volume that
                doesn&apos;t move price = a bigger player absorbing. Absorption at a level =
                reversal probability.
              </li>
              <li>
                <strong>Size your stops, not your conviction.</strong> Even great order-flow setups
                fail. Position size and stop placement determine survival; indicators only create
                edge.
              </li>
            </ul>
          </Section>

          <footer
            style={{
              marginTop: 56,
              paddingTop: 24,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={TYPE.small}>Got it? Try it on the live chart.</span>
            <Link
              href="/strategy/BTCUSDT"
              className="ofx-btn ofx-btn--primary"
              style={{
                padding: '8px 16px',
                borderRadius: 4,
                fontSize: 13,
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Open live chart →
            </Link>
          </footer>
        </main>
      </div>
    </section>
  )
}

// -----------------------------------------------------------------------------
// Layout components
// -----------------------------------------------------------------------------

function Toc() {
  return (
    <aside
      style={{
        position: 'sticky',
        top: 16,
        alignSelf: 'start',
        paddingTop: 4,
      }}
    >
      <div style={{ ...TYPE.eyebrow, marginBottom: 12 }}>On this page</div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <TocGroup title="Indicators" items={INDICATORS.map((i) => ({ id: i.id, label: i.name }))} />
        <TocGroup title="Strategies" items={STRATEGIES.map((s) => ({ id: s.id, label: s.title }))} />
        <TocGroup
          title="Cell sizing"
          items={[
            ...SIZING_METHODS.map((m) => ({ id: m.id, label: m.name })),
            { id: 'sizing-hybrid', label: 'Recommended hybrid' },
          ]}
        />
        <TocGroup title="Principles" items={[{ id: 'principles', label: 'General principles' }]} />
      </nav>
    </aside>
  )
}

function TocGroup({ title, items }: { title: string; items: { id: string; label: string }[] }) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: 'var(--text-muted)',
          marginBottom: 8,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        {title}
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it) => (
          <li key={it.id}>
            <a
              href={`#${it.id}`}
              className="ofx-toc-link"
              style={{
                fontSize: 12.5,
                color: 'var(--text-subtle)',
                textDecoration: 'none',
                display: 'block',
                padding: '2px 0 2px 10px',
                borderLeft: '2px solid transparent',
                marginLeft: -12,
                lineHeight: 1.4,
              }}
            >
              {it.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Section({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string
  eyebrow: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section id={id} style={{ marginBottom: 56, scrollMarginTop: 16 }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ ...TYPE.eyebrow, marginBottom: 6 }}>{eyebrow}</div>
        <h2 style={TYPE.h2}>{title}</h2>
      </header>
      {children}
    </section>
  )
}

// -----------------------------------------------------------------------------
// Card components
// -----------------------------------------------------------------------------

function IndicatorCard({ ind }: { ind: Indicator }) {
  return (
    <article
      id={ind.id}
      className="ofx-card"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: '20px 22px',
        marginBottom: 14,
        scrollMarginTop: 16,
      }}
    >
      <header style={{ marginBottom: 8 }}>
        <h3 style={TYPE.h3}>{ind.name}</h3>
        <p style={{ ...TYPE.bodyMuted, marginTop: 4, fontStyle: 'italic' }}>{ind.oneLiner}</p>
      </header>
      <p style={{ ...TYPE.small, fontStyle: 'italic', marginTop: 8 }}>{ind.chartElement}</p>
      <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <Field label="What" tone="muted">
          {ind.what}
        </Field>
        <Field label="Identify" tone="warning">
          {ind.howToIdentify}
        </Field>
      </div>
      <ExampleBox>{ind.example}</ExampleBox>
      <div style={{ marginTop: 6 }}>
        <Field label="Profit" tone="positive">
          {ind.profit}
        </Field>
        <Field label="Loss" tone="negative">
          {ind.loss}
        </Field>
      </div>
    </article>
  )
}

function SizingCard({ m }: { m: SizingMethod }) {
  return (
    <article
      id={m.id}
      className="ofx-card"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: '20px 22px',
        marginBottom: 14,
        scrollMarginTop: 16,
      }}
    >
      <header style={{ marginBottom: 8 }}>
        <h3 style={TYPE.h3}>{m.name}</h3>
        <p style={{ ...TYPE.bodyMuted, marginTop: 4, fontStyle: 'italic' }}>{m.oneLiner}</p>
      </header>
      <pre
        style={{
          ...TYPE.mono,
          marginTop: 12,
          padding: '12px 14px',
          background: 'var(--section-bg)',
          border: '1px solid var(--border)',
          borderRadius: 4,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {m.formula}
      </pre>
      <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <Field label="Pros" tone="positive">{m.pros}</Field>
        <Field label="Cons" tone="negative">{m.cons}</Field>
        <Field label="Use when" tone="muted">{m.whenToUse}</Field>
      </div>
    </article>
  )
}

function StrategyCard({ s }: { s: Strategy }) {
  return (
    <article
      id={s.id}
      className="ofx-card"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: '20px 22px',
        marginBottom: 14,
        scrollMarginTop: 16,
      }}
    >
      <header style={{ marginBottom: 8 }}>
        <h3 style={TYPE.h3}>{s.title}</h3>
        <p style={{ ...TYPE.bodyMuted, marginTop: 4, fontStyle: 'italic' }}>{s.oneLiner}</p>
      </header>
      <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <Field label="Identify" tone="warning">
          {s.howToIdentify}
        </Field>
      </div>
      <ExampleBox>{s.example}</ExampleBox>
      <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 12, marginTop: 14 }}>
        <div style={{ paddingTop: 2 }}>
          <Pill tone="muted">Setup</Pill>
        </div>
        <ol style={{ ...TYPE.bodyMuted, margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          {s.setup.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>
      <Field label="Entry" tone="muted">
        {s.entry}
      </Field>
      <Field label="Wins" tone="positive">
        {s.wins}
      </Field>
      <Field label="Loses" tone="negative">
        {s.loses}
      </Field>
    </article>
  )
}
