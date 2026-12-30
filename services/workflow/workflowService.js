// The approval workflow as data: steps, and the arrows ("moves") between them.
// Everything here is a pure function of that data. No database, no HTTP.
//
//   stage: { id, name, role, canEdit, isFinal, x, y }     x and y place it in the editor
//   move:  { id, from, to, label, kind }                  kind is 'forward' or 'back'
//
// "Forward" arrows lead towards a final step and never loop, so progress can be measured
// along them. "Back" arrows return work for changes.
import { badRequest } from '../../utils/httpErrors.js';
import { oneOf, text } from '../../utils/validation.js';

export const ROLES = ['superAdmin', 'SME', 'ID_CC', 'QA'];
export const ROLE_LABELS = { superAdmin: 'Super Admin', SME: 'SME', ID_CC: 'ID/CC', QA: 'QA' };

const stage = (id, name, role, canEdit, x, isFinal = false) => ({ id, name, role, canEdit, isFinal, x, y: 0 });
const move = (from, to, label, kind) => ({ id: `${from}-${to}`, from, to, label, kind });

// SME <-> QA <-> ID/CC <-> QA, then done.
export const STANDARD_WORKFLOW = {
  startId: 'content',
  stages: [
    stage('content', 'Write content', 'SME', true, 0),
    stage('content_check', 'Check content', 'QA', false, 320),
    stage('build', 'Build course', 'ID_CC', true, 640),
    stage('final_check', 'Final check', 'QA', false, 960),
    stage('done', 'Completed', 'ID_CC', false, 1280, true)
  ],
  moves: [
    move('content', 'content_check', 'Send to QA', 'forward'),
    move('content_check', 'build', 'Approve', 'forward'),
    move('build', 'final_check', 'Send to QA', 'forward'),
    move('final_check', 'done', 'Approve', 'forward'),
    move('content_check', 'content', 'Request changes', 'back'),
    move('build', 'content_check', 'Send back to QA', 'back'),
    move('final_check', 'build', 'Request changes', 'back'),
    move('done', 'build', 'Reopen', 'back')
  ]
};

export const findStage = (graph, id) => graph.stages.find((s) => s.id === id);
export const movesFrom = (graph, id) => graph.moves.filter((m) => m.from === id);
const forwardFrom = (graph, id) => graph.moves.filter((m) => m.from === id && m.kind === 'forward').map((m) => m.to);

// Shortest forward route from one step to the first step that `isEnd` accepts, both included.
// Returns null if there isn't one.
function forwardRoute(graph, fromId, isEnd) {
  const cameFrom = new Map([[fromId, null]]);
  const queue = [fromId];
  while (queue.length) {
    const id = queue.shift();
    if (isEnd(id)) {
      const route = [];
      for (let at = id; at !== null; at = cameFrom.get(at)) route.unshift(findStage(graph, at));
      return route;
    }
    for (const next of forwardFrom(graph, id)) {
      if (!cameFrom.has(next)) { cameFrom.set(next, id); queue.push(next); }
    }
  }
  return null;
}

const isFinal = (graph) => (id) => !!findStage(graph, id)?.isFinal;

// Steps still to finish, starting with the current one. Final steps aren't work, so they don't count.
export const stepsLeft = (graph, stageId) =>
  (forwardRoute(graph, stageId, isFinal(graph)) || []).filter((s) => !s.isFinal);

// Steps already behind a project that is at `stageId`.
export const stepsBehind = (graph, stageId) =>
  (forwardRoute(graph, graph.startId, (id) => id === stageId) || []).slice(0, -1);

export function progressOf(graph, stageId) {
  const done = stepsBehind(graph, stageId).length;
  const total = done + stepsLeft(graph, stageId).length;
  return total ? done / total : 1;
}

// A project's whole route, for showing where it is: each step is 'done', 'now' or 'next'.
export function trackOf(graph, stageId) {
  const state = (stages, value) => stages.map(({ id, name, role }) => ({ id, name, role, state: value }));
  const [now, ...next] = forwardRoute(graph, stageId, isFinal(graph)) || [];
  return [
    ...state(stepsBehind(graph, stageId), 'done'),
    ...state(now ? [now] : [], now?.isFinal ? 'done' : 'now'),
    ...state(next, 'next')
  ];
}

