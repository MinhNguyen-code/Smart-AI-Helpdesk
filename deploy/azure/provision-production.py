#!/usr/bin/env python3
"""One-time empty production DB provisioning; never reset existing resources."""
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile

def mysql(sql, confidential=False):
    result = subprocess.run(['sudo', '-n', 'mysql', '--batch', '--skip-column-names'],
                            input=sql, text=True, capture_output=True)
    if result.returncode:
        raise SystemExit('MySQL provisioning failed; inspect server locally. No secrets printed.'
                         if confidential else result.stderr.strip())
    return result.stdout.strip()

admin = sys.argv[1].lower().strip()
if not re.fullmatch(r'[^\s@\x00-\x1f"\\]+@[^\s@\x00-\x1f"\\]+\.[^\s@\x00-\x1f"\\]+', admin):
    raise SystemExit('Invalid administrator email')
if subprocess.run(['sudo', '-n', 'test', '-e', '/etc/sihdesk/runtime.env']).returncode == 0:
    raise SystemExit('Existing production config found; provisioning refused without changing it.')
if mysql("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='smart_it_helpdesk_prod';"):
    raise SystemExit('Existing production database found; provisioning refused without changing it.')
if mysql("SELECT user FROM mysql.user WHERE user IN ('sih_prod_app','sih_prod_migrate');"):
    raise SystemExit('Existing production accounts found; provisioning refused without changing them.')

app_password, migration_password = secrets.token_hex(32), secrets.token_hex(32)
mysql(f"""
CREATE DATABASE smart_it_helpdesk_prod CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sih_prod_app'@'127.0.0.1' IDENTIFIED BY '{app_password}' WITH MAX_USER_CONNECTIONS 8;
CREATE USER 'sih_prod_migrate'@'127.0.0.1' IDENTIFIED BY '{migration_password}' WITH MAX_USER_CONNECTIONS 4;
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_it_helpdesk_prod.* TO 'sih_prod_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON smart_it_helpdesk_prod.* TO 'sih_prod_migrate'@'127.0.0.1';
""", confidential=True)

runtime = {
    'NODE_ENV': 'production', 'HOST': '127.0.0.1', 'PORT': '5000',
    'CLIENT_URL': 'https://sihdesk.tech', 'DB_PROD_HOST': '127.0.0.1',
    'DB_PROD_PORT': '3306', 'DB_PROD_NAME': 'smart_it_helpdesk_prod',
    'DB_PROD_USER': 'sih_prod_app', 'DB_PROD_PASSWORD': app_password,
    'DB_POOL_MAX': '4', 'SESSION_SECRET': secrets.token_hex(48),
    'GOOGLE_CLIENT_ID': '', 'GOOGLE_CLIENT_SECRET': '',
    'GOOGLE_CALLBACK_URL': 'https://sihdesk.tech/api/v1/auth/google/callback',
    'INITIAL_ADMIN_EMAIL': admin, 'UPLOAD_DIR': '/var/lib/sihdesk/uploads',
    'MAX_FILE_SIZE_MB': '10', 'TICKET_ROUTING_ENABLED': 'false',
    'GEMINI_API_KEY': '', 'GEMINI_MODEL': '', 'GEMINI_MAX_OUTPUT_TOKENS': '350',
    'SMTP_HOST': '', 'SMTP_PORT': '587', 'SMTP_USER': '', 'SMTP_PASSWORD': '',
    'SMTP_FROM': '', 'NODE_OPTIONS': '--max-old-space-size=128',
}
migration = {'DB_PROD_MIGRATION_USER': 'sih_prod_migrate',
             'DB_PROD_MIGRATION_PASSWORD': migration_password}
subprocess.run(['sudo', '-n', 'install', '-d', '-m', '0700', '/etc/sihdesk'], check=True)
for name, values in [('runtime.env', runtime), ('migration.env', migration)]:
    fd, tmp = tempfile.mkstemp(prefix='sihdesk-env-')
    try:
        with os.fdopen(fd, 'w') as out:
            for key, value in values.items():
                out.write(f'{key}="{value}"\n')
        subprocess.run(['sudo', '-n', 'install', '-m', '0600', '-o', 'root', '-g', 'root',
                        tmp, '/etc/sihdesk/' + name], check=True)
    finally:
        Path(tmp).unlink(missing_ok=True)
print('Created empty production schema, scoped accounts and protected configuration. No secrets printed.')
