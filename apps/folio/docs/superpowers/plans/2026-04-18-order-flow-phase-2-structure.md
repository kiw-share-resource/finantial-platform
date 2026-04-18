# Order Flow MVP — Phase 2: Shared Kernel, Folder Structure & Folio URL Migration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare `apps/folio/` to host both portfolio and strategy UIs as bounded contexts with enforced boundaries. Extract `packages/db`. Create the `src/shared/` + `src/domains/` + `src/infrastructure/` + `src/components/{ui,landing,folio,strategy}/` skeleton. Migrate folio routes from root to `/folio/*`. Ship a landing page at `/` with an app switcher.

**Architecture:** Modular-monolith foundation. Every user-visible folio URL moves from `/X` to `/folio/X` (permanent redirects preserve bookmarks). A new landing page becomes `/`. Empty `/strategy/*` skeleton exists but has no content yet (Phase 6 fills it in). ESLint `no-restricted-paths` rules make boundary violations fail the build.

**Tech Stack:** pnpm 10, Turborepo 2, Next.js 16 (App Router + route groups + middleware), Prisma 7 (extracted to `packages/db`), ESLint 9 with `eslint-plugin-import`, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` (§5, §6, §13 Phase 2)

**Prerequisites:** Phase 1 merged or on the same branch. `apps/folio/` exists, `pnpm -F folio test` green.

---

## Scope

**In scope:**
- `packages/db/` — extract Prisma schema + client from folio.
- Folder skeletons: `src/domains/{folio,strategy}/`, `src/infrastructure/{folio,strategy,shared}/`, `src/components/{ui,landing,folio,strategy}/`, `src/shared/{auth,identity,theme,config,observability,types}/`.
- `tsconfig.json` path alias `@/*` confirmed (already exists in folio; verify).
- ESLint `no-restricted-paths` rules per spec §5.2 invariants.
- Folio URL migration: move all user-visible routes from `/X` to `/folio/X`. Move all API routes from `/api/X` to `/api/folio/X`.
- Move folio components from `src/components/{accounts,investments,upload,dashboard,charts}/` into `src/components/folio/...`.
- Move shared chrome components (`nav.tsx`, `theme-toggle.tsx`, `theme-provider.tsx`) into `src/components/ui/`.
- Create the landing page at `src/app/page.tsx`.
- Create `AppSwitcher` component (used by both section layouts and landing).
- Permanent redirects in `next.config.ts` for every old URL.
- Middleware in `src/shared/auth/middleware.ts` guarding `/folio/*` and `/strategy/*`.

**Out of scope:**
- Python `strategy-api/` (Phase 3–5).
- Actual strategy features (Phase 6).
- CI config (Phase 7).
- New features in folio — strictly a structural + URL migration.
- `packages/auth`, `packages/ui` — NOT created (merged-UI decision in spec §5.1).

---

## File Inventory

**Created:**
- `packages/db/package.json` — `@folio/db` workspace package
- `packages/db/prisma/` — moved from `apps/folio/prisma/`
- `packages/db/src/index.ts` — exports generated client + types
- `packages/db/tsconfig.json`
- `apps/folio/src/shared/README.md` — allow-list / rationale doc
- `apps/folio/src/shared/auth/session.ts`, `apps/folio/src/shared/auth/middleware.ts`
- `apps/folio/src/shared/identity/user.ts`
- `apps/folio/src/shared/theme/{theme-provider.tsx,use-theme.ts}` — moved from `src/components/`
- `apps/folio/src/shared/config/env.ts`
- `apps/folio/src/shared/observability/logger.ts`
- `apps/folio/src/shared/types/{branded.ts,result.ts}`
- `apps/folio/src/domains/folio/index.ts` (empty stub for now)
- `apps/folio/src/domains/strategy/index.ts` (empty stub)
- `apps/folio/src/infrastructure/{folio,strategy,shared}/.gitkeep`
- `apps/folio/src/components/ui/{nav.tsx,app-switcher.tsx,user-menu.tsx}` — moved + new
- `apps/folio/src/components/landing/{app-card.tsx,recent-activity.tsx}`
- `apps/folio/src/app/page.tsx` — **rewritten** as landing page
- `apps/folio/src/app/folio/layout.tsx` — new folio chrome
- `apps/folio/src/app/folio/page.tsx` — moved from old `src/app/page.tsx`
- `apps/folio/src/app/strategy/layout.tsx` — empty strategy chrome
- `apps/folio/src/app/strategy/page.tsx` — placeholder "coming soon"
- `apps/folio/src/middleware.ts` — re-exports `shared/auth/middleware.ts`
- `docs/architecture/adding-a-section.md` — template

**Modified:**
- `apps/folio/package.json` — add `@folio/db` workspace dep, remove `prisma` + `@prisma/client` (now from `@folio/db`)
- `apps/folio/eslint.config.mjs` — add `no-restricted-paths` rules
- `apps/folio/tsconfig.json` — confirm `@/*` alias
- `apps/folio/next.config.ts` — add `redirects()`
- `apps/folio/prisma.config.ts` — **deleted** (moved to `packages/db/`)

**Moved (via `git mv`):**
- `apps/folio/src/app/{accounts,investments,upload,settings}/**` → `apps/folio/src/app/folio/{accounts,investments,upload,settings}/**`
- `apps/folio/src/app/page.tsx` → `apps/folio/src/app/folio/page.tsx`
- `apps/folio/src/app/api/{accounts,holdings,transactions,platforms,scan,prices,widgets}/**` → `apps/folio/src/app/api/folio/...`
- `apps/folio/src/components/{accounts,investments,upload,dashboard,charts}/**` → `apps/folio/src/components/folio/...`
- `apps/folio/src/components/nav.tsx` → `apps/folio/src/components/ui/nav.tsx`
- `apps/folio/src/components/theme-toggle.tsx` → `apps/folio/src/components/ui/theme-toggle.tsx`
- `apps/folio/src/components/theme-provider.tsx` → `apps/folio/src/shared/theme/theme-provider.tsx`
- `apps/folio/prisma/**` → `packages/db/prisma/**`

---

## Phase Layout

| Group | Tasks | Deliverable |
|---|---|---|
| A — `packages/db` extraction | 1–3 | `@folio/db` workspace package; folio imports `@folio/db` |
| B — `src/shared/` kernel | 4–7 | shared/auth + theme + config + logger + types scaffold |
| C — Domain + infra + component skeletons | 8–10 | empty `domains/`, `infrastructure/`, `components/{ui,landing,folio,strategy}/` folders |
| D — Path alias + ESLint boundaries | 11–12 | `@/*` verified; `no-restricted-paths` fails on violation |
| E — Folio URL migration | 13–17 | all folio routes and APIs under `/folio/*`, old paths redirected |
| F — Landing + AppSwitcher + Strategy placeholder | 18–20 | `/` renders landing, `/strategy` renders placeholder |
| G — Middleware + redirects + smoke | 21–23 | Middleware guards routes; old URLs 308 to new; dev server + tests + build green |
| H — Adding-a-section template + commit | 24–25 | `docs/architecture/adding-a-section.md`; single commit on `feat/monorepo-phase-2` |

---

## Group A — `packages/db` Extraction

### Task 1: Create the `@folio/db` package skeleton

**Files:**
- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`
- Create: `packages/db/src/index.ts`

- [ ] **Step 1: `packages/db/package.json`**

```json
{
  "name": "@folio/db",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "db:migrate": "prisma migrate dev",
    "db:push": "prisma db push",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio",
    "db:generate": "prisma generate"
  },
  "dependencies": {
    "@prisma/adapter-pg": "^7.7.0",
    "@prisma/client": "^7.7.0",
    "dotenv": "^16.4.0",
    "pg": "^8.20.0"
  },
  "devDependencies": {
    "prisma": "^7.7.0",
    "tsx": "^4.21.0"
  },
  "prisma": {
    "seed": "tsx prisma/seed.mts"
  }
}
```

- [ ] **Step 2: `packages/db/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "outDir": "./dist"
  },
  "include": ["src/**/*", "prisma/**/*"]
}
```

- [ ] **Step 3: `packages/db/src/index.ts` (placeholder — will be populated in Task 3)**

```ts
// Populated after prisma is moved into this package.
export {}
```

### Task 2: Move folio's `prisma/` + `prisma.config.ts` into `packages/db`

**Files:**
- Moved via `git mv`: `apps/folio/prisma/` → `packages/db/prisma/`
- Moved via `git mv`: `apps/folio/prisma.config.ts` → `packages/db/prisma.config.ts`

- [ ] **Step 1: Move directory and config**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-2
git mv apps/folio/prisma packages/db/prisma
git mv apps/folio/prisma.config.ts packages/db/prisma.config.ts
```

