// Works out who has done what, and what is left, from each project's history.
// Pure functions: the controller passes the data in.
//
// "Steps" are the workflow's steps. A person's finished steps are the ones they moved forward
// themselves. Their remaining steps are those for their role in the projects they're on.
import { findStage, stageAndAfter, stepsBehind, stepsLeft } from '../workflow/workflowService.js';

const DAY = 864e5;
const WEEKS_SHOWN = 8;
export const LONG_WAIT_DAYS = 5;

// Replays one project's moves (oldest first).
//   finished: step id -> who finished it, leaving out steps that were later sent back
//   forward:  every step finished, with how long it took
//   returned: for every time work was sent back, whose step it went back to
//   log:      every move, with who made it, how long the step took and the note
function replay(graph, project, moves) {
  const finished = new Map();
  const forward = [];
  const returned = [];
  const log = [];
  let since = project.created_at;
  let lastMove = null;

  for (const m of moves) {
    if (m.type === 'created') since = m.created_at;
    if (m.type !== 'status' || m.from_stage === m.to_stage) continue;
    const days = (Date.parse(m.created_at) - Date.parse(since)) / DAY;
    log.push({ step: m.from_label, to: m.to_label, by: m.user_name, direction: m.direction, note: m.message, from: since, at: m.created_at, days });
    if (m.direction === 'forward') {
      finished.set(m.from_stage, m.user_id);
      forward.push({ userId: m.user_id, at: m.created_at, days });
    } else {
      if (m.direction === 'back') returned.push(finished.get(m.to_stage) || null);
      for (const id of stageAndAfter(graph, m.to_stage)) finished.delete(id);
    }
    since = m.created_at;
    lastMove = m;
  }
  return { finished, forward, returned, log, since, lastMove };
}

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  }
  return groups;
}

// One entry per project: where it is, what's behind it and what's ahead.
export function projectFacts({ graph, projects, moves, teams }) {
  const movesByProject = groupBy(moves, 'project_id');
  const teamByProject = groupBy(teams, 'project_id');
  return projects.map((project) => {
    const stage = findStage(graph, project.stage_id);
    const team = teamByProject.get(project.id) || [];
    const history = replay(graph, project, movesByProject.get(project.id) || []);
    const behind = stepsBehind(graph, stage.id);
    return {
      project, stage, team, ...history, behind,
      ahead: stepsLeft(graph, stage.id),
      waitingDays: stage.isFinal ? 0 : Math.floor((Date.now() - Date.parse(history.since)) / DAY),
      overdue: !stage.isFinal && !!project.due_date && project.due_date < today(),
      unstaffed: !stage.isFinal && stage.role !== 'superAdmin' && !team.some((t) => t.role === stage.role)
    };
  });
}

const isOn = (fact, person) => fact.team.some((t) => t.id === person.id);
export const isWaitingFor = (fact, person) => !fact.stage.isFinal && fact.stage.role === person.role && isOn(fact, person);
export const stepsAheadFor = (fact, person) => (isOn(fact, person) ? fact.ahead.filter((s) => s.role === person.role) : []);

const percentOf = (done, left) => (done + left ? Math.round((done / (done + left)) * 100) : null);
const average = (numbers) => (numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null);

export function personSummary(facts, person) {
  let done = 0;
  let left = 0;
  let now = 0;
  const days = [];
  let sentBack = 0;
  let late = 0;
  let lastFinished = null;
  for (const fact of facts) {
    done += [...fact.finished.values()].filter((id) => id === person.id).length;
    left += stepsAheadFor(fact, person).length;
    if (isWaitingFor(fact, person)) {
      now += 1;
      if (fact.overdue) late += 1;
    }
    sentBack += fact.returned.filter((id) => id === person.id).length;
    fact.forward.filter((f) => f.userId === person.id).forEach((f) => {
      days.push(f.days);
      if (!lastFinished || f.at > lastFinished) lastFinished = f.at;
    });
  }
  return { done, left, now, late, percent: percentOf(done, left), sentBack, averageDays: average(days), lastFinished };
}

function overallSummary(facts) {
  const done = facts.reduce((n, f) => n + f.behind.length, 0);
  const left = facts.reduce((n, f) => n + f.ahead.length, 0);
  return {
    done, left, percent: percentOf(done, left),
    now: facts.filter((f) => !f.stage.isFinal).length,
    sentBack: facts.reduce((n, f) => n + f.returned.length, 0),
    averageDays: average(facts.flatMap((f) => f.forward.map((step) => step.days))),
    // Finished steps nobody can be credited with, such as work done before this workflow existed.
    uncredited: facts.reduce((n, f) => n + f.behind.filter((s) => !f.finished.get(s.id)).length, 0)
  };
}

