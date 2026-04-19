# Strategy Deep-Dive Sidebar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collapse the scattered `/strategy/*` routes into one deep-dive shell `/strategy/[strategyId]/…` with a primary sidebar (Chart & features · Documentation · Backtest · Live trading), a Documentation secondary sidebar (Reference · Release plan · Versions), and the Feature Inspector as a permanent right column instead of a drawer.

**Architecture:** Two new Next.js route layouts — `[strategyId]/layout.tsx` owns the primary sidebar, `[strategyId]/docs/layout.tsx` owns the secondary sidebar. Page content is either moved verbatim (chart, backtest, guide → reference) or new (release-plan, versions, live placeholder). Three new components — `StrategySidebar`, `DocsSidebar`, `FeatureInspectorPanel` — are pure, tested, and reuse existing Muji tokens. Old URLs 308-redirect in `next.config`.

**Tech Stack:** Next.js 16 App Router, TypeScript, Vitest + Testing Library. No backend or Prisma changes.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-strategy-deep-dive-sidebar-design.md`

---

## File Structure

**Created:**
- `apps/folio/src/components/strategy/strategyRegistry.ts` — `{ id, name, defaultSymbol }` map.
- `apps/folio/src/components/strategy/StrategySidebar.tsx` — primary sidebar.
- `apps/folio/src/components/strategy/DocsSidebar.tsx` — secondary sidebar.
- `apps/folio/src/components/strategy/FeatureInspectorPanel.tsx` — inline feature column.
- `apps/folio/src/app/strategy/[strategyId]/layout.tsx` — shell with primary sidebar.
- `apps/folio/src/app/strategy/[strategyId]/page.tsx` — redirect to `/chart/:defaultSymbol`.
- `apps/folio/src/app/strategy/[strategyId]/chart/[symbol]/page.tsx` — chart + inline features.
- `apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx` — shell with secondary sidebar.
- `apps/folio/src/app/strategy/[strategyId]/docs/page.tsx` — redirect to `/docs/reference`.
- `apps/folio/src/app/strategy/[strategyId]/docs/reference/page.tsx` — indicator reference.
- `apps/folio/src/app/strategy/[strategyId]/docs/release-plan/page.tsx` — roadmap.
- `apps/folio/src/app/strategy/[strategyId]/docs/versions/page.tsx` — changelog.
- `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx` — form + run list.
- `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` — run results.
- `apps/folio/src/app/strategy/[strategyId]/live/page.tsx` — placeholder.
- `apps/folio/tests/strategy/StrategySidebar.test.tsx`
- `apps/folio/tests/strategy/DocsSidebar.test.tsx`
- `apps/folio/tests/strategy/FeatureInspectorPanel.test.tsx`

**Modified:**
- `apps/folio/src/app/strategy/page.tsx` — hub card "Open" href updated.
- `apps/folio/src/app/strategy/layout.tsx` — top-nav links trimmed.
- `apps/folio/src/components/strategy/featureExplanations.ts` — `guideAnchor` paths updated.
- `apps/folio/next.config.ts` — new redirects.

**Deleted (after moves + redirects verified):**
- `apps/folio/src/app/strategy/[symbol]/` (entire directory).
- `apps/folio/src/app/strategy/order-flow/` (entire directory).
- `apps/folio/src/app/strategy/backtest/` (entire directory).
- `apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx`.
- `apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx`.

---

## Task 1: `strategyRegistry.ts`

**Files:**
- Create: `apps/folio/src/components/strategy/strategyRegistry.ts`

- [ ] **Step 1: Write the module**

Create `apps/folio/src/components/strategy/strategyRegistry.ts`:

```typescript
export interface StrategyInfo {
  id: string;           // URL segment
  name: string;         // Display name for eyebrow labels
  defaultSymbol: string;
}

export const STRATEGIES: Record<string, StrategyInfo> = {
  "order-flow": {
    id: "order-flow",
    name: "Order Flow",
    defaultSymbol: "BTCUSDT",
  },
};

export function getStrategy(id: string): StrategyInfo | undefined {
  return STRATEGIES[id];
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategyRegistry" | head -3
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/strategyRegistry.ts
git -c commit.gpgsign=false commit -m "feat(folio): strategyRegistry — id → display name + default symbol"
```

---

## Task 2: `StrategySidebar` component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/StrategySidebar.tsx`
- Create: `apps/folio/tests/strategy/StrategySidebar.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `apps/folio/tests/strategy/StrategySidebar.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { StrategySidebar } from "@/components/strategy/StrategySidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/strategy/order-flow/chart/BTCUSDT",
}));

