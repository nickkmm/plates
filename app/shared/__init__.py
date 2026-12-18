"""Code every domain needs: the connection pool (db), normalize, timezones,
models, uploads and storage (where uploaded files are kept).

The rule: a module in app/shared/ depends on no domain package -- not
app.auth, app.customers, app.pricing, app.inventory, app.production,
app.orders, app.cash_summary or app.declarations, nor today's app.web,
which still holds the templates and web helpers. It may import only the standard
library, third-party libraries and other app.shared modules.
"""
