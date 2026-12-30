// Table: modules.
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

export const findAll = () => database.all('SELECT * FROM modules ORDER BY created_at, id');
export const findById = (id) => database.get('SELECT * FROM modules WHERE id = ?', id);

export async function create({ name, color, userId }) {
  const id = crypto.randomUUID();
  await database.run(
    'INSERT INTO modules (id, name, description, color, created_by, created_at) VALUES (?,?,?,?,?,?)',
    id, name, '', color || null, userId, new Date().toISOString()
  );
  return findById(id);
}

export async function update(id, { name, color }) {
  const current = await findById(id);
  await database.run('UPDATE modules SET name = ?, color = ? WHERE id = ?', name ?? current.name, color === undefined ? current.color : color || null, id);
  return findById(id);
}

// Its sub-modules and projects are deleted with it.
export const remove = (id) => database.run('DELETE FROM modules WHERE id = ?', id);
