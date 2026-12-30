// Copies of a PostgreSQL database, made with its own tools: pg_dump and pg_restore.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { postgresSettings } from '../../config/config.js';

function tool(name, args) {
  const { host, port, user, password, database } = postgresSettings();
  // Passed on like this, the password doesn't show in the list of running programs.
  const env = { ...process.env, PGHOST: host, PGPORT: String(port), PGUSER: user, PGPASSWORD: password, PGDATABASE: database };
  return execFileSync(name, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

export function copyPostgres(folder, name) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const target = path.join(folder, name);
  const unfinished = `${target}.unfinished`;
  fs.writeFileSync(unfinished, '', { mode: 0o600 }); // readable by this user only
  tool('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', `--file=${unfinished}`]);
  checkCopy(unfinished);
  fs.renameSync(unfinished, target);
  return target;
}

// Throws unless the file is a whole copy of a rise-lite database.
export function checkCopy(file) {
  if (!/TABLE DATA \S+ users /.test(tool('pg_restore', ['--list', file]))) throw new Error(`${file} isn’t a copy of a rise-lite database.`);
}

export const isInUse = () => tool('psql', ['-AtXc', "SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database() AND application_name = 'rise-lite'"]).trim() !== '0';

// Everything is replaced, or nothing if it fails.
export const restorePostgres = (file) => tool('pg_restore', ['--clean', '--if-exists', '--no-owner', '--no-privileges', '--single-transaction', '--exit-on-error', `--dbname=${postgresSettings().database}`, file]);
