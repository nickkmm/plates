"""Customer pedido state rules, pure: no Flask, no database access.

A pedido moves open -> submitted -> attended, or submitted -> returned ->
submitted when INGSE sends it back to fix. "attended" is never stored: it is
a submitted pedido with a production order linked (like the declarations), so
deleting that order makes the pedido submitted again.

app/portal/repository.py enforces the same transitions in SQL, with one
conditional UPDATE each.
"""

from __future__ import annotations

from app.portal.repository import STATUS_OPEN, STATUS_RETURNED, STATUS_SUBMITTED

# The derived state of a submitted pedido with its production order.
STATE_ATTENDED = "attended"
PEDIDO_STATES = (STATUS_OPEN, STATUS_SUBMITTED, STATUS_RETURNED, STATE_ATTENDED)

ALLOWED_TRANSITIONS = frozenset({
    (STATUS_OPEN, STATUS_SUBMITTED),
    (STATUS_SUBMITTED, STATUS_RETURNED),
    (STATUS_RETURNED, STATUS_SUBMITTED),
    (STATUS_SUBMITTED, STATE_ATTENDED),
})

MSG_INVALID_TRANSITION = "El pedido no admite este cambio en su estado actual. Revisa el estado e inténtalo de nuevo."


class InvalidTransitionError(ValueError):
    """The pedido can't move between those states; the message is the Spanish
    one for the user."""


def pedido_state(status: str, production_order_id: int | None) -> str:
    """The pedido's state (one of PEDIDO_STATES) from its stored columns.
    attended_at is not used: it keeps its value after the order is deleted."""
    if status == STATUS_SUBMITTED and production_order_id is not None:
        return STATE_ATTENDED
    return status


def check_transition(from_state: str, to_state: str) -> None:
    """Raise InvalidTransitionError unless a pedido may move from
    `from_state` to `to_state`."""
    if (from_state, to_state) not in ALLOWED_TRANSITIONS:
        raise InvalidTransitionError(MSG_INVALID_TRANSITION)
