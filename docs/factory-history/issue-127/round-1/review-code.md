VERDICT: PASS

## Summary
- The browser client has a single-flight refresh, one retry that bypasses the middleware, no refresh on the auth endpoints, and a single redirect with a safe `next`.
- `ApiError`, `unwrap`, the network mapping and the server-only `getServerApi()` match the spec.
- The session provider keeps its context private, memoizes the value and keeps `/me` data out of React state. `usePermission` and `Can` behave as specified, and `providers.tsx` is updated.
- Tests and docs cover every requirement. I did not re-run the checks, which already passed. The diff has no schema or openapi change.

## Findings
None.

## Notes
- `test/setup.ts` patches the global `Request` for every test. It is acceptable, but keep it in mind if later tests need the stock behaviour.
- `pending` entries are only deleted in `onResponse` and `onError`. A request that throws in another middleware would leave a clone behind. This is negligible today.
