"""RecordSession orchestration tests against fakes.

Six subtests cover the orchestration invariants:
1. creates_session_on_start — a session row is created on `run()` entry.
2. flushes_buffered_events_on_interval — events buffer then flush every N seconds.
3. closes_session_with_event_count_on_shutdown — graceful cancel closes the session.
4. handles_graceful_sigterm_drain — cancellation flushes the final buffer.
5. on_gap_error_reopens_snapshot_and_creates_new_session_with_status_gap_recovered.
6. on_stream_disconnect_reconnects_with_backoff.
"""

import asyncio
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from strategy_api.application.record_session import RecordSession
from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.sessions import SessionStatus
from strategy_api.domain.types import Side
from tests.fakes.fake_exchange import FakeExchange
from tests.fakes.fake_session_repo import FakeSessionRepo
from tests.fakes.in_memory_book_store import InMemoryBookStore


def _snap(ts_ns: int = 0, last_id: int = 1000) -> Snapshot:
    return Snapshot(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        last_update_id=last_id,
        bids=[(Decimal("65000"), Decimal("1"))],
        asks=[(Decimal("65001"), Decimal("1"))],
    )


def _ev(update_id: int, ts_ns: int = 0) -> DepthEvent:
    return DepthEvent(
        timestamp_ns=ts_ns or update_id,
        symbol="BTCUSDT",
        update_id=update_id,
        side=Side.BID,
        price=Decimal("65000"),
        quantity=Decimal("1"),
    )


class TestRecordSession:
    async def test_creates_session_on_start(self) -> None:
        exchange = FakeExchange(snapshots={"BTCUSDT": _snap()})
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=0.05,
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.01)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        all_sessions = await sessions.list()
        assert len(all_sessions) == 1
        assert all_sessions[0].symbol == "BTCUSDT"
        assert all_sessions[0].status in (SessionStatus.ACTIVE, SessionStatus.CLOSED)

    async def test_flushes_buffered_events_on_interval(self) -> None:
        events = [_ev(1001), _ev(1002), _ev(1003)]
        exchange = FakeExchange(
            snapshots={"BTCUSDT": _snap()},
            depth_events={"BTCUSDT": events},
        )
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=0.05,
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.2)  # at least 3 flush intervals
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        # At least one batch of events was written (possibly empty final batch too).
        assert any(batch for batch in store.written_events)
        total_written = sum(len(batch) for batch in store.written_events)
        assert total_written == len(events)

    async def test_closes_session_with_event_count_on_shutdown(self) -> None:
        events = [_ev(1001), _ev(1002)]
        exchange = FakeExchange(
            snapshots={"BTCUSDT": _snap()},
            depth_events={"BTCUSDT": events},
        )
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=0.05,
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.15)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        listed = await sessions.list()
        assert len(listed) == 1
        s = listed[0]
        assert s.ended_at is not None
        assert s.event_count == len(events)
        assert s.status == SessionStatus.CLOSED

    async def test_handles_graceful_sigterm_drain(self) -> None:
        """Cancellation mid-buffer must still persist the final buffered events."""
        events = [_ev(1001), _ev(1002), _ev(1003)]
        exchange = FakeExchange(
            snapshots={"BTCUSDT": _snap()},
            depth_events={"BTCUSDT": events},
        )
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=10.0,  # long interval — only the drain-on-cancel flush happens
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.05)  # allow a few events to enqueue
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        total = sum(len(b) for b in store.written_events)
        assert total >= 1  # drain flush wrote at least one batch

    async def test_on_gap_error_creates_new_session_with_status_gap_recovered(self) -> None:
        events = [_ev(1001), _ev(1002), _ev(1003), _ev(1004)]
        exchange = FakeExchange(
            snapshots={"BTCUSDT": _snap()},
            depth_events={"BTCUSDT": events},
        )
        exchange.inject_gap_after = 2  # after 2 events, emit +2 update_id jump
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=0.05,
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.3)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        listed = await sessions.list()
        assert len(listed) >= 2
        statuses = {s.status for s in listed}
        assert SessionStatus.GAP_RECOVERED in statuses
        assert exchange.snapshot_calls >= 2  # original + gap re-snapshot

    async def test_on_stream_disconnect_reconnects_with_backoff(self) -> None:
        events = [_ev(1001), _ev(1002)]
        exchange = FakeExchange(
            snapshots={"BTCUSDT": _snap()},
            depth_events={"BTCUSDT": events},
        )
        exchange.disconnect_after = 1
        store = InMemoryBookStore()
        sessions = FakeSessionRepo()
        sut = RecordSession(
            exchange=exchange,
            store=store,
            sessions=sessions,
            clock=lambda: datetime(2026, 4, 18, 12, 0, tzinfo=UTC),
            flush_interval_s=0.05,
            reconnect_delays_s=[0.01, 0.02],  # short for test speed
        )

        task = asyncio.create_task(sut.run("BTCUSDT"))
        await asyncio.sleep(0.2)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        # Reconnect caused at least one additional snapshot call.
        assert exchange.snapshot_calls >= 2
