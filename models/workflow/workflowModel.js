// Table: workflow. It has one row: the workflow every project follows.
import { database } from '../../database/index.js';

// { graph, version }. The version goes up with every change.
export async function read() {
  const row = await database.get('SELECT graph_json, version FROM workflow WHERE id = 1');
  return { graph: JSON.parse(row.graph_json), version: row.version };
}
export const readGraph = async () => (await read()).graph;

export const save = (graph, userId) => database.run(
  'UPDATE workflow SET graph_json = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = 1',
  JSON.stringify(graph), userId, new Date().toISOString()
);
