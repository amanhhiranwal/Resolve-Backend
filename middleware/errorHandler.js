// Last in line: sends a plain message, and keeps internal details in the server's own log.
import { HttpError } from '../utils/httpErrors.js';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message, ...error.details });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'This course is too large to save.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request couldn’t be read.' });
  if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'That file is too large.' });
  // Express and multer mark a request they can't use, such as a broken address or a cancelled upload.
  if (error.name === 'MulterError' || (error.status >= 400 && error.status < 500)) {
    return res.status(error.status || 400).json({ error: error.status === 404 ? 'That file wasn’t found.' : 'The request couldn’t be read.' });
  }
  if (error.code === 'ENOSPC') {
    console.error('The disk is full.');
    return res.status(507).json({ error: 'The server is out of space. Tell a Super Admin.' });
  }
  console.error(`${new Date().toISOString()} ${req.method} ${req.path} failed:`, error);
  res.status(500).json({ error: 'Something went wrong on the server. Try again.' });
}
