#!/bin/bash
# Nightly backup of the plates app (runs on the VPS as root). Suggested cron:
#   45 2 * * * /opt/plates/scripts/backup_plates.sh >> /var/log/backup_plates.log 2>&1
# Writes to $DEST, each archive verified and kept only once complete:
#   1. plates_db_<stamp>.dump: the Postgres database (pg_dump custom format).
#   2. plates_bucket_<stamp>.tar.gz: every object of the uploads bucket
#      (S3_BUCKET in plates-seaweedfs), read with rclone on the internal network.
#   3. plates_uploads_<stamp>.tar.gz: the old uploads volume, while it exists.
# Then copies this run's files off the VPS with rclone to BACKUP_REMOTE, set in
# the root-only $BACKUP_ENV_FILE, and prunes the remote. Exit codes: 0 all done,
# 2 no off-site copy configured or an unsafe env file, 3 the off-site copy or
# prune failed (the local backup is kept in both cases). See docs/BACKUPS.md.
# No password is written here: pg_dump runs inside the container, and the S3
# keys reach the rclone containers only through their environment.
set -euo pipefail

DEST=${DEST:-/var/backups/plates}
KEEP_DAYS=${KEEP_DAYS:-30}
STACK_DIR=${STACK_DIR:-/opt/plates}
BACKUP_ENV_FILE=${BACKUP_ENV_FILE:-/etc/plates-backup.env}
DB_CONTAINER=plates-db-1
UPLOADS_VOLUME=plates_plates_uploads
SEAWEEDFS_URL=http://plates-seaweedfs:8333
DOCKER_NETWORK=plates_internal
RCLONE_IMAGE=rclone/rclone:1.76.1
STAMP=$(date +%F_%H%M)
mkdir -p "$DEST"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

