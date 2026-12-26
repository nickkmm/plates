# Architecture

[← back to index](README.md)

## Components

Three distinct ingestion "gateways" converge on the same pipeline in the
domain packages — the routes never write SQL directly or implement business
rules; they always go through a domain's `service.py` or `repository`:

```mermaid
flowchart TD
    subgraph Gateways["Ingestion gateways"]
        M["Point of sale<br/>(/orders/new, POST /api/orders)"]
        PDF["Order upload: PDF or Excel<br/>(POST /api/order-drafts)"]
        MIG["Excel migration<br/>(app/migrate.py, one-off)"]
    end
    M --> ER["ExtractedRow<br/>(app/shared/models.py)"]
    PDF -->|"pdfplumber.extract_tables() / openpyxl"| ER
    MIG --> ER
    ER --> NORM["normalize_row<br/>(app/shared/normalize.py)"]
    NORM --> PROC["process_rows / replace_order<br/>(app/orders/service.py)"]
    PROC --> DBL["app/orders/repository/ (package)"]
    PROC --> DOM["app/customers/, app/pricing/,<br/>app/inventory/, app/production/ (repositories)"]
    DOM --> PG
    DBL --> PG[(Postgres, via pool)]
    PROC --> INV[recalc_inventory]
    INV --> DBL

    WEB["app/orders/routes/*.py, app/*/routes.py<br/>(Flask routes)"] --> PROC
    WEB --> DBL
    WEB --> DOM
```

The ingestion module (now `app/orders/service.py`, first renamed from
`process.py`) and the per-table SQL modules (split out of a single `db.py`, now in each domain's repository) are the result of Phase 1d — an
architecture refactor by domain without adding an ORM, a DI framework or a
repository layer, plus a real connection pool (`psycopg_pool`). Full
details in [`DOMAINS.md`](DOMAINS.md).

Login, refresh and logout, the users and roles admin screens and their SQL
form the auth domain, `app/auth/` (its SQL in `app/auth/repository/`).
Every blueprint imports `app.shared.auth.permission_required`, which reads
the user and their permissions from the JWT `access_token` cookie, with no
database read; `app/auth/` imports no other domain
package, only `app/shared/`.

The customers, pricing and inventory domains follow the same layout:
each holds its JSON API (`api.py`, models in `schemas.py` and rules in
`service.py`; their screens are the Next.js front end) and its SQL
(`app/customers/repository/`, a package with `customers.py` and
`ownership_cards.py`; `app/pricing/repository.py`;
`app/inventory/repository.py`). Other code may import them; they import
`app/shared/` and `app/auth/`.

The production and cash summary domains add a `service.py` for their
business rules: `app/production/` holds `routes.py`, `service.py` (the
status transitions) and `repository.py` (the production-status SQL);
`app/cash_summary/` holds `service.py` (the aggregation and its PDF) and the
JSON API (`api.py`), with no HTML routes: its screen is the Next.js
`/cash-summary`. `app/production/` imports `app.orders` for the order data and
`app.declarations` (its repository and the declaration-file constants of
`app.declarations.service`), and the cash summary service reads
`plates` and `production_orders` through `app/orders/service.py`.

The dashboard package, `app/dashboard/`, holds only the JSON API of the home
screen (`api.py`, `schemas.py` and `service.py`), with no SQL and no
repository: it composes the answer from the `service` modules of the orders,
production, cash summary, declarations, inventory and pricing domains, and
none of them imports it.

The orders domain, `app/orders/`, has no HTML routes (the point of sale
`/orders/new` and the `/orders` list with its search by file are the Next.js
front end); it holds the ingestion pipeline (`service.py`), the pedido
parsers (`pdf_extract.py`, `xlsx_extract.py`, `pedido_upload.py`), the order
drafts and plate lookups (`drafts.py`), the JSON API (`api.py`,
`drafts_api.py` and `plates_api.py`, `/api/plates` behind the Next.js
duplicates review, `/orders/duplicates`)
and the `production_orders`/`plates` SQL (`repository/`, a package with `orders.py`
and `plates.py`). It imports `app/shared/`, `app/auth/`, `app/customers/`,
`app/pricing/`, `app/inventory/` and `app/declarations/` (the declarations
data). Nothing in `app/customers/` imports it:
`relink_plates`, which `update_customer` calls, lives in
`app/customers/repository/ownership_cards.py`.

The declarations domain, `app/declarations/`, holds the public
sworn-declaration form's JSON API (`public_api.py`, `/api/public`; the form
is the Next.js `/declaracion`), the submission pipeline it runs
(`submission.py`) and its anti-spam checks (`antispam.py`), the submission and review rules
(`service.py`, with the flag explanations, the list summary, the notarized
rule and the file download helpers), the JSON API (`api.py`, `schemas.py`:
the review list, detail and update behind the Next.js `/declarations`
screen, beside the file downloads), the printable PDF (`pdf.py`) and the
`declarations`/`declaration_cards` SQL (`repository.py`). It imports
`app/shared/`, `app/auth/`, `app/customers/`, `app/orders/` and
`app/production/`.

