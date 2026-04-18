from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

import pytest

from strategy_api.application.book_at_time import BookAtTime, NoDataError
from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.sessions import RecordingSession, SessionStatus
from tests.fakes.fake_session_repo import FakeSessionRepo
from tests.fakes.in_memory_book_store import InMemoryBookStore


def _session(start_ns: int, end_ns: int | None = None) -> RecordingSession:
    return RecordingSession(
        id=UUID("00000000-0000-0000-0000-000000000001"),
        symbol="BTCUSDT",
        exchange="binance-futures",
        started_at=datetime.fromtimestamp(start_ns / 1e9, tz=UTC),
        ended_at=None if end_ns is None else datetime.fromtimestamp(end_ns / 1e9, tz=UTC),
        status=SessionStatus.ACTIVE,
        event_count=0,
        storage_prefix="",
    )


class TestBookAtTime:
    async def test_raises_when_no_session_covers_ts(self) -> None:
        sut = BookAtTime(store=InMemoryBookStore(), sessions=FakeSessionRepo())
        with pytest.raises(NoDataError):
            await sut.execute("BTCUSDT", datetime(2026, 4, 18, 12, 0, tzinfo=UTC))

    async def test_reconstructs_book_at_given_ts(
        self, btc_snapshot: Snapshot, btc_events: list[DepthEvent]
    ) -> None:
        ts = datetime.fromtimestamp(btc_events[2].timestamp_ns / 1e9, tz=UTC)
        store = InMemoryBookStore(
            snapshots={"BTCUSDT": [btc_snapshot]},
            events={"BTCUSDT": btc_events},
        )
        sessions = FakeSessionRepo([_session(start_ns=btc_snapshot.timestamp_ns)])
        sut = BookAtTime(store=store, sessions=sessions)

        book = await sut.execute("BTCUSDT", ts)

        # After events 1001, 1002, 1003: bid added @ 64998, ask added @ 65002.50,
        # ask @ 65000 removed (but 65000 wasn't an ask in snapshot — it was only in
        # the fixture as a zero-qty-removal noop). Snapshot asks start at 65001.
        assert book.last_update_id == 1003
        # new bid level from event 1001
        assert book.bids[Decimal("64998.00")] == Decimal("0.5")
        # new ask level from event 1002
        assert book.asks[Decimal("65002.50")] == Decimal("1.0")
        # snapshot bid still present (no event touched it)
        assert book.bids[Decimal("65000.00")] == Decimal("1.5")

    async def test_stops_applying_events_past_cutoff(
        self, btc_snapshot: Snapshot, btc_events: list[DepthEvent]
    ) -> None:
        # cutoff between event 1001 and 1002
        ts = datetime.fromtimestamp(btc_events[0].timestamp_ns / 1e9 + 0.05, tz=UTC)
        store = InMemoryBookStore(
            snapshots={"BTCUSDT": [btc_snapshot]},
            events={"BTCUSDT": btc_events},
        )
        sessions = FakeSessionRepo([_session(start_ns=btc_snapshot.timestamp_ns)])
        sut = BookAtTime(store=store, sessions=sessions)

        book = await sut.execute("BTCUSDT", ts)
        assert book.last_update_id == 1001