# Prints NAME's value from an env file without sourcing it: the last NAME= line
# wins, and a trailing CR and surrounding quotes are removed.
env_value() {
  local line
  line=$(grep -E "^$2=" "$1" | tail -n 1) || true
  line=${line#*=}
  line=${line%$'\r'}
  if [[ $line == \"*\" || $line == \'*\' ]]; then
    line=${line:1:${#line}-2}
  fi
  printf '%s' "$line"
}

DB_FILE="$DEST/plates_db_${STAMP}.dump"
BUCKET_FILE="$DEST/plates_bucket_${STAMP}.tar.gz"
UP_FILE="$DEST/plates_uploads_${STAMP}.tar.gz"
BUCKET_TMP_DIR=""
# A failed run never leaves a .tmp file or the bucket copy behind.
cleanup() {
  rm -f "$DB_FILE.tmp" "$BUCKET_FILE.tmp" "$UP_FILE.tmp"
  if [[ -n $BUCKET_TMP_DIR ]]; then
    rm -rf "$BUCKET_TMP_DIR"
  fi
}
trap cleanup EXIT
NEW_FILES=()

# 1. Database.
docker exec "$DB_CONTAINER" sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$DB_FILE.tmp"
# A failed dump must never be kept as a valid backup: the archive has to be listable.
docker exec -i "$DB_CONTAINER" pg_restore -l < "$DB_FILE.tmp" > /dev/null
mv "$DB_FILE.tmp" "$DB_FILE"
NEW_FILES+=("$DB_FILE")

# 2. Bucket. Only the four S3 lines of the stack's .env are read.
STACK_ENV="$STACK_DIR/.env"
[[ -r $STACK_ENV ]] || die "$STACK_ENV not found or not readable"
s3_bucket=$(env_value "$STACK_ENV" S3_BUCKET)
s3_access_key_id=$(env_value "$STACK_ENV" S3_ACCESS_KEY_ID)
s3_secret_access_key=$(env_value "$STACK_ENV" S3_SECRET_ACCESS_KEY)
s3_region=$(env_value "$STACK_ENV" S3_REGION)
[[ -n $s3_bucket ]] || die "S3_BUCKET is empty in $STACK_ENV"
[[ -n $s3_access_key_id && -n $s3_secret_access_key ]] \
  || die "S3_ACCESS_KEY_ID or S3_SECRET_ACCESS_KEY is empty in $STACK_ENV"
BUCKET_TMP_DIR=$(mktemp -d "$DEST/.bucket_${STAMP}.XXXXXX")
# The keys are set only in the environment of docker run and passed by name, so
# they never appear on a command line.
RCLONE_CONFIG_BUCKET_ACCESS_KEY_ID=$s3_access_key_id \
RCLONE_CONFIG_BUCKET_SECRET_ACCESS_KEY=$s3_secret_access_key \
RCLONE_CONFIG_BUCKET_REGION=$s3_region \
  docker run --rm --network "$DOCKER_NETWORK" \
    -e RCLONE_CONFIG_BUCKET_TYPE=s3 \
    -e RCLONE_CONFIG_BUCKET_PROVIDER=SeaweedFS \
    -e RCLONE_CONFIG_BUCKET_ENDPOINT="$SEAWEEDFS_URL" \
    -e RCLONE_CONFIG_BUCKET_FORCE_PATH_STYLE=true \
    -e RCLONE_CONFIG_BUCKET_ACCESS_KEY_ID \
    -e RCLONE_CONFIG_BUCKET_SECRET_ACCESS_KEY \
    -e RCLONE_CONFIG_BUCKET_REGION \
    -v "$BUCKET_TMP_DIR:/data" \
    "$RCLONE_IMAGE" copy "bucket:$s3_bucket" /data
# plates_bucket_<stamp>.tar.gz.tmp must pass gzip -t before the mv to plates_bucket_<stamp>.tar.gz.
tar -czf "$BUCKET_FILE.tmp" -C "$BUCKET_TMP_DIR" .
gzip -t "$BUCKET_FILE.tmp"
mv "$BUCKET_FILE.tmp" "$BUCKET_FILE"
rm -rf "$BUCKET_TMP_DIR"
BUCKET_TMP_DIR=""
NEW_FILES+=("$BUCKET_FILE")

# 3. Uploads volume, until the owner removes it (docs/ARCHITECTURE.md, runbook step 7).
if UPLOADS_DIR_HOST=$(docker volume inspect "$UPLOADS_VOLUME" --format '{{ .Mountpoint }}' 2>&1); then
  tar -czf "$UP_FILE.tmp" -C "$UPLOADS_DIR_HOST" .
  gzip -t "$UP_FILE.tmp"
  mv "$UP_FILE.tmp" "$UP_FILE"
  NEW_FILES+=("$UP_FILE")
elif [[ ${UPLOADS_DIR_HOST,,} == *"no such volume"* ]]; then
  echo "uploads volume not found, skipped"
else
  die "docker volume inspect $UPLOADS_VOLUME failed: $UPLOADS_DIR_HOST"
fi

find "$DEST" -name 'plates_db_*.dump' -mtime +"$KEEP_DAYS" -delete
find "$DEST" -name 'plates_bucket_*.tar.gz' -mtime +"$KEEP_DAYS" -delete
find "$DEST" -name 'plates_uploads_*.tar.gz' -mtime +"$KEEP_DAYS" -delete
summary=""
for f in "${NEW_FILES[@]}"; do
  summary+="${summary:+, }$(basename "$f") ($(du -h "$f" | cut -f1))"
done
echo "Backup OK $(date): $summary; $(find "$DEST" -maxdepth 1 -type f -name 'plates_*' | wc -l) files kept"

# 4. Off-site copy.
no_offsite() {
  {
    echo "WARNING: NO OFF-SITE COPY"
    echo "WARNING: $1"
    echo "WARNING: the backups of this run are only on this VPS: losing the server loses them too."
    echo "WARNING: set BACKUP_REMOTE and its rclone remote in $BACKUP_ENV_FILE (see docs/BACKUPS.md)."
  } >&2
  exit 2
}
[[ -e $BACKUP_ENV_FILE ]] || no_offsite "$BACKUP_ENV_FILE does not exist"
# The env file holds the remote's credentials: refuse it, unread, unless only root can use it.
read -r env_owner env_mode < <(stat -c '%u %a' "$BACKUP_ENV_FILE")
if [[ $env_owner != 0 ]] || (( 8#$env_mode & 8#077 )); then
  {
    echo "WARNING: NO OFF-SITE COPY"
    echo "WARNING: $BACKUP_ENV_FILE is not owned by root or is open to group or others (owner uid $env_owner, mode $env_mode): not read."
    echo "WARNING: fix it with: chown root:root $BACKUP_ENV_FILE && chmod 600 $BACKUP_ENV_FILE"
  } >&2
  exit 2
fi
BACKUP_REMOTE=$(env_value "$BACKUP_ENV_FILE" BACKUP_REMOTE)
[[ -n $BACKUP_REMOTE ]] || no_offsite "BACKUP_REMOTE is empty in $BACKUP_ENV_FILE"
REMOTE_KEEP_DAYS=$(env_value "$BACKUP_ENV_FILE" REMOTE_KEEP_DAYS)
REMOTE_KEEP_DAYS=${REMOTE_KEEP_DAYS:-90}
if [[ ! $REMOTE_KEEP_DAYS =~ ^[0-9]+$ ]]; then
  echo "WARNING: NO OFF-SITE COPY: REMOTE_KEEP_DAYS in $BACKUP_ENV_FILE must be a whole number of days, not '$REMOTE_KEEP_DAYS'" >&2
  exit 2
fi

offsite_failed() {
  {
    echo "WARNING: OFF-SITE COPY FAILED"
    echo "WARNING: $1 to $BACKUP_REMOTE failed (see the rclone output above)."
    echo "WARNING: the local backup in $DEST is kept."
  } >&2
  exit 3
}
# Only this run's files, by exact name; the remote and its keys come from the env file.
if ! printf '%s\n' "${NEW_FILES[@]##*/}" | docker run --rm -i \
    --env-file "$BACKUP_ENV_FILE" \
    -v "$DEST:/backups:ro" \
    "$RCLONE_IMAGE" copy /backups "$BACKUP_REMOTE" --files-from-raw - --no-traverse; then
  offsite_failed "the copy"
fi
if ! docker run --rm --env-file "$BACKUP_ENV_FILE" \
    "$RCLONE_IMAGE" delete "$BACKUP_REMOTE" --min-age "${REMOTE_KEEP_DAYS}d" \
    --include '/plates_db_*.dump' \
    --include '/plates_bucket_*.tar.gz' \
    --include '/plates_uploads_*.tar.gz'; then
  offsite_failed "the prune"
fi
echo "Off-site OK $(date): ${#NEW_FILES[@]} files copied to $BACKUP_REMOTE"
