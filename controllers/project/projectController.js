// Projects: details, team, comments, and moving through the workflow.
// The project's course is in controllers/course/courseController.js.
import { database } from '../../database/index.js';
import * as activityModel from '../../models/activity/activityModel.js';
import * as moduleModel from '../../models/module/moduleModel.js';
import * as submoduleModel from '../../models/module/submoduleModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as teamModel from '../../models/team/teamModel.js';
import * as userModel from '../../models/user/userModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { newCourse } from '../../services/course/courseService.js';
import { COURSE_STARTS } from '../../services/course/courseTemplates.js';
import { assignIfNeeded } from '../../services/project/assignmentService.js';
import { canEditCourse, movesFor } from '../../services/project/permissionService.js';
import { describeProject } from '../../services/project/projectService.js';
import { findStage } from '../../services/workflow/workflowService.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

async function sendProject(req, res, projectId = req.project.id) {
  res.json({ project: await describeProject(req.user, projectId) });
}

// --- reading what the browser sent -------------------------------------------------
const readName = (value) => check.text(value, 'Project name');
async function readDetails(body) {
  return {
    description: check.text(body.description, 'Description', { max: 2000, required: false }),
    dueDate: check.dateOrNull(body.dueDate, 'Due date'),
    ...await readPlace(body)
  };
}
// Where a project sits: a module, and optionally one of its sub-modules.
async function readPlace({ moduleId, submoduleId }) {
  if (typeof moduleId !== 'string' || !(await moduleModel.findById(moduleId))) throw badRequest('Choose a module.');
  if (!submoduleId) return { moduleId, submoduleId: null };
  const submodule = typeof submoduleId === 'string' && await submoduleModel.findById(submoduleId);
  if (submodule?.module_id !== moduleId) throw badRequest('That sub-module belongs to a different module.');
  return { moduleId, submoduleId };
}
async function readTeam(teamIds) {
  if (!Array.isArray(teamIds)) return [];
  const users = await Promise.all(teamIds.map((id) => (typeof id === 'string' ? userModel.findById(id) : null)));
  if (!users.every(Boolean)) throw badRequest('Someone on the team no longer has an account.');
  return teamIds;
}

// --- create, read, change, delete --------------------------------------------------
export async function create(req, res) {
  const details = { name: readName(req.body.name), ...await readDetails(req.body) };
  const teamIds = await readTeam(req.body.teamIds);
  const start = check.oneOf(req.body.start ?? 'course', COURSE_STARTS, 'The starting point');

  const project = await database.transaction(async () => {
    const { startId } = await workflowModel.readGraph();
    const created = await projectModel.create({ ...details, course: newCourse(details.name, start), stageId: startId, userId: req.user.id });
    for (const userId of new Set([req.user.id, ...teamIds])) await teamModel.add(created.id, userId);
    await activityModel.add({ projectId: created.id, userId: req.user.id, type: 'created' });
    await assignIfNeeded(created.id);
    return created;
  });
  res.status(201);
  await sendProject(req, res, project.id);
}

export async function read(req, res) {
  await sendProject(req, res);
}

export async function update(req, res) {
  const details = await readDetails(req.body);
  const newName = check.optional(req.body.name, readName);
  await database.transaction(async () => {
    const project = await projectModel.findById(req.project.id);
    if (!project) throw notFound('That project');
    const name = newName ?? project.name;
    // The project and its course share one name, so changing it is changing the course.
    if (name !== project.name) {
      if (!(await canEditCourse(req.user, project, await workflowModel.readGraph()))) {
        throw forbidden('Only the person whose step it is, or a Super Admin, can change the name now.');
      }
      const course = { ...JSON.parse(project.course_json), title: name };
      await projectModel.saveCourse(project.id, { course, name, revision: project.revision });
    }
    await projectModel.updateDetails(project.id, { ...details, name });
  });
  await sendProject(req, res);
}

export async function remove(req, res) {
  await projectModel.remove(req.project.id);
  res.json({ ok: true });
}

// --- team ----------------------------------------------------------------------------
export async function addToTeam(req, res) {
  const userId = check.text(req.body.userId, 'Person');
  if (!(await userModel.findById(userId))) throw notFound('That person');
  await teamModel.add(req.project.id, userId);
  await sendProject(req, res);
}

export async function removeFromTeam(req, res) {
  if (req.params.userId === req.user.id && req.user.role !== 'superAdmin') {
    throw badRequest('You can’t take yourself off the team. Ask another ID/CC on it or a Super Admin.');
  }
  await teamModel.remove(req.project.id, req.params.userId);
  await sendProject(req, res);
}

// --- workflow and comments -----------------------------------------------------------
export async function move(req, res) {
  const note = check.text(req.body.note, 'Note', { max: 2000, required: false });

  // Read again inside the transaction: someone else may have moved it a moment ago.
  await database.transaction(async () => {
    const graph = await workflowModel.readGraph();
    const project = await projectModel.findById(req.project.id);
    const arrow = graph.moves.find((m) => m.id === req.body.moveId);
    if (!project || !arrow || arrow.from !== project.stage_id) {
      throw conflict('Someone has already moved this project on. The page now shows where it is.');
    }
    if (!(await movesFor(req.user, project, graph)).includes(arrow)) throw forbidden();
    if (arrow.kind === 'back' && !note) throw badRequest('Say what needs to change, so they know what to do.');

    await projectModel.setStage(project.id, arrow.to);
    await activityModel.addMove({
      projectId: project.id, userId: req.user.id, message: note, direction: arrow.kind,
      from: findStage(graph, arrow.from), to: findStage(graph, arrow.to)
    });
    await assignIfNeeded(project.id);
  });
  await sendProject(req, res);
}

export async function comment(req, res) {
  const message = check.text(req.body.message, 'Comment', { max: 2000 });
  await activityModel.add({ projectId: req.project.id, userId: req.user.id, type: 'comment', message });
  await sendProject(req, res);
}
