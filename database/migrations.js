// SQLite: creates the database's tables, and upgrades older ones. Runs once, when the server starts,
// before the connection pool is opened. postgresMigrations.js does the same for PostgreSQL: a
// change to the tables goes into both.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { copyDatabase } from '../services/backup/backupService.js';
import { STANDARD_WORKFLOW } from '../services/workflow/workflowService.js';

const hasColumn = (db, table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);

// Each entry upgrades the database by one version. Never edit one that has shipped: add another.
const MIGRATIONS = [
  function createTables(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        pass_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS modules (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, created_by TEXT, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS submodules (
        id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        name TEXT NOT NULL, description TEXT, created_by TEXT, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        submodule_id TEXT REFERENCES submodules(id) ON DELETE SET NULL,
        name TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'draft', course_json TEXT NOT NULL,
        created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS project_members (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (project_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS activity (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT, type TEXT NOT NULL, message TEXT, from_status TEXT, to_status TEXT, created_at TEXT NOT NULL
      );`);
    if (!hasColumn(db, 'modules', 'color')) db.exec('ALTER TABLE modules ADD COLUMN color TEXT');
  },

  // The fixed draft / in review / approved / published statuses become steps of an editable workflow.
  function editableWorkflow(db) {
    db.exec(`
      CREATE TABLE workflow (
        id INTEGER PRIMARY KEY CHECK (id = 1), graph_json TEXT NOT NULL, version INTEGER NOT NULL,
        updated_by TEXT, updated_at TEXT NOT NULL
      );
      ALTER TABLE projects RENAME COLUMN status TO stage_id;
      ALTER TABLE projects ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE projects ADD COLUMN due_date TEXT;
      ALTER TABLE activity RENAME COLUMN from_status TO from_stage;
      ALTER TABLE activity RENAME COLUMN to_status TO to_stage;
      ALTER TABLE activity ADD COLUMN from_label TEXT;
      ALTER TABLE activity ADD COLUMN to_label TEXT;
      ALTER TABLE activity ADD COLUMN direction TEXT;
      CREATE INDEX activity_by_project ON activity (project_id, created_at);
      CREATE INDEX projects_by_stage ON projects (stage_id);`);
    db.prepare('INSERT INTO workflow (id, graph_json, version, updated_at) VALUES (1, ?, 1, ?)')
      .run(JSON.stringify(STANDARD_WORKFLOW), new Date().toISOString());

    // Old status -> [its name in the history, the step it matches now].
    const OLD = {
      draft: ['Draft', 'build'], in_review: ['In review', 'final_check'],
      approved: ['Approved', 'done'], published: ['Published', 'done']
    };
    db.exec(`UPDATE activity SET direction = CASE
      WHEN to_stage = 'draft' OR (from_stage = 'published' AND to_stage = 'approved') THEN 'back' ELSE 'forward' END
      WHERE type = 'status'`);
    for (const [status, [label, stage]] of Object.entries(OLD)) {
      db.prepare('UPDATE activity SET from_label = ?, from_stage = ? WHERE from_stage = ?').run(label, stage, status);
      db.prepare('UPDATE activity SET to_label = ?, to_stage = ? WHERE to_stage = ?').run(label, stage, status);
      db.prepare('UPDATE projects SET stage_id = ? WHERE stage_id = ?').run(stage, status);
    }
  },

  // Sessions are stored as hashes, so a copy of the database can't be used to sign in.
  function saferSignIn(db) {
    db.exec(`
      DROP TABLE IF EXISTS sessions;
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL
      );
      ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;`);
  },

  // Blocks people save to use again in other courses.
  function savedBlocks(db) {
    db.exec(`
      CREATE TABLE saved_blocks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, block_json TEXT NOT NULL,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL
      );`);
  }
];

export function runMigrations(file, backupDir = path.join(path.dirname(file), 'backups')) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  fs.chmodSync(file, 0o600); // readable by this user only
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;'); // WAL lets people read while someone saves
  try {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > MIGRATIONS.length) throw new Error('This database was made by a newer version of rise-lite. Install that version, or restore an older backup.');
    if (version < MIGRATIONS.length) upgrade(db, version, backupDir);
  } finally {
    db.close();
  }
}

function upgrade(db, version, backupDir) {
  const hasData = !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'users'").get();
  if (hasData) {
    const copy = copyDatabase(db, backupDir, `before-version-${MIGRATIONS.length}-${Date.now()}.db`);
    console.log(`  Upgrading the database. A copy of it as it was: ${copy}`);
  }
  for (let next = version; next < MIGRATIONS.length; next++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      MIGRATIONS[next](db);
      db.exec(`PRAGMA user_version = ${next + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
