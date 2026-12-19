VERDICT: PASS

## Summary
- Adds the portal account base: migration 0023 plus init.sql (columns, account_tokens, login_attempts, customer role, portal.pedidos), and the cid/pwc token claims with strict decoding.
- shared/auth.py refuses portal and flagged tokens on staff endpoints in the spec's order; portal_required admits only cid tokens with portal.pedidos and passes customer_id from the token.
- PUT /api/auth/me/password runs in one transaction (hash, clear flag, revoke all refresh tokens, issue a new one); me returns must_change_password and customer through customers.service.
- Per-username login limit (login_limit.py, count since max(window, last success)) and the nginx per-IP limit are as specified; client_ip moved to shared with a re-export.
- Contract, docs and tests (tokens, decorators, portal flows, nginx, schema) are updated; checks.md passed.

## Findings
None.

## Notes
- deploy/nginx/nginx.conf header comment: the added sentence made one line much longer than its neighbours; a rewrap would read better.
- Failing-then-locked attempts are recorded too, so the lock extends while someone keeps trying; this matches the spec's assumption.
- nginx 429 body is nginx's default, not the JSON error shape (documented in the spec as accepted).
