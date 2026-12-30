// Progress reports. A Super Admin sees everyone; other people see their own work.
import * as activityModel from '../../models/activity/activityModel.js';
import * as moduleModel from '../../models/module/moduleModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as teamModel from '../../models/team/teamModel.js';
import * as userModel from '../../models/user/userModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { buildMyWork, buildReport, projectFacts } from '../../services/report/reportService.js';
import { forbidden, notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

async function loadFacts(user) {
  const [graph, modules, projects, moves, teams] = await Promise.all([
    workflowModel.readGraph(), moduleModel.findAll(), projectModel.findVisibleTo(user), activityModel.findAllMoves(), teamModel.findAll()
  ]);
  return { graph, modules, facts: projectFacts({ graph, projects, moves, teams }) };
}

export async function myWork(req, res) {
  const { facts, modules } = await loadFacts(req.user);
  res.json(buildMyWork({ facts, modules, person: req.user }));
}

// ?person=<id> narrows the report to one person.
export async function report(req, res) {
  const isAdmin = req.user.role === 'superAdmin';
  const personId = isAdmin ? req.query.person : req.query.person || req.user.id;
  if (!isAdmin && personId !== req.user.id) throw forbidden();
  const person = personId ? await userModel.findById(String(personId)) : null;
  if (personId && !person) throw notFound('That person');

  const everyone = isAdmin ? await userModel.findAll() : [];
  const result = buildReport({ ...await loadFacts(req.user), person, people: person ? [] : everyone });
  res.json({
    ...result,
    // Someone with no steps in the workflow and nothing finished would only be an empty row.
    people: result.people.filter((row) => row.done || row.left || row.role !== 'superAdmin'),
    person: person && userModel.choiceFields(person),
    choices: everyone.map(userModel.choiceFields)
  });
}

const KINDS = ['forward', 'back', 'moved', 'assigned', 'created', 'comment', 'exported'];
const MAX_ENTRIES = 5000;
const wholeNumber = (value, fallback, max) => Math.min(max, Math.max(0, Math.floor(Number(value)) || fallback));
// The moment a calendar day starts, or the one after it.
const startOf = (day, daysLater = 0) => {
  if (!day) return null;
  const date = new Date(`${day}T00:00`);
  date.setDate(date.getDate() + daysLater);
  return date.toISOString();
};

// Everything that happened, to search through. People other than a Super Admin find what
// happened in the projects they are on.
//   ?search= &kind= &person= &from= &to= (calendar days, both included) &limit= &offset=
export async function activity(req, res) {
  const { query } = req;
  const { total, entries } = await activityModel.search({
    visibleTo: req.user.role === 'superAdmin' ? null : req.user.id,
    search: check.text(query.search, 'Search', { required: false }),
    kind: query.kind ? check.oneOf(query.kind, KINDS, 'What happened') : null,
    personId: check.text(query.person, 'Person', { required: false }),
    from: startOf(check.dateOrNull(query.from, 'From')),
    to: startOf(check.dateOrNull(query.to, 'To'), 1),
    limit: wholeNumber(query.limit, 50, MAX_ENTRIES),
    offset: wholeNumber(query.offset, 0, 1e9)
  });
  res.json({
    total,
    entries: entries.map((entry) => ({
      id: entry.id, at: entry.created_at, type: entry.type, direction: entry.direction, message: entry.message,
      by: entry.user_name || 'Someone', role: entry.user_role, from: entry.from_label, to: entry.to_label,
      projectId: entry.project_id, project: entry.project_name, module: entry.module_name
    }))
  });
}
