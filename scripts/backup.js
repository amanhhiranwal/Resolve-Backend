// Copies the database into the backups folder, and removes daily copies that are too old.
// The server runs this every day; it is also safe to run by hand while people work:
//
//   npm run backup
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config/config.js';
import { copyDatabase, dailyName, removeOldBackups } from '../services/backup/backupService.js';
import { copyPostgres } from '../services/backup/postgresBackup.js';

const { file, backupDir, backupsKept, usesPostgres } = config.database;

function copySqlite() {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    return copyDatabase(db, backupDir, dailyName());
  } finally {
    db.close();
  }
}

console.log('Copied the database to', usesPostgres ? copyPostgres(backupDir, dailyName()) : copySqlite());
removeOldBackups(backupDir, backupsKept);
