// Creates backend/.env from .env.example with random passwords. Never touches an existing one.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config/config.js';

const target = path.join(ROOT, '.env');
if (fs.existsSync(target)) {
  console.log('backend/.env already exists, so it was left as it is.');
} else {
  const secret = () => crypto.randomBytes(12).toString('base64url');
  const text = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8')
    .replace(/^# Copy to[\s\S]*?\n(?=# backend)/, '')
    .replace(/^(ADMIN_PASSWORD|DEMO_PASSWORD)=$/gm, (_line, name) => `${name}=${secret()}`);
  fs.writeFileSync(target, text, { mode: 0o600 }); // readable by this user only
  console.log('Created backend/.env. Your first sign-in details are in it.');
}
