"""The app object of app/main.py: JSON only. Every route is under /api/
except /healthz, and every HTTP error, under /api/ or not, answers the JSON
error body of app/shared/api.py, never HTML."""

from __future__ import annotations

from app.main import app as flask_app

# Flask adds /static/<path:filename> only when the app has a static folder.
NON_API_RULES = {"/healthz", "/static/<path:filename>"}


def _assert_json_error(resp, status: int, code: str) -> None:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.get_json()["error"]["code"] == code
    assert resp.headers["Cache-Control"] == "no-store"


def test_an_unknown_url_outside_api_is_the_json_404(client):
    _assert_json_error(client.get("/does-not-exist"), 404, "not_found")


def test_flask_serves_nothing_on_the_root(client):
    _assert_json_error(client.get("/"), 404, "not_found")


def test_post_logout_is_gone(client):
    resp = client.post("/logout")
    assert resp.status_code in (404, 405)
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"


def test_every_route_is_under_api_except_healthz():
    rules = {rule.rule for rule in flask_app.url_map.iter_rules()}
    assert "/healthz" in rules
    assert {rule for rule in rules if not rule.startswith("/api/")} <= NON_API_RULES
