"""Port: recording-session metadata. Phase 4 implements against Postgres."""

from datetime import datetime
from typing import Protocol

from strategy_api.domain.sessions import RecordingSession
from strategy_api.domain.types import Symbol


class SessionRepository(Protocol):
    async def find_containing(self, symbol: Symbol, ts: datetime) -> RecordingSession | None: ...