- [ ] **Step 2: Verify**

```bash
test -f packages/db/prisma/schema.prisma && echo "schema OK"
test -f packages/db/prisma.config.ts && echo "config OK"
test ! -d apps/folio/prisma && echo "old path gone OK"
```

- [ ] **Step 3: Update `packages/db/prisma.config.ts` to reflect new seed path**

The file currently says `seed: "npx tsx prisma/seed.mts"`. Paths are relative to CWD (which will be `packages/db/` when prisma runs) — so `prisma/seed.mts` is still correct. Verify:

```bash
grep "seed:" packages/db/prisma.config.ts
```

Expected: `seed: "npx tsx prisma/seed.mts"` (unchanged).

### Task 3: Wire folio to consume `@folio/db`

**Files:**
- Modify: `apps/folio/package.json` — add workspace dep, remove prisma deps
- Modify: `packages/db/src/index.ts` — export generated client
- Modify: every folio file that imports from `@/generated/prisma/client` → change to `@folio/db`

- [ ] **Step 1: Update `apps/folio/package.json`**

Remove from dependencies:
```diff
-  "@prisma/adapter-pg": "^7.7.0",
-  "@prisma/client": "^7.7.0",
-  "pg": "^8.20.0",
```

Remove from devDependencies:
```diff
-  "@types/pg": "^8.20.0",
-  "prisma": "^7.7.0",
```

