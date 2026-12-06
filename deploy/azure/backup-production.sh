#!/usr/bin/env bash
set -euo pipefail
umask 077
backup="/var/backups/sihdesk/$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 0700 "$backup"
mysqldump --single-transaction --quick --skip-lock-tables --no-tablespaces \
    smart_it_helpdesk_prod | gzip > "$backup/database.sql.gz"
tar -czf "$backup/private-state.tar.gz" -C / etc/sihdesk var/lib/sihdesk/uploads
readlink /opt/sihdesk/current > "$backup/backend-release.txt"
readlink /var/www/sihdesk/current > "$backup/frontend-release.txt"
sha256sum "$backup/database.sql.gz" "$backup/private-state.tar.gz" > "$backup/SHA256SUMS"
printf 'Protected local backup completed. Retention/off-VM copy must be managed by owner.\n'
