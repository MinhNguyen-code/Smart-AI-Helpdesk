#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/apps/Smart-AI-Helpdesk"
test "$(getent ahostsv4 sihdesk.tech | awk 'NR==1 {print $1}')" = '20.24.217.81'
# HTTPS is requested only after public DNS and the HTTP challenge were verified.
sudo -n certbot certonly --webroot -w /var/www/sihdesk/acme -d sihdesk.tech \
    --email "${CERTBOT_EMAIL:?Set the owner-approved certificate contact email}" --agree-tos --non-interactive --keep-until-expiring
config=$(mktemp)
trap 'rm -f "$config"' EXIT
python3 - "$config" <<'PY'
from pathlib import Path
import sys
content = Path('deploy/azure/nginx-http.conf').read_text()
content = content.replace('listen 80;', 'listen 443 ssl http2;').replace('listen [::]:80;', 'listen [::]:443 ssl http2;')
content = content.replace('    server_tokens off;', '''    ssl_certificate /etc/letsencrypt/live/sihdesk.tech/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sihdesk.tech/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SIH_TLS:5m;
    ssl_session_timeout 1d;
    add_header Strict-Transport-Security "max-age=31536000" always;
    server_tokens off;''')
redirect = '''server {
    listen 80;
    listen [::]:80;
    server_name sihdesk.tech;
    server_tokens off;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/sihdesk/acme;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 308 https://sihdesk.tech$request_uri; }
}
'''
Path(sys.argv[1]).write_text(redirect + content)
PY
sudo -n cp -a /etc/nginx/sites-available/sihdesk "/etc/sihdesk/nginx-backups/sihdesk.pre-https.$(date -u +%Y%m%dT%H%M%SZ)"
sudo -n install -m 0644 "$config" /etc/nginx/sites-available/sihdesk
sudo -n nginx -t
sudo -n systemctl reload nginx
sudo -n install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\n/usr/sbin/nginx -t && /bin/systemctl reload nginx\n' > "$config"
sudo -n install -m 0750 "$config" /etc/letsencrypt/renewal-hooks/deploy/sihdesk-nginx-reload
sudo -n systemctl enable --now certbot.timer
curl --fail --silent https://sihdesk.tech/api/v1/ready
printf '\n'

