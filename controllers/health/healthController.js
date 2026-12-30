// Answers monitoring: 200 while the server can read its database, 503 if it can't.
import { database } from '../../database/index.js';

export async function check(_req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    await database.get('SELECT 1');
    res.json({ ok: true });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({ ok: false });
  }
}
