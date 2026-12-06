#!/usr/bin/env python3
"""Run interactively over SSH. Credentials never appear in argv, output or history."""
import getpass
import os
from pathlib import Path
import re
import subprocess
import tempfile

if not os.isatty(0):
    raise SystemExit('Run in your own interactive SSH terminal, not in chat.')
result = subprocess.run(['sudo', '-n', 'cat', '/etc/sihdesk/runtime.env'],
                        text=True, capture_output=True, check=True)
values = {}
for line in result.stdout.splitlines():
    if '=' in line and not line.startswith('#'):
        key, value = line.split('=', 1)
        values[key] = value.strip().strip('"')
print('Enter credentials from Google Cloud / AI Studio. Blank keeps current value.')
for key in ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GEMINI_API_KEY', 'GEMINI_MODEL']:
    value = getpass.getpass(key + ': ').strip()
    if value:
        if not re.fullmatch(r'[A-Za-z0-9._:/@,+-]+', value):
            raise SystemExit('Unexpected credential characters; config not changed.')
        values[key] = value
if not values.get('GOOGLE_CLIENT_ID') or not values.get('GOOGLE_CLIENT_SECRET'):
    raise SystemExit('Both OAuth credentials required; config not changed.')
if not values['GOOGLE_CLIENT_ID'].endswith('.apps.googleusercontent.com'):
    raise SystemExit('Unexpected Google OAuth client ID; config not changed.')
if values.get('GEMINI_API_KEY') and not values.get('GEMINI_MODEL'):
    raise SystemExit('Set a model available to your Gemini key; config not changed.')
fd, tmp = tempfile.mkstemp(prefix='sihdesk-integrations-')
try:
    with os.fdopen(fd, 'w') as out:
        for key, value in values.items():
            out.write(f'{key}="{value}"\n')
    subprocess.run(['sudo', '-n', 'install', '-m', '0600', '-o', 'root', '-g', 'root',
                    tmp, '/etc/sihdesk/runtime.env'], check=True)
finally:
    Path(tmp).unlink(missing_ok=True)
subprocess.run(['sudo', '-n', 'systemctl', 'restart', 'sihdesk'], check=True)
print('Configuration saved and service restarted. No secrets printed.')
