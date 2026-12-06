#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/apps/Smart-AI-Helpdesk"
sudo -n install -d -m 0700 /var/backups/sihdesk
sudo -n install -m 0750 deploy/azure/backup-production.sh /usr/local/sbin/sihdesk-backup
for unit in sihdesk.service sihdesk-migrate.service sihdesk-bootstrap.service sihdesk-backup.service sihdesk-backup.timer; do
    sudo -n install -m 0644 "deploy/azure/$unit" "/etc/systemd/system/$unit"
done
sudo -n systemd-analyze verify /etc/systemd/system/sihdesk.service /etc/systemd/system/sihdesk-migrate.service /etc/systemd/system/sihdesk-bootstrap.service /etc/systemd/system/sihdesk-backup.service /etc/systemd/system/sihdesk-backup.timer
sudo -n systemctl daemon-reload
sudo -n systemctl start sihdesk-backup.service
sudo -n systemctl start sihdesk-migrate.service
sudo -n systemctl start sihdesk-bootstrap.service
sudo -n systemctl enable --now sihdesk.service sihdesk-backup.timer
sudo -n install -d -m 0700 /etc/sihdesk/nginx-backups
if test -f /etc/nginx/sites-available/sihdesk; then
    sudo -n cp -a /etc/nginx/sites-available/sihdesk "/etc/sihdesk/nginx-backups/sihdesk.$(date -u +%Y%m%dT%H%M%SZ)"
fi
sudo -n install -m 0644 deploy/azure/nginx-http.conf /etc/nginx/sites-available/sihdesk
sudo -n install -m 0644 deploy/azure/nginx-logging.conf /etc/nginx/conf.d/sihdesk-logging.conf
if ! test -e /etc/nginx/sites-enabled/sihdesk; then
    sudo -n ln -s /etc/nginx/sites-available/sihdesk /etc/nginx/sites-enabled/sihdesk
fi
sudo -n nginx -t
sudo -n systemctl reload nginx
curl --fail --silent --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:5000/api/v1/ready
printf '\n'
curl --fail --silent -H 'Host: sihdesk.tech' http://127.0.0.1/api/v1/ready
printf '\n'
