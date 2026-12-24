from __future__ import annotations

from typing import Any

from sentry_sdk.integrations.flask import FlaskIntegration


def without_query_string(crumb: dict[str, Any], hint: dict[str, Any]) -> dict[str, Any]:
    data = crumb.get("data")
    if isinstance(data, dict):
        data.pop("http.query", None)
    return crumb


def error_reporting_options() -> dict[str, Any]:
    return {
        "integrations": [FlaskIntegration()],
        "include_local_variables": False,
        "before_breadcrumb": without_query_string,
    }
