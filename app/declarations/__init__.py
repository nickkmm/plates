"""The declarations domain: the staff review JSON API (/api/declarations, in
api.py; the screen is the Next.js /declarations), the JSON API of the public
sworn-declaration form (/api/public, public_api.py; the form is the Next.js
/declaracion), the submission pipeline it runs (submission.py) and its anti-spam checks (antispam.py), the models of both
APIs (schemas.py), the submission and review rules (service.py), the
printable PDF (pdf.py) and the SQL for the declarations and declaration_cards
tables (repository.py).

Dependency rule: other code may import app.declarations. app.declarations
imports app.shared, app.auth, app.customers, app.orders and app.production.
Stdlib and third-party libraries are always fine.
"""
