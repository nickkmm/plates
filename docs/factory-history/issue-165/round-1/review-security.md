VERDICT: PASS

## Summary
- Adds `app/shared/storage.py` (a `Storage` protocol, `LocalStorage` and `S3Storage` on boto3), chosen by `STORAGE_BACKEND` (default `local`). Uploads, downloads, the photos ZIP and the cleanup of orphan files now all go through it.
- Access control is unchanged: no new routes. Downloads still go through the existing authenticated `/api/declarations` and `/api/production-orders` handlers via `send_stored_file`. There are no pre-signed URLs and no redirects to the bucket.
- Every caller still checks stored names against the uuid4 regex (`stored_key`) before any read or delete, and `LocalStorage` adds its own check that rejects `/`, `\\`, `.`, `..` and empty keys.
- The startup `RuntimeError` names only the missing variables and never prints a value. `.env.example` has empty `S3_*` values, and no secrets or business data are committed.
- New dependency: `boto3==1.45.3` (it brings in botocore and s3transfer). It is AWS's own maintained SDK and the S3 backend needs it.

## Findings
None.

## Notes
- `app/production/api.py:320`: the cleanup of an unrecorded signature calls `get_storage().delete(...)` without catching errors. On `s3`, if the bucket can't be reached, the request fails with a 500 instead of the 409 conflict. That was already true of `unlink` on local disk. It doesn't leak data, but once production moves to `s3` it could use the same catch-and-warn as `_delete_files`.
- `S3Storage` does not validate keys itself and relies on the callers' `stored_key` check. Every current caller does this. Keep it that way, or add the same check as `LocalStorage`, before a future caller passes keys straight through.
- `S3Storage.open` and `build_photos_zip` let any S3 error other than not-found propagate (for example AccessDenied or a connection error). Make sure the app's 500 handler keeps the botocore message (bucket and key) out of the response body. It contains no customer personal data.
- With `s3`, the access and secret keys are kept in memory as `lru_cache` keys on `_s3_storage`. They are not logged or exposed. This is fine.