Remove the `"prisma": { "seed": ... }` block (now lives in `packages/db/package.json`).

Remove from `scripts` (prisma scripts move to `@folio/db`):
```diff
-  "db:migrate": "prisma migrate dev",
-  "db:push": "prisma db push",
-  "db:seed": "prisma db seed",
-  "db:studio": "prisma studio",
```

Add to dependencies:
```diff
+  "@folio/db": "workspace:*",
```

- [ ] **Step 2: Populate `packages/db/src/index.ts`**

```ts
import { PrismaPg } from "@prisma/adapter-pg"
// Prisma 7 generates client under prisma/ by default; schema.prisma will
// emit to ./src/generated/prisma/client which is re-exported here.
export * from "./generated/prisma/client"
export type * from "./generated/prisma/client"

import { PrismaClient } from "./generated/prisma/client"

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error("DATABASE_URL is not set")
}

const adapter = new PrismaPg({ connectionString })
export const prisma = new PrismaClient({ adapter })
```

- [ ] **Step 3: Configure `packages/db/prisma/schema.prisma` to generate into `packages/db/src/generated/prisma/`**

Find the `generator client` block and confirm or set:
```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}
```

(Prisma 7 default provider is `prisma-client` with TS output. Output path is relative to the schema file.)

- [ ] **Step 4: Run `prisma generate` from `@folio/db`**

```bash
pnpm install
pnpm -F @folio/db exec -- prisma generate
test -d packages/db/src/generated/prisma && echo "client generated OK"
```

- [ ] **Step 5: Find and update folio imports**

Find every folio file importing from the old Prisma client path:

```bash
grep -rE "from ['\"]@/generated/prisma" apps/folio/src/
```

For each match, change:
```diff
- import { PrismaClient } from "@/generated/prisma/client"
+ import { prisma, type ... } from "@folio/db"
```

Specifically for `apps/folio/src/lib/prisma.ts` (the typical location of the singleton): delete the file entirely, since `prisma` is now exported from `@folio/db`. Replace imports of `@/lib/prisma` with `@folio/db` across the codebase:

```bash
grep -rE "from ['\"]@/lib/prisma" apps/folio/src/
# For each match: change to `from "@folio/db"`
```

- [ ] **Step 6: Verify — build still builds (modulo the pre-existing seed.mts bug) + tests pass**

```bash
pnpm -F folio test 2>&1 | tail -5
pnpm -F @folio/db exec -- prisma migrate status 2>&1 | tail -5
```

Expected: tests 19/19 pass; migrate status succeeds. Build may still fail on the pre-existing `prisma/seed.mts` `.ts`-import issue — that's a separate bug not caused by this extraction.

---

## Group B — `src/shared/` Kernel

### Task 4: Create `src/shared/` directory skeleton

**Files:**
- Create: `apps/folio/src/shared/README.md`
- Create: `apps/folio/src/shared/{auth,identity,theme,config,observability,types}/.gitkeep`

- [ ] **Step 1: Create directories**

```bash
cd apps/folio/src
mkdir -p shared/{auth,identity,theme,config,observability,types}
touch shared/{auth,identity,theme,config,observability,types}/.gitkeep
```

- [ ] **Step 2: Write `src/shared/README.md`**

```markdown
# Shared Kernel (`src/shared/`)

**Rule:** only concepts that are *literally identical* in every section (folio, strategy, future sections) may live here. If the semantics differ between sections — even slightly — duplicate the concept per section instead.

## What's allowed

- `auth/` — `getSession`, `requireUser`, `requireRole`, NextAuth middleware
- `identity/` — canonical `User` type re-exported from `@folio/db`
- `theme/` — light/dark/muji provider + `useTheme` hook
- `config/` — typed env parsing
- `observability/` — logger (pino)
- `types/` — `Branded<T, Name>`, `Result<T, E>` — zero-dep type utilities

## What's NOT allowed

- `Money` / `Currency` — folio uses 2dp banker's rounding, strategy uses 10dp truncate. Different semantics.
- `Date` formatting — folio shows "Jan 15, 2026", strategy shows "14:07:23.123456789". Different semantics.
- `Transaction` — folio has bank-statement transactions, strategy has trade fills. Unrelated concepts that happen to share a name.
- Any section-specific component (chart, widget, form).
- Anything that only one section uses today but "might be shared later."

## Adding to `shared/`

A PR that adds to `shared/` requires:
1. Evidence the concept appears in ≥2 sections with *identical* semantics.
2. Update to this README's allow-list.
3. CODEOWNERS review (mandatory for `src/shared/` path).

When in doubt: **duplicate first, share later.** Duplication is cheap; premature sharing is expensive.

## Boundary enforcement

ESLint rule `no-restricted-paths` ensures nothing in `shared/` imports from `domains/`, `components/folio/`, `components/strategy/`, or `app/`. `shared/` is a leaf.
```

