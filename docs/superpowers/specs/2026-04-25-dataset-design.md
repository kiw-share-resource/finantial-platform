# Dataset — Design Spec

**Status:** design, not implemented
**Owner:** doltharit
**Date:** 2026-04-25
**Precedes:** `2026-04-25-backtest-group-consolidation-design.md` (consolidation integrates Dataset picker once Dataset ships).
**Builds on:** existing `import_data/ingest.py` (writes binance.vision parquets), `folio-trades` MinIO bucket conventions.

## Problem

The backtest flow lets users pick an arbitrary time window for a symbol, but there's no way to know what data is actually ingested in MinIO before submitting. A user can run a backtest over a window with 40% missing days and see a garbage result with no warning. Worse, there's no way to save a named slice ("BTCUSDT 2025 Q3") for reuse across experiments. Today's ad-hoc solution — the preset registry proposed for the backtest-group consolidation — is fine for stock presets but doesn't tell users what's available, doesn't let admins curate custom ranges, and can't evolve with the data.

## Goal

Introduce a first-class `Dataset` domain object that represents **a verified slice of ingested market data**. Admins create datasets (label + symbol + time range), click Verify, and the system scans MinIO to report coverage. Datasets become the primary way users pick "when and what" for a backtest — one picker replaces manual date entry for 95% of flows, with Custom still available as an escape hatch.

## Non-goals

- Multi-symbol bundles. Dataset is single-symbol in this pass.
- ML-flavored train/validation/test splits. Datasets are contiguous ranges.
- Automatic re-verification on a schedule. Verification is user-triggered.
- Role-based access control. Any logged-in user can CRUD datasets today; future `User.role` column is out of scope.
- Admin page role-gating middleware. `/admin/datasets` is a URL convention; no middleware check.
- Ingest automation tied to datasets ("verify data missing? fill it"). Ingest remains the `ingest.py` script; Dataset is read-only on MinIO.

## Design principles

- **Dataset is a cache of coverage.** The source of truth is MinIO. A Dataset row remembers the last verification result and when it was made. Re-verify re-scans.
- **Verification counts two kinds of days.** `presentDays` counts any parquet per day (including partial live-recorder output). `fullyVerifiedDays` counts days with a `00_binance_vision.parquet` — the bulk-ingest gold standard. Both numbers surface so users can tell "I have partial data for today" from "I have a full day from bulk ingest".
- **Additive, standalone PR.** This spec ships its own migration, routes, pages. The backtest-group consolidation (separate spec) consumes the Dataset dropdown but does not depend on it shipping together.
- **No role gating today.** The `/admin/datasets` URL is a label for humans; any authenticated user can use it. A 3-line middleware addition later lifts it to real admin-only when the app gets a second user.

## Architecture

### Data model

```prisma
model Dataset {
  id                String    @id @default(cuid())
  userId            String
  label             String
  description       String?
  symbol            String
  startTime         DateTime
  endTime           DateTime
  verifiedAt        DateTime?
  totalDays         Int?      // (endTime date - startTime date) + 1
  presentDays       Int?      // days with at least one parquet in MinIO
  fullyVerifiedDays Int?      // days with a 00_binance_vision.parquet
  gapCount          Int?      // totalDays - presentDays
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  user              User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
  @@index([symbol, startTime])
}
```

A dataset is "verified" iff `verifiedAt != null`. A dataset is "fully verified" iff `verifiedAt != null AND gapCount === 0 AND fullyVerifiedDays === totalDays`.

The missing-days *list* is NOT stored. It is computed on the fly at the detail endpoint — keeps the row small and avoids serialization of long lists (worst case 1000+ entries for a 3-year range with sparse coverage).

Deletion semantics: `onDelete: Cascade` for `User → Dataset`. For `BacktestGroup → Dataset` (added in the consolidation spec as a nullable FK), use `onDelete: SetNull` so deleting a dataset does not destroy historical backtests that referenced it.

### Coverage algorithm

Implemented server-side in a helper `verifyDatasetCoverage(symbol, start, end, s3Client)`:

```
dates = every UTC date from start date to end date inclusive
totalDays = dates.length
presentDays = 0
fullyVerifiedDays = 0
for d in dates:
  prefix = `${symbol}/${d.yyyy}/${d.mm}/${d.dd}/`
  keys = s3.list(Bucket, Prefix = prefix)
  if keys.length > 0: presentDays += 1
  if keys.includes(prefix + "00_binance_vision.parquet"): fullyVerifiedDays += 1
gapCount = totalDays - presentDays
verifiedAt = now()
```

