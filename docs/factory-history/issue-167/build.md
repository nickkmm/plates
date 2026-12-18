STATUS: READY

# Build: Back up the SeaweedFS bucket and copy the backups off the VPS

## Summary
- `scripts/backup_plates.sh` now archives the SeaweedFS bucket nightly (pinned `rclone/rclone:1.76.1` on `plates_internal`), verified and written atomically like the dump.
- After the local backup, this run's files are copied off the VPS with rclone to `BACKUP_REMOTE` from the root-only `/etc/plates-backup.env`, then the remote is pruned (`REMOTE_KEEP_DAYS`, 90 by default).
- No remote or an unsafe env file: loud warning, exit 2; copy or prune failure: loud warning, exit 3. A missing uploads volume is skipped.
- `docs/BACKUPS.md` rewritten (archives, env file, cron, exit codes, restore and restore-test commands); MIGRATION_PLAN, LOCAL_DEVELOPMENT and ARCHITECTURE point to it. Draft PR #274.

## Changes
- `scripts/backup_plates.sh`: env-overridable `DEST`, `KEEP_DAYS`, `STACK_DIR`, `BACKUP_ENV_FILE`; constants `SEAWEEDFS_URL`, `DOCKER_NETWORK`, `RCLONE_IMAGE`; `env_value` parses single lines of an env file (never sources it); bucket step (S3 keys set only in the `docker run` environment and passed as bare `-e NAME`); cleanup trap for `.tmp` files and the temp bucket folder; uploads-volume skip on "no such volume" only; retention for `plates_bucket_*`; summary of this run's files; off-site step with env-file ownership/mode check, `--files-from-raw` of this run's names, `--env-file`, `$DEST` mounted read-only, prune with `--min-age` and anchored `plates_*` includes.
- `docs/BACKUPS.md`: rewritten per requirement 9.
- `docs/MIGRATION_PLAN.md`: Phase 5 backup bullet marked **Done**.
- `docs/LOCAL_DEVELOPMENT.md`: `UPLOADS_DIR` row points to `BACKUPS.md`.
- `docs/ARCHITECTURE.md`: runbook step 7 notes the volume is still archived nightly, with a `BACKUPS.md` link.

## Acceptance criteria
1. [x] `bash -n scripts/backup_plates.sh` exits 0.
2. [x] `docker run --rm -v "<worktree>/scripts:/mnt:ro" koalaman/shellcheck:stable -S warning /mnt/backup_plates.sh`: exit 0, no output (also clean at default severity). Pasted in PR #274.
3. [x] `grep -n 'plates_bucket_'` shows the archive name (l.48), the comment on the `gzip -t` check and `.tmp` then `mv` step right above them, the `KEEP_DAYS` `find` pattern and the remote prune include.
4. [x] `grep -nE 'S3_SECRET_ACCESS_KEY|SECRET'`: only the parse line, the empty-check message (names only), the env prefix assignment of `docker run` and the bare `-e RCLONE_CONFIG_BUCKET_SECRET_ACCESS_KEY`. No `set -x`.
5. [x] `grep -n 'source\|^\. '`: no match.
6. [x] Script read: `RCLONE_IMAGE=rclone/rclone:1.76.1`; off-site after the three local steps; absent file / empty `BACKUP_REMOTE` -> `no_offsite` (stderr, exit 2); non-root or group/other mode checked with `stat` before any read -> exit 2; copy or prune failure -> `offsite_failed` exit 3; prune only after a successful copy with `--min-age` and `plates_*` includes. Also exercised locally: each exit-2 case, exit 0 with a local rclone remote, exit 3 on a failing prune.
7. [x] `docker volume inspect` failing with "no such volume" prints `uploads volume not found, skipped` and continues (seen in the local runs); other failures `die`.
8. [x] `grep -nE 'pg_restore|rclone copy|plates-backup.env|REMOTE_KEEP_DAYS|min-age' docs/BACKUPS.md` shows the env example, the restore commands and the restore test; the cron line and exit-code table are in "Cron, log and exit codes". The DB restore test was run locally: `pg_restore` exit 0, 5285 plates / 444 customers; the bucket env-file + `rclone size` snippet ran against the local bucket.
9. [x] `grep -n 'BACKUPS.md'` matches in all three docs; the Phase 5 bullet starts with **Done:**.
10. [x] `git diff --name-only origin/main`: `docs/ARCHITECTURE.md`, `docs/BACKUPS.md`, `docs/LOCAL_DEVELOPMENT.md`, `docs/MIGRATION_PLAN.md`, `scripts/backup_plates.sh`.
11. [x] PR #274 "Improvements over the issue" lists each change with its reason.

## Validation
- `bash -n`: pass. shellcheck (`-S warning` and default): pass.
- Local end-to-end runs of the script (test copies only changed the uploads volume name, the network, or bypassed the root-owner check that Windows can't satisfy) against the local compose stack with `DEST` in the scratchpad: exit 0, 2 (x4 cases), 3 and a failing local step (exit 125, no leftovers) all behaved as specified.
- No Python or frontend changes, so no `--quick` pytest run was needed.

## Log
### Round 1
Implemented the spec: bucket archive, uploads-volume skip, off-site copy and prune with exit codes 2/3, env-file permission check, and the docs. Verified locally against the compose stack and opened draft PR #274.
