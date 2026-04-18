"""In-memory SessionRepository fake. Satisfies the full SessionRepository Protocol."""

from dataclasses import replace
from datetime import datetime
from uuid import UUID

from strategy_api.domain.sessions import RecordingSession, SessionStatus
from strategy_api.domain.types import Symbol


class FakeSessionRepo:
    def __init__(self, sessions: list[RecordingSession] | None = None) -> None:
        self._by_id: dict[UUID, RecordingSession] = {s.id: s for s in (sessions or [])}

    async def create(self, session: RecordingSession) -> None:
        if session.id in self._by_id:
            raise ValueError(f"session {session.id} already exists")
        self._by_id[session.id] = session

    async def close(self, session_id: str, ended_at: datetime, event_count: int) -> None:
        sid = UUID(session_id)
        current = self._by_id[sid]
        self._by_id[sid] = replace(
            current,
            ended_at=ended_at,
            status=(
                current.status
                if current.status == SessionStatus.GAP_RECOVERED
                else SessionStatus.CLOSED
            ),
            event_count=event_count,
        )

    async def list(self, symbol: Symbol | None = None) -> list[RecordingSession]:
        all_sessions = list(self._by_id.values())
        if symbol is None:
            return sorted(all_sessions, key=lambda s: s.started_at)
        return sorted(
            [s for s in all_sessions if s.symbol == symbol],
            key=lambda s: s.started_at,
        )

    async def find_active(self, symbol: Symbol) -> RecordingSession | None:
        for s in self._by_id.values():
            if s.symbol == symbol and s.ended_at is None:
                return s
        return None

    async def find_containing(self, symbol: Symbol, ts: datetime) -> RecordingSession | None:
        for s in self._by_id.values():
            if s.symbol != symbol:
                continue
            if s.started_at <= ts and (s.ended_at is None or ts <= s.ended_at):
                return s
        return None
