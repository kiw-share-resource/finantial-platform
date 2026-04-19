# Spec — Strategy Deep-Dive Sidebar Redesign

**Date:** 2026-04-19
**Status:** Design — awaiting user review before plan is written.
**Touches:** apps/folio strategy section (routes, layouts, components).
**Does not touch:** apps/strategy-api, Prisma schema, `Strategy` Protocol, backtest engine internals, Feature Inspector content.

---

## 1. Goal

Make each strategy a self-contained workspace. Turn `/strategy` into a pure hub (strategy card grid, unchanged) and treat `/strategy/<strategy-id>/…` as a deep-dive with a persistent left sidebar surfacing the four things a user actually does with a strategy: **look at it, read about it, backtest it, run it live.** Today's scattered routes (`/strategy/[symbol]`, `/strategy/backtest`, `/strategy/order-flow`) collapse into that shell.

Primary user experience change: the Feature Inspector stops being a hidden drawer and becomes a permanent right column on the chart page. Secondary change: Documentation gains three sub-pages (Reference, Release plan, Versions) behind a secondary sidebar.

## 2. Scope

### In
- New shell `apps/folio/src/app/strategy/[strategyId]/layout.tsx` rendering the primary sidebar.
- New shell `apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx` rendering the secondary sidebar.
- New routes:
  - `/strategy/[strategyId]/chart/[symbol]` (replaces `/strategy/[symbol]`)
  - `/strategy/[strategyId]/docs/reference` (replaces `/strategy/order-flow`)
  - `/strategy/[strategyId]/docs/release-plan` (new)
  - `/strategy/[strategyId]/docs/versions` (new)
  - `/strategy/[strategyId]/backtest` + `/backtest/[id]` (replaces `/strategy/backtest…`)
  - `/strategy/[strategyId]/live` (new placeholder for Spec #4)
- Feature Inspector becomes an inline right column on the chart page; existing `FeatureInspectorDrawer` component retires.
- 308 redirects from the old paths to the new paths.
- Hub `/strategy` card "Open" button now links into `/strategy/order-flow/chart/BTCUSDT` (first available symbol).

### Out
- No new strategies. `order-flow` is the only `strategyId` until Spec #4 adds a registry.
- No backend/API changes. All routes that exist today keep their shape.
- No change to `FeatureAggregator`, `BacktestRunner`, `load_trades`, or any Python code.
- Live trading gets a single placeholder page — no runner, no alert feed (Spec #4).
- The old top `Nav` (app switcher, theme, user) stays as the global shell across folio + strategy.

## 3. Information Architecture

```
/strategy                                    hub (unchanged)
/strategy/order-flow                         → redirect /chart/BTCUSDT
/strategy/order-flow/chart/:symbol           primary sidebar + main (chart + features)
/strategy/order-flow/docs                    → redirect /docs/reference
/strategy/order-flow/docs/reference          primary + secondary + reference content
/strategy/order-flow/docs/release-plan       primary + secondary + release plan
/strategy/order-flow/docs/versions           primary + secondary + changelog
/strategy/order-flow/backtest                primary + form + run list
/strategy/order-flow/backtest/:id            primary + run results
/strategy/order-flow/live                    primary + placeholder
```

### Redirects (308, `apps/folio/next.config`)
```
/strategy/:symbol           → /strategy/order-flow/chart/:symbol
/strategy/backtest          → /strategy/order-flow/backtest
/strategy/backtest/:id      → /strategy/order-flow/backtest/:id
```

`/strategy/order-flow` now belongs to the new dynamic route `[strategyId]`. Its `page.tsx` redirects to `/chart/:defaultSymbol`. Users who had bookmarked the old guide at `/strategy/order-flow` therefore land on the chart + features view; Documentation is one click away in the sidebar. We accept this mild discoverability trade-off instead of maintaining a special-case legacy redirect.

## 4. Layout

### Primary sidebar — `[strategyId]/layout.tsx`

Fixed width `160 px`, full-height panel with the existing `var(--card)` / `var(--border)` tokens. Structure top-to-bottom:

1. **Back link** — `← back to strategies`. 11 px, `var(--text-muted)`. Hover lifts to `var(--section-bg)`. Separated from the section list by a 1 px `var(--border)` divider.
2. **Strategy name eyebrow** — 9 px uppercase `0.12em` `var(--text-muted)`, e.g. `Order Flow`. Reads from a small registry map keyed by `strategyId`.
3. **Section list** — 4 rows: `Chart & features`, `Documentation`, `Backtest`, `Live trading`. Each row: 12 px label, 8×10 padding, 2 px left accent on active (`var(--positive)`), `var(--section-bg)` on hover. Active row carries `aria-current="page"`. Live-trading row shows a 9 px `soon` pill and is still clickable (it routes to the placeholder page).

`<nav aria-label="Strategy sections">`. Active item is decided by Next.js `usePathname()` matching the first path segment under `[strategyId]/`.

### Secondary sidebar — `[strategyId]/docs/layout.tsx`

Only appears under Documentation. Fixed `140 px`, lighter background (`var(--section-bg)`), same eyebrow-then-list shape. Rows: `Reference`, `Release plan`, `Versions`. Same active-row treatment.

### Main panel
Flex-grow, the existing content of each page. No external max-width so the chart view can fill the screen. Individual pages may cap their own measure (Reference page keeps the 960 px readable measure from the current guide).

### Chart page — the one visual change beyond nav

The page currently at `/strategy/[symbol]` — footprint + volume profile + delta rows + cumulative delta + divergence — becomes the left side of a **2-column grid** with the Feature Inspector as the right column (`320 px`). The existing `FeatureInspectorDrawer` is replaced by a new `FeatureInspectorPanel` (same contents: the 8 `FeatureCard`s, same `featureExplanations.ts`, same `Sparkline`). No drawer state, no open/close — permanent visibility. The LocalStorage `strategy.featureDrawer.open` key is removed.

Toolbar keeps the existing symbol picker, interval picker, and replay form in the content header.

## 5. Per-section content

### Chart & features — `/chart/[symbol]`
The current `/strategy/[symbol]` page unchanged, minus the drawer, plus the permanent feature column. Chart charts, toolbar, breadcrumb all stay. Symbol routing now comes from `params.symbol`.

### Documentation → Reference — `/docs/reference`
The current `/strategy/order-flow` page verbatim: indicator cards, TOC, deep-link anchors for each indicator. Feature Inspector "Learn more →" links already point at `/strategy/order-flow#<anchor>`; those need updating to `/strategy/order-flow/docs/reference#<anchor>`.

### Documentation → Release plan — `/docs/release-plan` *(new)*
Static list of upcoming specs seeded from the roadmap doc (`apps/folio/docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` §16). Entries:

| Spec | Title | Status |
|---|---|---|
| #2.5 | Historical bulk ingest (binance.vision) | shipped as notebook/CLI |
| #3 | Backtest engine | shipped |
| #3.1 | Dataset catalog | planned |
| #4 | Strategy Runner + Signals | planned |
| #5 | Paper Trading | planned |
| #6+ | Live trading, multi-exchange, … | future |

Single markdown-like page; no data layer, just content.

### Documentation → Versions — `/docs/versions` *(new)*
Reverse-chronological changelog. Entries seeded from the shipped specs (Spec #2, Spec #3, plus subsequent polish commits like the notebook and the DuckDB UI). Each entry: date, spec id, title, 1-sentence summary, optional commit SHA(s). Static content; maintained by hand going forward.

### Backtest — `/backtest` + `/backtest/[id]`
Move the current `/strategy/backtest` and `/strategy/backtest/[id]` pages verbatim under the new path. API routes stay at `/api/strategy/backtest` (unchanged). `router.push()` calls in the form update to the new URL.

### Live trading — `/live` *(new)*
Single centred panel: disabled symbol + strategy selector, plum-tinted "Strategy runner lands in Spec #4" banner, no buttons. Uses the same `BacktestForm`-shape selectors for consistency.

## 6. File changes

### Created
```
apps/folio/src/app/strategy/[strategyId]/layout.tsx                  primary sidebar + back link
apps/folio/src/app/strategy/[strategyId]/page.tsx                    redirect to /chart/:defaultSymbol
apps/folio/src/app/strategy/[strategyId]/chart/[symbol]/page.tsx     moved + 2-column layout
apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx             secondary sidebar
apps/folio/src/app/strategy/[strategyId]/docs/page.tsx               redirect to /docs/reference
apps/folio/src/app/strategy/[strategyId]/docs/reference/page.tsx     moved from /strategy/order-flow
apps/folio/src/app/strategy/[strategyId]/docs/release-plan/page.tsx  new
apps/folio/src/app/strategy/[strategyId]/docs/versions/page.tsx      new
apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx           moved
apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx      moved
apps/folio/src/app/strategy/[strategyId]/live/page.tsx               new placeholder
apps/folio/src/components/strategy/StrategySidebar.tsx               primary-sidebar component
apps/folio/src/components/strategy/DocsSidebar.tsx                   secondary-sidebar component
apps/folio/src/components/strategy/FeatureInspectorPanel.tsx         inline variant of the drawer
apps/folio/src/components/strategy/strategyRegistry.ts               { id, name, defaultSymbol } map
apps/folio/tests/strategy/StrategySidebar.test.tsx
apps/folio/tests/strategy/DocsSidebar.test.tsx
apps/folio/tests/strategy/FeatureInspectorPanel.test.tsx
```

### Modified
```
apps/folio/src/app/strategy/layout.tsx                               Nav links trimmed to "Home"
apps/folio/src/app/strategy/page.tsx                                 card "Open" points at /order-flow/chart/BTCUSDT
apps/folio/src/components/strategy/featureExplanations.ts            guideAnchor paths updated
apps/folio/next.config                                                308 redirects
```

### Removed
```
apps/folio/src/app/strategy/[symbol]/                                (content moved)
apps/folio/src/app/strategy/order-flow/                              (content moved)
apps/folio/src/app/strategy/backtest/                                (content moved)
apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx        replaced by Panel
apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx            replaced
```

## 7. Design principles — how each applies

| Principle | Applied as |
|---|---|
| Consistency | All new sidebars/panels use existing `var(--card)`, `var(--border)`, `var(--positive)`, `var(--text-muted)`. 10 px uppercase `0.12em` eyebrow, 300-weight titles, 12 px muted body. No new tokens. |
| Visual hierarchy | Primary sidebar has higher visual weight (thicker left accent, darker active text). Secondary sidebar lighter (`var(--section-bg)` bg, thinner accent, smaller label). Back link is subordinate (11 px muted) compared to section labels (12 px). |
| Proximity | Four section links packed tight. Back link separated by divider. Docs sub-pages grouped in their own panel, not mixed with primary. |
| Simplicity | 160 px primary, fixed, no collapse UI. One way to navigate. Secondary sidebar appears only where it's needed (Docs), invisible everywhere else. |
| Accessibility | `<nav aria-label>`, `aria-current="page"`, keyboard focus inherits from existing `:focus-visible` globals, 36 px min row height for touch, WCAG-AA contrast from theme vars (already audited). |
| Feedback | Hover `var(--section-bg)`. Active `var(--positive)` accent. `Link prefetch` for instant nav (< 100 ms, under Doherty). Live-trading "soon" pill sets expectations before the click. |
| Progressive disclosure | Feature Inspector card expandable "+ What is this?" kept. Documentation content drills from side-nav → sub-section. Live trading shows only symbol/strategy, not fake order buttons. |
| User-centricity | Permanent feature column solves "I didn't see the drawer" pain. Secondary sidebar keeps Release plan + Versions close to their parent Documentation, not scattered. |

## 8. Testing

- **Unit** — `StrategySidebar` renders 4 rows; `aria-current` flips with pathname; back link points at `/strategy`. `DocsSidebar` renders 3 rows; active row respects pathname. `FeatureInspectorPanel` renders 8 cards (same tests as the drawer, minus open/close).
- **Integration** — snapshot tests for each of the 8 routes: primary sidebar present, secondary present only for `/docs/*`. A single Playwright test (if e2e is wired) navigates the full flow: hub → card → chart → features visible → click sidebar Documentation → Reference renders → sub-sidebar to Release plan → back link to hub.
- **Redirects** — 308 responses for each old URL, location header correct. Covered by a Next.js unit test against `next.config` or by a Playwright assertion.

## 9. Done criteria

- [ ] `/strategy/order-flow/chart/BTCUSDT` renders footprint + Feature Inspector side-by-side; no drawer component in the tree.
- [ ] All four primary sidebar links work; `aria-current` updates; back link returns to `/strategy`.
- [ ] `/strategy/order-flow/docs/reference` renders the indicator content; secondary sidebar shows `Reference` active. Switching to `Release plan` / `Versions` updates the secondary `aria-current` in place.
- [ ] Feature Inspector "Learn more →" lands on the right anchor within `/docs/reference`.
- [ ] `/strategy/BTCUSDT`, `/strategy/backtest`, `/strategy/backtest/<id>`, `/strategy/order-flow` (legacy) all 308-redirect.
- [ ] Hub card opens `/strategy/order-flow/chart/BTCUSDT`.
- [ ] `pnpm -F folio test` green (component suites + redirect test).
- [ ] `pnpm -F folio lint` green; `npx tsc --noEmit` clean on all new/moved files.
- [ ] Manual smoke test in both light and dark themes — sidebars, accents, hovers all legible.

## 10. Future work hooked here

- Spec #4 (Strategy Runner) replaces `[strategyId]/live` with a real runner UI: alert feed, manual-execute buttons, AI-gate toggle. The sidebar shell stays identical.
- When multiple strategies exist, `strategyRegistry` grows and the hub card grid shows more than one entry. The `[strategyId]` route already parameterises the whole shell — no structural change needed.
- Docs/Release plan could later be driven by a JSON file auto-generated from spec frontmatter; manual content is fine until that friction appears.
