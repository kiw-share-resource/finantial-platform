"""Pure function: apply a single depth event to an order book."""

from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent
from strategy_api.domain.types import Side


class StaleEventError(Exception):
    """Event's update_id is ≤ the book's last_update_id."""


class GapError(Exception):
    """Event's update_id skipped one or more update_ids (would corrupt state)."""


def apply_event(book: OrderBook, event: DepthEvent) -> None:
    """Mutate `book` in place with `event`. Raises on stale or gapped events.

    A book with `last_update_id == -1` (freshly constructed, no snapshot) accepts
    any event as its first update.
    """
    if book.last_update_id != -1:
        if event.update_id <= book.last_update_id:
            raise StaleEventError(
                f"event update_id={event.update_id} <= book last_update_id={book.last_update_id}"
            )
        if event.update_id > book.last_update_id + 1:
            raise GapError(
                f"event update_id={event.update_id} skips book last_update_id={book.last_update_id}"
            )

    side_dict = book.bids if event.side == Side.BID else book.asks
    if event.quantity == 0:
        side_dict.pop(event.price, None)
    else:
        side_dict[event.price] = event.quantity
    book.last_update_id = event.update_id
