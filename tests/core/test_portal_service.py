"""Tests for app.portal.service -- pure, no database."""

from __future__ import annotations

from itertools import product

import pytest

from app.portal import service

_ALLOWED = {
    ("open", "submitted"),
    ("submitted", "returned"),
    ("returned", "submitted"),
    ("submitted", "attended"),
}


class TestPedidoState:
    @pytest.mark.parametrize(("status", "order_id", "state"), [
        ("open", None, "open"),
        ("submitted", None, "submitted"),
        ("returned", None, "returned"),
        ("submitted", 7, "attended"),
    ])
    def test_state_from_status_and_order(self, status, order_id, state):
        assert service.pedido_state(status, order_id) == state


class TestCheckTransition:
    def test_there_are_four_states(self):
        assert service.PEDIDO_STATES == ("open", "submitted", "returned", "attended")

    @pytest.mark.parametrize(
        ("from_state", "to_state"), list(product(("open", "submitted", "returned", "attended"), repeat=2)),
    )
    def test_every_pair(self, from_state, to_state):
        if (from_state, to_state) in _ALLOWED:
            service.check_transition(from_state, to_state)
            return
        with pytest.raises(service.InvalidTransitionError) as error:
            service.check_transition(from_state, to_state)
        assert isinstance(error.value, ValueError)
        assert str(error.value) == service.MSG_INVALID_TRANSITION
