"""Pure function: aggregate a list of TradeEvents into one FPCandle.

No I/O, no time source, no side effects — purely functional. Phase 4a uses it
from a single CandleManager; future phases can reuse it for back-testing.
"""

from collections import defaultdict
from datetime import UTC, datetime, timedelta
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
    buy_count_by_bucket: dict[Decimal, int] = defaultdict(int)
    sell_count_by_bucket: dict[Decimal, int] = defaultdict(int)
    for trade in trades:
        bucket = (trade.price // bucket_size) * bucket_size
        if trade.is_buyer_maker:
            sell_by_bucket[bucket] += trade.quantity
            sell_count_by_bucket[bucket] += 1
        else:
            buy_by_bucket[bucket] += trade.quantity
            buy_count_by_bucket[bucket] += 1

    bucket_keys = sorted(set(buy_by_bucket) | set(sell_by_bucket))
    levels = [
        FPLevel(
            price=price,
            buy_vol=buy_by_bucket[price],
            sell_vol=sell_by_bucket[price],
            buy_count=buy_count_by_bucket[price],
            sell_count=sell_count_by_bucket[price],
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


def aggregate_minute_by_minute(
    trades: list[TradeEvent],
    bucket_size: Decimal,
) -> list[FPCandle]:
    """Group trades by minute and run `aggregate` on each non-empty minute.

    Empty minutes between active ones are skipped — consumers that need a
    dense timeline can fill gaps themselves.
    """
    if not trades:
        return []
    by_minute: dict[int, list[TradeEvent]] = defaultdict(list)
    for t in trades:
        minute_ms = t.timestamp_ns // (60 * 1_000_000_000)
        by_minute[minute_ms].append(t)
    out: list[FPCandle] = []
    last_price = trades[0].price
    for minute_ms in sorted(by_minute):
        start = datetime.fromtimestamp(minute_ms * 60, tz=UTC)  # minute_ms is whole minutes
        end = start + timedelta(minutes=1)
        candle = aggregate(by_minute[minute_ms], start, end, bucket_size, last_price)
        out.append(candle)
        if by_minute[minute_ms]:
            last_price = by_minute[minute_ms][-1].price
    return out


def upsample(candles_1m: list[FPCandle], target_minutes: int) -> list[FPCandle]:
    """Combine N consecutive 1m candles into `target_minutes` candles.

    Levels are unioned (buy_vol/sell_vol summed per price). OHLC taken from
    open of first / close of last / min(low) / max(high). total_volume and
    delta summed. Partial trailing buckets are preserved.
    """
    if target_minutes <= 1 or not candles_1m:
        return list(candles_1m)
    out: list[FPCandle] = []
    for i in range(0, len(candles_1m), target_minutes):
        chunk = candles_1m[i : i + target_minutes]
        levels: dict[Decimal, dict[str, Decimal | int]] = {}
        for c in chunk:
            for lv in c.levels:
                slot = levels.setdefault(
                    lv.price,
                    {"buy_vol": Decimal("0"), "sell_vol": Decimal("0"), "buy_count": 0, "sell_count": 0},
                )
                slot["buy_vol"] += lv.buy_vol  # type: ignore[operator]
                slot["sell_vol"] += lv.sell_vol  # type: ignore[operator]
                slot["buy_count"] = int(slot["buy_count"]) + lv.buy_count
                slot["sell_count"] = int(slot["sell_count"]) + lv.sell_count
        merged = [
            FPLevel(
                price=p,
                buy_vol=v["buy_vol"],  # type: ignore[arg-type]
                sell_vol=v["sell_vol"],  # type: ignore[arg-type]
                buy_count=int(v["buy_count"]),
                sell_count=int(v["sell_count"]),
            )
            for p, v in sorted(levels.items())
        ]
        out.append(
            FPCandle(
                open_time=chunk[0].open_time,
                close_time=chunk[-1].close_time,
                open=chunk[0].open,
                high=max(c.high for c in chunk),
                low=min(c.low for c in chunk),
                close=chunk[-1].close,
                total_volume=sum((c.total_volume for c in chunk), Decimal("0")),
                delta=sum((c.delta for c in chunk), Decimal("0")),
                levels=merged,
                is_closed=all(c.is_closed for c in chunk),
            )
        )
    return out
