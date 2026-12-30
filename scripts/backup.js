// Copies the database into the backups folder, and removes daily copies that are too old.
// The server runs this every day; it is also safe to run by hand while people work:
//
//   npm run backup
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config/config.js';
import { copyDatabase, dailyName, removeOldBackups } from '../services/backup/backupService.js';

const { file, backupDir, backupsKept } = config.database;
const db = new DatabaseSync(file, { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
console.log('Copied the database to', copyDatabase(db, backupDir, dailyName()));
db.close();
removeOldBackups(backupDir, backupsKept);
