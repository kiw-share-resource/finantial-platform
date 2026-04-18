# Order Flow MVP — Phase 1: Monorepo Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the single-app `folio-platform/` repo into a pnpm + Turborepo monorepo where folio lives at `apps/folio/` and still runs identically, producing a clean foundation for adding `apps/strategy-api`, `apps/strategy-ui`, and shared `packages/*` in later phases.

**Architecture:** Non-breaking restructure. `git mv folio-platform apps/folio` preserves history. Root adds `pnpm-workspace.yaml`, `turbo.json`, and a thin root `package.json`. Folio's package is renamed `folio-platform` → `folio` so `pnpm -F folio ...` filters cleanly. npm `package-lock.json` is discarded in favor of a single root `pnpm-lock.yaml`. Zero code changes inside folio.

**Tech Stack:** pnpm 10 (workspaces), Turborepo, Node 22, Next.js 16, Prisma 7, Vitest 4, Playwright 1.

**Spec:** `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` (§5.1, §5.2, §13 Phase 1)

**Scope boundaries:**
- **In:** monorepo tooling scaffold, folio relocated to `apps/folio/`, folio still green (tests + build + dev + lint + db commands).
- **Out:** creating `packages/*` (Phase 2), strategy-api (Phase 3), UI (Phase 6), CI (Phase 7), moving docker-compose to root (Phase 5), extracting docs/ out of apps/folio/ (Phase 7).

**Success criteria for this phase:**
1. `pnpm -F folio test` passes with the same output as pre-migration baseline.
2. `pnpm -F folio build` succeeds.
3. `pnpm -F folio dev` serves the dashboard at `http://localhost:3000/` with no console errors.
4. `pnpm -F folio lint` passes.
5. `pnpm -F folio prisma migrate status` runs without error against the running postgres container.
6. `git log --follow apps/folio/src/app/page.tsx` shows pre-move history.
7. The move + scaffold is a single reviewable commit; WIP is preserved in commits that precede it.

---

## File Inventory

**Created at repo root (`financial-platform/`):**
- `package.json` — root workspace manifest (private, scripts delegate to turbo)
- `pnpm-workspace.yaml` — declares `apps/*` and `packages/*`
- `turbo.json` — pipeline definitions (build, dev, test, lint, db:*)
- `.nvmrc` — pins Node 22
- `.npmrc` — pnpm settings (strict engine, hoist pattern)

**Modified at repo root:**
- `.gitignore` — extend with monorepo ignores (`node_modules`, `.turbo`, `.next`, build outputs, env files, coverage)

**Moved (via `git mv`):**
- `folio-platform/` → `apps/folio/` (entire directory, preserves history)

**Modified inside `apps/folio/`:**
- `apps/folio/package.json` — rename `"name": "folio-platform"` → `"name": "folio"`
- `apps/folio/package-lock.json` — **deleted** (replaced by root `pnpm-lock.yaml`)

**Created inside `apps/folio/`:**
- None (all folio internals stay byte-identical; zero code changes)

**Created at repo root (structural):**
- `apps/` directory (implicit, becomes the parent of `folio`)
- `packages/` directory with a `packages/.gitkeep` placeholder (so git tracks the empty dir)

---

## Phase Layout

| Group | Tasks | Deliverable |
|---|---|---|
| A — Baseline & WIP | 1–3 | Clean tree, pre-migration test/build snapshot captured, WIP preserved in dedicated commits |
| B — Worktree | 4 | Isolated worktree `.worktrees/order-flow-phase-1` on branch `feat/monorepo-phase-1` |
| C — Scaffold files | 5–9 | Root monorepo config in place, folio still in old location, still works |
| D — Move | 10–12 | `apps/folio/` exists with preserved git history, package renamed, lockfile converted |
| E — Verify | 13–17 | Every folio script green from the new layout |
| F — Commit & handoff | 18–19 | Single scaffold commit on the phase branch, ready for Phase 2 |

