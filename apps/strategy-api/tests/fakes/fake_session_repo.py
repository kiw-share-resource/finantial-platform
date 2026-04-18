"""In-memory SessionRepository fake. Phase 4 adds create/close/list/find_active."""

from datetime import datetime

from strategy_api.domain.sessions import RecordingSession
from strategy_api.domain.types import Symbol


class FakeSessionRepo:
    def __init__(self, sessions: list[RecordingSession] | None = None) -> None:
        self._sessions: list[RecordingSession] = list(sessions or [])

    async def find_containing(self, symbol: Symbol, ts: datetime) -> RecordingSession | None:
        for s in self._sessions:
            if s.symbol != symbol:
                continue
            if s.started_at <= ts and (s.ended_at is None or ts <= s.ended_at):
                return s
        return None
