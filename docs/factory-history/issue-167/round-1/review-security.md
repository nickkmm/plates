VERDICT: PASS

## Summary
- The branch adds a nightly archive of the SeaweedFS bucket and an rclone copy of each run's archives to an off-site remote set in `/etc/plates-backup.env`. It also rewrites `docs/BACKUPS.md`.
- Credentials stay off command lines. The S3 keys are parsed from four lines of the stack `.env` (the file is never sourced), set only in the environment of `docker run` and passed as bare `-e NAME`. The off-site keys go in through `--env-file`. There is no `set -x`, and no secret is echoed.
- The off-site env file is refused without being read unless it is owned by root and has no group or other permission bits. A trap removes the `.tmp` files and the temporary bucket folder on every exit.
- No secrets, `.env` values or business data are committed. The docs example uses placeholder keys. Only `scripts/backup_plates.sh` and `docs/*` changed. No app routes, SQL or dependencies changed.

## Findings
None.

## Notes
- scripts/backup_plates.sh:19-26: the script never sets `umask`, so with the usual 022 default the archives in `/var/backups/plates` are created with mode 0644. That makes the database dump and the new bucket archive readable by any local account on the VPS. Both hold customers' personal data and ID photos (Ley 1581). The dump and the uploads tarball already had this before the branch, and the bucket archive holds the same kind of files, so this does not block. A `umask 077` near the top of the script, plus `chmod 700 /var/backups/plates`, would close it.
- Off-site archives are not encrypted, so the remote provider holds plain customer personal data. The spec marks encryption out of scope. A follow-up should consider an rclone `crypt` remote, which only needs a few more `RCLONE_CONFIG_*` lines in `/etc/plates-backup.env` and no script change. `docs/BACKUPS.md` could mention it as the recommended setup.
- scripts/backup_plates.sh (off-site step): `BACKUP_REMOTE` goes to rclone as a command-line argument and is printed in the `Off-site OK` and warning lines. That is fine for the documented `name:path` form. A connection-string remote with inline keys (`:s3,access_key_id=...:bucket`) would put the keys in the process list and the log, so `docs/BACKUPS.md` could say that inline credentials are not allowed in `BACKUP_REMOTE`.
- `RCLONE_IMAGE` is pinned to a tag (`rclone/rclone:1.76.1`), not to a digest. That is acceptable. Pinning `@sha256:...` would also guard against a re-pushed tag, since this container gets both the bucket keys and the off-site keys.
- The `docker run` environment values (the S3 keys) can be seen by root through `docker inspect` while the short-lived `--rm` container runs. Only root can see them there, and root can already read `.env`, so this exposes nothing new.