---

## Group A — Baseline & WIP

### Task 1: Capture pre-migration baseline

**Files:**
- Read only: `folio-platform/package.json`, `folio-platform/tests/**`, `folio-platform/docker-compose.yml`
- Create: `/tmp/phase-1-baseline/` (scratch, not committed)

Why: before touching anything we record the exact output of folio's test + build. After the move we re-run and diff. Anything that diverges is a regression we own.

- [ ] **Step 1: Confirm versions**

Run:
```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
node --version
pnpm --version
git --version
```

Expected: Node ≥ v22.0, pnpm ≥ 10.0, git ≥ 2.40. If pnpm is missing, install via `corepack enable && corepack prepare pnpm@10 --activate`.

- [ ] **Step 2: Ensure postgres is up (tests may need it)**

Run:
```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/folio-platform
docker compose up -d postgres
docker compose ps
```

Expected: `folio-postgres` shows `Up (healthy)`.

- [ ] **Step 3: Capture test baseline**

Run:
```bash
mkdir -p /tmp/phase-1-baseline
cd /home/cldsv01/Documents/github_repo/financial-platform/folio-platform
npm run test 2>&1 | tee /tmp/phase-1-baseline/test-before.txt
```

Expected: exit code 0. Note the summary line (e.g. `Test Files  3 passed  |  Tests  N passed`).

- [ ] **Step 4: Capture build baseline**

Run:
```bash
npm run build 2>&1 | tee /tmp/phase-1-baseline/build-before.txt
```

Expected: exit code 0, last line is something like `✓ Compiled successfully`. Note any bundle-size numbers; we'll tolerate small diffs post-move (turbopack caching differs) but not a build failure.

- [ ] **Step 5: Capture lint baseline**

Run:
```bash
npm run lint 2>&1 | tee /tmp/phase-1-baseline/lint-before.txt
```

