// One database connection, running in its own thread. See connectionPool.js.
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';

const connection = new DatabaseSync(workerData.file);
connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
if (workerData.readOnly) connection.exec('PRAGMA query_only = ON;');

// Preparing a query takes time, so each one is prepared once and kept.
const prepared = new Map();
function prepare(sql) {
  if (!prepared.has(sql)) prepared.set(sql, connection.prepare(sql));
  return prepared.get(sql);
}

const actions = {
  get: (sql, values) => prepare(sql).get(...values),
  all: (sql, values) => prepare(sql).all(...values),
  run: (sql, values) => ({ changes: prepare(sql).run(...values).changes }),
  close: () => connection.close()
};

parentPort.on('message', ({ number, action, sql, values }) => {
  try {
    parentPort.postMessage({ number, result: actions[action](sql, values) });
  } catch (error) {
    parentPort.postMessage({ number, error: { message: error.message, code: error.code } });
  }
});
