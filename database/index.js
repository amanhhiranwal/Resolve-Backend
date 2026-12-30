// The app's one database. Node runs this file once, the first time it is imported, so every
// model shares the same connections:
//
//   import { database } from '../../database/index.js';
//   const user = await database.get('SELECT * FROM users WHERE id = ?', id);
//
// It is PostgreSQL if DB_HOST is set in .env, and otherwise a SQLite file. Both answer to the
// same calls, and the SQL in models/ is written so that both understand it.
import { config, postgresSettings } from '../config/config.js';

export const database = config.database.usesPostgres ? await openPostgres() : await openSqlite();

async function openPostgres() {
  const { PostgresPool } = await import('./postgresPool.js');
  const { runPostgresMigrations } = await import('./postgresMigrations.js');
  const pool = new PostgresPool({ ...postgresSettings(), connections: config.database.readers + 1 });
  await runPostgresMigrations(pool);
  return pool;
}

async function openSqlite() {
  const { ConnectionPool } = await import('./connectionPool.js');
  const { runMigrations } = await import('./migrations.js');
  runMigrations(config.database.file, config.database.backupDir);
  return new ConnectionPool(config.database);
}
