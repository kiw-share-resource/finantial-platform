"""Storage backends for recorded trade / candle Parquet files.

LocalFsBackend is used by unit tests and local dev. MinioBackend wraps an
aioboto3 S3 client pointed at a MinIO endpoint. Both expose the same
async put/get/list/delete interface so the rest of the recording module
never depends on MinIO directly.
"""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol


class StorageBackend(Protocol):
    async def put(self, path: str, data: bytes) -> None: ...
    async def get(self, path: str) -> bytes: ...
    async def list(self, prefix: str) -> list[str]: ...
    async def delete(self, path: str) -> None: ...
    async def health(self) -> bool: ...


class LocalFsBackend:
    """Flat-file backend rooted at `root`. Keys are relative paths; `/` creates subdirs."""

    def __init__(self, root: Path) -> None:
        self._root = Path(root)
        self._root.mkdir(parents=True, exist_ok=True)

    def _resolve(self, key: str) -> Path:
        p = (self._root / key).resolve()
        if not str(p).startswith(str(self._root.resolve())):
            raise ValueError(f"key {key!r} escapes root")
        return p

    async def put(self, path: str, data: bytes) -> None:
        def _write() -> None:
            p = self._resolve(path)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        await asyncio.to_thread(_write)

    async def get(self, path: str) -> bytes:
        def _read() -> bytes:
            return self._resolve(path).read_bytes()
        return await asyncio.to_thread(_read)

    async def list(self, prefix: str) -> list[str]:
        def _ls() -> list[str]:
            base = self._resolve(prefix) if prefix else self._root
            if not base.exists():
                return []
            out: list[str] = []
            for p in base.rglob("*"):
                if p.is_file():
                    out.append(str(p.relative_to(self._root)).replace("\\", "/"))
            return sorted(out)
        return await asyncio.to_thread(_ls)

    async def delete(self, path: str) -> None:
        def _rm() -> None:
            p = self._resolve(path)
            if p.exists():
                p.unlink()
            else:
                raise FileNotFoundError(p)
        await asyncio.to_thread(_rm)

    async def health(self) -> bool:
        def _check() -> bool:
            return self._root.exists() and self._root.is_dir()
        return await asyncio.to_thread(_check)


try:
    import aioboto3
except ImportError:  # pragma: no cover - aioboto3 installed in prod
    aioboto3 = None  # type: ignore[assignment]


class MinioBackend:
    """S3-compatible backend. Keys are prefixed with either bucket_trades
    or bucket_candles; the backend routes by prefix."""

    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        bucket_trades: str,
        bucket_candles: str,
        session_factory: Callable[[], Any] | None = None,
    ) -> None:
        self._endpoint = endpoint
        self._access_key = access_key
        self._secret_key = secret_key
        self._bucket_trades = bucket_trades
        self._bucket_candles = bucket_candles
        if session_factory is None:
            if aioboto3 is None:
                raise RuntimeError("aioboto3 not installed")
            self._session_factory = lambda: aioboto3.Session()
        else:
            self._session_factory = session_factory
        self._buckets_ensured = False
        self._ensure_lock = asyncio.Lock()

    def _split(self, path: str) -> tuple[str, str]:
        if path.startswith(self._bucket_trades + "/"):
            return self._bucket_trades, path[len(self._bucket_trades) + 1 :]
        if path.startswith(self._bucket_candles + "/"):
            return self._bucket_candles, path[len(self._bucket_candles) + 1 :]
        raise ValueError(f"unknown bucket prefix in {path!r}")

    def _client_ctx(self) -> Any:
        session = self._session_factory()  # type: ignore[no-untyped-call]
        return session.client(
            "s3",
            endpoint_url=self._endpoint,
            aws_access_key_id=self._access_key,
            aws_secret_access_key=self._secret_key,
        )

    async def _ensure_buckets(self) -> None:
        if self._buckets_ensured:
            return
        async with self._ensure_lock:
            if self._buckets_ensured:
                return
            async with self._client_ctx() as client:
                for bucket in (self._bucket_trades, self._bucket_candles):
                    try:
                        await client.head_bucket(Bucket=bucket)
                    except Exception:  # noqa: BLE001
                        with contextlib.suppress(Exception):
                            await client.create_bucket(Bucket=bucket)
            self._buckets_ensured = True

    async def put(self, path: str, data: bytes) -> None:
        await self._ensure_buckets()
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            await client.put_object(Bucket=bucket, Key=key, Body=data)

    async def get(self, path: str) -> bytes:
        await self._ensure_buckets()
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            resp = await client.get_object(Bucket=bucket, Key=key)
            return await resp["Body"].read()  # type: ignore[no-any-return]

    async def list(self, prefix: str) -> list[str]:
        await self._ensure_buckets()
        bucket, key_prefix = self._split(prefix)
        out: list[str] = []
        async with self._client_ctx() as client:
            paginator = client.get_paginator("list_objects_v2")
            async for page in paginator.paginate(Bucket=bucket, Prefix=key_prefix):
                for obj in page.get("Contents", []):
                    out.append(f"{bucket}/{obj['Key']}")
        return sorted(out)

    async def delete(self, path: str) -> None:
        await self._ensure_buckets()
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            await client.delete_object(Bucket=bucket, Key=key)

    async def health(self) -> bool:
        try:
            async with self._client_ctx() as client:
                await client.list_buckets()
            return True
        except Exception:  # noqa: BLE001
            return False
