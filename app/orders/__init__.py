"""The orders domain, with no HTML routes (the point of sale, the /orders list
and its search by file are the Next.js front end): the
orders JSON API (api.py, /api/orders: reads, creation, edit and deletion,
models in schemas.py), the ingestion pipeline, the order create, edit and
delete flows and the API's reads (service.py), the pedido parsers
(pdf_extract.py, xlsx_extract.py, pedido_upload.py), the order drafts and
plate lookups (drafts.py) with their JSON API (drafts_api.py,
/api/order-drafts and /api/plate-lookups), the JSON API of the Next.js
duplicates review (plates_api.py, /api/plates) and the SQL for the production_orders and
plates tables (repository/).

Dependency rule: other code may import app.orders. app.orders imports
app.shared, app.auth, app.customers, app.pricing, app.inventory,
app.declarations (the declarations data) and app.production (its service and
schemas). Stdlib and third-party libraries are always fine.
"""
