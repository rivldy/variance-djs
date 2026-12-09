import path from "node:path";
import Database, { type Database as Db } from "better-sqlite3";
import { logger } from "../utils/logger";
import { migrateModerationSettings } from "./moderationSettingsRepo";

/**
 * Persistent storage for moderation records (and anything else the bot needs
 * to remember across restarts).
 *
 * Uses better-sqlite3 (synchronous, embedded, zero-ops) pointed at a local
 * file so no external database service is required.
 */
const DB_PATH = process.env.VAR_DB_PATH ?? path.join(process.cwd(), "variance.db");

let db: Db;

/**
 * Open the database connection (idempotent) and ensure the schema exists.
 * Call once at startup before any repository is used.
 */
export function initDb(): Db {
  if (db) return db;
  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate();
  logger.info("SQLite ready", { path: DB_PATH });
  return db;
}

function migrate(): void {
  db!.exec(`
    CREATE TABLE IF NOT EXISTS moderation_records (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      action        TEXT    NOT NULL,
      guild_id      TEXT,
      actor_id      TEXT,
      actor_name    TEXT,
      target_id     TEXT,
      target_name   TEXT,
      reason        TEXT,
      data          TEXT,              -- JSON: action-specific fields
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_records_action   ON moderation_records(action);
    CREATE INDEX IF NOT EXISTS idx_records_target   ON moderation_records(target_id);
    CREATE INDEX IF NOT EXISTS idx_records_guild    ON moderation_records(guild_id);
    CREATE INDEX IF NOT EXISTS idx_records_created  ON moderation_records(created_at);
  `);
  migrateModerationSettings();
}

export function getDb(): Db {
  if (!db) throw new Error("Database not initialised — call initDb() first.");
  return db;
}

export function closeDb(): void {
  if (db) {
    try {
      db.close();
    } catch {
      // Connection already closed (e.g. double-shutdown); ignore.
    }
    db = undefined as unknown as Db;
  }
}