Expected: exit code 0 (or same warning count you'll compare against later — record it).

---

### Task 2: Preserve folio WIP as its own commits

**Files modified in this task:** whatever `git status` currently shows — commits structured by logical group, not by task decree.

Why: `git status` shows 16 modified + 9 untracked files in folio that pre-date this plan (new migrations, edit forms, dashboard widget additions). They must be preserved before the move so the move commit is pure. Mixing WIP with the move makes review impossible and bisection useless.

- [ ] **Step 1: Enumerate WIP**

Run:
```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status --short
```

Read the output. Group the files by apparent feature:
- **Migrations group:** `folio-platform/prisma/schema.prisma`, both new migration directories (`20260417210100_add_holding_account_link`, `20260417211043_add_account_initial_setup_at`), any API/page files that reference the new models.
- **Edit forms group:** `src/components/accounts/holding-edit-form.tsx`, `initial-holding-row.tsx`, `transaction-edit-form.tsx`, and the pages/routes that use them.
- **Dashboard widgets group:** `src/components/dashboard/period-selector.tsx`, `sortable-widget.tsx`, `txn-explorer.tsx`, `txn-filters.tsx`, `txn-heatmap.tsx`, plus `src/lib/widgets.ts`, `src/components/dashboard/widget-wrapper.tsx`, `src/app/page.tsx`.
- **Spec update:** `folio-platform/docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` (adds §18 Strategy Primer).
- **Outside-folio untracked:** `LEARNING_PATH.md`, `document/` at the repo root — leave these alone in this step; handle in Step 4.

- [ ] **Step 2: Commit migrations group**

Run (example; adapt file list to what `git status` actually shows):
```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add folio-platform/prisma/schema.prisma \
        folio-platform/prisma/migrations/20260417210100_add_holding_account_link \
        folio-platform/prisma/migrations/20260417211043_add_account_initial_setup_at \
        folio-platform/src/app/api/holdings/route.ts \
        folio-platform/src/app/api/holdings/[id]/route.ts \
        folio-platform/src/app/api/transactions/route.ts \
        folio-platform/src/app/api/transactions/[id]/route.ts \
        folio-platform/src/app/api/accounts/[id]/route.ts \
        folio-platform/src/types/index.ts
git commit -m "feat(folio): add holding-account link and initial-setup migrations"
```

Expected: one commit. Verify with `git log -1 --stat`.

- [ ] **Step 3: Commit edit-forms group**

Run:
```bash
git add folio-platform/src/components/accounts/holding-edit-form.tsx \
        folio-platform/src/components/accounts/initial-holding-row.tsx \
        folio-platform/src/components/accounts/transaction-edit-form.tsx \
        folio-platform/src/components/accounts/dime-account-detail.tsx \
        folio-platform/src/app/accounts/[id]/page.tsx
git commit -m "feat(folio): inline edit forms for holdings and transactions"
```

- [ ] **Step 4: Commit dashboard widgets group**

Run:
```bash
git add folio-platform/src/components/dashboard/period-selector.tsx \
        folio-platform/src/components/dashboard/sortable-widget.tsx \
        folio-platform/src/components/dashboard/txn-explorer.tsx \
        folio-platform/src/components/dashboard/txn-filters.tsx \
        folio-platform/src/components/dashboard/txn-heatmap.tsx \
        folio-platform/src/components/dashboard/widget-wrapper.tsx \
        folio-platform/src/components/charts/spending-heatmap.tsx \
        folio-platform/src/lib/widgets.ts \
        folio-platform/src/app/page.tsx \
        folio-platform/src/app/investments/page.tsx \
        folio-platform/src/app/upload/page.tsx \
        folio-platform/src/app/settings/page.tsx
git commit -m "feat(folio): dashboard period selector, sortable widgets, and txn explorer"
```

- [ ] **Step 5: Commit spec update**

Run:
```bash
git add folio-platform/docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md
git commit -m "docs: add strategy primer section to order flow MVP spec"
```

- [ ] **Step 6: Decide on outside-folio untracked**

`LEARNING_PATH.md` and `document/` at the repo root are untracked. Ask the user whether to:
- (a) commit them,
- (b) leave them untracked across the move (git won't touch untracked files),
- (c) add them to root `.gitignore`.

Default for this plan: **(b) leave untracked**. These sit at the root and are unaffected by `git mv folio-platform apps/folio`.

- [ ] **Step 7: Verify clean tracked tree**

Run:
```bash
git status --short
```

Expected: only the untracked entries (`??`) remain — no `M` lines, no `A` lines. Tracked tree is clean. This is the precondition for the move.

---

### Task 3: Capture post-WIP baseline

Re-run the baselines from Task 1 now that WIP is committed, because folio's state changed between the design-spec-era baseline and the tip of `main`.

- [ ] **Step 1: Re-run tests**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/folio-platform
npm run test 2>&1 | tee /tmp/phase-1-baseline/test-post-wip.txt
```

Expected: exit 0. If the WIP commits broke tests, **STOP** and fix on `main` before restructuring. A broken baseline means we can't distinguish "broken by WIP" from "broken by move".

- [ ] **Step 2: Re-run build**

```bash
npm run build 2>&1 | tee /tmp/phase-1-baseline/build-post-wip.txt
```

Expected: exit 0.

- [ ] **Step 3: Re-run lint**

```bash
npm run lint 2>&1 | tee /tmp/phase-1-baseline/lint-post-wip.txt
```

Expected: exit 0 (or same warning count recorded in Task 1).

---

## Group B — Worktree

### Task 4: Create isolated worktree for the restructure

**Files:** none (git metadata only)

Why: `.gitignore` already reserves `.worktrees/`. Running the restructure in an isolated worktree means `main` stays untouched — if anything goes wrong we throw away the worktree.

- [ ] **Step 1: Create worktree and branch**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git worktree add .worktrees/order-flow-phase-1 -b feat/monorepo-phase-1
```

Expected output: `Preparing worktree (new branch 'feat/monorepo-phase-1')` then `HEAD is now at <sha> ...`.

- [ ] **Step 2: Move to worktree**

All subsequent tasks run inside the worktree. Treat `.worktrees/order-flow-phase-1/` as the working directory:

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-1
pwd
git status
git branch --show-current
```

Expected: pwd ends in `.worktrees/order-flow-phase-1`, status is clean, branch is `feat/monorepo-phase-1`.

- [ ] **Step 3: Verify folio still lives at old path inside the worktree**

```bash
ls folio-platform/ | head
ls apps 2>&1 || echo "apps dir does not exist yet — expected"
```

Expected: `folio-platform/` contents listed; `apps/` does not exist.

---

## Group C — Scaffold files (before the move)

### Task 5: Add root `package.json`

**Files:**
- Create: `package.json` (at repo root inside the worktree)

Why: defines the workspace, pins the package manager, and exposes top-level scripts that fan out through turbo.

- [ ] **Step 1: Write `package.json`**

Write exactly this content to `package.json` at the repo root:

```json
{
  "name": "financial-platform",
  "version": "0.0.0",
  "private": true,
  "packageManager": "pnpm@10.33.0",
  "engines": {
    "node": ">=22.0.0"
  },
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "test:e2e": "turbo run test:e2e",
    "db:migrate": "turbo run db:migrate",
    "db:push": "turbo run db:push",
    "db:seed": "turbo run db:seed",
    "db:studio": "turbo run db:studio",
    "clean": "turbo run clean && rm -rf node_modules"
  },
  "devDependencies": {
    "turbo": "^2.5.0",
    "typescript": "^5"
  }
}
```

- [ ] **Step 2: Verify JSON is valid**

```bash
node -e 'JSON.parse(require("fs").readFileSync("package.json","utf8"))' && echo OK
```

Expected: `OK`.

---

### Task 6: Add `pnpm-workspace.yaml`

**Files:**
- Create: `pnpm-workspace.yaml`

- [ ] **Step 1: Write `pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 2: Verify**

```bash
cat pnpm-workspace.yaml
```

Expected: the two entries above, no trailing garbage.

---

### Task 7: Add `turbo.json`

**Files:**
- Create: `turbo.json`

Why: each pipeline task must declare its cacheable inputs/outputs so turbo can skip unchanged work and so `dev` is never cached (long-running). Prisma tasks are marked non-cacheable because they mutate the DB.

- [ ] **Step 1: Write `turbo.json`**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "test:e2e": {
      "dependsOn": ["^build"],
      "cache": false
    },
    "db:migrate": { "cache": false, "persistent": false },
    "db:push":    { "cache": false, "persistent": false },
    "db:seed":    { "cache": false, "persistent": false },
    "db:studio":  { "cache": false, "persistent": true },
    "clean":      { "cache": false }
  }
}
```

- [ ] **Step 2: Verify JSON is valid**

```bash
node -e 'JSON.parse(require("fs").readFileSync("turbo.json","utf8"))' && echo OK
```

Expected: `OK`.

---

### Task 8: Add `.nvmrc` and `.npmrc`

**Files:**
- Create: `.nvmrc`
- Create: `.npmrc`

- [ ] **Step 1: Write `.nvmrc`**

```
22
```

(Just the single line `22` — `nvm use` picks the latest 22.x.)

- [ ] **Step 2: Write `.npmrc`**

```
engine-strict=true
auto-install-peers=true
strict-peer-dependencies=false
save-exact=false
```

Why each line:
- `engine-strict=true` — refuses install if Node < 22.
- `auto-install-peers=true` — pnpm default is stricter than npm; this keeps folio's peer tree happy.
- `strict-peer-dependencies=false` — React 19 + Next 16 produce a few noisy peer warnings; silencing avoids red-herring install failures.
- `save-exact=false` — stay on caret ranges to match folio's current style.

---

### Task 9: Extend root `.gitignore`

**Files:**
- Modify: `.gitignore` (repo root)

Current `.gitignore` only contains `.worktrees/` and `.superpowers/`. Extend with standard monorepo ignores. Folio's own `.gitignore` stays in place after the move and continues to apply inside `apps/folio/`.

- [ ] **Step 1: Append to `.gitignore`**

Append (keep the existing two lines at the top, then add):

```
# dependencies
node_modules/
.pnpm-store/

