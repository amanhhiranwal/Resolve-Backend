// Table: submodules.
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

export const findAll = () => database.all('SELECT * FROM submodules ORDER BY created_at, id');
export const findById = (id) => database.get('SELECT * FROM submodules WHERE id = ?', id);

export async function create({ moduleId, name, userId }) {
  const id = crypto.randomUUID();
  await database.run(
    'INSERT INTO submodules (id, module_id, name, description, created_by, created_at) VALUES (?,?,?,?,?,?)',
    id, moduleId, name, '', userId, new Date().toISOString()
  );
  return findById(id);
}

export async function rename(id, name) {
  await database.run('UPDATE submodules SET name = ? WHERE id = ?', name, id);
  return findById(id);
}

// Its projects move up to the module.
export const remove = (id) => database.run('DELETE FROM submodules WHERE id = ?', id);
