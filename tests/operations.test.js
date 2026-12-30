// Running the app for real: production settings, health, backups, restoring, and locked-out people.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { onPostgres, testDatabase } from './helpers/testDatabase.js';

const PORT = '4398';
const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'first-password';
const backend = path.join(import.meta.dirname, '..');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rise-operations-'));
const backups = path.join(folder, 'backups');
const database = await testDatabase(folder, 'operations');
const type = onPostgres ? 'dump' : 'db';
const env = {
  PATH: process.env.PATH, NODE_ENV: 'production', RISE_ENV_FILE: '/dev/null/none', HOST: '127.0.0.1', PORT,
  ADMIN_EMAIL: 'boss@test', ADMIN_PASSWORD: PASSWORD, ...database.env, BACKUP_DIR: backups,
  MEDIA_DIR: path.join(folder, 'media'), BACKUPS_KEPT: '2', SECURE_COOKIES: 'true', TRUST_PROXY: 'true'
};
let server;
let log = '';

const start = async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: backend, env });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (text) => { log += text; if (String(text).includes('is running')) resolve(); });
    server.stderr.on('data', (text) => { log += text; });
    server.once('exit', () => reject(new Error(log)));
  });
};
const stop = () => new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
const script = (name, ...args) => spawnSync(process.execPath, [`scripts/${name}.js`, ...args], { cwd: backend, env, encoding: 'utf8' });
const signIn = async (password) => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7' }, body: JSON.stringify({ email: 'boss@test', password })
  });
  return { status: res.status, cookie: res.headers.getSetCookie()[0] || '', body: await res.json() };
};

before(start);
after(async () => { await stop(); await database.remove(); fs.rmSync(folder, { recursive: true, force: true }); });

test('a production server keeps cookies to https, and asks the first person for a new password', async () => {
  const { status, cookie, body } = await signIn(PASSWORD);
  assert.equal(status, 200);
  assert.match(cookie, /; Secure/);
  assert.equal(body.user.mustChangePassword, true);
});

test('health is open to monitoring', async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.deepEqual([res.status, await res.json()], [200, { ok: true }]);
});

test('requests are logged with the person’s own address, and without what they searched for', async () => {
  await fetch(`${BASE}/api/report/activity?search=private-words`);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.match(log, /203\.0\.113\.7 POST \/api\/auth\/login 200 \d+ms/);
  assert.match(log, /GET \/api\/report\/activity 401/);
  assert.doesNotMatch(log, /private-words|api\/health/);
});

test('broken addresses and missing files get a plain answer, not a server error or the editor', async () => {
  for (const [address, status] of [['/%E0%A4%A', 400], ['/assets/from-an-older-version.js', 404], ['/runtime/nothing.js', 404]]) {
    assert.equal((await fetch(BASE + address)).status, status, address);
  }
});

test('a backup can be made while the server runs, old ones go, and it can be restored', async () => {
  fs.mkdirSync(backups, { recursive: true });
  for (const name of [`daily-2020-01-01.${type}`, `daily-2020-01-02.${type}`, 'before-version-4-1.db']) fs.writeFileSync(path.join(backups, name), '');
  const made = script('backup');
  assert.equal(made.status, 0, made.stderr);
  const names = fs.readdirSync(backups).sort();
  assert.equal(names.length, 3, names.join());
  assert.deepEqual(names.slice(0, 2), ['before-version-4-1.db', `daily-2020-01-02.${type}`]);
  const today = names[2];

  assert.match(script('restore', today).stderr, /in use/, 'refused while the server runs');
  await stop();
  await database.exec('DELETE FROM users');
  assert.notEqual(script('restore', `daily-2020-01-02.${type}`).status, 0, 'a file that isn’t a database is refused');
  const restored = script('restore', today);
  assert.equal(restored.status, 0, restored.stderr);
  await start();
  assert.equal((await signIn(PASSWORD)).status, 200);
  assert.ok(fs.readdirSync(backups).some((name) => name.startsWith('before-restore-')), 'what was replaced is kept');
});

test('someone locked out gets a temporary password', async () => {
  const { cookie } = await signIn(PASSWORD);
  const { stdout } = script('reset-password', 'Boss@test');
  const temporary = stdout.trim().split(': ')[1];
  assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { cookie: cookie.split(';')[0] } })).status, 401, 'signed out');
  assert.equal((await signIn(PASSWORD)).status, 401);
  assert.equal((await signIn(temporary)).body.user.mustChangePassword, true);
  assert.equal(script('reset-password', 'nobody@test').status, 1);
});

test('a database from a newer version isn’t opened', async () => {
  const newer = await testDatabase(folder, 'newer');
  await newer.exec(onPostgres ? 'CREATE TABLE schema_version (version INTEGER); INSERT INTO schema_version VALUES (999)' : 'PRAGMA user_version = 999');
  const { status, stderr } = spawnSync(process.execPath, ['server.js'], { cwd: backend, env: { ...env, ...newer.env, PORT: '4399' }, encoding: 'utf8', timeout: 10_000 });
  assert.notEqual(status, 0);
  assert.match(stderr, /newer version/);
  await newer.remove();
});

test('a course inside another website’s page still starts, and finds an LMS that answers true', () => {
  const code = fs.readFileSync(path.join(backend, 'runtime', 'scorm-api.js'), 'utf8');
  const play = (window) => {
    window.location = { search: '' };
    vm.runInNewContext(code, { window, localStorage: { getItem: () => null } });
    return window.RLTracking;
  };
  const otherSite = new Proxy({}, { get() { throw new Error('Blocked a frame from accessing a cross-origin frame.'); } });
  assert.equal(play({ parent: otherSite }).mode, 'standalone');
  const values = {};
  const lms = { LMSInitialize: () => true, LMSGetValue: (key) => values[key] || '', LMSSetValue: (key, value) => { values[key] = value; return true; }, LMSCommit: () => true };
  const tracking = play({ parent: { API: lms, parent: otherSite } });
  assert.equal(tracking.init(), true);
  assert.equal(values['cmi.core.lesson_status'], 'incomplete');
});