Performance: a 1-year range is 365 prefix scans. MinIO `ListObjectsV2` with a narrow prefix returns in <5 ms per call over localhost. Worst case ~2s for a 5-year dataset; acceptable for a user-triggered action. Parallelism (e.g. `Promise.all` in batches of 20) brings it under 500 ms but is not needed for MVP.

The bucket name is read from `env.MINIO_BUCKET_TRADES` (same as strategy-api uses). Credentials from the same env keys already in use. The route runs inside folio's Next.js server; boto3 isn't available in Node — use `@aws-sdk/client-s3` which is already in folio's deps (check `apps/folio/package.json` to confirm; if absent, add in Task B0 of the implementation plan).

### Missing-days computation for the detail endpoint

Same algorithm but returns the list of missing dates in addition to the counts:

```
missingDates: Date[] = []
for d in dates:
  prefix = ...
  if list(prefix).length === 0: missingDates.push(d)
return { ...counts, missingDates: missingDates.map(iso) }
```

Cap the returned list at 1000 entries for UI sanity; the full count is still in `gapCount`.

### API routes

All under `apps/folio/src/app/api/datasets/`:

- `GET /api/datasets` — list user's datasets, `orderBy createdAt desc`, paginated `take=100`. Returns the verification summary columns directly on each row.
- `POST /api/datasets` — body `{label, symbol, start, end, description?}`. Creates with `verifiedAt=null`. Returns the row. Validation: label non-empty ≤100 chars, symbol non-empty, start < end, range span ≤ 10 years.
- `GET /api/datasets/:id` — returns the row + computed `missingDates[]` (cap 1000) from a live MinIO scan. Runs the same algorithm as verify, does NOT persist the result (read-only endpoint).
- `PUT /api/datasets/:id` — body allows any of `{label, description, symbol, start, end}`. On any field change, `verifiedAt` is set to null (forces re-verify). Returns the updated row.
- `DELETE /api/datasets/:id` — deletes the row. Does not cascade to BacktestGroup; the FK (added in consolidation spec) is `SetNull`.
- `POST /api/datasets/:id/verify` — runs the coverage algorithm; updates `verifiedAt`, `totalDays`, `presentDays`, `fullyVerifiedDays`, `gapCount`. Returns the updated row.

All routes require auth; 401 on no session. 404 if the dataset exists but belongs to another user (treat as not found, not forbidden — same pattern as backtest routes).

### Pages

New route tree at `apps/folio/src/app/admin/datasets/`:

**`page.tsx` — list + new**

```
Header: Datasets
[ + New dataset ]

┌ BTCUSDT 2025 Q3 ──────────── ✓ 92/92 · 92 verified ─── 2 days ago ── [Verify] [Edit] ┐
└──────────────────────────────────────────────────────────────────────────────────────┘
┌ BTCUSDT 2025 full year ───── ⚠ 281/365 · 281 verified ─ 1 hour ago ── [Verify] [Edit] ┐
└──────────────────────────────────────────────────────────────────────────────────────┘
┌ ETHUSDT test ────────────── not verified ──────────────────────────── [Verify] [Edit] ┐
└──────────────────────────────────────────────────────────────────────────────────────┘
```

Click `+ New dataset` → opens inline form modal (or a sub-route `/admin/datasets/new`). Click a row → navigates to detail.

**`[id]/page.tsx` — detail**

Sections:
1. Header — label, symbol, range, "Edit" + "Delete" pills.
2. Coverage card (large) — displays:
   - `presentDays / totalDays` with a green bar
   - `fullyVerifiedDays / totalDays` with a sage-filled bar
   - `gapCount` with red tint if > 0
   - Verified-at timestamp
   - `[ Re-verify ]` button
3. Missing days list (collapsible, default collapsed if > 50 missing) — scrollable column of dates.
4. Usage — "Used by N backtest groups" — list the groups, most recent first, with link. This section is empty until the backtest-group consolidation lands.
5. Description (renders markdown if present).

**`[id]/edit/page.tsx` — edit**

Same fields as new. On submit, posts `PUT` and redirects to detail.

### Component files

Under `apps/folio/src/components/admin/datasets/`:

