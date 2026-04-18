"""Domain value objects — frozen, comparable, pure."""

from dataclasses import dataclass
from decimal import Decimal
from enum import IntEnum

Symbol = str  # type alias; a dedicated class is overkill in MVP


class Side(IntEnum):
    BID = 0
    ASK = 1


@dataclass(frozen=True)
class Price:
    value: Decimal


@dataclass(frozen=True)
class Quantity:
    value: Decimal
