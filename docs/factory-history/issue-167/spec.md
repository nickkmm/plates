# Back up the SeaweedFS bucket and copy the backups off the VPS

> Issue #167: Back up the bucket and copy the backups off the VPS

## Summary
- `scripts/backup_plates.sh` gains a nightly archive of the uploads bucket (`S3_BUCKET` in `plates-seaweedfs`), verified and written atomically like the database dump.
- After a successful local backup, the run's new files are copied off the VPS with rclone to `BACKUP_REMOTE`, configured in the root-only `/etc/plates-backup.env`, with retention on the remote.
- A missing remote or a failed copy is loud: a warning and a non-zero exit after the local backup is done.
- `docs/BACKUPS.md` is rewritten to cover what is backed up, where, the env file, the cron line and exact restore and restore-test commands.
- Intake rescoped: the bucket is SeaweedFS, not MinIO, so nothing depends on MinIO tooling.

## Context
- `scripts/backup_plates.sh` (run as root by cron at 02:45 on the VPS from `/opt/plates`) today writes to `/var/backups/plates`:
  - `plates_db_<stamp>.dump`: `docker exec plates-db-1 pg_dump -Fc` into `.tmp`, checked with `pg_restore -l`, then `mv`.
  - `plates_uploads_<stamp>.tar.gz`: tar of the `plates_plates_uploads` volume's host mountpoint, `gzip -t`, then `mv`.
  - `find -mtime +KEEP_DAYS -delete` (30 days) for both patterns, and a one-line `Backup OK` summary.
  - It runs with `set -euo pipefail`.
- `docker-compose.yml`: `plates-seaweedfs` (`chrislusf/seaweedfs:4.58`) serves S3 on port 8333, only on the `internal` network (with the compose project `plates` in `/opt/plates`, the Docker network is `plates_internal`), no published port. Its one S3 identity is the app's (`S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`), allowed Read, Write and List on `S3_BUCKET`. These values, plus `S3_REGION`, live in `/opt/plates/.env` (see `.env.example`, "File storage"). `plates_uploads` (volume `plates_plates_uploads`) still exists.
- `docs/ARCHITECTURE.md`, "Object store" and "Switching uploads to SeaweedFS (runbook)": the switch to `STORAGE_BACKEND=s3` and the copy command `app/copy_uploads_to_bucket.py`; step 7 keeps the uploads volume until the owner removes it by hand.
- `docs/BACKUPS.md` describes today's two files and lists "Known limitation: backups are on the same VPS disk". `docs/MIGRATION_PLAN.md`, Phase 5, has the open bullet "`scripts/backup_plates.sh` and `docs/BACKUPS.md` are updated for the new location, and the backup copies the bucket off the VPS". `docs/LOCAL_DEVELOPMENT.md` (the `UPLOADS_DIR` row) and the comment on `UPLOADS_DIR` in `docker-compose.yml` point at the backup script.
- `factory/checks.sh` already runs `bash -n` on `scripts/*.sh`. Shellcheck is not installed on the dev machine and not in CI (`.github/workflows/test.yml`); it runs from the `koalaman/shellcheck` Docker image.

