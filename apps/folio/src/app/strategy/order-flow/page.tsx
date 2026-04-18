import Link from 'next/link'

const SECTION_STYLE: React.CSSProperties = {
  border: '1px solid #2a2a2a',
  borderRadius: 6,
  padding: 16,
  marginBottom: 12,
  background: '#0f0f0f',
}

const HEADING: React.CSSProperties = { fontSize: 15, margin: '0 0 8px', color: '#eee' }
const SUB: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted, #8a8276)', marginTop: 6, lineHeight: 1.6 }
const TAG: React.CSSProperties = {
  display: 'inline-block',
  fontSize: 9,
  textTransform: 'uppercase',
  letterSpacing: 1,
  padding: '2px 6px',
  borderRadius: 3,
  marginRight: 6,
}
const GREEN_TAG: React.CSSProperties = { ...TAG, background: '#0e2e26', color: '#4fdb9f' }
const RED_TAG: React.CSSProperties = { ...TAG, background: '#2e1414', color: '#ff8078' }
const BLUE_TAG: React.CSSProperties = { ...TAG, background: '#142838', color: '#8ab4f8' }
const AMBER_TAG: React.CSSProperties = { ...TAG, background: '#2a2210', color: '#e8c15a' }

const EXAMPLE_BOX: React.CSSProperties = {
  marginTop: 10,
  padding: '10px 12px',
  background: '#161410',
  border: '1px solid #2a2614',
  borderRadius: 4,
  fontSize: 12,
  color: '#c9bda0',
  lineHeight: 1.65,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
}

interface Indicator {
  name: string
  chartElement: string
  what: string
  howToIdentify: string
  example: string
  profit: string
  loss: string
}

