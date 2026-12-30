// Table: users. Passwords arrive here already hashed (see services/auth/passwordService.js).
import crypto from 'node:crypto';
import { database } from '../../database/index.js';

const normalEmail = (email) => String(email).trim().toLowerCase();

export const findAll = () => database.all('SELECT * FROM users ORDER BY name COLLATE NOCASE');
export const findById = (id) => database.get('SELECT * FROM users WHERE id = ?', id);
export const findByEmail = (email) => database.get('SELECT * FROM users WHERE email = ?', normalEmail(email));

export const findByRole = (role) => database.all('SELECT * FROM users WHERE role = ? ORDER BY name COLLATE NOCASE', role);

export async function count() {
  const row = await database.get('SELECT COUNT(*) AS total FROM users');
  return row.total;
}

export async function create({ email, name, passwordHash, role, mustChangePassword = false }) {
  const id = crypto.randomUUID();
  await database.run(
    `INSERT INTO users (id, email, name, pass_hash, role, must_change_password, created_at) VALUES (?,?,?,?,?,?,?)`,
    id, normalEmail(email), name, passwordHash, role, Number(mustChangePassword), new Date().toISOString()
  );
  return findById(id);
}

// Leaves out what isn't given: updating only the name keeps the role.
export async function update(id, { name, role }) {
  await database.run('UPDATE users SET name = COALESCE(?, name), role = COALESCE(?, role) WHERE id = ?', name ?? null, role ?? null, id);
  return findById(id);
}

export const setPassword = (id, passwordHash, { mustChange }) =>
  database.run('UPDATE users SET pass_hash = ?, must_change_password = ? WHERE id = ?', passwordHash, Number(mustChange), id);

export const requirePasswordChange = (id) => database.run('UPDATE users SET must_change_password = 1 WHERE id = ?', id);

export const remove = (id) => database.run('DELETE FROM users WHERE id = ?', id);

// What may be sent to the browser: never the password hash.
export const publicFields = (user) => ({
  id: user.id, email: user.email, name: user.name, role: user.role,
  createdAt: user.created_at, mustChangePassword: !!user.must_change_password
});
export const choiceFields = ({ id, name, role }) => ({ id, name, role });
