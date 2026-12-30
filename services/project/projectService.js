// A project as its page shows it: where it is, who is on it, its history, and what the
// person looking at it can do next.
import * as activityModel from '../../models/activity/activityModel.js';
import * as moduleModel from '../../models/module/moduleModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as teamModel from '../../models/team/teamModel.js';
import * as userModel from '../../models/user/userModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { findStage, progressOf, stepsLeft, trackOf } from '../workflow/workflowService.js';
import { canDelete, canEditCourse, canExport, canManageProject, movesFor } from './permissionService.js';

export const stageFields = (stage) => ({ id: stage.id, name: stage.name, role: stage.role, isFinal: stage.isFinal });
export const percentDone = (graph, stageId) => Math.round(progressOf(graph, stageId) * 100);

const activityFields = (entry) => ({
  id: entry.id, type: entry.type, by: entry.user_name || 'Someone', message: entry.message, at: entry.created_at,
  from: entry.from_label, to: entry.to_label, direction: entry.direction
});

export async function describeProject(user, projectId) {
  const project = await projectModel.findById(projectId);
  const [graph, module, team, history, everyone] = await Promise.all([
    workflowModel.readGraph(), moduleModel.findById(project.module_id), teamModel.findByProject(projectId), activityModel.findLatest(projectId), userModel.findAll()
  ]);
  const rolesInUse = new Set(everyone.map((person) => person.role));
  const stage = findStage(graph, project.stage_id);
  const activity = history.map(activityFields);
  return {
    id: project.id, name: project.name, description: project.description, dueDate: project.due_date,
    moduleId: module.id, moduleName: module.name, moduleColor: module.color, submoduleId: project.submodule_id,
    stage: stageFields(stage),
    percent: percentDone(graph, stage.id),
    track: trackOf(graph, stage.id),
    team: team.map(({ id, name, role }) => ({ id, name, role })),
    // Steps still to come that nobody on the team can do. `automatic`: someone is picked on arrival.
    openRoles: [...new Set(stepsLeft(graph, stage.id).map((s) => s.role))]
      .filter((role) => role !== 'superAdmin' && !team.some((person) => person.role === role))
      .map((role) => ({ role, automatic: role !== stage.role && rolesInUse.has(role) })),
    activity,
    lastMove: activity.find((entry) => entry.type === 'status') || null,
    can: await describePermissions(user, project, graph, team, rolesInUse)
  };
}

async function describePermissions(user, project, graph, team, rolesInUse) {
  const [edit, mayExport, manage, moves] = await Promise.all([
    canEditCourse(user, project, graph), canExport(user, project, graph), canManageProject(user, project), movesFor(user, project, graph)
  ]);
  return {
    edit, export: mayExport, manage, delete: canDelete(user, project),
    moves: moves.map((move) => {
      const to = findStage(graph, move.to);
      const people = team.filter((person) => person.role === to.role).map((person) => person.name);
      return { id: move.id, label: move.label, kind: move.kind, to: { name: to.name, role: to.role, isFinal: to.isFinal, people, automatic: !people.length && rolesInUse.has(to.role) } };
    })
  };
}
