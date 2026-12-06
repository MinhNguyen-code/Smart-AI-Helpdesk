#!/usr/bin/env python3
"""Accept exactly four authorized integration variables over encrypted SSH stdin."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

allowed = {'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GEMINI_API_KEY', 'GEMINI_MODEL'}
incoming = json.load(sys.stdin)
if set(incoming) != allowed or any(not isinstance(v, str) or not v for v in incoming.values()):
    raise SystemExit('Exactly four non-empty integration variables are required')
if any(not re.fullmatch(r'[A-Za-z0-9._:/@,+-]+', value) for value in incoming.values()):
    raise SystemExit('Unexpected integration value format; no config changed')
if not incoming['GOOGLE_CLIENT_ID'].endswith('.apps.googleusercontent.com'):
    raise SystemExit('Unexpected OAuth client ID format; no config changed')
result = subprocess.run(['sudo', '-n', 'cat', '/etc/sihdesk/runtime.env'],
                        text=True, capture_output=True, check=True)
values = {}
for line in result.stdout.splitlines():
    if '=' in line and not line.startswith('#'):
        key, value = line.split('=', 1)
        values[key] = value.strip().strip('"')
protected = {key: value for key, value in values.items() if key.startswith('DB_') or key == 'SESSION_SECRET'}
values.update(incoming)
values['GOOGLE_CALLBACK_URL'] = 'https://sihdesk.tech/api/v1/auth/google/callback'
assert protected == {key: value for key, value in values.items() if key.startswith('DB_') or key == 'SESSION_SECRET'}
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
print('Four integration variables installed; production DB settings and session secret preserved; service restarted.')