// Steps finished in each of the last few weeks, weeks starting on Monday.
function weekly(steps) {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const start = new Date(monday);
    start.setDate(start.getDate() - 7 * (WEEKS_SHOWN - 1 - i));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const done = steps.filter((s) => new Date(s.at) >= start && new Date(s.at) < end).length;
    return { start: start.toLocaleDateString('en-CA'), done };
  });
}

function projectRow(fact, moduleNames) {
  const { project, stage, behind, ahead } = fact;
  return {
    id: project.id, name: project.name, module: moduleNames.get(project.module_id) || '',
    stage: stage.name, role: stage.role, isFinal: stage.isFinal,
    people: fact.team.filter((t) => t.role === stage.role).map((t) => t.name),
    done: behind.length, left: ahead.length, percent: percentOf(behind.length, ahead.length) ?? 100,
    waitingDays: fact.waitingDays, longWait: fact.waitingDays >= LONG_WAIT_DAYS,
    dueDate: project.due_date, overdue: fact.overdue, unstaffed: fact.unstaffed
  };
}

// The same, with everything that happened to the project, for the report's table.
function detailedRow(fact, moduleNames) {
  return {
    ...projectRow(fact, moduleNames),
    team: fact.team.map(({ name, role }) => ({ name, role })),
    createdAt: fact.project.created_at,
    completedAt: fact.stage.isFinal ? fact.lastMove?.created_at || null : null,
    since: fact.since, sentBack: fact.returned.length, log: fact.log
  };
}

// `person` narrows the report to one person; without it, the report covers `facts` as a whole.
// `people` are the rows of the people table.
export function buildReport({ graph, facts, modules, person, people }) {
  const moduleNames = new Map(modules.map((m) => [m.id, m.name]));
  const scope = person ? facts.filter((f) => isOn(f, person) || f.forward.some((s) => s.userId === person.id)) : facts;
  const steps = scope.flatMap((f) => f.forward).filter((s) => !person || s.userId === person.id);
  const completed = scope.filter((f) => f.stage.isFinal).length;
  return {
    summary: person ? personSummary(scope, person) : overallSummary(scope),
    totals: {
      projects: scope.length, completed,
      percentCompleted: scope.length ? Math.round((completed / scope.length) * 100) : null,
      overdue: scope.filter((f) => f.overdue).length
    },
    stages: graph.stages.map((s) => ({
      id: s.id, name: s.name, role: s.role, isFinal: s.isFinal, count: scope.filter((f) => f.stage.id === s.id).length
    })),
    weeks: weekly(steps),
    projects: scope.map((f) => detailedRow(f, moduleNames)),
    people: people.map((p) => ({ id: p.id, name: p.name, role: p.role, ...personSummary(facts, p) }))
  };
}

// The to-do list: projects waiting for this person, ones that will reach them later, and
// ones where their part is finished.
export function buildMyWork({ facts, modules, person }) {
  const moduleNames = new Map(modules.map((m) => [m.id, m.name]));
  const colors = new Map(modules.map((m) => [m.id, m.color]));
  const view = (fact) => ({
    ...projectRow(fact, moduleNames),
    color: JSON.parse(fact.project.course_json).accent || colors.get(fact.project.module_id) || '',
    lastMove: fact.lastMove && {
      by: fact.lastMove.user_name || 'Someone', note: fact.lastMove.message, direction: fact.lastMove.direction
    },
    since: fact.since,
    // How many other steps come before this person's next one.
    stepsBefore: fact.ahead.findIndex((s) => s.role === person.role)
  });
  // First come, first served, except that what is due sooner goes first.
  const byUrgency = (a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.since.localeCompare(b.since);
  const mine = facts.filter((f) => isOn(f, person));
  const now = mine.filter((f) => isWaitingFor(f, person));
  const later = mine.filter((f) => !now.includes(f) && stepsAheadFor(f, person).length);
  const finished = mine.filter((f) => !now.includes(f) && !later.includes(f));
  return {
    summary: personSummary(facts, person),
    now: now.map(view).sort(byUrgency),
    later: later.map(view).sort((a, b) => a.stepsBefore - b.stepsBefore || byUrgency(a, b)),
    finished: finished.map(view)
  };
}
