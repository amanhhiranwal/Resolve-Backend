// Checks on what the browser sends. Each returns the clean value, or throws a message that
// can be shown as it is. `label` is how the form names the field.
import { badRequest } from './httpErrors.js';

export function text(value, label, { max = 200, required = true } = {}) {
  if (value !== undefined && value !== null && typeof value !== 'string') throw badRequest(`${label} must be text.`);
  const clean = (value || '').replaceAll('\0', '').trim(); // PostgreSQL can't store that character
  if (required && !clean) throw badRequest(`${label} is needed.`);
  if (clean.length > max) throw badRequest(`${label} can be at most ${max} characters.`);
  return clean;
}

// For updates: undefined means "leave it as it is".
export const optional = (value, check) => (value === undefined ? undefined : check(value));

export function email(value) {
  const clean = text(value, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(clean)) throw badRequest('That email address doesn’t look right.');
  return clean;
}

export function dateOrNull(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const valid = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  if (!valid) throw badRequest(`${label} isn’t a valid date.`);
  return value;
}

export function oneOf(value, choices, label) {
  if (!choices.includes(value)) throw badRequest(`${label} isn’t one of the choices.`);
  return value;
}

export function colorOrEmpty(value) {
  if (value && !(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))) throw badRequest('That colour can’t be used.');
  return value || '';
}
