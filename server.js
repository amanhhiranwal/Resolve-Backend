// Starts rise-lite: checks the port, opens the database, makes sure someone can sign in, listens.
import net from 'node:net';
import os from 'node:os';
import { config, firstAdmin } from './config/config.js';

const stop = (message) => { console.error(`\n  ${message}\n`); process.exit(1); };

// Done before the database is opened, so a second copy can't upgrade it under a running one.
await new Promise((resolve) => {
  const probe = net.createServer()
    .once('error', (err) => stop(err.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. rise-lite may already be running: http://localhost:${config.port}\n`
        + `  To stop it: lsof -ti tcp:${config.port} -sTCP:LISTEN | xargs kill`
      : `Can’t listen on ${config.host}:${config.port} (${err.code}). Check HOST and PORT in backend/.env.`))
    .listen(config.port, config.host, () => probe.close(resolve));
});

const { database } = await import('./database/index.js'); // opens the connection pool, once
const userModel = await import('./models/user/userModel.js');
const { MIN_PASSWORD, hashPassword, isStrongEnough } = await import('./services/auth/passwordService.js');
const { createApp } = await import('./app.js');
const { startDailyBackups } = await import('./services/backup/backupSchedule.js');

if (await userModel.count() === 0) {
  const { name, email, password } = firstAdmin();
  if (!email || !isStrongEnough(password)) {
    stop(`There is nobody to sign in as yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters)\n`
      + '  in backend/.env, or run `npm run setup` to create that file, then start again.');
  }
  await userModel.create({ name, email, passwordHash: await hashPassword(password), role: 'superAdmin', mustChangePassword: config.production });
  console.log(`\n  Created the first Super Admin: ${email}. The password is ADMIN_PASSWORD in backend/.env.`);
}

const server = createApp().listen(config.port, config.host, () => {
  console.log(`\n  rise-lite is running at http://localhost:${config.port}`);
  const lan = Object.values(os.networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal);
  if (lan && config.host === '0.0.0.0') console.log(`  On your network: http://${lan.address}:${config.port}`);
  if (config.production && !config.secureCookies) console.warn('  SECURE_COOKIES is off. Use https:// and turn it on, or passwords can be read on the way here.');
  console.log('');
});
server.requestTimeout = 2 * 60 * 60 * 1000; // a large video over a slow connection; Node's own limit is 5 minutes
server.keepAliveTimeout = 125 * 1000;       // longer than a reverse proxy keeps a connection, so it never uses a closed one
startDailyBackups();

// Finishes what people are saving before it stops. Someone may still have a page open or be
// uploading, so it doesn't wait for ever.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => { await database.close(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), config.production ? 10_000 : 3000).unref();
  });
}
