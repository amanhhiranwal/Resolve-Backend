// Table: project_members. Who works on which project.
import { database } from '../../database/index.js';

const MEMBERS = 'SELECT m.project_id, u.id, u.name, u.role FROM project_members m JOIN users u ON u.id = m.user_id';

export const findAll = () => database.all(MEMBERS);
export const findByProject = (projectId) => database.all(`${MEMBERS} WHERE m.project_id = ? ORDER BY LOWER(u.name)`, projectId);

export async function isMember(projectId, userId) {
  return !!(await database.get('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?', projectId, userId));
}

export const add = (projectId, userId) => database.run('INSERT INTO project_members (project_id, user_id) VALUES (?,?) ON CONFLICT DO NOTHING', projectId, userId);
export const remove = (projectId, userId) => database.run('DELETE FROM project_members WHERE project_id = ? AND user_id = ?', projectId, userId);
