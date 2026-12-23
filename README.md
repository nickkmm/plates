# plates

plates is the internal plate-production and point-of-sale app of INGSE, a
vehicle-plate manufacturer in Colombia. It replaced a spreadsheet-based
workflow: customers file a sworn declaration from their phone, the counter
reviews it and captures the order, and the workshop takes it through
production to delivery. It runs in production and handles the business's
daily work.

## Features

The UI is in Spanish; screen and status names are quoted as staff see them.

### Public sworn-declaration form (`/declaracion`)

- Customers reach it from a QR code at the counter, no login needed. It is a
  Next.js screen in five steps (*Datos*, *Vehículos*, *Fotos*, *Firma*,
  *Confirmación*) over the public JSON API.
- One declaration covers one declarant and one to many ownership cards
  (*tarjetas de propiedad*), each with its reason (loss or wear) and number
  of plates.
- Required photos: the declarant's ID and each card, front and back, plus a
  photo of the used plates for each card unless the customer ticks «Perdí mis
  placas».
- A signature drawn on screen, the declarant's personal-data authorization
  under Ley 1581 de 2012, acceptance of the terms, and an optional marketing
  consent.
- Anti-spam: Cloudflare Turnstile, a honeypot field, a signed form token and
  a per-IP rate limit.

### Point of sale

- «Declaraciones» (`/declarations`): a review queue with one stage per
  declaration (*Por revisar*, *Falta autenticación*, *Lista para pedido*,
  *Atendida*, *Rechazada*) and automatic flags such as *Placa reciente*,
  *Tarjeta de otro dueño* or *Documento distinto*. Staff approve or reject
  each declaration, view the photos, and download them as a ZIP.
- Notarization step: declarations for lost plates produce a printable PDF the
  customer has authenticated at a notary; staff mark it as received before
  the order can be created.
- «Punto de venta» (`/orders/new`, Next.js): order capture, pre-filled from an
  approved declaration («Crear pedido») or from a dropped PDF or Excel order
  form, with customer, payment method, per-plate prices and duplicate
  warnings. The old `/ingest` URLs redirect to it.
- «Cuadre de caja» (`/cash-summary`, Next.js): the cash summary of a date
  range by date and payment method, with PDF download. The old `/cuadre`
  URLs redirect to it.
- «Pedidos» (`/orders`, the Next.js front end): the order list with filters
  kept in the URL, Excel export and a side panel per order where it is
  edited (*Editar*), delivered with a signature (*Entregar*) and deleted
  (*Eliminar pedido*), each with its permission; *Buscar por archivo* opens
  a side panel that checks a pedido's plates against the saved orders
  without saving anything. The old `/records/search-pdf` redirects to it.

### Production

- «Producción» (`/production`, the Next.js front end): a kanban board where
  each order moves *Por realizar* → *En realización* → *Lista para entregar*
  → *Entregada* with a button or by dragging its card, with Undo, a list
  view, filters and a wall-display mode. Delivering asks for the recipient's
  signature.
- The order panel (`/production?order=<order_id>`) shows the order data,
  the plates, the status history, the linked declarations with their photos
  and the signed delivery, without prices or payment data, with the same
  steps as the card.

### Admin

- «Usuarios» (`/usuarios`): create and edit users, reset passwords, and
  define roles (`/users/roles`) with their permissions. `admin` always
  holds every permission; every other role gets exactly the permissions
  assigned to it.
- «Precios» (`/prices`): suggested price per plate type.
- «Clientes» (`/customers`): customer records with their ownership cards.
- «Inventario» (`/inventory`): stock per material and the record of each
  Alistamiento (blank preparation).
- «Revisión» (`/orders/duplicates`, the Next.js front end): review of the
  plates flagged as possible duplicates, each beside its match, and of
  doubtful data (order numbers, cities, quantities, documents, phones). The
  old `/review` redirects to it.

## How it works

```mermaid
flowchart TD
    A["Customer submits /declaracion"] --> B["Por revisar"]
    B -->|"Rejected"| R["Rechazada"]
    B -->|"Approved, plates lost"| N["Falta autenticación"]
    B -->|"Approved, plates worn"| L["Lista para pedido"]
    N -->|"Notarized PDF received"| L
    L -->|"Crear pedido at the point of sale"| P["Por realizar"]
    P --> I["En realización"]
    I --> F["Lista para entregar"]
    F -->|"Customer picks up"| E["Entregada"]
```

