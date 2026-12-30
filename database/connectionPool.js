// A pool of SQLite connections, opened once when the server starts and shared by everyone.
//
// Each connection lives in its own thread, so a slow query never holds up other people.
// SQLite allows many readers but one writer at a time, so the pool keeps:
//   - several reading connections: a query goes to the least busy one
//   - one writing connection: changes wait their turn
//
//   await database.get(sql, ...values)     the first row, or undefined
//   await database.all(sql, ...values)     every row
//   await database.run(sql, ...values)     makes a change; returns { changes }
//   await database.transaction(async () => { ... })
//
// Everything a transaction does is saved together, or not at all if it throws. Models don't
// need to know they are inside one: the pool sends their queries to the right connection.
import { AsyncLocalStorage } from 'node:async_hooks';
import { Worker } from 'node:worker_threads';

const WORKER_FILE = new URL('./connectionWorker.js', import.meta.url);

class Connection {
  constructor(file, { readOnly }) {
    this.waiting = new Map(); // question number -> the promise to settle
    this.nextNumber = 1;
    this.worker = new Worker(WORKER_FILE, { workerData: { file, readOnly } });
    this.worker.on('message', ({ number, result, error }) => {
      const question = this.waiting.get(number);
      if (!question) return; // not an answer: `node --watch` sends notes of its own this way
      this.waiting.delete(number);
      const { resolve, reject } = question;
      if (error) reject(Object.assign(new Error(error.message), { code: error.code }));
      else resolve(result);
    });
    // A connection should never stop by itself. If one does, the server can't be trusted to
    // save anything, so it stops with the reason instead of leaving people waiting.
    this.worker.on('error', (error) => { throw error; });
  }

  get queueLength() { return this.waiting.size; }

  send(action, sql, values) {
    const number = this.nextNumber++;
    return new Promise((resolve, reject) => {
      this.waiting.set(number, { resolve, reject });
      this.worker.postMessage({ number, action, sql, values });
    });
  }

  async close() {
    await this.send('close');
    await this.worker.terminate();
  }
}

export class ConnectionPool {
  constructor({ file, readers }) {
    this.writer = new Connection(file, { readOnly: false });
    this.readers = Array.from({ length: readers }, () => new Connection(file, { readOnly: true }));
    this.lastWrite = Promise.resolve();            // the end of the queue of changes
    this.openTransaction = new AsyncLocalStorage(); // set while inside transaction()
  }

  get(sql, ...values) { return this.connectionForReading().send('get', sql, values); }
  all(sql, ...values) { return this.connectionForReading().send('all', sql, values); }

  run(sql, ...values) {
    const change = () => this.writer.send('run', sql, values);
    return this.openTransaction.getStore() ? change() : this.takeTurnToWrite(change);
  }

  transaction(work) {
    if (this.openTransaction.getStore()) return work(); // already in one: join it
    return this.takeTurnToWrite(() => this.openTransaction.run(true, async () => {
      await this.writer.send('run', 'BEGIN IMMEDIATE', []);
      try {
        const result = await work();
        await this.writer.send('run', 'COMMIT', []);
        return result;
      } catch (error) {
        await this.writer.send('run', 'ROLLBACK', []);
        throw error;
      }
    }));
  }

  async close() {
    await this.lastWrite;
    await Promise.all([this.writer, ...this.readers].map((connection) => connection.close()));
  }

  // Inside a transaction, reads must see its unsaved changes, so they use the writer too.
  connectionForReading() {
    if (this.openTransaction.getStore()) return this.writer;
    return this.readers.reduce((best, reader) => (reader.queueLength < best.queueLength ? reader : best));
  }

  takeTurnToWrite(work) {
    const result = this.lastWrite.then(work);
    this.lastWrite = result.catch(() => {}); // one failed change must not stop the next
    return result;
  }
}
