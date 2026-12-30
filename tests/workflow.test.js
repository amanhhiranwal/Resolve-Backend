import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_WORKFLOW, findProblems, progressOf, stepsLeft, trackOf } from '../services/workflow/workflowService.js';
import { buildReport, personSummary, projectFacts } from '../services/report/reportService.js';

const copy = () => structuredClone(STANDARD_WORKFLOW);
const messages = (graph) => findProblems(graph).map((p) => p.message).join(' ');

test('the standard workflow is SME, QA, ID/CC, QA, then done', () => {
  assert.deepEqual(findProblems(STANDARD_WORKFLOW), []);
  assert.deepEqual(stepsLeft(STANDARD_WORKFLOW, 'content').map((s) => s.role), ['SME', 'QA', 'ID_CC', 'QA']);
});

test('progress goes from 0 to 1 along the steps', () => {
  const at = (id) => progressOf(STANDARD_WORKFLOW, id);
  assert.deepEqual(['content', 'content_check', 'build', 'final_check', 'done'].map(at), [0, .25, .5, .75, 1]);
  assert.deepEqual(trackOf(STANDARD_WORKFLOW, 'build').map((s) => s.state), ['done', 'done', 'now', 'next', 'next']);
});

test('a step that work can get stuck in is reported', () => {
  const graph = copy();
  graph.moves = graph.moves.filter((m) => m.id !== 'build-final_check');
  assert.match(messages(graph), /stuck in “Build course”|Nothing leads forward to “Final check”/);
});
test('forward arrows that loop are reported', () => {
  const graph = copy();
  graph.moves.find((m) => m.id === 'content_check-content').kind = 'forward';
  assert.match(messages(graph), /go round in a circle/);
});
test('a workflow without an end is reported', () => {
  const graph = copy();
  graph.stages.at(-1).isFinal = false;
  assert.match(messages(graph), /end of the workflow/);
});

const sam = { id: 'sam', name: 'Sam', role: 'SME' };
const quinn = { id: 'quinn', name: 'Quinn', role: 'QA' };
const project = (stage_id) => ({ id: 'p', module_id: 'm', name: 'P', stage_id, course_json: '{}', created_at: '2026-01-01T00:00:00Z', due_date: null });
const moved = (day, user_id, from_stage, to_stage, direction) =>
  ({ project_id: 'p', type: 'status', user_id, from_stage, to_stage, direction, created_at: `2026-01-${day}T00:00:00Z` });
const facts = (stage, moves) => projectFacts({
  graph: STANDARD_WORKFLOW, projects: [project(stage)], moves, teams: [sam, quinn].map((p) => ({ ...p, project_id: 'p' }))
});

test('a person is credited with the steps they finished, and owes the rest for their role', () => {
  const f = facts('build', [moved('03', 'sam', 'content', 'content_check', 'forward'), moved('04', 'quinn', 'content_check', 'build', 'forward')]);
  assert.partialDeepStrictEqual(personSummary(f, sam), { done: 1, left: 0, percent: 100, averageDays: 2 });
  assert.partialDeepStrictEqual(personSummary(f, quinn), { done: 1, left: 1, now: 0, percent: 50 });
});
test('work that is sent back has to be done again', () => {
  const f = facts('content', [moved('03', 'sam', 'content', 'content_check', 'forward'), moved('04', 'quinn', 'content_check', 'content', 'back')]);
  assert.partialDeepStrictEqual(personSummary(f, sam), { done: 0, left: 1, now: 1, percent: 0, sentBack: 1 });
});
test('finished steps that nobody did are counted apart', () => {
  const report = buildReport({ graph: STANDARD_WORKFLOW, facts: facts('done', [moved('03', 'quinn', 'final_check', 'done', 'forward')]), modules: [], people: [sam, quinn] });
  assert.partialDeepStrictEqual(report.summary, { done: 4, left: 0, percent: 100, uncredited: 3 });
});
