ESCALATE

## Summary
- Adds `app/shared/storage.py`: a `Storage` protocol with `LocalStorage` (the `UPLOADS_DIR` folder) and `S3Storage` (boto3, path-style addressing), chosen by `STORAGE_BACKEND`. The default is `local`, so production behaves as it does today.
- Uploads, downloads, the photos ZIP, the signature read and both orphan-file cleanups now go through `get_storage()`. No migration, API, `openapi.json` or front-end change.
- The gate passed: `GATE: PASS` at 63ea1fe, 2720 tests. The code and security reviews both say `VERDICT: PASS` with no findings.
- Escalated because the change adds a runtime dependency (`boto3==1.45.3`) and six new environment variables, and every push to `main` deploys to production.

## Why
Every acceptance criterion is met. I spot-checked criteria 1, 2, 5 and 9 myself, and the change stays inside intake's Scope. But it adds a dependency and environment variables (`STORAGE_BACKEND`, `S3_*`). It also adds a startup `get_storage()` call that stops the app if `STORAGE_BACKEND` holds an unknown value. The rules always escalate a new dependency, and this project's rules say a person checks new environment variables before merge.

## Acceptance criteria
1. `UPLOADS_DIR` is read only in the local-backend config: met. I ran `rg -n "UPLOADS_DIR" app`. It matches only `app/shared/storage.py:103-104` (`local_root`).
2. `resolve_upload_path` and `uploads_dir(` appear only in `app/shared/uploads.py`: met. I ran the rg myself.
3. No direct unlink, read_bytes, write_bytes or archive.write calls in declarations, production or uploads: met, per build.md's rg. The diff agrees: `build_photos_zip` uses `writestr`, and the cleanups call `get_storage().delete(stored_key(...))`.
4. New tests in `tests/web/test_storage.py` cover LocalStorage, S3Storage under Stubber, `get_storage` and `send_stored_file` over a stub storage: met. build.md reports 21 tests, and they pass in the full gate run.
5. Existing upload and download tests are unchanged and pass: met. I checked that `git diff --stat origin/main...HEAD` is empty for `tests/web/test_uploads.py`, `tests/api` and both fixture files. The full suite passed.
6. A misconfigured `s3` backend stops the app at startup with a RuntimeError naming the missing variables, and the import works when `STORAGE_BACKEND` is unset: met, per build.md's run. The code in `get_storage()` and `app/web/app.py` matches.
7. `requirements.txt` pins `boto3==`, and `.env.example` has `STORAGE_BACKEND=local` plus the five empty `S3_*` keys: met. I saw the pin in the diff.
8. The docs listed in requirement 12 are updated, and `app/web/uploads.py` is gone from MIGRATION_PLAN: met. All of them appear in the diff stat.
9. No migration, `init.sql`, `openapi.json` or `frontend/` change: met. I checked: the diff stat for those paths, and for `docker-compose.yml`, `web.Dockerfile` and `.github`, is empty.

## For the human
Recommendation: don't merge yet. The code looks right and every check is green. Check these points first, because merging deploys to production:

1. **New dependency.** `boto3==1.45.3` (it also brings in botocore and s3transfer) is added to `requirements.txt`. Make sure the production image build installs it and the image size is acceptable.
2. **New environment variables and a startup check.** `STORAGE_BACKEND` and `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`. `app/web/app.py` now calls `get_storage()` at import. Make sure the production `ENV_FILE_B64` either leaves `STORAGE_BACKEND` unset or sets it to `local`. Any other value, or `s3` without every `S3_*` variable, stops the web container at startup.
3. **Before anyone switches to `s3` (the MinIO follow-up, not this PR).** The reviewers noted that `_read_signature` (`app/declarations/service.py`) and the delivery-signature cleanup (`app/production/api.py`, about line 320) don't catch `ClientError`/`BotoCoreError`. On `s3`, a failure there would return a 500 instead of being handled. None of this affects the `local` backend.
4. **Upload and download path.** Uploaded files include personal data, so try a public declaration and a delivery signature on the local stack. Submit one, then download the PDF, the photos ZIP and the signature, and check that downloads still return 404 for missing files and keep the `nosniff` and `no-store` headers.

Files to look at: `app/shared/storage.py`, `app/shared/uploads.py`, `app/web/app.py`, `app/declarations/service.py`, `app/declarations/submission.py`, `app/production/api.py`, `requirements.txt`, `.env.example`, `docs/ARCHITECTURE.md`.