const INDICATORS: Indicator[] = [
  {
    name: 'Footprint cells (Bid × Ask)',
    chartElement: 'Each rectangle inside a candle column — `15 × 24` format shows bid volume on the left, ask volume on the right.',
    what: 'One cell per price bucket. Left number = volume sold at that price (aggressors hit the bid). Right number = volume bought at that price (aggressors lifted the ask). Green cell when ask > bid (buyers strong), red when bid > ask (sellers strong).',
    howToIdentify:
      'Look at the two numbers inside each cell. If the RIGHT number (ask) is visibly bigger → green tint → buyers pressed. If the LEFT number (bid) is bigger → red tint → sellers pressed. The bigger the difference between the two, the stronger the sentiment. Cells where one side is near-zero while the other is large = extreme one-way flow.',
    example:
      'Cell at price 65,020 shows `8 × 47` → 8 contracts sold (bid), 47 bought (ask) — ratio ~6:1 buyers. Cell tint is medium green. The next candle\'s cell at the same price shows `3 × 52` — buyers still dominant. Two consecutive buyer-dominated cells at 65,020 = building support. Bias: look for a long entry on the next retest of 65,020.',
    profit:
      'Cells where ask ≫ bid mark accumulation — support candidates. Cells where bid ≫ ask mark distribution — resistance candidates. Enter in the direction of dominance when price retests the level.',
    loss:
      'A single imbalanced cell is noise. Trading off one cell without price-structure confirmation loses often. Single imbalances can also be stop-runs that immediately reverse.',
  },
  {
    name: 'High Volume Node (HVN)',
    chartElement: 'The black-outlined cell inside a candle — the price bucket with the most total volume that minute.',
    what: 'Marks the price level where the most trades happened in that interval. Represents where participants were most willing to transact.',
    howToIdentify:
      'Scan each candle column for exactly ONE cell with a thick black border — that\'s the HVN for that candle. Then look horizontally: if the same price row has black-outlined cells across 2+ adjacent candles, you\'ve found an "aligned HVN" (a Double/Triple Node) — a much stronger S/R zone. Also cross-check against the volume profile on the left: the longest bar = the session-wide HVN (Point of Control).',
    example:
      'Candles at 10:03, 10:04, 10:05 all have their black-outlined HVN cell at price 65,000 — three consecutive candles chose the same HVN price. That\'s a Triple Node → strong support. When price pulls back to 65,000 at 10:08, take a long with stop just below the low of the HVN candles.',
    profit:
      'HVNs act as magnets — price tends to return to them. When HVNs align across adjacent candles at the same price, they form strong support/resistance zones. Fade moves away from aligned HVNs; buy/sell bounces at them.',
    loss:
      'A standalone HVN can be a liquidity-grab followed by a reversal — institutions dumping into retail bids. Avoid trading a single HVN without adjacent-candle alignment or other confluence.',
  },
  {
    name: 'Stacked imbalance (bright cells)',
    chartElement: 'Cells rendered in bright green (`#4fdb9f`) or bright red (`#ff8078`) at 90% opacity, when one side is ≥ 3× the other.',
    what: 'When one side of the order flow dominates a cell by 3:1 or more, the cell highlights. 3+ stacked imbalance cells in a row = one side in total control.',
    howToIdentify:
      'Bright-green or bright-red cells stand out from the muted default palette — they look almost neon. Then check if 3 or more such cells line up VERTICALLY in one candle (that\'s a stacked imbalance). Stack direction matters: bright-green cells stacking upward from the candle\'s low = aggressive buying; bright-red cells stacking downward from the high = aggressive selling.',
    example:
      'Candle at 11:15 has 4 bright-green cells stacked contiguously from 65,080 up to 65,120, each showing `5 × 60` or similar (≥12:1 ask dominance). Aggressive buyers ripped through every level. The next candle opens at 65,125 — enter long on that open, target the next resistance, stop back inside the stack at 65,080.',
    profit:
      'Early trend initiation — stacked bright-green cells at the start of an up-move confirm aggressive buyer control. Enter with the trend before it extends. Also strong reversal confirmation when stacks appear near a major level.',
    loss:
      'Stacked imbalances at trend extremes can be exhaustion — the last aggressive buyers/sellers getting trapped before a reversal. Buying a stacked-green setup at resistance often ends with the move failing immediately.',
  },
  {
    name: 'Volume Profile (left column)',
    chartElement:
      'Horizontal bars on the left — green (ask) on top of red (bid) per price bucket — aggregated across all visible candles. Numbers on the far left show the total volume at each price.',
    what: 'Sums every cell across the visible window, so you see which prices received the most trade activity across the whole session (not just one candle).',
    howToIdentify:
      'Find the LONGEST bar in the profile — that\'s the Point of Control (POC), the most-traded price. Look for PEAKS (local maxima) — those are High Volume Nodes. Look for GAPS or very short bars — those are Low Volume Nodes (LVN). Check the color split on each bar: mostly green = buyers dominated that price, mostly red = sellers dominated. Cross-check the totals on the left with the footprint cells — the profile bar at a price equals the SUM of every cell at that price across all visible candles.',
    example:
      'Profile shows a long bar at 65,050 (total 1,840 — by far the longest) — that\'s the POC. Right above it, the bar at 65,120 is tiny (total 95) — an LVN. Implication: price spent most of its time "accepted" at 65,050, but flew through 65,120. When price is above 65,120 and retraces, expect it to snap down fast through the LVN back toward 65,050.',
    profit:
      'Longest bar = Point of Control (POC) — the most-traded price. Use POC as a fair-value anchor — price tends to return to it. Regions of short/thin bars = low-volume nodes (LVN); price moves through them fast — set targets past LVNs for quick profits.',
    loss:
      'Profile is backward-looking. Volume clusters from yesterday may not hold today if the fundamental regime changed. Buying into a POC during a strong trend reversal = catching a falling knife.',
  },
  {
    name: 'Delta (per candle)',
    chartElement: 'The colored number directly under each candle column — e.g. `+42` (green) or `-18` (red).',
    what: 'Sum of ask_vol − bid_vol across every level in that candle. Positive = net buyers dominant that minute. Negative = net sellers dominant.',
    howToIdentify:
      'Read the delta number\'s SIGN (green `+` = buyers won the minute, red `−` = sellers won). Compare delta SIGN vs price DIRECTION: if they agree (green candle + positive delta, or red candle + negative delta) → trend is healthy. If they disagree (green candle + negative delta = price up but sellers pressed) → absorption or weakness. Compare MAGNITUDE to total volume below: delta near zero on a big-volume candle = balanced fight.',
    example:
      'Candle closes higher (green price candle) and delta reads `+280` → buyers were in control AND price moved up. Trend is clean; no hidden seller absorption. Contrast: if price closed higher but delta read `−180`, that\'s a warning — price went up even though sellers were aggressive, meaning a bigger passive buyer absorbed the sellers; reversal risk.',
    profit:
      'Strong positive delta on a green candle confirms the up-move is real (buyers, not just stops hitting). Matching sign = trend is healthy.',
    loss:
      'High delta without price movement = absorption — aggressors are getting filled but price isn\'t going anywhere. That\'s the opposite side quietly absorbing all the aggression, and a reversal is often imminent.',
  },
  {
    name: 'Total Volume (per candle)',
    chartElement: 'The grey number under each candle (below the delta) — total trade volume for that minute.',
    what: 'Sum of all trades in the candle. Context for how "real" the move was — low volume = noise; high volume = conviction.',
    howToIdentify:
      'Compare across candles: a candle whose volume number is 2–3× the recent average is a "volume spike" — usually at reversals or breakouts. A candle whose volume is tiny compared to neighbors = low participation, move can easily reverse. Always pair with delta: high volume + strong delta = conviction; high volume + flat delta = fight (no clear winner yet).',
    example:
      'Recent candles average ~400 volume per minute. New candle prints 1,150 — a 2.9× spike. If that candle also closed green with delta `+620`, it\'s a conviction breakout — follow-through likely. If the same volume spike closed with delta near zero (`+12`), it\'s a battle candle — wait for the next 1–2 candles to reveal the winner.',
    profit: 'Breakouts on high volume are more reliable than breakouts on low volume.',
    loss:
      'High volume alone isn\'t directional — a huge volume bar with balanced delta tells you there\'s a fight; don\'t assume direction without further confirmation.',
  },
  {
    name: 'Cumulative Delta',
    chartElement: 'The separate line panel below the footprint — green when rising, red when falling, dashed line at zero.',
    what: 'Running sum of every candle\'s delta across the session. Tells you which side has been in control cumulatively over time — independent of price.',
    howToIdentify:
      'Follow the line\'s overall SLOPE, not individual points. Sustained green up-slope = cumulative buying pressure building. Sustained red down-slope = cumulative selling. Look for line CROSSINGS of the dashed zero line — those mark regime shifts between buyer-dominated and seller-dominated flow. Sharp vertical spikes = sudden large aggressors (institutional prints).',
    example:
      'Over 30 minutes the CumΔ line rises steadily from 0 to +1,250 (green the whole way) — buyers have been in cumulative control. Price pulls back 0.15% on the next candle but CumΔ only ticks down to +1,180 — buyers still net-positive. This pullback is likely a dip-buy opportunity, not a reversal; the underlying order flow hasn\'t flipped.',
    profit:
      'Rising cumulative delta during a pullback = buyers absorbing — continuation is likely. Use delta direction to confirm or reject price setups.',
    loss:
      'Divergences can persist for a long time before price finally follows. A rising cumulative delta while price falls is a warning of reversal, but can persist for hours and take you out on stop first.',
  },
  {
    name: 'Delta Divergence (bottom panel)',
    chartElement:
      'The panel at the very bottom — blue price line on the left axis, green/red cumulative-delta line on the right axis. Watch when the lines trend opposite directions.',
    what:
      'Price vs cumulative delta overlaid on one chart. A visual divergence alarm: when price moves up but cumΔ moves down (or vice versa), the move lacks order-flow support.',
    howToIdentify:
      'Draw a mental line through recent highs (or lows) on the PRICE curve, then do the same on the CUMULATIVE DELTA curve. If they slope the same way → aligned, no signal. If they slope oppositely → divergence. Classic patterns: price makes higher-high while cumΔ makes lower-high = bearish divergence; price makes lower-low while cumΔ makes higher-low = bullish divergence. Count at least 2 matching pivots before calling it a divergence — one pivot is noise.',
    example:
      'Price prints a low at 64,850 (10:12), rallies, then prints a new lower low at 64,810 (10:24). Over the same span, CumΔ made a low of −420 at 10:12 but only reached −280 at 10:24 — a HIGHER low despite price going lower. Bullish divergence confirmed: aggressive selling was weaker on the second leg. Take a long at the next retest of 64,810 support, stop below 64,800, target the prior swing high.',
    profit:
      'Bullish divergence: price making new lows while cumΔ rises = hidden buying; high-probability long at the next support touch. Bearish divergence: price making new highs while cumΔ falls = hidden selling; high-probability short at the next resistance touch.',
    loss:
      'News spikes create fake divergences. A vicious news candle can reverse an apparent divergence in seconds, taking out tight stops. Wait for the divergence to resolve at a known level — don\'t trade it in the middle of a range.',
  },
]

