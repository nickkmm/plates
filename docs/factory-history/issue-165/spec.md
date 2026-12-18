# Storage module with local and S3 backends

> Issue #165: Add the storage module with local and S3 backends

## Summary
- Add `app/shared/storage.py`: a `Storage` protocol, `LocalStorage` (today's `UPLOADS_DIR` folder) and `S3Storage` (pinned `boto3`), chosen by `STORAGE_BACKEND`, default `local`.
- `app/shared/uploads.py` keeps its validation and random names but saves and serves through `Storage`. The stored name stays the object key, so no database or migration changes.
- The three callers that touch upload paths directly (declaration PDF and photos ZIP, failed-submission cleanup, failed delivery cleanup) move to `Storage` too, so after this `UPLOADS_DIR` is read in one place only.
- With `s3` chosen, the app refuses to start when an `S3_*` setting is missing. Production stays on `local` until the MinIO task.
- Tests: `LocalStorage` round trips, `S3Storage` with `botocore.stub.Stubber` (no network), the startup error. Every existing upload and download test passes unchanged.

## Context
- `app/shared/uploads.py` is the one file-storage module today:
  - `uploads_dir()` reads `UPLOADS_DIR` (default `/srv/uploads`) and creates the folder.
  - `_store(content, extension)` writes `<uuid4 hex>.<ext>` into it.
  - `save_pdf`, `save_signature_png`, `save_signature_file` and `save_photo` validate the upload and call `_store`.
  - `resolve_upload_path(name)` checks the name against `_STORED_NAME_RE` (`[0-9a-f]{32}\.(pdf|png|jpg|webp)`), raises `UploadError` when it doesn't match, and returns `uploads_dir() / name`.
  - `send_stored_file(stored_name, mimetype)` returns 404 for a missing or malformed name or a missing file, types a photo by its extension (`PHOTO_MIMETYPES`) and serves it with `send_file(path)`: inline, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- Code outside `uploads.py` that uses a disk path today:
  - `app/declarations/service.py`: `build_photos_zip` (about line 1074) uses `resolve_upload_path`, `path.is_file()` and `archive.write(path, ...)`. `_read_signature` (about line 1094) uses `resolve_upload_path` and `path.read_bytes()`, and returns None on `UploadError` or `OSError`.
  - `app/declarations/submission.py`: `_delete_files` (about line 238) calls `resolve_upload_path(name).unlink(missing_ok=True)` and logs a warning on `UploadError` or `OSError`.
  - `app/production/api.py` (about line 319): removes the signature it could not record with `resolve_upload_path(signature_key).unlink(missing_ok=True)`.
  - The downloads in `app/declarations/api.py` (lines 388 and 409) and `app/production/api.py` (line 346) already go through `send_stored_file`.
- Startup checks live at module level in `app/web/app.py` (about lines 164 to 180): `SECRET_KEY` and `JWT_SECRET` raise `RuntimeError` when missing. The new storage check follows the same pattern.
- Tests that rely on the local layout:
  - `tests/web/test_uploads.py` sets `UPLOADS_DIR` per test and calls `uploads.uploads_dir()` and `uploads.resolve_upload_path()` directly. It expects `resolve_upload_path(name) == upload_root / name`, and `test_uploads_dir_created_on_demand` expects the folder to be created by `uploads_dir()`.
  - `tests/declaration_fixtures.py` (`_store`), `tests/api/test_declarations_api.py`, `tests/api/test_production_api.py`, `tests/api/test_order_drafts_api.py` and `tests/public_declaration_fixtures.py` set `UPLOADS_DIR` with `monkeypatch` per test and write or read files straight in that folder.
  - `tests/api/test_declarations_api.py` (about lines 813 to 843) checks that a traversal-looking stored name (`../secret.png`) is never read or served.
  - So the local backend must read `UPLOADS_DIR` at call time (no cached root) and keep keys as plain file names directly under the root.
  - `tests/conftest.py` already clears environment variables the suite must not inherit (the SMTP ones).
- Dependencies are in `requirements.txt`, pinned with `==` and a comment per runtime dependency. Mypy is configured in `pyproject.toml`; libraries without types get an `ignore_missing_imports` override (about line 94).
- Docs that describe uploads or their settings:
  - `docs/ARCHITECTURE.md`, "Deployment (Docker Compose)".
  - `docs/PRODUCTION.md`, "The full flow", step 5: the delivery signature.
  - `docs/LOCAL_DEVELOPMENT.md`: the environment variable table, where the `UPLOADS_DIR` row names `app/shared/uploads.py`.
  - `docs/WEB.md`, about lines 12 to 14: lists `resolve_upload_path` and `UPLOADS_DIR` in `app/shared/uploads.py`.
  - `docs/MIGRATION_PLAN.md`, "Phase 5": still names `app/web/uploads.py`.
  - `.env.example` and `app/shared/__init__.py` (the docstring that lists the shared modules).
  - `CLAUDE.md`: the `app/shared/` bullet.

## Requirements
1. **The module.** New `app/shared/storage.py` (it imports only the standard library, `boto3`/`botocore` and `app.shared`) defines:
   - `Storage`, a `typing.Protocol` with `save(key: str, data: bytes, content_type: str) -> None`, `open(key: str) -> BinaryIO` (a readable binary stream the caller closes), `delete(key: str) -> None` and `exists(key: str) -> bool`.
   - The same rules for both backends: `open` of a missing key raises `FileNotFoundError`, `delete` of a missing key does nothing, and `exists` returns False for a missing key.
2. **`LocalStorage(root: Path)`** keeps today's behaviour:
   - `save` creates `root` (with its parents) when needed and writes `root / key`.
   - `open` opens the file for binary reading.
   - `delete` calls `unlink(missing_ok=True)`.
   - `exists` returns `(root / key).is_file()`.
   - It ignores `content_type`.
   - Every method raises `ValueError` for a key that is empty or is not one plain file name: it contains `/` or `\\`, or it is `.` or `..`. This is defence in depth under the stored-name regex.
3. **`S3Storage(endpoint_url, bucket, access_key, secret_key, region)`**:
   - Builds a `boto3` S3 client with those values and path-style addressing (`botocore.config.Config(s3={"addressing_style": "path"})`), and keeps it on the instance.
   - `save` calls `put_object(Bucket=bucket, Key=key, Body=data, ContentType=content_type)`.
   - `open` calls `get_object(Bucket, Key)` and returns its `Body`. When the error code is `NoSuchKey` or `404`, it raises `FileNotFoundError`.
   - `delete` calls `delete_object(Bucket, Key)`.
   - `exists` calls `head_object(Bucket, Key)`. A `404`/`NoSuchKey`/`NotFound` error gives False. Any other `ClientError` propagates.
4. **`get_storage() -> Storage`** reads the environment when it is called, never at import:
   - `STORAGE_BACKEND` unset or blank means `local`.
   - `local` returns a `LocalStorage` rooted at `UPLOADS_DIR` (default `/srv/uploads`).
   - `s3` returns an `S3Storage` from `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION`.
   - Any other value raises `RuntimeError`.
   - With `s3`, a missing or blank setting raises `RuntimeError` whose message names every missing variable. The message is English and never contains a secret value.
   - The result may be cached only keyed on the setting values it was built from, so a test that changes `UPLOADS_DIR` with `monkeypatch` gets the new root.
   - This is the only place in `app/` that reads `UPLOADS_DIR`.
5. **Startup check.** `app/web/app.py` calls `get_storage()` once at module level, next to the `SECRET_KEY`/`JWT_SECRET` checks, with a short comment. A misconfigured `s3` backend then stops the app at startup with the error from requirement 4. Calling it with `local` creates no folder and makes no network call.
6. **`app/shared/uploads.py` stores through `Storage`:**
   - `_store` calls `get_storage().save(name, content, content_type)`. The content type is `application/pdf` for `pdf`, and the matching `PHOTO_MIMETYPES` value for `png`, `jpg` and `webp`.
   - Validation, size limits, messages, uuid4 names and `_STORED_NAME_RE` are unchanged. The returned name is the object key.
   - A new public helper `stored_key(name) -> str` returns `name` when it matches `_STORED_NAME_RE` and raises `UploadError("Archivo no encontrado.")` otherwise, the same check as `resolve_upload_path` today.
   - `uploads_dir()` and `resolve_upload_path()` stay, with the same behaviour, so `tests/web/test_uploads.py` passes unchanged:
     - `uploads_dir()` takes its folder from `storage.py` (for example a `local_root()` helper there) instead of reading `UPLOADS_DIR` itself.
     - `resolve_upload_path` uses `stored_key`.
     - Their docstrings say they are local-disk helpers that no application code may use for I/O.
   - The module docstring describes the new flow.
7. **`send_stored_file` streams from `Storage`:**
   - It validates with `stored_key` and opens the key with `get_storage().open`. A malformed name, a missing name or `FileNotFoundError` gives `abort(404)`.
   - It sends the stream with `send_file(stream, mimetype=..., as_attachment=False)` or an equivalent streaming `Response` that closes the stream.
   - It keeps the `nosniff` and `no-store` headers and the photo-mimetype-by-extension rule (taken from the key's extension, 404 when unknown).
   - There are no pre-signed URLs and no redirects.
8. **The direct callers go through `Storage`:**
   - `app/declarations/service.py`: `build_photos_zip` reads each photo with `get_storage().open(key)` and adds it with `archive.writestr(f"{entry_name}.{extension}", data)`. It skips a malformed name or a missing file, the same as today. `_read_signature` reads the bytes through `Storage` and still returns None for no name, a malformed name, or a missing or unreadable file.
   - `app/declarations/submission.py`: `_delete_files` calls `get_storage().delete(stored_key(name))` and keeps its warning log on failure. Widen the caught exceptions to include the S3 client errors (`botocore.exceptions.BotoCoreError`, `ClientError`).
   - `app/production/api.py`: the cleanup of an unrecorded signature calls `get_storage().delete(stored_key(signature_key))`.
   - Docstrings that mention `resolve_upload_path` are updated.
   - After this, no code in `app/` calls `resolve_upload_path` or `uploads_dir` outside `app/shared/uploads.py`.
9. **Dependency:**
   - Add `boto3==<current release>` to `requirements.txt` with a one-line comment (runtime: the S3 storage backend, `app/shared/storage.py`).
   - Add `boto3.*` and `botocore.*` to a `pyproject.toml` mypy `ignore_missing_imports` override, unless the builder adds pinned stub packages to `requirements-dev.txt` instead.
   - Reinstall the worktree `.venv` so the checks see it.
10. **Test isolation.** `tests/conftest.py` makes the suite run on the local backend whatever the developer's environment holds: it removes or sets `STORAGE_BACKEND` the same way it clears the SMTP variables.
11. **New tests** in `tests/web/test_storage.py` (or `tests/core/`, next to similar no-DB unit tests):
    - `LocalStorage`: a save/open/exists/delete round trip under `tmp_path`, the root created on demand, `delete` of a missing key, `open` of a missing key raising `FileNotFoundError`, and `ValueError` for `../x`, `a/b` and ``.
    - `S3Storage` with `botocore.stub.Stubber` on its client and dummy credentials and endpoint (no network): `put_object` with the right Bucket, Key, Body and ContentType; `get_object` returning the body; `get_object` `NoSuchKey` giving `FileNotFoundError`; `delete_object`; `head_object` success giving True and 404 giving False. Each test ends with `stubber.assert_no_pending_responses()`.
    - `get_storage()`: unset means `LocalStorage` at `UPLOADS_DIR`; `s3` with every setting means `S3Storage`; `s3` without `S3_BUCKET` and `S3_SECRET_ACCESS_KEY` raises `RuntimeError` naming both; an unknown backend raises `RuntimeError`.
    - `send_stored_file` with a stub `Storage` (monkeypatched `get_storage`): it streams the stub's bytes with the existing headers, and gives 404 when the stub raises `FileNotFoundError`. This shows downloads do not depend on the local disk.
12. **Config and docs:**
    - `.env.example`: a "File storage" block with `STORAGE_BACKEND=local` and empty `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION`, each with a short comment. `UPLOADS_DIR` stays, described as the folder of the `local` backend.
    - `docs/ARCHITECTURE.md`, "Deployment (Docker Compose)": a short "File storage" paragraph. It covers `app/shared/storage.py`, the two backends, `STORAGE_BACKEND` (`local` in production until the MinIO task), the private bucket, downloads streaming through the API after the permission check, and no pre-signed URLs.
    - `docs/PRODUCTION.md`, step 5: the signature file is stored through the storage module, by its key in `order_deliveries.signature_key`.
    - `docs/LOCAL_DEVELOPMENT.md`, environment table: the `UPLOADS_DIR` row points to `app/shared/storage.py` (local backend only). New rows cover `STORAGE_BACKEND` and the five `S3_*` variables, required only with `s3`, `RuntimeError` at startup, and in production in the `ENV_FILE_B64` secret once switched.
    - `docs/WEB.md`, lines 12 to 14: name `stored_key` and `app/shared/storage.py` instead of `resolve_upload_path` and `UPLOADS_DIR`.
    - `docs/MIGRATION_PLAN.md`, "Phase 5": `app/web/uploads.py` becomes `app/shared/uploads.py`.
    - `app/shared/__init__.py` docstring and the `app/shared/` bullet in `CLAUDE.md`: add `storage.py`.

## Acceptance criteria
1. `rg -n "UPLOADS_DIR" app` matches only `app/shared/storage.py`, and only inside the local-backend configuration (`get_storage` or its `local_root` helper).
2. `rg -n "resolve_upload_path|uploads_dir\(" app` matches only `app/shared/uploads.py`.
3. `rg -n "\.unlink\(|read_bytes\(|write_bytes\(|archive\.write\(" app/declarations app/production app/shared/uploads.py` finds no upload file I/O. Every save, read and delete goes through `get_storage()`.
4. `.venv/Scripts/python -m pytest tests/web/test_storage.py -q` (or wherever the new tests live) passes. It covers the `LocalStorage` round trip and key rejection, the `S3Storage` `put_object`/`get_object`/`delete_object`/`head_object` calls with the right Bucket and Key under `Stubber` with no pending responses, the `get_storage` selection and its `RuntimeError` naming the missing `S3_*` variables, and `send_stored_file` over a stub storage.
5. `git diff origin/main -- tests/web/test_uploads.py tests/api tests/declaration_fixtures.py tests/public_declaration_fixtures.py` is empty, and those tests pass with `STORAGE_BACKEND` unset.
6. In the worktree venv with no other storage variables set, `STORAGE_BACKEND=s3 SECRET_KEY=x JWT_SECRET=y .venv/Scripts/python -c "import app.web.app"` exits non-zero with a `RuntimeError` naming `S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION`. The same command with `STORAGE_BACKEND` unset imports without error.
7. `requirements.txt` contains a `boto3==` line, and `.env.example` contains `STORAGE_BACKEND=local` and the five `S3_*` keys with empty values.
8. `docs/ARCHITECTURE.md`, `docs/PRODUCTION.md`, `docs/LOCAL_DEVELOPMENT.md`, `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `app/shared/__init__.py` and `CLAUDE.md` contain the updates in requirement 12. `rg -n "app/web/uploads.py" docs/MIGRATION_PLAN.md` finds nothing.
9. No file under `app/migrations/`, `init.sql`, `openapi.json` or `frontend/` changes: `git diff --stat origin/main` lists none of them.

## Out of scope
- The MinIO container, any `docker-compose.yml` or `web.Dockerfile` change, and switching production to `s3`.
- The script that copies `/srv/uploads` into the bucket, and the `scripts/backup_plates.sh` / `docs/BACKUPS.md` changes.
- Pre-signed URLs and redirects to the bucket.
- Any database column, migration or rename of the stored-name columns (`declarant_signature_path` and friends stay as they are).
- Changing upload validation, size limits, error messages or download response codes.
- Any API, `openapi.json` or front-end change.
- A storage fallback (for example reading from local when S3 misses), retries, multipart uploads, or settings beyond the six named variables.

## Assumptions
- All five `S3_*` settings are required when `STORAGE_BACKEND=s3`, `S3_ENDPOINT_URL` and `S3_REGION` included. The issue lists them together and the target is MinIO, which always needs an endpoint.
- Path-style addressing is always used. MinIO on an internal Docker hostname does not support virtual-host-style bucket URLs, and path style also works on AWS S3.
- A missing object raises `FileNotFoundError` in both backends, so the existing `OSError` handling in the callers keeps working without a new exception type.
- `uploads_dir()` and `resolve_upload_path()` stay as local-only helpers, because the issue requires the existing upload tests to pass unchanged and `tests/web/test_uploads.py` calls both directly. The `UPLOADS_DIR` read itself moves to `storage.py` to meet criterion 3.
- `get_storage()` is called at startup with no extra connectivity check (no `head_bucket`). The issue asks only that missing settings fail clearly, and a network call at import would slow down every test and dev start.
- Streamed downloads may lose `Content-Length`/`ETag` compared with `send_file(path)`. No existing test or client relies on them, and the files are small and served with `no-store`.
