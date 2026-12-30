// An empty database for one test file: SQLite in `folder`, or PostgreSQL when TEST_POSTGRES is
// set to an address like postgres://user:password@localhost:5432/postgres, whose user may create
// databases. `npm test` uses SQLite; the pipeline runs the tests on both.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const server = process.env.TEST_POSTGRES && new URL(process.env.TEST_POSTGRES);
export const onPostgres = !!server;

// Returns { env, exec, get, close, remove }: settings for the app, and a way to look behind its back.
export async function testDatabase(folder, name) {
  if (!server) {
    const file = path.join(folder, `${name}.db`);
    const open = (work) => { const db = new DatabaseSync(file); try { db.exec('PRAGMA busy_timeout = 5000'); return work(db); } finally { db.close(); } };
    return { env: { DB_FILE: file }, exec: async (sql) => open((db) => db.exec(sql)), get: async (sql) => open((db) => db.prepare(sql).get()), remove: async () => {} };
  }
  const database = `rise_test_${name}_${process.pid}`;
  const query = async (sql, target) => {
    const url = new URL(server);
    if (target) url.pathname = target;
    const client = new pg.Client({ connectionString: url.href });
    await client.connect();
    try { return await client.query(sql); } finally { await client.end(); }
  };
  await query(`CREATE DATABASE ${database}`);
  return {
    env: {
      DB_HOST: server.hostname, DB_PORT: server.port || '5432', DB_USER: decodeURIComponent(server.username),
      DB_PASSWORD: decodeURIComponent(server.password), DB_NAME: database, DB_FILE: path.join(folder, 'unused.db')
    },
    exec: (sql) => query(sql, database),
    get: async (sql) => (await query(sql, database)).rows[0],
    remove: () => query(`DROP DATABASE ${database} WITH (FORCE)`)
  };
}