interface Strategy {
  title: string
  summary: string
  howToIdentify: string
  example: string
  setup: string[]
  entry: string
  wins: string
  loses: string
}

const STRATEGIES: Strategy[] = [
  {
    title: 'Volume Cluster Pullback',
    summary: 'Use heavy volume zones as support/resistance; enter on pullback.',
    howToIdentify:
      'In Volume mode, scan for a vertical run of cells with unusually large numbers (or a very long bar in the volume profile). The cluster should stand out from surrounding cells by at least 2× their magnitude. After the cluster forms, wait 1–2 candles for price to move away — then watch for a return toward the cluster price.',
    example:
      'Uptrend. At 14:30 a cluster forms at 65,000–65,020 with cells showing 280, 340, 290 in Volume mode (surrounding candles are averaging 80). Price rallies to 65,110 over the next 2 candles. At 14:33 price pulls back and touches 65,010 (the middle of the cluster). Enter long at 65,010, stop at 64,990 (below cluster), target 65,110 (recent high).',
    setup: [
      'Switch FootprintChart to Volume mode (single-number per cell).',
      'Identify a cluster of dark/heavy cells at a price (likely an institutional entry area).',
      'Wait for price to move away by 1–2 candles, then return.',
    ],
    entry:
      'Enter in the direction of the previous trend when price touches the cluster. Up-trend + cluster retest → Long. Down-trend → Short.',
    wins: 'Institutions defend the level, price bounces, you ride the continuation.',
    loses:
      'Price slices through the cluster without reaction → the level has already been consumed. Stop out quickly; don\'t add to a loser.',
  },
  {
    title: 'Stacked-Imbalance Breakout',
    summary: 'Follow directional control when 3+ adjacent cells show 3:1 imbalance.',
    howToIdentify:
      'Inside a single candle, count 3 or more cells vertically that are rendered in BRIGHT green (or bright red) at high opacity — these are the 3:1+ imbalance cells. The stack must run contiguously (no neutral cell breaking the run). Bright-green stacks near the top of the candle or pushing through a level = breakout signal.',
    example:
      'Price is ranging 64,950–65,050 for 20 minutes. At 09:47 a candle prints with 4 contiguous bright-green cells at 65,050, 65,060, 65,070, 65,080 — each cell shows `4 × 55` or similar. Aggressive buyers punched through the top of the range. Candle closes at 65,085. Enter long on the open of the 09:48 candle, stop at 65,040 (just below the stack), target 65,200 (measured-move projection).',
    setup: [
      'Watch for bright-green cells stacking vertically at the top of a candle\'s range (or bright-red at the bottom).',
      'Confirm the imbalance appears AT or BREAKING a known level.',
    ],
    entry:
      'Enter on the close of the candle that completes the stack, in the direction of the dominant side.',
    wins:
      'The stack signals one side in total control; the move usually extends for several more candles.',
    loses:
      'Stacked imbalances at trend extremes = exhaustion. If the stack appears after a big extended run, it\'s often the last aggressors trapped — fade the trend instead of following it.',
  },
  {
    title: 'Absorption at S/R',
    summary: 'Bilateral heavy volume at a level — buyers/sellers absorbing opposite aggression.',
    howToIdentify:
      'At a known support/resistance price, find a candle (or run of candles) where the cell at that level has LARGE numbers on BOTH sides (bid AND ask) — e.g. `180 × 165`. Volume is high but delta is near zero, and price isn\'t making progress past the level. That\'s absorption: aggressors are getting filled but a larger passive player is eating all their orders.',
    example:
      'Prior-day high at 65,200 — a strong resistance. Price rallies to 65,200 at 11:20. That candle\'s cell at 65,200 shows `240 × 265` (total 505 — massive). Delta on the candle is only `+25` despite that big volume. Price fails to close above 65,200. Absorption confirmed: short at 65,195 on the next candle\'s open, stop at 65,215, target 65,080.',
    setup: [
      'Identify a strong S/R zone (previous HVN, round number, prior day high/low).',
      'As price approaches, watch the footprint cells at the level.',
      'Look for unusually heavy volume on BOTH bid and ask simultaneously — the level is absorbing pressure.',
    ],
    entry:
      'Enter in the direction the level should hold (long at support, short at resistance) once absorption is confirmed.',
    wins:
      'Absorber exhausts the aggressor; price rejects the level and reverses strongly.',
    loses:
      'Absorption fails when the aggressor is deeper than the absorber — level breaks and move accelerates through. Stops must be placed just beyond the level.',
  },
  {
    title: 'Cumulative-Delta Divergence',
    summary: 'Price makes new extreme, cumΔ does not — reversal setup.',
    howToIdentify:
      'On the bottom DeltaDivergence panel, draw mental lines through the recent highs (or lows) on the blue PRICE line AND on the green/red CUMULATIVE DELTA line. Bearish divergence: price makes higher-high, cumΔ makes lower-high (two matching pivots on each required). Bullish divergence: price makes lower-low, cumΔ makes higher-low. Wait for the divergence to complete near a known level; don\'t trade divergences in the middle of a range.',
    example:
      'Bearish div: price makes a swing high at 65,180 (CumΔ reads +1,400), pulls back, then rallies to a NEW high of 65,220 — but CumΔ only reaches +1,180 on that move (lower high). Bearish divergence confirmed near the prior-day high (resistance confluence). Short at 65,210 on the next weak candle, stop at 65,240, target 65,080.',
    setup: [
      'Watch the bottom DeltaDivergenceChart panel.',
      'Price line makes a new high (or low) within a few candles.',
      'Cumulative-delta line does NOT make the corresponding new high (or low) — divergence confirmed.',
    ],
    entry:
      'Enter in the direction of the divergence (fading the price extreme) at the next touch of a support/resistance level.',
    wins:
      'Smart-money positioning opposite retail flow — reversal catches trapped traders and delivers quick PnL.',
    loses:
      'Divergences without a structural level are low-probability. Divergences during news spikes are unreliable. Also: delta can diverge for hours — use tight invalidation, not wide stops.',
  },
]

