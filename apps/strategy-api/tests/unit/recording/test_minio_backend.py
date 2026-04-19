"""Unit tests for MinioBackend — boto3 client mocked."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest

from strategy_api.recording.storage import MinioBackend


class _FakeSession:
    def __init__(self, client_mock: MagicMock) -> None:
        self._client_mock = client_mock
    def client(self, *args, **kwargs):
        ctx = MagicMock()
        ctx.__aenter__ = AsyncMock(return_value=self._client_mock)
        ctx.__aexit__ = AsyncMock(return_value=None)
        return ctx


@pytest.mark.asyncio
async def test_put_calls_put_object_on_client() -> None:
    client = MagicMock()
    client.put_object = AsyncMock()
    be = MinioBackend(
        endpoint="http://localhost:9000", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    await be.put("folio-trades/X/2026/04/19/00.parquet", b"data")
    client.put_object.assert_awaited_once()
    kwargs = client.put_object.await_args.kwargs
    assert kwargs["Bucket"] == "folio-trades"
    assert kwargs["Key"] == "X/2026/04/19/00.parquet"
    assert kwargs["Body"] == b"data"


@pytest.mark.asyncio
async def test_get_returns_body_bytes() -> None:
    client = MagicMock()
    body = MagicMock()
    body.read = AsyncMock(return_value=b"hello")
    client.get_object = AsyncMock(return_value={"Body": body})
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    assert await be.get("folio-trades/a.parquet") == b"hello"


@pytest.mark.asyncio
async def test_list_strips_bucket_prefix_and_returns_full_keys() -> None:
    client = MagicMock()
    paginator = MagicMock()
    async def _paginate(**kwargs):
        yield {"Contents": [{"Key": "X/a.parquet"}, {"Key": "X/b.parquet"}]}
    paginator.paginate = _paginate
    client.get_paginator = MagicMock(return_value=paginator)
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    keys = await be.list("folio-trades/X/")
    assert keys == ["folio-trades/X/a.parquet", "folio-trades/X/b.parquet"]


@pytest.mark.asyncio
async def test_delete_calls_delete_object() -> None:
    client = MagicMock()
    client.delete_object = AsyncMock()
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    await be.delete("folio-trades/X/a.parquet")
    kwargs = client.delete_object.await_args.kwargs
    assert kwargs["Bucket"] == "folio-trades"
    assert kwargs["Key"] == "X/a.parquet"


@pytest.mark.asyncio
async def test_unknown_bucket_prefix_raises() -> None:
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(MagicMock()),
    )
    with pytest.raises(ValueError, match="unknown bucket prefix"):
        await be.put("totally-unknown/x.parquet", b"")
