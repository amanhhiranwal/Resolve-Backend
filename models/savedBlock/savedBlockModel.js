// Table: saved_blocks. Blocks saved from a course so that everyone can use them again.
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

const WITH_PERSON = 'SELECT s.*, u.name AS user_name FROM saved_blocks s LEFT JOIN users u ON u.id = s.created_by';

export const findAll = () => database.all(`${WITH_PERSON} ORDER BY s.created_at DESC`);
export const findById = (id) => database.get(`${WITH_PERSON} WHERE s.id = ?`, id);

export async function create({ name, block, userId }) {
  const id = crypto.randomUUID();
  await database.run(
    'INSERT INTO saved_blocks (id, name, block_json, created_by, created_at) VALUES (?,?,?,?,?)',
    id, name, JSON.stringify(block), userId, new Date().toISOString()
  );
  return findById(id);
}

export const remove = (id) => database.run('DELETE FROM saved_blocks WHERE id = ?', id);
