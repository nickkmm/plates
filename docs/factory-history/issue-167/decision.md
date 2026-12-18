ESCALATE

## Summary
- `scripts/backup_plates.sh` now also archives the SeaweedFS uploads bucket every night (pinned `rclone/rclone:1.76.1`), checked with `gzip -t` and written via `.tmp` then `mv`, like the database dump.
- After the local backup, the run's files are copied off the VPS to `BACKUP_REMOTE` from the root-only `/etc/plates-backup.env`, and the remote is pruned. A missing or unsafe env file exits 2, and a failed copy or prune exits 3.
- `docs/BACKUPS.md` is rewritten with exact restore and restore-test commands. MIGRATION_PLAN, LOCAL_DEVELOPMENT and ARCHITECTURE point to it.
- Gate PASS (2561 tests), and the code and security reviews both PASS. Only the script and `docs/` changed.
- Escalated because the change handles production data, storage credentials and remote deletion. Like every PR in this project, a person merges it.

## Why
Every acceptance criterion is met and the final round is clean. The change stays inside intake's Scope. The project's "don't merge yet" list doesn't apply: there are no migrations, no compose or Dockerfile changes, no app env vars and no auth, form, price or cuadre code. But the change runs as root on the production VPS, reads the bucket credentials and deletes old copies from the remote, so it touches storage security and production data, and it has to go to a person.

## Acceptance criteria
1. `bash -n` exits 0: met. I re-ran it on the worktree and it exits 0.
2. shellcheck `-S warning` is clean, with its output in the PR: met, according to build.md (Docker shellcheck exit 0 and no output, pasted in PR #274).
3. `plates_bucket_` has its name, `gzip -t`, `.tmp`/`mv` and `KEEP_DAYS` find: met. I grepped it myself (l.48, 94-98, 115).
4. No secret value on a command line or in the log, and no `set -x`: met. I checked it myself: the keys are set only as env prefixes of `docker run` and passed as bare `-e NAME`.
5. The `.env` is not sourced: met. My grep for `source` and `. ` found nothing, and `env_value` parses single lines.
6. Pinned image, off-site after the local steps, exit 2/3 paths, a permission check before any read, and a prune only after a successful copy with `--min-age` and `plates_*` includes: met. I read the script.
7. A missing uploads volume prints "skipped": met. I read the script: it skips only on "no such volume" and `die`s on any other failure.
8. BACKUPS.md has the env example, cron, exit codes, DB and bucket restore commands (local and remote) and a restore test: met, according to the build.md grep and the builder's local restore test (`pg_restore` exit 0).
9. The three docs link BACKUPS.md, and the Phase 5 bullet says **Done**: met, according to build.md and the diff stat.
10. Only `scripts/` and `docs/` changed: met. I checked `git diff --name-only` myself.
11. The PR lists the improvements made over the issue: met, according to build.md (PR #274, "Improvements over the issue").

## For the human
Recommendation: merge

Reasons: the criteria and the gate pass, and both reviewers passed with no findings. The scope is limited to the script and the docs, the credential handling is careful, and the off-site step fails loudly instead of quietly. Before or right after merging, please check these:

1. **Production `.env`.** In `/opt/plates/.env` on the VPS, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` must be set, and `plates-seaweedfs` must be running on `plates_internal`. The bucket step runs before the uploads-volume step and `die`s when these are missing. If they are missing, the nightly run would stop producing the uploads archive, though the DB dump is still made first.
2. **Expected exit 2.** Until you install `/etc/plates-backup.env` (`install -m 600 -o root -g root`, format in `docs/BACKUPS.md`), every nightly run will end with "WARNING: NO OFF-SITE COPY" and exit 2. That is by design. Choosing the off-site provider is still a manual decision.
3. **Security notes to consider for a follow-up (not blocking).** The script sets no `umask`, so the dumps and archives in `/var/backups/plates` are 0644 and any local account can read them. This was already true before the change. A `umask 077` and `chmod 700 /var/backups/plates` would fix it. The off-site archives are not encrypted; an rclone `crypt` remote would fix that. The rclone image is pinned by tag, not by digest.

Files to look at: `scripts/backup_plates.sh` (the bucket step at l.66-100 and the off-site step at l.120-175) and `docs/BACKUPS.md`.
