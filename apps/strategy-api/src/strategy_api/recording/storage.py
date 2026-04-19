"""Storage backends for recorded trade / candle Parquet files.

LocalFsBackend is used by unit tests and local dev. MinioBackend wraps an
aioboto3 S3 client pointed at a MinIO endpoint. Both expose the same
async put/get/list/delete interface so the rest of the recording module
never depends on MinIO directly.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Protocol


class StorageBackend(Protocol):
    async def put(self, path: str, data: bytes) -> None: ...
    async def get(self, path: str) -> bytes: ...
    async def list(self, prefix: str) -> list[str]: ...
    async def delete(self, path: str) -> None: ...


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