## Requirements
1. **Configuration at the top of the script.** Keep the existing constants, and let these be overridden from the environment with today's values as defaults: `DEST` (`/var/backups/plates`), `KEEP_DAYS` (30), `STACK_DIR` (`/opt/plates`, where the stack's `.env` is), `BACKUP_ENV_FILE` (`/etc/plates-backup.env`). Add constants `SEAWEEDFS_URL=http://plates-seaweedfs:8333`, `DOCKER_NETWORK=plates_internal` and `RCLONE_IMAGE` pinned to an exact `rclone/rclone` version tag (never `latest`). Update the header comment to describe all three archives and the off-site copy.
2. **Database dump:** unchanged (same command, `pg_restore -l` check, `.tmp` then `mv`).
3. **Bucket archive.** Read only `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION` from `$STACK_DIR/.env` by parsing those lines (never `source` the whole `.env`). Fail with a clear message if the bucket or a key is empty. Copy every object of the bucket with `rclone copy` (or `sync`) in a throwaway `docker run --rm` of `RCLONE_IMAGE` on `DOCKER_NETWORK`, into a fresh temporary directory under `$DEST`. Configure rclone's S3 remote through `RCLONE_CONFIG_<NAME>_*` environment variables (provider `Other` or `SeaweedFS`, endpoint `SEAWEEDFS_URL`, path-style). Pass the credentials to the container by name only (`-e VAR` exported in the script, or `--env-file` of a `umask 077` temp file deleted by a trap). A credential value must never appear in the process list, a command line, `set -x` output or the log. Then `tar -czf plates_bucket_<stamp>.tar.gz.tmp` of that directory, `gzip -t`, `mv` to `plates_bucket_<stamp>.tar.gz`, and remove the temp directory. A trap removes the temp directory and any `.tmp` on every exit. An empty bucket gives a valid, empty archive.
4. **Uploads volume archive.** Keep today's archive while the `plates_plates_uploads` volume exists. When `docker volume inspect` says it doesn't exist, print one line ("uploads volume not found, skipped") and go on without failing. Any other failure still fails the run.
5. **Local retention.** `KEEP_DAYS` pruning also covers `plates_bucket_*.tar.gz`. Stale `*.tmp` files are never left behind by a failed run (the trap) and are never copied off-site.
6. **Summary line.** The `Backup OK` line names the files of this run and their sizes (the bucket archive included; the uploads archive only when made) and the number of files kept.
7. **Off-site copy, after the local backup succeeded.**
   - If `$BACKUP_ENV_FILE` doesn't exist, or exists but `BACKUP_REMOTE` is empty in it: print a loud multi-line warning to stderr (for example starting `WARNING: NO OFF-SITE COPY`) saying the backups are only on this VPS and how to configure it (point to `docs/BACKUPS.md`), then exit non-zero (2).
   - If the file is readable or writable by group or others, or isn't owned by root: refuse to use it, print why and the fix (`chown root:root`, `chmod 600`), and exit non-zero (2). Never read its content in that case.
   - Otherwise copy **only this run's new files** (by exact name) to `BACKUP_REMOTE` with `rclone copy` in a `docker run --rm` of `RCLONE_IMAGE` (no Docker network flag needed: it reaches the internet), giving the env file to the container with `--env-file` so its rclone remote (`RCLONE_CONFIG_<NAME>_*`) and credentials never appear on a command line. Mount `$DEST` read-only.
   - Then prune the remote: delete `plates_*` files older than `REMOTE_KEEP_DAYS` days (`rclone delete --min-age <n>d` with an include filter limited to the backup name patterns). `REMOTE_KEEP_DAYS` is read from the env file and defaults to 90; a non-numeric value fails. Pruning never runs when the copy failed.
   - If the copy or the prune fails: print a loud warning to stderr and exit non-zero (3). The local backup stays.
   - On success, print one `Off-site OK` line naming the remote (without credentials) and the number of files copied.
8. **Script quality.** `bash -n` passes and `shellcheck` (the `koalaman/shellcheck:stable` image) reports nothing at severity error or warning. Keep `set -euo pipefail`.
9. **`docs/BACKUPS.md`**, rewritten in English:
   - A table of the three archives (`plates_db_*`, `plates_bucket_*`, `plates_uploads_*` while the volume exists), their content, check and retention.
   - Where they are kept: `/var/backups/plates` (30 days) and `BACKUP_REMOTE` (`REMOTE_KEEP_DAYS`, 90 by default).
   - The exact format of `/etc/plates-backup.env` with an example using placeholder values: `BACKUP_REMOTE`, `REMOTE_KEEP_DAYS` and an S3-type `RCLONE_CONFIG_OFFSITE_*` remote. Also how to create the file (`install -m 600 -o root -g root`) and the permission rule the script enforces.
   - The cron line and the log, and what the exit codes 0, 2, 3 and others mean.
   - Exact restore commands for the database (`pg_restore` into `plates-db-1`, with the steps to stop `web` first) and for the bucket into `plates-seaweedfs` (extract the tarball, then `rclone copy` through `RCLONE_IMAGE` on `plates_internal` with the app identity), both from a local archive and after fetching one from `BACKUP_REMOTE` (`rclone copy` from the remote).
   - How to test a restore without touching production: restore the dump into a scratch database or a throwaway `postgres:16` container and count rows, and list or extract the bucket tarball and compare its object count with `rclone size` of the live bucket. Nothing writes to `plates-db-1`'s `plates` database or to the live bucket.
   - Replace "Known limitation" with what still holds (the off-site copy works only once `/etc/plates-backup.env` is installed; choosing the provider is manual). Keep "Before every migration".
10. **Other docs.** Mark the backup bullet of `docs/MIGRATION_PLAN.md`, Phase 5, as **Done** in the same style as its other bullets. Update the `UPLOADS_DIR` row of `docs/LOCAL_DEVELOPMENT.md` so it no longer implies the bucket is unbacked (one clause pointing to `docs/BACKUPS.md`). Add a `BACKUPS.md` pointer to `docs/ARCHITECTURE.md`'s runbook step 7 (the uploads volume is still archived nightly until removed). Don't edit `docker-compose.yml` for this.

