// Who may do what. Every controller asks here, and the browser is told the same answers.
// A Super Admin can do everything. Everyone else needs to be on the project's team.
import * as teamModel from '../../models/team/teamModel.js';
import { findStage, movesFrom } from '../workflow/workflowService.js';

const isAdmin = (user) => user.role === 'superAdmin';
const isOnTeam = (user, project) => teamModel.isMember(project.id, user.id);

// Modules, sub-modules and new projects.
export const canManageCourses = (user) => isAdmin(user) || user.role === 'ID_CC';

// The ID/CC who created it, for as long as they are an ID/CC.
export const canDelete = (user, project) => isAdmin(user) || (user.role === 'ID_CC' && project.created_by === user.id);

export async function canSee(user, project) {
  return isAdmin(user) || isOnTeam(user, project);
}

// Details, due date and team. ID/CC can do this so that a project they create can be staffed.
export async function canManageProject(user, project) {
  return isAdmin(user) || (user.role === 'ID_CC' && isOnTeam(user, project));
}

// The course, and its name, are open to the role whose step it is in, if that step allows editing.
export async function canEditCourse(user, project, graph) {
  const stage = findStage(graph, project.stage_id);
  return isAdmin(user) || (stage.canEdit && stage.role === user.role && isOnTeam(user, project));
}

export async function canExport(user, project, graph) {
  return isAdmin(user) || (findStage(graph, project.stage_id).isFinal && isOnTeam(user, project));
}

// The arrows this person may move the project along now.
export async function movesFor(user, project, graph) {
  const stage = findStage(graph, project.stage_id);
  const mayMove = isAdmin(user) || (stage.role === user.role && await isOnTeam(user, project));
  return mayMove ? movesFrom(graph, stage.id) : [];
}
