// The course inside a project: opening, saving, previewing and downloading it.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config } from '../../config/config.js';
import { database } from '../../database/index.js';
import * as activityModel from '../../models/activity/activityModel.js';
import * as moduleModel from '../../models/module/moduleModel.js';
import * as projectModel from '../../models/project/projectModel.js';
import * as workflowModel from '../../models/workflow/workflowModel.js';
import { checkCourse } from '../../services/course/courseRules.js';
import { courseForLearners, previewPage } from '../../services/course/courseService.js';
import { FORMATS, exportCourse } from '../../services/export/exportService.js';
import { canEditCourse, canExport } from '../../services/project/permissionService.js';
import { badRequest, conflict, courseHasMoved, forbidden, notFound } from '../../utils/httpErrors.js';
import * as check from '../../utils/validation.js';

export async function read(req, res) {
  res.json({ course: JSON.parse(req.project.course_json), revision: req.project.revision });
}

// `revision` is the one the browser loaded. If someone has saved since, nothing is overwritten.
export async function save(req, res) {
  const { course, revision } = req.body;
  if (!Number.isInteger(revision)) throw badRequest('The course couldn’t be read.');
  checkCourse(course);
  const name = check.text(course.title, 'Course title', { required: false }) || req.project.name;

  // Checked again inside the transaction: the project may have moved on since the request arrived.
  await database.transaction(async () => {
    const project = await projectModel.findById(req.project.id);
    if (!project) throw notFound('That project');
    if (!(await canEditCourse(req.user, project, await workflowModel.readGraph()))) throw courseHasMoved();
    const saved = await projectModel.saveCourse(project.id, { course, name, revision });
    // The same course again: it was saved, but the answer never reached the browser.
    if (!saved && project.revision === revision + 1 && project.course_json === JSON.stringify(course)) return;
    if (!saved) throw conflict('This course was changed somewhere else since you opened it.', { code: 'course_changed' });
  });
  res.json({ revision: revision + 1 });
}

// ?print=1 shows the whole course on one page and opens the print window.
export async function preview(req, res) {
  const course = courseForLearners(req.project, await moduleModel.findById(req.project.module_id));
  res.set('Cache-Control', 'no-store');
  res.send(previewPage(course, res.locals.nonce, { print: req.query.print === '1' }));
}

export async function download(req, res) {
  await checkMayDownload(req);
  const format = check.oneOf(req.body.format, Object.keys(FORMATS), 'Format');
  const course = courseForLearners(req.project, await moduleModel.findById(req.project.module_id));

  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'rise-export-')); // its own folder, so downloads never collide
  try {
    const { zipPath, filename } = await exportCourse({
      course, format, outDir: folder, mediaDir: config.mediaDir, runtimeDir: config.runtimeDir, templatesDir: config.templatesDir
    });
    await activityModel.add({ projectId: req.project.id, userId: req.user.id, type: 'exported', message: FORMATS[format] });
    await sendFile(res, zipPath, filename);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

async function checkMayDownload(req) {
  const graph = await workflowModel.readGraph();
  if (await canExport(req.user, req.project, graph)) return;
  const lastSteps = graph.stages.filter((stage) => stage.isFinal).map((stage) => `“${stage.name}”`).join(' or ');
  throw forbidden(`This course can be downloaded once it reaches ${lastSteps}.`);
}

const sendFile = (res, file, name) => new Promise((resolve, reject) => {
  res.download(file, name, (error) => (error && !res.headersSent ? reject(error) : resolve()));
});