The customer portal domain, `app/portal/`, holds the JSON API of the portal
user's open pedido (`api.py`, `/api/portal`, models in `schemas.py`), the
open pedido and state rules (`service.py`) and the
`customer_pedidos`/`customer_pedido_lines` SQL (`repository.py`). It
imports `app/shared/` and `app/orders/`, and only `app/main.py` imports it,
to register its blueprint. See [`CUSTOMER_PORTAL.md`](CUSTOMER_PORTAL.md).

This is what lets the historical Excel migration (`app/migrate.py`) reuse
exactly the same normalization and duplicate detection that the web form
uses — a single path for validating business rules, not two parallel
implementations.

See [`DOMAINS.md`](DOMAINS.md) for the details of each module in this pipeline
and [`WEB.md`](WEB.md) for the routes that trigger it.

## Deployment (Docker Compose)

```mermaid
flowchart LR
    subgraph VPS["VPS — /opt/plates"]
        subgraph internal["network: internal"]
            PROXY["plates-proxy (nginx)<br/>127.0.0.1:8090→8000"]
            WEB["plates-web<br/>127.0.0.1:8000→8000"]
            FRONT["plates-front (Next.js)<br/>port 3000, not published"]
            DB[("plates-db-1<br/>127.0.0.1:5433→5432")]
            STORE[("plates-seaweedfs (S3)<br/>port 8333, not published")]
        end
        subgraph edge["network: edge (informes_informes_net, external)"]
            PROXY
            WEB
            NGINX["nginx of the 'informes' stack<br/>(another project, same VPS)"]
        end
    end
    NGINX -->|"proxy_pass → alias plates_web"| PROXY
    PROXY -->|"/api/, /healthz<br/>plates-web:8000"| WEB
    PROXY -->|"every page, /_next/<br/>plates-front:3000"| FRONT
    FRONT -.->|"API_INTERNAL_URL=http://web:8000<br/>(set, unused: no server-side fetch)"| WEB
    WEB -->|"DB_HOST=plates-db-1<br/>DB_PORT=5432"| DB
    WEB -->|"S3_ENDPOINT_URL=http://plates-seaweedfs:8333"| STORE
```

**File storage.** Uploaded files (the declaration PDFs, photos and
signatures, and the delivery signatures) are saved, read and deleted only
through `app/shared/storage.py`. It has two backends, chosen by
`STORAGE_BACKEND`: `local` (the default, the `UPLOADS_DIR` folder, the
`plates_uploads` volume) and `s3` (a private S3-compatible bucket, path-style,
set by the five `S3_*` variables). The bucket server, SeaweedFS, now runs in
the stack (below). Production stays on `local` until the owner switches it
by the runbook in "Switching uploads to SeaweedFS (runbook)". The bucket is
never public: every download streams through the API after its permission
check (`send_stored_file`), with no pre-signed URLs and no redirects.

