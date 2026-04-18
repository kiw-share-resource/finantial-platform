# tests/unit/domain/test_sessions.py
from datetime import UTC, datetime
from uuid import UUID

import pytest

from strategy_api.domain.sessions import RecordingSession, SessionStatus


class TestRecordingSession:
    def test_construction(self) -> None:
        sid = UUID("12345678-1234-5678-1234-567812345678")
        started = datetime(2026, 4, 18, 12, 0, 0, tzinfo=UTC)
        s = RecordingSession(
            id=sid,
            symbol="BTCUSDT",
            exchange="binance-futures",
            started_at=started,
            ended_at=None,
            status=SessionStatus.ACTIVE,
            event_count=0,
            storage_prefix="binance/BTCUSDT/2026-04-18",
        )
        assert s.id == sid
        assert s.status == SessionStatus.ACTIVE

    def test_is_frozen(self) -> None:
        s = RecordingSession(
            id=UUID("00000000-0000-0000-0000-000000000000"),
            symbol="X",
            exchange="y",
            started_at=datetime(2026, 1, 1, tzinfo=UTC),
            ended_at=None,
            status=SessionStatus.ACTIVE,
            event_count=0,
            storage_prefix="",
        )
        with pytest.raises(AttributeError):
            s.status = SessionStatus.CLOSED  # type: ignore[misc]
