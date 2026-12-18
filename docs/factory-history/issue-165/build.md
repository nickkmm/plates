STATUS: READY

# Build: Storage module with local and S3 backends

## Summary
- New `app/shared/storage.py`: `Storage` protocol, `LocalStorage` (UPLOADS_DIR) and `S3Storage` (boto3, path-style), chosen by `STORAGE_BACKEND` (default `local`).
- Uploads save through `get_storage()` and downloads stream from it; `stored_key()` validates stored names.
- The photos ZIP, signature read and both orphan-file cleanups use `Storage`; `UPLOADS_DIR` is read only in `storage.local_root()`.
- A misconfigured `s3` backend stops the app at startup with a `RuntimeError` naming each missing `S3_*` variable.
- Draft PR: https://github.com/nickkmm/plates/pull/269

## Changes
- `app/shared/storage.py` (new): `Storage`, `LocalStorage` (rejects empty, `/`, `\\`, `.`, `..` keys with `ValueError`), `S3Storage` (put/get/delete/head_object; NoSuchKey/404 -> `FileNotFoundError`/False), `local_root()`, `get_storage()` (env read per call; S3 client cached per setting values via `lru_cache`).
- `app/shared/uploads.py`: `_store` saves via `get_storage()` with the content type; new `stored_key()`; `uploads_dir()` uses `local_root()`; `resolve_upload_path()` uses `stored_key`; both documented as local-only helpers; `send_stored_file` opens the key from storage and streams it with `send_file(stream, ...)`, same headers and 404s; module docstring updated.
- `app/declarations/service.py`: `build_photos_zip` reads through storage and `archive.writestr`; `_read_signature` reads through storage.
- `app/declarations/submission.py`: `_delete_files` uses `get_storage().delete(stored_key(name))`, also catches `BotoCoreError`/`ClientError`.
- `app/production/api.py`: unrecorded-signature cleanup uses `get_storage().delete(stored_key(...))`.
- `app/web/app.py`: `get_storage()` called at module level after the JWT_SECRET check.
- `requirements.txt`: `boto3==1.45.3`; `pyproject.toml`: `boto3.*`, `botocore.*` in the ignore_missing_imports override.
- `tests/conftest.py`: pops `STORAGE_BACKEND`. `tests/web/test_storage.py` (new): 21 tests.
- Docs: `.env.example` (File storage block), `docs/ARCHITECTURE.md` (File storage paragraph), `docs/PRODUCTION.md` step 5, `docs/LOCAL_DEVELOPMENT.md` (UPLOADS_DIR row, new STORAGE_BACKEND and S3_* rows), `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `app/shared/__init__.py`, `CLAUDE.md`.

## Acceptance criteria
1. [x] `rg -n "UPLOADS_DIR" app`: only `app/shared/storage.py` lines 103-104 (`local_root` docstring and its `os.environ.get`).
2. [x] `rg -n "resolve_upload_path|uploads_dir\(" app`: only `app/shared/uploads.py`.
3. [x] `rg -n "\.unlink\(|read_bytes\(|write_bytes\(|archive\.write\(" app/declarations app/production app/shared/uploads.py`: no matches.
4. [x] `pytest tests/web/test_storage.py tests/web/test_uploads.py -q`: 78 passed (Local round trip/rejection, S3 Stubber calls with `assert_no_pending_responses`, get_storage selection/errors, send_stored_file over a stub storage).
5. [x] `git diff origin/main -- tests/web/test_uploads.py tests/api tests/declaration_fixtures.py tests/public_declaration_fixtures.py`: empty (0 lines); those suites pass in the gate --quick run.
6. [x] With `STORAGE_BACKEND=s3` and no S3_* vars: exit 1, `RuntimeError: STORAGE_BACKEND=s3 requires these env vars: S3_ENDPOINT_URL, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION.` With it unset: exit 0.
7. [x] `requirements.txt` has `boto3==1.45.3`; `.env.example` has `STORAGE_BACKEND=local` and the five empty `S3_*` keys.
8. [x] All requirement 12 docs updated; `rg -n "app/web/uploads.py" docs/MIGRATION_PLAN.md` finds nothing.
9. [x] `git diff --stat origin/main` lists no migration, `init.sql`, `openapi.json` or `frontend/` file.

## Validation
- `factory/bin/gate 072-add-the-storage-module --quick` on test_storage, test_uploads, test_declarations_api, test_production_api, test_order_drafts_api, test_declaration_downloads, test_declarations (core), test_public_routes, test_production (core and web): ruff PASS, mypy PASS, 626 passed.
- `ruff check` on the changed files: pass.
- Worktree `.venv` reinstalled from `requirements-dev.txt` (boto3 1.45.3).

## Log
### Round 1
Implemented the spec: storage module, uploads/callers moved to it, startup check, boto3 dependency, conftest isolation, new tests, docs. Fixed two ruff findings (import order in service.py, `zip(strict=True)`). Committed in two commits, pushed, opened draft PR #269.
