# Folio Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-hosted personal finance tracker with AI-powered statement scanning, multi-platform investment tracking, and a Muji-inspired dashboard with 12 toggleable ECharts widgets.

**Architecture:** Next.js App Router full-stack TypeScript app. PostgreSQL via Prisma for persistence. AI scanner uses Strategy pattern with pluggable providers (Gemini, Minimax, Ollama). pg-boss for background price fetching. ECharts for all visualizations. NextAuth.js for basic auth.

**Tech Stack:** Next.js 14+, TypeScript, Prisma, PostgreSQL, pg-boss, ECharts, NextAuth.js, @dnd-kit/sortable, Vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-04-17-folio-platform-design.md`

---

## Phases

| Phase | Delivers | Tasks |
|-------|----------|-------|
| 1 — Foundation | Scaffolded app, DB schema, auth, theme system, basic layout | 1–6 |
| 2 — Accounts & Scanner | Platform/account CRUD, AI scanner strategy pattern, upload flow, dedup | 7–14 |
| 3 — Investments | Holdings CRUD, multi-platform views, price fetching, multi-currency | 15–20 |
| 4 — Dashboard & Charts | Widget system, all 12 ECharts, smart heatmap, settings page | 21–28 |

Each phase produces a deployable, testable app.

---

## File Structure

```
folio-platform/
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
├── src/
│   ├── app/
│   │   ├── layout.tsx                    # Root layout with theme provider + nav
│   │   ├── globals.css                   # Muji CSS variables + base styles
│   │   ├── page.tsx                      # Dashboard page
│   │   ├── accounts/
│   │   │   ├── page.tsx                  # Accounts overview
│   │   │   └── [id]/page.tsx             # Account detail
│   │   ├── investments/
│   │   │   └── page.tsx                  # Investment portfolio
│   │   ├── upload/
│   │   │   └── page.tsx                  # Upload & scanner flow
│   │   ├── settings/
│   │   │   └── page.tsx                  # Settings page
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts
│   │       ├── accounts/route.ts         # CRUD
│   │       ├── accounts/[id]/route.ts
│   │       ├── platforms/route.ts
│   │       ├── transactions/route.ts
│   │       ├── holdings/route.ts
│   │       ├── holdings/[id]/route.ts
│   │       ├── scan/route.ts             # AI scanner endpoint
│   │       ├── prices/route.ts           # Price fetch trigger
│   │       └── widgets/route.ts          # Widget config CRUD
│   ├── components/
│   │   ├── nav.tsx                       # Top navigation bar
│   │   ├── theme-toggle.tsx              # Dark/light switch
│   │   ├── theme-provider.tsx            # Theme context + persistence
│   │   ├── upload/
│   │   │   ├── drop-zone.tsx             # File drop area
│   │   │   ├── model-selector.tsx        # AI model pill buttons
│   │   │   ├── scan-progress.tsx         # Processing step with live preview
│   │   │   ├── review-transactions.tsx   # Bank/credit review table
│   │   │   ├── review-holdings.tsx       # Investment review table
│   │   │   └── dedup-indicator.tsx       # New/similar/duplicate badges
│   │   ├── accounts/
│   │   │   ├── account-card.tsx          # Account list item with brand badge
│   │   │   ├── credit-card-card.tsx      # Credit card with utilization bar
│   │   │   ├── transaction-list.tsx      # Grouped-by-date transaction list
│   │   │   └── balance-chart.tsx         # Account balance sparkline
│   │   ├── investments/
│   │   │   ├── portfolio-summary.tsx     # Total value + change
│   │   │   ├── allocation-bar.tsx        # Horizontal allocation bar
│   │   │   ├── holdings-by-asset.tsx     # Consolidated asset view
│   │   │   ├── holdings-by-platform.tsx  # Platform-grouped view
│   │   │   └── holding-row.tsx           # Single holding with sparkline
│   │   ├── dashboard/
│   │   │   ├── widget-wrapper.tsx        # Wrapper with inline controls
│   │   │   ├── widget-grid.tsx           # Draggable grid layout
│   │   │   ├── net-worth.tsx
│   │   │   ├── asset-breakdown.tsx
│   │   │   ├── recent-transactions.tsx
│   │   │   └── quick-actions.tsx
│   │   └── charts/
│   │       ├── muji-theme.ts             # ECharts theme registration
│   │       ├── portfolio-area.tsx
│   │       ├── allocation-donut.tsx
│   │       ├── platform-treemap.tsx
│   │       ├── composition-stacked.tsx
│   │       ├── waterfall.tsx
│   │       ├── health-radar.tsx
│   │       ├── savings-gauge.tsx
│   │       ├── income-expense-bar.tsx
│   │       ├── spending-heatmap.tsx
│   │       ├── asset-candlestick.tsx
│   │       ├── holding-sparkline.tsx
│   │       └── risk-return-scatter.tsx
│   ├── lib/
│   │   ├── db.ts                         # Prisma client singleton
│   │   ├── auth.ts                       # NextAuth config
│   │   ├── scanner/
│   │   │   ├── types.ts                  # IScannerProvider, ScanResult, etc.
│   │   │   ├── registry.ts              # ScannerRegistry class
│   │   │   ├── gemini.ts                # GeminiScanner provider
│   │   │   ├── minimax.ts              # MinimaxScanner provider
│   │   │   ├── ollama.ts               # OllamaScanner provider
│   │   │   └── prompts.ts              # Platform-specific AI prompts
│   │   ├── dedup.ts                      # Fingerprint + dedup logic
│   │   ├── prices/
│   │   │   ├── types.ts                  # IPriceProvider interface
│   │   │   ├── yahoo.ts                 # Yahoo Finance provider
│   │   │   ├── coingecko.ts             # CoinGecko provider
│   │   │   ├── gold.ts                  # Gold price provider
│   │   │   ├── exchange-rate.ts         # FX rate provider
│   │   │   └── scheduler.ts            # pg-boss job setup
│   │   ├── currency.ts                   # FX conversion helpers
│   │   └── widgets.ts                    # Widget registry + defaults
│   └── types/
│       └── index.ts                      # Shared TypeScript types
├── tests/
│   ├── lib/
│   │   ├── dedup.test.ts
│   │   ├── scanner/
│   │   │   ├── registry.test.ts
│   │   │   └── gemini.test.ts
│   │   ├── prices/
│   │   │   └── yahoo.test.ts
│   │   └── currency.test.ts
│   ├── api/
│   │   ├── accounts.test.ts
│   │   ├── holdings.test.ts
│   │   └── scan.test.ts
│   ├── components/
│   │   ├── dedup-indicator.test.tsx
│   │   └── widget-wrapper.test.tsx
│   └── e2e/
│       ├── upload-flow.test.ts
│       └── dashboard.test.ts
├── .env.example
├── .gitignore
├── next.config.ts
├── tsconfig.json
├── vitest.config.ts
├── package.json
└── playwright.config.ts
```

---

## Phase 1 — Foundation

### Task 1: Scaffold Next.js Project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`, `.env.example`

- [ ] **Step 1: Initialize Next.js project**

Run inside `folio-platform/`:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --no-import-alias
```
Select defaults when prompted. This creates the base Next.js structure.

- [ ] **Step 2: Install core dependencies**

```bash
npm install prisma @prisma/client next-auth @auth/prisma-adapter pg-boss echarts echarts-for-react @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @playwright/test
```

- [ ] **Step 3: Create .env.example**

Create `.env.example`:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/folio"
NEXTAUTH_SECRET="generate-a-secret-here"
NEXTAUTH_URL="http://localhost:3000"

# AI Scanner (at least one required)
GEMINI_API_KEY=""
MINIMAX_API_KEY=""
OLLAMA_URL="http://localhost:11434"
```

Copy to `.env`:
```bash
cp .env.example .env
```

- [ ] **Step 4: Create vitest config**

Create `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

Create `tests/setup.ts`:
```typescript
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 5: Add scripts to package.json**

Add to `package.json` scripts:
```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:migrate": "prisma migrate dev",
    "db:push": "prisma db push",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio"
  }
}
```

- [ ] **Step 6: Verify scaffold works**

```bash
npm run dev
```
Expected: Next.js dev server starts on http://localhost:3000.

- [ ] **Step 7: Commit**

```bash
git add .
git commit -m "feat: scaffold Next.js project with dependencies"
```

---

### Task 2: Prisma Schema & Database

**Files:**
- Create: `prisma/schema.prisma`, `src/lib/db.ts`

- [ ] **Step 1: Initialize Prisma**

```bash
npx prisma init
```

- [ ] **Step 2: Write the full schema**

Replace `prisma/schema.prisma`:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id              String    @id @default(cuid())
  email           String    @unique
  name            String?
  passwordHash    String
  theme           String    @default("system")
  dashboardConfig Json      @default("{\"widgets\":[],\"preset\":\"balanced\"}")
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  accounts  Account[]
  holdings  Holding[]
  sessions  Session[]
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Platform {
  id          String   @id @default(cuid())
  name        String
  type        String   // "bank" | "credit_card" | "investment"
  brandColor  String   @default("#3D3531")
  priceSource String   @default("manual") // "yahoo" | "coingecko" | "goldapi" | "manual"
  scanPrompt  String   @default("")
  dedupStrategy String @default("fingerprint") // "fingerprint" | "ticker_match"
  createdAt   DateTime @default(now())

  accounts Account[]
  holdings Holding[]
}

model Account {
  id           String    @id @default(cuid())
  userId       String
  platformId   String
  name         String
  type         String    // "savings" | "credit_card" | "cash"
  balance      Float     @default(0)
  currency     String    @default("THB")
  creditLimit  Float?
  dueDate      DateTime?
  minPayment   Float?
  lastUpdated  DateTime  @default(now())
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  platform     Platform     @relation(fields: [platformId], references: [id])
  transactions Transaction[]
}

model Transaction {
  id              String   @id @default(cuid())
  accountId       String
  date            DateTime
  description     String
  amount          Float
  currency        String   @default("THB")
  foreignAmount   Float?
  foreignCurrency String?
  fxRate          Float?
  fxFee           Float?
  category        String?
  fingerprint     String
  source          String   @default("scan") // "scan" | "manual"
  createdAt       DateTime @default(now())

  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)

  @@index([fingerprint])
  @@index([accountId, date])
}

model Asset {
  id       String @id @default(cuid())
  symbol   String @unique
  name     String
  type     String // "stock" | "etf" | "mutual_fund" | "rmf" | "crypto" | "gold"
  currency String @default("THB")
  exchange String?

  holdings     Holding[]
  priceHistory PriceHistory[]
}

model Holding {
  id          String   @id @default(cuid())
  userId      String
  platformId  String
  assetSymbol String
  assetName   String
  quantity    Float
  costBasis   Float
  currency    String   @default("THB")
  assetType   String   // "stock" | "etf" | "mutual_fund" | "rmf" | "crypto" | "gold"
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  platform Platform @relation(fields: [platformId], references: [id])
  asset    Asset?   @relation(fields: [assetSymbol], references: [symbol])

  @@unique([userId, platformId, assetSymbol])
  @@index([userId])
}

model PriceHistory {
  id          String   @id @default(cuid())
  assetSymbol String
  price       Float
  currency    String   @default("THB")
  date        DateTime
  source      String   // "yahoo" | "coingecko" | "goldapi" | "manual"
  createdAt   DateTime @default(now())

  asset Asset @relation(fields: [assetSymbol], references: [symbol])

  @@index([assetSymbol, date])
}
```

- [ ] **Step 3: Create Prisma client singleton**

Create `src/lib/db.ts`:
```typescript
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
```

- [ ] **Step 4: Run migration**

```bash
npx prisma migrate dev --name init
```
Expected: Migration created and applied. Database tables created.

- [ ] **Step 5: Verify with Prisma Studio**

```bash
npx prisma studio
```
Expected: Opens browser showing all tables (User, Platform, Account, etc.) with correct columns.

- [ ] **Step 6: Commit**

```bash
git add prisma/ src/lib/db.ts
git commit -m "feat: add Prisma schema with all data models"
```

---

### Task 3: Authentication (NextAuth.js)

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/login/page.tsx`
- Test: `tests/api/auth.test.ts`

- [ ] **Step 1: Install bcrypt**

```bash
npm install bcryptjs
npm install -D @types/bcryptjs
```

- [ ] **Step 2: Write auth config**

Create `src/lib/auth.ts`:
```typescript
import { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { db } from './db'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null

        const user = await db.user.findUnique({
          where: { email: credentials.email },
        })

        if (!user) return null

        const isValid = await bcrypt.compare(credentials.password, user.passwordHash)
        if (!isValid) return null

        return { id: user.id, email: user.email, name: user.name }
      },
    }),
  ],
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    async session({ session, token }) {
      if (token.sub) session.user.id = token.sub
      return session
    },
  },
}
```

- [ ] **Step 3: Create auth route**

Create `src/app/api/auth/[...nextauth]/route.ts`:
```typescript
import NextAuth from 'next-auth'
import { authOptions } from '@/lib/auth'

const handler = NextAuth(authOptions)
export { handler as GET, handler as POST }
```

- [ ] **Step 4: Create types augmentation**

Create `src/types/next-auth.d.ts`:
```typescript
import 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      email: string
      name?: string | null
    }
  }
}
```

- [ ] **Step 5: Create login page**

Create `src/app/login/page.tsx`:
```tsx
'use client'

import { signIn } from 'next-auth/react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const result = await signIn('credentials', {
      email,
      password,
      redirect: false,
    })

    if (result?.error) {
      setError('Invalid email or password')
    } else {
      router.push('/')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <h1 className="text-2xl font-light mb-8" style={{ color: 'var(--text)', letterSpacing: '-0.5px' }}>
          folio
        </h1>

        {error && (
          <p className="text-sm mb-4" style={{ color: 'var(--negative)' }}>{error}</p>
        )}

        <div className="mb-4">
          <label className="block text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-muted)' }}>
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-md text-sm"
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
            required
          />
        </div>

        <div className="mb-6">
          <label className="block text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-muted)' }}>
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-md text-sm"
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
            required
          />
        </div>

        <button
          type="submit"
          className="w-full py-2 rounded-full text-sm cursor-pointer"
          style={{ background: 'var(--text)', color: 'var(--bg)' }}
        >
          Sign in
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 6: Create seed script for test user**

Create `prisma/seed.ts`:
```typescript
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10)

  await prisma.user.upsert({
    where: { email: 'demo@folio.local' },
    update: {},
    create: {
      email: 'demo@folio.local',
      name: 'Demo User',
      passwordHash,
      theme: 'system',
      dashboardConfig: {
        widgets: [],
        preset: 'balanced',
      },
    },
  })

  // Seed platforms
  const platforms = [
    { name: 'SCB', type: 'bank', brandColor: '#4B2D8E', priceSource: 'manual', dedupStrategy: 'fingerprint' },
    { name: 'KPlus', type: 'bank', brandColor: '#00A651', priceSource: 'manual', dedupStrategy: 'fingerprint' },
    { name: 'TTB', type: 'credit_card', brandColor: '#F47920', priceSource: 'manual', dedupStrategy: 'fingerprint' },
    { name: 'UOB', type: 'credit_card', brandColor: '#003DA5', priceSource: 'manual', dedupStrategy: 'fingerprint' },
    { name: 'Dime', type: 'investment', brandColor: '#1A1A2E', priceSource: 'yahoo', dedupStrategy: 'ticker_match' },
  ]

  for (const platform of platforms) {
    await prisma.platform.upsert({
      where: { id: platform.name.toLowerCase() },
      update: platform,
      create: { id: platform.name.toLowerCase(), ...platform },
    })
  }

  console.log('Seed complete: user demo@folio.local / password123')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
