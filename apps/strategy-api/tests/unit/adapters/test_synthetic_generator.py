"""Unit tests for SyntheticTradeGenerator."""

from decimal import Decimal

import pytest

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.domain.events import TradeEvent


@pytest.mark.asyncio
async def test_generator_yields_trade_events() -> None:
    gen = SyntheticTradeGenerator(
        "BTCUSDT", seed=42, tick_interval_s=0.0, start_price=Decimal("65000")
    )
    trades: list[TradeEvent] = []
    async for trade in gen.trade_stream("BTCUSDT"):
        trades.append(trade)
        if len(trades) >= 5:
            break

    assert len(trades) == 5
    for t in trades:
        assert isinstance(t, TradeEvent)
        assert t.symbol == "BTCUSDT"
        assert t.quantity > Decimal("0")
        assert Decimal("1") <= t.price <= Decimal("1000000")


@pytest.mark.asyncio
async def test_generator_is_deterministic_with_same_seed() -> None:
    gen_a = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)
    gen_b = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)

    async def first_n(g: SyntheticTradeGenerator, n: int) -> list[TradeEvent]:
        out: list[TradeEvent] = []
        async for t in g.trade_stream("BTCUSDT"):
            out.append(t)
            if len(out) >= n:
                break
        return out

    a = await first_n(gen_a, 10)
    b = await first_n(gen_b, 10)
    assert [t.price for t in a] == [t.price for t in b]
    assert [t.quantity for t in a] == [t.quantity for t in b]
    assert [t.is_buyer_maker for t in a] == [t.is_buyer_maker for t in b]


@pytest.mark.asyncio
async def test_generator_price_stays_in_bounds() -> None:
    # Run many iterations; price must stay in [1, 1_000_000]
    gen = SyntheticTradeGenerator(
        "BTCUSDT", seed=99, tick_interval_s=0.0, start_price=Decimal("65000")
    )
    count = 0
    async for trade in gen.trade_stream("BTCUSDT"):
        assert Decimal("1") <= trade.price <= Decimal("1000000")
        count += 1
        if count >= 500:
            break
    assert count == 500


@pytest.mark.asyncio
async def test_generator_trade_ids_strictly_increasing() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", seed=7, tick_interval_s=0.0)
    trade_ids: list[int] = []
    async for t in gen.trade_stream("BTCUSDT"):
        trade_ids.append(t.trade_id)
        if len(trade_ids) >= 20:
            break
    assert trade_ids == sorted(trade_ids)
    assert len(set(trade_ids)) == 20


@pytest.mark.asyncio
async def test_is_buyer_maker_distribution_roughly_balanced() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)
    makers: list[bool] = []
    async for t in gen.trade_stream("BTCUSDT"):
        makers.append(t.is_buyer_maker)
        if len(makers) >= 1000:
            break
    true_fraction = sum(makers) / len(makers)
    assert 0.4 < true_fraction < 0.6


def test_generator_has_exchange_adapter_name() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT")
    assert gen.name == "synthetic"
