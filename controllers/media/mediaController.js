// Pictures, videos, sound and files used in courses.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { config } from '../../config/config.js';
import { ACCEPTED, isDownload, matchesItsExtension } from '../../services/media/fileTypeService.js';
import { HttpError, badRequest } from '../../utils/httpErrors.js';

// The file is already in the waiting folder (see middleware/upload.js). It joins the course's
// media only if its contents are what its name says.
export async function upload(req, res) {
  if (!req.file) throw badRequest('Choose a file.');
  const { path: waitingFile, originalname, size } = req.file;
  const extension = path.extname(originalname).toLowerCase();
  if (!(await matchesItsExtension(waitingFile, extension))) {
    await fs.rm(waitingFile, { force: true });
    throw new HttpError(415, `That file can’t be used. Choose a ${ACCEPTED}.`);
  }
  const name = safeName(originalname) + extension;
  await fs.rename(waitingFile, path.join(config.mediaDir, name));
  res.status(201).json({ path: `media/${name}`, name: path.basename(originalname), size });
}

function safeName(originalName) {
  const base = path.basename(originalName, path.extname(originalName)).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 40) || 'file';
  return `${base}-${crypto.randomBytes(8).toString('hex')}`;
}

// Files are never run as a page, and documents are always saved rather than opened.
export const serve = express.static(config.mediaDir, {
  dotfiles: 'deny', index: false, fallthrough: false,
  setHeaders: (res, file) => {
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    if (isDownload(path.extname(file).toLowerCase())) res.set('Content-Disposition', 'attachment');
  }
});
