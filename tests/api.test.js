// Runs the real server against an empty database in a temporary folder.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { onPostgres, testDatabase } from './helpers/testDatabase.js';

const PORT = 4397;
const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'test-password-1';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rise-test-'));
const database = await testDatabase(folder, 'api');
let server;

// A signed-in browser: keeps its own cookie.
function browser() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const isForm = body instanceof FormData;
    const res = await fetch(BASE + url, {
      method, body: isForm || !body ? body : JSON.stringify(body),
      headers: { cookie, ...(body && !isForm ? { 'content-type': 'application/json' } : {}), ...headers }
    });
    const set = res.headers.getSetCookie()[0];
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
}
const admin = browser();
const people = {};
let moduleId;
let project;

before(async () => {
  server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(import.meta.dirname, '..'),
    env: {
      ...process.env, RISE_ENV_FILE: '/dev/null/none', HOST: '127.0.0.1', PORT, ADMIN_EMAIL: 'admin@test', ADMIN_PASSWORD: PASSWORD,
      ...database.env, MEDIA_DIR: path.join(folder, 'media')
    }
  });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (text) => String(text).includes('is running') && resolve());
    server.stderr.on('data', (text) => /Error/.test(text) && reject(new Error(String(text))));
  });
  assert.equal((await admin('POST', '/api/auth/login', { email: 'admin@test', password: PASSWORD })).status, 200);
  for (const role of ['SME', 'QA', 'ID_CC']) {
    const { body } = await admin('POST', '/api/people', { name: role, email: `${role}@test`, role, password: 'temporary-1' });
    const as = browser();
    await as('POST', '/api/auth/login', { email: `${role}@test`, password: 'temporary-1' });
    people[role] = { ...body.person, as };
  }
  moduleId = (await admin('POST', '/api/modules', { name: 'Module' })).body.module.id;
});
after(async () => {
  await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  await database.remove();
  fs.rmSync(folder, { recursive: true, force: true });
});

test('a temporary password has to be changed before anything else', async () => {
  for (const { as } of Object.values(people)) {
    assert.equal((await as('GET', '/api/tree')).body.code, 'change_password');
    assert.equal((await as('POST', '/api/auth/password', { currentPassword: 'temporary-1', newPassword: 'short' })).status, 400);
    assert.equal((await as('POST', '/api/auth/password', { currentPassword: 'temporary-1', newPassword: PASSWORD })).status, 200);
    assert.equal((await as('GET', '/api/tree')).status, 200);
  }
});

test('a project follows SME, QA, ID/CC, QA, and only the current role can act', async () => {
  const { SME, QA, ID_CC } = people;
  const created = await ID_CC.as('POST', '/api/projects', { name: 'Lasers', moduleId, teamIds: [SME.id, QA.id] });
  assert.equal(created.status, 201);
  project = created.body.project;
  const move = (person, moveId, note) => person.as('POST', `/api/projects/${project.id}/move`, { moveId, note });

  assert.equal((await SME.as('GET', `/api/projects/${project.id}`)).body.project.can.edit, true);
  assert.equal(project.can.edit, false);
  assert.equal((await move(QA, 'content-content_check')).status, 403);
  assert.equal((await move(SME, 'content-content_check')).status, 200);
  assert.equal((await move(SME, 'content-content_check')).status, 409, 'already moved on');
  assert.equal((await move(QA, 'content_check-content')).status, 400, 'sending back needs a note');
  assert.equal((await move(QA, 'content_check-build')).status, 200);
  assert.equal((await move(ID_CC, 'build-final_check')).status, 200);
  assert.equal((await ID_CC.as('POST', `/api/projects/${project.id}/export`, { format: 'web' })).status, 403);
  const done = await move(QA, 'final_check-done', 'Great');
  assert.deepEqual([done.body.project.stage.isFinal, done.body.project.percent], [true, 100]);
});

test('a finished course can be downloaded in every format', async () => {
  for (const format of ['scorm12', 'scorm2004', 'xapi', 'web']) {
    const res = await people.ID_CC.as('POST', `/api/projects/${project.id}/export`, { format });
    assert.equal(res.status, 200);
    assert.equal(res.body.toString('latin1', 0, 2), 'PK');
  }
});

