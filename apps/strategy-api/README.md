# strategy-api

Order-flow strategy service. Python 3.12 + uv. Hexagonal architecture.

> **Phase 3 status:** domain + ports + fakes + use cases only. No real I/O (Binance / MinIO / Postgres) yet. No FastAPI. Those land in Phase 4; recorder worker in Phase 5.

## Layout

```
src/strategy_api/
├── domain/         # pure types, events, order-book, strategies ABC
├── ports/          # Protocol-based interfaces
└── application/    # use cases (BookAtTime, ListSessions, RecordSession)

tests/
├── fakes/          # in-memory adapters for every port
├── fakes/fixtures/ # hand-crafted synthetic JSON/JSONL (no live Binance data yet)
├── unit/           # domain + application tests
└── test_architecture.py   # import-boundary enforcement
```

## Dev

```bash
cd apps/strategy-api
uv sync
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run mypy
```

## Coverage gate

```bash
uv run pytest --cov=src/strategy_api/domain --cov=src/strategy_api/application \
              --cov-report=term-missing --cov-fail-under=90
```

## Deferred to later phases

| Item | Phase |
|---|---|
| Binance WS/REST adapter | 4 |
| MinIO book-store adapter | 4 |
| Postgres session-repo adapter | 4 |
| FastAPI app + routes | 4 |
| Prisma `RecordingSession` table | 4 |
| Recorder worker entrypoint | 5 |
| `docker-compose.yml` (root) | 5 |
| CI workflow | 7 |

## Known Phase 3 debts to clean up in Phase 4

- `RecordSession._mark_gap_recovered` is a workaround because `SessionRepository.close()` takes no status parameter. Phase 4 should add an optional `status=` arg to `close()` or a dedicated `mark_status()` port method, then simplify the use case.
- `config.py` is a stub. Phase 4 wires `pydantic-settings` and reads real env vars.

## Spec

See `apps/folio/docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` §7.
