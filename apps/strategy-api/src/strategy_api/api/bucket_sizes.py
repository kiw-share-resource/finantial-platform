"""Per-symbol footprint bucket-size resolution.

A "bucket" is one horizontal row of the footprint chart — every trade whose
price floors into that row has its buy/sell volume aggregated there.
Bucket size is derived from the exchange's published tick size multiplied
by `DEFAULT_TICK_MULTIPLIER` (so BTC's $0.10 tick yields a $10 bucket, etc.).

Symbols without a tick size, or whose tick size is unparseable, fall back
to `DEFAULT_BUCKET_SIZE`.
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal, InvalidOperation
from typing import Any

DEFAULT_TICK_MULTIPLIER: int = 20
DEFAULT_BUCKET_SIZE: Decimal = Decimal("10")
DEFAULT_TARGET_ROWS: int = 10


def compute_bucket_from_klines(
    klines: Sequence[Sequence[Any]],
    tick_size: Decimal,
    target_rows: int = DEFAULT_TARGET_ROWS,
) -> Decimal | None:
    """Derive a bucket size from recent 1m OHLC klines.

    Klines are Binance's raw rows: [open_ms, open, high, low, close, ...].
    We compute the mean per-candle high–low range across `klines` and
    divide by `target_rows`, then round DOWN to the nearest positive
    multiple of `tick_size`.

    Returns None when `klines` is empty or the math degenerates (zero
    range) — caller falls back to the tick × multiplier default.
    """
    if not klines or tick_size <= 0 or target_rows <= 0:
        return None
    total = Decimal("0")
    n = 0
    for row in klines:
        try:
            high = Decimal(str(row[2]))
            low = Decimal(str(row[3]))
        except (InvalidOperation, IndexError, TypeError):
            continue
        rng = high - low
        if rng > 0:
            total += rng
            n += 1
    if n == 0:
        return None
    avg_range = total / n
    raw = avg_range / target_rows
    ticks = int(raw / tick_size)
    if ticks < 1:
        ticks = 1
    return tick_size * ticks


def resolve_bucket_sizes(
    symbols: list[str],
    tick_sizes: dict[str, str],
    multiplier: int = DEFAULT_TICK_MULTIPLIER,
) -> dict[str, Decimal]:
    """Return {symbol: bucket_size} with unknowns mapped to DEFAULT_BUCKET_SIZE."""
    if multiplier <= 0:
        raise ValueError(f"multiplier must be positive, got {multiplier}")
    out: dict[str, Decimal] = {}
    for sym in symbols:
        raw = tick_sizes.get(sym)
        if raw is None:
            out[sym] = DEFAULT_BUCKET_SIZE
            continue
        try:
            tick = Decimal(raw)
        except InvalidOperation:
            out[sym] = DEFAULT_BUCKET_SIZE
            continue
        out[sym] = tick * multiplier
    return out