## Acceptance criteria
1. `bash -n scripts/backup_plates.sh` exits 0.
2. `docker run --rm -v "$PWD/scripts:/mnt:ro" koalaman/shellcheck:stable -S warning /mnt/backup_plates.sh` (run from the worktree) exits 0. Its output is pasted in the PR description.
3. `grep -n 'plates_bucket_' scripts/backup_plates.sh` shows the archive name, its `gzip -t` check, the `.tmp` then `mv` step and the `KEEP_DAYS` `find` pattern.
4. `grep -nE 'S3_SECRET_ACCESS_KEY|SECRET' scripts/backup_plates.sh` shows no line where a secret value is expanded into a `docker run` argument (`-e NAME=$VALUE`) or an `echo`/`printf` to the log. Only bare `-e NAME`, `--env-file` or parsing are allowed. The script never uses `set -x`.
5. `grep -n 'source\|^\. ' scripts/backup_plates.sh` shows the stack `.env` is not sourced.
6. Reading the script shows: `RCLONE_IMAGE` pinned to an exact tag; the off-site step runs only after the three local steps; an absent `$BACKUP_ENV_FILE` or an empty `BACKUP_REMOTE` leads to a stderr warning and `exit 2`; a group/other-readable or non-root-owned env file leads to `exit 2` without reading it; a failed copy or prune leads to `exit 3`; the prune runs only after a successful copy, with `--min-age` and a `plates_*` filter.
7. Reading the script shows a missing `plates_plates_uploads` volume prints a "skipped" line and doesn't fail the run.
8. `docs/BACKUPS.md` contains the `/etc/plates-backup.env` example (with `BACKUP_REMOTE` and `REMOTE_KEEP_DAYS`), the cron line, the exit codes, and restore commands for both the database (`pg_restore`) and the bucket (`rclone copy` into `plates-seaweedfs`), from local and from remote. It also has a "test a restore" section that writes to neither production database nor live bucket. Check with `grep -nE 'pg_restore|rclone copy|plates-backup.env|REMOTE_KEEP_DAYS|min-age' docs/BACKUPS.md`.
9. `grep -n 'BACKUPS.md' docs/MIGRATION_PLAN.md docs/LOCAL_DEVELOPMENT.md docs/ARCHITECTURE.md` and the Phase 5 bullet in `docs/MIGRATION_PLAN.md` reads **Done**.
10. `git diff --name-only origin/main` lists only `scripts/backup_plates.sh` and files under `docs/` (plus the factory's own record).
11. The PR description lists the improvements made over the issue (for example SeaweedFS instead of MinIO, rclone used for both the bucket and the off-site copy, the env-file permission check, the skipped missing volume), each with its reason, or says there were none.

## Out of scope
- Choosing or paying for the off-site provider; installing the cron job or `/etc/plates-backup.env` on the VPS; running anything on the VPS.
- Removing the `plates_uploads` volume, or switching `STORAGE_BACKEND`.
- Any change to `docker-compose.yml`, `.env.example`, `.github/workflows/*`, `factory/checks.sh` or `factory/config.json`. Adding shellcheck to CI is out: it would touch a workflow file, so show its output in the PR instead.
- A new SeaweedFS identity (for example a read-only backup user) or changes to the S3 config of `plates-seaweedfs`; the backup uses the app identity.
- Encryption of the archives, notifications other than stderr and the exit code, and pytest tests that drive Docker.
- Any app (Python or frontend) change.

## Assumptions
- **rclone (`rclone/rclone` image) is used both to read the bucket and for the off-site copy.** One pinned tool that works with SeaweedFS and every common remote, as intake prefers.
- **The bucket archive is always made, also while `STORAGE_BACKEND=local`.** `plates-seaweedfs` always runs, and the bucket already holds the copied files; a missing bucket backup should fail loudly.
- **Exit code 2 means "no off-site configured or unsafe env file" and 3 means "off-site copy or prune failed".** Distinct codes let a human tell them apart in the cron log.
- **`REMOTE_KEEP_DAYS` defaults to 90 days.** The remote is the disaster copy, so it keeps longer than the local 30; the owner can change it in the env file.
- **Only this run's files are sent off-site.** That is what the issue says ("the new files"). Older local archives are already on the remote from earlier runs.
- **The Docker network name is the constant `plates_internal`.** The compose project in `/opt/plates` is `plates`, the same assumption the script already makes for `plates_plates_uploads` and `plates-db-1`.
- **`DEST`, `KEEP_DAYS`, `STACK_DIR` and `BACKUP_ENV_FILE` can be overridden from the environment.** This allows a dry run in a scratch folder and a restore test without editing the script; the defaults keep today's behaviour.
