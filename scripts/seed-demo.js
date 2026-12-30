// Adds demo data: one person per role, and projects at every step of the standard workflow
// with a few weeks of history. Safe to run again: it does nothing the second time.
//
//   npm run seed:demo        (the demo people's password is DEMO_PASSWORD in backend/.env)
import { config, demoPassword } from '../config/config.js';
import { database } from '../database/index.js';
import * as activityModel from '../models/activity/activityModel.js';
import * as moduleModel from '../models/module/moduleModel.js';
import * as submoduleModel from '../models/module/submoduleModel.js';
import * as projectModel from '../models/project/projectModel.js';
import * as teamModel from '../models/team/teamModel.js';
import * as userModel from '../models/user/userModel.js';
import * as workflowModel from '../models/workflow/workflowModel.js';
import { MIN_PASSWORD, hashPassword, isStrongEnough } from '../services/auth/passwordService.js';
import { findStage } from '../services/workflow/workflowService.js';

if (config.production) throw new Error('Demo people share one password, so they can’t be added to a server that is in use.');

let nextId = 0;
const uid = (p) => p + (++nextId).toString(36) + Date.now().toString(36).slice(-3);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const inDays = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');

// A small, self-contained sample course (no media) so previews look real.
function sampleCourse(title, accent) {
  return {
    id: 'course-' + uid('c'),
    title,
    accent: accent || '#5c72b7',
    lessons: [
      {
        id: uid('l'), title: 'Introduction', blocks: [
          { id: uid('b'), type: 'heading', text: title, level: 1 },
          { id: uid('b'), type: 'text', html: `<p>Welcome to <strong>${title}</strong>. This short course walks you through what you need to know. Use <em>Continue</em> to move through each lesson.</p>` },
          { id: uid('b'), type: 'accordion', items: [
            { id: uid('i'), title: 'Who is this for?', body: '<p>Every new team member in their first weeks.</p>' },
            { id: uid('i'), title: 'How long does it take?', body: '<p>About <strong>10 minutes</strong>.</p>' }
          ] }
        ]
      },
      {
        id: uid('l'), title: 'Key points', blocks: [
          { id: uid('b'), type: 'heading', text: 'The essentials', level: 2 },
          { id: uid('b'), type: 'timeline', steps: [
            { id: uid('s'), title: 'Read', body: '<p>Review the material in each lesson.</p>' },
            { id: uid('s'), title: 'Practice', body: '<p>Try it on a real task.</p>' },
            { id: uid('s'), title: 'Check', body: '<p>Answer the quiz to confirm.</p>' }
          ] }
        ]
      },
      {
        id: uid('l'), title: 'Knowledge check', blocks: [
          { id: uid('b'), type: 'quiz', question: 'What should you do first?',
            choices: [
              { id: 'c1', text: 'Read the lesson material' },
              { id: 'c2', text: 'Skip to the quiz' },
              { id: 'c3', text: 'Close the course' }
            ], answer: 'c1' }
        ]
      }
    ]
  };
}

// `history` is a list of [days ago, move id, note], in order.
async function addProject({ name, color, place, dueDate, created, team, history }) {
  const { admin } = team;
  const graph = await workflowModel.readGraph();
  const project = await projectModel.create({
    ...place, name, description: '', dueDate, stageId: graph.startId, course: sampleCourse(name, color), userId: admin.id
  });
  for (const person of Object.values(team)) await teamModel.add(project.id, person.id);
  await activityModel.add({ projectId: project.id, userId: admin.id, type: 'created', at: daysAgo(created) });
  const byRole = { SME: team.sme, QA: team.qa, ID_CC: team.designer };
  for (const [when, moveId, note] of history) {
    const move = graph.moves.find((m) => m.id === moveId);
    const from = findStage(graph, move.from);
    const to = findStage(graph, move.to);
    await activityModel.addMove({ projectId: project.id, userId: byRole[from.role].id, from, to, direction: move.kind, message: note, at: daysAgo(when) });
    await projectModel.setStage(project.id, to.id);
  }
}

async function seed() {
  if ((await moduleModel.findAll()).some((m) => m.name === 'New Hire Onboarding')) return 'The demo data is already there.';
  const admin = (await userModel.findAll()).find((p) => p.role === 'superAdmin');
  if (!admin) return 'Start the server once first, so there is a Super Admin.';
  if (!isStrongEnough(demoPassword())) return `Set DEMO_PASSWORD in backend/.env (at least ${MIN_PASSWORD} characters).`;
  if ((await workflowModel.read()).version !== 1) return 'The demo needs the standard workflow, and yours has been changed.';

  const passwordHash = await hashPassword(demoPassword());
  const person = async (email, name, role) =>
    await userModel.findByEmail(email) || userModel.create({ email, name, role, passwordHash });
  const team = {
    admin,
    designer: await person('designer@local', 'Dana Designer', 'ID_CC'),
    sme: await person('sme@local', 'Sam SME', 'SME'),
    qa: await person('qa@local', 'Quinn QA', 'QA')
  };
  const module = await moduleModel.create({ name: 'New Hire Onboarding', color: '#5c72b7', userId: admin.id });
  const sub = async (name) => {
    const submodule = await submoduleModel.create({ moduleId: module.id, name, userId: admin.id });
    return { moduleId: module.id, submoduleId: submodule.id };
  };
  const direct = { moduleId: module.id, submoduleId: null };
  const week1 = await sub('Week 1: Foundations');
  const week2 = await sub('Week 2: Systems');

  await addProject({
    team, name: 'Welcome and orientation', color: '#5c72b7', place: direct, dueDate: inDays(-10), created: 45,
    history: [
      [40, 'content-content_check', 'All the welcome material is in.'], [37, 'content_check-build'],
      [30, 'build-final_check', 'Ready for the final check.'], [28, 'final_check-build', 'The second quiz question has two right answers.'],
      [26, 'build-final_check', 'Quiz fixed.'], [24, 'final_check-done', 'Clear and accurate.']
    ]
  });
  await addProject({
    team, name: 'Using the intranet', color: '#000000', place: week2, dueDate: inDays(12), created: 30,
    history: [[24, 'content-content_check'], [20, 'content_check-build', 'Good to build.'], [6, 'build-final_check', 'Please look closely at the timeline.']]
  });
  await addProject({
    team, name: 'Workplace safety', color: '#f04236', place: week1, dueDate: inDays(-2), created: 25,
    history: [[18, 'content-content_check'], [15, 'content_check-build', 'Approved. Keep the lab photos large.']]
  });
  await addProject({
    team, name: 'Reporting a problem', color: '#5c72b7', place: week2, dueDate: inDays(20), created: 12,
    history: [[3, 'content-content_check', 'Draft of all three lessons.']]
  });
  await addProject({
    team, name: 'Company values', color: '#9acd6b', place: week1, dueDate: inDays(5), created: 14,
    history: [[8, 'content-content_check'], [4, 'content_check-content', 'Add an example for each value.']]
  });
  return 'Added 1 module, 5 projects and 3 people: designer@local, sme@local and qa@local.\nTheir password is DEMO_PASSWORD in backend/.env.';
}

console.log(await database.transaction(seed));
await database.close();