**Object store (`seaweedfs`, `seaweedfs-init`).** `plates-seaweedfs` runs
the official `chrislusf/seaweedfs` image, pinned to an exact version tag, as
one `weed server` with its S3 gateway on port 8333. It is only on
`internal` and publishes no port: only `web` reaches it, as
`plates-seaweedfs:8333` (the container name, never the service name, for the
same `edge` DNS reason as `DB_HOST`). Its data is the `plates_seaweedfs_data`
volume. It gets `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` by
interpolation from `.env`, not `env_file`, so none of the app's other secrets
enter it. At start it writes them into its S3 config as the **one** identity,
the app's, allowed only `Read`, `Write` and `List` on that bucket. There is
no admin identity and no anonymous access. It refuses to start when one of
the three is empty, because an S3 gateway with no identity would serve
anyone. Its Iceberg and Lance catalog ports and its IAM API are turned off.
The one-shot `plates-seaweedfs-init` waits for it to be healthy, then creates
the bucket through the SeaweedFS shell (the app identity can't create
buckets). It is safe to re-run: an existing bucket is left alone. `web`
always depends on both (`service_healthy` and
`service_completed_successfully`), because Compose can't make a dependency
depend on `STORAGE_BACKEND`. So production's `.env` needs the three values
even while it stays on `local`, or `web` doesn't start.

### Switching uploads to SeaweedFS (runbook)

1. **Before merging the PR that adds SeaweedFS**, add the five `S3_*` values
   to the `ENV_FILE_B64` secret, and leave `STORAGE_BACKEND=local`:
   `S3_ENDPOINT_URL=http://plates-seaweedfs:8333`, `S3_BUCKET=plates-uploads`,
   `S3_REGION=us-east-1`, and an `S3_ACCESS_KEY_ID` and an
   `S3_SECRET_ACCESS_KEY` made with
   `python -c "import secrets; print(secrets.token_hex(32))"`. Otherwise
   `seaweedfs` refuses to start, `web` doesn't start, and the deploy fails at
   `/healthz`. To refresh the secret, edit the production `.env`, encode it
   with `base64 -w0 .env`, and paste the output into `ENV_FILE_B64` (repo
   settings, environment `production`).
2. Deploy: merge the PR.
3. On the VPS, in `/opt/plates`, run
   `docker compose exec -T web python -m app.copy_uploads_to_bucket --dry-run`,
   then the same without `--dry-run`. Repeat until it exits 0. It copies
   every file of `/srv/uploads` to the bucket under the same name and checks
   that every file the database references is there. It never overwrites a
   different file (a conflict) and never deletes anything.
4. Set `STORAGE_BACKEND=s3` in `ENV_FILE_B64`.
5. Redeploy (re-run the deploy workflow).
6. Verify: open a declaration's photos and a delivery signature in the app,
   then run `docker compose exec -T web python -m app.copy_uploads_to_bucket`
   again. It should exit 0 with `copied: 0`.
7. Keep the `plates_uploads` volume until the owner confirms. Removing it is
   manual and not part of this runbook. Until then the nightly backup still
   archives it next to the bucket (see [`BACKUPS.md`](BACKUPS.md)).

**Rollback:** set `STORAGE_BACKEND=local` in `ENV_FILE_B64` and redeploy.
Files uploaded while on `s3` exist only in the bucket, so they are missing
from `local` until they are copied back by hand.

