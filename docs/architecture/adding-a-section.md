# Adding a New Bounded Context (Section)

This is the playbook for adding a new top-level section (e.g. `quant`, `research`, `paper-trading`) alongside the existing `folio` and `strategy` sections.

## 1. Pre-flight check

Before adding a section, confirm:

1. **The concept is genuinely separate from existing sections.** Different user goal, different data. If it's a new feature of folio or strategy, put it *inside* that section, not beside it.
2. **If it has compute behind it**, plan a companion Python service at `apps/<name>-api/`.
3. **It will be user-scoped.** Assume yes — it uses `requireUser()` from `@/shared/auth/session`.

## 2. Checklist

```
[ ] Create folders in apps/folio/src/:
      app/<name>/layout.tsx
      app/<name>/page.tsx
      app/api/<name>/
      domains/<name>/{entities,value-objects,use-cases,ports,index.ts}
      infrastructure/<name>/
      components/<name>/

[ ] Create test folders in apps/folio/tests/:
      tests/<name>/{unit,use-cases,integration}/

[ ] Add ESLint boundary rules in apps/folio/eslint.config.mjs:
      { target: "./src/domains/<name>",    from: "./src/domains/folio" }
      { target: "./src/domains/<name>",    from: "./src/domains/strategy" }
      { target: "./src/domains/folio",     from: "./src/domains/<name>" }
      { target: "./src/domains/strategy",  from: "./src/domains/<name>" }
      { target: "./src/components/<name>", from: "./src/components/folio" }
      { target: "./src/components/<name>", from: "./src/components/strategy" }
      { target: "./src/components/folio",  from: "./src/components/<name>" }
      { target: "./src/components/strategy", from: "./src/components/<name>" }
      { target: "./src/components/ui",     from: "./src/components/<name>" }
      { target: "./src/shared",            from: "./src/domains/<name>" }

[ ] Add landing card in src/components/landing/ and wire in src/app/page.tsx.

[ ] Add AppSwitcher entry in src/components/ui/app-switcher.tsx.

[ ] Add CODEOWNERS line:
      /apps/folio/src/domains/<name>/       @owner

[ ] Write docs/architecture/<name>.md (half a page: purpose, boundaries,
    cross-section contracts, owned tables).

[ ] Write the first failing test in tests/<name>/unit/. TDD starts immediately.

[ ] Update docs/superpowers/specs/<relevant>/... with a roadmap entry if the
    section is planned in a multi-spec arc.

[ ] (If Python) Scaffold apps/<name>-api/ with uv, mirroring strategy-api's
    hex layout: src/{domain,ports,adapters,application,api}/.
```

## 3. Golden rules

1. **Duplicate, don't share.** If the new section needs something that looks like an existing folio or strategy component, duplicate it first. Only promote to `src/shared/` after a *third* consumer appears and the concept is genuinely identical across all of them.
2. **HTTP for cross-section data.** The new section's UI reads from other sections only via `fetch("/api/folio/...")` or `fetch("/api/strategy/...")` — never direct import of another section's `domains/`, `components/`, or `infrastructure/`.
3. **Same pattern vocabulary.** Hexagonal (domain + ports + adapters + use-cases), Repository, Adapter, Value Object, Factory/Registry. Learn once, apply everywhere.
4. **TDD non-negotiable.** No implementation code before a failing test. Coverage gate enforced in CI: 90% on `src/domains/<name>/**`.
5. **Boundaries are lint-enforced.** If ESLint says you can't import `domains/folio/` from `domains/<name>/`, don't `// eslint-disable` it. Use HTTP.

## 4. Estimated cost

| Step | Time |
|---|---|
| Folder creation + lint rules + landing card + switcher + CODEOWNERS | 20 min |
| First skeleton use-case (entity + port + fake + passing test) | 20 min |
| First route rendering an empty page | 10 min |
| **Total to "section skeleton ready for feature work"** | **~50 min** |

Anything beyond that is the feature work itself.

## 5. Where to read more

- `src/shared/README.md` — the Shared Kernel allow-list and why duplication beats premature sharing.
- `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` §5, §6, §20 — the architectural contract the sections adhere to.
- `apps/folio/eslint.config.mjs` — boundary zones spelled out as machine-checkable rules.