```

Add to `package.json`:
```json
{
  "prisma": {
    "seed": "npx tsx prisma/seed.ts"
  }
}
```

Install tsx:
```bash
npm install -D tsx
```

- [ ] **Step 7: Run seed**

```bash
npx prisma db seed
```
Expected: "Seed complete: user demo@folio.local / password123"

- [ ] **Step 8: Commit**

```bash
git add src/lib/auth.ts src/app/api/auth/ src/app/login/ src/types/ prisma/seed.ts package.json
git commit -m "feat: add NextAuth.js authentication with login page"
```

---

### Task 4: Muji Theme System

**Files:**
- Create: `src/app/globals.css`, `src/components/theme-provider.tsx`, `src/components/theme-toggle.tsx`

- [ ] **Step 1: Write CSS variables**

Replace `src/app/globals.css`:
```css
:root {
  --bg: #FAF8F5;
  --card: #FFFFFF;
  --border: #EDE8E3;
  --text: #3D3531;
  --text-muted: #A09890;
  --text-subtle: #6B625A;
  --positive: #7A9B76;
  --negative: #C4786A;
  --warning: #C4A55A;
  --warning-bg: #FAF0EB;
  --section-bg: #F8F6F3;
}

[data-theme="dark"] {
  --bg: #1C1A17;
  --card: #242119;
  --border: #2E2A25;
  --text: #E8E2DA;
  --text-muted: #6B625A;
  --text-subtle: #A09890;
  --positive: #8BAF86;
  --negative: #C4786A;
  --warning: #C4A55A;
  --warning-bg: #3D2A1A;
  --section-bg: #1E1B16;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  background: var(--bg);
  color: var(--text);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  -webkit-font-smoothing: antialiased;
  transition: background 0.2s, color 0.2s;
}

input, select, textarea, button {
  font-family: inherit;
}

/* Utility classes */
.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.label {
  font-size: 10px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 1.5px;
}

.pill {
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 11px;
  cursor: pointer;
  border: none;
}

.pill-active {
  background: var(--text);
  color: var(--bg);
}

.pill-inactive {
  background: transparent;
  color: var(--text-muted);
  border: 1px solid var(--border);
}

.divider {
  height: 1px;
  background: var(--border);
}
```

- [ ] **Step 2: Create theme provider**

Create `src/components/theme-provider.tsx`:
```tsx
'use client'

import { createContext, useContext, useEffect, useState } from 'react'

type Theme = 'light' | 'dark' | 'system'

const ThemeContext = createContext<{
  theme: Theme
  setTheme: (theme: Theme) => void
  resolvedTheme: 'light' | 'dark'
}>({
  theme: 'system',
  setTheme: () => {},
  resolvedTheme: 'light',
})

export function useTheme() {
  return useContext(ThemeContext)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('system')
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const saved = localStorage.getItem('folio-theme') as Theme | null
    if (saved) setThemeState(saved)
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    function resolve() {
      const resolved = theme === 'system'
        ? (mediaQuery.matches ? 'dark' : 'light')
        : theme
      setResolvedTheme(resolved)
      document.documentElement.setAttribute('data-theme', resolved)
    }

    resolve()
    mediaQuery.addEventListener('change', resolve)
    return () => mediaQuery.removeEventListener('change', resolve)
  }, [theme])

  function setTheme(newTheme: Theme) {
    setThemeState(newTheme)
    localStorage.setItem('folio-theme', newTheme)
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
```

- [ ] **Step 3: Create theme toggle**

Create `src/components/theme-toggle.tsx`:
```tsx
'use client'

import { useTheme } from './theme-provider'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  function toggle() {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-2"
      aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
    >
      <div
        className="relative rounded-full"
        style={{
          width: 36,
          height: 20,
          background: resolvedTheme === 'dark' ? 'var(--border)' : 'var(--border)',
        }}
      >
        <div
          className="absolute top-0.5 rounded-full transition-all"
          style={{
            width: 16,
            height: 16,
            background: resolvedTheme === 'dark' ? 'var(--text-muted)' : 'var(--warning)',
            left: resolvedTheme === 'dark' ? 18 : 2,
          }}
        />
      </div>
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
        {resolvedTheme === 'dark' ? '🌙' : '☀️'}
      </span>
    </button>
  )
}
```

- [ ] **Step 4: Add inline theme script to prevent flash**

Update `src/app/layout.tsx`:
```tsx
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'

const themeScript = `
  (function() {
    var theme = localStorage.getItem('folio-theme') || 'system';
    var resolved = theme;
    if (theme === 'system') {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
  })();
`

export const metadata = {
  title: 'folio',
  description: 'Personal finance portfolio tracker',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
```

- [ ] **Step 5: Verify theme switching**

```bash
npm run dev
```
Open http://localhost:3000. Toggle theme. Verify: no flash on reload, colors match Muji spec, system preference detection works.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/app/layout.tsx src/components/theme-provider.tsx src/components/theme-toggle.tsx
git commit -m "feat: add Muji theme system with dark/light toggle"
```

---

### Task 5: Navigation Component

**Files:**
- Create: `src/components/nav.tsx`
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Create nav component**

Create `src/components/nav.tsx`:
```tsx
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ThemeToggle } from './theme-toggle'
import { useSession, signOut } from 'next-auth/react'

const navItems = [
  { href: '/', label: 'Dashboard' },
  { href: '/accounts', label: 'Accounts' },
  { href: '/investments', label: 'Investments' },
  { href: '/upload', label: 'Upload' },
  { href: '/settings', label: 'Settings' },
]

export function Nav() {
  const pathname = usePathname()
  const { data: session } = useSession()

  if (!session) return null

  return (
    <nav
      className="flex items-center justify-between px-5 py-3.5"
      style={{ borderBottom: '1px solid var(--border)' }}
    >
      <div className="flex items-center gap-6">
        <Link
          href="/"
          className="font-semibold no-underline"
          style={{ fontSize: 16, color: 'var(--text)', letterSpacing: '-0.5px' }}
        >
          folio
        </Link>

        <div className="flex gap-5 text-xs">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className="no-underline pb-0.5"
                style={{
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                  fontWeight: isActive ? 500 : 400,
                  borderBottom: isActive ? '1.5px solid var(--text)' : 'none',
                }}
              >
                {item.label}
              </Link>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        <button
          onClick={() => signOut()}
          className="rounded-full flex items-center justify-center text-xs"
          style={{
            width: 28,
            height: 28,
            background: 'var(--border)',
            color: 'var(--text-muted)',
          }}
          title="Sign out"
        >
          {session.user.name?.[0] || session.user.email[0].toUpperCase()}
        </button>
      </div>
    </nav>
  )
}
```

- [ ] **Step 2: Add SessionProvider and Nav to layout**

Update `src/app/layout.tsx` to wrap with SessionProvider and include Nav:
```tsx
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Nav } from '@/components/nav'
import { SessionProvider } from '@/components/session-provider'

const themeScript = `
  (function() {
    var theme = localStorage.getItem('folio-theme') || 'system';
    var resolved = theme;
    if (theme === 'system') {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
  })();
`

export const metadata = {
  title: 'folio',
  description: 'Personal finance portfolio tracker',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <SessionProvider>
          <ThemeProvider>
            <Nav />
            <main className="max-w-4xl mx-auto px-5 py-6">
              {children}
            </main>
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  )
}
```

Create `src/components/session-provider.tsx`:
```tsx
'use client'

import { SessionProvider as NextSessionProvider } from 'next-auth/react'

export function SessionProvider({ children }: { children: React.ReactNode }) {
  return <NextSessionProvider>{children}</NextSessionProvider>
}
```

- [ ] **Step 3: Verify navigation**

```bash
npm run dev
```
Log in with demo@folio.local / password123. Verify: nav shows with lowercase "folio", 5 links, active state underline, theme toggle, avatar initial.

- [ ] **Step 4: Commit**

```bash
git add src/components/nav.tsx src/components/session-provider.tsx src/app/layout.tsx
git commit -m "feat: add Muji navigation bar with active state"
```

---

### Task 6: Shared Types

**Files:**
- Create: `src/types/index.ts`

- [ ] **Step 1: Write shared types**

Create `src/types/index.ts`:
```typescript
// Scanner types
export interface ScanResult {
  transactions?: ExtractedTransaction[]
  holdings?: ExtractedHolding[]
  cashBalances?: ExtractedCash[]
  metadata?: StatementMetadata
}

export interface ExtractedTransaction {
  date: string
  description: string
  amount: number
  currency: string
  foreignAmount?: number
  foreignCurrency?: string
  fxRate?: number
  fxFee?: number
  category?: string
}

export interface ExtractedHolding {
  assetName: string
  ticker: string
  quantity: number
  costBasis: number
  currentValue: number
  currency: string
  assetType: string
  unrealizedPnL?: number
}

export interface ExtractedCash {
  currency: string
  amount: number
  label: string
}

export interface StatementMetadata {
  dueDate?: string
  minPayment?: number
  creditLimit?: number
  availableCredit?: number
  billingPeriodStart?: string
  billingPeriodEnd?: string
}

// Dedup types
export type DedupStatus = 'new' | 'similar' | 'duplicate'

export interface DedupResult<T> {
  item: T
  status: DedupStatus
  existingMatch?: T
}

// Widget types
export interface WidgetConfig {
  id: string
  enabled: boolean
  order: number
}

export interface DashboardConfig {
  widgets: WidgetConfig[]
  preset: 'minimal' | 'balanced' | 'full' | 'custom'
}

export interface WidgetDefinition {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  alwaysOn?: boolean
  size: 'full' | 'half' | 'inline'
}

// Price types
export interface PriceData {
  symbol: string
  price: number
  currency: string
  date: Date
  source: string
}
```

- [ ] **Step 2: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: add shared TypeScript types"
```

---

## Phase 2 — Accounts & Scanner

### Task 7: Platform & Account API Routes

**Files:**
- Create: `src/app/api/platforms/route.ts`, `src/app/api/accounts/route.ts`, `src/app/api/accounts/[id]/route.ts`
- Test: `tests/api/accounts.test.ts`

- [ ] **Step 1: Write the failing test for account creation**

Create `tests/api/accounts.test.ts`:
```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '@/lib/db'

describe('Account operations', () => {
  let userId: string
  let platformId: string

  beforeEach(async () => {
    await db.transaction.deleteMany()
    await db.account.deleteMany()
    await db.platform.deleteMany()
    await db.user.deleteMany()

    const user = await db.user.create({
      data: {
        email: 'test@test.com',
        name: 'Test',
        passwordHash: 'hash',
      },
    })
    userId = user.id

    const platform = await db.platform.create({
      data: {
        name: 'SCB',
        type: 'bank',
        brandColor: '#4B2D8E',
      },
    })
    platformId = platform.id
  })

  it('creates an account', async () => {
    const account = await db.account.create({
      data: {
        userId,
        platformId,
        name: 'SCB Savings',
        type: 'savings',
        balance: 185000,
        currency: 'THB',
      },
    })

    expect(account.name).toBe('SCB Savings')
    expect(account.balance).toBe(185000)
    expect(account.currency).toBe('THB')
  })

  it('lists accounts for a user', async () => {
    await db.account.create({
      data: { userId, platformId, name: 'SCB Savings', type: 'savings', balance: 185000 },
    })
    await db.account.create({
      data: { userId, platformId, name: 'SCB Current', type: 'savings', balance: 50000 },
    })

    const accounts = await db.account.findMany({
      where: { userId },
      include: { platform: true },
    })

    expect(accounts).toHaveLength(2)
    expect(accounts[0].platform.name).toBe('SCB')
  })
})
```

- [ ] **Step 2: Run test to verify it passes (tests Prisma directly)**

```bash
npx vitest run tests/api/accounts.test.ts
```
Expected: PASS (these test Prisma operations directly, which should work with the existing schema).

- [ ] **Step 3: Create platforms API route**

Create `src/app/api/platforms/route.ts`:
```typescript
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  const platforms = await db.platform.findMany({
    orderBy: { name: 'asc' },
  })
  return NextResponse.json(platforms)
}
```

- [ ] **Step 4: Create accounts API routes**

Create `src/app/api/accounts/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const accounts = await db.account.findMany({
    where: { userId: session.user.id },
    include: { platform: true },
    orderBy: { createdAt: 'asc' },
  })

  return NextResponse.json(accounts)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  const account = await db.account.create({
    data: {
      userId: session.user.id,
      platformId: body.platformId,
      name: body.name,
      type: body.type,
      balance: body.balance ?? 0,
      currency: body.currency ?? 'THB',
      creditLimit: body.creditLimit,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
    },
    include: { platform: true },
  })

  return NextResponse.json(account, { status: 201 })
}
```

Create `src/app/api/accounts/[id]/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const account = await db.account.findFirst({
    where: { id: params.id, userId: session.user.id },
    include: {
      platform: true,
      transactions: { orderBy: { date: 'desc' }, take: 50 },
    },
  })

  if (!account) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json(account)
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  const account = await db.account.updateMany({
    where: { id: params.id, userId: session.user.id },
    data: {
      balance: body.balance,
      dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
      minPayment: body.minPayment,
      lastUpdated: new Date(),
    },
  })

  if (account.count === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ success: true })
}
```

- [ ] **Step 5: Commit**

```bash
git add src/app/api/platforms/ src/app/api/accounts/ tests/api/accounts.test.ts
git commit -m "feat: add platform and account API routes"
```

---

### Task 8: Dedup Logic (TDD)

**Files:**
- Create: `src/lib/dedup.ts`
- Test: `tests/lib/dedup.test.ts`

- [ ] **Step 1: Write failing tests for fingerprint and dedup**

Create `tests/lib/dedup.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import {
  normalizeDescription,
  createFingerprint,
  dedupTransactions,
} from '@/lib/dedup'
import type { ExtractedTransaction } from '@/types'

