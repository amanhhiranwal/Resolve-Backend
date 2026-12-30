// How much work people have, and who has the least. Pure functions: no database.
import { findStage, stepsLeft } from '../workflow/workflowService.js';

// Map of person id -> { now, left }: projects waiting for them, and their steps still to come.
export function workloads({ graph, projects, members }) {
  const stages = new Map(projects.map((p) => [p.id, p.stage_id]));
  const loads = new Map();
  for (const { project_id: projectId, id, role } of members) {
    const stage = findStage(graph, stages.get(projectId));
    if (!stage) continue;
    const load = loads.get(id) || { now: 0, left: 0 };
    if (!stage.isFinal && stage.role === role) load.now += 1;
    load.left += stepsLeft(graph, stage.id).filter((s) => s.role === role).length;
    loads.set(id, load);
  }
  return loads;
}

// Fewest projects waiting now, then fewest steps to come, then whoever has gone longest without
// being given something, so equally free people take turns.
export function leastBusy(people, loads, lastGiven = new Map()) {
  const order = (person) => [loads.get(person.id)?.now || 0, loads.get(person.id)?.left || 0, lastGiven.get(person.id) || ''];
  return [...people].sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
  })[0];
}
