"""Recording session entity. Pure dataclass — no behavior.

This shape becomes the contract for the Prisma `RecordingSession` model added in Phase 4.
"""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from strategy_api.domain.types import Symbol


class SessionStatus(StrEnum):
    ACTIVE = "active"
    CLOSED = "closed"
    GAP_RECOVERED = "gap_recovered"


@dataclass(frozen=True)
class RecordingSession:
    id: UUID
    symbol: Symbol
    exchange: str
    started_at: datetime
    ended_at: datetime | None
    status: SessionStatus
    event_count: int
    storage_prefix: str