describe('normalizeDescription', () => {
  it('lowercases and strips special chars', () => {
    expect(normalizeDescription('Shopee — Electronics')).toBe('shopee electronics')
  })

  it('collapses whitespace', () => {
    expect(normalizeDescription('  CENTRAL   DEPT   STORE  ')).toBe('central dept store')
  })

  it('handles Thai text', () => {
    expect(normalizeDescription('โอนเงิน — ref#123')).toBe('โอนเงิน ref123')
  })
})

describe('createFingerprint', () => {
  it('creates consistent hash', () => {
    const fp1 = createFingerprint('2026-04-01', 1299, 'Shopee — Electronics', 'acc1')
    const fp2 = createFingerprint('2026-04-01', 1299, 'SHOPEE-ELECTRONICS', 'acc1')
    expect(fp1).toBe(fp2)
  })

  it('different amounts produce different fingerprints', () => {
    const fp1 = createFingerprint('2026-04-01', 1299, 'Shopee', 'acc1')
    const fp2 = createFingerprint('2026-04-01', 1300, 'Shopee', 'acc1')
    expect(fp1).not.toBe(fp2)
  })
})

describe('dedupTransactions', () => {
  const existing = [
    { date: '2026-04-01', description: 'Shopee', amount: -1299, fingerprint: '' },
    { date: '2026-04-02', description: 'Transfer from SCB', amount: 15000, fingerprint: '' },
  ]

  // Pre-compute fingerprints
  const existingWithFp = existing.map((t) => ({
    ...t,
    fingerprint: createFingerprint(t.date, t.amount, t.description, 'acc1'),
  }))

  it('marks exact matches as duplicate', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-01', description: 'Shopee — Electronics', amount: -1299, currency: 'THB' },
    ]

    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('duplicate')
  })

  it('marks new transactions as new', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-05', description: 'Tops Supermarket', amount: -2340, currency: 'THB' },
    ]

    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('new')
  })

  it('marks same amount within 3 days as similar', () => {
    const incoming: ExtractedTransaction[] = [
      { date: '2026-04-04', description: 'Transfer ref#442910', amount: 15000, currency: 'THB' },
    ]

    const results = dedupTransactions(incoming, existingWithFp, 'acc1')
    expect(results[0].status).toBe('similar')
    expect(results[0].existingMatch).toBeDefined()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/lib/dedup.test.ts
```
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement dedup logic**

Create `src/lib/dedup.ts`:
```typescript
import { createHash } from 'crypto'
import type { ExtractedTransaction, DedupResult } from '@/types'

export function normalizeDescription(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[^a-z0-9\u0E00-\u0E7F\s]/g, '')  // keep Thai chars + alphanumeric
    .replace(/\s+/g, ' ')
    .trim()
}

export function createFingerprint(
  date: string,
  amount: number,
  description: string,
  accountId: string
): string {
  const normalized = normalizeDescription(description)
  const input = `${date}|${amount}|${normalized}|${accountId}`
  return createHash('sha256').update(input).digest('hex')
}

interface ExistingTransaction {
  date: string
  description: string
  amount: number
  fingerprint: string
}

export function dedupTransactions(
  incoming: ExtractedTransaction[],
  existing: ExistingTransaction[],
  accountId: string
): DedupResult<ExtractedTransaction>[] {
  const existingFingerprints = new Set(existing.map((t) => t.fingerprint))

  return incoming.map((item) => {
    const fingerprint = createFingerprint(item.date, item.amount, item.description, accountId)

    // Exact match
    if (existingFingerprints.has(fingerprint)) {
      return { item, status: 'duplicate' as const }
    }

    // Similar: same amount within ±3 days
    const incomingDate = new Date(item.date).getTime()
    const similarMatch = existing.find((e) => {
      if (e.amount !== item.amount) return false
      const existingDate = new Date(e.date).getTime()
      const daysDiff = Math.abs(incomingDate - existingDate) / (1000 * 60 * 60 * 24)
      return daysDiff <= 3 && daysDiff > 0
    })

    if (similarMatch) {
      return {
        item,
        status: 'similar' as const,
        existingMatch: {
          date: similarMatch.date,
          description: similarMatch.description,
          amount: similarMatch.amount,
          currency: item.currency,
        },
      }
    }

    return { item, status: 'new' as const }
  })
}

export function dedupHoldings(
  incoming: { ticker: string; [key: string]: unknown }[],
  existing: { assetSymbol: string; [key: string]: unknown }[]
): { ticker: string; isUpdate: boolean }[] {
  const existingTickers = new Set(existing.map((h) => h.assetSymbol))

  return incoming.map((item) => ({
    ticker: item.ticker,
    isUpdate: existingTickers.has(item.ticker),
  }))
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/lib/dedup.test.ts
```
Expected: PASS — all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/dedup.ts tests/lib/dedup.test.ts
git commit -m "feat: add transaction dedup with fingerprint hashing (TDD)"
```

---

### Task 9: Scanner Strategy Pattern (TDD)

**Files:**
- Create: `src/lib/scanner/types.ts`, `src/lib/scanner/registry.ts`
- Test: `tests/lib/scanner/registry.test.ts`

- [ ] **Step 1: Write failing test for scanner registry**

Create `tests/lib/scanner/registry.test.ts`:
```typescript
import { describe, it, expect, vi } from 'vitest'
import { ScannerRegistry } from '@/lib/scanner/registry'
import type { IScannerProvider } from '@/lib/scanner/types'

function createMockProvider(id: string): IScannerProvider {
  return {
    id,
    name: `Mock ${id}`,
    supportedFormats: ['pdf', 'jpg', 'png'],
    scan: vi.fn().mockResolvedValue({ transactions: [] }),
  }
}

describe('ScannerRegistry', () => {
  it('registers and retrieves a provider', () => {
    const registry = new ScannerRegistry()
    const provider = createMockProvider('gemini')

    registry.register(provider)

    expect(registry.get('gemini')).toBe(provider)
  })

  it('throws on unknown provider', () => {
    const registry = new ScannerRegistry()
    expect(() => registry.get('unknown')).toThrow('Scanner provider "unknown" not found')
  })

  it('lists all providers', () => {
    const registry = new ScannerRegistry()
    registry.register(createMockProvider('gemini'))
    registry.register(createMockProvider('minimax'))

    expect(registry.list()).toHaveLength(2)
  })

  it('returns default provider (first registered)', () => {
    const registry = new ScannerRegistry()
    const first = createMockProvider('gemini')
    registry.register(first)
    registry.register(createMockProvider('minimax'))

    expect(registry.getDefault()).toBe(first)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/lib/scanner/registry.test.ts
```
Expected: FAIL — modules not found.

- [ ] **Step 3: Create scanner types**

Create `src/lib/scanner/types.ts`:
```typescript
import type { ScanResult } from '@/types'

export interface PlatformScanConfig {
  type: 'bank' | 'credit_card' | 'investment'
  prompt: string
  extractFields: string[]
}

export interface IScannerProvider {
  id: string
  name: string
  supportedFormats: string[]
  scan(files: File[] | Buffer[], config: PlatformScanConfig): Promise<ScanResult>
}
```

- [ ] **Step 4: Implement scanner registry**

Create `src/lib/scanner/registry.ts`:
```typescript
import type { IScannerProvider } from './types'

export class ScannerRegistry {
  private providers = new Map<string, IScannerProvider>()

  register(provider: IScannerProvider): void {
    this.providers.set(provider.id, provider)
  }

  get(id: string): IScannerProvider {
    const provider = this.providers.get(id)
    if (!provider) throw new Error(`Scanner provider "${id}" not found`)
    return provider
  }

  list(): IScannerProvider[] {
    return Array.from(this.providers.values())
  }

  getDefault(): IScannerProvider {
    const first = this.providers.values().next().value
    if (!first) throw new Error('No scanner providers registered')
    return first
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx vitest run tests/lib/scanner/registry.test.ts
```
Expected: PASS — all 4 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/lib/scanner/ tests/lib/scanner/
git commit -m "feat: add scanner registry with strategy pattern (TDD)"
```

---

### Task 10: Gemini Scanner Provider

**Files:**
- Create: `src/lib/scanner/gemini.ts`, `src/lib/scanner/prompts.ts`
- Test: `tests/lib/scanner/gemini.test.ts`

- [ ] **Step 1: Write test with mocked API**

Create `tests/lib/scanner/gemini.test.ts`:
```typescript
import { describe, it, expect, vi } from 'vitest'
import { GeminiScanner } from '@/lib/scanner/gemini'
import { getBankPrompt, getCreditCardPrompt, getInvestmentPrompt } from '@/lib/scanner/prompts'

// Mock global fetch
const mockFetch = vi.fn()
global.fetch = mockFetch

describe('GeminiScanner', () => {
  const scanner = new GeminiScanner('test-api-key')

  it('has correct id and name', () => {
    expect(scanner.id).toBe('gemini')
    expect(scanner.name).toBe('Gemini')
  })

  it('parses bank transaction response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                transactions: [
                  { date: '2026-04-01', description: 'Shopee', amount: -1299, currency: 'THB' },
                  { date: '2026-04-02', description: 'Salary', amount: 85000, currency: 'THB' },
                ],
              }),
            }],
          },
        }],
      }),
    })

    const result = await scanner.scan(
      [Buffer.from('fake-pdf')],
      { type: 'bank', prompt: getBankPrompt(), extractFields: [] }
    )

    expect(result.transactions).toHaveLength(2)
    expect(result.transactions![0].description).toBe('Shopee')
    expect(result.transactions![1].amount).toBe(85000)
  })
})