test('reports show people their own progress only', async () => {
  const mine = (await people.QA.as('GET', '/api/report')).body;
  assert.partialDeepStrictEqual(mine.summary, { done: 2, left: 0, percent: 100 });
  assert.deepEqual(mine.people, []);
  assert.equal((await people.QA.as('GET', `/api/report?person=${people.SME.id}`)).status, 403);
  assert.equal((await admin('GET', '/api/report')).body.people.length, 3);
});

test('two people saving the same course do not overwrite each other', async () => {
  const url = `/api/projects/${project.id}/course`;
  const { course, revision } = (await admin('GET', url)).body;
  assert.equal((await admin('PUT', url, { course, revision })).body.revision, revision + 1);
  // The very same save again: the first answer got lost on the way, so it isn't a conflict.
  assert.equal((await admin('PUT', url, { course, revision })).body.revision, revision + 1);
  assert.equal((await admin('GET', url)).body.revision, revision + 1);
  const other = { ...course, description: 'Someone else’s version' };
  assert.equal((await admin('PUT', url, { course: other, revision })).body.code, 'course_changed');
});

test('the workflow can be changed by a Super Admin, and never strands a project', async () => {
  const { graph, version } = (await admin('GET', '/api/workflow')).body;
  assert.equal((await people.QA.as('PUT', '/api/workflow', { graph, version })).status, 403);

  const renamed = structuredClone(graph);
  renamed.stages.at(-1).id = 'finished';
  renamed.moves.forEach((m) => { if (m.to === 'done') m.to = 'finished'; if (m.from === 'done') m.from = 'finished'; });
  const refused = await admin('PUT', '/api/workflow', { graph: renamed, version });
  assert.deepEqual([refused.status, refused.body.code, refused.body.stages[0].count], [409, 'relocate', 1]);
  assert.equal((await admin('PUT', '/api/workflow', { graph: renamed, version, relocate: { done: 'finished' } })).status, 200);
  assert.equal((await admin('GET', `/api/projects/${project.id}`)).body.project.stage.id, 'finished');

  const broken = { ...renamed, moves: [] };
  assert.ok((await admin('PUT', '/api/workflow', { graph: broken, version: version + 1 })).body.problems.length);
});

test('only real files of the right kind can be uploaded, and only signed-in people can open them', async () => {
  const send = (name, bytes) => {
    const form = new FormData();
    form.append('file', new Blob([bytes]), name);
    return admin('POST', `/api/projects/${project.id}/media`, form);
  };
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  assert.equal((await send('page.html', '<script>alert(1)</script>')).status, 415);
  assert.equal((await send('page.png', '<script>alert(1)</script>')).status, 415);
  assert.equal((await send('drawing.svg', '<svg onload="alert(1)"/>')).status, 415);
  const saved = await send('photo.png', png);
  assert.equal(saved.status, 201);
  assert.equal((await admin('GET', '/' + saved.body.path)).status, 200);
  assert.equal((await browser()('GET', '/' + saved.body.path)).status, 401);
  assert.equal((await send('sound.mp3', '<script>alert(1)</script>')).status, 415);
  assert.equal((await send('sound.mp3', 'ID3 then sound')).status, 201);
  const guide = await send('guide.pdf', '%PDF-1.7 then pages');
  assert.partialDeepStrictEqual(guide.body, { name: 'guide.pdf', size: 19 });
  assert.equal((await admin('GET', '/' + guide.body.path)).headers.get('content-disposition'), 'attachment', 'documents are saved, not opened');
  assert.deepEqual(fs.readdirSync(path.join(folder, 'media', '.incoming')), []);
});

test('a course can start empty, as microlearning, or from any template', async () => {
  const { templates } = (await people.ID_CC.as('GET', '/api/course-templates')).body;
  for (const start of ['course', 'microlearning', ...templates.map((t) => t.id)]) {
    const made = await people.ID_CC.as('POST', '/api/projects', { name: `From ${start}`, moduleId, start });
    assert.equal(made.status, 201, start);
    const { course } = (await people.ID_CC.as('GET', `/api/projects/${made.body.project.id}/course`)).body;
    const ids = course.lessons.flatMap((l) => [l.id, ...l.blocks.map((b) => b.id)]);
    assert.ok(course.lessons.length && ids.every(Boolean), start);
    assert.equal(new Set(ids).size, ids.length, `${start}: every id is different`);
  }
  assert.equal((await people.ID_CC.as('POST', '/api/projects', { name: 'X', moduleId, start: 'nothing' })).status, 400);
});