// The step and everything after it: what has to be done again when work is sent back to it.
export function stageAndAfter(graph, stageId) {
  const seen = new Set([stageId]);
  for (const id of seen) forwardFrom(graph, id).forEach((next) => seen.add(next));
  return seen;
}

// Problems that would leave a project stuck, in words the person editing can act on.
// Returns [{ message, stageId?, moveId? }], empty when the workflow is fine.
export function findProblems(graph) {
  const problems = [];
  const add = (message, where) => problems.push({ message, ...where });
  const { stages, moves } = graph;
  const names = new Set();

  if (!stages.some((s) => s.isFinal)) add('Mark at least one step as the end of the workflow.');
  if (!stages.some((s) => s.canEdit)) add('Let people edit the course in at least one step.');
  if (!findStage(graph, graph.startId)) add('Choose which step new projects start in.');
  else if (findStage(graph, graph.startId).isFinal) add('The first step can’t also be the end.', { stageId: graph.startId });

  for (const s of stages) {
    const key = s.name.toLowerCase();
    if (names.has(key)) add(`Two steps are called “${s.name}”. Give each its own name.`, { stageId: s.id });
    names.add(key);
  }

  const pairs = new Set();
  for (const m of moves) {
    const from = findStage(graph, m.from);
    const to = findStage(graph, m.to);
    if (pairs.has(m.from + '>' + m.to)) add(`There are two arrows from “${from.name}” to “${to.name}”. Delete one.`, { moveId: m.id });
    pairs.add(m.from + '>' + m.to);
    if (from.isFinal && m.kind === 'forward') add(`“${from.name}” is the end, so arrows out of it must send work back.`, { moveId: m.id });
    if (m.kind === 'forward' && stageAndAfter(graph, m.to).has(m.from)) {
      add(`The arrows from “${from.name}” to “${to.name}” go round in a circle. Mark the returning one as sending work back.`, { moveId: m.id });
    }
  }
  if (problems.length) return problems; // the checks below only make sense once these are fixed

  // Forward arrows never go in circles (checked above), so if every step but the start has one
  // coming in, and every step but the ends has one going out, no project can get stuck.
  const forward = graph.moves.filter((m) => m.kind === 'forward');
  for (const s of stages) {
    if (s.id !== graph.startId && !forward.some((m) => m.to === s.id)) {
      add(`Nothing leads forward to “${s.name}”. Draw an arrow to it or delete it.`, { stageId: s.id });
    } else if (!s.isFinal && !forward.some((m) => m.from === s.id)) {
      add(`Work would get stuck in “${s.name}”. Draw an arrow from it to the next step.`, { stageId: s.id });
    }
  }
  return problems;
}

function readId(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value)) throw badRequest('The workflow couldn’t be read.');
  return value;
}
const readPosition = (value) => {
  if (!Number.isFinite(value)) throw badRequest('The workflow couldn’t be read.');
  return Math.round(value);
};

// A workflow as the browser sent it. Keeps only the fields we know, each checked.
export function readGraph(input) {
  const { stages, moves, startId } = input || {};
  if (!Array.isArray(stages) || !Array.isArray(moves) || stages.length > 30 || moves.length > 200) {
    throw badRequest('A workflow can have up to 30 steps and 200 arrows.');
  }
  const graph = {
    startId: readId(startId),
    stages: stages.map((s) => ({
      id: readId(s?.id), name: text(s.name, 'Step name', { max: 40 }), role: oneOf(s.role, ROLES, 'Who does the step'),
      canEdit: !!s.canEdit && !s.isFinal, isFinal: !!s.isFinal, x: readPosition(s.x), y: readPosition(s.y)
    })),
    moves: moves.map((m) => ({
      id: readId(m?.id), from: readId(m.from), to: readId(m.to),
      label: text(m.label, 'Button text', { max: 40 }), kind: oneOf(m.kind, ['forward', 'back'], 'Direction')
    }))
  };
  const unique = (list) => new Set(list.map((x) => x.id)).size === list.length;
  const connected = graph.moves.every((m) => m.from !== m.to && findStage(graph, m.from) && findStage(graph, m.to));
  if (!unique(graph.stages) || !unique(graph.moves) || !connected) throw badRequest('The workflow couldn’t be read.');
  return graph;
}
