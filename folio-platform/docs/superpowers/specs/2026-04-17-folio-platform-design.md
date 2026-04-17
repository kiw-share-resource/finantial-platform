# Folio Platform — Design Spec

Personal finance portfolio tracker with AI-powered statement scanning. Self-hosted Next.js full-stack app with PostgreSQL, Muji-inspired design, and pluggable AI models.

## 1. Overview

### Purpose
Track assets across bank accounts, credit cards, and investment platforms. Users upload statements (PDF or screenshots), AI extracts the data, and the system auto-updates balances and holdings.

### Users
Small group (owner + friends/family) with basic authentication. Not a public product.

### Tech Stack
- **Frontend & Backend:** Next.js (App Router, full-stack TypeScript)
- **Database:** PostgreSQL via Prisma ORM
- **Background Jobs:** pg-boss (uses Postgres, no extra infra)
- **Charts:** Apache ECharts with custom Muji theme
- **AI Scanner:** Strategy pattern — pluggable Gemini, Minimax, Ollama
- **Auth:** NextAuth.js (credentials provider)
- **Hosting:** Self-hosted (VPS)
- **Testing:** TDD approach, test database with Prisma

### Current Accounts
| Platform | Type | Upload Method |
|----------|------|---------------|
| SCB | Bank savings | PDF statement |
| KPlus (KBank) | Bank savings | PDF statement |
| TTB | Credit card | PDF statement |
| UOB | Credit card | PDF statement |
| Dime | Investment (cash + stocks) | Multiple screenshots from app |

---

## 2. Design Language — Muji

### Principles
- Warm earth tones, no cold grays
- Light typography (weight 300 for numbers, 400 body, 500 active nav only)
- Lowercase brand: "folio"
- No icons or emojis — text labels only
- Generous whitespace, thin 1px dividers
- Restrained color: only sage green (positive) and terracotta (negative)

### Color Tokens

#### Light Theme
| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#FAF8F5` | Page background |
| `--card` | `#FFFFFF` | Card background |
| `--border` | `#EDE8E3` | Borders, dividers |
| `--text` | `#3D3531` | Primary text |
| `--text-muted` | `#A09890` | Secondary text, labels |
| `--text-subtle` | `#6B625A` | Tertiary text |
| `--positive` | `#7A9B76` | Gains, income |
| `--negative` | `#C4786A` | Losses, expenses, debt |
| `--warning` | `#C4A55A` | Similar/review items |
| `--warning-bg` | `#FAF0EB` | Warning row background |

#### Dark Theme
| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#1C1A17` | Page background |
| `--card` | `#242119` | Card background |
| `--border` | `#2E2A25` | Borders, dividers |
| `--text` | `#E8E2DA` | Primary text |
| `--text-muted` | `#6B625A` | Secondary text |
| `--positive` | `#8BAF86` | Gains |
| `--negative` | `#C4786A` | Losses (same both themes) |

#### Chart Palette
`['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A']` — Stocks, Crypto, Funds, Gold

### Theme Implementation
- CSS variables on `:root` and `[data-theme="dark"]`
- Toggle in nav bar, persisted to user profile in DB
- `prefers-color-scheme` as default for new users
- Inline script sets theme before paint (no flash)
- Both themes meet WCAG AA contrast ratios (4.5:1 minimum)

---

## 3. Architecture

### System Layers

```
┌─────────────────────────────────────────┐
│          Frontend (Next.js App Router)   │
│  Dashboard · Accounts · Investments     │
│  Upload · Settings                      │
├─────────────────────────────────────────┤
│          Backend (API Routes)           │
│  Auth · CRUD · File Upload · Jobs       │
├──────────────┬──────────────────────────┤
│  PostgreSQL  │  AI Scanner (Strategy)   │
│  (Prisma)    │  Gemini │ Minimax │Ollama│
├──────────────┴──────────────────────────┤
│          External APIs                  │
│  Yahoo Finance · CoinGecko · GoldAPI    │
│  ExchangeRate · SET (Thai funds)        │
└─────────────────────────────────────────┘
```

### Data Model

#### User
```
User { id, email, name, passwordHash, theme, dashboardConfig }
```

#### Account (bank, credit card, cash)
```
Account {
  id, userId, name, type, platformId,
  balance, currency, creditLimit?, dueDate?,
  lastUpdated
}
type: "savings" | "credit_card" | "cash"
```

#### Platform
```
Platform {
  id, name, type, brandColor, priceSource
}
type: "bank" | "credit_card" | "investment"
priceSource: "yahoo" | "coingecko" | "goldapi" | "manual"
```

