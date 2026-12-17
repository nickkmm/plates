"""The cash summary domain: the JSON API of the daily cash-reconciliation
report and its PDF (api.py, /api/cash-summary, models in schemas.py) and the
aggregation behind them (service.py). It has no HTML routes: the screen is
the Next.js /cash-summary.

Dependency rule: other code may import app.cash_summary. app.cash_summary
imports app.shared, app.auth and app.orders (whose service runs the plates
queries); app.orders never imports app.cash_summary. Stdlib and third-party
libraries are always fine.
"""
