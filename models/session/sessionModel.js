// Table: sessions. The browser holds a random token; the table holds only its hash, so a
// copy of the database can't be used to sign in.
import crypto from 'node:crypto';
import { config } from '../../config/config.js';
import { database } from '../../database/index.js';

const DAY = 24 * 60 * 60 * 1000;
const now = () => new Date().toISOString();
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Returns the token for the browser to keep.
export async function create(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.sessionDays * DAY).toISOString();
  await database.run('DELETE FROM sessions WHERE expires_at < ?', now());
  await database.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)', hashToken(token), userId, now(), expiresAt);
  return token;
}

export const findUser = (token) => database.get(
  'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', hashToken(token), now()
);

export const end = (token) => database.run('DELETE FROM sessions WHERE token_hash = ?', hashToken(token));
export const endAllForUser = (userId) => database.run('DELETE FROM sessions WHERE user_id = ?', userId);
