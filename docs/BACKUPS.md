# Backups

## What is backed up

`scripts/backup_plates.sh` runs every night at **02:45** on the VPS (`root` cron, alongside the 02:30 report backup). It writes three kinds of archive to `/var/backups/plates/`, `<stamp>` being `YYYY-MM-DD_HHMM`:

| File | Contents | Check before it is kept | Retention |
|---|---|---|---|
| `plates_db_<stamp>.dump` | The whole Postgres database (`pg_dump -Fc` inside `plates-db-1`). | Listable with `pg_restore -l`. | 30 days on the VPS, `REMOTE_KEEP_DAYS` off-site |
| `plates_bucket_<stamp>.tar.gz` | Every object of the uploads bucket (`S3_BUCKET` in `plates-seaweedfs`): declaration photos and signatures, delivery signatures (`order_deliveries.signature_key`), authenticated PDFs. Copied with rclone on the `plates_internal` network. An empty bucket gives a valid, empty archive. | `gzip -t`. | 30 days on the VPS, `REMOTE_KEEP_DAYS` off-site |
| `plates_uploads_<stamp>.tar.gz` | The old `plates_plates_uploads` volume (`/srv/uploads`), **only while the volume exists**. Once the owner removes it (see `ARCHITECTURE.md`, "Switching uploads to SeaweedFS (runbook)", step 7), the run prints `uploads volume not found, skipped` and goes on. | `gzip -t`. | 30 days on the VPS, `REMOTE_KEEP_DAYS` off-site |

- Each archive is written to a `.tmp` file, checked, and only then renamed. A failed run removes its `.tmp` files and its temporary bucket copy, so a broken archive is never kept as valid and never copied off-site.
- The bucket is read with the app's own S3 identity: the script reads only the `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION` lines of `/opt/plates/.env` (it never sources the file) and passes the keys to the `rclone/rclone` container by name, so they never appear on a command line or in the log.
- The rclone image is pinned in the script (`RCLONE_IMAGE`, `rclone/rclone:1.76.1`). The commands below use the same tag.

## Where the backups are kept

1. **On the VPS:** `/var/backups/plates/`, for **30 days** (`KEEP_DAYS`).
2. **Off the VPS:** after the local backup succeeded, the files of this run (and only those) are copied with `rclone copy` to `BACKUP_REMOTE`. Then the remote is pruned: `plates_*` backup files older than `REMOTE_KEEP_DAYS` days (**90** by default) are deleted (`rclone delete --min-age <n>d`). The prune never runs when the copy failed.

`DEST`, `KEEP_DAYS`, `STACK_DIR` (`/opt/plates`) and `BACKUP_ENV_FILE` (`/etc/plates-backup.env`) can be overridden from the environment, for example to try the script in a scratch folder. The defaults are what production uses.

## The off-site configuration: `/etc/plates-backup.env`

The remote and its credentials live outside the repo, in a file only root can read. It is a Docker `--env-file`: one `NAME=value` per line, no quotes, no `export`, `#` starts a comment line. The whole file is handed to the rclone container, which reads its remote from the `RCLONE_CONFIG_<NAME>_*` variables. Example with an S3-compatible provider (placeholder values):

```sh
# Where the backups go: <rclone remote name>:<bucket or folder>.
BACKUP_REMOTE=offsite:plates-backups
# Days a backup is kept on the remote (90 when empty or absent).
REMOTE_KEEP_DAYS=90
# The "offsite" rclone remote: any rclone backend works, this one is S3.
RCLONE_CONFIG_OFFSITE_TYPE=s3
RCLONE_CONFIG_OFFSITE_PROVIDER=Other
RCLONE_CONFIG_OFFSITE_ENDPOINT=https://s3.example.com
RCLONE_CONFIG_OFFSITE_REGION=us-east-1
RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=REPLACE_WITH_ACCESS_KEY_ID
RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=REPLACE_WITH_SECRET_ACCESS_KEY
```

Create it as root, owned by root and readable by root only, then check that the remote answers:

```sh
install -m 600 -o root -g root /dev/null /etc/plates-backup.env
nano /etc/plates-backup.env   # paste the lines above with the real values
docker run --rm --env-file /etc/plates-backup.env rclone/rclone:1.76.1 lsd offsite:
```

**Permission rule.** The script uses the file only when it is owned by root and has no group or other permission bits (`600` or stricter). Otherwise it does not read it, prints why and the fix (`chown root:root /etc/plates-backup.env && chmod 600 /etc/plates-backup.env`) and exits 2. A non-numeric `REMOTE_KEEP_DAYS` also exits 2.

## Cron, log and exit codes

The `root` crontab line:

```
45 2 * * * /opt/plates/scripts/backup_plates.sh >> /var/log/backup_plates.log 2>&1
```

Each run appends to `/var/log/backup_plates.log` a `Backup OK <date>: <file> (<size>), ...; <n> files kept` line, then an `Off-site OK <date>: <n> files copied to <BACKUP_REMOTE>` line. To run it by hand: `/opt/plates/scripts/backup_plates.sh`.

