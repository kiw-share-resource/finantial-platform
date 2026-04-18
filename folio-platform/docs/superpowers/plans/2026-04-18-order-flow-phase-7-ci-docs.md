# Order Flow MVP — Phase 7: CI + Documentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lock in the architectural discipline with automated enforcement and write the documentation that makes the repo onboardable. GitHub Actions runs lint + test + ESLint boundary check + coverage gates on every PR. CODEOWNERS gates changes to `src/shared/` through review. Root and per-app READMEs document daily dev flow.

**Architecture:** Two GitHub Actions workflows: `ts.yml` (runs on changes to `apps/folio/**`, `packages/**`) and `python.yml` (runs on changes to `apps/strategy-api/**`). Both use Turborepo / uv caches. Coverage gates fail the job below threshold. Boundary check runs as an ESLint step.

**Tech Stack:** GitHub Actions, pnpm 10, uv, Turborepo, ESLint 9, Vitest 4 coverage, pytest coverage.

**Spec:** `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` (§9, §13 Phase 7)

**Prerequisites:** Phases 1–6 merged. Strategy section fully implemented. `docs/architecture/adding-a-section.md` exists from Phase 2.

---

## Scope

**In scope:**
- `.github/workflows/ts.yml` — TS pipeline (lint, test with coverage, boundary check, build).
- `.github/workflows/python.yml` — Python pipeline (ruff, mypy, pytest with coverage).
- Per-domain coverage thresholds enforced in `vitest.config.ts` + `pyproject.toml`.
- `CODEOWNERS` with `src/shared/` flagged for extra review.
- Root `README.md` — monorepo dev instructions + architecture at-a-glance.
- `apps/folio/README.md` — folio-specific dev notes (run, test, directory structure).
- `apps/strategy-api/README.md` — Python setup, recorder, tests.
- `packages/db/README.md` — Prisma workflow, migration policy.
- `CONTRIBUTING.md` — PR etiquette, boundary rules, when to update `shared/`.
- Pre-existing folio hygiene cleanup (separate sub-task): fix the `prisma/seed.mts:5` `.ts`-extension issue; clean up the 34 ESLint errors + 18 warnings carried from earlier phases.

