"""Integration test against a real MinIO container.

Run with:
    MINIO_ENDPOINT=http://localhost:9000 \
    MINIO_ACCESS_KEY=folio MINIO_SECRET_KEY=folio123 \
    uv run pytest -m integration tests/integration/

Skipped by default (pytest -m 'not integration' in pyproject).
"""

from __future__ import annotations

import os
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import MinioBackend

pytestmark = pytest.mark.integration


@pytest.mark.asyncio
async def test_minio_put_get_list_delete() -> None:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if not endpoint:
        pytest.skip("MINIO_ENDPOINT not set")
    be = MinioBackend(
        endpoint=endpoint,
        access_key=os.environ["MINIO_ACCESS_KEY"],
        secret_key=os.environ["MINIO_SECRET_KEY"],
        bucket_trades="folio-trades",
        bucket_candles="folio-candles",
    )
    key = "folio-trades/IT/2026/04/19/00.parquet"
    await be.put(key, b"hello")
    assert await be.get(key) == b"hello"
    assert key in await be.list("folio-trades/IT/")
    await be.delete(key)


@pytest.mark.asyncio
async def test_recorder_round_trip_via_minio() -> None:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if not endpoint:
        pytest.skip("MINIO_ENDPOINT not set")
    be = MinioBackend(
        endpoint=endpoint,
        access_key=os.environ["MINIO_ACCESS_KEY"],
        secret_key=os.environ["MINIO_SECRET_KEY"],
        bucket_trades="folio-trades",
        bucket_candles="folio-candles",
    )
    rec = TradeRecorder(backend=be, max_buffer=1, flush_interval_s=9999)
    ts = int(datetime.now(UTC).timestamp() * 1000)
    await rec.record("ITUSDT", TradeEvent(
        timestamp_ns=ts * 1_000_000,
        symbol="ITUSDT",
        trade_id=ts,
        price=Decimal("1"),
        quantity=Decimal("1"),
        is_buyer_maker=False,
    ))
    keys = await be.list("folio-trades/ITUSDT/")
    assert len(keys) >= 1
    for k in keys:
        await be.delete(k)
