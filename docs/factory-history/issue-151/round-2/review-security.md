VERDICT: PASS

## Summary
- Round 2 is a merge of origin/main (#266, the Next.js duplicates review, which retired /review) into this branch, plus Flask tests moved off /review and /ingest as sample pages. The round-1 review had no findings, so nothing needed fixing.
- The merge resolution keeps the security-relevant parts of both sides. The `ingest` blueprint stays unregistered, and the `review` route and template stay deleted. `NAV_ITEMS` points to `/orders/new` under `orders.capture`. `pos.conf` and `duplicates.conf` both exist, and `/ingest` redirects are relative, with `absolute_redirect off` and fixed targets.
- The branch's API changes are unchanged since round 1. The drafts and orders endpoints keep `orders.capture`/`records.view`, `X-Requested-With`, the 12 MB upload limit and `no-store`. The 409 `declaration_unusable` body now carries `attended_order`, which the drafts API already returned.
- The moved tests keep what they checked. CSRF is still rejected and accepted on `/records/<id>/save` and on the `/records/search-pdf` upload (header and form field). Login-required, stale-session, deactivation, role-change and admin-always tests now use pages that still exist.
- No migration, no new dependency, and no secrets, `.env`, keys or business data in the diff.

## Findings
None.

## Notes
- The round-1 notes still hold. The canonical-name match of `customer_id` can show an existing customer's stored data to an `orders.capture` user who could already read it. The attending order's id and number go to a capture-only user, as the drafts endpoint already did. API messages are rendered as React text, and the banner links are built from numeric ids only.
- The role-change test now creates a custom inventory-only role, since every remaining Flask page needs `records.view`. It still proves that a role change takes effect only after the access-token refresh.