**Out of scope:**
- Prometheus/Grafana (Spec #8).
- Tracing / OpenTelemetry (Spec #8).
- Deploy workflows (production deployment is out of MVP scope).
- Release automation.

---

## Phase Layout

| Group | Tasks | Deliverable |
|---|---|---|
| A — Pre-existing hygiene | 1 | Fix folio's `seed.mts` build error + ESLint errors (so CI can be green from day 1) |
| B — Coverage thresholds | 2–3 | Per-domain gates in vitest + pytest configs |
| C — GitHub Actions TS | 4 | `.github/workflows/ts.yml` green on a sample PR |
| D — GitHub Actions Python | 5 | `.github/workflows/python.yml` green on a sample PR |
| E — CODEOWNERS | 6 | `shared/` gated by review |
| F — Docs | 7–10 | Root + per-app READMEs + CONTRIBUTING |
| G — Verify + commit | 11 | Full CI run green; commit on `feat/monorepo-phase-7` |

---

## Group A — Pre-existing Hygiene

### Task 1: Clean up folio's existing build + lint failures

These have been carried through phases 1–6 intentionally (out-of-scope for each prior phase's restructure work). Phase 7 is the cleanup moment because CI is about to enforce them.

- [ ] **Step 1: Fix `apps/folio/prisma/seed.mts:5`**

The offending line:
```ts
const { PrismaClient } = await import('../src/generated/prisma/client.ts')
```

After Phase 2, `PrismaClient` lives in `@folio/db`. The seed lives inside `packages/db/prisma/seed.mts` post-Phase-2 so the path is different. Rewrite:

```ts
// packages/db/prisma/seed.mts
import { prisma } from "../src/index.js"   // or .ts via TS resolve
// ... rest unchanged
```

Simpler: import from the package's own `src/index.ts` with the proper extension convention the local `tsconfig` supports (ESM imports in `.mts` need `.js` extensions under `module: "NodeNext"`).

Run to confirm:
```bash
pnpm -F @folio/db db:generate
pnpm -F folio build 2>&1 | tail -10
```

Expected: build succeeds.

- [ ] **Step 2: Address 34 ESLint errors + 18 warnings in folio**

```bash
pnpm -F folio lint 2>&1 > /tmp/lint-errors.txt
grep -E "error|warning" /tmp/lint-errors.txt | head -30
```

Batch-fix in small commits by category:
- unused variables / unused imports (auto-fixable with `--fix`)
- `any`-to-concrete-type where obvious
- React hook dependency array warnings
- `react/no-unescaped-entities`

Use `--fix` first:
```bash
pnpm -F folio lint -- --fix
pnpm -F folio test  # must still pass
```

Then manually address remaining ones. Create individual commits for conceptually distinct fixes.

- [ ] **Step 3: Verify green slate**

```bash
pnpm -F folio lint                  # 0 errors, 0 warnings ideally
pnpm -F folio test                  # 19/19
pnpm -F folio build                 # no errors
pnpm -F @folio/db exec -- prisma migrate status  # ok
```

---

## Group B — Coverage Thresholds

### Task 2: Vitest per-domain coverage

**Files:**
- Modify: `apps/folio/vitest.config.ts`

- [ ] **Step 1: Add coverage config**

```ts
import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import path from "path"

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts", "src/app/**/page.tsx", "src/app/**/layout.tsx"],
      thresholds: {
        // Per-path thresholds enforce bounded-context rigor
        "src/domains/folio/**":    { lines: 90, functions: 90, branches: 80, statements: 90 },
        "src/domains/strategy/**": { lines: 90, functions: 90, branches: 80, statements: 90 },
        "src/shared/**":           { lines: 85, functions: 85, branches: 70, statements: 85 },
        global: { lines: 70, functions: 70, branches: 60, statements: 70 },
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
})
```

- [ ] **Step 2: Run coverage**

```bash
pnpm -F folio test -- --coverage 2>&1 | tail -20
```

Expected: either all thresholds pass, or CI will tell you which layer is underfunded. If domain layers are under 90%, that's a signal to write more domain tests (which is the point).

### Task 3: Pytest coverage for strategy-api

**Files:**
- Modify: `apps/strategy-api/pyproject.toml`

- [ ] **Step 1: Add coverage config under `[tool.pytest.ini_options]`**

```toml
[tool.pytest.ini_options]
addopts = "--cov=src --cov-report=term-missing --cov-fail-under=70"

[tool.coverage.run]
branch = true
source = ["src"]
omit = ["src/strategy_api/api/main.py", "src/strategy_api/workers/recorder.py"]

[tool.coverage.report]
fail_under = 70
exclude_lines = ["pragma: no cover", "if __name__ == .__main__.:"]
```

Tighter gates on domain + application:
```bash
# In a post-run step in CI, check domain/application separately:
uv run coverage report --include="src/strategy_api/domain/*,src/strategy_api/application/*" --fail-under=90
```

---

## Group C — GitHub Actions TS Workflow

### Task 4: `.github/workflows/ts.yml`

**Files:**
- Create: `.github/workflows/ts.yml`

- [ ] **Step 1: Workflow**

```yaml
name: TS (folio + packages)

on:
  push:
    branches: [main]
  pull_request:
    paths:
      - "apps/folio/**"
      - "packages/**"
      - "pnpm-lock.yaml"
      - "pnpm-workspace.yaml"
      - "turbo.json"
      - ".github/workflows/ts.yml"

jobs:
  lint-test-build:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: folio
          POSTGRES_PASSWORD: folio123
          POSTGRES_DB: folio
        ports: [5434:5432]
        options: >-
          --health-cmd "pg_isready -U folio -d folio"
          --health-interval 5s
          --health-timeout 3s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 10

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install deps
        run: pnpm install --frozen-lockfile

      - name: Generate Prisma client
        run: pnpm -F @folio/db db:generate
        env:
          DATABASE_URL: postgresql://folio:folio123@localhost:5434/folio

      - name: Apply migrations
        run: pnpm -F @folio/db exec -- prisma migrate deploy
        env:
          DATABASE_URL: postgresql://folio:folio123@localhost:5434/folio

      - name: Lint (includes boundary rules)
        run: pnpm -F folio lint

      - name: Test with coverage
        run: pnpm -F folio test -- --coverage
        env:
          DATABASE_URL: postgresql://folio:folio123@localhost:5434/folio

      - name: Build
        run: pnpm -F folio build
        env:
          DATABASE_URL: postgresql://folio:folio123@localhost:5434/folio
          NEXTAUTH_SECRET: test-secret-not-for-prod
          NEXTAUTH_URL: http://localhost:3001

      - name: Upload coverage
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: folio-coverage
          path: apps/folio/coverage/
```

- [ ] **Step 2: Push + open draft PR to see the workflow run**

Expected: every step green. If coverage fails, adjust thresholds (but first try writing missing tests — that's the whole point).

---

## Group D — GitHub Actions Python Workflow

### Task 5: `.github/workflows/python.yml`

**Files:**
- Create: `.github/workflows/python.yml`

- [ ] **Step 1: Workflow**

```yaml
name: Python (strategy-api)

on:
  push:
    branches: [main]
  pull_request:
    paths:
      - "apps/strategy-api/**"
      - ".github/workflows/python.yml"

jobs:
  lint-test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: folio
          POSTGRES_PASSWORD: folio123
          POSTGRES_DB: folio
        ports: [5434:5432]
        options: >-
          --health-cmd "pg_isready -U folio -d folio"
          --health-interval 5s
      minio:
        image: minio/minio:latest
        env:
          MINIO_ROOT_USER: minio
          MINIO_ROOT_PASSWORD: minio123456
        ports: [9000:9000]
        options: >-
          --health-cmd "curl -f http://localhost:9000/minio/health/live || exit 1"
          --health-interval 5s

    steps:
      - uses: actions/checkout@v4

      - name: Install uv
        uses: astral-sh/setup-uv@v3

      - name: Sync deps
        working-directory: apps/strategy-api
        run: uv sync --frozen

      - name: Lint (ruff)
        working-directory: apps/strategy-api
        run: uv run ruff check .

      - name: Type check (mypy)
        working-directory: apps/strategy-api
        run: uv run mypy src/

      - name: Test with coverage
        working-directory: apps/strategy-api
        env:
          DATABASE_URL: postgresql://folio:folio123@localhost:5434/folio
          MINIO_ENDPOINT: localhost:9000
          MINIO_ACCESS_KEY: minio
          MINIO_SECRET_KEY: minio123456
        run: uv run pytest --cov=src --cov-fail-under=70

      - name: Enforce domain/application >= 90%
        working-directory: apps/strategy-api
        run: |
          uv run coverage report \
            --include="src/strategy_api/domain/*,src/strategy_api/application/*" \
            --fail-under=90
```

---

## Group E — CODEOWNERS

### Task 6: `.github/CODEOWNERS`

**Files:**
- Create: `.github/CODEOWNERS`

```
# Default owner for everything
*                                               @doltharit

# Shared kernel requires extra scrutiny — additions to shared/ must justify
# why the concept is genuinely identical in all sections
/apps/folio/src/shared/                         @doltharit

# Architecture docs are load-bearing; reviewers should be aware of spec/plan churn
/docs/superpowers/specs/                        @doltharit
/docs/architecture/                             @doltharit

# Prisma schema is the single source of truth for both TS and Python
/packages/db/prisma/schema.prisma               @doltharit

# ESLint boundaries are the fence that keeps sections separate
/apps/folio/eslint.config.mjs                   @doltharit
```

---

## Group F — Documentation

### Task 7: Root `README.md`

**Files:**
- Create: `README.md` at repo root

Contents:
- One-paragraph elevator pitch ("financial-platform: personal portfolio tracker + quantitative strategy research, locally hosted").
- Architecture at-a-glance (copy the `apps/` + `packages/` tree from spec §5.1).
- **Getting started** — `docker compose up`, `pnpm install`, `pnpm -F @folio/db db:migrate dev`, then the three `pnpm dev` / `uv run` commands from spec §19.
- **Where to add code** — link to `docs/architecture/adding-a-section.md`.
- **Architecture overview** — link to `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md`.
- **Roadmap** — link to spec §16.
- **Contributing** — link to `CONTRIBUTING.md`.

### Task 8: `apps/folio/README.md`

Contents:
- Dev commands (`pnpm -F folio dev|test|lint|build`).
- Directory structure (shorter version of spec §5.2).
- Section-specific guidance: "where does my feature belong? → use `docs/architecture/adding-a-section.md`".
- How auth works (cookie on `localhost:3001`, middleware guards `/folio/*` and `/strategy/*`).

### Task 9: `apps/strategy-api/README.md`

Contents:
- uv setup (`uv sync`, `uv run uvicorn ...`).
- Recorder usage (`uv run python -m strategy_api.workers.recorder --symbols BTCUSDT,ETHUSDT`).
- Domain + ports + adapters + application structure.
- Testing: `uv run pytest`, integration tests require docker-compose up.
- Data layout in MinIO + Postgres.

### Task 10: `packages/db/README.md` and `CONTRIBUTING.md`

- `packages/db/README.md`: migration policy ("Prisma owns all DDL; Python never mutates schema"); how to add a new model; seed workflow.
- `CONTRIBUTING.md`: PR etiquette; boundary rules reminder; Shared-Kernel allow-list link; "TDD is non-negotiable for new domain code".

---

## Group G — Verify + Commit

### Task 11: Final CI run + commit

- [ ] **Step 1: Push branch and open a draft PR**

Confirm both workflows run green on the PR.

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "$(cat <<'EOF'
ci+docs: add TS/Python workflows, coverage gates, CODEOWNERS, READMEs

- .github/workflows/ts.yml — lint (incl. boundaries), test (+coverage), build for folio + packages
- .github/workflows/python.yml — ruff, mypy, pytest (+coverage) for strategy-api
- Per-domain coverage gates: 90% on domains/{folio,strategy} TS and domain/application Python; 70% overall
- CODEOWNERS flags src/shared/ for extra review (Shared Kernel discipline)
- Root README with monorepo getting-started; per-app READMEs; CONTRIBUTING.md
- Pre-phase hygiene: fix pre-existing prisma/seed.mts build error and
  clean up folio's 34 ESLint errors / 18 warnings so CI is green baseline

Spec: docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md §13 Phase 7

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Handoff — MVP Complete

When Phase 7 merges:
- Running `docker compose up` + `pnpm install` + `pnpm -F folio dev` + the two strategy-api commands produces a working local stack on a fresh clone.
- `/` landing page renders; `/folio/*` runs folio; `/strategy/*` runs the strategy UI backed by recorded data.
- `uv run pytest` + `pnpm -F folio test` both green with coverage gates met.
- CI enforces everything on every PR.
- Adding a new bounded context takes ~50 minutes per `docs/architecture/adding-a-section.md`.
- Folio bookmarks from pre-migration days still work (permanent redirects).

MVP success criteria from spec §15 are satisfied. Next: Spec #2 "Order Flow Features" begins its own design + plan cycle.

---

## Rollback

Phase 7 is mostly additive (new files, new config). Rollback:

```bash
git reset --hard <sha-before-phase-7>
```

The pre-existing hygiene fixes from Task 1 are worth keeping regardless — consider cherry-picking those commits out before rolling back the rest.
