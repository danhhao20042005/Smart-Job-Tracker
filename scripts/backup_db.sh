#!/usr/bin/env bash
# ==============================================================================
# Automated PostgreSQL Backup Script for Smart Job Tracker
# - Dumps database from Docker container into gzip-compressed .sql.gz
# - Retains backups for 7 days and prunes older archives automatically
# ==============================================================================

set -euo pipefail

CONTAINER_NAME="${POSTGRES_CONTAINER:-jobtracker_prod_postgres}"
DB_USER="${POSTGRES_USER:-postgres}"
DB_NAME="${POSTGRES_DB:-smart_job_tracker}"
BACKUP_DIR="${BACKUP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="${BACKUP_DIR}/backup_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Iseconds)] Starting PostgreSQL backup from container '${CONTAINER_NAME}'..."

docker exec -t "${CONTAINER_NAME}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists \
  | gzip -9 > "${BACKUP_FILE}"

if [[ ! -s "${BACKUP_FILE}" ]]; then
  echo "[ERROR] Backup file is empty: ${BACKUP_FILE}" >&2
  rm -f "${BACKUP_FILE}"
  exit 1
fi

echo "[$(date -Iseconds)] Backup created: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"

# Remove backups older than RETENTION_DAYS (default: 7 days)
DELETED_COUNT=$(find "${BACKUP_DIR}" -maxdepth 1 -name "backup_*.sql.gz" -type f -mtime "+${RETENTION_DAYS}" -print -delete | wc -l)
echo "[$(date -Iseconds)] Pruned ${DELETED_COUNT} backup(s) older than ${RETENTION_DAYS} days."
