// Password hashing (scrypt) and the rules for a new password. Hashing is slow on purpose, so
// it runs in the background and doesn't hold up other people's requests.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { badRequest } from '../../utils/httpErrors.js';

const scrypt = promisify(crypto.scrypt);
const HASH_BYTES = 64;
export const MIN_PASSWORD = 10;
const MAX_PASSWORD = 200;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, HASH_BYTES);
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(password, salt, HASH_BYTES), Buffer.from(hash, 'hex'));
}

// Checked when an email isn't known, so that sign-in takes equally long either way and
// can't be used to find out who has an account.
export const UNKNOWN_USER_HASH = await hashPassword(crypto.randomUUID());

export const isStrongEnough = (password) => password.length >= MIN_PASSWORD;

// Passwords are read as they are: spaces are allowed and never trimmed.
export function readPassword(value) {
  if (typeof value !== 'string' || value.length > MAX_PASSWORD) throw badRequest('That password can’t be used.');
  return value;
}
export function readNewPassword(value) {
  const password = readPassword(value);
  if (!isStrongEnough(password)) throw badRequest(`Use at least ${MIN_PASSWORD} characters for the new password.`);
  return password;
}
