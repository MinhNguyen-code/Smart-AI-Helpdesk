#!/usr/bin/env bash
# Execute as azureuser, from ~/apps/Smart-AI-Helpdesk, after tests/build pass.
set -euo pipefail
repo="$HOME/apps/Smart-AI-Helpdesk"
cd "$repo"
test -s dist/index.html
test -d node_modules
node_source="$HOME/.nvm/versions/node/v24.23.0/bin/node"
test -x "$node_source"
release="$(git rev-parse --short=12 HEAD)-$(date -u +%Y%m%dT%H%M%SZ)"
destination="/opt/sihdesk/releases/$release"
sudo -n install -d -m 0755 /opt/sihdesk/releases /var/www/sihdesk/releases /var/www/sihdesk/acme
if ! getent passwd sihdesk >/dev/null; then
    sudo -n useradd --system --home-dir /var/lib/sihdesk --shell /usr/sbin/nologin sihdesk
fi
sudo -n install -d -m 0750 -o sihdesk -g sihdesk /var/lib/sihdesk /var/lib/sihdesk/uploads
sudo -n install -m 0755 "$node_source" /usr/local/bin/sihdesk-node
sudo -n install -d -m 0755 "$destination"
tar -cf - package.json package-lock.json knexfile.js shared server/src server/migrations server/seeds server/scripts deploy/azure node_modules \
    | sudo -n tar -xf - -C "$destination"
sudo -n chown -R root:root "$destination"
sudo -n chmod -R go-w "$destination"
sudo -n cp -a dist "/var/www/sihdesk/releases/$release"
sudo -n chown -R root:root "/var/www/sihdesk/releases/$release"
sudo -n find "/var/www/sihdesk/releases/$release" -type d -exec chmod 0755 {} +
sudo -n find "/var/www/sihdesk/releases/$release" -type f -exec chmod 0644 {} +
# Preserve previous symlink targets for code rollback; never run migration down.
readlink /opt/sihdesk/current > "$HOME/sihdesk-previous-backend.txt" || true
readlink /var/www/sihdesk/current > "$HOME/sihdesk-previous-frontend.txt" || true
sudo -n ln -s "$destination" /opt/sihdesk/current.next
sudo -n mv -Tf /opt/sihdesk/current.next /opt/sihdesk/current
sudo -n ln -s "/var/www/sihdesk/releases/$release" /var/www/sihdesk/current.next
sudo -n mv -Tf /var/www/sihdesk/current.next /var/www/sihdesk/current
printf 'Release prepared: %s\n' "$release"
