// Gives work to people by itself. When a project reaches a step and nobody on its team has the
// step's role, the person with that role who has the least to do gets it. Once on the team they
// stay with the project, so work that is sent back returns to someone who knows it.
import * as activityModel from '../../models/activity/activityModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as teamModel from '../../models/team/teamModel.js';
import * as userModel from '../../models/user/userModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { findStage } from '../workflow/workflowService.js';
import { leastBusy, workloads } from './workloadService.js';

export async function readWorkloads() {
  const [graph, projects, members] = await Promise.all([workflowModel.readGraph(), projectModel.findPlaces(), teamModel.findAll()]);
  return workloads({ graph, projects, members });
}

// Call these two inside a transaction, so that two projects arriving together don't both go to
// the person who was free a moment ago.
export async function assignIfNeeded(projectId) {
  const [graph, project, team] = await Promise.all([workflowModel.readGraph(), projectModel.findById(projectId), teamModel.findByProject(projectId)]);
  const stage = findStage(graph, project.stage_id);
  if (stage.isFinal || stage.role === 'superAdmin' || team.some((person) => person.role === stage.role)) return;
  const candidates = await userModel.findByRole(stage.role);
  if (!candidates.length) return; // it is given out as soon as someone has the role (see below)
  const person = leastBusy(candidates, await readWorkloads(), await activityModel.lastAssignments());
  await teamModel.add(projectId, person.id);
  await activityModel.add({ projectId, userId: person.id, type: 'assigned', message: stage.name });
}

// After people or the workflow change: gives out every project that waits for nobody, oldest first.
export async function assignWaiting() {
  for (const project of await projectModel.findPlaces()) await assignIfNeeded(project.id);
}
