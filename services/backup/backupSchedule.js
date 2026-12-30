// Copies the database once a day, in a process of its own so nobody waits for it. It looks
// every hour whether today's copy exists, so a restart neither skips a day nor repeats one.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config } from '../../config/config.js';
import { dailyName } from './backupService.js';

const MINUTE = 60 * 1000;

export function startDailyBackups() {
  setTimeout(backUpIfNeeded, MINUTE).unref();
  setInterval(backUpIfNeeded, 60 * MINUTE).unref();
}

function backUpIfNeeded() {
  if (fs.existsSync(path.join(config.database.backupDir, dailyName()))) return;
  execFile(process.execPath, [path.join(ROOT, 'scripts', 'backup.js')], (error, _output, details) => {
    if (error) console.error(`${new Date().toISOString()} The daily backup failed, and will be tried again in an hour.`, details || error);
  });
}
