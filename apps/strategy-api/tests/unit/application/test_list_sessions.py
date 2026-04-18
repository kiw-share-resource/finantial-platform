from datetime import UTC, datetime
from uuid import UUID

from strategy_api.application.list_sessions import ListSessions
from strategy_api.domain.sessions import RecordingSession, SessionStatus
from tests.fakes.fake_session_repo import FakeSessionRepo


def _s(symbol: str, started_at: datetime, sid: str) -> RecordingSession:
    return RecordingSession(
        id=UUID(sid),
        symbol=symbol,
        exchange="binance-futures",
        started_at=started_at,
        ended_at=None,
        status=SessionStatus.ACTIVE,
        event_count=0,
        storage_prefix="",
    )


class TestListSessions:
    async def test_returns_all_when_symbol_none(self) -> None:
        repo = FakeSessionRepo(
            [
                _s(
                    "BTCUSDT",
                    datetime(2026, 1, 1, tzinfo=UTC),
                    "00000000-0000-0000-0000-000000000001",
                ),
                _s(
                    "ETHUSDT",
                    datetime(2026, 1, 2, tzinfo=UTC),
                    "00000000-0000-0000-0000-000000000002",
                ),
            ]
        )
        sut = ListSessions(repo)
        result = await sut.execute()
        assert len(result) == 2

    async def test_filters_by_symbol(self) -> None:
        repo = FakeSessionRepo(
            [
                _s(
                    "BTCUSDT",
                    datetime(2026, 1, 1, tzinfo=UTC),
                    "00000000-0000-0000-0000-000000000001",
                ),
                _s(
                    "ETHUSDT",
                    datetime(2026, 1, 2, tzinfo=UTC),
                    "00000000-0000-0000-0000-000000000002",
                ),
            ]
        )
        sut = ListSessions(repo)
        result = await sut.execute(symbol="BTCUSDT")
        assert [s.symbol for s in result] == ["BTCUSDT"]

    async def test_returns_empty_when_none_match(self) -> None:
        sut = ListSessions(FakeSessionRepo())
        result = await sut.execute(symbol="XRPUSDT")
        assert result == []
