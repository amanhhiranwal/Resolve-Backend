// PostgreSQL behind the same calls as connectionPool.js: get, all, run, transaction and close.
//
// Changes wait their turn here too, one at a time. Rules such as "there is always a Super Admin"
// and "the person with the least work gets it" read first and then write, and rely on nobody
// writing in between. So only one server may use the database at a time.
import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';

const COUNT = 20; // PostgreSQL's type for COUNT(*), which arrives as text unless told otherwise
pg.types.setTypeParser(COUNT, Number);

export class PostgresPool {
  constructor({ connections, ...settings }) {
    this.pool = new pg.Pool({
      ...settings, max: connections, application_name: 'rise-lite',
      connectionTimeoutMillis: 5000, statement_timeout: 30_000
    });
    // An idle connection that breaks, for example when PostgreSQL restarts, is replaced by itself.
    this.pool.on('error', (error) => console.error('A database connection was lost:', error.message));
    this.lastWrite = Promise.resolve();
    this.openTransaction = new AsyncLocalStorage(); // { client, last } while inside transaction()
  }

  async get(sql, ...values) { return (await this.query(sql, values)).rows[0]; }
  async all(sql, ...values) { return (await this.query(sql, values)).rows; }

  async run(sql, ...values) {
    const change = () => this.query(sql, values);
    const { rowCount } = await (this.openTransaction.getStore() ? change() : this.takeTurnToWrite(change));
    return { changes: rowCount };
  }

  transaction(work) {
    if (this.openTransaction.getStore()) return work(); // already in one: join it
    return this.takeTurnToWrite(async () => {
      const client = await this.pool.connect();
      let broken;
      try {
        await client.query('BEGIN');
        const result = await this.openTransaction.run({ client, last: Promise.resolve() }, work);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((failure) => { broken = failure; });
        throw error;
      } finally {
        client.release(broken); // a broken connection is thrown away
      }
    });
  }

  async close() {
    await this.lastWrite;
    await this.pool.end();
  }

  query(sql, values) {
    const text = numbered(sql);
    const transaction = this.openTransaction.getStore();
    if (!transaction) return this.pool.query(text, values);
    // One connection answers one question at a time.
    const answer = transaction.last.then(() => transaction.client.query(text, values));
    transaction.last = answer.catch(() => {});
    return answer;
  }

  takeTurnToWrite(work) {
    const result = this.lastWrite.then(work);
    this.lastWrite = result.catch(() => {}); // one failed change must not stop the next
    return result;
  }
}

// The models write `?` for a value, and PostgreSQL wants $1, $2... A ? inside '...' is just text.
const known = new Map();
export function numbered(sql) {
  if (!known.has(sql)) {
    let next = 0;
    known.set(sql, sql.replace(/'[^']*'|\?/g, (part) => (part === '?' ? `$${++next}` : part)));
  }
  return known.get(sql);
}