test('saved blocks are shared, and only their owner or a Super Admin can remove them', async () => {
  const { SME, QA } = people;
  const saved = await SME.as('POST', '/api/saved-blocks', { name: 'Safety note', block: { type: 'callout', html: '<p>Goggles on.</p>' } });
  assert.equal(saved.status, 201);
  const [seen] = (await QA.as('GET', '/api/saved-blocks')).body.blocks;
  assert.partialDeepStrictEqual(seen, { name: 'Safety note', by: 'SME', canRemove: false });
  assert.equal((await QA.as('DELETE', `/api/saved-blocks/${seen.id}`)).status, 403);
  assert.equal((await SME.as('DELETE', `/api/saved-blocks/${seen.id}`)).status, 200);
  assert.equal((await SME.as('POST', '/api/saved-blocks', { name: 'X', block: 'text' })).status, 400);
});

test('many people working at once each get their own answer, and only one can make the same move', async () => {
  const { ID_CC, SME, QA } = people;
  const { project: busy } = (await ID_CC.as('POST', '/api/projects', { name: 'Busy', moduleId, teamIds: [SME.id, QA.id] })).body;
  const everyone = Object.entries(people);
  const answers = await Promise.all(Array.from({ length: 120 }, (_, i) => {
    const [role, { as }] = everyone[i % everyone.length];
    return as('GET', '/api/auth/me').then((res) => [role, res.body.user.role]);
  }));
  assert.ok(answers.every(([asked, got]) => asked === got));

  const moves = await Promise.all(Array.from({ length: 8 }, () =>
    SME.as('POST', `/api/projects/${busy.id}/move`, { moveId: 'content-content_check' })));
  assert.deepEqual(moves.map((m) => m.status).sort(), [200, 409, 409, 409, 409, 409, 409, 409]);

  const added = await Promise.all(Array.from({ length: 6 }, () =>
    admin('POST', '/api/people', { name: 'Twin', email: 'twin@test', role: 'QA', password: 'temporary-1' })));
  assert.deepEqual(added.map((a) => a.status).sort(), [201, 409, 409, 409, 409, 409]);
});

test('strangers and outside websites are refused', async () => {
  const stranger = browser();
  for (const url of ['/api/tree', '/api/report', '/api/workflow', '/api/people', '/api/course-templates', '/api/saved-blocks', `/api/projects/${project.id}`, `/preview/${project.id}`]) {
    assert.equal((await stranger('GET', url)).status, 401, url);
  }
  const outside = await admin('POST', '/api/modules', { name: 'X' }, { origin: 'https://evil.example' });
  assert.equal(outside.status, 403);
  assert.equal((await people.SME.as('POST', '/api/modules', { name: 'X' })).status, 403);
  assert.equal((await people.SME.as('GET', '/api/people')).status, 403);
  assert.equal((await admin('POST', '/api/modules', { name: { $ne: 1 } })).status, 400);
});

// --- who may do what, beyond the ordinary route through the workflow ---------------------------
const newProject = async (name = 'Rules') =>
  (await people.ID_CC.as('POST', '/api/projects', { name, moduleId, teamIds: [people.SME.id, people.QA.id] })).body.project;
const move = (as, id, moveId) => as('POST', `/api/projects/${id}/move`, { moveId, note: 'note' });

