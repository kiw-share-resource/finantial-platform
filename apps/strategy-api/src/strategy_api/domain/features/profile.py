"""Volume-profile features: Point of Control, Value Area, Stacked Imbalance.

All operate on a list of FPLevel from one footprint candle (sorted internally
by price).
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal

from strategy_api.domain.candles import FPLevel


def _total(lv: FPLevel) -> Decimal:
    return lv.buy_vol + lv.sell_vol


def poc(levels: Sequence[FPLevel]) -> Decimal | None:
    """Price of the level with maximum total volume. None if empty. Ties → lowest price."""
    if not levels:
        return None
    best: FPLevel | None = None
    best_total = Decimal("-1")
    # iterate in price-ascending order so ties resolve to the lowest price
    for lv in sorted(levels, key=lambda x: x.price):
        t = _total(lv)
        if t > best_total:
            best = lv
            best_total = t
    return best.price if best is not None else None


def value_area(
    levels: Sequence[FPLevel], coverage: Decimal = Decimal("0.7")
) -> tuple[Decimal, Decimal] | None:
    """VAL (low) and VAH (high) — the contiguous price range containing
    `coverage` fraction (default 70%) of the total volume, grown outward
    from the PoC.

    Tie-break when both neighbors have equal volume: expand downward.
    """
    if not levels:
        return None
    sorted_levels = sorted(levels, key=lambda x: x.price)
    n = len(sorted_levels)
    totals = [_total(lv) for lv in sorted_levels]
    grand = sum(totals, Decimal("0"))
    if grand <= 0:
        # degenerate: no volume — return PoC..PoC bounds
        return sorted_levels[0].price, sorted_levels[-1].price
    target = grand * coverage

    # find PoC index (lowest price among ties)
    poc_idx = 0
    best = totals[0]
    for i in range(1, n):
        if totals[i] > best:
            best = totals[i]
            poc_idx = i

    lo, hi = poc_idx, poc_idx
    cum = totals[poc_idx]
    while cum < target and (lo > 0 or hi < n - 1):
        down = totals[lo - 1] if lo > 0 else Decimal("-1")
        up = totals[hi + 1] if hi < n - 1 else Decimal("-1")
        if down < 0 and up < 0:
            break
        if down >= up:  # ties expand downward
            lo -= 1
            cum += down
        else:
            hi += 1
            cum += up
    return sorted_levels[lo].price, sorted_levels[hi].price


def stacked_imbalance_len(
    levels: Sequence[FPLevel], min_ratio: Decimal = Decimal("3")
) -> int:
    """Longest contiguous run of price levels where one side ≥ min_ratio × the other.

    Returns the max over ask-dominant runs and bid-dominant runs. A single level
    with zero on one side (and positive on the other) counts as dominant (treated
    as infinite ratio).
    """
    if not levels:
        return 0

    def dominant(lv: FPLevel) -> str:
        """Return 'ask' if buy_vol dominates, 'bid' if sell_vol dominates, '' otherwise."""
        b, s = lv.buy_vol, lv.sell_vol
        if s == 0 and b > 0:
            return "ask"
        if b == 0 and s > 0:
            return "bid"
        if s > 0 and b / s >= min_ratio:
            return "ask"
        if b > 0 and s / b >= min_ratio:
            return "bid"
        return ""

    sorted_levels = sorted(levels, key=lambda x: x.price)
    best = 0
    run = 0
    current: str = ""
    for lv in sorted_levels:
        d = dominant(lv)
        if d and d == current:
            run += 1
        elif d:
            current = d
            run = 1
        else:
            current = ""
            run = 0
        if run > best:
            best = run
    return best
