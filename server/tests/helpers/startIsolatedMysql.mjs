import { spawn, spawnSync } from 'node:child_process';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';

const workspace = path.resolve('work/production-improvements');
const projectRoot=fileURLToPath(new URL('../../../',import.meta.url));
if(path.resolve(process.cwd()).toLowerCase()!==path.resolve(projectRoot).toLowerCase())throw new Error('RUN_FROM_PROJECT_ROOT');
let recorded=false;try{await access(path.join(workspace,'isolated-test.env'));recorded=true;}catch{}
if(recorded)throw new Error('ISOLATED_INSTANCE_ALREADY_RECORDED_USE_EXISTING_ENV_DO_NOT_RESET');
const datadir = path.join(workspace, `mysql-${Date.now()}`);
const executable = process.env.ISOLATED_MYSQLD || 'C:/Program Files/MySQL/MySQL Server 8.4/bin/mysqld.exe';
await mkdir(datadir, { recursive: true });
const init = spawnSync(executable, ['--no-defaults', '--initialize-insecure', `--datadir=${datadir}`,
  `--log-error=${path.join(datadir, 'init.log')}`], { windowsHide: true, stdio: 'ignore' });
if (init.status !== 0) throw new Error('ISOLATED_MYSQL_INITIALIZATION_FAILED');
const child = spawn(executable, ['--no-defaults', `--datadir=${datadir}`, '--port=13307', '--bind-address=127.0.0.1',
  '--mysqlx=0', '--innodb-buffer-pool-size=64M', '--max-connections=25', '--skip-log-bin',
  `--log-error=${path.join(datadir, 'server.log')}`], { windowsHide: true, detached: true, stdio: 'ignore' });
child.unref();
let root;
for (let attempt = 0; attempt < 30; attempt++) {
  try { root = await mysql.createConnection({ host: '127.0.0.1', port: 13307, user: 'root', connectTimeout: 1000 }); break; }
  catch { await new Promise(resolve => setTimeout(resolve, 500)); }
}
if (!root) throw new Error('ISOLATED_MYSQL_NOT_READY');
const [[identity]] = await root.query('SELECT @@datadir AS datadir, @@port AS port');
if (path.resolve(identity.datadir).toLowerCase() !== path.resolve(datadir).toLowerCase() || identity.port !== 13307) {
  await root.end(); throw new Error('ISOLATED_INSTANCE_IDENTITY_REJECTED');
}
const password = randomBytes(24).toString('hex');
await root.query('CREATE DATABASE smart_it_helpdesk_new_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
for (const [account, grants] of [
  ['sih_new_test', 'SELECT,INSERT,UPDATE,DELETE'],
  ['sih_new_test_migrate', 'SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,INDEX,REFERENCES'],
]) {
  await root.query(`CREATE USER '${account}'@'127.0.0.1' IDENTIFIED BY ?`, [password]);
  await root.query(`GRANT ${grants} ON smart_it_helpdesk_new_test.* TO '${account}'@'127.0.0.1'`);
}
await root.end();
const values = { NODE_ENV: 'test', SESSION_SECRET: randomBytes(32).toString('hex'), DB_TEST_NAME: 'smart_it_helpdesk_new_test',
  DB_TEST_HOST: '127.0.0.1', DB_TEST_PORT: '13307', DB_TEST_USER: 'sih_new_test', DB_TEST_PASSWORD: password,
  DB_TEST_MIGRATION_USER: 'sih_new_test_migrate', DB_TEST_MIGRATION_PASSWORD: password,
  RUN_IMPROVEMENT_INTEGRATION: '1', ISOLATED_IMPROVEMENT_DATADIR: datadir,
  GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',GEMINI_API_KEY:'',SMTP_HOST:'',SMTP_USER:'',SMTP_PASSWORD:'',
  TICKET_ROUTING_ENABLED:'false',TICKET_WORKFLOW_FIVE_STATES:'false',UPLOAD_DIR:'work/production-improvements/isolated-uploads' };
await writeFile(path.join(workspace, 'isolated-test.env'), Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 });
await writeFile(path.join(workspace, 'mysql-instance.json'), JSON.stringify({ pid: child.pid, datadir, port: 13307 }));
console.log('Isolated test-only MySQL ready on 127.0.0.1:13307; production/local development databases untouched.');
