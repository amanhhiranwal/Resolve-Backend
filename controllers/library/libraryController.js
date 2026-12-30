// What courses can be built from: course templates, and blocks people have saved.
import * as savedBlockModel from '../../models/savedBlock/savedBlockModel.js';
import { checkBlock } from '../../services/course/courseRules.js';
import { COURSE_TEMPLATES } from '../../services/course/courseTemplates.js';
import { badRequest, forbidden, notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

const MAX_BLOCK_CHARACTERS = 200_000;
const mayRemove = (user, saved) => user.role === 'superAdmin' || saved.created_by === user.id;
const savedFields = (user, saved) => ({
  id: saved.id, name: saved.name, block: JSON.parse(saved.block_json),
  by: saved.user_name || 'Someone who has left', canRemove: mayRemove(user, saved)
});

export async function listCourseTemplates(_req, res) {
  res.json({ templates: COURSE_TEMPLATES });
}

// Leaves out any saved before blocks were checked that would stop the library from opening.
function isUsable(saved) {
  try { checkBlock(JSON.parse(saved.block_json), { needsId: false }); return true; } catch { return false; }
}

export async function listSavedBlocks(req, res) {
  const blocks = (await savedBlockModel.findAll()).filter(isUsable);
  res.json({ blocks: blocks.map((saved) => savedFields(req.user, saved)) });
}

export async function saveBlock(req, res) {
  const name = check.text(req.body.name, 'Name', { max: 100 });
  const { block } = req.body;
  checkBlock(block, { needsId: false });
  if (JSON.stringify(block).length > MAX_BLOCK_CHARACTERS) throw badRequest('That block is too large to save for reuse.');
  const saved = await savedBlockModel.create({ name, block, userId: req.user.id });
  res.status(201).json({ block: savedFields(req.user, saved) });
}

export async function removeSavedBlock(req, res) {
  const saved = await savedBlockModel.findById(req.params.id);
  if (!saved) throw notFound('That saved block');
  if (!mayRemove(req.user, saved)) throw forbidden('Only the person who saved it, or a Super Admin, can remove it.');
  await savedBlockModel.remove(saved.id);
  res.json({ ok: true });
}
