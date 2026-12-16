"""The dashboard package: the JSON API of the home screen (api.py,
/api/dashboard, models in schemas.py) and the composition behind it
(service.py). It has no HTML routes and no SQL: the screen is the Next.js
*Inicio* (`/`).

Dependency rule: no other domain imports app.dashboard, only app/web/app.py,
which registers it. app.dashboard imports app.shared and the service modules
of app.orders, app.production, app.cash_summary, app.declarations,
app.inventory and app.pricing, never their repositories. Stdlib and
third-party libraries are always fine.
"""
