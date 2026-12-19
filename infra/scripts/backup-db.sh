#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/qsh-store}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILENAME="qsh_store_${TIMESTAMP}.archive.gz"

mkdir -p "$BACKUP_DIR"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required"
  exit 1
fi

echo "Creating compressed MongoDB backup: ${BACKUP_DIR}/${FILENAME}"
mongodump --uri="$DATABASE_URL" --archive="${BACKUP_DIR}/${FILENAME}" --gzip

echo "Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f -name "qsh_store_*.archive.gz" -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed successfully."
