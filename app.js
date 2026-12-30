// The web server: protection first, then the API, the course preview, and the built editor.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config/config.js';
import { attachUser } from './middleware/authentication.js';
import { errorHandler } from './middleware/errorHandler.js';
import { logRequests } from './middleware/requestLog.js';
import { sameSiteOnly, securityHeaders } from './middleware/security.js';
import * as healthController from './controllers/health/healthController.js';
import { apiRoutes } from './routes/index.js';
import { previewRoutes } from './routes/course/previewRoutes.js';
import { mediaRoutes } from './routes/media/mediaRoutes.js';
import { asyncHandler } from './utils/asyncHandler.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ? 1 : false);

  app.get('/api/health', asyncHandler(healthController.check)); // for monitoring: no sign-in, not logged
  if (config.production) app.use(logRequests);
  app.use(securityHeaders, sameSiteOnly);
  app.use('/runtime', express.static(config.runtimeDir, { fallthrough: false })); // the course player: public, holds no data
  app.use(['/api', '/media', '/preview'], attachUser);

  app.use('/api', express.json({ limit: '5mb' }), prepareApiRequest, apiRoutes);
  app.use('/media', mediaRoutes);
  app.use('/preview', previewRoutes);

  // Built files have a new name whenever they change, so browsers may keep them. A missing one
  // is a 404, not the editor's page: a tab left open during an update asks for old names.
  app.use('/assets', express.static(path.join(config.editorDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(config.editorDir));
  app.get('*', sendEditor); // any other address is a page of the editor, which reads it in the browser

  app.use(errorHandler);
  return app;
}

function prepareApiRequest(req, res, next) {
  res.set('Cache-Control', 'no-store');
  req.body ??= {};
  next();
}

function sendEditor(_req, res) {
  const page = path.join(config.editorDir, 'index.html');
  if (fs.existsSync(page)) return res.sendFile(page);
  res.type('text').send('The editor isn’t built yet.\n\nWhile developing: npm run dev, then open http://localhost:5173\nOtherwise: npm run build, then reload this page.\n');
}