The back end is a JSON-only Flask application (`app/main.py`) with one API
blueprint per domain, each in its domain package (`app/auth/`,
`app/customers/`, `app/pricing/`, `app/inventory/`, `app/production/`,
`app/cash_summary/`, `app/orders/` and `app/declarations/`); the screens are
the Next.js front end (`frontend/`). `app/orders/`
holds the orders JSON APIs, the
ingestion pipeline (`service.py`), the pedido parsers and the orders and
plates SQL (`repository/`). `app/declarations/` holds the review's
JSON API (`api.py`), the public form's JSON API (`public_api.py`, and its
pipeline, `submission.py` and `antispam.py`),
the submission and review rules (`service.py`), the PDF (`pdf.py`) and the
declarations SQL (`repository.py`). `app/portal/` holds the customer
portal: its JSON API (`api.py`, `/api/portal`: the portal user's open
pedido, models in `schemas.py`), the open pedido and state rules
(`service.py`) and its SQL (`repository.py`).
Business rules live in each domain's `service.py` as pure, strictly typed
Python with no Flask dependency, and data access in each domain package's
repository. Code every domain needs (the connection
pool, normalization, timezones, input models, uploads) lives in `app/shared/`,
which depends on no domain package. Data is stored in PostgreSQL 16; the
schema is `init.sql` plus ordered migrations in `app/migrations/` applied by
`python -m app.schema_migrate`. It runs under gunicorn in Docker Compose
(`docker-compose.yml`, `web.Dockerfile`), with uploaded photos, signatures
and PDFs kept in a dedicated uploads volume or, with `STORAGE_BACKEND=s3`, in
a private bucket of the in-stack SeaweedFS object store.

## Tech stack

- Python 3.11, Flask (JSON API with flask-openapi3)
- PostgreSQL 16 with psycopg 3 and a connection pool
- pydantic for input models
- pdfplumber and openpyxl to read PDF and Excel order forms; reportlab to
  render PDFs
- gunicorn, Docker Compose
- Cloudflare Turnstile on the public form
- Sentry (optional) for error monitoring, Dozzle for logs
- GitHub Actions for CI/CD

## Quality

- **ruff** for linting and import order (`pyproject.toml`).
- **mypy** over `app` and `tests`, with `disallow_untyped_defs` on
  `app/shared`, the domain services and every domain's SQL.
- **pytest** against a real PostgreSQL database (no mocks of the database),
  each test in a transaction that is rolled back.
- **Coverage** reported in CI with `pytest-cov`.
- **CodeQL** code scanning and **Dependabot** updates for pip, GitHub
  Actions and Docker.
- The `factory/checks.sh` gate, which every branch built by the software
  factory has to pass.

## CI/CD

- Tests run on every pull request (`.github/workflows/test.yml`).
- Deploy to the VPS (`.github/workflows/deploy.yml`) happens only from
  `main`, only after the same test workflow passes, and only through a
  protected GitHub environment. Database migrations run as part of the
  deploy.
- Third-party actions are pinned to commit SHAs.

Details in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Local development

```sh
cp .env.example .env          # set POSTGRES_PASSWORD, SECRET_KEY and JWT_SECRET
docker compose up -d
docker compose exec web python -m app.schema_migrate
```

**First admin.** Hash a password with
`python -m app.auth.hash_password 'the-password'` and put the user in
`AUTH_USERS` (`username:hash`, plus `AUTH_ROLES` as `username:role` if it
should not be `admin`) before the first `python -m app.schema_migrate`. That
backfill runs once, only on a brand-new database; after that, users and
roles are managed at `/usuarios`.

**Compose gotcha.** Password hashes contain `$`, and Docker Compose
interpolates `$VAR` in `.env`. Double every `$` as `$$` or the hash is
silently corrupted and login fails.

**Tests.** Run `pytest` (optionally `pytest -n auto`). Database tests need
the local `db` service on port 5433 and `POSTGRES_PASSWORD` set in the
environment; without them they are skipped.

More gotchas, the test database setup and every environment variable are in
[`docs/LOCAL_DEVELOPMENT.md`](docs/LOCAL_DEVELOPMENT.md).

## Software factory

Work is planned as GitHub issues, and AI agents build each issue into a pull
request through a spec, build, checks and review pipeline. A human always
reviews and merges every PR; the factory never merges on its own. See
[`CLAUDE.md`](CLAUDE.md).

## Documentation

Technical reference, starting at [`docs/README.md`](docs/README.md):

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): components, deployment and
  the CI/CD pipeline
- [`docs/DATABASE.md`](docs/DATABASE.md): full schema and ER diagram
- [`docs/DOMAINS.md`](docs/DOMAINS.md): business rules and SQL of the domain
  packages and `app/shared/`
- [`docs/WEB.md`](docs/WEB.md): routes, roles and permissions, the API
- [`docs/PRODUCTION.md`](docs/PRODUCTION.md): the production screen and
  order statuses
- [`docs/LOCAL_DEVELOPMENT.md`](docs/LOCAL_DEVELOPMENT.md): local setup,
  testing and environment variables
- [`docs/BACKUPS.md`](docs/BACKUPS.md): backups

## Security

See [`SECURITY.md`](SECURITY.md) for how to report a vulnerability.

## License / status

This is the production code of a private business, published for portfolio
purposes. No license is granted: all rights reserved.
