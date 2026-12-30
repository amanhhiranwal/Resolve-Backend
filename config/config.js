// Every setting comes from backend/.env (see .env.example). No secret has a default here:
// if one is needed and missing, the server says so and stops.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // the backend folder
const ENV_FILE = process.env.RISE_ENV_FILE || path.join(ROOT, '.env');
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const env = process.env;
const number = (name, fallback) => {
  const value = Number(env[name] || fallback);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} in .env must be a number above 0`);
  return value;
};
const flag = (name) => /^(1|true|yes)$/i.test(env[name] || '');
const folder = (name, fallback) => path.resolve(ROOT, env[name] || fallback);

export const config = {
  production: env.NODE_ENV === 'production',
  host: env.HOST || '127.0.0.1',
  port: number('PORT', 4321),
  database: {
    usesPostgres: !!env.DB_HOST,
    file: folder('DB_FILE', 'data/rise-lite.db'),
    readers: number('DB_POOL_SIZE', 4),
    backupDir: folder('BACKUP_DIR', path.join(path.dirname(env.DB_FILE || 'data/rise-lite.db'), 'backups')),
    backupsKept: number('BACKUPS_KEPT', 14)
  },
  mediaDir: folder('MEDIA_DIR', 'projects/default/media'),
  editorDir: path.join(ROOT, '..', 'frontend', 'dist'),
  runtimeDir: path.join(ROOT, 'runtime'),
  templatesDir: path.join(ROOT, 'services', 'export', 'templates'),
  sessionDays: number('SESSION_DAYS', 14),
  secureCookies: flag('SECURE_COOKIES'),
  trustProxy: flag('TRUST_PROXY'),
  maxUploadMb: number('MAX_UPLOAD_MB', 500)
};

// Read only where they're needed, so they never travel with the rest of the settings.
export function postgresSettings() {
  for (const name of ['DB_USER', 'DB_PASSWORD', 'DB_NAME']) if (!env[name]) throw new Error(`DB_HOST is set in .env, so ${name} is needed too`);
  return { host: env.DB_HOST, port: number('DB_PORT', 5432), user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME };
}
export const firstAdmin = () => ({
  name: env.ADMIN_NAME || 'Super Admin',
  email: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  password: env.ADMIN_PASSWORD || ''
});
export const demoPassword = () => env.DEMO_PASSWORD || '';