# turbo
.turbo/

# build outputs
dist/
build/
out/

# next
.next/

# env
.env
.env.*
!.env.example

# logs
*.log
npm-debug.log*
pnpm-debug.log*
yarn-debug.log*

# editor
.vscode/
.idea/
.DS_Store

# coverage
coverage/

# test artifacts
playwright-report/
test-results/

# python (for later phases)
__pycache__/
*.pyc
.venv/
.pytest_cache/
.ruff_cache/
```

- [ ] **Step 2: Verify**

```bash
cat .gitignore
```

Expected: original two lines plus all the new sections.

---

## Group D — The Move

### Task 10: `git mv folio-platform → apps/folio`

**Files:**
- Moved: `folio-platform/**` → `apps/folio/**` (one git operation, preserves history)
- Created: `apps/` (implicit, a parent dir of the destination)

Why `git mv` over `mv`: `git mv` stages the move as a rename, which (combined with a single rename-aware commit) lets `git log --follow` walk through the pre-move history.

- [ ] **Step 1: Create `apps/` and `packages/` directories**

```bash
mkdir -p apps packages
touch packages/.gitkeep
```

Why the `.gitkeep`: git doesn't track empty directories. The spec says "Create `apps/`, `packages/` directories empty" and Phase 2 will populate `packages/` (db, auth, ui). The placeholder makes the empty dir visible in every checkout and in CI tooling from day 1. No placeholder is needed inside `apps/` because `git mv folio-platform apps/folio` will populate it immediately.

- [ ] **Step 2: Move folio**

```bash
git mv folio-platform apps/folio
```

Expected: no output, exit 0. `git status` now shows many `R` (renamed) entries.

- [ ] **Step 3: Sanity check the move**

```bash
ls apps/folio/ | head
test -d folio-platform && echo "ERROR: old path still exists" || echo "old path gone OK"
test -f apps/folio/package.json && echo "package.json moved OK"
test -f apps/folio/prisma/schema.prisma && echo "prisma schema moved OK"
```

Expected: old path gone, new files present.

- [ ] **Step 4: Confirm rename preserves history for a probe file**

```bash
git log --follow -- apps/folio/src/app/page.tsx | head -20
```

Expected: shows commits from before the move (e.g. `1cae130 docs: add order flow MVP design spec` and earlier touch points). If `--follow` returns only one commit, the rename wasn't detected — **stop and investigate** before committing.

---

### Task 11: Rename folio's package `folio-platform` → `folio`

**Files:**
- Modify: `apps/folio/package.json` (`name` field only)

Why: the directory is now `apps/folio`, so `pnpm -F folio` is the natural filter. Keeping the package name `folio-platform` would force `pnpm -F folio-platform` forever and mismatch every directory reference.

- [ ] **Step 1: Edit `apps/folio/package.json`**

Change only the `name` field on line 2:

```diff
 {
-  "name": "folio-platform",
+  "name": "folio",
   "version": "0.1.0",
```

Leave every other field (scripts, deps, devDeps, `prisma.seed`) exactly as-is. Do not reorder or reformat.

- [ ] **Step 2: Verify**

```bash
node -e 'console.log(require("./apps/folio/package.json").name)'
```

Expected output: `folio`.

---

### Task 12: Replace npm lockfile with pnpm lockfile

**Files:**
- Delete: `apps/folio/package-lock.json`
- Create: `pnpm-lock.yaml` (at repo root, generated by `pnpm install`)

Why: a single package manager per monorepo. Leaving `package-lock.json` in `apps/folio/` invites developers/CI to accidentally `npm install` inside folio and desync from root.

- [ ] **Step 1: Remove the npm lockfile**

```bash
git rm apps/folio/package-lock.json
```

Expected: `rm 'apps/folio/package-lock.json'`.

- [ ] **Step 2: Install dependencies with pnpm at root**

```bash
pnpm install
```

Expected behavior:
- Generates `node_modules/` at the root and `apps/folio/node_modules/` (symlinked / hoisted).
- Generates `pnpm-lock.yaml` at the root.
- Installs turbo as a root dev dep.
- Completes without ERR. Peer warnings (e.g. from React 19 / Next 16) are acceptable.

If install fails on `engine-strict`: ensure `node --version` reports ≥22.

- [ ] **Step 3: Sanity-check the install**

```bash
ls node_modules/.bin/turbo
test -f pnpm-lock.yaml && echo "root lockfile OK"
test -f apps/folio/package-lock.json && echo "ERROR: npm lockfile resurfaced" || echo "npm lockfile gone OK"
pnpm -F folio exec -- next --version
```

Expected: `turbo` binary present, `pnpm-lock.yaml` exists, npm lockfile gone, Next prints `Next.js v16.2.4`.

---

## Group E — Verify

### Task 13: Tests pass via pnpm filter

Why before anything else: tests are the fastest signal. If they pass, 80% of the risk of the restructure is retired.

- [ ] **Step 1: Run folio tests through the workspace filter**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-1
pnpm -F folio test 2>&1 | tee /tmp/phase-1-baseline/test-after.txt
```

Expected: exit 0, same Test Files / Tests count as in `/tmp/phase-1-baseline/test-post-wip.txt`.

- [ ] **Step 2: Diff against baseline**

```bash
diff <(grep -E "Test Files|Tests " /tmp/phase-1-baseline/test-post-wip.txt) \
     <(grep -E "Test Files|Tests " /tmp/phase-1-baseline/test-after.txt)
```

Expected: empty diff (or only whitespace / timing differences). If a test newly fails, **stop**; do not commit the scaffold. Suspect path-sensitive imports (`__dirname`, absolute paths), or `tests/` not being discovered — but folio's vitest uses `path.resolve(__dirname, './src')` which is move-safe.

---

### Task 14: Build passes via pnpm filter

- [ ] **Step 1: Run folio build**

```bash
pnpm -F folio build 2>&1 | tee /tmp/phase-1-baseline/build-after.txt
```

Expected: exit 0. Look for the same "Compiled successfully" / route listing you saw in `build-post-wip.txt`.

- [ ] **Step 2: Diff route listings**

```bash
diff <(grep -E "^(Route|┌|├|└|/)" /tmp/phase-1-baseline/build-post-wip.txt | sort) \
     <(grep -E "^(Route|┌|├|└|/)" /tmp/phase-1-baseline/build-after.txt | sort) || true
```

Expected: no meaningful differences in the route list. Size numbers may differ slightly due to cache state; those are tolerable.

---

### Task 15: Lint passes via pnpm filter

- [ ] **Step 1: Run lint**

```bash
pnpm -F folio lint 2>&1 | tee /tmp/phase-1-baseline/lint-after.txt
```

Expected: exit 0 with the same warning count as `/tmp/phase-1-baseline/lint-post-wip.txt`.

---

### Task 16: Dev server smoke test

**Files:** none

Why: Next's dev server exercises the file resolver end-to-end. If any relative path or plugin referenced the old `folio-platform/` directory name, it shows up here.

- [ ] **Step 1: Start the dev server in the background**

Background the process so the task can continue. Use a unique log file.

```bash
pnpm -F folio dev > /tmp/phase-1-baseline/dev.log 2>&1 &
DEV_PID=$!
echo "PID=$DEV_PID"
```

- [ ] **Step 2: Wait for ready**

```bash
# Wait up to 60s for "Ready in"
for i in $(seq 1 60); do
  if grep -q "Ready in\|started server on" /tmp/phase-1-baseline/dev.log; then
    echo "ready after ${i}s"; break
  fi
  sleep 1
done
tail -20 /tmp/phase-1-baseline/dev.log
```

Expected: log contains `✓ Ready in <time>` (or `started server on 0.0.0.0:3000`) within 60 seconds.

- [ ] **Step 3: Smoke-hit the root route**

```bash
curl -sS -o /tmp/phase-1-baseline/dev-root.html -w "status=%{http_code} bytes=%{size_download}\n" http://localhost:3000/
```

Expected: either `status=200` (unauthenticated dashboard) or `status=307`/`status=302` redirect to `/api/auth/signin` or `/login`. Any 5xx = failure.

- [ ] **Step 4: Confirm HTML contains folio's shell**

```bash
grep -q "folio\|Folio\|<html" /tmp/phase-1-baseline/dev-root.html && echo "shell OK" || echo "FAIL: no html"
```

- [ ] **Step 5: Stop the dev server**

```bash
kill $DEV_PID
wait $DEV_PID 2>/dev/null
# confirm no stray listener on 3000
ss -ltn 'sport = :3000' | tail -n +2 | wc -l
```

Expected: final line is `0` (no listener remaining).

---

### Task 17: Prisma and turbo pipelines sanity-check

**Files:** none

- [ ] **Step 1: Prisma migrate status against running postgres**

```bash
pnpm -F folio exec -- prisma migrate status
```

Expected: prints migrations list, ends with `Database schema is up to date!` (or similar healthy line). Requires postgres container up from Task 1 Step 2.

- [ ] **Step 2: Run the same tests through turbo**

```bash
pnpm turbo run test --filter=folio
```

Expected: tests pass (turbo will likely cache-hit the previous `pnpm -F folio test`). Note the `cache hit` / `cache miss` line.

- [ ] **Step 3: Re-run to confirm turbo cache works**

```bash
pnpm turbo run test --filter=folio
```

Expected output contains `>>> FULL TURBO` or `cache hit, replaying logs` — proving the cache is wired. If it always cache-misses, `turbo.json` inputs/outputs are wrong.

---

## Group F — Commit & Handoff

### Task 18: Single scaffold commit

**Files:** every created or modified file from Tasks 5–12.

- [ ] **Step 1: Stop all background processes**

```bash
# Make sure no dev server is still running from Task 16
ss -ltn 'sport = :3000' | tail -n +2 | wc -l
# Any output > 0 means something is still bound — kill it before committing
```

- [ ] **Step 2: Inspect what is staged**

```bash
git status
git diff --stat --cached
```

Expected `git status` (after all the rename/new entries):
```
renamed:  folio-platform/... -> apps/folio/... (hundreds of rename entries)
modified: apps/folio/package.json      (name rename)
deleted:  apps/folio/package-lock.json (handled by git rm earlier)
modified: .gitignore                   (extended in Task 9)
new file: .npmrc
new file: .nvmrc
new file: package.json
new file: packages/.gitkeep
new file: pnpm-lock.yaml
new file: pnpm-workspace.yaml
new file: turbo.json
```

If anything looks wrong (modified folio source files, unexpected deletions), **stop** and investigate.

- [ ] **Step 3: Stage everything intentionally**

```bash
git add .gitignore .npmrc .nvmrc package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json
git add packages/.gitkeep
git add apps/folio/package.json   # the name rename
# the git mv and git rm are already staged
```

Verify nothing unintended is staged:

```bash
git diff --cached --stat | tail -20
```

- [ ] **Step 4: Commit**

```bash
git commit -m "$(cat <<'EOF'
chore: restructure to monorepo, move folio to apps/folio

- Convert single-app repo to pnpm workspaces + Turborepo layout
- git mv folio-platform → apps/folio (preserves history)
- Rename folio's package: folio-platform → folio
- Replace apps/folio/package-lock.json with root pnpm-lock.yaml
- Add root package.json, pnpm-workspace.yaml, turbo.json, .nvmrc, .npmrc
- Extend root .gitignore with monorepo + Python ignores (Python for later phases)

Zero code changes inside folio. All folio scripts (dev/build/test/lint/db:*)
work via `pnpm -F folio <script>`.

Spec: docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md §13 Phase 1
Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 5: Verify the commit**

```bash
git log -1 --stat | head -40
git show --stat HEAD | tail -5
```

Expected: `chore: restructure to monorepo, ...` as the commit subject; stat shows renames + a handful of new files; no unexpected code-file modifications.

---

### Task 19: Post-phase verification and handoff

**Files:** none

- [ ] **Step 1: Re-run the whole green checklist from the committed state**

```bash
pnpm install --frozen-lockfile   # confirms lockfile is consistent
pnpm -F folio test
pnpm -F folio build
pnpm -F folio lint
```

Expected: all four green. `--frozen-lockfile` catches any case where `pnpm-lock.yaml` drifted from `package.json`.

- [ ] **Step 2: Confirm git history is navigable**

```bash
git log --oneline --follow apps/folio/src/app/page.tsx | head
git log --oneline --follow apps/folio/prisma/schema.prisma | head
```

Expected: multiple commits listed, including pre-move ones (e.g. `1cae130 docs: add order flow MVP design spec`).

- [ ] **Step 3: Check branch state**

```bash
git status
git branch --show-current
git log --oneline main..HEAD
```

Expected: clean tree, branch `feat/monorepo-phase-1`, commit list shows the Task 2 WIP commits + the scaffold commit.

- [ ] **Step 4: Announce completion**

Phase 1 is complete when:
- The worktree is green on test/build/lint.
- The scaffold commit is on branch `feat/monorepo-phase-1`.
- `main` is unchanged.

**Next step is the user's decision, not this plan's:** merge `feat/monorepo-phase-1` into `main`, then start Phase 2 (extract `packages/db`, `packages/auth`, `packages/ui`). The handoff reference is `superpowers:finishing-a-development-branch`.

Do **not** proceed to Phase 2 in the same session without explicit user approval. Phase 2 is its own plan (`docs/superpowers/plans/2026-04-18-order-flow-phase-2-shared-packages.md`, to be written when Phase 1 is merged).

---

## Rollback

If any step fails and cannot be recovered in under ~15 minutes:

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git worktree remove --force .worktrees/order-flow-phase-1
git branch -D feat/monorepo-phase-1
```

This destroys the worktree and the branch. `main` is untouched because every scaffold step ran inside the worktree. The Task 2 WIP commits on `main` survive (they were real folio feature work) and are independently valuable even without the restructure.

---

## Notes on divergence from spec

- **Spec §5.1 shows `docker-compose.yml` at the repo root.** This plan leaves folio's existing `docker-compose.yml` at `apps/folio/docker-compose.yml`. Moving and augmenting compose is deferred to Phase 5 (recorder worker needs MinIO + Redis). Folio continues to use the compose inside its app directory unchanged.
- **Spec §9 calls for coverage gates at 90% domain / 70% overall.** No coverage gate is added this phase because there is no `domain/` yet. Coverage enforcement arrives with Phase 3 (strategy-api domain) and is consolidated into CI in Phase 7.
- **Spec §7.9 moves Prisma schema to `packages/db`.** Deferred to Phase 2. This phase leaves `apps/folio/prisma/` in place, ensuring folio's `db:migrate`/`db:seed` continue to work identically.