#### PlatformTemplate
```
PlatformTemplate {
  id, platformId, type, extractFields[], scanPrompt, dedupStrategy
}
type: "bank" | "credit_card" | "investment"
```

#### Transaction
```
Transaction {
  id, accountId, date, description, amount, currency,
  foreignAmount?, foreignCurrency?, fxRate?, fxFee?,
  category?, fingerprint, source
}
source: "scan" | "manual"
```

#### Holding
```
Holding {
  id, userId, platformId, assetSymbol, assetName,
  quantity, costBasis, currency, assetType
}
assetType: "stock" | "etf" | "mutual_fund" | "rmf" | "crypto" | "gold"
```

#### Asset (shared reference)
```
Asset { symbol, name, type, currency, exchange? }
```

#### PriceHistory
```
PriceHistory { id, assetSymbol, price, currency, date, source }
```

#### DashboardConfig (JSON in User)
```
DashboardConfig {
  widgets: { id: string, enabled: boolean, order: number }[],
  preset: "minimal" | "balanced" | "full" | "custom"
}
```

---

## 4. Pages & Features

### 4.1 Dashboard
- **Net Worth** — always visible, largest element (32px, weight 300), monthly change with green/terracotta
- **Asset Breakdown** — 4 cards: Cash, Investments, Credit Cards, Gold. Color-coded dots, percentage of total
- **Widget system** — all charts and sections are toggleable components (see Section 6)
- **Recent Transactions** — last 3-5 with "View all" link
- **Quick Actions** — Upload statement, Add investment, Add account

### 4.2 Accounts
- **Overview** — grouped by type: Bank Accounts, Credit Cards, Investment Platforms
- **Bank accounts** (SCB, KPlus) — balance, monthly change, last updated, brand color badge
- **Credit cards** (TTB, UOB) — outstanding balance, credit limit, utilization bar, due date countdown
- **Investment platforms** (Dime) — holdings count, total value, return %
- **Upcoming section** — payment due dates with countdown
- **Account detail** — click into any account for:
  - Balance history sparkline chart
  - Transaction list grouped by date, filterable (All/In/Out)
  - "Upload statement" prompt at bottom

### 4.3 Investments
- **Portfolio summary** — total value, all-time and daily change
- **Allocation bar** — horizontal bar showing category breakdown
- **Two view modes:**
  - **By Asset** — consolidates same asset across platforms (e.g., BTC on Bitkub + Binance), expandable sub-rows per platform
  - **By Platform** — groups all holdings under each platform with auto/manual badge
- **Each holding shows:** name, units, value (native currency + THB equivalent for foreign), P&L %
- **Auto/Manual badge** — clickable "manual" opens inline price edit
- **Thai gold support** — สลึง/บาททอง units
- **Price sources:** Yahoo Finance (stocks/SET), CoinGecko (crypto), GoldAPI, manual for Thai funds without API

### 4.4 Upload & Scanner
Three-step flow: Upload → Processing → Review

#### Step 1: Upload
- Drop zone for files (PDF for bank/credit, photos for investment platforms)
- **Multi-photo support** — upload multiple screenshots at once (especially for Dime spanning multiple screens)
- AI model selector: pill buttons for Gemini / Minimax / Ollama
- Account/platform selector with "+ New" shortcut

#### Step 2: Processing
- Minimal dot progress indicator (3 dots: upload, scan, review)
- Thin progress bar
- **Live preview** of extracted data as it's found ("Found so far...")
- File name and selected model shown

#### Step 3: Review & Confirm
- **Platform-specific review** (see Section 5)
- Editable results — checkboxes to exclude, inline edit for unknowns
- Deduplication indicators (new / similar / duplicate)
- Dynamic confirm button: "Import N transactions" or "Update N holdings"
- Cancel and Re-scan options

### 4.5 Settings
- **Profile** — name, email, password
- **AI Models** — API keys for Gemini, Minimax. Ollama endpoint URL. Default model selection
- **Widgets** — enable/disable + drag reorder + presets (Minimal/Balanced/Full)
- **Theme** — dark/light toggle (also in nav)

---

## 5. Platform-Specific Capture Flows

### Bank Statement (SCB, KPlus)
- **Input:** PDF
- **Extracts:** date, description, amount (THB), running balance
- **Dedup:** `SHA256(date + amount + normalize(description) + accountId)`
  - Exact match → Duplicate (auto-skip, greyed out, strikethrough)
  - Same date+amount within ±3 days → Similar (flagged, user clicks "same" or "different")
  - No match → New (auto-checked)
