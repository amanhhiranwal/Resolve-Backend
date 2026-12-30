// People's accounts. Only a Super Admin can add, change or delete them (see userRoutes.js).
import { database } from '../../database/index.js';
import * as sessionModel from '../../models/session/sessionModel.js';
import * as userModel from '../../models/user/userModel.js';
import { hashPassword, readNewPassword } from '../../services/auth/passwordService.js';
import { assignWaiting, readWorkloads } from '../../services/project/assignmentService.js';
import { ROLES } from '../../services/workflow/workflowService.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

const readName = (value) => check.text(value, 'Name', { max: 100 });
const readRole = (value) => check.oneOf(value, ROLES, 'Role');

async function findUser(req) {
  const user = await userModel.findById(req.params.id);
  if (!user) throw notFound('That person');
  return user;
}

// Two Super Admins could remove each other at the same moment and leave nobody in charge. So the
// change runs only if the person making it is still a Super Admin when its turn comes.
const asSuperAdmin = (req, change) => database.transaction(async () => {
  if ((await userModel.findById(req.user.id))?.role !== 'superAdmin') throw forbidden();
  return change();
});

export async function list(_req, res) {
  const users = await userModel.findAll();
  res.json({ people: users.map(userModel.publicFields) });
}

// For choosing a project's team: names, roles, and how many projects wait for each person now.
export async function listChoices(_req, res) {
  const [users, loads] = await Promise.all([userModel.findAll(), readWorkloads()]);
  res.json({ people: users.map((user) => ({ ...userModel.choiceFields(user), now: loads.get(user.id)?.now || 0 })) });
}

export async function create(req, res) {
  const details = { email: check.email(req.body.email), name: readName(req.body.name), role: readRole(req.body.role) };
  const passwordHash = await hashPassword(readNewPassword(req.body.password));

  // Checked and added in one go, so two people can't both add the same email.
  const user = await database.transaction(async () => {
    if (await userModel.findByEmail(details.email)) throw conflict('Someone with that email is already here.');
    const created = await userModel.create({ ...details, passwordHash, mustChangePassword: true });
    await assignWaiting(); // there may be work that waits for someone with this role
    return created;
  });
  res.status(201).json({ person: userModel.publicFields(user) });
}

export async function update(req, res) {
  const user = await findUser(req);
  const name = check.optional(req.body.name, readName);
  const role = check.optional(req.body.role, readRole);
  if (role && role !== user.role && user.id === req.user.id) throw badRequest('You can’t change your own role.');
  const updated = await asSuperAdmin(req, async () => {
    const changed = await userModel.update(user.id, { name, role });
    if (role && role !== user.role) await assignWaiting();
    return changed;
  });
  if (!updated) throw notFound('That person');
  res.json({ person: userModel.publicFields(updated) });
}

// Sets a temporary password: the person has to choose their own at the next sign-in.
export async function resetPassword(req, res) {
  const user = await findUser(req);
  if (user.id === req.user.id) throw badRequest('Use “Change password” for your own account.');
  await userModel.setPassword(user.id, await hashPassword(readNewPassword(req.body.password)), { mustChange: true });
  await sessionModel.endAllForUser(user.id);
  res.json({ ok: true });
}

export async function remove(req, res) {
  const user = await findUser(req);
  if (user.id === req.user.id) throw badRequest('You can’t delete your own account.');
  await asSuperAdmin(req, async () => {
    await userModel.remove(user.id); // their sessions and team places go with them
    await assignWaiting(); // so somebody else gets what they were doing
  });
  res.json({ ok: true });
}
