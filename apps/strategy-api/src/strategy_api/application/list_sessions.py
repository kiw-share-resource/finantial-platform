"""Use case: list recording sessions, optionally filtered by symbol."""

from strategy_api.domain.sessions import RecordingSession
from strategy_api.domain.types import Symbol
from strategy_api.ports.session_repo import SessionRepository


class ListSessions:
    def __init__(self, sessions: SessionRepository) -> None:
        self._sessions = sessions

    async def execute(self, symbol: Symbol | None = None) -> list[RecordingSession]:
        return await self._sessions.list(symbol)
