"""Unit tests for LocalFsBackend."""

from __future__ import annotations

from pathlib import Path

import pytest

from strategy_api.recording.storage import LocalFsBackend


@pytest.mark.asyncio
async def test_put_then_get_round_trip(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/BTCUSDT/2026/04/19/00.parquet", b"hello")
    assert await be.get("folio-trades/BTCUSDT/2026/04/19/00.parquet") == b"hello"


@pytest.mark.asyncio
async def test_list_returns_keys_sorted_ascending(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/A/02.parquet", b"")
    await be.put("folio-trades/A/00.parquet", b"")
    await be.put("folio-trades/A/01.parquet", b"")
    keys = await be.list("folio-trades/A/")
    assert keys == [
        "folio-trades/A/00.parquet",
        "folio-trades/A/01.parquet",
        "folio-trades/A/02.parquet",
    ]


@pytest.mark.asyncio
async def test_delete_removes_key(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/A/00.parquet", b"x")
    await be.delete("folio-trades/A/00.parquet")
    with pytest.raises(FileNotFoundError):
        await be.get("folio-trades/A/00.parquet")


@pytest.mark.asyncio
async def test_list_empty_prefix_returns_empty(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    assert await be.list("folio-trades/NONE/") == []