| Exit code | Meaning |
|---|---|
| `0` | The local backup and the off-site copy and prune all succeeded. |
| `2` | The local backup succeeded but **nothing was copied off-site**: `/etc/plates-backup.env` is missing, `BACKUP_REMOTE` is empty, the file is not root-only, or `REMOTE_KEEP_DAYS` is not a number. The log has a `WARNING: NO OFF-SITE COPY` block. |
| `3` | The local backup succeeded but the off-site copy or the remote prune failed (`WARNING: OFF-SITE COPY FAILED`, with rclone's output above it). The local files are kept. |
| any other | The local backup failed (the database dump, the bucket copy, an archive check or the uploads volume). The archive of the failed step is not kept, and nothing is copied off-site. |

## Restore

All commands run as root on the VPS (or on a new VPS once the stack is deployed in `/opt/plates`). Replace `<stamp>` with the backup to restore; `ls /var/backups/plates` lists them.

### Fetch a backup from the remote

When the local copy is gone (a new VPS, a lost disk), first recreate `/etc/plates-backup.env` as above, then:

```sh
BACKUP_REMOTE=$(grep '^BACKUP_REMOTE=' /etc/plates-backup.env | cut -d= -f2-)
docker run --rm --env-file /etc/plates-backup.env rclone/rclone:1.76.1 lsl "$BACKUP_REMOTE"
mkdir -p /var/backups/plates
docker run --rm --env-file /etc/plates-backup.env -v /var/backups/plates:/backups \
  rclone/rclone:1.76.1 copy "$BACKUP_REMOTE" /backups \
  --include '/plates_db_<stamp>.dump' --include '/plates_bucket_<stamp>.tar.gz'
```

The files are then local, and the steps below apply unchanged.

### Database

Stop `web` so nothing writes during the restore, restore the dump over the current database, then start it again:

```sh
cd /opt/plates
docker compose stop web
docker exec -i plates-db-1 sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < /var/backups/plates/plates_db_<stamp>.dump
docker compose start web
```

`--clean --if-exists` drops each object before recreating it, so the result is the database as it was at `<stamp>`. Take a fresh dump first (see "Before every migration") if the current data might still be needed.

### Bucket

Extract the archive, then copy its objects into `plates-seaweedfs` with the app's identity. The keys go through a temporary root-only env file, never a command line:

```sh
rm -rf /root/bucket-restore && mkdir /root/bucket-restore
tar -xzf /var/backups/plates/plates_bucket_<stamp>.tar.gz -C /root/bucket-restore
umask 077
{
  echo RCLONE_CONFIG_BUCKET_TYPE=s3
  echo RCLONE_CONFIG_BUCKET_PROVIDER=SeaweedFS
  echo RCLONE_CONFIG_BUCKET_ENDPOINT=http://plates-seaweedfs:8333
  echo RCLONE_CONFIG_BUCKET_FORCE_PATH_STYLE=true
  grep -E '^S3_(ACCESS_KEY_ID|SECRET_ACCESS_KEY|REGION)=' /opt/plates/.env | sed 's/^S3_/RCLONE_CONFIG_BUCKET_/'
} > /root/bucket-rclone.env
S3_BUCKET=$(grep '^S3_BUCKET=' /opt/plates/.env | cut -d= -f2-)
docker run --rm --network plates_internal --env-file /root/bucket-rclone.env \
  -v /root/bucket-restore:/data:ro rclone/rclone:1.76.1 copy /data "bucket:$S3_BUCKET"
rm -rf /root/bucket-rclone.env /root/bucket-restore
```

`rclone copy` adds the missing objects and replaces the ones that differ; it never deletes an object the archive doesn't have.

### Uploads volume (while it exists)

```sh
cd /opt/plates
docker compose stop web
tar -xzf /var/backups/plates/plates_uploads_<stamp>.tar.gz \
  -C "$(docker volume inspect plates_plates_uploads --format '{{ .Mountpoint }}')"
docker compose start web
```

## Test a restore

Do this from time to time (and once after installing `/etc/plates-backup.env`, with a file fetched from the remote). Nothing here writes to `plates-db-1`'s `plates` database or to the live bucket.

**Database**, into a throwaway `postgres:16` container:

```sh
docker run -d --name plates-restore-test -e POSTGRES_PASSWORD=restore-test postgres:16
until docker exec plates-restore-test pg_isready -U postgres; do sleep 1; done
docker exec plates-restore-test createdb -U postgres restore_test
docker exec -i plates-restore-test pg_restore --no-owner --no-privileges -U postgres -d restore_test \
  < /var/backups/plates/plates_db_<stamp>.dump
docker exec plates-restore-test psql -U postgres -d restore_test \
  -c 'SELECT count(*) AS plates FROM plates' -c 'SELECT count(*) AS customers FROM customers'
docker rm -f plates-restore-test
```

The counts should match production's for that night (`docker exec plates-db-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM plates"'` only reads).

**Bucket**, without uploading anything: count the archive's objects and compare with the live bucket (build `/root/bucket-rclone.env` and `S3_BUCKET` as in "Bucket" above; `size` only reads):

```sh
tar -tzf /var/backups/plates/plates_bucket_<stamp>.tar.gz | grep -vc '/$'
docker run --rm --network plates_internal --env-file /root/bucket-rclone.env \
  rclone/rclone:1.76.1 size "bucket:$S3_BUCKET"
rm /root/bucket-rclone.env
```

The archive's count should equal `Total objects` (or be a little lower when files were uploaded after the backup). To look at the files themselves, extract to a scratch folder (`tar -xzf ... -C /tmp/bucket-check`) and open a few.

## What still holds

- The off-site copy works only once `/etc/plates-backup.env` is installed on the VPS. Until then every run ends with `WARNING: NO OFF-SITE COPY` and exit code 2, and the backups protect against a data error or a failed migration, but not against losing the whole server.
- Choosing and paying for the off-site provider, and writing its remote into the env file, is manual.

## Before every migration

It is still customary to also take a manual dump named `/root/plates_backup_<fecha>_pre_<cambio>.dump` before deploying a migration.
