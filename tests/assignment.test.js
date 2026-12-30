// Who gets the next project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { leastBusy, workloads } from '../services/project/workloadService.js';
import { STANDARD_WORKFLOW as graph } from '../services/workflow/workflowService.js';

const [ann, bob, cat] = ['ann', 'bob', 'cat'].map((id) => ({ id, role: 'SME' }));
const on = (projectId, person) => ({ project_id: projectId, ...person });

test('work is counted by what waits now, then by what is still to come', () => {
  const loads = workloads({
    graph,
    projects: [{ id: '1', stage_id: 'content' }, { id: '2', stage_id: 'content_check' }, { id: '3', stage_id: 'done' }],
    members: [on('1', ann), on('2', bob), on('3', cat), on('2', { id: 'qa', role: 'QA' }), on('1', { id: 'qa', role: 'QA' })]
  });
  assert.deepEqual(loads.get('ann'), { now: 1, left: 1 });
  assert.deepEqual(loads.get('bob'), { now: 0, left: 0 }, 'sent on, so nothing waits');
  assert.deepEqual(loads.get('cat'), { now: 0, left: 0 }, 'finished projects are no work');
  assert.deepEqual(loads.get('qa'), { now: 1, left: 4 }, 'QA has two steps in each');
});

test('the person with the least work is chosen, and equals take turns', () => {
  const loads = new Map([['ann', { now: 2, left: 2 }], ['bob', { now: 1, left: 5 }], ['cat', { now: 1, left: 1 }]]);
  assert.equal(leastBusy([ann, bob, cat], loads), cat);
  assert.equal(leastBusy([ann, bob], loads), bob);
  assert.equal(leastBusy([ann, bob], new Map()), ann, 'nobody has work');
  assert.equal(leastBusy([ann, bob], new Map(), new Map([['ann', '2026-01-02'], ['bob', '2026-01-01']])), bob);
  assert.equal(leastBusy([ann, bob], new Map(), new Map([['ann', '2026-01-02']])), bob, 'never had one');
});