test('only the role of the current step can save the course or add files to it', async () => {
  const { id } = await newProject();
  const url = `/api/projects/${id}/course`;
  const editors = { content: 'SME', content_check: null, build: 'ID_CC', final_check: null, done: null };
  const forward = { content: 'content-content_check', content_check: 'content_check-build', build: 'build-final_check', final_check: 'final_check-done' };
  for (const [step, editor] of Object.entries(editors)) {
    for (const [role, { as }] of Object.entries(people)) {
      const expected = role === editor ? 200 : 403;
      assert.equal((await as('PUT', url, (await admin('GET', url)).body)).status, expected, `${role} saves in ${step}`);
      const form = new FormData();
      form.append('file', new Blob([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')]), 'a.png');
      assert.equal((await as('POST', `/api/projects/${id}/media`, form)).status, expected === 200 ? 201 : 403, `${role} uploads in ${step}`);
    }
    if (forward[step]) await move(admin, id, forward[step]);
  }
});

test('a save sent together with a hand-over never changes the course after it has moved', async () => {
  await database.exec('CREATE TABLE late (id TEXT)');
  const [before, action] = onPostgres
    ? ["CREATE FUNCTION note_late() RETURNS trigger AS 'BEGIN INSERT INTO late VALUES (OLD.id); RETURN NULL; END' LANGUAGE plpgsql;", 'EXECUTE FUNCTION note_late()']
    : ['', 'BEGIN INSERT INTO late VALUES (OLD.id); END'];
  await database.exec(`${before} CREATE TRIGGER note_late AFTER UPDATE OF course_json ON projects
    ${onPostgres ? 'FOR EACH ROW ' : ''}WHEN (OLD.stage_id <> 'content') ${action};`);
  try {
    for (let i = 0; i < 40; i++) {
      const { id } = await newProject();
      const opened = (await people.SME.as('GET', `/api/projects/${id}/course`)).body;
      const [moved, saved] = await Promise.all([move(people.SME.as, id, 'content-content_check'), people.SME.as('PUT', `/api/projects/${id}/course`, opened)]);
      assert.equal(moved.status, 200);
      assert.ok([200, 403].includes(saved.status));
    }
    assert.equal(Number((await database.get('SELECT COUNT(*) AS n FROM late')).n), 0);
  } finally {
    await database.exec(`DROP TRIGGER note_late${onPostgres ? ' ON projects' : ''}; DROP TABLE late;`);
  }
});

test('the name follows the same rule as the course; other details do not', async () => {
  const { ID_CC, SME } = people;
  const { id } = await newProject('First name');
  const change = (as, details) => as('PATCH', `/api/projects/${id}`, { moduleId, ...details });
  const opened = (await SME.as('GET', `/api/projects/${id}/course`)).body;
  const canRename = async () => (await ID_CC.as('GET', '/api/tree')).body.modules.flatMap((m) => m.projects).find((p) => p.id === id).can.rename;

  assert.equal(await canRename(), false);
  assert.equal((await change(ID_CC.as, { name: 'Second name' })).status, 403);
  assert.equal((await change(ID_CC.as, { dueDate: '2030-01-01' })).body.project.name, 'First name');
  assert.equal((await change(ID_CC.as, { name: 'First name', dueDate: '2030-01-02' })).body.project.dueDate, '2030-01-02');
  assert.equal((await SME.as('PUT', `/api/projects/${id}/course`, opened)).status, 200, 'the writer was not interrupted');

  await move(admin, id, 'content-content_check');
  await move(admin, id, 'content_check-build');
  assert.equal(await canRename(), true);
  assert.equal((await change(ID_CC.as, { name: 'Second name' })).status, 200);
  assert.equal((await ID_CC.as('GET', `/api/projects/${id}/course`)).body.course.title, 'Second name');

  await move(admin, id, 'build-final_check');
  await move(admin, id, 'final_check-done');
  assert.equal((await change(ID_CC.as, { name: 'Third name' })).status, 403);
  assert.equal((await change(admin, { name: 'Third name' })).status, 200);
});

test('a creator can delete their project only while they are an ID/CC', async () => {
  const { ID_CC, SME } = people;
  const { id } = await newProject();
  const setRole = (role) => admin('PATCH', `/api/people/${ID_CC.id}`, { role });
  assert.equal((await SME.as('DELETE', `/api/projects/${id}`)).status, 403);
  await setRole('SME');
  assert.equal((await ID_CC.as('GET', `/api/projects/${id}`)).body.project.can.delete, false);
  assert.equal((await ID_CC.as('DELETE', `/api/projects/${id}`)).status, 403);
  await setRole('ID_CC');
  assert.equal((await ID_CC.as('DELETE', `/api/projects/${id}`)).status, 200);
});

test('two Super Admins cannot remove each other at the same moment', async () => {
  const myId = (await admin('GET', '/api/auth/me')).body.user.id;
  const ways = [
    (as, id) => as('PATCH', `/api/people/${id}`, { role: 'QA' }),
    (as, id) => as('DELETE', `/api/people/${id}`)
  ];
  for (const [i, remove] of ways.entries()) {
    const email = `second${i}@test`;
    const { person } = (await admin('POST', '/api/people', { name: 'Second', email, role: 'superAdmin', password: 'temporary-1' })).body;
    const second = browser();
    await second('POST', '/api/auth/login', { email, password: 'temporary-1' });
    await second('POST', '/api/auth/password', { currentPassword: 'temporary-1', newPassword: PASSWORD });
    const answers = await Promise.all([remove(admin, person.id), remove(second, myId)]);
    assert.equal(answers.filter((a) => a.status === 200).length, 1, 'only one of them succeeds');

    // Whoever is left puts things back for the next test.
    if (answers[1].status === 200) {
      assert.equal(i, 0, 'the first admin was deleted, so the tests after this one can’t sign in');
      await second('PATCH', `/api/people/${myId}`, { role: 'superAdmin' });
      await admin('DELETE', `/api/people/${person.id}`);
    } else if (i === 0) await admin('DELETE', `/api/people/${person.id}`);
  }
});

test('a damaged or unsafe course is refused, and so is a saved block', async () => {
  const { id } = await newProject();
  const url = `/api/projects/${id}/course`;
  const { course, revision } = (await people.SME.as('GET', url)).body;
  const save = (change) => {
    const changed = structuredClone(course);
    change(changed);
    return people.SME.as('PUT', url, { course: changed, revision });
  };
  const withBlock = (block) => save((c) => { c.lessons[0].blocks = [{ id: 'b1', ...block }]; });
  const refused = {
    'colour as a list': save((c) => { c.accent = ['#5c72b7']; }),
    'no lessons': save((c) => { c.lessons = []; }),
    'title as an object': save((c) => { c.lessons[0].title = { a: 1 }; }),
    'pass mark as text': save((c) => { c.passingScore = '<img src=x>'; }),
    'id that breaks the manifest': save((c) => { c.id = 'a"><x'; }),
    'background that is a number': save((c) => { c.canvasBgImage = 5; }),
    'empty block': save((c) => { c.lessons[0].blocks = [null]; }),
    'list that is a number': withBlock({ type: 'list', items: 5 }),
    'marker position as text': withBlock({ type: 'labeled', src: 'media/a.png', markers: [{ id: 'm', x: '0"><img>' }] }),
    'script as a file': withBlock({ type: 'attachment', src: 'javascript:alert(1)' }),
    'file on another website': withBlock({ type: 'image', src: '//evil.example/a.png' })
  };
  for (const [what, answer] of Object.entries(refused)) assert.equal((await answer).status, 400, what);
  assert.equal((await people.SME.as('POST', '/api/saved-blocks', { name: 'X', block: { type: 'list', items: 5 } })).status, 400);
  assert.equal((await withBlock({ type: 'table', rows: [['a', 'b']] })).status, 200);
});

// --- work that is given out automatically, and finding it back in the reports ----------------
const addPerson = async (name, role) => {
  const { person } = (await admin('POST', '/api/people', { name, email: `${name}@auto.test`, role, password: 'temporary-1' })).body;
  const as = browser();
  await as('POST', '/api/auth/login', { email: `${name}@auto.test`, password: 'temporary-1' });
  await as('POST', '/api/auth/password', { currentPassword: 'temporary-1', newPassword: PASSWORD });
  return { ...person, as };
};
const namesOf = (p, role) => p.team.filter((t) => t.role === role).map((t) => t.name);

test('projects go to whoever has the least work, and only that person sees them', async () => {
  const [first, second] = [await addPerson('sme-a', 'SME'), await addPerson('sme-b', 'SME')];
  const create = async (name, teamIds) => (await people.ID_CC.as('POST', '/api/projects', { name, moduleId, teamIds })).body.project;

  // Sent at the same moment: they still have to be shared out evenly.
  const made = await Promise.all(['Auto 1', 'Auto 2', 'Auto 3', 'Auto 4'].map((name) => create(name)));
  assert.ok(made.every((p) => namesOf(p, 'SME').length === 1 && namesOf(p, 'QA').length === 0));
  const got = (person) => made.filter((p) => namesOf(p, 'SME').includes(person.name));
  assert.deepEqual([got(first).length, got(second).length], [2, 2]);

  const mine = (await first.as('GET', '/api/my-work')).body.now;
  assert.deepEqual(mine.map((p) => p.id).sort(), got(first).map((p) => p.id).sort(), 'their own only');
  // Sent together, they may have arrived in any order; what counts is when each was created.
  const created = new Map((await admin('GET', '/api/report')).body.projects.map((p) => [p.id, p.createdAt]));
  assert.deepEqual(mine.map((p) => created.get(p.id)), mine.map((p) => created.get(p.id)).sort(), 'the oldest first');
  assert.equal((await first.as('GET', `/api/projects/${got(second)[0].id}`)).status, 404);

  // Choosing somebody still works.
  assert.deepEqual(namesOf(await create('Chosen', [second.id]), 'SME'), [second.name]);

  // Sending it on finds a tester; the same one gets it back after corrections.
  const { id } = got(first)[0];
  const sent = (await move(first.as, id, 'content-content_check')).body.project;
  assert.equal(namesOf(sent, 'QA').length, 1);
  assert.ok(sent.activity.some((a) => a.type === 'assigned' && a.by === namesOf(sent, 'QA')[0]));
  await move(admin, id, 'content_check-content');
  const again = (await move(first.as, id, 'content-content_check')).body.project;
  assert.deepEqual(namesOf(again, 'QA'), namesOf(sent, 'QA'));

  // Somebody leaves: their work goes to another person.
  await admin('DELETE', `/api/people/${second.id}`);
  for (const p of got(second)) {
    const { project: now } = (await admin('GET', `/api/projects/${p.id}`)).body;
    assert.equal(namesOf(now, 'SME').length, 1);
    assert.notEqual(namesOf(now, 'SME')[0], second.name);
  }
});

test('the activity report can be searched, and stays within what a person may see', async () => {
  const find = async (as, query) => (await as('GET', '/api/report/activity?' + new URLSearchParams(query))).body;
  const all = await find(admin, { search: 'auto 1' });
  assert.ok(all.total >= 2);
  assert.ok(all.entries.every((e) => /auto 1/i.test([e.project, e.by, e.message].join(' ')) || e.project.includes('Auto')));
  assert.ok((await find(admin, { kind: 'assigned' })).entries.every((e) => e.type === 'assigned'));
  assert.equal((await find(admin, { search: '100%_nothing' })).total, 0);
  assert.equal((await find(admin, { to: '2020-01-01' })).total, 0);
  const page = await find(admin, { limit: 2, offset: 2 });
  assert.equal(page.entries.length, 2);
  assert.ok(page.total > 4);
  assert.equal((await admin('GET', '/api/report/activity?kind=nonsense')).status, 400);

  const outsider = await addPerson('sme-new', 'SME');
  assert.equal((await find(outsider.as, {})).total, 0, 'on no project, so nothing to find');
  assert.equal((await browser()('GET', '/api/report/activity')).status, 401);

  const { projects } = (await admin('GET', '/api/report')).body;
  const row = projects.find((p) => p.name === 'Auto 1');
  assert.ok(row.log.length === 0 || row.log.every((step) => step.step && step.days >= 0));
  await admin('DELETE', `/api/people/${outsider.id}`);
});

test('someone off the team cannot tell that a project exists', async () => {
  await admin('DELETE', `/api/projects/${project.id}/team/${people.SME.id}`);
  assert.equal((await people.SME.as('GET', `/api/projects/${project.id}`)).status, 404);
});

test('password guessing is slowed down', async () => {
  const guess = () => browser()('POST', '/api/auth/login', { email: 'sme@test', password: 'wrong' });
  for (let i = 0; i < 5; i++) assert.equal((await guess()).status, 401);
  assert.equal((await guess()).status, 429);
});

test('sending many guesses at once does not get round the limit', async () => {
  const guesses = await Promise.all(Array.from({ length: 20 }, () => browser()('POST', '/api/auth/login', { email: 'qa@test', password: 'wrong' })));
  assert.equal(guesses.filter((g) => g.status === 401).length, 5);
  assert.equal(guesses.filter((g) => g.status === 429).length, 15);
});

test('signing in correctly does not use up tries', async () => {
  for (let i = 0; i < 8; i++) {
    assert.equal((await browser()('POST', '/api/auth/login', { email: 'id_cc@test', password: PASSWORD })).status, 200);
  }
});
