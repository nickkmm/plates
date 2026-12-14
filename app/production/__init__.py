"""The production domain: the /api/production-orders JSON API the Next.js
/production board and its order panel use (api.py, models in schemas.py),
the transition rules, step permissions and status labels (service.py) and
the SQL for production_orders.production_status and production_order_events
(repository.py). There are no HTML routes: nginx redirects the old
/produccion/<id> detail to /production?order=<id>.

Dependency rule: other code may import app.production. app.production imports
app.shared, app.auth, app.orders (the orders data) and app.declarations
(the declarations data the order panel shows). Stdlib and third-party
libraries are always fine.
"""
