// Who is making the request, and whether they are signed in.
import * as sessionModel from '../models/session/sessionModel.js';
import { readToken } from '../services/auth/sessionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError, forbidden, notSignedIn } from '../utils/httpErrors.js';

// Sets req.user on every request: the signed-in person, or null.
export const attachUser = asyncHandler(async (req, _res, next) => {
  req.sessionToken = readToken(req);
  req.user = (req.sessionToken && await sessionModel.findUser(req.sessionToken)) || null;
  next();
});

export function requireSignIn(req, _res, next) {
  if (!req.user) throw notSignedIn();
  if (req.user.must_change_password) throw new HttpError(403, 'Choose a new password first.', { code: 'change_password' });
  next();
}

export const requireAdmin = [requireSignIn, (req, _res, next) => {
  if (req.user.role !== 'superAdmin') throw forbidden();
  next();
}];
