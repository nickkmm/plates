# Siigo client, configuration and errors

> Issue #181: Add the Siigo client, configuration and errors

## Summary
A new `app/siigo/` package: `client.py` (HTTP, token cache, typed errors), `config.py` (ids and flags) and `smoke.py` (manual, read-only check). Nothing in the app calls it yet.

## Context
- `app/siigo/` doesn't exist. The plan is `docs/SIIGO_INTEGRATION.md` §2.1, §2.4, §4.2, §4.3, §8.
- Patterns to follow: `app/declarations/antispam.py` (`urllib`, environment read at call time, one function tests replace) and `app/shared/email.py` (typed errors, secrets kept out of logs; `tests/conftest.py` clears its variables and stops real sends).
- Package boundaries: `tests/test_import_boundaries.py`. Strictly typed modules: the override list in `pyproject.toml`.
- Siigo's official docs (developers.siigo.com), read for this spec:
  - `GET /v1/journals` takes `name`, `page` and `page_size` and answers `{"pagination": {"page", "page_size", "total_results"}, "results": [...]}`.
  - `POST` on journals, vouchers and invoices accepts an `Idempotency-Key` header: alphanumeric, no spaces, 30 characters at most. Repeating a key returns the document already created. This answers an open question of `docs/SIIGO_INTEGRATION.md` §12.
  - `408` means Siigo timed out. An API user whose error rate passes 80 % over 7 days is blocked.

## Requirements
1. `client.py` uses only the standard library. One module-level `_request` does every HTTP call and is what tests replace. It returns the status and body of any HTTP answer; it doesn't follow redirects, so the token never reaches another host.
2. Credentials (`SIIGO_USERNAME`, `SIIGO_ACCESS_KEY`, `SIIGO_PARTNER_ID`) are read at call time. Any missing or blank one raises `SiigoNotConfigured` with "La integración con Siigo no está configurada", before any request.
3. The token comes from `POST /auth`, is cached per process with its expiry, and is renewed when under 10 minutes remain. A `401` on a call renews it and repeats that call once; a second `401` is a `SiigoError`.
4. Every public function takes a total time budget in seconds, 15 by default, with named constants for 5 (inline) and 15 (button). Sign-in, the call, its repetition and any extra page share it. With the budget spent, no further request starts and `SiigoUnavailable` is raised.
5. Errors:
   - `SiigoError(status, code, message, params, raw)`: any other non-2xx answer, from the first entry of `Errors`; `raw` is cut to 2 000 characters. A body that isn't Siigo's shape still gives a `SiigoError`.
   - `SiigoUnavailable`: network errors, timeouts, `408`, `429`, `5xx`, and a 2xx answer that can't be read as expected (the write may have happened). Never retried.
   - The three share a base class.
6. Functions: `create_journal`, `create_voucher`, `create_invoice` (each with an optional `idempotency_key`, validated before sending), `create_customer`, `find_journal(name)`, `find_customer(identification)`, `get_product(code)`, and `get_document_types(kind)` for the smoke script.
7. The three lookups return the exact match or `None`. They read the following pages before answering `None`, since later tasks act on "Siigo doesn't have it".
8. Logs carry the method, the path without its query string (it can hold a customer's document number), the status and, for journals, vouchers and invoices, the document name. The access key and the token appear in no log and no exception text.
9. `config.py` holds the ids of §2.4 as typed constants, and `transfers_enabled()` and `billing_enabled()`, read at call time and off by default.
10. `python -m app.siigo.smoke` signs in, reads `GET /v1/document-types?type=CC` and checks that 74172 exists with `automatic_number: false`. It exits 0 or 1 with a one-line result, and only reads.
11. `.env.example` lists the five variables without values. `tests/conftest.py` clears them, empties the token cache and makes any unpatched `_request` fail, for every test.
12. `siigo` imports no package but `shared`: a test in `tests/test_import_boundaries.py`, and CLAUDE.md's list of boundaries. `app.siigo.*` joins the strictly typed modules.
13. Docs: `docs/SIIGO_INTEGRATION.md` (status, §4.2, the idempotency facts and the closed question), `docs/DOMAINS.md`, `docs/README.md`, `docs/LOCAL_DEVELOPMENT.md` (variables) and the phase 8 note in `docs/MIGRATION_PLAN.md`. No new Markdown file.
14. The PR description lists the improvements over the issue, each with its reason.

## Acceptance criteria
Verified by tests in `tests/core/test_siigo_client.py` and `tests/core/test_siigo_config.py` unless noted.
1. Two calls sign in once; with under 10 minutes left the next call signs in again.
2. A `401` renews the token and repeats the call once with the new token; a second `401` raises `SiigoError` after exactly two attempts.
3. A `400` with Siigo's body raises `SiigoError` with its code, message and params, and `raw` of at most 2 000 characters; a non-JSON `400` also raises `SiigoError`.
4. A timeout, a network error, `408`, `429`, `500` and `503` each raise `SiigoUnavailable` after a single attempt.
5. Each missing credential raises `SiigoNotConfigured` with the Spanish message and sends nothing.
6. Time spent signing in reduces the timeout of the call after it; a spent budget sends nothing more.
7. No log line and no exception text contains the access key or the token, on success and on failure; no log line contains the document number passed to `find_customer`.
8. An `idempotency_key` reaches the request; one with a space, a symbol or 31 characters is refused before any request.
9. Lookups ignore near matches, find a match on the second page, and return `None` only after the last page.
10. A redirect is not followed.
11. The flags are off when unset and on with `1`; the product table covers every plate type of §2.4.
12. The smoke check passes for the right document type and fails when it is missing or numbers itself.
13. `grep SIIGO_ .env.example` shows the five names with no values.

## Out of scope
- Calls to Siigo from the running app, tables, endpoints, permissions, payload builders, screens.
- Running the smoke script against the live account.

## Assumptions
- `Idempotency-Key` support is added here though the issue doesn't ask for it: it belongs to the client, is optional, and protects later writes that have no sandbox.
- `find_customer` and `get_product` use the same envelope as journals; Siigo's list endpoints share it. An answer of another shape raises instead of returning `None`.
- When a customer has several branches, the first exact match is returned; choosing a branch belongs to the billing task.
- The budget bounds each blocking step and is checked between steps and while reading the body. `urllib` can't interrupt a DNS lookup, so it is a close limit, not an exact one.
