DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a storage module with local-disk and S3 backends, chosen by configuration, under every upload and download.
- The default stays `local`, so production keeps writing to `UPLOADS_DIR` until the MinIO task switches it over.
- Its dependency #163 is merged, so this can start now.
- Rated high risk because every stored file (declaration PDFs, photos, signatures, delivery signatures) and the S3 credentials pass through it.

## Scope
Build `app/shared/storage.py` as the issue describes:
- A `Storage` protocol with `save(key, data, content_type)`, `open(key)` (a readable stream), `delete(key)` (no error when the key is missing) and `exists(key)`.
- `LocalStorage(root)`: today's behaviour. It writes into `UPLOADS_DIR` (default `/srv/uploads`), creating the folder if needed.
- `S3Storage(endpoint_url, bucket, access_key, secret_key, region)`, built on a pinned `boto3`. It calls `put_object`, `get_object`, `delete_object` and `head_object`. A missing object (404) gives "not found" (`exists` returns False, `open` raises).
- `get_storage()` reads `STORAGE_BACKEND=local|s3` (default `local`) and the `S3_*` settings lazily. When `s3` is chosen and a setting is missing, the app stops at startup with a clear (English, developer-facing) error that names the missing variable. The new variables go in `.env.example`.
- `app/shared/uploads.py` keeps its validation, size limits, random uuid names and the stored-name regex. It saves through `Storage`, and the stored name is the object key, so no database row or migration changes. `send_stored_file` streams from `Storage` and keeps its headers (inline, `nosniff`, `no-store`), its 404 for missing or malformed names and its photo mimetype rule.
- Every place that uses an upload's path today must go through `Storage`, using its key, instead of a path on disk:
  - the declaration PDF reads the declarant signature and the photos in `app/declarations/service.py`;
  - `app/declarations/submission.py` removes the files of a failed submission;
  - `app/production/api.py` removes a delivery signature it could not record.

  After this, `UPLOADS_DIR` is read only by the `LocalStorage` configuration (acceptance criterion 3).
- Tests: `LocalStorage` save/open/delete/exists, `S3Storage` tested with `botocore.stub.Stubber` (right bucket and key, nothing over the network), and the startup error for incomplete S3 settings. Every existing upload and download test passes unchanged on the local backend.
- Docs: `docs/ARCHITECTURE.md` and `docs/PRODUCTION.md` (the new variables, and `local` as the default for now). Also update the comment in `docs/MIGRATION_PLAN.md` that names `app/web/uploads.py`.

Left out, as the issue says: the MinIO container, copying the existing files into the bucket, the backup changes and pre-signed URLs. Production keeps `STORAGE_BACKEND=local` until that next task.

## Why
The issue is precise, matches `docs/MIGRATION_PLAN.md`, "Phase 5", and fits in one PR. All file I/O already goes through `app/shared/uploads.py` (`_store`, `resolve_upload_path`, `send_stored_file`), plus three callers that use paths directly (listed above). Risk is high because a mistake in the save or download path could lose or expose customer identity documents, and the change also adds a new credentialed dependency. Defaulting to `local` and keeping the existing tests unchanged keep that risk manageable.

## Questions
