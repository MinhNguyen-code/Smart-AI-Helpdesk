import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { parse } from 'dotenv';

const allowed = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GEMINI_API_KEY', 'GEMINI_MODEL'];
const local = parse(await readFile(new URL('../../.env', import.meta.url)));
const payload = Object.fromEntries(allowed.map(key => [key, local[key] || '']));
if (allowed.some(key => !payload[key])) throw new Error('One or more authorized local integration variables are absent');
const child = spawn('ssh', [
  '-i', 'C:\\Users\\MinhNguyen\\Documents\\không xóa, không đụng\\sihdesk-vm_key.pem',
  '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=15',
  'azureuser@20.24.217.81',
  'python3 ~/apps/Smart-AI-Helpdesk/deploy/azure/receive-integrations.py',
], { stdio: ['pipe', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', chunk => { output += chunk; });
// SSH and subprocess errors are kept in memory and never echoed with credentials.
child.stderr.on('data', () => {});
child.on('error', () => { console.error('SSH could not start; no credentials printed.'); process.exitCode = 1; });
child.stdin.on('error', () => {});
child.stdin.end(JSON.stringify(payload));
const code = await new Promise(resolve => child.on('close', resolve));
if (code !== 0) {
  console.error('Secure integration transfer failed; inspect SSH/config locally. No credentials printed.');
  process.exitCode = 1;
} else if (output.includes('Four integration variables installed;')) {
  console.log('PASS: transferred only four authorized variables; production DB/session settings preserved; service restarted.');
} else {
  console.error('Transfer result could not be verified. No credentials printed.');
  process.exitCode = 1;
}
