// Puts a backup back in place of the database. Stop the server first.
//
//   npm run restore -- daily-2027-01-31.db      (a name in the backups folder, or a path)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config/config.js';
import { checkDatabase, copyDatabase } from '../services/backup/backupService.js';

const { file, backupDir } = config.database;
const stop = (message) => { console.error(message); process.exit(1); };

const wanted = process.argv[2];
if (!wanted) {
  const names = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter((name) => name.endsWith('.db')).sort() : [];
  stop(`Which backup? Run: npm run restore -- <name>\n\n${names.join('\n') || 'There are none yet.'}`);
}
const backup = [path.join(backupDir, wanted), path.resolve(wanted)].find((candidate) => fs.existsSync(candidate));
if (!backup) stop(`${wanted} wasn’t found in ${backupDir}.`);
if (path.resolve(backup) === file) stop('That is the database itself, not a backup.');
checkDatabase(backup);

if (fs.existsSync(file)) {
  const db = new DatabaseSync(file);
  try {
    // Works only if nobody else has the database open, and tidies away its -wal and -shm files.
    db.exec('PRAGMA journal_mode = DELETE');
  } catch {
    stop('The database is in use. Stop the server, then try again.');
  }
  console.log('Kept the database as it was in', copyDatabase(db, backupDir, `before-restore-${Date.now()}.db`));
  db.close();
}
const incoming = `${file}.restoring`;
fs.copyFileSync(backup, incoming);
fs.chmodSync(incoming, 0o600);
fs.renameSync(incoming, file);
console.log(`Restored ${path.basename(backup)}. Start the server again.`);