- `DatasetList.tsx` — the list table with status chips and verify/edit actions.
- `DatasetForm.tsx` — shared by new + edit. Label, symbol dropdown (reads from strategy-api's `/api/symbols`), start/end date pickers, description.
- `DatasetCoverageCard.tsx` — the verified/present/gap visual + re-verify button.
- `DatasetMissingDaysList.tsx` — virtualized scroll list of ISO dates.
- `DatasetUsage.tsx` — list of backtest groups referencing the dataset (empty until consolidation lands).

### Libs

Under `apps/folio/src/lib/`:

- `dataset-coverage.ts` — the pure `enumerateDays(start, end): Date[]` function + the MinIO-dependent `verifyDatasetCoverage(symbol, start, end, s3): CoverageResult` function.
- Tests under `apps/folio/tests/lib/dataset-coverage.test.ts` — 5+ cases for `enumerateDays` covering month boundaries, year boundaries, leap days, 1-day ranges, invalid inputs.

### Header nav

Modify `apps/folio/src/components/folio/dashboard/` or the root layout (wherever the top nav lives — confirm during implementation). Add:

```
Folio | Strategy | Datasets | Settings
```

Positioned between Strategy and Settings. Clicking routes to `/admin/datasets`.

### Integration with backtest (future, documented here for reference)

The consolidation spec's Window picker currently references a hardcoded preset registry in `lib/backtest-windows.ts`. When the consolidation PR lands AFTER Dataset ships, that registry is replaced with a database-backed dataset list:

- `BacktestGroupForm` adds a "Dataset" dropdown reading `GET /api/datasets`.
- Picking a dataset auto-fills symbol + start + end and makes those fields read-only.
- A "Custom…" option reveals manual date/symbol pickers (same as today).
- `BacktestGroup` gains a nullable `datasetId String?` FK (onDelete: SetNull).

This integration is documented here but implemented in the consolidation PR, NOT in this spec's implementation plan.

## Migration

One Prisma migration `add_dataset`:

- Create the `Dataset` table with all columns above.
- Create indexes `Dataset_userId_createdAt_idx` and `Dataset_symbol_startTime_idx`.
- Create FK `Dataset.userId → User.id ON DELETE CASCADE`.
- Add `datasets Dataset[]` relation on `User` model.

No backfill needed. Datasets start empty and users create them on demand.

Rollback: migration is one-way in dev. The model is additive; dropping the table has no cascading effect on other rows.

## Testing

- **Unit**: `enumerateDays(start, end)` — 8 cases covering same-day, month boundary, year boundary, leap-day (Feb 29 2028), DST-unsafe inputs (assert UTC use).
- **Unit**: `verifyDatasetCoverage` with a mocked `@aws-sdk/client-s3` returning a fixed bucket listing. Assert the four counts are computed correctly and `verifiedAt` is a Date near `now()`.
- **Integration (pytest-style or vitest + local MinIO)**: create a Dataset for BTCUSDT 2025-04-25..2026-04-23, hit `POST /api/datasets/:id/verify`, assert `fullyVerifiedDays === 364` (matches the 364 days of bulk ingest currently in MinIO).
- **E2E browser**: create two datasets via the form — one over a covered range (full verify), one over a sparse range (e.g. 2024-01-01..2024-06-30 which has zero coverage). Observe the coverage card renders both states. Edit one dataset's label → verifiedAt is cleared → re-verify works. Delete a dataset → disappears from list.

## Rollout

Single additive PR on main. No feature flag. No existing UI changes. Retroactively, any future backtest launcher can start consuming the `GET /api/datasets` endpoint without coordination with this spec.

## Open questions

- **Should the verify route also update a short timing field like `verificationDurationMs` for perf visibility?** Useful if scans grow slow. Decision during implementation — add if easy, defer otherwise.
- **Symbol validation at create time — do we require the symbol to exist in strategy-api's symbol registry, or allow arbitrary strings?** Strategy-api's `/api/symbols` is the canonical list. Validate on POST: reject if symbol isn't in the registry. This prevents datasets referencing typos or delisted tickers. Decision: **validate**.
- **Do we allow overlapping datasets (same symbol, overlapping ranges)?** Yes. A user might want "BTCUSDT Q3" and "BTCUSDT last 6 months" simultaneously. No uniqueness constraint beyond per-user label uniqueness (optional — not enforced in MVP).
