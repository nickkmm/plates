"""Fixtures for the JSON API tests (`/api`).

Safe to import app.main at module level: tests/conftest.py (which sets
SECRET_KEY/JWT_SECRET) is always imported first.
"""

from __future__ import annotations

import pytest

from app.main import app as flask_app
from tests.api._helpers import log_in


@pytest.fixture
def client():
    """A test client with COOKIE_SECURE off, restored on teardown. Not held in
    a `with` block, so no app context (and no user cached on flask.g) leaks
    into another client's requests."""
    previous = flask_app.config["COOKIE_SECURE"]
    flask_app.config.update(TESTING=True, COOKIE_SECURE=False)
    try:
        yield flask_app.test_client()
    finally:
        flask_app.config["COOKIE_SECURE"] = previous


@pytest.fixture
def authenticated_client(client, test_credentials):
    """A test client that has already logged in as the fixture (admin) test
    user: the token cookies set by the login POST persist on `client`, so
    routes behind @permission_required work directly."""
    username, password = test_credentials
    log_in(client, username, password)
    return client


@pytest.fixture
def produccion_client(client, produccion_credentials):
    """A test client logged in as the read-only 'production'-role test user
    (see tests/conftest.py's PRODUCCION_USERNAME/PRODUCCION_PASSWORD)."""
    username, password = produccion_credentials
    log_in(client, username, password)
    return client


@pytest.fixture
def punto_venta_client(client, punto_venta_credentials):
    """A test client logged in as the 'point_of_sale'-role test user (see
    tests/conftest.py's PUNTO_VENTA_USERNAME/PUNTO_VENTA_PASSWORD): the point
    of sale screens, narrower than admin but wider than 'production'."""
    username, password = punto_venta_credentials
    log_in(client, username, password)
    return client
