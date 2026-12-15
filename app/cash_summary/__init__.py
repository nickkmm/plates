"""The cash summary domain: the /cuadre daily cash-reconciliation report and
its PDF export (routes.py), their JSON API (api.py, /api/cash-summary, models
in schemas.py) and the aggregation behind them (service.py).

Dependency rule: other code may import app.cash_summary. app.cash_summary
imports app.shared, app.auth and app.orders (whose service runs the plates
queries); app.orders never imports app.cash_summary. routes.py also imports
app.web.helpers until phase 6 of docs/MIGRATION_PLAN.md. Stdlib and
third-party libraries are always fine.
"""
