#!/usr/bin/env bash
# Stage/activate an already tested, explicit source candidate. Activation requires owner authorization.
set -euo pipefail
mode="${1:-}"
source_dir="${2:-}"
release_id="${3:-}"
if [[ "$mode" != stage && "$mode" != activate ]]; then echo 'Usage: reviewed-candidate.sh stage|activate SOURCE_ABSOLUTE RELEASE_ID [--apply-reviewed-migrations --expected-pending=FILE,FILE]'; exit 1; fi
[[ "$release_id" =~ ^[a-f0-9]{12}-improvements-[0-9]{8}T[0-9]{6}Z$ ]]
[[ "$source_dir" == "$HOME"/apps/sihdesk-candidates/* ]]
[[ "$(realpath "$source_dir")" == "$source_dir" ]]
destination="/opt/sihdesk/releases/$release_id"
frontend="/var/www/sihdesk/releases/$release_id"
if [[ "$mode" == stage ]]; then
  test ! -e "$destination"
  test ! -e "$frontend"
  test -s "$source_dir/dist/index.html"
  test -d "$source_dir/node_modules"
  sudo -n install -d -m 0755 "$destination" "$frontend"
  tar -C "$source_dir" -cf - package.json package-lock.json knexfile.js shared server/src server/migrations server/seeds server/scripts deploy/azure node_modules | sudo -n tar -C "$destination" -xf -
  sudo -n cp -a "$source_dir/dist/." "$frontend/"
  sudo -n chown -R root:root "$destination" "$frontend"
  sudo -n chmod -R go-w "$destination" "$frontend"
  # Incoming archives may have been unpacked with a private umask.
  sudo -n find "$destination" "$frontend" -type d -exec chmod 0755 {} +
  sudo -n find "$destination" "$frontend" -type f -exec chmod a+r {} +
  echo "Candidate staged, active release unchanged: $release_id"
  exit 0
fi
# Owner approval must name the exact pending migration set for this candidate.
[[ "${4:-}" == --apply-reviewed-migrations ]]
[[ "${5:-}" == --expected-pending=* ]]
approved="${5#--expected-pending=}"
[[ -z "$approved" || "$approved" =~ ^[0-9]{14}_[a-z0-9_]+\.js(,[0-9]{14}_[a-z0-9_]+\.js)*$ ]]
source_migrations="$(find "$source_dir/server/migrations" -maxdepth 1 -type f -name '*.js' -printf '%f\n' | LC_ALL=C sort)"
staged_migrations="$(find "$destination/server/migrations" -maxdepth 1 -type f -name '*.js' -printf '%f\n' | LC_ALL=C sort)"
[[ -n "$source_migrations" && "$source_migrations" == "$staged_migrations" ]]
applied="$(sudo -n mysql --batch --skip-column-names -e 'SELECT name FROM smart_it_helpdesk_prod.knex_migrations' | LC_ALL=C sort)"
[[ -n "$applied" && -z "$(comm -13 <(printf '%s\n' "$source_migrations") <(printf '%s\n' "$applied"))" ]]
pending="$(comm -23 <(printf '%s\n' "$source_migrations") <(printf '%s\n' "$applied"))"
expected="$(printf '%s' "$approved" | tr ',' '\n' | sort)"
if [[ "$pending" != "$expected" ]]; then
  printf 'STOP: actual pending migrations differ from the reviewed set.\nPending:\n%s\n' "$pending" >&2
  exit 1
fi
test -s "$destination/package.json"
test -s "$frontend/index.html"
previous_backend="$(readlink /opt/sihdesk/current)"
previous_frontend="$(readlink /var/www/sihdesk/current)"
[[ "$previous_backend" == /opt/sihdesk/releases/* ]]
[[ "$previous_frontend" == /var/www/sihdesk/releases/* ]]
frontend_history=("$previous_frontend")
if [[ -s "$HOME/sihdesk-previous-frontend.txt" ]]; then
  older_frontend="$(cat "$HOME/sihdesk-previous-frontend.txt")"
  if [[ "$older_frontend" == /var/www/sihdesk/releases/* && -d "$older_frontend" ]]; then
    frontend_history+=("$older_frontend")
  fi
fi
sudo -n python3 "$destination/deploy/azure/retain-frontend-assets.py" /var/www/sihdesk/releases \
  "$HOME/apps/sihdesk-candidates" "$frontend" "${frontend_history[@]}"
# Retain a deny guard even if old compatible code must be restored.
# This prevents re-exposing the retired global chat API during a rollback.
sudo -n python3 - <<'PY'
from pathlib import Path
from datetime import datetime, timezone
p=Path('/etc/nginx/sites-available/sihdesk')
s=p.read_text()
guard='    location ~* ^/api/v1/chat/(messages|participants|read)/?$ { return 410; }'
if guard not in s:
    anchor='    location /api/ {'
    if s.count(anchor)!=1: raise SystemExit('Unexpected Nginx layout; inspect before activating')
    backup=Path('/etc/sihdesk/nginx-backups')
    backup.mkdir(mode=0o700,parents=True,exist_ok=True)
    (backup/('before-conversations-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ'))).write_text(s)
    p.write_text(s.replace(anchor,guard+'\n'+anchor))
PY
sudo -n nginx -t
sudo -n systemctl reload nginx
# Freeze retired chat before backup/import so no legacy writes fall between import and switch.
backup_root=/var/backups/sihdesk
latest_backup() {
  sudo -n find "$backup_root" -regextype posix-extended -mindepth 1 -maxdepth 1 \
    -type d -regex '.*/[0-9]{8}T[0-9]{6}Z' -printf '%f\n' | LC_ALL=C sort | tail -n 1
}
previous_backup="$(latest_backup)"
sudo -n systemctl start sihdesk-backup.service
fresh_backup="$(latest_backup)"
[[ -n "$fresh_backup" && "$fresh_backup" != "$previous_backup" ]]
sudo -n sha256sum --strict -c "$backup_root/$fresh_backup/SHA256SUMS"
sudo -n gzip -t "$backup_root/$fresh_backup/database.sql.gz"
sudo -n tar -tzf "$backup_root/$fresh_backup/private-state.tar.gz" >/dev/null
# Additive migrations run while the compatible old application remains online; no migration down.
sudo -n systemd-run --quiet --wait --pipe --collect --unit="sihdesk-reviewed-migrate-$release_id" \
  -p User=sihdesk -p Group=sihdesk -p "WorkingDirectory=$destination" \
  -p EnvironmentFile=/etc/sihdesk/runtime.env -p EnvironmentFile=/etc/sihdesk/migration.env \
  -p NoNewPrivileges=true -p PrivateTmp=true -p ProtectSystem=strict -p ProtectHome=true \
  -p CapabilityBoundingSet= -p MemoryMax=200M -p RuntimeMaxSec=180 \
  /usr/local/bin/sihdesk-node server/scripts/databaseCommand.js migrate production
applied="$(sudo -n mysql --batch --skip-column-names -e 'SELECT name FROM smart_it_helpdesk_prod.knex_migrations' | LC_ALL=C sort)"
lock_state="$(sudo -n mysql --batch --skip-column-names -e 'SELECT is_locked FROM smart_it_helpdesk_prod.knex_migrations_lock')"
[[ "$applied" == "$source_migrations" && "$lock_state" == 0 ]]
[[ "$(readlink /opt/sihdesk/current)" == "$previous_backend" ]]
[[ "$(readlink /var/www/sihdesk/current)" == "$previous_frontend" ]]
printf '%s\n' "$previous_backend" > "$HOME/sihdesk-previous-backend.txt"
printf '%s\n' "$previous_frontend" > "$HOME/sihdesk-previous-frontend.txt"
rollback_code() {
  trap - ERR
  sudo -n ln -sfn "$previous_backend" /opt/sihdesk/current.rollback
  sudo -n mv -Tf /opt/sihdesk/current.rollback /opt/sihdesk/current
  sudo -n ln -sfn "$previous_frontend" /var/www/sihdesk/current.rollback
  sudo -n mv -Tf /var/www/sihdesk/current.rollback /var/www/sihdesk/current
  sudo -n systemctl restart sihdesk
  echo 'Activation failed; previous code restored. Schema/history and retired-chat deny guard retained.' >&2
  exit 1
}
trap rollback_code ERR
sudo -n ln -s "$destination" /opt/sihdesk/current.next
sudo -n mv -Tf /opt/sihdesk/current.next /opt/sihdesk/current
sudo -n systemctl restart sihdesk
curl --fail --silent --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:5000/api/v1/ready
sudo -n ln -s "$frontend" /var/www/sihdesk/current.next
sudo -n mv -Tf /var/www/sihdesk/current.next /var/www/sihdesk/current
/usr/local/bin/sihdesk-node "$destination/deploy/azure/smoke-production.mjs"
trap - ERR
echo "Activated reviewed candidate: $release_id"
