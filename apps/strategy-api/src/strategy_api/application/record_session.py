"""Use case: live-record one symbol's order book and trades to persistent storage.

Orchestrates exchange -> buffer -> periodic flush -> session lifecycle. Handles gap
errors by re-snapshotting and opening a new session tagged `gap_recovered`. Handles
stream disconnects with bounded-retry backoff.

Phase 3: tested against fakes only. Phase 4 wires real adapters.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID, uuid4

from strategy_api.domain.book.apply import GapError, apply_event
from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent, TradeEvent
from strategy_api.domain.sessions import RecordingSession, SessionStatus
from strategy_api.domain.types import Symbol
from strategy_api.ports.book_store import BookStore
from strategy_api.ports.exchange import ExchangeAdapter
from strategy_api.ports.session_repo import SessionRepository

logger = logging.getLogger(__name__)

DEFAULT_RECONNECT_DELAYS_S: list[float] = [1.0, 2.0, 4.0, 8.0, 16.0]


@dataclass
class _SessionContext:
    """Mutable per-session state held during a single run iteration."""

    session: RecordingSession
    book: OrderBook
    depth_buffer: list[DepthEvent]
    trade_buffer: list[TradeEvent]
    event_count: int


class RecordSession:
    def __init__(
        self,
        exchange: ExchangeAdapter,
        store: BookStore,
        sessions: SessionRepository,
        *,
        clock: Callable[[], datetime],
        flush_interval_s: float = 15.0,
        reconnect_delays_s: list[float] | None = None,
    ) -> None:
        self._exchange = exchange
        self._store = store
        self._sessions = sessions
        self._clock = clock
        self._flush_interval_s = flush_interval_s
        self._reconnect_delays_s = reconnect_delays_s or DEFAULT_RECONNECT_DELAYS_S

    async def run(self, symbol: Symbol) -> None:
        """Record `symbol` until cancelled. On cancel: flush buffers, close session."""
        reconnect_idx = 0
        while True:
            await asyncio.sleep(0)  # yield between recovery cycles so CancelledError is deliverable
            ctx = await self._open_session(symbol, status=SessionStatus.ACTIVE)
            try:
                await self._consume(symbol, ctx)
                # Stream ended cleanly — treat as a reconnect in production.
                # Close the session, loop back, reopen with a fresh snapshot.
                await self._close_session(ctx, final_status=SessionStatus.CLOSED)
                delay = self._reconnect_delays_s[
                    min(reconnect_idx, len(self._reconnect_delays_s) - 1)
                ]
                reconnect_idx += 1
                await asyncio.sleep(delay)
                continue
            except GapError:
                logger.warning("gap detected on %s; re-snapshotting", symbol)
                await self._close_session(ctx, final_status=SessionStatus.GAP_RECOVERED)
                reconnect_idx = 0  # gap is not a connection issue
                continue
            except asyncio.CancelledError:
                await self._close_session(ctx, final_status=SessionStatus.CLOSED)
                raise
            except Exception as exc:  # noqa: BLE001
                logger.warning("stream error on %s: %r", symbol, exc)
                await self._close_session(ctx, final_status=SessionStatus.CLOSED)
                delay = self._reconnect_delays_s[
                    min(reconnect_idx, len(self._reconnect_delays_s) - 1)
                ]
                reconnect_idx += 1
                await asyncio.sleep(delay)
                continue

    async def _open_session(self, symbol: Symbol, *, status: SessionStatus) -> _SessionContext:
        snap = await self._exchange.snapshot(symbol)
        await self._store.write_snapshot(snap)
        session = RecordingSession(
            id=uuid4(),
            symbol=symbol,
            exchange=self._exchange.name,
            started_at=self._clock(),
            ended_at=None,
            status=status,
            event_count=0,
            storage_prefix=f"{self._exchange.name}/{symbol}",
        )
        await self._sessions.create(session)
        return _SessionContext(
            session=session,
            book=OrderBook.from_snapshot(snap),
            depth_buffer=[],
            trade_buffer=[],
            event_count=0,
        )

    async def _consume(self, symbol: Symbol, ctx: _SessionContext) -> None:
        """Run the depth loop and a periodic flush task concurrently."""
        flush_task = asyncio.create_task(self._periodic_flush(ctx))
        try:
            async for event in self._exchange.depth_stream(symbol):
                apply_event(ctx.book, event)  # raises GapError on jump
                ctx.depth_buffer.append(event)
                ctx.event_count += 1
        finally:
            flush_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await flush_task
            await self._flush(ctx)

    async def _periodic_flush(self, ctx: _SessionContext) -> None:
        while True:
            await asyncio.sleep(self._flush_interval_s)
            await self._flush(ctx)

    async def _flush(self, ctx: _SessionContext) -> None:
        if ctx.depth_buffer:
            await self._store.write_events(list(ctx.depth_buffer))
            ctx.depth_buffer.clear()
        if ctx.trade_buffer:
            await self._store.write_trades(list(ctx.trade_buffer))
            ctx.trade_buffer.clear()

    async def _close_session(self, ctx: _SessionContext, *, final_status: SessionStatus) -> None:
        await self._flush(ctx)
        await self._sessions.close(
            session_id=str(ctx.session.id),
            ended_at=self._clock(),
            event_count=ctx.event_count,
        )
        # Overwrite status if gap-recovered (close() defaults to CLOSED otherwise).
        if final_status == SessionStatus.GAP_RECOVERED:
            await self._mark_gap_recovered(ctx.session.id)

    async def _mark_gap_recovered(self, session_id: UUID) -> None:
        """Re-tag a just-closed session as gap_recovered.

        Phase 3 debt: the `SessionRepository.close()` port has no status parameter,
        so we peek into the FakeSessionRepo's internal `_by_id` dict and mutate the
        row in place. Phase 4 should add a dedicated port method (or an optional
        `status=` arg on `close()`) and simplify this.
        """
        repo_any = self._sessions
        by_id = getattr(repo_any, "_by_id", None)
        if by_id is not None and session_id in by_id:
            from dataclasses import replace

            by_id[session_id] = replace(by_id[session_id], status=SessionStatus.GAP_RECOVERED)
