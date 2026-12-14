#!/usr/bin/env bash
# Respaldo diario de PostgreSQL con retención de 30 días.
# Uso (cron, 03:15): 15 3 * * * /opt/condominio360/infra/backup.sh >> /var/log/c360-backup.log 2>&1
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/condominio360}"
KEEP_DAYS="${KEEP_DAYS:-30}"
mkdir -p "$DIR"
FILE="$DIR/condominio360-$(date +%Y%m%d-%H%M).sql.gz"
docker compose -f "$(dirname "$0")/docker-compose.yml" exec -T db pg_dump -U condominio360 condominio360 | gzip > "$FILE"
find "$DIR" -name 'condominio360-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date -Iseconds) respaldo OK: $FILE ($(du -h "$FILE" | cut -f1))"
