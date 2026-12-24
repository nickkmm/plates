DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a new `app/siigo/` package with the HTTP client, the configuration and a read-only smoke script.
- Nothing in the app calls it yet, so production behaves exactly as today after the merge.
- The risk is in the credentials and in the error mapping: later tasks write to the real company books through this client.
- No business question blocks it; the open questions in `docs/SIIGO_INTEGRATION.md` §12 all belong to later tasks.

## Scope
Build:
- A client for the Siigo REST API on the standard library: a token cached per process, refreshed when under 10 minutes remain or after a `401` (the call is retried once), and a total time budget per call that covers sign-in and the retry.
- Typed errors: `SiigoNotConfigured` with the Spanish message, `SiigoError` with status, code, message, params and the truncated raw body, and `SiigoUnavailable` for network failures, timeouts, `429` and `5xx`. Nothing is retried in a loop.
- The seven functions the issue names: `create_journal`, `find_journal`, `create_voucher`, `create_invoice`, `find_customer`, `create_customer`, `get_product`.
- Logs with only the method, path, status and document name.
- The ids of §2.4 as constants, the two feature flags (off by default) and the five variables in `.env.example`.
- `python -m app.siigo.smoke`, manual and read-only.
- Tests that never reach the network, and the docs this makes wrong.

Left out: any call to Siigo from the running app, tables, endpoints, permissions, payload builders and screens. The smoke script is not run against the live account as part of this job.

## Why
`app/siigo/` doesn't exist and `docs/SIIGO_INTEGRATION.md` §4.2, §4.3 and §11 (task 1) specify it closely. `app/declarations/antispam.py` already holds the pattern to follow: `urllib`, environment read at call time and one function that tests replace. All five dependencies are merged, and with no caller the change is contained and easy to verify.
