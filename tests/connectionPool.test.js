import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConnectionPool } from '../database/connectionPool.js';
import { runMigrations } from '../database/migrations.js';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rise-pool-'));
let pool;
const count = async () => (await pool.get('SELECT COUNT(*) AS n FROM notes')).n;
const add = (text) => pool.run('INSERT INTO notes (text) VALUES (?)', text);

before(async () => {
  const file = path.join(folder, 'pool.db');
  runMigrations(file);
  pool = new ConnectionPool({ file, readers: 3 });
  await pool.run('CREATE TABLE notes (text TEXT NOT NULL)');
});
after(async () => {
  await pool.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

test('a transaction that fails changes nothing, and the next change still works', async () => {
  await assert.rejects(pool.transaction(async () => { await add('lost'); throw new Error('stop'); }), /stop/);
  await assert.rejects(add(null), /NOT NULL/);
  assert.equal(await count(), 0);
  await add('kept');
  assert.equal(await count(), 1);
});

test('others don’t see a transaction until it is finished, and their changes wait for it', async () => {
  let finish;
  const paused = new Promise((resolve) => { finish = resolve; });
  const work = pool.transaction(async () => {
    await add('first');
    assert.equal(await count(), 2, 'it sees its own change');
    await paused;
    await add('second');
  });
  const other = add('third');
  assert.equal(await count(), 1, 'reading goes on meanwhile');
  finish();
  await Promise.all([work, other]);
  assert.deepEqual((await pool.all('SELECT text FROM notes')).map((n) => n.text), ['kept', 'first', 'second', 'third']);
});

test('reading connections can’t change anything', async () => {
  await assert.rejects(pool.all("INSERT INTO notes (text) VALUES ('x') RETURNING text"), /readonly/i);
});

test('hundreds of queries at once all get their own answer', async () => {
  const answers = await Promise.all(Array.from({ length: 500 }, (_, i) => pool.get('SELECT ? AS n', i)));
  assert.ok(answers.every((row, i) => row.n === i));
});

// With `node --watch`, Node sends notes of its own from each connection's thread.
test('the pool works while the server is being watched for changes', () => {
  const script = path.join(folder, 'watched.mjs');
  fs.writeFileSync(script, `
    import { ConnectionPool } from ${JSON.stringify(new URL('../database/connectionPool.js', import.meta.url).href)};
    const pool = new ConnectionPool({ file: ${JSON.stringify(path.join(folder, 'watched.db'))}, readers: 2 });
    console.log((await pool.get('SELECT 7 AS n')).n);
    await pool.close();`);
  const output = execFileSync(process.execPath, [script],
    { encoding: 'utf8', env: { ...process.env, WATCH_REPORT_DEPENDENCIES: '1' }, stdio: 'pipe' });
  assert.equal(output.trim(), '7');
});
