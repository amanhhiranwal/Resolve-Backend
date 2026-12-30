// The app's one database connection pool. Node runs this file once, the first time it is
// imported, so every model shares the same pool:
//
//   import { database } from '../../database/index.js';
//   const user = await database.get('SELECT * FROM users WHERE id = ?', id);
import { config } from '../config/config.js';
import { ConnectionPool } from './connectionPool.js';
import { runMigrations } from './migrations.js';

runMigrations(config.database.file, config.database.backupDir);

export const database = new ConnectionPool(config.database);
