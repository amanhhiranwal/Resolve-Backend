// The PostgreSQL side of the database. Skipped unless TEST_POSTGRES is set (see helpers/testDatabase.js).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { PostgresPool, numbered } from '../database/postgresPool.js';
import { runPostgresMigrations } from '../database/postgresMigrations.js';
import { onPostgres, testDatabase } from './helpers/testDatabase.js';

const options = { skip: !onPostgres && 'TEST_POSTGRES isn’t set' };
let database;
let pool;
const count = async () => (await pool.get('SELECT COUNT(*) AS n FROM notes')).n;
const add = (text) => pool.run('INSERT INTO notes (text) VALUES (?)', text);

before(async () => {
  if (!onPostgres) return;
  database = await testDatabase('', 'pool');
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = database.env;
  pool = new PostgresPool({ host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, database: DB_NAME, connections: 4 });
  await runPostgresMigrations(pool);
  await pool.run('CREATE TABLE notes (text TEXT NOT NULL)');
});
after(async () => { if (onPostgres) { await pool.close(); await database.remove(); } });

test('values get numbers, and question marks in a text stay', () => {
  assert.equal(numbered("SELECT '?' WHERE a = ? AND b = ?"), "SELECT '?' WHERE a = $1 AND b = $2");
});

test('starting again changes nothing', options, async () => {
  await runPostgresMigrations(pool);
  assert.equal((await pool.get('SELECT COUNT(*) AS n FROM workflow')).n, 1);
});

test('a transaction that fails changes nothing, and the next change still works', options, async () => {
  await assert.rejects(pool.transaction(async () => { await add('lost'); throw new Error('stop'); }), /stop/);
  await assert.rejects(add(null), /not-null/);
  assert.equal(await count(), 0);
  assert.deepEqual(await add('kept'), { changes: 1 });
  assert.equal(await count(), 1);
});

test('others don’t see a transaction until it is finished, and their changes wait for it', options, async () => {
  let finish;
  const paused = new Promise((resolve) => { finish = resolve; });
  const work = pool.transaction(async () => {
    await Promise.all([add('first'), count()]);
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

test('it carries on by itself after PostgreSQL drops its connections', options, async () => {
  await database.exec('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()');
  await new Promise((resolve) => setTimeout(resolve, 200));
  await add('after');
  assert.equal(await count(), 5);
});
