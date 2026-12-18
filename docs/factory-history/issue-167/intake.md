DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: yes

## Summary
- Accepted: extend the nightly backup to the uploads bucket and copy each night's backups off the VPS, plus restore docs.
- Small change to the scope: the bucket now runs on SeaweedFS (`plates-seaweedfs`), not MinIO, so the backup reads it over S3 with any S3 client instead of depending on MinIO tooling.
- Dependency #166 (the bucket container) is already on `main`.
- Risk is medium: no app code changes, but this handles production data, credentials and remote deletion (retention).

## Scope
Build:
- `scripts/backup_plates.sh` keeps today's database dump (verified with `pg_restore -l`) and adds a **bucket backup**. It copies every object of `S3_BUCKET` from `plates-seaweedfs` over the internal Docker network into a dated `plates_bucket_<stamp>.tar.gz` next to the dump. The archive is checked with `gzip -t` and written via `.tmp` then `mv`, the same way as today, so a failed run never leaves something that looks like a valid backup. Use any S3 client image that works with SeaweedFS (`minio/mc`, `rclone` or `amazon/aws-cli`) and read the bucket's credentials from the stack's `.env`. Never print them or pass them on a command line.
- The old uploads-volume archive stays while the `plates_uploads` volume exists. Skip it cleanly when the volume is gone instead of failing.
- Local retention (`KEEP_DAYS`) also covers the new bucket archives.
- **Off-site copy**: after the local backup succeeds, copy that run's new files to `BACKUP_REMOTE` (rclone preferred). The remote and its credentials come from `/etc/plates-backup.env`, a root-only file outside the repo. The script refuses to use the file if others can read it. Old copies on the remote are pruned after a configurable number of days. If `BACKUP_REMOTE` is unset, or the copy fails, the script prints a loud warning and exits non-zero after the local backup is done, so cron mail and logs show it.
- `docs/BACKUPS.md` covers what is backed up, where it is kept (local and remote), the format of `/etc/plates-backup.env` and the cron line. It gives exact commands to restore the database and to restore the bucket into `plates-seaweedfs` (from a local or remote archive), and explains how to test a restore without touching production.
- `bash -n` passes and `shellcheck` shows no errors. Show the output in the PR, or add the check to CI if that is cheap.

Left out: choosing and paying for the off-site provider, installing the cron job and `/etc/plates-backup.env` on the VPS (manual steps, documented only), and removing the uploads volume.

## Why
The current `scripts/backup_plates.sh` backs up only the database and the `plates_uploads` volume. Once uploads move to the bucket (`docs/MIGRATION_PLAN.md`, Phase 5), the files would not be backed up, and everything is kept on the same VPS. The issue's plan is clear and fits one PR. The only change is that `docker-compose.yml` and the Phase 5 notes show SeaweedFS replaced MinIO, so the spec should not assume MinIO.
