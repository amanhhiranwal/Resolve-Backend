// PostgreSQL: creates the tables, and upgrades older ones. Runs once, when the server starts.
// migrations.js does the same for SQLite: a change to the tables goes into both.
//
// `rowid` is the order rows were added in. SQLite has it by itself.
import { STANDARD_WORKFLOW } from '../services/workflow/workflowService.js';

const ORDER = 'rowid BIGINT GENERATED ALWAYS AS IDENTITY';

// Each entry upgrades the database by one version. Never edit one that has shipped: add another.
const MIGRATIONS = [
  async function createTables(db) {
    for (const table of [
      `users (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass_hash TEXT NOT NULL,
        role TEXT NOT NULL, created_at TEXT NOT NULL, must_change_password INTEGER NOT NULL DEFAULT 0
      )`,
      `sessions (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL
      )`,
      `modules (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, color TEXT, created_by TEXT, created_at TEXT NOT NULL
      )`,
      `submodules (
        id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        name TEXT NOT NULL, description TEXT, created_by TEXT, created_at TEXT NOT NULL
      )`,
      `projects (
        id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        submodule_id TEXT REFERENCES submodules(id) ON DELETE SET NULL,
        name TEXT NOT NULL, description TEXT, stage_id TEXT NOT NULL, course_json TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1, due_date TEXT,
        created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ${ORDER}
      )`,
      `project_members (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (project_id, user_id)
      )`,
      `activity (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT, type TEXT NOT NULL, message TEXT, from_stage TEXT, to_stage TEXT,
        from_label TEXT, to_label TEXT, direction TEXT, created_at TEXT NOT NULL, ${ORDER}
      )`,
      `workflow (
        id INTEGER PRIMARY KEY CHECK (id = 1), graph_json TEXT NOT NULL, version INTEGER NOT NULL,
        updated_by TEXT, updated_at TEXT NOT NULL
      )`,
      `saved_blocks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, block_json TEXT NOT NULL,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL
      )`
    ]) await db.run(`CREATE TABLE ${table}`);
    await db.run('CREATE INDEX activity_by_project ON activity (project_id, created_at)');
    await db.run('CREATE INDEX projects_by_stage ON projects (stage_id)');
    await db.run('CREATE INDEX members_by_user ON project_members (user_id)');
    await db.run('INSERT INTO workflow (id, graph_json, version, updated_at) VALUES (1, ?, 1, ?)', JSON.stringify(STANDARD_WORKFLOW), new Date().toISOString());
  }
];

// All of it is saved together, or nothing if a step fails: PostgreSQL can undo changes to tables.
export const runPostgresMigrations = (database) => database.transaction(async () => {
  await database.run('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
  const version = (await database.get('SELECT version FROM schema_version'))?.version ?? 0;
  if (version > MIGRATIONS.length) throw new Error('This database was made by a newer version of rise-lite. Install that version, or restore an older backup.');
  if (version === MIGRATIONS.length) return;
  for (const upgrade of MIGRATIONS.slice(version)) await upgrade(database);
  await database.run('DELETE FROM schema_version');
  await database.run('INSERT INTO schema_version (version) VALUES (?)', MIGRATIONS.length);
});
