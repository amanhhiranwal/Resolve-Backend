// Table: activity. The history of each project. Reports are worked out from it, so entries
// are only ever added.
//   type 'status': a move between steps, with `direction` 'forward', 'back' or 'moved'
//   (the workflow itself was changed). Other types: 'created', 'comment', 'exported', and
//   'assigned': the person was given the project automatically, for the step in `message`.
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

const WITH_PERSON = 'SELECT a.*, u.name AS user_name FROM activity a LEFT JOIN users u ON u.id = a.user_id';

export const findLatest = (projectId, limit = 100) =>
  database.all(`${WITH_PERSON} WHERE a.project_id = ? ORDER BY a.created_at DESC, a.rowid DESC LIMIT ?`, projectId, limit);

// Oldest first, for replaying what happened.
export const findAllMoves = () => database.all(`${WITH_PERSON} WHERE a.type IN ('status', 'created') ORDER BY a.created_at, a.rowid`);

// Map of person id -> when they were last given a project automatically.
export async function lastAssignments() {
  const rows = await database.all("SELECT user_id, MAX(created_at) AS at FROM activity WHERE type = 'assigned' GROUP BY user_id");
  return new Map(rows.map((row) => [row.user_id, row.at]));
}

// The history of many projects as one list, newest first. Every word of `search` has to appear
// somewhere in an entry. `visibleTo` limits it to the projects of one person.
//   kind: 'forward', 'back' or 'moved' for moves, otherwise the type
export async function search({ visibleTo, search = '', kind, personId, from, to, limit, offset }) {
  const where = [];
  const values = [];
  const only = (condition, ...params) => { where.push(condition); values.push(...params); };
  if (visibleTo) only('a.project_id IN (SELECT project_id FROM project_members WHERE user_id = ?)', visibleTo);
  if (kind) only("CASE a.type WHEN 'status' THEN a.direction ELSE a.type END = ?", kind);
  if (personId) only('a.user_id = ?', personId);
  if (from) only('a.created_at >= ?', from);
  if (to) only('a.created_at < ?', to);
  for (const word of search.split(/\s+/).filter(Boolean).slice(0, 10)) {
    only(`LOWER(p.name || ' ' || m.name || ' ' || COALESCE(u.name, '') || ' ' || COALESCE(a.message, '') || ' ' ||
      COALESCE(a.from_label, '') || ' ' || COALESCE(a.to_label, '')) LIKE LOWER(?) ESCAPE '\\'`, `%${word.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const source = `FROM activity a JOIN projects p ON p.id = a.project_id JOIN modules m ON m.id = p.module_id
    LEFT JOIN users u ON u.id = a.user_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
  const [{ total }, entries] = await Promise.all([
    database.get(`SELECT COUNT(*) AS total ${source}`, ...values),
    database.all(`SELECT a.*, u.name AS user_name, u.role AS user_role, p.name AS project_name, m.name AS module_name ${source}
      ORDER BY a.created_at DESC, a.rowid DESC LIMIT ? OFFSET ?`, ...values, limit, offset)
  ]);
  return { total, entries };
}

export const add = ({ projectId, userId, type, message, at }) => database.run(
  'INSERT INTO activity (id, project_id, user_id, type, message, created_at) VALUES (?,?,?,?,?,?)',
  crypto.randomUUID(), projectId, userId, type, message || null, at || new Date().toISOString()
);

export const addMove = ({ projectId, userId, from, to, direction, message, at }) => database.run(
  `INSERT INTO activity
    (id, project_id, user_id, type, message, from_stage, to_stage, from_label, to_label, direction, created_at)
    VALUES (?,?,?,'status',?,?,?,?,?,?,?)`,
  crypto.randomUUID(), projectId, userId, message || null, from.id, to.id, from.name, to.name, direction, at || new Date().toISOString()
);
