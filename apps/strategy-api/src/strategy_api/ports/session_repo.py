"""Port: recording-session metadata. Phase 4 implements against Postgres."""

from datetime import datetime
from typing import Protocol

from strategy_api.domain.sessions import RecordingSession
from strategy_api.domain.types import Symbol


class SessionRepository(Protocol):
    async def create(self, session: RecordingSession) -> None: ...

    async def close(self, session_id: str, ended_at: datetime, event_count: int) -> None: ...

    async def list(self, symbol: Symbol | None = None) -> list[RecordingSession]: ...

    async def find_active(self, symbol: Symbol) -> RecordingSession | None: ...

    async def find_containing(self, symbol: Symbol, ts: datetime) -> RecordingSession | None: ...
