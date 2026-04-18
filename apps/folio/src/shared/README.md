# Shared Kernel (`src/shared/`)

**Rule:** only concepts that are *literally identical* in every section (folio, strategy, future sections) may live here. If semantics differ between sections — even slightly — duplicate the concept per section instead.

## What's allowed

- `auth/` — `getSession`, `requireUser`, `requireRole`, NextAuth middleware
- `identity/` — canonical `User` type re-exported from `@folio/db`
- `theme/` — light/dark/muji provider + `useTheme` hook
- `config/` — typed env parsing
- `observability/` — logger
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