- **Normalization:** lowercase, strip whitespace and special chars

### Credit Card Statement (TTB, UOB)
- **Input:** PDF
- **Extracts:** date, merchant, amount (THB), + billing metadata:
  - Due date, minimum payment, credit limit, available credit
  - Foreign currency transactions: original amount, FX rate, FX fee
- **Foreign transactions:** highlighted row, shows "USD $42.99 · rate 35.10" with FX fee
- **Dedup:** same fingerprint approach as bank

### Investment Portfolio (Dime)
- **Input:** Multiple screenshots (photos) from the Dime app
- **Multi-image processing:** AI processes all photos together, merges into single result
- **Extracts 4 data types:**
  - THB Cash → maps to Account (cash type)
  - USD Cash → maps to Account (cash type, USD currency)
  - THB Holdings (funds like K-EQUITY, SCBRMLEQ) → Holding[]
  - USD Holdings (stocks like AAPL, MSFT, VOO) → Holding[]
- **Each holding:** asset name, ticker, units, cost basis, current value, currency, asset type, unrealized P&L
- **Dedup:** match by ticker on platform → update existing (not append). New tickers get added. Cash balances always replace.
- **Review grouped by currency:** THB section and USD section shown separately. USD shows dollar value + THB equivalent.

### Adding New Platforms
Define a `PlatformTemplate` with:
- Extract fields list
- AI prompt tuned for that platform
- Dedup strategy
- No scanner code changes needed

---

## 6. Widget System

### Architecture
Each chart/section is a self-contained React component registered in a widget registry.

```typescript
interface Widget {
  id: string              // "portfolio-area", "allocation-donut"
  name: string            // "Portfolio Chart"
  description: string     // "Value over time"
  component: Component    // React component
  defaultEnabled: boolean
  alwaysOn?: boolean      // true for Net Worth only
  size: "full" | "half"   // grid placement
}
```

### Inline Controls
Every widget has hover controls (top-right corner):
- **⠿** Drag to reorder (via @dnd-kit/sortable)
- **⤢** Expand to full width
- **✕** Hide (with 5-second undo toast)
- Controls hidden by default, appear on hover (desktop) / long-press (mobile)
- Keyboard accessible: Tab to controls, Enter to activate

### Presets
- **Minimal:** Net Worth + Asset Breakdown + Quick Actions (3 widgets)
- **Balanced:** + Portfolio Chart + Donut + Income/Expense + Savings Rate (7 widgets)
- **Full:** All 12 widgets enabled

### Persistence
- Widget config saved as JSON in user profile (DashboardConfig)
- Disabled widgets don't load (lazy loading, no ECharts instances until enabled)
- Responsive: "full" widgets span 2 columns, "half" take 1, auto-stack on mobile

---

## 7. Charts (ECharts)

12 chart types, all toggleable widgets, all using custom Muji ECharts theme.

### Custom Theme Registration
```typescript
echarts.registerTheme('muji', {
  color: ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A'],
  // Font: Inter, weight 300/400
  // Grid lines: #F5F2EF (light) / #2E2A25 (dark)
  // Tooltip: dark bg #3D3531, rounded corners
  // No chart border, no shadow
})
```

### Chart List

| # | Type | Location | Purpose | Size |
|---|------|----------|---------|------|
| 1 | Area | Dashboard | Portfolio value over time (1W/1M/3M/6M/1Y/All) | full |
| 2 | Donut | Dashboard | Asset allocation by category | half |
| 3 | Treemap | Dashboard | Platform distribution (size = value) | half |
| 4 | Stacked Area | Dashboard | Portfolio composition over time | full |
| 5 | Waterfall | Dashboard | Monthly net worth change breakdown | half |
| 6 | Radar | Dashboard | Portfolio health score (6 axes) | half |
| 7 | Gauge | Dashboard | Monthly savings rate (half-circle) | half |
| 8 | Grouped Bar | Accounts | Income vs expenses monthly | full |
| 9 | Heatmap | Accounts | Daily spending intensity calendar | full |
| 10 | Candlestick | Investments | Individual asset price history | full |
| 11 | Sparklines | Investments | Inline 7-day trend per holding row | inline |
| 12 | Scatter | Investments | Risk vs return per asset | half |