**In-stack proxy.** `plates-proxy` (service `proxy`, image pinned to an exact
nginx tag, config in `deploy/nginx/nginx.conf`) holds the `plates_web` alias
on `edge`, so the informes nginx still proxies `placas.ingse.co` to
`plates_web:8000` and needs no change. `web` stays on `edge` without an
alias. The proxy sends `/api/` and `/healthz` to Flask (`plates-web`) and
every other path, `/_next/` included, to Next (`plates-front`). The old Flask
page URLs (`/records`, `/ingest`, `/usuarios`, `/cuadre`, ...) answer a
relative 301 to their Next screen from `location` blocks in `nginx.conf`
itself; the per-screen route files and their `./deploy/nginx/routes` bind
mounts (`docker-compose.yml` and the nginx job of
`.github/workflows/test.yml`) are gone. The upstreams are
set in variables and resolved per request by Docker's DNS
(`resolver 127.0.0.11`), so nginx starts even when an upstream is down and
follows a recreated container's new IP. The proxy is on `edge`, so it reaches
its upstreams by their unique container names (`plates-web`, `plates-front`),
never by the service names (same gotcha as `db` below). It passes `Host`,
`X-Real-IP`, `X-Forwarded-For` and `X-Forwarded-Proto` through unchanged,
set once at `server` level (a `location` must never set its own
`proxy_set_header`), because `antispam.client_ip` trusts `X-Real-IP`.
It also limits `POST /api/auth/login` per client IP (the `X-Real-IP` the
informes nginx passes on): 10 requests a minute with a burst of 10, then
nginx's 429. It is loose on purpose, because a branch's staff share one public
IP; the app adds its own per-username limit (`app/auth/login_limit.py`).
`POST /api/auth/password-reset` and `POST /api/auth/password` have the same
limit in a zone of their own.
`tests/test_nginx_conf.py` checks these rules.

**Real production gotcha** (also documented as a comment in
`docker-compose.yml`): `web` is on the same `edge` network as the
neighboring **"informes"** stack, and that stack has its own service also
called `db` (its MySQL). Docker's internal DNS resolved the ambiguous
hostname `db` to the wrong service, causing 500 errors in production on
every route that touched the database. The fix was to pin
`container_name: plates-db-1` (unique across both stacks) and point
`DB_HOST=plates-db-1` explicitly instead of relying on Compose's default
service name (`db`).

**Rule: never go back to `DB_HOST=db`.**

Fixed ports on the host — only one instance of each service can run at a
time on a given machine:
- Postgres: host `5433` → container `5432` (5432 on the host is already
  used by another project on the VPS).
- Web: host `8000` → container `8000`.
- Proxy: host `8090` → container `8000` (the whole stack, as production
  routes it). `plates-front` publishes no host port.

Details on what this implies for running the project locally (and for
running agents/tests in parallel) are in
[`LOCAL_DEVELOPMENT.md`](LOCAL_DEVELOPMENT.md).

## CI/CD

| Workflow | Trigger | Steps |
|---|---|---|
| `.github/workflows/test.yml` | `pull_request` (any branch), push to `main`, and `workflow_call` (reused by `deploy.yml`) | Starts Postgres 16 as a service (port 5433) → `pip install -r requirements-dev.txt` (with pip cache) → `ruff check app/` → `mypy app/` → `pytest --cov=app --cov-report=term-missing`. A second job, `frontend`, runs in `frontend/` on the Node version from `.nvmrc`: `npm ci` → `npm run lint` → `npm run typecheck` → `npm run test -- --run` → `npm run gen:api:check` → `npm run build`. A third job, `nginx`, runs `nginx -t` on `deploy/nginx/` in the same image tag as the compose `proxy` service. `deploy.yml` runs this whole workflow, so the `frontend` and `nginx` jobs gate the deploy too |
| `.github/workflows/deploy.yml` | push to `main`, or manual `workflow_dispatch` | Job `test` (reuses `test.yml`) → job `deploy` (only if `test` passed, only on `main` of `nickkmm/plates`, in the `production` environment) → SSH to the VPS (`appleboy/ssh-action`, verifying the host fingerprint if `VPS_SSH_FINGERPRINT` exists) → in `/opt/plates`: `git fetch --depth 1 origin "$DEPLOY_SHA"` → `git reset --hard FETCH_HEAD` (the exact commit that was tested) → decodes the `ENV_FILE_B64` secret into `.env` → `docker compose up -d --build` → `docker compose exec -T web python -m app.schema_migrate` |
| `.github/workflows/codeql.yml` | `pull_request` to `main`, push to `main`, and weekly (`schedule`) | CodeQL analysis of `python` and `actions` (no build) → results in the *Security* tab |