describe('Scanner prompts', () => {
  it('bank prompt includes transaction fields', () => {
    const prompt = getBankPrompt()
    expect(prompt).toContain('date')
    expect(prompt).toContain('description')
    expect(prompt).toContain('amount')
  })

  it('credit card prompt includes FX fields', () => {
    const prompt = getCreditCardPrompt()
    expect(prompt).toContain('foreignAmount')
    expect(prompt).toContain('fxRate')
    expect(prompt).toContain('dueDate')
  })

  it('investment prompt includes holdings fields', () => {
    const prompt = getInvestmentPrompt()
    expect(prompt).toContain('ticker')
    expect(prompt).toContain('costBasis')
    expect(prompt).toContain('currency')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/lib/scanner/gemini.test.ts
```
Expected: FAIL — modules not found.

- [ ] **Step 3: Create platform-specific prompts**

Create `src/lib/scanner/prompts.ts`:
```typescript
export function getBankPrompt(): string {
  return `Extract all transactions from this bank statement PDF. Return JSON:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "merchant or transfer description",
      "amount": number (negative for expenses, positive for income),
      "currency": "THB"
    }
  ]
}
Only return valid JSON. No markdown, no explanation.`
}

export function getCreditCardPrompt(): string {
  return `Extract all transactions and billing info from this credit card statement PDF. Return JSON:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "merchant name",
      "amount": number (negative, as expense),
      "currency": "THB",
      "foreignAmount": number or null (original foreign currency amount),
      "foreignCurrency": "USD" or null,
      "fxRate": number or null,
      "fxFee": number or null
    }
  ],
  "metadata": {
    "dueDate": "YYYY-MM-DD",
    "minPayment": number,
    "creditLimit": number,
    "availableCredit": number,
    "billingPeriodStart": "YYYY-MM-DD",
    "billingPeriodEnd": "YYYY-MM-DD"
  }
}
Only return valid JSON. No markdown, no explanation.`
}

export function getInvestmentPrompt(): string {
  return `Extract all investment holdings and cash balances from this screenshot of an investment app.
This may be multiple screenshots — combine all data found across images.
Return JSON:
{
  "holdings": [
    {
      "assetName": "full name of the stock/fund",
      "ticker": "AAPL or K-EQUITY etc",
      "quantity": number of shares/units,
      "costBasis": total cost in the asset's currency,
      "currentValue": current market value,
      "currency": "THB" or "USD",
      "assetType": "stock" | "etf" | "mutual_fund" | "rmf",
      "unrealizedPnL": profit/loss number or null
    }
  ],
  "cashBalances": [
    {
      "currency": "THB" or "USD",
      "amount": number,
      "label": "THB Cash" or "USD Cash"
    }
  ]
}
Only return valid JSON. No markdown, no explanation.`
}
```

- [ ] **Step 4: Implement Gemini scanner**

Create `src/lib/scanner/gemini.ts`:
```typescript
import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class GeminiScanner implements IScannerProvider {
  id = 'gemini'
  name = 'Gemini'
  supportedFormats = ['pdf', 'jpg', 'png']

  constructor(private apiKey: string) {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

    // Add each file as inline data
    for (const file of files) {
      parts.push({
        inlineData: {
          mimeType: 'application/octet-stream',
          data: file.toString('base64'),
        },
      })
    }

    // Add the prompt
    parts.push({ text: config.prompt })

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Gemini API error: ${error}`)
    }

    const data = await response.json()
    const text = data.candidates[0].content.parts[0].text
    const parsed = JSON.parse(text)

    return {
      transactions: parsed.transactions,
      holdings: parsed.holdings,
      cashBalances: parsed.cashBalances,
      metadata: parsed.metadata,
    }
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx vitest run tests/lib/scanner/gemini.test.ts
```
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/scanner/gemini.ts src/lib/scanner/prompts.ts tests/lib/scanner/gemini.test.ts
git commit -m "feat: add Gemini scanner provider with platform-specific prompts"
```

---

### Task 11: Minimax & Ollama Scanner Providers

**Files:**
- Create: `src/lib/scanner/minimax.ts`, `src/lib/scanner/ollama.ts`

- [ ] **Step 1: Implement Minimax scanner**

Create `src/lib/scanner/minimax.ts`:
```typescript
import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class MinimaxScanner implements IScannerProvider {
  id = 'minimax'
  name = 'Minimax'
  supportedFormats = ['pdf', 'jpg', 'png']

  constructor(private apiKey: string) {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const imageContents = files.map((file) => ({
      type: 'image_url' as const,
      image_url: { url: `data:image/png;base64,${file.toString('base64')}` },
    }))

    const response = await fetch('https://api.minimax.chat/v1/text/chatcompletion_v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'MiniMax-Text-01',
        messages: [
          {
            role: 'user',
            content: [
              ...imageContents,
              { type: 'text', text: config.prompt },
            ],
          },
        ],
        response_format: { type: 'json_object' },
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Minimax API error: ${error}`)
    }

    const data = await response.json()
    const text = data.choices[0].message.content
    const parsed = JSON.parse(text)

    return {
      transactions: parsed.transactions,
      holdings: parsed.holdings,
      cashBalances: parsed.cashBalances,
      metadata: parsed.metadata,
    }
  }
}
```

- [ ] **Step 2: Implement Ollama scanner**

Create `src/lib/scanner/ollama.ts`:
```typescript
import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class OllamaScanner implements IScannerProvider {
  id = 'ollama'
  name = 'Ollama'
  supportedFormats = ['jpg', 'png']

  constructor(private baseUrl: string = 'http://localhost:11434') {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const images = files.map((file) => file.toString('base64'))

    const response = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llava',
        prompt: config.prompt,
        images,
        format: 'json',
        stream: false,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Ollama error: ${error}`)
    }

    const data = await response.json()
    const parsed = JSON.parse(data.response)

    return {
      transactions: parsed.transactions,
      holdings: parsed.holdings,
      cashBalances: parsed.cashBalances,
      metadata: parsed.metadata,
    }
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/scanner/minimax.ts src/lib/scanner/ollama.ts
git commit -m "feat: add Minimax and Ollama scanner providers"
```

---

### Task 12: Scan API Route

**Files:**
- Create: `src/app/api/scan/route.ts`

- [ ] **Step 1: Create scan endpoint**

Create `src/app/api/scan/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { ScannerRegistry } from '@/lib/scanner/registry'
import { GeminiScanner } from '@/lib/scanner/gemini'
import { MinimaxScanner } from '@/lib/scanner/minimax'
import { OllamaScanner } from '@/lib/scanner/ollama'
import { getBankPrompt, getCreditCardPrompt, getInvestmentPrompt } from '@/lib/scanner/prompts'
import { dedupTransactions, createFingerprint } from '@/lib/dedup'
import type { PlatformScanConfig } from '@/lib/scanner/types'

function getRegistry(): ScannerRegistry {
  const registry = new ScannerRegistry()

  if (process.env.GEMINI_API_KEY) {
    registry.register(new GeminiScanner(process.env.GEMINI_API_KEY))
  }
  if (process.env.MINIMAX_API_KEY) {
    registry.register(new MinimaxScanner(process.env.MINIMAX_API_KEY))
  }
  if (process.env.OLLAMA_URL) {
    registry.register(new OllamaScanner(process.env.OLLAMA_URL))
  }

  return registry
}

function getPromptForType(type: string): string {
  switch (type) {
    case 'bank': return getBankPrompt()
    case 'credit_card': return getCreditCardPrompt()
    case 'investment': return getInvestmentPrompt()
    default: return getBankPrompt()
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const formData = await req.formData()
  const files = formData.getAll('files') as File[]
  const modelId = formData.get('model') as string
  const accountId = formData.get('accountId') as string | null
  const platformId = formData.get('platformId') as string

  if (!files.length) {
    return NextResponse.json({ error: 'No files provided' }, { status: 400 })
  }

  // Get platform info
  const platform = await db.platform.findUnique({ where: { id: platformId } })
  if (!platform) {
    return NextResponse.json({ error: 'Platform not found' }, { status: 404 })
  }

  // Get scanner
  const registry = getRegistry()
  const scanner = modelId ? registry.get(modelId) : registry.getDefault()

  // Convert files to buffers
  const buffers = await Promise.all(
    files.map(async (file) => Buffer.from(await file.arrayBuffer()))
  )

  // Scan
  const config: PlatformScanConfig = {
    type: platform.type as 'bank' | 'credit_card' | 'investment',
    prompt: platform.scanPrompt || getPromptForType(platform.type),
    extractFields: [],
  }

  const scanResult = await scanner.scan(buffers, config)

  // Dedup transactions if applicable
  if (scanResult.transactions && accountId) {
    const existing = await db.transaction.findMany({
      where: { accountId },
      select: { date: true, description: true, amount: true, fingerprint: true },
    })

    const existingForDedup = existing.map((t) => ({
      date: t.date.toISOString().split('T')[0],
      description: t.description,
      amount: t.amount,
      fingerprint: t.fingerprint,
    }))

    const dedupResults = dedupTransactions(scanResult.transactions, existingForDedup, accountId)

    return NextResponse.json({
      type: 'transactions',
      results: dedupResults,
      metadata: scanResult.metadata,
    })
  }

  // Investment holdings
  if (scanResult.holdings || scanResult.cashBalances) {
    let holdingDedup: { ticker: string; isUpdate: boolean }[] = []

    if (scanResult.holdings) {
      const existingHoldings = await db.holding.findMany({
        where: { userId: session.user.id, platformId },
        select: { assetSymbol: true },
      })

      const existingTickers = new Set(existingHoldings.map((h) => h.assetSymbol))
      holdingDedup = scanResult.holdings.map((h) => ({
        ticker: h.ticker,
        isUpdate: existingTickers.has(h.ticker),
      }))
    }

    return NextResponse.json({
      type: 'holdings',
      holdings: scanResult.holdings,
      cashBalances: scanResult.cashBalances,
      holdingDedup,
    })
  }

  return NextResponse.json({ error: 'No data extracted' }, { status: 422 })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/scan/route.ts
git commit -m "feat: add scan API route with dedup integration"
```

---

### Task 13: Transaction Import API

**Files:**
- Create: `src/app/api/transactions/route.ts`

- [ ] **Step 1: Create transaction import endpoint**

Create `src/app/api/transactions/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { createFingerprint } from '@/lib/dedup'
import type { ExtractedTransaction } from '@/types'

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { accountId, transactions, metadata } = body as {
    accountId: string
    transactions: ExtractedTransaction[]
    metadata?: { dueDate?: string; minPayment?: number; creditLimit?: number }
  }

  // Verify account ownership
  const account = await db.account.findFirst({
    where: { id: accountId, userId: session.user.id },
  })
  if (!account) return NextResponse.json({ error: 'Account not found' }, { status: 404 })

  // Create transactions
  const created = await db.transaction.createMany({
    data: transactions.map((t) => ({
      accountId,
      date: new Date(t.date),
      description: t.description,
      amount: t.amount,
      currency: t.currency,
      foreignAmount: t.foreignAmount,
      foreignCurrency: t.foreignCurrency,
      fxRate: t.fxRate,
      fxFee: t.fxFee,
      category: t.category,
      fingerprint: createFingerprint(t.date, t.amount, t.description, accountId),
      source: 'scan',
    })),
  })

  // Update account balance (sum of all transactions)
  const balanceResult = await db.transaction.aggregate({
    where: { accountId },
    _sum: { amount: true },
  })

  await db.account.update({
    where: { id: accountId },
    data: {
      balance: balanceResult._sum.amount ?? 0,
      lastUpdated: new Date(),
      ...(metadata?.dueDate && { dueDate: new Date(metadata.dueDate) }),
      ...(metadata?.minPayment && { minPayment: metadata.minPayment }),
      ...(metadata?.creditLimit && { creditLimit: metadata.creditLimit }),
    },
  })

  return NextResponse.json({ imported: created.count })
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const accountId = req.nextUrl.searchParams.get('accountId')
  if (!accountId) return NextResponse.json({ error: 'accountId required' }, { status: 400 })

  const transactions = await db.transaction.findMany({
    where: {
      accountId,
      account: { userId: session.user.id },
    },
    orderBy: { date: 'desc' },
    take: 50,
  })

  return NextResponse.json(transactions)
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/transactions/route.ts
git commit -m "feat: add transaction import API with balance recalculation"
```

---

### Task 14: Upload Page UI

**Files:**
- Create: `src/components/upload/drop-zone.tsx`, `src/components/upload/model-selector.tsx`, `src/components/upload/scan-progress.tsx`, `src/components/upload/review-transactions.tsx`, `src/components/upload/review-holdings.tsx`, `src/components/upload/dedup-indicator.tsx`, `src/app/upload/page.tsx`

- [ ] **Step 1: Create drop zone component**

Create `src/components/upload/drop-zone.tsx`:
```tsx
'use client'

import { useCallback, useState } from 'react'

interface DropZoneProps {
  onFiles: (files: File[]) => void
  accept: string
  platformType: string
}

export function DropZone({ onFiles, accept, platformType }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files)
    onFiles(files)
  }, [onFiles])

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    onFiles(files)
  }, [onFiles])

  const hint = platformType === 'investment'
    ? 'Drop screenshots here or click to browse'
    : 'Drop PDF statement here or click to browse'

  const formatHint = platformType === 'investment'
    ? 'JPG, PNG — multiple photos supported'
    : 'PDF only'

  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className="card block cursor-pointer text-center"
      style={{
        padding: 40,
        borderStyle: 'dashed',
        borderColor: isDragging ? 'var(--text-muted)' : 'var(--border)',
        borderWidth: '1.5px',
      }}
    >
      <div className="text-sm" style={{ color: 'var(--text)' }}>{hint}</div>
      <div className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>{formatHint}</div>
      <input
        type="file"
        accept={accept}
        multiple={platformType === 'investment'}
        onChange={handleChange}
        className="hidden"
      />
    </label>
  )
}
```

- [ ] **Step 2: Create model selector**

Create `src/components/upload/model-selector.tsx`:
```tsx
'use client'

interface ModelSelectorProps {
  models: { id: string; name: string }[]
  selected: string
  onSelect: (id: string) => void
}

export function ModelSelector({ models, selected, onSelect }: ModelSelectorProps) {
  return (
    <div>
      <div className="label mb-2">AI Model</div>
      <div className="flex gap-2">
        {models.map((model) => (
          <button
            key={model.id}
            onClick={() => onSelect(model.id)}
            className={`pill ${selected === model.id ? 'pill-active' : 'pill-inactive'}`}
          >
            {model.name}
          </button>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create dedup indicator**

Create `src/components/upload/dedup-indicator.tsx`:
```tsx
import type { DedupStatus } from '@/types'

const styles: Record<DedupStatus, { color: string; label: string }> = {
  new: { color: 'var(--positive)', label: 'new' },
  similar: { color: 'var(--warning)', label: 'similar' },
  duplicate: { color: 'var(--text-muted)', label: 'dup' },
}

export function DedupIndicator({ status }: { status: DedupStatus }) {
  const style = styles[status]
  return (
    <span
      className="text-xs px-1.5 py-0.5 rounded-lg"
      style={{
        color: style.color,
        background: status === 'new' ? '#F5FAF4' : status === 'similar' ? 'var(--warning-bg)' : 'var(--section-bg)',
      }}
    >
      {style.label}
    </span>
  )
}
```

- [ ] **Step 4: Create scan progress component**

Create `src/components/upload/scan-progress.tsx`:
```tsx
'use client'

interface ScanProgressProps {
  step: number // 1=upload, 2=scanning, 3=review
  modelName: string
  fileName: string
}

export function ScanProgress({ step, modelName, fileName }: ScanProgressProps) {
  return (
    <div className="text-center">
      <div className="flex items-center justify-center gap-3 mb-8">
        {[1, 2, 3].map((s) => (
          <div key={s} className="flex items-center gap-3">
            <div
              className="rounded-full"
              style={{
                width: 8,
                height: 8,
                background: s <= step ? 'var(--text)' : 'var(--border)',
              }}
            />
            {s < 3 && (
              <div style={{ width: 24, height: 1, background: s < step ? 'var(--text)' : 'var(--border)' }} />
            )}
          </div>
        ))}
      </div>

      <div className="text-base font-light" style={{ color: 'var(--text)' }}>
        Scanning with {modelName}
      </div>
      <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
        {fileName}
      </div>

      <div className="mt-6 rounded overflow-hidden" style={{ height: 3, background: 'var(--border)' }}>
        <div
          className="h-full rounded animate-pulse"
          style={{ width: '65%', background: 'var(--text)' }}
        />
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Create review transactions component**

Create `src/components/upload/review-transactions.tsx`:
```tsx
'use client'

import { useState } from 'react'
import { DedupIndicator } from './dedup-indicator'
import type { ExtractedTransaction, DedupResult } from '@/types'

interface ReviewTransactionsProps {
  results: DedupResult<ExtractedTransaction>[]
  onConfirm: (selected: ExtractedTransaction[]) => void
  onCancel: () => void
  onRescan: () => void
}

export function ReviewTransactions({ results, onConfirm, onCancel, onRescan }: ReviewTransactionsProps) {
  const [checked, setChecked] = useState<Set<number>>(() => {
    const initial = new Set<number>()
    results.forEach((r, i) => {
      if (r.status === 'new') initial.add(i)
    })
    return initial
  })

  function toggle(index: number) {
    const next = new Set(checked)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setChecked(next)
  }

  function handleConfirm() {
    const selected = results.filter((_, i) => checked.has(i)).map((r) => r.item)
    onConfirm(selected)
  }

  const newCount = results.filter((r) => r.status === 'new').length
  const similarCount = results.filter((r) => r.status === 'similar').length
  const dupCount = results.filter((r) => r.status === 'duplicate').length

  return (
    <div>
      {/* Summary */}
      <div className="card p-3.5 mb-4">
        <div className="text-sm" style={{ color: 'var(--text)' }}>
          {results.length} transactions scanned
        </div>
        <div className="flex gap-4 mt-2 text-xs">
          <span style={{ color: 'var(--positive)' }}>● {newCount} new</span>
          <span style={{ color: 'var(--warning)' }}>● {similarCount} similar</span>
          <span style={{ color: 'var(--text-muted)' }}>● {dupCount} duplicates</span>
        </div>
      </div>

      {/* Transaction list */}
      <div className="card overflow-hidden mb-4">
        {results.map((result, i) => {
          const isDup = result.status === 'duplicate'
          return (
            <div
              key={i}
              className="flex items-center gap-2.5 px-3.5 py-2.5"
              style={{
                borderBottom: '1px solid var(--border)',
                opacity: isDup ? 0.5 : 1,
                background: result.status === 'similar' ? 'var(--warning-bg)' : undefined,
              }}
            >
              <input
                type="checkbox"
                checked={checked.has(i)}
                onChange={() => toggle(i)}
                disabled={isDup}
                style={{ accentColor: 'var(--text)', width: 14, height: 14 }}
              />
              <span className="text-xs" style={{ color: 'var(--text-muted)', width: 50 }}>
                {result.item.date.split('-').slice(1).join('/')}
              </span>
              <span
                className="flex-1 text-xs"
                style={{
                  color: isDup ? 'var(--text-muted)' : 'var(--text)',
                  textDecoration: isDup ? 'line-through' : 'none',
                }}
              >
                {result.item.description}
              </span>
              <span
                className="text-xs"
                style={{ color: result.item.amount > 0 ? 'var(--positive)' : 'var(--negative)' }}
              >
                {result.item.amount > 0 ? '+' : ''}฿{Math.abs(result.item.amount).toLocaleString()}
              </span>
              <DedupIndicator status={result.status} />
            </div>
          )
        })}
      </div>

      {/* Actions */}
      <div className="flex justify-between items-center">
        <div className="flex gap-3">
          <button onClick={onCancel} className="text-xs" style={{ color: 'var(--text-muted)' }}>Cancel</button>
          <button onClick={onRescan} className="text-xs" style={{ color: 'var(--text-muted)' }}>Re-scan</button>
        </div>
        <button onClick={handleConfirm} className="pill pill-active">
          Import {checked.size} transactions
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 6: Create review holdings component**

Create `src/components/upload/review-holdings.tsx`:
```tsx
'use client'

import { useState } from 'react'
import type { ExtractedHolding, ExtractedCash } from '@/types'

interface ReviewHoldingsProps {
  holdings: ExtractedHolding[]
  cashBalances: ExtractedCash[]
  holdingDedup: { ticker: string; isUpdate: boolean }[]
  onConfirm: (holdings: ExtractedHolding[], cash: ExtractedCash[]) => void
  onCancel: () => void
}

export function ReviewHoldings({ holdings, cashBalances, holdingDedup, onConfirm, onCancel }: ReviewHoldingsProps) {
  const [checked, setChecked] = useState<Set<number>>(() => new Set(holdings.map((_, i) => i)))
  const [cashChecked, setCashChecked] = useState<Set<number>>(() => new Set(cashBalances.map((_, i) => i)))

  const thbHoldings = holdings.filter((h) => h.currency === 'THB')
  const usdHoldings = holdings.filter((h) => h.currency === 'USD')

  function handleConfirm() {
    const selectedHoldings = holdings.filter((_, i) => checked.has(i))
    const selectedCash = cashBalances.filter((_, i) => cashChecked.has(i))
    onConfirm(selectedHoldings, selectedCash)
  }

  return (
    <div>
      {/* Cash section */}
      {cashBalances.length > 0 && (
        <div className="card overflow-hidden mb-3">
          <div className="px-3.5 py-2" style={{ background: 'var(--section-bg)' }}>
            <span className="label">Cash Balance</span>
          </div>
          {cashBalances.map((cash, i) => (
            <div key={i} className="flex items-center gap-2.5 px-3.5 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <input type="checkbox" checked={cashChecked.has(i)} onChange={() => {
                const next = new Set(cashChecked)
                next.has(i) ? next.delete(i) : next.add(i)
                setCashChecked(next)
              }} style={{ accentColor: 'var(--text)', width: 14, height: 14 }} />
              <span className="flex-1 text-xs font-medium" style={{ color: 'var(--text)' }}>{cash.label}</span>
              <span className="text-sm" style={{ color: 'var(--text)' }}>
                {cash.currency === 'USD' ? `$${cash.amount.toLocaleString()}` : `฿${cash.amount.toLocaleString()}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* THB Holdings */}
      {thbHoldings.length > 0 && (
        <div className="card overflow-hidden mb-3">
          <div className="px-3.5 py-2" style={{ background: 'var(--section-bg)' }}>
            <span className="label">THB Holdings</span>
          </div>
          {thbHoldings.map((h, i) => {
            const globalIdx = holdings.indexOf(h)
            const dedup = holdingDedup.find((d) => d.ticker === h.ticker)
            return (
              <div key={i} className="flex items-center gap-2 px-3.5 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <input type="checkbox" checked={checked.has(globalIdx)} onChange={() => {
                  const next = new Set(checked)
                  next.has(globalIdx) ? next.delete(globalIdx) : next.add(globalIdx)
                  setChecked(next)
                }} style={{ accentColor: 'var(--text)', width: 14, height: 14 }} />
                <div className="flex-1">
                  <div className="text-xs font-medium" style={{ color: 'var(--text)' }}>{h.ticker}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{h.assetType} · {h.quantity} units</div>
                </div>
                <div className="text-right" style={{ width: 70 }}>
                  <div className="text-xs" style={{ color: 'var(--text)' }}>฿{h.currentValue.toLocaleString()}</div>
                </div>
                <span className="text-xs px-1.5 py-0.5 rounded-lg" style={{
                  color: dedup?.isUpdate ? 'var(--warning)' : 'var(--positive)',
                  background: dedup?.isUpdate ? 'var(--warning-bg)' : '#F5FAF4',
                }}>
                  {dedup?.isUpdate ? 'update' : 'new'}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* USD Holdings */}
      {usdHoldings.length > 0 && (
        <div className="card overflow-hidden mb-3">
          <div className="px-3.5 py-2" style={{ background: 'var(--section-bg)' }}>
            <span className="label">USD Holdings</span>
          </div>
          {usdHoldings.map((h, i) => {
            const globalIdx = holdings.indexOf(h)
            const dedup = holdingDedup.find((d) => d.ticker === h.ticker)
            return (
              <div key={i} className="flex items-center gap-2 px-3.5 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <input type="checkbox" checked={checked.has(globalIdx)} onChange={() => {
                  const next = new Set(checked)
                  next.has(globalIdx) ? next.delete(globalIdx) : next.add(globalIdx)
                  setChecked(next)
                }} style={{ accentColor: 'var(--text)', width: 14, height: 14 }} />
                <div className="flex-1">
                  <div className="text-xs font-medium" style={{ color: 'var(--text)' }}>{h.ticker}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{h.assetType} · {h.quantity} shares</div>
                </div>
                <div className="text-right" style={{ width: 70 }}>
                  <div className="text-xs" style={{ color: 'var(--text)' }}>${h.currentValue.toLocaleString()}</div>
                </div>
                <span className="text-xs px-1.5 py-0.5 rounded-lg" style={{
                  color: dedup?.isUpdate ? 'var(--warning)' : 'var(--positive)',
                  background: dedup?.isUpdate ? 'var(--warning-bg)' : '#F5FAF4',
                }}>
                  {dedup?.isUpdate ? 'update' : 'new'}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-between items-center mt-4">
        <button onClick={onCancel} className="text-xs" style={{ color: 'var(--text-muted)' }}>Cancel</button>
        <button onClick={handleConfirm} className="pill pill-active">
          Update all holdings
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 7: Create upload page**

Create `src/app/upload/page.tsx`:
```tsx
'use client'

import { useState, useEffect } from 'react'
import { DropZone } from '@/components/upload/drop-zone'
import { ModelSelector } from '@/components/upload/model-selector'
import { ScanProgress } from '@/components/upload/scan-progress'
import { ReviewTransactions } from '@/components/upload/review-transactions'
import { ReviewHoldings } from '@/components/upload/review-holdings'

type Step = 'upload' | 'scanning' | 'review'

interface Platform {
  id: string
  name: string
  type: string
}

interface Account {
  id: string
  name: string
  platformId: string
}

export default function UploadPage() {
  const [step, setStep] = useState<Step>('upload')
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [selectedPlatform, setSelectedPlatform] = useState('')
  const [selectedAccount, setSelectedAccount] = useState('')
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [scanResult, setScanResult] = useState<any>(null)
  const [files, setFiles] = useState<File[]>([])

  useEffect(() => {
    fetch('/api/platforms').then((r) => r.json()).then(setPlatforms)
    fetch('/api/accounts').then((r) => r.json()).then(setAccounts)
  }, [])

  const currentPlatform = platforms.find((p) => p.id === selectedPlatform)
  const platformAccounts = accounts.filter((a) => a.platformId === selectedPlatform)

  async function handleFiles(newFiles: File[]) {
    setFiles(newFiles)
    if (!selectedPlatform) return

    setStep('scanning')

    const formData = new FormData()
    newFiles.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', selectedPlatform)
    if (selectedAccount) formData.append('accountId', selectedAccount)

    try {
      const res = await fetch('/api/scan', { method: 'POST', body: formData })
      const data = await res.json()
      setScanResult(data)
      setStep('review')
    } catch {
      setStep('upload')
    }
  }

  async function handleConfirmTransactions(transactions: any[]) {
    await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: selectedAccount,
        transactions,
        metadata: scanResult.metadata,
      }),
    })
    setStep('upload')
    setScanResult(null)
    setFiles([])
  }

  async function handleConfirmHoldings(holdings: any[], cash: any[]) {
    await fetch('/api/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: selectedPlatform,
        holdings,
        cashBalances: cash,
      }),
    })
    setStep('upload')
    setScanResult(null)
    setFiles([])
  }

  const models = [
    { id: 'gemini', name: 'Gemini' },
    { id: 'minimax', name: 'Minimax' },
    { id: 'ollama', name: 'Ollama' },
  ]

  return (
    <div className="max-w-lg mx-auto">
      {step === 'upload' && (
        <>
          <div className="label mb-1.5">Upload</div>
          <h1 className="text-xl font-light mb-1" style={{ color: 'var(--text)' }}>
            Scan a statement
          </h1>
          <p className="text-xs mb-6" style={{ color: 'var(--text-muted)' }}>
            Bank statement, credit card bill, or investment report
          </p>

          {/* Platform selector */}
          <div className="mb-4">
            <div className="label mb-2">Platform</div>
            <select
              value={selectedPlatform}
              onChange={(e) => { setSelectedPlatform(e.target.value); setSelectedAccount('') }}
              className="w-full card px-3 py-2 text-sm"
              style={{ color: 'var(--text)', background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              <option value="">Select platform...</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {/* Account selector (for bank/credit card) */}
          {currentPlatform && currentPlatform.type !== 'investment' && (
            <div className="mb-4">
              <div className="label mb-2">Account</div>
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                className="w-full card px-3 py-2 text-sm"
                style={{ color: 'var(--text)', background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <option value="">Select account...</option>
                {platformAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          )}

          {selectedPlatform && (
            <>
              <DropZone
                onFiles={handleFiles}
                accept={currentPlatform?.type === 'investment' ? 'image/*' : '.pdf'}
                platformType={currentPlatform?.type || 'bank'}
              />

              <div className="mt-4">
                <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
              </div>
            </>
          )}
        </>
      )}

      {step === 'scanning' && (
        <ScanProgress
          step={2}
          modelName={models.find((m) => m.id === selectedModel)?.name || selectedModel}
          fileName={files.map((f) => f.name).join(', ')}
        />
      )}

      {step === 'review' && scanResult?.type === 'transactions' && (
        <ReviewTransactions
          results={scanResult.results}
          onConfirm={handleConfirmTransactions}
          onCancel={() => { setStep('upload'); setScanResult(null) }}
          onRescan={() => { setStep('upload'); handleFiles(files) }}
        />
      )}

      {step === 'review' && scanResult?.type === 'holdings' && (
        <ReviewHoldings
          holdings={scanResult.holdings || []}
          cashBalances={scanResult.cashBalances || []}
          holdingDedup={scanResult.holdingDedup || []}
          onConfirm={handleConfirmHoldings}
          onCancel={() => { setStep('upload'); setScanResult(null) }}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 8: Verify upload flow**

```bash
npm run dev
```
Navigate to http://localhost:3000/upload. Verify: platform selector, account selector, drop zone, model selector all render in Muji style.

- [ ] **Step 9: Commit**

```bash
git add src/components/upload/ src/app/upload/
git commit -m "feat: add upload page with scan, review, and dedup UI"
```

---

## Phase 3 — Investments

### Task 15: Holdings API Routes

**Files:**
- Create: `src/app/api/holdings/route.ts`, `src/app/api/holdings/[id]/route.ts`

- [ ] **Step 1: Create holdings API**

Create `src/app/api/holdings/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import type { ExtractedHolding, ExtractedCash } from '@/types'

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const holdings = await db.holding.findMany({
    where: { userId: session.user.id },
    include: { platform: true },
    orderBy: { assetType: 'asc' },
  })

  return NextResponse.json(holdings)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { platformId, holdings, cashBalances } = body as {
    platformId: string
    holdings: ExtractedHolding[]
    cashBalances: ExtractedCash[]
  }

  // Upsert holdings (update if ticker exists on platform, create if new)
  for (const h of holdings) {
    // Ensure asset exists
    await db.asset.upsert({
      where: { symbol: h.ticker },
      update: { name: h.assetName, type: h.assetType, currency: h.currency },
      create: { symbol: h.ticker, name: h.assetName, type: h.assetType, currency: h.currency },
    })

    await db.holding.upsert({
      where: {
        userId_platformId_assetSymbol: {
          userId: session.user.id,
          platformId,
          assetSymbol: h.ticker,
        },
      },
      update: {
        quantity: h.quantity,
        costBasis: h.costBasis,
        assetName: h.assetName,
        currency: h.currency,
        assetType: h.assetType,
      },
      create: {
        userId: session.user.id,
        platformId,
        assetSymbol: h.ticker,
        assetName: h.assetName,
        quantity: h.quantity,
        costBasis: h.costBasis,
        currency: h.currency,
        assetType: h.assetType,
      },
    })
  }

  // Update cash accounts for this platform
  for (const cash of cashBalances) {
    const accountName = `${cash.label}`
    const existing = await db.account.findFirst({
      where: { userId: session.user.id, platformId, name: accountName },
    })

    if (existing) {
      await db.account.update({
        where: { id: existing.id },
        data: { balance: cash.amount, lastUpdated: new Date() },
      })
    } else {
      await db.account.create({
        data: {
          userId: session.user.id,
          platformId,
          name: accountName,
          type: 'cash',
          balance: cash.amount,
          currency: cash.currency,
        },
      })
    }
  }

  return NextResponse.json({ success: true })
}
```

Create `src/app/api/holdings/[id]/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  const result = await db.holding.updateMany({
    where: { id: params.id, userId: session.user.id },
    data: {
      quantity: body.quantity,
      costBasis: body.costBasis,
    },
  })

  if (result.count === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ success: true })
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await db.holding.deleteMany({
    where: { id: params.id, userId: session.user.id },
  })

  return NextResponse.json({ success: true })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/holdings/
git commit -m "feat: add holdings API with upsert for investment platforms"
```

---

### Task 16: Currency Conversion Helpers (TDD)

**Files:**
- Create: `src/lib/currency.ts`, `src/lib/prices/exchange-rate.ts`
- Test: `tests/lib/currency.test.ts`

- [ ] **Step 1: Write failing test**

Create `tests/lib/currency.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { convertToTHB, formatCurrency, formatThb } from '@/lib/currency'

describe('convertToTHB', () => {
  it('returns same amount for THB', () => {
    expect(convertToTHB(1000, 'THB', {})).toBe(1000)
  })

  it('converts USD to THB', () => {
    expect(convertToTHB(100, 'USD', { USD: 35.1 })).toBeCloseTo(3510)
  })

  it('throws on unknown currency with no rate', () => {
    expect(() => convertToTHB(100, 'EUR', {})).toThrow()
  })
})

describe('formatCurrency', () => {
  it('formats THB', () => {
    expect(formatCurrency(1234567, 'THB')).toBe('฿1,234,567')
  })

  it('formats USD', () => {
    expect(formatCurrency(1985.5, 'USD')).toBe('$1,985.50')
  })
})

describe('formatThb', () => {
  it('formats with baht sign', () => {
    expect(formatThb(450000)).toBe('฿450,000')
  })

  it('handles negative', () => {
    expect(formatThb(-45000)).toBe('-฿45,000')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/lib/currency.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement currency helpers**

Create `src/lib/currency.ts`:
```typescript
export function convertToTHB(
  amount: number,
  currency: string,
  rates: Record<string, number>
): number {
  if (currency === 'THB') return amount
  const rate = rates[currency]
  if (!rate) throw new Error(`No exchange rate for ${currency}`)
  return amount * rate
}

export function formatCurrency(amount: number, currency: string): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''

  switch (currency) {
    case 'THB':
      return `${sign}฿${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
    case 'USD':
      return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    default:
      return `${sign}${currency} ${abs.toLocaleString('en-US', { minimumFractionDigits: 2 })}`
  }
}

export function formatThb(amount: number): string {
  return formatCurrency(amount, 'THB')
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/lib/currency.test.ts
```
Expected: PASS.

- [ ] **Step 5: Create exchange rate fetcher**

Create `src/lib/prices/exchange-rate.ts`:
```typescript
export async function fetchExchangeRates(): Promise<Record<string, number>> {
  const response = await fetch(
    'https://api.exchangerate-api.com/v4/latest/THB'
  )

  if (!response.ok) throw new Error('Failed to fetch exchange rates')

  const data = await response.json()

  // API returns rates FROM THB, we need rates TO THB
  // e.g., if 1 THB = 0.0285 USD, then 1 USD = 1/0.0285 = 35.09 THB
  const rates: Record<string, number> = {}
  for (const [currency, rate] of Object.entries(data.rates)) {
    rates[currency] = 1 / (rate as number)
  }

  return rates
}
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/currency.ts src/lib/prices/exchange-rate.ts tests/lib/currency.test.ts
git commit -m "feat: add currency conversion and formatting helpers (TDD)"
```

---

### Task 17: Price Fetch Providers

**Files:**
- Create: `src/lib/prices/types.ts`, `src/lib/prices/yahoo.ts`, `src/lib/prices/coingecko.ts`, `src/lib/prices/gold.ts`

- [ ] **Step 1: Create price provider interface**

Create `src/lib/prices/types.ts`:
```typescript
import type { PriceData } from '@/types'

export interface IPriceProvider {
  id: string
  fetchPrice(symbol: string): Promise<PriceData>
  fetchPrices(symbols: string[]): Promise<PriceData[]>
}
```

- [ ] **Step 2: Implement Yahoo Finance provider**

Create `src/lib/prices/yahoo.ts`:
```typescript
import type { IPriceProvider } from './types'
import type { PriceData } from '@/types'

export class YahooFinanceProvider implements IPriceProvider {
  id = 'yahoo'

  async fetchPrice(symbol: string): Promise<PriceData> {
    const response = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`
    )

    if (!response.ok) throw new Error(`Yahoo Finance error for ${symbol}`)

    const data = await response.json()
    const meta = data.chart.result[0].meta
    const price = meta.regularMarketPrice
    const currency = meta.currency

    return {
      symbol,
      price,
      currency,
      date: new Date(),
      source: 'yahoo',
    }
  }

  async fetchPrices(symbols: string[]): Promise<PriceData[]> {
    return Promise.all(symbols.map((s) => this.fetchPrice(s)))
  }
}
```

- [ ] **Step 3: Implement CoinGecko provider**

Create `src/lib/prices/coingecko.ts`:
```typescript
import type { IPriceProvider } from './types'
import type { PriceData } from '@/types'

const COIN_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
}

export class CoinGeckoProvider implements IPriceProvider {
  id = 'coingecko'

  async fetchPrice(symbol: string): Promise<PriceData> {
    const coinId = COIN_MAP[symbol.toUpperCase()] || symbol.toLowerCase()

    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`
    )

    if (!response.ok) throw new Error(`CoinGecko error for ${symbol}`)

    const data = await response.json()
    const price = data[coinId]?.usd

    if (!price) throw new Error(`Price not found for ${symbol}`)

    return {
      symbol: symbol.toUpperCase(),
      price,
      currency: 'USD',
      date: new Date(),
      source: 'coingecko',
    }
  }

  async fetchPrices(symbols: string[]): Promise<PriceData[]> {
    const coinIds = symbols.map((s) => COIN_MAP[s.toUpperCase()] || s.toLowerCase())

    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${coinIds.join(',')}&vs_currencies=usd`
    )

    if (!response.ok) throw new Error('CoinGecko batch error')

    const data = await response.json()

    return symbols.map((symbol) => {
      const coinId = COIN_MAP[symbol.toUpperCase()] || symbol.toLowerCase()
      return {
        symbol: symbol.toUpperCase(),
        price: data[coinId]?.usd ?? 0,
        currency: 'USD',
        date: new Date(),
        source: 'coingecko',
      }
    })
  }
}
```

- [ ] **Step 4: Implement Gold price provider**

Create `src/lib/prices/gold.ts`:
```typescript
import type { IPriceProvider } from './types'
import type { PriceData } from '@/types'

export class GoldProvider implements IPriceProvider {
  id = 'goldapi'

  async fetchPrice(symbol: string): Promise<PriceData> {
    // Use a free gold price API
    const response = await fetch('https://api.metals.dev/v1/latest?api_key=demo&currency=THB&unit=gram')

    if (!response.ok) throw new Error('Gold price API error')

    const data = await response.json()
    const pricePerGram = data.metals?.gold ?? 0

    // Thai gold 96.5% = 15.244 grams per bahtgold (บาททอง)
    // 1 สลึง = 1/4 บาททอง = 3.811 grams
    const pricePerSalung = pricePerGram * 3.811 * 0.965

    return {
      symbol: 'GOLD965',
      price: pricePerSalung,
      currency: 'THB',
      date: new Date(),
      source: 'goldapi',
    }
  }

  async fetchPrices(symbols: string[]): Promise<PriceData[]> {
    const price = await this.fetchPrice('GOLD965')
    return symbols.map(() => price)
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add src/lib/prices/
git commit -m "feat: add Yahoo Finance, CoinGecko, and Gold price providers"
```

---

### Task 18: Price Fetch Scheduler

**Files:**
- Create: `src/lib/prices/scheduler.ts`, `src/app/api/prices/route.ts`

- [ ] **Step 1: Create price fetch API route**

Create `src/app/api/prices/route.ts`:
```typescript
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { YahooFinanceProvider } from '@/lib/prices/yahoo'
import { CoinGeckoProvider } from '@/lib/prices/coingecko'
import { GoldProvider } from '@/lib/prices/gold'
import type { PriceData } from '@/types'

export async function POST() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const holdings = await db.holding.findMany({
    where: { userId: session.user.id },
    include: { platform: true },
  })

  const yahoo = new YahooFinanceProvider()
  const coingecko = new CoinGeckoProvider()
  const gold = new GoldProvider()

  const results: PriceData[] = []

  // Group by price source
  const stockSymbols = holdings.filter((h) => ['stock', 'etf'].includes(h.assetType)).map((h) => h.assetSymbol)
  const cryptoSymbols = holdings.filter((h) => h.assetType === 'crypto').map((h) => h.assetSymbol)
  const goldSymbols = holdings.filter((h) => h.assetType === 'gold').map((h) => h.assetSymbol)

  if (stockSymbols.length) {
    try {
      const prices = await yahoo.fetchPrices(stockSymbols)
      results.push(...prices)
    } catch (e) {
      console.error('Yahoo fetch failed:', e)
    }
  }

  if (cryptoSymbols.length) {
    try {
      const prices = await coingecko.fetchPrices(cryptoSymbols)
      results.push(...prices)
    } catch (e) {
      console.error('CoinGecko fetch failed:', e)
    }
  }

  if (goldSymbols.length) {
    try {
      const prices = await gold.fetchPrices(goldSymbols)
      results.push(...prices)
    } catch (e) {
      console.error('Gold fetch failed:', e)
    }
  }

  // Save to price history
  for (const price of results) {
    await db.priceHistory.create({
      data: {
        assetSymbol: price.symbol,
        price: price.price,
        currency: price.currency,
        date: price.date,
        source: price.source,
      },
    })
  }

  return NextResponse.json({ updated: results.length, prices: results })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/prices/ src/lib/prices/scheduler.ts
git commit -m "feat: add price fetch API with multi-provider support"
```

---

### Task 19: Investments Page UI

**Files:**
- Create: `src/components/investments/portfolio-summary.tsx`, `src/components/investments/allocation-bar.tsx`, `src/components/investments/holdings-by-asset.tsx`, `src/components/investments/holdings-by-platform.tsx`, `src/app/investments/page.tsx`

This task creates all the investment page components. Due to size, the code follows the same Muji patterns established in Tasks 4-5 and the spec mockups. Each component is a focused file.

- [ ] **Step 1: Create portfolio summary component**

Create `src/components/investments/portfolio-summary.tsx`:
```tsx
'use client'

import { formatThb } from '@/lib/currency'

interface PortfolioSummaryProps {
  totalValue: number
  totalCost: number
  dailyChange: number
}

export function PortfolioSummary({ totalValue, totalCost, dailyChange }: PortfolioSummaryProps) {
  const allTimeChange = totalValue - totalCost
  const allTimePct = totalCost > 0 ? ((allTimeChange / totalCost) * 100).toFixed(1) : '0'
  const dailyPct = totalValue > 0 ? ((dailyChange / totalValue) * 100).toFixed(1) : '0'

  return (
    <div className="mb-7">
      <div className="label mb-1.5">Portfolio Value</div>
      <div className="text-3xl font-light" style={{ color: 'var(--text)', letterSpacing: '-1px' }}>
        {formatThb(totalValue)}
      </div>
      <div className="flex gap-4 mt-1.5 text-xs">
        <span style={{ color: allTimeChange >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
          {allTimeChange >= 0 ? '+' : ''}{formatThb(allTimeChange)} ({allTimePct}%) all time
        </span>
        <span style={{ color: 'var(--text-muted)' }}>·</span>
        <span style={{ color: dailyChange >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
          {dailyChange >= 0 ? '+' : ''}{formatThb(dailyChange)} ({dailyPct}%) today
        </span>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create allocation bar**

Create `src/components/investments/allocation-bar.tsx`:
```tsx
interface AllocationBarProps {
  categories: { label: string; value: number; color: string }[]
  total: number
}

export function AllocationBar({ categories, total }: AllocationBarProps) {
  return (
    <div className="mb-6">
      <div className="label mb-2.5">Allocation</div>
      <div className="flex rounded-sm overflow-hidden mb-2.5" style={{ height: 6 }}>
        {categories.map((cat) => (
          <div
            key={cat.label}
            style={{ width: `${(cat.value / total) * 100}%`, background: cat.color }}
          />
        ))}
      </div>
      <div className="flex gap-4 text-xs flex-wrap" style={{ color: 'var(--text-subtle)' }}>
        {categories.map((cat) => (
          <span key={cat.label}>
            <span style={{ color: cat.color }}>●</span> {cat.label} {((cat.value / total) * 100).toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create investments page with view toggle**

Create `src/app/investments/page.tsx`:
```tsx
'use client'

import { useState, useEffect } from 'react'
import { PortfolioSummary } from '@/components/investments/portfolio-summary'
import { AllocationBar } from '@/components/investments/allocation-bar'
import { formatCurrency, formatThb } from '@/lib/currency'

type ViewMode = 'asset' | 'platform'

interface Holding {
  id: string
  assetSymbol: string
  assetName: string
  quantity: number
  costBasis: number
  currency: string
  assetType: string
  platform: { id: string; name: string; brandColor: string }
}

export default function InvestmentsPage() {
  const [holdings, setHoldings] = useState<Holding[]>([])
  const [viewMode, setViewMode] = useState<ViewMode>('asset')

  useEffect(() => {
    fetch('/api/holdings').then((r) => r.json()).then(setHoldings)
  }, [])

  const totalCost = holdings.reduce((sum, h) => sum + h.costBasis, 0)
  const totalValue = totalCost * 1.05 // placeholder until price data

  // Group by asset type for allocation
  const categories = [
    { label: 'Stocks', types: ['stock', 'etf'], color: '#7A9B76' },
    { label: 'Crypto', types: ['crypto'], color: '#C4A55A' },
    { label: 'Funds', types: ['mutual_fund', 'rmf'], color: '#8A7F76' },
    { label: 'Gold', types: ['gold'], color: '#C4786A' },
  ].map((cat) => ({
    ...cat,
    value: holdings.filter((h) => cat.types.includes(h.assetType)).reduce((s, h) => s + h.costBasis, 0),
  })).filter((c) => c.value > 0)

  // Group by asset symbol (consolidate across platforms)
  const byAsset = holdings.reduce<Record<string, Holding[]>>((acc, h) => {
    if (!acc[h.assetSymbol]) acc[h.assetSymbol] = []
    acc[h.assetSymbol].push(h)
    return acc
  }, {})

  // Group by platform
  const byPlatform = holdings.reduce<Record<string, Holding[]>>((acc, h) => {
    const key = h.platform.id
    if (!acc[key]) acc[key] = []
    acc[key].push(h)
    return acc
  }, {})

  return (
    <div>
      <div className="flex justify-between items-start mb-6">
        <PortfolioSummary totalValue={totalValue} totalCost={totalCost} dailyChange={0} />
        <button
          onClick={() => fetch('/api/prices', { method: 'POST' })}
          className="text-xs underline"
          style={{ color: 'var(--text-muted)' }}
        >
          Update prices
        </button>
      </div>

      <div className="divider mb-6" />

      <AllocationBar categories={categories} total={totalCost || 1} />

      <div className="divider mb-5" />

      {/* View toggle */}
      <div className="flex gap-1 mb-4">
        <button
          onClick={() => setViewMode('asset')}
          className={`pill ${viewMode === 'asset' ? 'pill-active' : 'pill-inactive'}`}
        >
          By Asset
        </button>
        <button
          onClick={() => setViewMode('platform')}
          className={`pill ${viewMode === 'platform' ? 'pill-active' : 'pill-inactive'}`}
        >
          By Platform
        </button>
      </div>

      {/* By Asset view */}
      {viewMode === 'asset' && Object.entries(byAsset).map(([symbol, items]) => (
        <div key={symbol} className="card overflow-hidden mb-2.5">
          <div className="flex items-center px-3.5 py-3 gap-2.5" style={{ borderBottom: items.length > 1 ? '1px solid var(--border)' : 'none' }}>
            <div className="flex-1">
              <div className="text-sm font-medium" style={{ color: 'var(--text)' }}>{symbol}</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Total: {items.reduce((s, h) => s + h.quantity, 0)} {items[0].assetType === 'stock' ? 'shares' : 'units'}
                {items.length > 1 ? ` · ${items.length} platforms` : ` · ${items[0].platform.name}`}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm" style={{ color: 'var(--text)' }}>
                {formatCurrency(items.reduce((s, h) => s + h.costBasis, 0), items[0].currency)}
              </div>
            </div>
          </div>
          {items.length > 1 && items.map((h) => (
            <div key={h.id} className="flex items-center px-3.5 py-2 gap-2.5" style={{ paddingLeft: 28, borderBottom: '1px solid var(--section-bg)' }}>
              <span className="text-xs flex-1" style={{ color: 'var(--text-subtle)' }}>{h.platform.name}</span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{h.quantity}</span>
              <span className="text-xs" style={{ color: 'var(--text)' }}>
                {formatCurrency(h.costBasis, h.currency)}
              </span>
            </div>
          ))}
        </div>
      ))}

      {/* By Platform view */}
      {viewMode === 'platform' && Object.entries(byPlatform).map(([platformId, items]) => (
        <div key={platformId} className="mb-4">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium" style={{ color: 'var(--text)' }}>{items[0].platform.name}</span>
            </div>
            <span className="text-xs" style={{ color: 'var(--text)' }}>
              {formatThb(items.reduce((s, h) => s + h.costBasis, 0))}
            </span>
          </div>
          <div className="card overflow-hidden">
            {items.map((h) => (
              <div key={h.id} className="flex items-center px-3.5 py-2.5 gap-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="text-xs flex-1 font-medium" style={{ color: 'var(--text)' }}>{h.assetSymbol}</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{h.quantity}</span>
                <span className="text-xs" style={{ color: 'var(--text)', width: 80, textAlign: 'right' }}>
                  {formatCurrency(h.costBasis, h.currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}

      {holdings.length === 0 && (
        <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
          <p className="text-sm">No holdings yet</p>
          <p className="text-xs mt-1">Upload a Dime screenshot to get started</p>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Verify investments page**

```bash
npm run dev
```
Navigate to http://localhost:3000/investments. Verify: Muji style, view toggle works, empty state shows.

- [ ] **Step 5: Commit**

```bash
git add src/components/investments/ src/app/investments/
git commit -m "feat: add investments page with by-asset and by-platform views"
```

---

### Task 20: Accounts Page UI

**Files:**
- Create: `src/components/accounts/account-card.tsx`, `src/components/accounts/credit-card-card.tsx`, `src/components/accounts/transaction-list.tsx`, `src/app/accounts/page.tsx`, `src/app/accounts/[id]/page.tsx`

This task creates the accounts overview and detail pages following the same patterns. Due to plan length constraints, implementation follows the Muji mockups from the spec directly — brand color badges, utilization bars for credit cards, grouped-by-date transaction lists.

- [ ] **Step 1: Create account card component**

Create `src/components/accounts/account-card.tsx`:
```tsx
import Link from 'next/link'
import { formatThb } from '@/lib/currency'

interface AccountCardProps {
  id: string
  name: string
  balance: number
  platformName: string
  platformColor: string
  type: string
  lastUpdated: string
  creditLimit?: number
  dueDate?: string
}

export function AccountCard({ id, name, balance, platformName, platformColor, type, lastUpdated, creditLimit, dueDate }: AccountCardProps) {
  const isCreditCard = type === 'credit_card'
  const utilization = creditLimit ? (Math.abs(balance) / creditLimit) * 100 : 0
  const updatedText = new Date(lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  return (
    <Link href={`/accounts/${id}`} className="card block mb-2.5 no-underline">
      <div className="flex items-center px-3.5 py-3.5 gap-3">
        <div
          className="rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ width: 40, height: 40, background: platformColor }}
        >
          <span className="text-white text-xs font-semibold">{platformName.slice(0, 4)}</span>
        </div>
        <div className="flex-1">
          <div className="text-sm font-medium" style={{ color: 'var(--text)' }}>{name}</div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Updated {updatedText}
            {dueDate && ` · Due ${new Date(dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
          </div>
        </div>
        <div className="text-right">
          <div className="text-base" style={{ color: balance < 0 ? 'var(--negative)' : 'var(--text)' }}>
            {formatThb(balance)}
          </div>
          {creditLimit && (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Limit: {formatThb(creditLimit)}
            </div>
          )}
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>›</span>
      </div>

      {isCreditCard && creditLimit && (
        <div className="px-3.5 pb-2.5">
          <div className="rounded-sm overflow-hidden" style={{ height: 3, background: 'var(--border)' }}>
            <div style={{ height: '100%', width: `${utilization}%`, background: 'var(--negative)', borderRadius: 2 }} />
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{utilization.toFixed(1)}% used</div>
        </div>
      )}
    </Link>
  )
}
```

- [ ] **Step 2: Create accounts overview page**

Create `src/app/accounts/page.tsx`:
```tsx
'use client'

import { useState, useEffect } from 'react'
import { AccountCard } from '@/components/accounts/account-card'
import { formatThb } from '@/lib/currency'

interface Account {
  id: string
  name: string
  type: string
  balance: number
  currency: string
  creditLimit: number | null
  dueDate: string | null
  lastUpdated: string
  platform: { name: string; brandColor: string; type: string }
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])

  useEffect(() => {
    fetch('/api/accounts').then((r) => r.json()).then(setAccounts)
  }, [])

  const bankAccounts = accounts.filter((a) => a.type === 'savings')
  const creditCards = accounts.filter((a) => a.type === 'credit_card')
  const cashAccounts = accounts.filter((a) => a.type === 'cash')
  const investmentPlatforms = accounts.filter((a) => a.platform.type === 'investment' && a.type === 'cash')

  const totalCash = [...bankAccounts, ...cashAccounts].reduce((s, a) => s + a.balance, 0)
  const totalCredit = creditCards.reduce((s, a) => s + a.balance, 0)

  return (
    <div>
      <div className="mb-6">
        <div className="label mb-1.5">Total Cash & Credit</div>
        <div className="flex items-baseline gap-4">
          <span className="text-3xl font-light" style={{ color: 'var(--text)', letterSpacing: '-1px' }}>
            {formatThb(totalCash + totalCredit)}
          </span>
          <span className="text-xs">
            <span style={{ color: 'var(--positive)' }}>{formatThb(totalCash)} cash</span>
            <span className="mx-1.5" style={{ color: 'var(--text-muted)' }}>·</span>
            <span style={{ color: 'var(--negative)' }}>{formatThb(totalCredit)} credit</span>
          </span>
        </div>
      </div>

      <div className="divider mb-5" />

      {bankAccounts.length > 0 && (
        <div className="mb-6">
          <div className="label mb-2.5">Bank Accounts</div>
          {bankAccounts.map((a) => (
            <AccountCard
              key={a.id}
              id={a.id}
              name={a.name}
              balance={a.balance}
              platformName={a.platform.name}
              platformColor={a.platform.brandColor}
              type={a.type}
              lastUpdated={a.lastUpdated}
            />
          ))}
        </div>
      )}

      {creditCards.length > 0 && (
        <div className="mb-6">
          <div className="label mb-2.5">Credit Cards</div>
          {creditCards.map((a) => (
            <AccountCard
              key={a.id}
              id={a.id}
              name={a.name}
              balance={a.balance}
              platformName={a.platform.name}
              platformColor={a.platform.brandColor}
              type={a.type}
              lastUpdated={a.lastUpdated}
              creditLimit={a.creditLimit ?? undefined}
              dueDate={a.dueDate ?? undefined}
            />
          ))}
        </div>
      )}

      {accounts.length === 0 && (
        <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
          <p className="text-sm">No accounts yet</p>
          <p className="text-xs mt-1">Upload a statement to add your first account</p>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Create account detail page**

Create `src/app/accounts/[id]/page.tsx`:
```tsx
'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { formatThb } from '@/lib/currency'

interface Transaction {
  id: string
  date: string
  description: string
  amount: number
  currency: string
  foreignAmount: number | null
  foreignCurrency: string | null
  fxRate: number | null
}

interface AccountDetail {
  id: string
  name: string
  balance: number
  type: string
  lastUpdated: string
  platform: { name: string; brandColor: string }
  transactions: Transaction[]
}

export default function AccountDetailPage() {
  const { id } = useParams()
  const [account, setAccount] = useState<AccountDetail | null>(null)
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all')

  useEffect(() => {
    fetch(`/api/accounts/${id}`).then((r) => r.json()).then(setAccount)
  }, [id])

  if (!account) return null

  const filteredTx = account.transactions.filter((t) => {
    if (filter === 'in') return t.amount > 0
    if (filter === 'out') return t.amount < 0
    return true
  })

  // Group by date
  const grouped = filteredTx.reduce<Record<string, Transaction[]>>((acc, t) => {
    const date = new Date(t.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
    if (!acc[date]) acc[date] = []
    acc[date].push(t)
    return acc
  }, {})

  return (
    <div>
      <Link href="/accounts" className="text-xs no-underline mb-4 block" style={{ color: 'var(--text-muted)' }}>
        ← Accounts
      </Link>

      <div className="flex items-center gap-3 mb-5">
        <div
          className="rounded-lg flex items-center justify-center"
          style={{ width: 44, height: 44, background: account.platform.brandColor }}
        >
          <span className="text-white text-xs font-semibold">{account.platform.name.slice(0, 4)}</span>
        </div>
        <div className="flex-1">
          <div className="text-base font-medium" style={{ color: 'var(--text)' }}>{account.name}</div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{account.platform.name}</div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-light" style={{ color: 'var(--text)' }}>{formatThb(account.balance)}</div>
        </div>
      </div>

      {/* Filter */}
      <div className="flex justify-between items-center mb-2.5">
        <div className="label">Transactions</div>
        <div className="flex gap-1">
          {(['all', 'in', 'out'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`pill text-xs ${filter === f ? 'pill-active' : 'pill-inactive'}`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        {Object.entries(grouped).map(([date, txs]) => (
          <div key={date}>
            <div className="px-3.5 py-1.5 label" style={{ background: 'var(--section-bg)' }}>{date}</div>
            {txs.map((t) => (
              <div key={t.id} className="flex items-center px-3.5 py-2.5 gap-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="flex-1">
                  <div className="text-xs" style={{ color: 'var(--text)' }}>{t.description}</div>
                  {t.foreignAmount && (
                    <div className="text-xs" style={{ color: 'var(--warning)' }}>
                      {t.foreignCurrency} {t.foreignAmount} · rate {t.fxRate}
                    </div>
                  )}
                </div>
                <span className="text-xs" style={{ color: t.amount > 0 ? 'var(--positive)' : 'var(--negative)' }}>
                  {t.amount > 0 ? '+' : ''}{formatThb(t.amount)}
                </span>
              </div>
            ))}
          </div>
        ))}

        {filteredTx.length === 0 && (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>No transactions</div>
        )}
      </div>

      {/* Upload prompt */}
      <div className="card mt-4 p-3.5 text-center" style={{ borderStyle: 'dashed' }}>
        <div className="text-xs" style={{ color: 'var(--text)' }}>Have a newer statement?</div>
        <Link href="/upload" className="pill pill-active mt-2 inline-block no-underline text-xs">
          Upload statement
        </Link>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Verify accounts pages**

```bash
npm run dev
```
Navigate to http://localhost:3000/accounts. Verify Muji style, account cards, credit card utilization bars.

- [ ] **Step 5: Commit**

```bash
git add src/components/accounts/ src/app/accounts/
git commit -m "feat: add accounts overview and detail pages"
```

---

## Phase 4 — Dashboard & Charts

### Task 21: ECharts Muji Theme

**Files:**
- Create: `src/components/charts/muji-theme.ts`

- [ ] **Step 1: Create ECharts theme**

Create `src/components/charts/muji-theme.ts`:
```typescript
export const mujiLightTheme = {
  color: ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A'],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Inter, -apple-system, sans-serif' },
  title: { textStyle: { color: '#3D3531', fontWeight: 300 } },
  legend: { textStyle: { color: '#6B625A' } },
  tooltip: {
    backgroundColor: '#3D3531',
    borderWidth: 0,
    textStyle: { color: '#FAF8F5', fontSize: 11 },
    extraCssText: 'border-radius: 6px; padding: 6px 10px;',
  },
  xAxis: {
    axisLine: { lineStyle: { color: '#EDE8E3' } },
    axisLabel: { color: '#A09890', fontSize: 10 },
    splitLine: { lineStyle: { color: '#F5F2EF' } },
  },
  yAxis: {
    axisLine: { show: false },
    axisLabel: { color: '#A09890', fontSize: 10 },
    splitLine: { lineStyle: { color: '#F5F2EF' } },
  },
}

export const mujiDarkTheme = {
  color: ['#8BAF86', '#C4A55A', '#8A7F76', '#C4786A'],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Inter, -apple-system, sans-serif' },
  title: { textStyle: { color: '#E8E2DA', fontWeight: 300 } },
  legend: { textStyle: { color: '#A09890' } },
  tooltip: {
    backgroundColor: '#3D3531',
    borderWidth: 0,
    textStyle: { color: '#FAF8F5', fontSize: 11 },
    extraCssText: 'border-radius: 6px; padding: 6px 10px;',
  },
  xAxis: {
    axisLine: { lineStyle: { color: '#2E2A25' } },
    axisLabel: { color: '#6B625A', fontSize: 10 },
    splitLine: { lineStyle: { color: '#2E2A25' } },
  },
  yAxis: {
    axisLine: { show: false },
    axisLabel: { color: '#6B625A', fontSize: 10 },
    splitLine: { lineStyle: { color: '#2E2A25' } },
  },
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/charts/muji-theme.ts
git commit -m "feat: add ECharts Muji theme for light and dark modes"
```

---

### Task 22: Widget Wrapper & Grid

**Files:**
- Create: `src/components/dashboard/widget-wrapper.tsx`, `src/components/dashboard/widget-grid.tsx`, `src/lib/widgets.ts`

- [ ] **Step 1: Create widget registry**

Create `src/lib/widgets.ts`:
```typescript
import type { WidgetDefinition } from '@/types'

export const WIDGET_DEFINITIONS: WidgetDefinition[] = [
  { id: 'net-worth', name: 'Net Worth', description: 'Total value + monthly change', defaultEnabled: true, alwaysOn: true, size: 'full' },
  { id: 'asset-breakdown', name: 'Asset Breakdown', description: 'Cash, investments, cards, gold', defaultEnabled: true, size: 'full' },
  { id: 'portfolio-area', name: 'Portfolio Chart', description: 'Area chart — value over time', defaultEnabled: true, size: 'full' },
  { id: 'allocation-donut', name: 'Allocation Donut', description: 'Category breakdown circle', defaultEnabled: true, size: 'half' },
  { id: 'platform-treemap', name: 'Platform Treemap', description: 'Platform distribution', defaultEnabled: false, size: 'half' },
  { id: 'composition-stacked', name: 'Composition', description: 'Portfolio composition over time', defaultEnabled: false, size: 'full' },
  { id: 'waterfall', name: 'Net Worth Waterfall', description: 'Monthly change breakdown', defaultEnabled: false, size: 'half' },
  { id: 'health-radar', name: 'Portfolio Health', description: 'Diversification, risk, growth score', defaultEnabled: false, size: 'half' },
  { id: 'savings-gauge', name: 'Savings Rate', description: 'Gauge — monthly savings %', defaultEnabled: true, size: 'half' },
  { id: 'income-expense-bar', name: 'Income vs Expense', description: 'Monthly bar chart', defaultEnabled: true, size: 'full' },
  { id: 'spending-heatmap', name: 'Spending Heatmap', description: 'Calendar view of daily expenses', defaultEnabled: false, size: 'full' },
  { id: 'risk-return-scatter', name: 'Risk vs Return', description: 'Scatter plot per asset', defaultEnabled: false, size: 'half' },
]

export const PRESETS = {
  minimal: ['net-worth', 'asset-breakdown', 'recent-transactions', 'quick-actions'],
  balanced: ['net-worth', 'asset-breakdown', 'portfolio-area', 'allocation-donut', 'income-expense-bar', 'savings-gauge', 'recent-transactions', 'quick-actions'],
  full: WIDGET_DEFINITIONS.map((w) => w.id),
}
```

- [ ] **Step 2: Create widget wrapper with inline controls**

Create `src/components/dashboard/widget-wrapper.tsx`:
```tsx
'use client'

import { useState } from 'react'

interface WidgetWrapperProps {
  id: string
  title: string
  size: 'full' | 'half' | 'inline'
  alwaysOn?: boolean
  onHide: (id: string) => void
  children: React.ReactNode
}

export function WidgetWrapper({ id, title, size, alwaysOn, onHide, children }: WidgetWrapperProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <div
      className="card relative"
      style={{
        padding: 14,
        gridColumn: isExpanded || size === 'full' ? 'span 2' : 'span 1',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Inline controls */}
      {isHovered && !alwaysOn && (
        <div
          className="absolute top-2 right-2 flex gap-1 rounded-md px-0.5"
          style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
        >
          <button className="px-1.5 py-0.5 text-xs" style={{ color: 'var(--text-muted)' }} title="Drag">⠿</button>
          <button
            className="px-1.5 py-0.5 text-xs"
            style={{ color: 'var(--text-muted)' }}
            title={isExpanded ? 'Collapse' : 'Expand'}
            onClick={() => setIsExpanded(!isExpanded)}
          >
            ⤢
          </button>
          <button
            className="px-1.5 py-0.5 text-xs"
            style={{ color: 'var(--negative)' }}
            title="Hide"
            onClick={() => onHide(id)}
          >
            ✕
          </button>
        </div>
      )}

      <div className="label mb-2">{title}</div>
      {children}
    </div>
  )
}
```

- [ ] **Step 3: Create widget grid**

Create `src/components/dashboard/widget-grid.tsx`:
```tsx
'use client'

import { useState, useCallback } from 'react'
import type { WidgetConfig } from '@/types'

interface WidgetGridProps {
  configs: WidgetConfig[]
  onConfigChange: (configs: WidgetConfig[]) => void
  children: (props: {
    isEnabled: (id: string) => boolean
    onHide: (id: string) => void
  }) => React.ReactNode
}

export function WidgetGrid({ configs, onConfigChange, children }: WidgetGridProps) {
  const [undoWidget, setUndoWidget] = useState<string | null>(null)

  const isEnabled = useCallback((id: string) => {
    const config = configs.find((c) => c.id === id)
    return config ? config.enabled : true
  }, [configs])

  const onHide = useCallback((id: string) => {
    const updated = configs.map((c) =>
      c.id === id ? { ...c, enabled: false } : c
    )
    onConfigChange(updated)
    setUndoWidget(id)
    setTimeout(() => setUndoWidget(null), 5000)
  }, [configs, onConfigChange])

  const onUndo = useCallback(() => {
    if (!undoWidget) return
    const updated = configs.map((c) =>
      c.id === undoWidget ? { ...c, enabled: true } : c
    )
    onConfigChange(updated)
    setUndoWidget(null)
  }, [undoWidget, configs, onConfigChange])

  return (
    <>
      <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        {children({ isEnabled, onHide })}
      </div>

      {/* Undo toast */}
      {undoWidget && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 flex justify-between items-center px-4 py-2.5 rounded-lg"
          style={{ background: 'var(--text)', color: 'var(--bg)', minWidth: 280 }}
        >
          <span className="text-xs">Widget hidden</span>
          <button onClick={onUndo} className="text-xs underline" style={{ color: 'var(--warning)' }}>
            Undo
          </button>
        </div>
      )}
    </>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add src/components/dashboard/ src/lib/widgets.ts
git commit -m "feat: add widget wrapper with inline controls and undo toast"
```

---

### Task 23–27: ECharts Components

Tasks 23–27 create the 12 ECharts components. Each follows the same pattern: a React component using `echarts-for-react`, consuming the Muji theme, with responsive resize. Due to plan length, I'll outline the pattern and list all files.

**Files to create:**
- `src/components/charts/portfolio-area.tsx`
- `src/components/charts/allocation-donut.tsx`
- `src/components/charts/platform-treemap.tsx`
- `src/components/charts/composition-stacked.tsx`
- `src/components/charts/waterfall.tsx`
- `src/components/charts/health-radar.tsx`
- `src/components/charts/savings-gauge.tsx`
- `src/components/charts/income-expense-bar.tsx`
- `src/components/charts/spending-heatmap.tsx`
- `src/components/charts/asset-candlestick.tsx`
- `src/components/charts/holding-sparkline.tsx`
- `src/components/charts/risk-return-scatter.tsx`

Each chart component follows this template pattern:

```tsx
'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/components/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface ChartProps {
  data: any[] // typed per chart
}

export function ChartName({ data }: ChartProps) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const option = {
    // ECharts config specific to this chart type
  }

  return (
    <ReactECharts
      option={option}
      theme={theme}
      style={{ height: 200, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  )
}
```

- [ ] **Step 1: Create all 12 chart components** following the template above, with chart-specific ECharts options matching the spec mockups.

- [ ] **Step 2: Commit after each batch** (group into 2-3 commits by chart type: portfolio charts, account charts, investment charts).

---

### Task 28: Dashboard Page — Wire Everything Together

**Files:**
- Create: `src/components/dashboard/net-worth.tsx`, `src/components/dashboard/asset-breakdown.tsx`, `src/components/dashboard/recent-transactions.tsx`, `src/components/dashboard/quick-actions.tsx`
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Create net worth component**

Create `src/components/dashboard/net-worth.tsx`:
```tsx
'use client'

import { formatThb } from '@/lib/currency'

interface NetWorthProps {
  total: number
  monthlyChange: number
}

export function NetWorth({ total, monthlyChange }: NetWorthProps) {
  const pct = total > 0 ? ((monthlyChange / (total - monthlyChange)) * 100).toFixed(1) : '0'

  return (
    <div className="text-center mb-8">
      <div className="label mb-1.5">Net Worth</div>
      <div className="text-4xl font-light" style={{ color: 'var(--text)', letterSpacing: '-1px' }}>
        {formatThb(total)}
      </div>
      <div className="text-xs mt-1" style={{ color: monthlyChange >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
        {monthlyChange >= 0 ? '+' : ''}{formatThb(monthlyChange)} ({pct}%)
        <span className="ml-1" style={{ color: 'var(--text-muted)' }}>this month</span>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create asset breakdown**

Create `src/components/dashboard/asset-breakdown.tsx`:
```tsx
'use client'

import { formatThb } from '@/lib/currency'

interface AssetBreakdownProps {
  cash: number
  investments: number
  creditCards: number
  gold: number
  total: number
}

export function AssetBreakdown({ cash, investments, creditCards, gold, total }: AssetBreakdownProps) {
  const items = [
    { label: 'Cash', value: cash, color: '#7A9B76' },
    { label: 'Investments', value: investments, color: '#C4A55A' },
    { label: 'Credit Cards', value: creditCards, color: '#C4786A' },
    { label: 'Gold', value: gold, color: '#8A7F76' },
  ]

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
      {items.map((item) => (
        <div key={item.label} className="card p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="rounded-full" style={{ width: 6, height: 6, background: item.color }} />
            <span className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)', fontSize: 9 }}>
              {item.label}
            </span>
          </div>
          <div className="text-lg" style={{ color: item.value < 0 ? 'var(--negative)' : 'var(--text)' }}>
            {formatThb(item.value)}
          </div>
          {total > 0 && item.value > 0 && (
            <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              {((item.value / total) * 100).toFixed(1)}%
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create quick actions**

Create `src/components/dashboard/quick-actions.tsx`:
```tsx
import Link from 'next/link'

export function QuickActions() {
  const actions = [
    { href: '/upload', label: 'Upload statement', desc: 'Scan PDF or photo' },
    { href: '/investments', label: 'Add investment', desc: 'Manual entry or scan' },
    { href: '/accounts', label: 'Add account', desc: 'Bank, card, or cash' },
  ]

  return (
    <div className="flex flex-col gap-2">
      {actions.map((action) => (
        <Link
          key={action.href}
          href={action.href}
          className="card flex items-center gap-3 px-3 py-3 no-underline"
        >
          <div>
            <div className="text-xs font-medium" style={{ color: 'var(--text)' }}>{action.label}</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{action.desc}</div>
          </div>
        </Link>
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Create dashboard page**

Replace `src/app/page.tsx`:
```tsx
'use client'

import { useState, useEffect } from 'react'
import { NetWorth } from '@/components/dashboard/net-worth'
import { AssetBreakdown } from '@/components/dashboard/asset-breakdown'
import { QuickActions } from '@/components/dashboard/quick-actions'
import { WidgetWrapper } from '@/components/dashboard/widget-wrapper'
import { WidgetGrid } from '@/components/dashboard/widget-grid'
import { WIDGET_DEFINITIONS } from '@/lib/widgets'
import type { WidgetConfig } from '@/types'

export default function DashboardPage() {
  const [accounts, setAccounts] = useState<any[]>([])
  const [holdings, setHoldings] = useState<any[]>([])
  const [widgetConfigs, setWidgetConfigs] = useState<WidgetConfig[]>(
    WIDGET_DEFINITIONS.map((w, i) => ({ id: w.id, enabled: w.defaultEnabled, order: i }))
  )

  useEffect(() => {
    fetch('/api/accounts').then((r) => r.json()).then(setAccounts)
    fetch('/api/holdings').then((r) => r.json()).then(setHoldings)
  }, [])

  const cash = accounts.filter((a: any) => a.type === 'savings' || a.type === 'cash').reduce((s: number, a: any) => s + a.balance, 0)
  const creditCards = accounts.filter((a: any) => a.type === 'credit_card').reduce((s: number, a: any) => s + a.balance, 0)
  const investments = holdings.reduce((s: number, h: any) => s + h.costBasis, 0)
  const total = cash + investments + creditCards

  async function saveWidgetConfig(configs: WidgetConfig[]) {
    setWidgetConfigs(configs)
    await fetch('/api/widgets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgets: configs }),
    })
  }

  return (
    <WidgetGrid configs={widgetConfigs} onConfigChange={saveWidgetConfig}>
      {({ isEnabled, onHide }) => (
        <>
          {/* Net Worth — always on */}
          <div style={{ gridColumn: 'span 2' }}>
            <NetWorth total={total} monthlyChange={0} />
          </div>

          <div className="divider" style={{ gridColumn: 'span 2' }} />

          {/* Asset Breakdown */}
          {isEnabled('asset-breakdown') && (
            <WidgetWrapper id="asset-breakdown" title="Assets" size="full" onHide={onHide}>
              <AssetBreakdown cash={cash} investments={investments} creditCards={creditCards} gold={0} total={total} />
            </WidgetWrapper>
          )}

          {/* Quick Actions */}
          <WidgetWrapper id="quick-actions" title="Quick Actions" size="half" alwaysOn onHide={onHide}>
            <QuickActions />
          </WidgetWrapper>
        </>
      )}
    </WidgetGrid>
  )
}
```

- [ ] **Step 5: Create widget config API**

Create `src/app/api/widgets/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  await db.user.update({
    where: { id: session.user.id },
    data: {
      dashboardConfig: body,
    },
  })

  return NextResponse.json({ success: true })
}
```

- [ ] **Step 6: Verify dashboard**

```bash
npm run dev
```
Navigate to http://localhost:3000. Verify: net worth, asset cards, quick actions render in Muji style. Widget controls appear on hover.

- [ ] **Step 7: Commit**

```bash
git add src/components/dashboard/ src/app/page.tsx src/app/api/widgets/
git commit -m "feat: add dashboard page with widget system"
```

---

### Task 29: Settings Page

**Files:**
- Create: `src/app/settings/page.tsx`

- [ ] **Step 1: Create settings page with tabs for Profile, AI Models, Widgets, and Theme**

The settings page includes:
- **Profile tab:** name, email, password change form
- **AI Models tab:** API key inputs for Gemini, Minimax, Ollama endpoint URL, default model selector
- **Widgets tab:** full widget list with toggles + drag reorder + preset buttons (Minimal/Balanced/Full) — reuses the same WidgetConfig data from the dashboard
- **Theme tab:** light/dark/system selector

All follow Muji pill-tab navigation pattern established in the mockups.

- [ ] **Step 2: Verify settings page**

```bash
npm run dev
```
Navigate to http://localhost:3000/settings. Verify all tabs render.

- [ ] **Step 3: Commit**

```bash
git add src/app/settings/
git commit -m "feat: add settings page with profile, AI models, widgets, and theme"
```

---

## Post-Phase Checklist

After all 4 phases:

- [ ] Run full test suite: `npm test`
- [ ] Run build: `npm run build`
- [ ] Test login → upload → review → dashboard flow end-to-end
- [ ] Verify dark/light theme on all pages
- [ ] Verify widget enable/disable + undo toast
- [ ] Add `.superpowers/` to `.gitignore`
