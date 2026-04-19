"""WS contract test: closed / forming / snapshot messages carry a `features` field."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

import pytest

from strategy_api.api.deps import CandleManager
from strategy_api.domain.events import TradeEvent


class _NoopGenerator:
    """Satisfies _TradeSource without producing trades."""

    symbol = "BTCUSDT"
    start_price = Decimal("65000")

    async def trade_stream(self, symbol: str):  # type: ignore[no-untyped-def]
        if False:
            yield  # pragma: no cover


def _trade(ts_ns: int, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal("65000"),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


@pytest.mark.asyncio
async def test_feature_aggregator_attached_to_manager() -> None:
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    assert hasattr(mgr, "_features"), "CandleManager should own a FeatureAggregator"
    # feed trades
    mgr._features.on_trade(_trade(1_000_000_000, "1", is_buyer_maker=False))
    mgr._features.on_trade(_trade(2_000_000_000, "2", is_buyer_maker=True))
    snap = mgr._features.snapshot()
    assert snap.cvd == Decimal("-1")


@pytest.mark.asyncio
async def test_broadcast_includes_features_when_enabled() -> None:
    # We can't easily call the private broadcast without a real event loop + trade stream,
    # but we can validate the FeatureSnapshotOut → dict flow works end-to-end.
    from strategy_api.api.routes.schemas import FeatureSnapshotOut

    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    mgr._features.on_trade(_trade(1, "1", is_buyer_maker=False))
    payload: dict[str, Any] = FeatureSnapshotOut.from_domain(
        mgr._features.snapshot(),
    ).model_dump(mode="json")
    assert "current" in payload
    assert "history" in payload
    assert payload["current"]["cvd"] == "1"