All workflows declare minimal `permissions` (`contents: read`, plus
`security-events: write` and `actions: read` in CodeQL) and pin every
third-party action to a full commit SHA (with a `# vX.Y.Z` comment).
Dependabot (`.github/dependabot.yml`) checks `pip`, `github-actions`,
`npm` (`frontend/`) and `docker` (`web.Dockerfile`, `frontend.Dockerfile`) every week, and groups minor and patch updates
into a single PR per ecosystem.

The deploy no longer depends on someone having looked at the tests:
`deploy.yml` runs `test.yml` as its first job and the `deploy` job has
`needs: test`, so if the tests fail nothing is deployed. In addition, the
deploy only runs for `main` of `nickkmm/plates` (never from a fork or
another branch), goes through the `production` environment (whose secrets
only `main` can see once the configuration below is applied), and deploys
the exact SHA that was tested, not whatever `main` happens to be at that
moment. Deploys do not cancel each other: they are queued
(`concurrency: deploy-production`). The VPS uses a read-only **deploy key**
registered in this repo so it can run `git fetch` without write
credentials.

The final step (`schema_migrate`) applies any pending migration from
`app/migrations/*.sql` (and their Python backfills) against the real
database, recording it in `schema_migrations` — running the runner twice
is a no-op. See [`DATABASE.md`](DATABASE.md) for the runner and the history
of migrations already applied.

### Manual GitHub configuration

The repo is public. This cannot be done from a workflow or a PR: the repo
owner applies it by hand in the GitHub settings.

- [ ] **Ruleset on `main`**: require a PR to merge, the required check
  `test`, code owner review (`.github/CODEOWNERS`), and block force
  pushes and deletion of the branch.
- [ ] **Secret scanning** enabled, with **push protection**.
- [ ] **Dependabot alerts** and **Dependabot security updates** enabled.
- [ ] **Private vulnerability reporting** enabled (see `SECURITY.md`).
- [ ] **Actions**: require approval for workflows from outside
  collaborators, and require actions to be pinned to a full SHA.
- [ ] **Environment `production`** restricted to the `main` branch, with
  the secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `ENV_FILE_B64` and
  `VPS_SSH_FINGERPRINT`, and delete the repo-level copies of those
  secrets. The fingerprint is obtained with
  `ssh-keyscan -t ed25519 <host> | ssh-keygen -lf -` (the secret is only
  the `SHA256:...` field of the output). As long as `VPS_SSH_FINGERPRINT`
  does not exist, the deploy works but does not verify the host key.
- [ ] **Non-root deploy user on the VPS**: `VPS_USER` must be a user
  without root privileges (with access to `/opt/plates` and to Docker).
- [ ] **SMTP for outgoing email** (`app/shared/email.py`): the SMTP
  variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`,
  `MAIL_FROM`) are in `ENV_FILE_B64`, and the VPS can reach the mail
  hosting's SMTP port (587 for STARTTLS, or 465 for implicit TLS). Check it
  on the VPS with `nc -vz <SMTP_HOST> 587` (or `465`). Without them the
  app still starts; only sending an email fails: staff see the invitation
  link and can send it another way, but no password reset arrives.

## Monitoring and observability (Phase 1e)

Deliberately minimal scope — no Prometheus/Grafana/ELK/APM; that would be
over-engineering for a VPS running Docker Compose with a handful of users:

- **Sentry** (`sentry-sdk[flask]`): automatically captures any unhandled
  exception (with the full stack trace) and alerts by email. It is
  initialized in `app/main.py` right after `app` is created, only if
  the `SENTRY_DSN` environment variable is set — in local dev and in the
  tests nothing is initialized, so they send no data to Sentry. Its options
  are in `app/shared/error_reporting.py`: events carry no local variables
  and no query string of outgoing requests, because those can hold the Siigo
  access key, its token or a customer's document number.
- **UptimeRobot** (external, does not touch the repo): pings
  `https://placas.ingse.co/healthz` every 5 minutes and alerts by email if
  the site stops responding.
- **Docker log rotation**: `docker-compose.yml` sets
  `logging: {driver: json-file, options: {max-size: "10m", max-file: "3"}}`
  on the `db` and `web` services, so container logs do not grow without
  limit on the VPS disk.