export default function OrderFlowGuidePage() {
  return (
    <section style={{ maxWidth: 960, margin: '0 auto', padding: '16px 0' }}>
      <Link href="/strategy" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>
        ← strategy
      </Link>

      <div style={{ margin: '12px 0 24px' }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
          Strategy · Order Flow
        </div>
        <h1 style={{ fontSize: 26, margin: '4px 0 6px' }}>Order Flow — Guide</h1>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', maxWidth: 700, lineHeight: 1.6 }}>
          Everything on the live chart explained: what each indicator is, how it makes money, and how it loses
          money. Source material from{' '}
          <a
            href="https://www.trader-dale.com/beginners-guide-to-order-flow-part-1-what-is-order-flow/"
            target="_blank"
            rel="noreferrer"
            style={{ color: '#8ab4f8' }}
          >
            Trader Dale — Parts 1–3
          </a>
          .
        </p>
        <Link
          href="/strategy/BTCUSDT"
          style={{
            display: 'inline-block',
            marginTop: 10,
            padding: '6px 12px',
            border: '1px solid #26a69a',
            borderRadius: 4,
            fontSize: 12,
            color: '#26a69a',
            textDecoration: 'none',
          }}
        >
          Open live chart →
        </Link>
      </div>

      <h2 style={{ fontSize: 18, margin: '24px 0 12px' }}>Indicators on the chart</h2>
      {INDICATORS.map((ind) => (
        <div key={ind.name} style={SECTION_STYLE}>
          <h3 style={HEADING}>{ind.name}</h3>
          <p style={{ ...SUB, fontStyle: 'italic' }}>{ind.chartElement}</p>
          <p style={SUB}>{ind.what}</p>
          <p style={SUB}>
            <span style={BLUE_TAG}>How to identify</span>
            {ind.howToIdentify}
          </p>
          <div style={EXAMPLE_BOX}>
            <span style={{ ...AMBER_TAG, marginBottom: 6, display: 'inline-block' }}>Example</span>
            <div>{ind.example}</div>
          </div>
          <p style={SUB}>
            <span style={GREEN_TAG}>Profits when</span>
            {ind.profit}
          </p>
          <p style={SUB}>
            <span style={RED_TAG}>Loses when</span>
            {ind.loss}
          </p>
        </div>
      ))}

      <h2 style={{ fontSize: 18, margin: '32px 0 12px' }}>Trading strategies</h2>
      {STRATEGIES.map((s) => (
        <div key={s.title} style={SECTION_STYLE}>
          <h3 style={HEADING}>{s.title}</h3>
          <p style={SUB}>{s.summary}</p>
          <p style={SUB}>
            <span style={BLUE_TAG}>How to identify</span>
            {s.howToIdentify}
          </p>
          <div style={EXAMPLE_BOX}>
            <span style={{ ...AMBER_TAG, marginBottom: 6, display: 'inline-block' }}>Example</span>
            <div>{s.example}</div>
          </div>
          <p style={{ ...SUB, fontWeight: 600, marginTop: 10 }}>Setup</p>
          <ol style={{ ...SUB, paddingLeft: 20, margin: 0 }}>
            {s.setup.map((line, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                {line}
              </li>
            ))}
          </ol>
          <p style={{ ...SUB, fontWeight: 600, marginTop: 10 }}>Entry</p>
          <p style={SUB}>{s.entry}</p>
          <p style={SUB}>
            <span style={GREEN_TAG}>Wins</span>
            {s.wins}
          </p>
          <p style={SUB}>
            <span style={RED_TAG}>Loses</span>
            {s.loses}
          </p>
        </div>
      ))}

      <div
        style={{
          ...SECTION_STYLE,
          borderColor: '#3a2a14',
          background: '#1f1108',
          marginTop: 32,
        }}
      >
        <h3 style={HEADING}>General principles (don't skip)</h3>
        <ul style={{ ...SUB, paddingLeft: 20 }}>
          <li>
            <strong>Confluence is critical.</strong> Never trade a single indicator. Combine order-flow signals
            with price structure (support/resistance, broken levels, prior day H/L).
          </li>
          <li>
            <strong>Context matters.</strong> The same pattern means opposite things at support vs resistance, or
            at trend start vs trend end.
          </li>
          <li>
            <strong>Order flow leads price.</strong> Delta, imbalance, and absorption often show the winning side
            before the candle closes — use that edge for early entries, but validate.
          </li>
          <li>
            <strong>Absorption beats aggression at levels.</strong> Heavy volume that doesn't move price = a
            bigger player absorbing. Absorption at a level = reversal probability.
          </li>
          <li>
            <strong>Size your stops, not your conviction.</strong> Even great order-flow setups fail. Position
            size and stop placement determine survival; indicators only determine edge.
          </li>
        </ul>
      </div>
    </section>
  )
}
