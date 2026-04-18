"""Pure function: aggregate a list of TradeEvents into one FPCandle.

No I/O, no time source, no side effects — purely functional. Phase 4a uses it
from a single CandleManager; future phases can reuse it for back-testing.
"""

from collections import defaultdict
from datetime import datetime
from decimal import Decimal

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent


def aggregate(
    trades: list[TradeEvent],
    open_time: datetime,
    close_time: datetime,
    bucket_size: Decimal = Decimal("10"),
    last_known_price: Decimal = Decimal("0"),
) -> FPCandle:
    """Aggregate trades into a closed footprint candle.

    Empty `trades` → zero-volume candle with OHLC = `last_known_price`.
    """
    if not trades:
        return FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=last_known_price,
            high=last_known_price,
            low=last_known_price,
            close=last_known_price,
            total_volume=Decimal("0"),
            delta=Decimal("0"),
            levels=[],
            is_closed=True,
        )

    open_price = trades[0].price
    close_price = trades[-1].price
    high = max(t.price for t in trades)
    low = min(t.price for t in trades)
    total_volume = sum((t.quantity for t in trades), Decimal("0"))

    buy_by_bucket: dict[Decimal, Decimal] = defaultdict(lambda: Decimal("0"))
    sell_by_bucket: dict[Decimal, Decimal] = defaultdict(lambda: Decimal("0"))
    for trade in trades:
        bucket = (trade.price // bucket_size) * bucket_size
        if trade.is_buyer_maker:
            sell_by_bucket[bucket] += trade.quantity
        else:
            buy_by_bucket[bucket] += trade.quantity

    bucket_keys = sorted(set(buy_by_bucket) | set(sell_by_bucket))
    levels = [
        FPLevel(
            price=price,
            buy_vol=buy_by_bucket[price],
            sell_vol=sell_by_bucket[price],
        )
        for price in bucket_keys
    ]
    delta = sum((lv.buy_vol - lv.sell_vol for lv in levels), Decimal("0"))

    return FPCandle(
        open_time=open_time,
        close_time=close_time,
        open=open_price,
        high=high,
        low=low,
        close=close_price,
        total_volume=total_volume,
        delta=delta,
        levels=levels,
        is_closed=True,
    )
