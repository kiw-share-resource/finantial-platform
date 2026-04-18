"""Per-symbol footprint bucket-size resolution.

A "bucket" is one horizontal row of the footprint chart — every trade whose
price floors into that row has its buy/sell volume aggregated there.
Bucket size is derived from the exchange's published tick size multiplied
by `DEFAULT_TICK_MULTIPLIER` (so BTC's $0.10 tick yields a $10 bucket, etc.).

Symbols without a tick size, or whose tick size is unparseable, fall back
to `DEFAULT_BUCKET_SIZE`.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation

DEFAULT_TICK_MULTIPLIER: int = 100
DEFAULT_BUCKET_SIZE: Decimal = Decimal("10")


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
