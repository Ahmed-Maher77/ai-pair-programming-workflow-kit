import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATABASE_PATH = './data/issues.db';

/**
 * Opens a SQLite database using Node's built-in node:sqlite module and applies migrations.
 */
export function openDatabase(dbPath?: string): DatabaseSync {
  const targetPath = dbPath ?? process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH;

  if (targetPath !== ':memory:') {
    const dir = path.dirname(path.resolve(targetPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  migrate(db);
  return db;
}

/**
 * Runs idempotent schema migrations on the provided SQLite database.
 */
export function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS issues (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'closed')),
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
      created_at TEXT NOT NULL
    );
  `);
}
