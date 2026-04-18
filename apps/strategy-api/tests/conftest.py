"""Shared test fixtures."""

import json
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Side

FIXTURES = Path(__file__).parent / "fakes" / "fixtures"


@pytest.fixture
def btc_snapshot() -> Snapshot:
    data = json.loads((FIXTURES / "snapshot_btc.json").read_text())
    return Snapshot(
        timestamp_ns=data["timestamp_ns"],
        symbol=data["symbol"],
        last_update_id=data["last_update_id"],
        bids=[(Decimal(p), Decimal(q)) for p, q in data["bids"]],
        asks=[(Decimal(p), Decimal(q)) for p, q in data["asks"]],
    )


@pytest.fixture
def btc_events() -> list[DepthEvent]:
    events: list[DepthEvent] = []
    for line in (FIXTURES / "events_btc.jsonl").read_text().splitlines():
        d = json.loads(line)
        events.append(
            DepthEvent(
                timestamp_ns=d["timestamp_ns"],
                symbol=d["symbol"],
                update_id=d["update_id"],
                side=Side(d["side"]),
                price=Decimal(d["price"]),
                quantity=Decimal(d["quantity"]),
            )
        )
    return events
