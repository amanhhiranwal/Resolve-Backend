// Modules and sub-modules, and the tree shown on the Courses page.
import * as moduleModel from '../../models/module/moduleModel.js';
import * as submoduleModel from '../../models/module/submoduleModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { canDelete, canEditCourse, canManageCourses, canManageProject } from '../../services/project/permissionService.js';
import { percentDone, stageFields } from '../../services/project/projectService.js';
import { findStage } from '../../services/workflow/workflowService.js';
import { notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

async function findModule(req) {
  const module = await moduleModel.findById(req.params.id);
  if (!module) throw notFound('That module');
  return module;
}
async function findSubmodule(req) {
  const submodule = await submoduleModel.findById(req.params.id);
  if (!submodule) throw notFound('That sub-module');
  return submodule;
}

// --- the tree --------------------------------------------------------------------
async function projectCard(user, project, graph) {
  const stage = findStage(graph, project.stage_id);
  return {
    id: project.id, name: project.name, dueDate: project.due_date,
    moduleId: project.module_id, submoduleId: project.submodule_id,
    accent: JSON.parse(project.course_json).accent || '',
    stage: stageFields(stage), percent: percentDone(graph, stage.id),
    can: { manage: await canManageProject(user, project), rename: await canEditCourse(user, project, graph), delete: canDelete(user, project) }
  };
}

export async function tree(req, res) {
  const mayManage = canManageCourses(req.user);
  const [graph, modules, submodules, projects] = await Promise.all([
    workflowModel.readGraph(), moduleModel.findAll(), submoduleModel.findAll(), projectModel.findVisibleTo(req.user)
  ]);
  const cards = await Promise.all(projects.map((project) => projectCard(req.user, project, graph)));

  const branches = modules.map((module) => ({
    id: module.id, name: module.name, color: module.color,
    projects: cards.filter((card) => card.moduleId === module.id && !card.submoduleId),
    submodules: submodules.filter((sub) => sub.module_id === module.id).map((sub) => ({
      id: sub.id, name: sub.name, projects: cards.filter((card) => card.submoduleId === sub.id)
    }))
  }));
  res.json({
    modules: mayManage ? branches : withoutEmptyBranches(branches),
    stages: graph.stages.map(({ id, name }) => ({ id, name })),
    can: { manage: mayManage, delete: req.user.role === 'superAdmin' }
  });
}

// People who can't add projects only see the places that hold one of theirs.
const withoutEmptyBranches = (branches) => branches
  .map((module) => ({ ...module, submodules: module.submodules.filter((sub) => sub.projects.length) }))
  .filter((module) => module.projects.length || module.submodules.length);

// --- modules ---------------------------------------------------------------------
const readModuleName = (value) => check.text(value, 'Module name');
const readSubmoduleName = (value) => check.text(value, 'Sub-module name');

export async function createModule(req, res) {
  const details = { name: readModuleName(req.body.name), color: check.colorOrEmpty(req.body.color) };
  res.status(201).json({ module: await moduleModel.create({ ...details, userId: req.user.id }) });
}
export async function updateModule(req, res) {
  const module = await findModule(req);
  const name = check.optional(req.body.name, readModuleName);
  const color = check.optional(req.body.color, check.colorOrEmpty);
  res.json({ module: await moduleModel.update(module.id, { name, color }) });
}
export async function removeModule(req, res) {
  const module = await findModule(req);
  await moduleModel.remove(module.id);
  res.json({ ok: true });
}

// --- sub-modules -----------------------------------------------------------------
export async function createSubmodule(req, res) {
  const module = await findModule(req);
  const name = readSubmoduleName(req.body.name);
  res.status(201).json({ submodule: await submoduleModel.create({ moduleId: module.id, name, userId: req.user.id }) });
}
export async function renameSubmodule(req, res) {
  const submodule = await findSubmodule(req);
  res.json({ submodule: await submoduleModel.rename(submodule.id, readSubmoduleName(req.body.name)) });
}
export async function removeSubmodule(req, res) {
  const submodule = await findSubmodule(req);
  await submoduleModel.remove(submodule.id);
  res.json({ ok: true });
}
