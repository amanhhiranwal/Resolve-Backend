// Receives one uploaded file into a waiting folder, where it stays until it has been checked.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config/config.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpErrors.js';

const waitingFolder = path.join(config.mediaDir, '.incoming');
fs.mkdirSync(waitingFolder, { recursive: true });
// What a crash left behind: nothing takes a day to upload.
for (const name of fs.readdirSync(waitingFolder)) {
  const file = path.join(waitingFolder, name);
  if (Date.now() - fs.statSync(file).mtimeMs > 24 * 60 * 60 * 1000) fs.rmSync(file, { force: true });
}

// A full disk would stop everyone from saving, so uploads stop first.
const KEEP_FREE = 1024 ** 3;
export const requireSpace = asyncHandler(async (req, _res, next) => {
  const { bavail, bsize } = await fsp.statfs(config.mediaDir);
  if (bavail * bsize - (Number(req.get('content-length')) || 0) < KEEP_FREE) {
    throw new HttpError(507, 'The server is almost out of space, so this file can’t be added. Tell a Super Admin.');
  }
  next();
});

export const receiveFile = multer({
  dest: waitingFolder,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1, fields: 5 }
}).single('file');