describe("StrategySidebar", () => {
  it("renders the back link and 4 section links", () => {
    const { getByRole, getByText } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    expect(getByRole("link", { name: /back to strategies/i })).toBeTruthy();
    expect(getByText("Chart & features")).toBeTruthy();
    expect(getByText("Documentation")).toBeTruthy();
    expect(getByText("Backtest")).toBeTruthy();
    expect(getByText("Live trading")).toBeTruthy();
  });

  it("marks the Chart & features link as current on a /chart path", () => {
    const { getByRole } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    const link = getByRole("link", { name: /chart & features/i });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("renders a 'soon' pill on Live trading", () => {
    const { container } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    expect(container.textContent).toContain("soon");
  });

  it("renders a nav landmark with an aria-label", () => {
    const { getByRole } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    const nav = getByRole("navigation", { name: /strategy sections/i });
    expect(nav).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run — expect fail (module not found)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/StrategySidebar.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/StrategySidebar.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface StrategySidebarProps {
  strategyId: string;
  strategyName: string;
  defaultSymbol?: string;
}

interface Section {
  slug: string;     // first path segment under /strategy/[id]/
  label: string;
  soon?: boolean;
}

const SECTIONS: Section[] = [
  { slug: "chart", label: "Chart & features" },
  { slug: "docs", label: "Documentation" },
  { slug: "backtest", label: "Backtest" },
  { slug: "live", label: "Live trading", soon: true },
];

export function StrategySidebar({
  strategyId,
  strategyName,
  defaultSymbol = "BTCUSDT",
}: StrategySidebarProps) {
  const pathname = usePathname() ?? "";
  const activeSlug = (() => {
    const m = pathname.match(new RegExp(`^/strategy/${strategyId}/([^/]+)`));
    return m ? m[1] : "";
  })();

  return (
    <nav
      aria-label="Strategy sections"
      style={{
        width: 160,
        flexShrink: 0,
        background: "var(--card)",
        borderRight: "1px solid var(--border)",
        padding: "10px 8px",
        minHeight: "calc(100vh - 64px)",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <Link
        href="/strategy"
        style={{
          display: "block",
          padding: "6px 10px",
          fontSize: 11,
          color: "var(--text-muted)",
          textDecoration: "none",
          borderBottom: "1px solid var(--border)",
          marginBottom: 10,
        }}
      >
        ← back to strategies
      </Link>

      <div
        style={{
          fontSize: 9,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          padding: "0 10px",
          marginBottom: 8,
        }}
      >
        {strategyName}
      </div>

      {SECTIONS.map((s) => {
        const active = s.slug === activeSlug;
        const href =
          s.slug === "chart"
            ? `/strategy/${strategyId}/chart/${defaultSymbol}`
            : `/strategy/${strategyId}/${s.slug}`;
        return (
          <Link
            key={s.slug}
            href={href}
            aria-current={active ? "page" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 10px",
              fontSize: 12,
              fontWeight: active ? 500 : 400,
              color: active ? "var(--text)" : "var(--text-muted)",
              background: active ? "var(--section-bg)" : "transparent",
              borderLeft: active ? "2px solid var(--positive)" : "2px solid transparent",
              textDecoration: "none",
              minHeight: 36,
            }}
          >
            <span>{s.label}</span>
            {s.soon && (
              <span
                style={{
                  fontSize: 9,
                  background: "var(--border)",
                  color: "var(--text-muted)",
                  padding: "1px 5px",
                  borderRadius: 2,
                }}
              >
                soon
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/StrategySidebar.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/StrategySidebar.tsx \
        apps/folio/tests/strategy/StrategySidebar.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): StrategySidebar primary navigation component"
```

---

## Task 3: `DocsSidebar` component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/DocsSidebar.tsx`
- Create: `apps/folio/tests/strategy/DocsSidebar.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `apps/folio/tests/strategy/DocsSidebar.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { DocsSidebar } from "@/components/strategy/DocsSidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/strategy/order-flow/docs/release-plan",
}));

describe("DocsSidebar", () => {
  it("renders 3 sub-section links", () => {
    const { getByText } = render(<DocsSidebar strategyId="order-flow" />);
    expect(getByText("Reference")).toBeTruthy();
    expect(getByText("Release plan")).toBeTruthy();
    expect(getByText("Versions")).toBeTruthy();
  });

  it("marks the current sub-section with aria-current", () => {
    const { getByRole } = render(<DocsSidebar strategyId="order-flow" />);
    const link = getByRole("link", { name: "Release plan" });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("renders a nav landmark with an aria-label", () => {
    const { getByRole } = render(<DocsSidebar strategyId="order-flow" />);
    expect(getByRole("navigation", { name: /documentation/i })).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/DocsSidebar.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/DocsSidebar.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface DocsSidebarProps {
  strategyId: string;
}

const PAGES = [
  { slug: "reference", label: "Reference" },
  { slug: "release-plan", label: "Release plan" },
  { slug: "versions", label: "Versions" },
] as const;

export function DocsSidebar({ strategyId }: DocsSidebarProps) {
  const pathname = usePathname() ?? "";
  const active = (() => {
    const m = pathname.match(new RegExp(`^/strategy/${strategyId}/docs/([^/]+)`));
    return m ? m[1] : "";
  })();

  return (
    <nav
      aria-label="Documentation"
      style={{
        width: 140,
        flexShrink: 0,
        background: "var(--section-bg)",
        borderRight: "1px solid var(--border)",
        padding: "12px 8px",
        minHeight: "calc(100vh - 64px)",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <div
        style={{
          fontSize: 9,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          padding: "0 8px",
          marginBottom: 8,
        }}
      >
        Documentation
      </div>
      {PAGES.map((p) => {
        const isActive = p.slug === active;
        return (
          <Link
            key={p.slug}
            href={`/strategy/${strategyId}/docs/${p.slug}`}
            aria-current={isActive ? "page" : undefined}
            style={{
              display: "block",
              padding: "6px 8px",
              fontSize: 11,
              color: isActive ? "var(--text)" : "var(--text-muted)",
              fontWeight: isActive ? 500 : 400,
              background: isActive ? "var(--card)" : "transparent",
              borderLeft: isActive ? "2px solid var(--positive)" : "2px solid transparent",
              textDecoration: "none",
              minHeight: 32,
            }}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/DocsSidebar.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/DocsSidebar.tsx \
        apps/folio/tests/strategy/DocsSidebar.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): DocsSidebar secondary navigation component"
```

---

## Task 4: `FeatureInspectorPanel` component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/FeatureInspectorPanel.tsx`
- Create: `apps/folio/tests/strategy/FeatureInspectorPanel.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `apps/folio/tests/strategy/FeatureInspectorPanel.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { FeatureInspectorPanel } from "@/components/strategy/FeatureInspectorPanel";
import type { FeatureSnapshot } from "@/components/strategy/types";

const mkSnap = (): FeatureSnapshot => ({
  current: {
    delta_trade: "0.5",
    cvd: "1823.4",
    delta_bar: "42",
    poc_bar: "65020",
    value_area_bar: ["64940", "65080"],
    stacked_imb_len_bar: 3,
    cvd_slope_n: "12.4",
    divergence: "none",
  },
  history: {
    cvd: ["1780", "1801", "1823"],
    delta_bar: ["-10", "20", "42"],
  },
});

describe("FeatureInspectorPanel", () => {
  it("renders 8 feature cards", () => {
    const { container } = render(<FeatureInspectorPanel snapshot={mkSnap()} />);
    expect(container.querySelectorAll("article").length).toBe(8);
  });

  it("renders em-dash cards when snapshot is null (replay)", () => {
    const { container } = render(<FeatureInspectorPanel snapshot={null} replay />);
    const articles = container.querySelectorAll("article");
    expect(articles.length).toBe(8);
    articles.forEach((a) => expect(a.textContent).toContain("—"));
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/FeatureInspectorPanel.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/FeatureInspectorPanel.tsx`:

```tsx
"use client";

import { FeatureCard } from "@/components/strategy/FeatureCard";
import { type FeatureKey } from "@/components/strategy/featureExplanations";
import type { FeatureSnapshot } from "@/components/strategy/types";

const FEATURE_ORDER: FeatureKey[] = [
  "cvd",
  "cvd_slope_n",
  "delta_bar",
  "delta_trade",
  "poc_bar",
  "value_area_bar",
  "stacked_imb_len_bar",
  "divergence",
];

export interface FeatureInspectorPanelProps {
  snapshot: FeatureSnapshot | null;
  replay?: boolean;
}

function displayValue(
  snap: FeatureSnapshot | null,
  key: FeatureKey,
  replay: boolean,
): string {
  if (replay || !snap) return "—";
  const c = snap.current;
  switch (key) {
    case "delta_trade":
      return c.delta_trade;
    case "cvd":
      return c.cvd;
    case "delta_bar":
      return c.delta_bar;
    case "poc_bar":
      return c.poc_bar ?? "—";
    case "value_area_bar":
      return c.value_area_bar
        ? `${c.value_area_bar[0]} – ${c.value_area_bar[1]}`
        : "—";
    case "stacked_imb_len_bar":
      return String(c.stacked_imb_len_bar);
    case "cvd_slope_n":
      return c.cvd_slope_n;
    case "divergence":
      return c.divergence;
  }
}

function historyFor(snap: FeatureSnapshot | null, key: FeatureKey): string[] {
  if (!snap) return [];
  return snap.history[key] ?? [];
}

export function FeatureInspectorPanel({
  snapshot,
  replay = false,
}: FeatureInspectorPanelProps) {
  return (
    <aside
      aria-label="Feature inspector"
      style={{
        width: 320,
        flexShrink: 0,
        background: "var(--card)",
        borderLeft: "1px solid var(--border)",
        padding: 16,
        overflow: "auto",
      }}
    >
      <header style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--text-muted)",
            fontWeight: 500,
          }}
        >
          Live features
        </div>
        <h2
          style={{
            fontSize: 18,
            fontWeight: 400,
            letterSpacing: "-0.01em",
            margin: "4px 0 0",
            color: "var(--text)",
          }}
        >
          Feature inspector
        </h2>
      </header>
      {FEATURE_ORDER.map((key) => (
        <FeatureCard
          key={key}
          featureKey={key}
          displayValue={displayValue(snapshot, key, replay)}
          history={historyFor(snapshot, key)}
          replay={replay}
        />
      ))}
    </aside>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/FeatureInspectorPanel.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/FeatureInspectorPanel.tsx \
        apps/folio/tests/strategy/FeatureInspectorPanel.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): FeatureInspectorPanel — inline variant of the drawer"
```

---

## Task 5: `[strategyId]/layout.tsx` + `[strategyId]/page.tsx`

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/layout.tsx`
- Create: `apps/folio/src/app/strategy/[strategyId]/page.tsx`

- [ ] **Step 1: Create the layout**

Create `apps/folio/src/app/strategy/[strategyId]/layout.tsx`:

```tsx
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { StrategySidebar } from "@/components/strategy/StrategySidebar";
import { getStrategy } from "@/components/strategy/strategyRegistry";

export default async function StrategyDeepDiveLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  const strategy = getStrategy(strategyId);
  if (!strategy) notFound();

  return (
    <div style={{ display: "flex", minHeight: "calc(100vh - 64px)" }}>
      <StrategySidebar
        strategyId={strategy.id}
        strategyName={strategy.name}
        defaultSymbol={strategy.defaultSymbol}
      />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}
```

- [ ] **Step 2: Create the redirect page**

Create `apps/folio/src/app/strategy/[strategyId]/page.tsx`:

```tsx
import { notFound, redirect } from "next/navigation";

import { getStrategy } from "@/components/strategy/strategyRegistry";

export default async function StrategyIndexPage({
  params,
}: {
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  const strategy = getStrategy(strategyId);
  if (!strategy) notFound();
  redirect(`/strategy/${strategy.id}/chart/${strategy.defaultSymbol}`);
}
```

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategy/\[strategyId\]" | head -10
```

Expected: no errors on these two files.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/layout.tsx" \
        "apps/folio/src/app/strategy/[strategyId]/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): deep-dive shell + strategyId index redirect"
```

---

## Task 6: Move chart page to `[strategyId]/chart/[symbol]`

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/chart/[symbol]/page.tsx`
- Read: `apps/folio/src/app/strategy/[symbol]/page.tsx` (copy source)

- [ ] **Step 1: Create the new page**

Copy the entire content of `apps/folio/src/app/strategy/[symbol]/page.tsx` into `apps/folio/src/app/strategy/[strategyId]/chart/[symbol]/page.tsx`. Then make three edits in the NEW file:

1. Replace the import line:
   ```tsx
   import { FeatureInspectorDrawer } from '@/components/strategy/FeatureInspectorDrawer'
   ```
   with:
   ```tsx
   import { FeatureInspectorPanel } from '@/components/strategy/FeatureInspectorPanel'
   ```

2. Find the closing `</div>` before `</section>` at the bottom and change:

   ```tsx
         )}
         </div>
         <FeatureInspectorDrawer snapshot={features} replay={inReplay} />
       </section>
   ```

   to:

   ```tsx
         )}
         </div>
       </section>
   ```

3. Wrap the returned `<section>` in a 2-column flex:
   - Replace the outer `return (` block:
     ```tsx
     return (
       <section style={{ width: '100%', margin: '0 auto', padding: '16px 24px 48px', color: 'var(--text)' }}>
     ```
   - with:
     ```tsx
     return (
       <div style={{ display: 'flex', gap: 0, alignItems: 'stretch' }}>
         <section style={{ flex: 1, minWidth: 0, padding: '16px 24px 48px', color: 'var(--text)' }}>
     ```
   - And replace the FINAL closing `</section>` (just before the component function's closing `)`) with:
     ```tsx
         </section>
         <FeatureInspectorPanel snapshot={features} replay={inReplay} />
       </div>
     ```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "chart/\[symbol\]" | head -10
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/chart/[symbol]/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): chart page under deep-dive shell with inline feature panel"
```

---

## Task 7: `[strategyId]/docs/layout.tsx` + `docs/page.tsx`

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx`
- Create: `apps/folio/src/app/strategy/[strategyId]/docs/page.tsx`

- [ ] **Step 1: Create the docs layout**

Create `apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx`:

```tsx
import type { ReactNode } from "react";

import { DocsSidebar } from "@/components/strategy/DocsSidebar";

export default async function DocsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  return (
    <div style={{ display: "flex", alignItems: "stretch" }}>
      <DocsSidebar strategyId={strategyId} />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}
```

- [ ] **Step 2: Create the docs index redirect**

Create `apps/folio/src/app/strategy/[strategyId]/docs/page.tsx`:

```tsx
import { redirect } from "next/navigation";

export default async function DocsIndexPage({
  params,
}: {
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  redirect(`/strategy/${strategyId}/docs/reference`);
}
```

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "docs/layout\|docs/page" | head -5
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/docs/layout.tsx" \
        "apps/folio/src/app/strategy/[strategyId]/docs/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): docs layout with secondary sidebar + index redirect"
```

---

## Task 8: Move Reference page

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/docs/reference/page.tsx`
- Read: `apps/folio/src/app/strategy/order-flow/page.tsx` (copy source verbatim)

- [ ] **Step 1: Copy the page**

Copy the entire file `apps/folio/src/app/strategy/order-flow/page.tsx` to `apps/folio/src/app/strategy/[strategyId]/docs/reference/page.tsx` unchanged. The existing page is already a self-contained React component that doesn't rely on its URL location.

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "docs/reference" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/docs/reference/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): Reference page under /docs/reference"
```

---

## Task 9: Release-plan page

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/docs/release-plan/page.tsx`

- [ ] **Step 1: Create the page**

Create `apps/folio/src/app/strategy/[strategyId]/docs/release-plan/page.tsx`:

```tsx
interface ReleaseEntry {
  spec: string;
  title: string;
  status: "shipped" | "planned" | "future";
  note: string;
}

const ENTRIES: ReleaseEntry[] = [
  { spec: "#2", title: "Order-flow features (8 pure functions + Feature Inspector)", status: "shipped", note: "Live features delivered on the WS candle stream." },
  { spec: "#2.5", title: "Historical bulk ingest (binance.vision)", status: "shipped", note: "Daily CSV dumps normalised to the recorder's Parquet schema. Notebook + CLI under apps/strategy-api/import_data/." },
  { spec: "#3", title: "Backtest engine (bar-level, divergence_v1)", status: "shipped", note: "Replay Parquet, reconstruct features, simulate next-bar-open fills, persist runs to Postgres." },
  { spec: "#3.1", title: "Dataset catalog (backtest form picks from what's in MinIO)", status: "planned", note: "GET /api/backtest/datasets lists symbols + available date ranges; BacktestForm consumes it." },
  { spec: "#4", title: "Strategy runner + signals", status: "planned", note: "Live strategies emit signals on the WS stream; alert feed + manual-execute UI." },
  { spec: "#5", title: "Paper trading", status: "planned", note: "Trade-level fills, queue position, latency. Same Strategy Protocol as backtest." },
  { spec: "#6+", title: "Multi-exchange, observability, live trading", status: "future", note: "Bybit + OKX adapters, Prometheus metrics, real-money integration." },
];

const STATUS_STYLE: Record<ReleaseEntry["status"], { bg: string; fg: string; label: string }> = {
  shipped: { bg: "color-mix(in srgb, var(--positive) 14%, var(--card))", fg: "var(--positive)", label: "shipped" },
  planned: { bg: "color-mix(in srgb, var(--text-muted) 14%, var(--card))", fg: "var(--text-muted)", label: "planned" },
  future: { bg: "var(--section-bg)", fg: "var(--text-muted)", label: "future" },
};

export default function ReleasePlanPage() {
  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px 48px", color: "var(--text)" }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500 }}>
          Strategy · Documentation
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 4px" }}>Release plan</h1>
        <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6 }}>
          What's shipped, what's next, and what's coming.
        </p>
      </header>

      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {ENTRIES.map((e) => {
          const s = STATUS_STYLE[e.status];
          return (
            <li
              key={e.spec}
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", gap: 12, alignItems: "baseline", justifyContent: "space-between" }}>
                <div>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                    Spec {e.spec}
                  </span>
                  <h2 style={{ fontSize: 15, fontWeight: 500, margin: "2px 0 0" }}>{e.title}</h2>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    fontWeight: 600,
                    color: s.fg,
                    background: s.bg,
                    padding: "3px 8px",
                    borderRadius: 3,
                  }}
                >
                  {s.label}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginTop: 6, lineHeight: 1.6 }}>{e.note}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "release-plan" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/docs/release-plan/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): release-plan page seeded from shipped specs + roadmap"
```

---

## Task 10: Versions page

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/docs/versions/page.tsx`

- [ ] **Step 1: Create the page**

Create `apps/folio/src/app/strategy/[strategyId]/docs/versions/page.tsx`:

```tsx
interface VersionEntry {
  date: string;       // YYYY-MM-DD
  spec: string;
  title: string;
  summary: string;
}

const ENTRIES: VersionEntry[] = [
  {
    date: "2026-04-19",
    spec: "#3",
    title: "Backtest engine",
    summary:
      "Replay Parquet → features → divergence_v1 strategy → next-bar-open fills → PnL. New /strategy/backtest UI. Persisted per-user to Postgres.",
  },
  {
    date: "2026-04-19",
    spec: "#2.5",
    title: "Historical bulk ingest (binance.vision)",
    summary:
      "Daily CSV agg-trade dumps normalised to the recorder's Parquet schema. Notebook + CLI under apps/strategy-api/import_data/. Dockerised DuckDB web UI for SQL exploration.",
  },
  {
    date: "2026-04-19",
    spec: "#2",
    title: "Order-flow features",
    summary:
      "8 pure features (Δ-trade, CVD, Δ-bar, PoC, Value Area, stacked imbalance, CVD slope, divergence) delivered on the WS candle stream. Feature Inspector drawer ships alongside.",
  },
];

export default function VersionsPage() {
  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px 48px", color: "var(--text)" }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500 }}>
          Strategy · Documentation
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 4px" }}>Versions</h1>
        <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6 }}>
          Reverse-chronological changelog. Each shipped spec gets one entry.
        </p>
      </header>

      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {ENTRIES.map((e, i) => (
          <li
            key={i}
            style={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              padding: "14px 16px",
            }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              >
                {e.date}
              </span>
              <span style={{ fontSize: 11, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                Spec {e.spec}
              </span>
            </div>
            <h2 style={{ fontSize: 15, fontWeight: 500, margin: "4px 0 6px" }}>{e.title}</h2>
            <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6, margin: 0 }}>{e.summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "docs/versions" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/docs/versions/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): versions changelog seeded from shipped specs"
```

---

## Task 11: Move backtest pages

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`
- Create: `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`

- [ ] **Step 1: Copy the index page**

Copy `apps/folio/src/app/strategy/backtest/page.tsx` verbatim to `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`. Then update every `router.push("/strategy/backtest/` call to `router.push(\`/strategy/order-flow/backtest/\`) — there's one occurrence in the `submit` handler.

Also update the Link `href="/strategy"` for the "back" breadcrumb at the top if present (the original has `<Link href="/strategy">← strategy</Link>`). Keep it pointing at `/strategy` since that's still the hub.

- [ ] **Step 2: Copy the detail page**

Copy `apps/folio/src/app/strategy/backtest/[id]/page.tsx` verbatim to `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`. Update the one back-link `<Link href="/strategy/backtest">← backtest</Link>` to `<Link href="/strategy/order-flow/backtest">← backtest</Link>`.

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "\[strategyId\]/backtest" | head -10
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/backtest/"
git -c commit.gpgsign=false commit -m "feat(folio): backtest pages under deep-dive shell"
```

---

## Task 12: Live trading placeholder

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/live/page.tsx`

- [ ] **Step 1: Create the page**

Create `apps/folio/src/app/strategy/[strategyId]/live/page.tsx`:

```tsx
export default function LiveTradingPage() {
  return (
    <section style={{ maxWidth: 720, margin: "0 auto", padding: "60px 24px", color: "var(--text)" }}>
      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, textAlign: "center" }}>
        Strategy · Live trading
      </div>
      <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "10px 0 16px", textAlign: "center" }}>
        Strategy runner
      </h1>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: 6,
          padding: 20,
          opacity: 0.7,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 12 }}>
          <label>
            Symbol
            <select disabled style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text-muted)" }}>
              <option>BTCUSDT</option>
            </select>
          </label>
          <label>
            Strategy
            <select disabled style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text-muted)" }}>
              <option>divergence_v1</option>
            </select>
          </label>
        </div>
      </div>

      <div
        style={{
          marginTop: 18,
          padding: "14px 16px",
          background: "color-mix(in srgb, var(--text-muted) 8%, var(--card))",
          border: "1px solid var(--border)",
          borderRadius: 6,
          fontSize: 13,
          color: "var(--text-subtle)",
          lineHeight: 1.6,
          textAlign: "center",
        }}
      >
        Live runner — alert feed, manual-execute, auto-paper-trade — lands in <strong>Spec #4</strong>.
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "live/page" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/live/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): live trading placeholder (Spec #4 deferred)"
```

---

## Task 13: Redirects + hub card + Feature Inspector anchors

**Files:**
- Modify: `apps/folio/next.config.ts`
- Modify: `apps/folio/src/app/strategy/page.tsx`
- Modify: `apps/folio/src/components/strategy/FeatureCard.tsx`

- [ ] **Step 1: Add redirects**

Edit `apps/folio/next.config.ts`. Inside the `redirects()` function's returned array, APPEND the following entries before the closing `];`:

```typescript
      // Strategy redesign — old routes move under /strategy/order-flow/*
      { source: "/strategy/backtest", destination: "/strategy/order-flow/backtest", permanent: true },
      { source: "/strategy/backtest/:id", destination: "/strategy/order-flow/backtest/:id", permanent: true },
      // NOTE: symbol routes match after reserved segments so /strategy/backtest,
      // /strategy/order-flow, etc. don't match this pattern.
      { source: "/strategy/:symbol((?!order-flow$|backtest$|backtest/.*$)[A-Z0-9]+)", destination: "/strategy/order-flow/chart/:symbol", permanent: true },
```

- [ ] **Step 2: Update the hub card**

Edit `apps/folio/src/app/strategy/page.tsx`. Change the `liveHref` in the single STRATEGIES entry:

```typescript
// find:
    liveHref: '/strategy/BTCUSDT',
// replace with:
    liveHref: '/strategy/order-flow/chart/BTCUSDT',
```

Also change the `guideHref`:

```typescript
// find:
    guideHref: '/strategy/order-flow',
// replace with:
    guideHref: '/strategy/order-flow/docs/reference',
```

- [ ] **Step 3: Update FeatureCard anchor path**

Edit `apps/folio/src/components/strategy/FeatureCard.tsx`. The `guideAnchor` values in `featureExplanations.ts` are bare ids (e.g. `"delta"`); `FeatureCard` concatenates them with the page URL. Find:

```tsx
href={`/strategy/order-flow#${exp.guideAnchor}`}
```

Replace with:

```tsx
href={`/strategy/order-flow/docs/reference#${exp.guideAnchor}`}
```

- [ ] **Step 4: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep -E "next\.config|strategy/page|FeatureCard" | head -10
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/next.config.ts \
        apps/folio/src/app/strategy/page.tsx \
        apps/folio/src/components/strategy/FeatureCard.tsx
git -c commit.gpgsign=false commit -m "feat(folio): redirects + hub + FeatureCard anchors for new strategy routes"
```

---

## Task 14: Trim the strategy top nav

**Files:**
- Modify: `apps/folio/src/app/strategy/layout.tsx`

- [ ] **Step 1: Edit the nav links**

Edit `apps/folio/src/app/strategy/layout.tsx`. Replace the `STRATEGY_LINKS` constant:

```typescript
// find:
const STRATEGY_LINKS = [
  { href: "/strategy", label: "Home", exact: true },
  { href: "/strategy/book", label: "Book" },
  { href: "/strategy/replay", label: "Replay" },
  { href: "/strategy/sessions", label: "Sessions" },
]

// replace with:
const STRATEGY_LINKS = [
  { href: "/strategy", label: "Strategies", exact: true },
]
```

(Navigation between sections now lives in the deep-dive sidebar. The top nav keeps only the hub link.)

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategy/layout" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/layout.tsx
git -c commit.gpgsign=false commit -m "feat(folio): top nav shows only Strategies hub link (sections live in sidebar)"
```

---

## Task 15: Delete old routes + drawer

**Files:**
- Delete: `apps/folio/src/app/strategy/[symbol]/` (recursive).
- Delete: `apps/folio/src/app/strategy/order-flow/` (recursive).
- Delete: `apps/folio/src/app/strategy/backtest/` (recursive).
- Delete: `apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx`.
- Delete: `apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx`.

- [ ] **Step 1: Delete the directories and files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
rm -rf "apps/folio/src/app/strategy/[symbol]"
rm -rf "apps/folio/src/app/strategy/order-flow"
rm -rf "apps/folio/src/app/strategy/backtest"
rm "apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx"
rm "apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx"
```

- [ ] **Step 2: Verify no stale imports remain**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
grep -rE "FeatureInspectorDrawer|app/strategy/\[symbol\]|app/strategy/order-flow/page|app/strategy/backtest/" src tests 2>&1 | head -10
```

Expected: no matches. If any surface, fix the import before committing.

- [ ] **Step 3: Typecheck + test**

```bash
npx tsc --noEmit 2>&1 | grep -E "strategy" | head -10
npx vitest run tests/strategy/ 2>&1 | tail -10
```

Expected: no TS errors in strategy files; all strategy vitest suites pass.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add -A apps/folio/src/app/strategy/ apps/folio/src/components/strategy/ apps/folio/tests/strategy/
git -c commit.gpgsign=false commit -m "chore(folio): delete old strategy routes + FeatureInspectorDrawer"
```

---

## Task 16: DoD verification

**Files:** None modified.

- [ ] **Step 1: Full folio test suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run 2>&1 | tail -10
```

Expected: all tests pass. Count should be baseline (93) minus the 5 drawer tests plus the 4 StrategySidebar + 3 DocsSidebar + 2 FeatureInspectorPanel = net +4 tests.

- [ ] **Step 2: Full folio typecheck**

```bash
npx tsc --noEmit 2>&1 | grep -E "strategy/|FeatureCard|FeatureInspector" | head -20
```

Expected: no errors in touched files. Pre-existing errors elsewhere (scan/upload routes) are OK.

- [ ] **Step 3: Lint**

```bash
pnpm -F folio lint 2>&1 | tail -20
```

Expected: clean, or only pre-existing warnings.

- [ ] **Step 4: Browser smoke test**

With the folio dev server running (`pnpm -F folio dev`) and strategy-api live, walk the flow in a browser:

1. Visit `/strategy` → card grid renders.
2. Click "Open" on the Order Flow card → lands at `/strategy/order-flow/chart/BTCUSDT`.
3. Primary sidebar shows: back link, "Order Flow" eyebrow, 4 section links with "Chart & features" active. Feature Inspector is the permanent right column. Chart renders.
4. Click "Documentation" → lands on `/docs/reference`. Secondary sidebar shows "Reference" active. Content is the existing indicator reference. Click "Release plan" → sub-nav updates, page renders the 7 entries. Click "Versions" → 3 entries.
5. Click "Backtest" → form + recent-run list (user-scoped). Submit a run against an ingested window → redirects to results page → equity/stats/trades render.
6. Click "Live trading" → placeholder page renders; selectors are disabled; "Spec #4" banner visible.
7. Click "← back to strategies" from any sub-page → lands on `/strategy`.
8. Hit `/strategy/BTCUSDT` directly in the address bar → 308-redirects to `/strategy/order-flow/chart/BTCUSDT`.
9. Hit `/strategy/backtest` directly → 308 to `/strategy/order-flow/backtest`.

- [ ] **Step 5: Close out**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status
# Nothing should be uncommitted at this point from the plan. If lint surfaced
# auto-fixable changes, commit them:
git add -u apps/
git -c commit.gpgsign=false commit -m "chore(folio): lint cleanup after strategy sidebar redesign" || true
```

---

## Done Criteria

- [ ] Hub `/strategy` unchanged, "Open" card links into the new deep-dive.
- [ ] `/strategy/order-flow/chart/BTCUSDT` renders chart + permanent Feature Inspector column; no drawer in the DOM.
- [ ] All 4 primary sidebar links work; `aria-current` flips with pathname; back link returns to `/strategy`.
- [ ] `/strategy/order-flow/docs/reference` renders the indicator reference. `/release-plan` and `/versions` render seeded content. Secondary sidebar active-state tracks the pathname.
- [ ] `/strategy/order-flow/backtest` + `/backtest/:id` function as before (Prisma-backed, user-scoped).
- [ ] `/strategy/order-flow/live` renders the Spec #4 placeholder.
- [ ] Old URLs 308-redirect: `/strategy/BTCUSDT`, `/strategy/backtest`, `/strategy/backtest/:id`.
- [ ] Feature Inspector "Learn more →" links land at the correct anchor under `/docs/reference`.
- [ ] `pnpm -F folio test` green; `npx tsc --noEmit` clean on touched files; lint clean.
- [ ] Manual browser walkthrough passes in both light and dark themes.
