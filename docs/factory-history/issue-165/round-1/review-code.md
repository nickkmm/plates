VERDICT: PASS

## Summary
- Adds app/shared/storage.py with the Storage protocol, LocalStorage and S3Storage, chosen by get_storage() from STORAGE_BACKEND.
- uploads.py now saves and streams through the storage. The photos ZIP, signature read and both orphan cleanups moved too, so UPLOADS_DIR is read only in storage.local_root().
- The app checks the storage settings at startup, and an s3 backend with missing S3_* variables fails with a RuntimeError that names them.
- Tests in tests/web/test_storage.py and the docs match the spec, the existing upload tests are untouched, and checks passed (2720 tests).

## Findings
None.

## Notes
- _read_signature in app/declarations/service.py catches only UploadError and OSError. Once s3 is on, a ClientError or BotoCoreError would propagate instead of returning None. The same applies to the cleanup in app/production/api.py. Nothing breaks on the local backend, so this fits the MinIO follow-up task.
- send_file over an S3 StreamingBody gives no Content-Length or ETag. The spec accepts this.
