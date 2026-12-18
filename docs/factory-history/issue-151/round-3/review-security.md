VERDICT: PASS

## Summary
- Round 3 is a second merge of origin/main (#268: the Next.js public declaration form, which retired the Jinja `/declaracion`) into this branch. One test also moved to `/records/search-pdf`. The round-2 review had no findings, so nothing needed fixing.
- Against origin/main, the merged result touches no public-declaration security code. `public_api.py`, `submission.py`, `antispam.py` and `app/web/csrf.py` are identical to main. Turnstile, the honeypot, the signed token, the per-IP limit, the 40 MB cap and the photo type checks are as #268 left them.
- In `app/web/app.py`, neither `ingest_bp` nor `public_declaration_bp` is registered. `next.config.ts` keeps #268's rewrite and `PUBLIC_FORM_HEADERS`, with this PR's two fixed-target `/ingest` redirects beside them. `pos.conf` is unchanged: relative 301s with `absolute_redirect off`.
- The API changes from rounds 1 and 2 are unchanged. The drafts and orders endpoints still require `orders.capture` and `X-Requested-With`, and keep the 12 MB limit. The `409 declaration_unusable` body carries `attended_order`.
- No migration, no new dependency, and no `.env`, keys, `dozzle_users.yml` or business data in the diff.

## Findings
None.

## Notes
- The moved test (`tests/web/test_records_search_pdf.py`, a 4 MB pedido is not refused with a 413) still checks that the global 12 MB cap holds for the remaining Flask upload.
- The round-1 and round-2 notes still hold. The canonical-name `customer_id` match and `attended_order` only reach `orders.capture` users, who could already read that data. Banner text renders as React text, and its links are built from numeric ids only.
