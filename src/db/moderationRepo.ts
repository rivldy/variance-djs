import { getDb } from "./database";
import { logger } from "../utils/logger";

export type ModAction =
  | "kick"
  | "ban"
  | "unban"
  | "timeout"
  | "untimeout"
  | "purge"
  | "automod";

export interface ModerationRecordInput {
  action: ModAction;
  guildId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  targetId?: string | null;
  targetName?: string | null;
  reason?: string | null;
  /** Action-specific payload (e.g. purge count, ban deleteSeconds). Stored as JSON. */
  data?: Record<string, unknown>;
}

export interface ModerationRecord extends ModerationRecordInput {
  id: number;
  createdAt: string;
  /** Decoded JSON payload. */
  parsedData: Record<string, unknown>;
}

const INSERT_SQL = `
  INSERT INTO moderation_records
    (action, guild_id, actor_id, actor_name, target_id, target_name, reason, data)
  VALUES
    (@action, @guild_id, @actor_id, @actor_name, @target_id, @target_name, @reason, @data)
`;

/** Insert a moderation record. Returns the new row id. */
export function addModerationRecord(input: ModerationRecordInput): number {
  const stmt = getDb().prepare(INSERT_SQL);
  const info = stmt.run({
    action: input.action,
    guild_id: input.guildId ?? null,
    actor_id: input.actorId ?? null,
    actor_name: input.actorName ?? null,
    target_id: input.targetId ?? null,
    target_name: input.targetName ?? null,
    reason: input.reason ?? null,
    data: input.data ? JSON.stringify(input.data) : null,
  });
  return Number(info.lastInsertRowid);
}

function decodeRow(row: Record<string, unknown>): ModerationRecord {
  let parsedData: Record<string, unknown> = {};
  if (row.data) {
    try {
      parsedData = JSON.parse(row.data as string);
    } catch (err) {
      logger.warn("Failed to parse moderation record data JSON", {
        id: row.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return {
    id: row.id as number,
    action: row.action as ModAction,
    guildId: row.guild_id as string | null,
    actorId: row.actor_id as string | null,
    actorName: row.actor_name as string | null,
    targetId: row.target_id as string | null,
    targetName: row.target_name as string | null,
    reason: row.reason as string | null,
    data: parsedData as Record<string, unknown> | undefined,
    createdAt: row.created_at as string,
    parsedData,
  };
}

const SELECT_ALL_COLS = `
  SELECT id, action, guild_id, actor_id, actor_name,
         target_id, target_name, reason, data, created_at
  FROM moderation_records
`;

/** Fetch a single record by id (null when not found). */
export function getModerationRecord(id: number): ModerationRecord | null {
  const row = getDb().prepare(`${SELECT_ALL_COLS} WHERE id = ?`).get(id);
  return row ? decodeRow(row as Record<string, unknown>) : null;
}

export interface RecordQuery {
  action?: ModAction;
  guildId?: string;
  targetId?: string;
  limit?: number;
  /** Oldest first. Default false (newest first). */
  ascending?: boolean;
}

/** Query records with optional filters. Newest first by default. */
export function queryModerationRecords(q: RecordQuery = {}): ModerationRecord[] {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (q.action) {
    clauses.push("action = @action");
    params.action = q.action;
  }
  if (q.guildId) {
    clauses.push("guild_id = @guild_id");
    params.guild_id = q.guildId;
  }
  if (q.targetId) {
    clauses.push("target_id = @target_id");
    params.target_id = q.targetId;
  }
  const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
  const order = q.ascending ? "ASC" : "DESC";
  const limit = q.limit ?? 100;
  const sql = `${SELECT_ALL_COLS}${where} ORDER BY created_at ${order}, id ${order} LIMIT ${limit}`;
  const rows = getDb().prepare(sql).all(params);
  return rows.map((r) => decodeRow(r as Record<string, unknown>));
}

/** Count records, optionally filtered. */
export function countModerationRecords(q: Pick<RecordQuery, "action" | "guildId" | "targetId"> = {}): number {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (q.action) {
    clauses.push("action = @action");
    params.action = q.action;
  }
  if (q.guildId) {
    clauses.push("guild_id = @guild_id");
    params.guild_id = q.guildId;
  }
  if (q.targetId) {
    clauses.push("target_id = @target_id");
    params.target_id = q.targetId;
  }
  const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
  const row = getDb().prepare(`SELECT COUNT(*) AS n FROM moderation_records${where}`).get(params) as { n: number };
  return row.n;
}

/** All-time total number of moderation records. */
export function totalModerationRecords(): number {
  return countModerationRecords();
}