### Smart Heatmap (Chart #9)
Not just color intensity — click a day to see WHY:
- Side panel shows all transactions for that day
- Each with: merchant, amount, account source (KPlus/SCB/TTB/UOB), category tag
- Contextual comparison: "3x your daily average (฿4,100)"
- Pattern insight: "Saturdays average ฿6,200 — shopping was the main driver"
- Weekly summary: total spend, top category, % breakdown

---

## 8. AI Scanner — Strategy Pattern

### Interface
```typescript
interface IScannerProvider {
  id: string
  name: string
  scan(files: File[], template: PlatformTemplate): Promise<ScanResult>
  supportedFormats: string[]  // ["pdf", "jpg", "png", "xlsx"]
}
```

### Providers
- **GeminiScanner** — Google AI, strong document understanding, free tier (15 RPM)
- **MinimaxScanner** — Minimax AI, competitive vision capabilities
- **OllamaScanner** — self-hosted, fully free but less accurate on complex layouts

### Scanner Registry
```typescript
class ScannerRegistry {
  register(provider: IScannerProvider): void
  get(id: string): IScannerProvider
  list(): IScannerProvider[]
  getDefault(): IScannerProvider
}
```

### Multi-Image Pipeline
```
Multiple files/photos
  → AI processes each image with platform-specific prompt
  → Merge results across images
  → Dedup within batch (remove intra-batch duplicates)
  → Dedup against existing data (new / similar / duplicate)
  → Present combined review screen
```

### User Model Selection
- Model selector on upload page (pill buttons)
- Default model set in Settings
- Per-platform prompt tuning (bank PDF prompt ≠ investment screenshot prompt)

---

## 9. Multi-Currency

### Display Rules
- Primary currency: THB
- Foreign assets show native currency with THB equivalent below (e.g., "$1,985 / ≈ ฿69,674")
- FX rates fetched from ExchangeRate API
- Credit card foreign transactions show: original amount, FX rate, FX fee

### Supported Currencies
- THB (primary)
- USD (Dime stocks, some credit card purchases)
- Others as needed (extensible)

---

## 10. Price Updates

### Hybrid Approach
- **Auto-fetch** where APIs available: Yahoo Finance (stocks), CoinGecko (crypto), GoldAPI (gold), ExchangeRate API (FX)
- **Manual** for assets without API (some Thai mutual funds): user updates via inline edit or statement upload
- **pg-boss** scheduler for periodic price fetching (configurable interval)

### Auto/Manual Badge
Each holding shows "auto" or "manual" badge:
- "auto" = price fetched from API
- "manual" = clickable, opens inline price input

---

## 11. Authentication

- NextAuth.js with credentials provider
- Basic email/password for small user group
- Session-based, stored in PostgreSQL
- Theme preference and dashboard config stored in user profile

---

## 12. Navigation

Top nav bar with 5 items:
1. **Dashboard** — net worth, widgets, quick actions
2. **Accounts** — bank accounts, credit cards, investment platforms
3. **Investments** — portfolio view (by asset / by platform)
4. **Upload** — statement scanner
5. **Settings** — profile, AI models, widgets, theme

Plus: theme toggle and user avatar in nav bar right side.

---

## 13. UX Principles Applied

| Principle | How Applied |
|-----------|-------------|
| Visual Hierarchy | Net worth largest (32px), then asset cards (18px), then details (12px) |
| Miller's Law | 4 asset categories, 3 quick actions, 5 nav items |
| Progressive Disclosure | 3 recent transactions + "View all", 3-step upload flow |
| Hick's Law | Max 3 AI model choices, filter tabs limit visible data |
| Fitts's Law | Large action buttons (48px+), prominent "Confirm" button |
| Proximity | Related data grouped in cards, transactions grouped by date |
| User Control | Checkboxes on every scanned item, undo toast on widget hide, Cancel/Re-scan |
| Feedback | "Last updated: 2 min ago", live scan preview, progress bar, green/red amounts |
| Accessibility | WCAG AA contrast, keyboard-accessible widget controls, warning uses bg+icon+text (not color alone) |
| Doherty Threshold | Live "found so far" during scan, no blank loading screens |
| Aesthetic-Usability | Muji design — calm, warm, users perceive it as more usable |

---

## 14. Testing Strategy (TDD)

- **Unit tests:** Scanner providers, dedup logic, fingerprint hashing, currency conversion
- **Integration tests:** Prisma + real test PostgreSQL database, API route handlers
- **E2E tests:** Upload flow, review & confirm, widget toggle
- **Test fixtures:** Sample PDF statements, screenshot images for each platform
