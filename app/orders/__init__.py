"""The orders domain: the point of sale (/ingest, /ingest/pdf), the edit and
search-by-file bridges of the /orders list (/records/...) and the duplicates review (/review) in routes/, the
read-only orders JSON API (api.py, /api/orders, models in schemas.py), the
ingestion pipeline and the API's reads (service.py), the pedido parsers
(pdf_extract.py, xlsx_extract.py, pedido_upload.py) and the SQL for the
production_orders and plates tables (repository/).

Dependency rule: other code may import app.orders. app.orders imports
app.shared, app.auth, app.customers, app.pricing, app.inventory,
app.declarations (the declarations data) and app.production (its service and
schemas), and the routes import app.web.helpers until phase 6 of
docs/MIGRATION_PLAN.md. Stdlib and third-party libraries are always fine.
"""
