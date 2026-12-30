// The workflow every project follows. Everyone can see it; a Super Admin can change it.
import { database } from '../../database/index.js';
import * as activityModel from '../../models/activity/activityModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { assignWaiting } from '../../services/project/assignmentService.js';
import { STANDARD_WORKFLOW, findProblems, findStage, readGraph } from '../../services/workflow/workflowService.js';
import { badRequest, conflict } from '../../utils/httpErrors.js';

export async function read(_req, res) {
  const [{ graph, version }, counts] = await Promise.all([workflowModel.read(), projectModel.countByStage()]);
  res.json({ graph, version, projectCounts: Object.fromEntries(counts), standard: STANDARD_WORKFLOW });
}

// `relocate` says where projects go when their step has been deleted: { oldStepId: newStepId }.
export async function save(req, res) {
  const graph = readGraph(req.body.graph);
  const problems = findProblems(graph);
  if (problems.length) throw badRequest('Fix these before saving.', { problems });

  await database.transaction(async () => {
    const current = await workflowModel.read();
    if (req.body.version !== current.version) {
      throw conflict('Someone else changed the workflow since you opened it. Reload the page to see their version.');
    }
    await relocateProjects({ from: current.graph, to: graph, relocate: req.body.relocate || {}, userId: req.user.id });
    await workflowModel.save(graph, req.user.id);
    await assignWaiting();
  });
  await read(req, res);
}

// Moves projects out of deleted steps. If it hasn't been said where some of them go, the
// change is refused with a list of those steps, so the editor can ask.
async function relocateProjects({ from, to, relocate, userId }) {
  const counts = await projectModel.countByStage();
  const deletedSteps = from.stages.filter((stage) => counts.get(stage.id) && !findStage(to, stage.id));
  const undecided = deletedSteps.filter((stage) => !findStage(to, relocate[stage.id]));
  if (undecided.length) {
    throw conflict('Some projects are in a step you deleted.', {
      code: 'relocate', stages: undecided.map((stage) => ({ id: stage.id, name: stage.name, count: counts.get(stage.id) }))
    });
  }
  for (const oldStage of deletedSteps) {
    const newStage = findStage(to, relocate[oldStage.id]);
    for (const project of await projectModel.findByStage(oldStage.id)) {
      await projectModel.setStage(project.id, newStage.id);
      await activityModel.addMove({ projectId: project.id, userId, from: oldStage, to: newStage, direction: 'moved' });
    }
  }
}