### Task 5: Move theme provider and toggle into `shared/theme/`

**Files:**
- Moved: `src/components/theme-provider.tsx` → `src/shared/theme/theme-provider.tsx`
- Moved: `src/components/theme-toggle.tsx` → `src/components/ui/theme-toggle.tsx` (stays in components/ui because it's a UI primitive)

- [ ] **Step 1: Move files**

```bash
cd apps/folio/src
git mv components/theme-provider.tsx shared/theme/theme-provider.tsx
mkdir -p components/ui
git mv components/theme-toggle.tsx components/ui/theme-toggle.tsx
```

- [ ] **Step 2: Update imports across folio**

```bash
grep -rE "from ['\"]@/components/theme-provider" src/
# For each match, change to `from "@/shared/theme/theme-provider"`

grep -rE "from ['\"]@/components/theme-toggle" src/
# For each match, change to `from "@/components/ui/theme-toggle"`
```

- [ ] **Step 3: Add `src/shared/theme/use-theme.ts`**

```ts
export { useTheme } from "next-themes"
```

(If folio's theme provider uses `next-themes`; otherwise re-export whatever local hook the provider defines.)

### Task 6: Implement `src/shared/auth/`

**Files:**
- Create: `apps/folio/src/shared/auth/session.ts`
- Create: `apps/folio/src/shared/auth/middleware.ts`
- Create: `apps/folio/src/middleware.ts` — Next.js root middleware that re-exports the shared one

- [ ] **Step 1: `shared/auth/session.ts`**

```ts
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth-options"
import { redirect } from "next/navigation"
import type { Session } from "next-auth"

export async function getSession(): Promise<Session | null> {
  return getServerSession(authOptions)
}

export async function requireUser(): Promise<NonNullable<Session["user"]>> {
  const session = await getSession()
  if (!session?.user) redirect("/login")
  return session.user
}
```

(Adjust the `authOptions` import path to match folio's actual NextAuth config location. Typically `src/lib/auth.ts` or `src/app/api/auth/[...nextauth]/route.ts`.)

- [ ] **Step 2: `shared/auth/middleware.ts`**

```ts
import { withAuth } from "next-auth/middleware"

export default withAuth({
  pages: { signIn: "/login" },
})

export const matcher = [
  "/folio/:path*",
  "/strategy/:path*",
  "/api/folio/:path*",
  "/api/strategy/:path*",
]
```

- [ ] **Step 3: `src/middleware.ts` (Next.js root-level required file)**

```ts
export { default } from "@/shared/auth/middleware"
export { matcher as config } from "@/shared/auth/middleware"
```

Actually Next.js expects a named export `config` with a `matcher`. Simpler form:

```ts
import middleware, { matcher } from "@/shared/auth/middleware"
export default middleware
export const config = { matcher }
```

### Task 7: `shared/identity/`, `shared/config/`, `shared/observability/`, `shared/types/`

- [ ] **Step 1: `shared/identity/user.ts`**

```ts
import type { User as PrismaUser } from "@folio/db"

export type User = Pick<PrismaUser, "id" | "email" | "name" | "image">
```

- [ ] **Step 2: `shared/config/env.ts`**

```ts
import { z } from "zod"

const EnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  NEXTAUTH_SECRET: z.string().min(16),
  NEXTAUTH_URL: z.string().url().optional(),
  STRATEGY_API_URL: z.string().url().default("http://localhost:8000"),
})

export const env = EnvSchema.parse(process.env)
export type Env = typeof env
```

(If `zod` isn't in deps, add it: `pnpm -F folio add zod`.)

- [ ] **Step 3: `shared/observability/logger.ts`**

```ts
// Minimal console wrapper for MVP; swap for pino later.
export const logger = {
  info: (...args: unknown[]) => console.log("[info]", ...args),
  warn: (...args: unknown[]) => console.warn("[warn]", ...args),
  error: (...args: unknown[]) => console.error("[error]", ...args),
  debug: (...args: unknown[]) =>
    process.env.NODE_ENV !== "production" && console.debug("[debug]", ...args),
}
```

- [ ] **Step 4: `shared/types/branded.ts`**

```ts
declare const brand: unique symbol
export type Branded<T, B extends string> = T & { readonly [brand]: B }
```

- [ ] **Step 5: `shared/types/result.ts`**

```ts
export type Ok<T>  = { ok: true;  value: T }
export type Err<E> = { ok: false; error: E }
export type Result<T, E = Error> = Ok<T> | Err<E>

export const ok  = <T>(value: T): Ok<T>  => ({ ok: true,  value })
export const err = <E>(error: E): Err<E> => ({ ok: false, error })
```

---

## Group C — Domain + Infrastructure + Component Skeletons

### Task 8: Create `src/domains/{folio,strategy}/` skeleton

**Files:**
- Create: `apps/folio/src/domains/folio/{entities,value-objects,use-cases,ports}/.gitkeep`
- Create: `apps/folio/src/domains/folio/index.ts`
- Same for `strategy`

- [ ] **Step 1: Create folders**

```bash
cd apps/folio/src
mkdir -p domains/folio/{entities,value-objects,use-cases,ports}
mkdir -p domains/strategy/{entities,value-objects,use-cases,ports}
touch domains/folio/{entities,value-objects,use-cases,ports}/.gitkeep
touch domains/strategy/{entities,value-objects,use-cases,ports}/.gitkeep
```

- [ ] **Step 2: `domains/folio/index.ts` (empty public API stub)**

```ts
// Public API for the folio domain.
// Phase 6 / subsequent work: re-export use-cases and entities here.
// Example future content:
//   export { AddHolding } from "./use-cases/add-holding"
//   export type { Holding } from "./entities/holding"
export {}
```

- [ ] **Step 3: `domains/strategy/index.ts`**

```ts
// Public API for the strategy domain.
// Phase 6 populates this with use-cases and entities.
export {}
```

### Task 9: Create `src/infrastructure/{folio,strategy,shared}/` skeleton

```bash
cd apps/folio/src
mkdir -p infrastructure/{folio,strategy,shared}
touch infrastructure/{folio,strategy,shared}/.gitkeep
```

### Task 10: Create `src/components/{ui,landing,folio,strategy}/` skeleton

```bash
cd apps/folio/src
mkdir -p components/{ui,landing,folio,strategy}
# components/ui already exists from Task 5
touch components/{landing,folio,strategy}/.gitkeep
```

---

## Group D — Path Alias + ESLint Boundaries

### Task 11: Confirm / set `@/*` alias

- [ ] **Step 1: Check current `apps/folio/tsconfig.json`**

```bash
grep -A 2 "paths" apps/folio/tsconfig.json
```

Expected: `"@/*": ["./src/*"]` already present. If not, add it.

### Task 12: Add ESLint boundary rules

**Files:**
- Modify: `apps/folio/eslint.config.mjs`

- [ ] **Step 1: Ensure `eslint-plugin-import` is installed**

```bash
pnpm -F folio add -D eslint-plugin-import
```

- [ ] **Step 2: Add the rules**

Read the current file and add to the rules block:

```js
import importPlugin from "eslint-plugin-import"

// Inside the exported config array:
{
  plugins: { import: importPlugin },
  rules: {
    "import/no-restricted-paths": ["error", {
      zones: [
        // Bounded contexts may not import from each other
        { target: "./src/domains/folio",    from: "./src/domains/strategy",
          message: "domains/folio must not import from domains/strategy; go through HTTP or shared/" },
        { target: "./src/domains/strategy", from: "./src/domains/folio",
          message: "domains/strategy must not import from domains/folio; go through HTTP or shared/" },
        { target: "./src/components/folio",    from: "./src/components/strategy",
          message: "cross-section component import forbidden" },
        { target: "./src/components/strategy", from: "./src/components/folio",
          message: "cross-section component import forbidden" },

        // domains/ is pure — no I/O, no UI, no framework
        { target: "./src/domains", from: "./src/app" },
        { target: "./src/domains", from: "./src/components" },
        { target: "./src/domains", from: "./src/infrastructure" },
        { target: "./src/domains", from: "./src/hooks" },

        // shared/ is a leaf — nothing in shared/ imports sectioned code
        { target: "./src/shared", from: "./src/domains" },
        { target: "./src/shared", from: "./src/components/folio" },
        { target: "./src/shared", from: "./src/components/strategy" },
        { target: "./src/shared", from: "./src/app" },

        // components/ui is a leaf — pure primitives, no domain knowledge
        { target: "./src/components/ui", from: "./src/domains" },
        { target: "./src/components/ui", from: "./src/components/folio" },
        { target: "./src/components/ui", from: "./src/components/strategy" },
      ],
    }],
  },
}
```

- [ ] **Step 3: Lint should still pass on existing folio code**

```bash
pnpm -F folio lint 2>&1 | tail -5
```

Expected: same 34 errors + 18 warnings as baseline (pre-existing, not added by us). If new errors appear because existing folio code violates the new rules, either move files earlier (Group E) or weaken the rules selectively with path overrides — but prefer moving.

---

## Group E — Folio URL Migration

### Task 13: Move folio route files into `src/app/folio/`

**Files (moved via `git mv`):**
- `src/app/page.tsx` → `src/app/folio/page.tsx`
- `src/app/accounts/` → `src/app/folio/accounts/`
- `src/app/investments/` → `src/app/folio/investments/`
- `src/app/upload/` → `src/app/folio/upload/`
- `src/app/settings/` → `src/app/folio/settings/`

- [ ] **Step 1: Create folder and move**

```bash
cd apps/folio/src/app
mkdir -p folio
git mv page.tsx folio/page.tsx
git mv accounts folio/accounts
git mv investments folio/investments
git mv upload folio/upload
git mv settings folio/settings
```

- [ ] **Step 2: Verify `next build` still happy to find the routes**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-2
pnpm -F folio exec -- next build 2>&1 | tail -20 || true
```

Expected: same pre-existing `prisma/seed.mts` error we've been carrying. No new "route not found" or TypeScript errors caused by the move.

### Task 14: Move folio API routes into `src/app/api/folio/`

```bash
cd apps/folio/src/app/api
mkdir -p folio
git mv accounts folio/accounts
git mv holdings folio/holdings
git mv transactions folio/transactions
git mv platforms folio/platforms
git mv scan folio/scan
git mv prices folio/prices
git mv widgets folio/widgets
```

`auth/` stays at `src/app/api/auth/` (shared).

### Task 15: Move folio components into `src/components/folio/`

```bash
cd apps/folio/src/components
git mv accounts folio/accounts
git mv investments folio/investments
git mv upload folio/upload
git mv dashboard folio/dashboard
git mv charts folio/charts
```

### Task 16: Move shared chrome components into `src/components/ui/`

```bash
cd apps/folio/src/components
git mv nav.tsx ui/nav.tsx
# theme-toggle.tsx was already moved in Task 5
```

### Task 17: Fix imports broken by the moves

Folio uses path aliases (`@/...`), so most imports remain valid. But component-internal relative imports may break if they reached across the moved folders. Fix systematically:

- [ ] **Step 1: Find imports referring to old paths**

```bash
cd apps/folio
grep -rE "from ['\"]@/(components|app)/(accounts|investments|upload|dashboard|charts|settings|nav|theme-toggle)" src/
```

For each match, rewrite to the new path:
- `@/components/accounts/...` → `@/components/folio/accounts/...`
- `@/components/dashboard/...` → `@/components/folio/dashboard/...`
- `@/components/charts/...` → `@/components/folio/charts/...`
- `@/components/upload/...` → `@/components/folio/upload/...`
- `@/components/investments/...` → `@/components/folio/investments/...`
- `@/components/nav` → `@/components/ui/nav`

- [ ] **Step 2: Re-run tests**

```bash
pnpm -F folio test 2>&1 | tail -5
```

Expected: 19/19 pass. If a test fails because of an import path, fix it and re-run.

- [ ] **Step 3: Re-run lint**

```bash
pnpm -F folio lint 2>&1 | tail -5
```

Expected: no NEW violations. Pre-existing hygiene issues persist (34/18). Boundary rules should still be happy because we moved everything into its section.

---

## Group F — Landing Page + AppSwitcher + Strategy Placeholder

### Task 18: Create `src/components/ui/app-switcher.tsx` and `user-menu.tsx`

**Files:**
- Create: `apps/folio/src/components/ui/app-switcher.tsx`
- Create: `apps/folio/src/components/ui/user-menu.tsx`

- [ ] **Step 1: `app-switcher.tsx`**

```tsx
"use client"

import Link from "next/link"

type Section = "folio" | "strategy"

const APPS: readonly { id: Section; label: string; href: string }[] = [
  { id: "folio",    label: "folio",    href: "/folio" },
  { id: "strategy", label: "strategy", href: "/strategy" },
] as const

export function AppSwitcher({ current }: { current: Section }) {
  return (
    <nav className="flex items-center gap-6" aria-label="App switcher">
      {APPS.map(app => (
        <Link
          key={app.id}
          href={app.href}
          className="flex items-center gap-2"
          aria-current={app.id === current ? "page" : undefined}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              app.id === current ? "bg-sage" : "bg-border"
            }`}
            aria-hidden
          />
          <span className={app.id === current ? "font-medium" : "text-muted"}>
            {app.label}
          </span>
        </Link>
      ))}
    </nav>
  )
}
```

- [ ] **Step 2: `user-menu.tsx` (minimal placeholder)**

```tsx
"use client"

import { signOut } from "next-auth/react"

export function UserMenu({ email }: { email?: string | null }) {
  return (
    <div className="flex items-center gap-3">
      {email && <span className="text-sm text-muted">{email}</span>}
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        className="text-sm underline-offset-2 hover:underline"
      >
        sign out
      </button>
    </div>
  )
}
```

### Task 19: Landing page at `src/app/page.tsx`

**Files:**
- Create: `apps/folio/src/app/page.tsx`
- Create: `apps/folio/src/components/landing/app-card.tsx`

- [ ] **Step 1: `app-card.tsx`**

```tsx
import Link from "next/link"

type Props = {
  href: string
  title: string
  subtitle: string
  tags: string[]
}

export function AppCard({ href, title, subtitle, tags }: Props) {
  return (
    <Link
      href={href}
      className="block rounded-xl border border-border bg-white p-8 transition hover:border-sage"
    >
      <h2 className="text-xl font-medium mb-1">{title}</h2>
      <p className="text-sm text-muted mb-6">{subtitle}</p>
      <ul className="flex flex-wrap gap-2 text-xs text-muted">
        {tags.map(t => (
          <li key={t} className="rounded-full border border-border px-3 py-1">{t}</li>
        ))}
      </ul>
      <div className="mt-6 text-sm">open →</div>
    </Link>
  )
}
```

- [ ] **Step 2: `app/page.tsx` (landing)**

```tsx
import { redirect } from "next/navigation"
import { getSession } from "@/shared/auth/session"
import { AppCard } from "@/components/landing/app-card"
import { UserMenu } from "@/components/ui/user-menu"

export default async function LandingPage() {
  const session = await getSession()
  if (!session) redirect("/login")

  return (
    <div className="min-h-screen bg-cream">
      <div className="absolute top-6 right-6">
        <UserMenu email={session.user?.email} />
      </div>

      <main className="flex min-h-screen flex-col items-center justify-center px-8">
        <h1 className="mb-2 text-2xl tracking-wide">financial-platform</h1>
        <p className="mb-16 text-sm text-muted">
          welcome back{session.user?.name ? `, ${session.user.name}` : ""}
        </p>

        <div className="grid w-full max-w-4xl grid-cols-1 gap-8 md:grid-cols-2">
          <AppCard
            href="/folio"
            title="folio"
            subtitle="portfolio & tracking"
            tags={["accounts", "holdings", "transactions"]}
          />
          <AppCard
            href="/strategy"
            title="strategy"
            subtitle="order flow & replay"
            tags={["live book", "replay", "liquidations"]}
          />
        </div>
      </main>
    </div>
  )
}
```

### Task 20: Folio section layout + strategy placeholder

**Files:**
- Create: `apps/folio/src/app/folio/layout.tsx`
- Create: `apps/folio/src/app/strategy/layout.tsx`
- Create: `apps/folio/src/app/strategy/page.tsx`

- [ ] **Step 1: `app/folio/layout.tsx`**

```tsx
import type { ReactNode } from "react"
import Link from "next/link"
import { AppSwitcher } from "@/components/ui/app-switcher"
import { UserMenu } from "@/components/ui/user-menu"
import { getSession } from "@/shared/auth/session"

export default async function FolioLayout({ children }: { children: ReactNode }) {
  const session = await getSession()
  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <Link href="/" className="text-lg font-medium tracking-wide">◆ folio</Link>
          <AppSwitcher current="folio" />
          <div className="flex items-center gap-6">
            <Link href="/folio" className="text-sm">Dashboard</Link>
            <Link href="/folio/accounts" className="text-sm">Accounts</Link>
            <Link href="/folio/investments" className="text-sm">Investments</Link>
            <Link href="/folio/upload" className="text-sm">Upload</Link>
            <Link href="/folio/settings" className="text-sm">Settings</Link>
            <UserMenu email={session?.user?.email} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  )
}
```

- [ ] **Step 2: `app/strategy/layout.tsx` (denser chrome, same MUJI)**

```tsx
import type { ReactNode } from "react"
import Link from "next/link"
import { AppSwitcher } from "@/components/ui/app-switcher"
import { UserMenu } from "@/components/ui/user-menu"
import { getSession } from "@/shared/auth/session"

export default async function StrategyLayout({ children }: { children: ReactNode }) {
  const session = await getSession()
  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-6 px-6 py-3">
          <Link href="/" className="text-lg font-medium tracking-wide">◆ folio</Link>
          <AppSwitcher current="strategy" />
          <div className="flex items-center gap-6">
            <Link href="/strategy" className="text-sm">Home</Link>
            <Link href="/strategy/sessions" className="text-sm">Sessions</Link>
            <UserMenu email={session?.user?.email} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1400px] px-6 py-6">{children}</main>
    </div>
  )
}
```

- [ ] **Step 3: `app/strategy/page.tsx` — placeholder**

```tsx
export default function StrategyHomePage() {
  return (
    <section>
      <h1 className="mb-4 text-xl">strategy</h1>
      <p className="text-sm text-muted">
        Live book, replay, and recorded sessions arrive in Phase 6.
        This placeholder confirms routing and boundaries work today.
      </p>
    </section>
  )
}
```

---

## Group G — Middleware, Redirects, Smoke Tests

### Task 21: Redirects in `next.config.ts`

**Files:**
- Modify: `apps/folio/next.config.ts`

- [ ] **Step 1: Edit `next.config.ts`**

```ts
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Folio UI routes
      { source: "/accounts/:path*",    destination: "/folio/accounts/:path*",    permanent: true },
      { source: "/investments/:path*", destination: "/folio/investments/:path*", permanent: true },
      { source: "/upload/:path*",      destination: "/folio/upload/:path*",      permanent: true },
      { source: "/settings/:path*",    destination: "/folio/settings/:path*",    permanent: true },
      // Folio API routes
      { source: "/api/accounts/:path*",     destination: "/api/folio/accounts/:path*",     permanent: true },
      { source: "/api/holdings/:path*",     destination: "/api/folio/holdings/:path*",     permanent: true },
      { source: "/api/transactions/:path*", destination: "/api/folio/transactions/:path*", permanent: true },
      { source: "/api/platforms/:path*",    destination: "/api/folio/platforms/:path*",    permanent: true },
      { source: "/api/scan/:path*",         destination: "/api/folio/scan/:path*",         permanent: true },
      { source: "/api/prices/:path*",       destination: "/api/folio/prices/:path*",       permanent: true },
      { source: "/api/widgets/:path*",      destination: "/api/folio/widgets/:path*",      permanent: true },
    ]
  },
}

export default nextConfig
```

### Task 22: Verify middleware runs

- [ ] **Step 1: Start dev server and curl both old and new URLs**

```bash
pnpm -F folio dev > /tmp/phase-2-dev.log 2>&1 &
DEV_PID=$!
for i in $(seq 1 60); do
  grep -q "Ready in" /tmp/phase-2-dev.log && break
  sleep 1
done

# Old URL — expect 308 redirect
curl -sSI http://localhost:3000/accounts | head -3

# New URL — expect either 307 (to /login; not signed in) or 200
curl -sSI http://localhost:3000/folio/accounts | head -3

# Landing — expect 307 (to /login; not signed in)
curl -sSI http://localhost:3000/ | head -3

kill $DEV_PID 2>/dev/null
pkill -f "next dev" 2>/dev/null || true
```

Expected: old URL returns `HTTP/1.1 308` with `location: /folio/accounts`; new URL redirects to `/login`.

### Task 23: Full smoke

```bash
pnpm -F folio test 2>&1 | tail -5
pnpm -F folio lint 2>&1 | tail -5
pnpm -F @folio/db exec -- prisma migrate status 2>&1 | tail -5
```

Expected:
- Tests: 19/19 pass.
- Lint: same 34/18 pre-existing; no new boundary errors.
- Migrate status: OK.

---

## Group H — Adding-a-Section Template + Commit

### Task 24: `docs/architecture/adding-a-section.md`

Copy content from spec §20 (Appendix — Adding a New Bounded Context) into a standalone doc at `docs/architecture/adding-a-section.md`. Minor polish for standalone readability.

### Task 25: Commit

- [ ] **Step 1: Review staged changes**

```bash
git status
git diff --stat --cached | tail -30
```

- [ ] **Step 2: Commit**

```bash
git commit -m "$(cat <<'EOF'
refactor(folio): relocate to /folio/*, extract packages/db, add shared kernel + boundaries

- Extract prisma/ from apps/folio to packages/db (workspace @folio/db)
- Add src/shared/ kernel (auth, identity, theme, config, observability, types)
- Add src/domains/{folio,strategy}/ + src/infrastructure/{folio,strategy,shared}/
  + src/components/{ui,landing,folio,strategy}/ skeletons
- ESLint no-restricted-paths enforces bounded-context isolation
- Move folio routes: / → /folio/* (landing page now lives at /)
- Move folio APIs: /api/X → /api/folio/X
- Add landing page with AppSwitcher + UserMenu
- Add /strategy/* placeholder pages (content in Phase 6)
- Permanent redirects preserve every old folio URL
- Middleware guards /folio/* and /strategy/* (NextAuth)

Spec: docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md §13 Phase 2

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 26: Handoff

- [ ] **Step 1: Post-commit verification**

```bash
pnpm install --frozen-lockfile
pnpm -F folio test
pnpm -F folio lint
pnpm -F @folio/db exec -- prisma migrate status
```

All green (modulo pre-existing 34 lint errors + pre-existing build issue).

- [ ] **Step 2: Sign off**

Phase 2 is done when:
- `feat/monorepo-phase-2` has a single structural commit on top of Phase 1.
- Folio's old URLs redirect, new URLs render the same content.
- `/` is the landing page; `/strategy` is a working placeholder.
- ESLint boundaries pass without violations.
- `@folio/db` is the single source of Prisma client; folio imports it.
- Tests 19/19 pass.

**Next:** Phase 3 (`docs/superpowers/plans/2026-04-18-order-flow-phase-3-strategy-api-domain.md` — to be written) scaffolds `apps/strategy-api/` Python project with TDD on the domain layer.

---

## Rollback

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git worktree remove --force .worktrees/order-flow-phase-2
git branch -D feat/monorepo-phase-2
```

Worktree and branch destroyed. Phase 1 state on `main` (or `feat/monorepo-phase-1` if Phase 1 not yet merged) is untouched.

---

## Risk Notes

| Risk | Mitigation |
|---|---|
| Folio imports break after route moves | TDD in reverse: tests caught it before commit. Grep-driven fix in Task 17. |
| ESLint boundary rules reject existing folio code | Task 12 Step 3 catches this; fix by moving code into correct section, not by weakening rules. |
| `@folio/db` extraction breaks Prisma generate path | Task 3 Step 3 pins the generator output path; Task 3 Step 4 re-runs generate and verifies the folder. |
| Old URL bookmarks return 404 | Task 21 exhaustively redirects; Task 22 curl-tests a sample. |
| Landing page shows for unauthenticated users | `getSession()` guard + explicit `redirect("/login")` in Task 19. Middleware catches anything missed. |
| Pre-existing `seed.mts` build error | Not introduced here; not blocked by here. Fix in a separate folio hygiene PR. |
