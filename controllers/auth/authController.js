// Signing in and out, and changing your own password.
import * as sessionModel from '../../models/session/sessionModel.js';
import * as userModel from '../../models/user/userModel.js';
import { startLoginTry } from '../../services/auth/loginLimitService.js';
import {
  UNKNOWN_USER_HASH, hashPassword, isStrongEnough, readNewPassword, readPassword, verifyPassword
} from '../../services/auth/passwordService.js';
import { endSession, startSession } from '../../services/auth/sessionService.js';
import { HttpError, badRequest, notSignedIn } from '../../utils/httpErrors.js';
import { text } from '../../utils/validation.js';

export async function login(req, res) {
  const email = text(req.body.email, 'Email').toLowerCase();
  const password = readPassword(req.body.password);
  const passwordWasRight = startLoginTry(req, email);

  const user = await userModel.findByEmail(email);
  const matches = await verifyPassword(password, user?.pass_hash || UNKNOWN_USER_HASH);
  if (!user || !matches) throw new HttpError(401, 'That email and password don’t match.');
  passwordWasRight();

  // Older accounts may have a password that is too short by today's rule.
  if (!isStrongEnough(password)) await userModel.requirePasswordChange(user.id);
  await startSession(res, user.id);
  res.json({ user: userModel.publicFields(await userModel.findById(user.id)) });
}

export async function logout(req, res) {
  await endSession(req, res);
  res.json({ ok: true });
}

export async function me(req, res) {
  if (!req.user) throw notSignedIn();
  res.json({ user: userModel.publicFields(req.user) });
}

// Also signs the person out everywhere else.
export async function changePassword(req, res) {
  if (!req.user) throw notSignedIn();
  const current = readPassword(req.body.currentPassword);
  const passwordWasRight = startLoginTry(req, req.user.email);
  if (!(await verifyPassword(current, req.user.pass_hash))) throw badRequest('Your current password isn’t right.');
  passwordWasRight();
  const next = readNewPassword(req.body.newPassword);
  if (next === current) throw badRequest('Choose a password you aren’t using now.');

  await userModel.setPassword(req.user.id, await hashPassword(next), { mustChange: false });
  await sessionModel.endAllForUser(req.user.id);
  await startSession(res, req.user.id);
  res.json({ user: userModel.publicFields(await userModel.findById(req.user.id)) });
}
