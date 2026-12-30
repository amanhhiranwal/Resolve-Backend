// A signed-in browser holds an httpOnly cookie with a random token.
import { config } from '../../config/config.js';
import * as sessionModel from '../../models/session/sessionModel.js';

const COOKIE = 'rl_session';
const DAY = 24 * 60 * 60 * 1000;
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, path: '/' };

export function readToken(req) {
  const cookies = (req.headers.cookie || '').split(';').map((cookie) => cookie.trim());
  const ours = cookies.find((cookie) => cookie.startsWith(COOKIE + '='));
  return ours ? ours.slice(COOKIE.length + 1) : null;
}

export async function startSession(res, userId) {
  const token = await sessionModel.create(userId);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * DAY });
}

export async function endSession(req, res) {
  if (req.sessionToken) await sessionModel.end(req.sessionToken);
  res.clearCookie(COOKIE, cookieOptions);
}
