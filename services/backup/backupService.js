// Copies of a SQLite database; postgresBackup.js makes those of PostgreSQL. A copy is made while people work, is checked, and only then gets its
// name, so a file in the backups folder is always complete.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../../config/config.js';

const DAILY = /^daily-\d{4}-\d{2}-\d{2}\.(db|dump)$/;
export const EXTENSION = config.database.usesPostgres ? '.dump' : '.db';
export const dailyName = (date = new Date()) => `daily-${date.toLocaleDateString('en-CA')}${EXTENSION}`; // YYYY-MM-DD

export function copyDatabase(db, folder, name) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const target = path.join(folder, name);
  const unfinished = `${target}.unfinished`;
  fs.rmSync(unfinished, { force: true });
  db.prepare('VACUUM INTO ?').run(unfinished);
  fs.chmodSync(unfinished, 0o600); // readable by this user only
  checkDatabase(unfinished);
  fs.renameSync(unfinished, target);
  return target;
}

// Throws unless the file is a whole rise-lite database.
export function checkDatabase(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const problem = db.prepare('PRAGMA quick_check').get().quick_check;
    if (problem !== 'ok') throw new Error(`${file} is damaged: ${problem}`);
    db.prepare('SELECT COUNT(*) FROM users').get();
  } finally {
    db.close();
  }
}

// Keeps the newest daily copies. Copies made before an upgrade or a restore are left alone.
export function removeOldBackups(folder, kept) {
  const daily = fs.readdirSync(folder).filter((name) => DAILY.test(name)).sort().reverse();
  for (const name of daily.slice(kept)) fs.rmSync(path.join(folder, name));
}
