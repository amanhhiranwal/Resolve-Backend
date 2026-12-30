// Table: projects. One project holds one course, kept as JSON in course_json.
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

const now = () => new Date().toISOString();

export const findById = (id) => database.get('SELECT * FROM projects WHERE id = ?', id);
export const findByStage = (stageId) => database.all('SELECT * FROM projects WHERE stage_id = ?', stageId);

// Only where each project is, oldest first: enough to count work, without reading every course.
export const findPlaces = () => database.all('SELECT id, stage_id FROM projects ORDER BY created_at, rowid');

// Everything for a Super Admin; otherwise the projects whose team the person is on.
export function findVisibleTo(user) {
  if (user.role === 'superAdmin') return database.all('SELECT * FROM projects ORDER BY created_at, rowid');
  return database.all(
    `SELECT p.* FROM projects p JOIN project_members m ON m.project_id = p.id WHERE m.user_id = ? ORDER BY p.created_at, p.rowid`, user.id
  );
}

// Map of step id -> number of projects in it.
export async function countByStage() {
  const rows = await database.all('SELECT stage_id, COUNT(*) AS total FROM projects GROUP BY stage_id');
  return new Map(rows.map((row) => [row.stage_id, row.total]));
}

export async function create({ moduleId, submoduleId, name, description, dueDate, course, stageId, userId }) {
  const id = crypto.randomUUID();
  const at = now();
  await database.run(
    `INSERT INTO projects
      (id, module_id, submodule_id, name, description, due_date, stage_id, course_json, created_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    id, moduleId, submoduleId, name, description, dueDate, stageId, JSON.stringify(course), userId, at, at
  );
  return findById(id);
}

export const updateDetails = (id, { name, description, dueDate, moduleId, submoduleId }) => database.run(
  `UPDATE projects SET name = ?, description = ?, due_date = ?, module_id = ?, submodule_id = ?, updated_at = ? WHERE id = ?`,
  name, description, dueDate, moduleId, submoduleId, now(), id
);

// Saves only if nobody else has saved since `revision` was read. Returns whether it did.
export async function saveCourse(id, { course, name, revision }) {
  const { changes } = await database.run(
    `UPDATE projects SET course_json = ?, name = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?`,
    JSON.stringify(course), name, now(), id, revision
  );
  return changes === 1;
}

export const setStage = (id, stageId) => database.run('UPDATE projects SET stage_id = ?, updated_at = ? WHERE id = ?', stageId, now(), id);
export const remove = (id) => database.run('DELETE FROM projects WHERE id = ?', id);
