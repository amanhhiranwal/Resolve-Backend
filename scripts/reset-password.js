// Gives someone a new temporary password, for when the only Super Admin is locked out.
// They choose their own at the next sign-in. The server can keep running.
//
//   npm run reset-password -- name@example.com
import crypto from 'node:crypto';
import { database } from '../database/index.js';
import * as sessionModel from '../models/session/sessionModel.js';
import * as userModel from '../models/user/userModel.js';
import { hashPassword } from '../services/auth/passwordService.js';

const person = process.argv[2] && await userModel.findByEmail(process.argv[2]);
if (!person) {
  console.error('Nobody has that email. Run: npm run reset-password -- name@example.com');
  process.exitCode = 1;
} else {
  const password = crypto.randomBytes(12).toString('base64url');
  await userModel.setPassword(person.id, await hashPassword(password), { mustChange: true });
  await sessionModel.endAllForUser(person.id);
  console.log(`Temporary password for ${person.email}: ${password}`);
}
await database.close();
