VERDICT: PASS

## Summary
- The public form moves to Next.js: photos, signature, confirmation and the submission now post to the existing `/api/public/declarations`, whose checks (availability gate, honeypot, form token, Turnstile, per-IP rate limit, 40 MB cap, per-file type/size limits) are unchanged.
- The Jinja `/declaracion` route, its templates and its hand-run CSRF check are deleted; no public write endpoint remains outside the API's `X-Requested-With` check.
- nginx routes only `location = /declaracion` to Next; Next rewrites it and sends `X-Frame-Options: DENY`, `nosniff` and `Referrer-Policy: same-origin`.
- Photos, signature, terms and "Perdí mis placas" stay in memory only, and the draft in `localStorage` is cleared on a 201. No PII goes to logs or the console.
- There are no new dependencies, secrets or business data in the commits, and no raw HTML rendering.

## Findings
None.

## Notes
- The Next page for `/declaracion` does not send `Cache-Control: no-store`, which the old Jinja page did through `RESPONSE_HEADERS`. The page is a static shell with no customer data rendered on the server, and the API answers still send `no-store`, so this does not block. Adding it to `PUBLIC_FORM_HEADERS` in `frontend/next.config.ts` would match the old page exactly.
- `csrf_token` was dropped from `_EXCLUDED_RAW_KEYS` (app/declarations/submission.py:77). A client that posts that key now has it copied into `submitted_data`, but `raw_form` already copies any other attacker-chosen key, so the exposure is unchanged.
- Turnstile is loaded from the fixed `challenges.cloudflare.com` URL, and only when a site key is set. The signature is shown through an `<img src>` holding the in-memory data URL. The legal text is rendered as React text nodes from a bundled JSON file. None of these adds an XSS path.
- `frontend/e2e/declaration-stack.spec.ts` takes its credentials from the environment (`E2E_USERNAME` / `E2E_PASSWORD`) and has none hardcoded.
- build.md says the throwaway database `plates_e2e_69` was left behind. It holds only test data, but drop it.
