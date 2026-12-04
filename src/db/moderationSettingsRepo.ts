import { getDb } from "./database";

/**
 * Per-guild moderation settings, persisted in SQLite so they survive restarts
 * and can be managed at runtime (e.g. by a /config command run by an admin).
 *
 * One row per guild. The `log_channel_id` column is the channel that receives
 * moderation reports (kick, ban, timeout, ...). The `moderator_role_ids`
 * column stores a JSON array of role IDs that may run moderation commands
 * in addition to guild owner and members with the Administrator permission.
 */

export interface GuildModerationSettings {
  guildId: string;
  logChannelId: string | null;
  /** Role IDs whitelisted to run moderation commands (in addition to owner/Administrator). */
  moderatorRoleIds: string[];
  updatedAt: string;
}

const TABLE = "guild_moderation_settings";

/** Ensure the table exists. Called from {@link migrate} in database.ts. */
export function migrateModerationSettings(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      guild_id           TEXT PRIMARY KEY,
      log_channel_id     TEXT,
      moderator_role_ids TEXT,
      updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Backfill the moderator_role_ids column for databases created before
  // the schema change (old tables only had guild_id / log_channel_id /
  // updated_at).
  const columns = db
    .prepare(`PRAGMA table_info(${TABLE})`)
    .all() as { name: string }[];
  if (!columns.some((c) => c.name === "moderator_role_ids")) {
    db.exec(`ALTER TABLE ${TABLE} ADD COLUMN moderator_role_ids TEXT`);
  }
}

/** Return all guild settings (for boot-time caching or admin inspection). */
export function getGuildModerationSettings(guildId?: string): GuildModerationSettings[] {
  if (guildId) {
    const row = getDb()
      .prepare(`SELECT guild_id, log_channel_id, moderator_role_ids, updated_at FROM ${TABLE} WHERE guild_id = ?`)
      .get(guildId) as
      | {
          guild_id: string;
          log_channel_id: string | null;
          moderator_role_ids: string | null;
          updated_at: string;
        }
      | undefined;
    if (!row) return [];
    return [decodeRow(row)];
  }
  const rows = getDb()
    .prepare(`SELECT guild_id, log_channel_id, moderator_role_ids, updated_at FROM ${TABLE}`)
    .all() as {
    guild_id: string;
    log_channel_id: string | null;
    moderator_role_ids: string | null;
    updated_at: string;
  }[];
  return rows.map(decodeRow);
}

/** Fetch a single guild's settings. Null when the guild has no row yet. */
export function getGuildModerationSettingsForGuild(
  guildId: string,
): GuildModerationSettings | null {
  const rows = getGuildModerationSettings(guildId);
  return rows.length ? rows[0] : null;
}

/** Insert or update a guild's settings. Returns the stored row. */
export function upsertGuildModerationSettings(input: {
  guildId: string;
  logChannelId?: string | null;
  moderatorRoleIds?: string[];
}): GuildModerationSettings {
  const existing = getGuildModerationSettingsForGuild(input.guildId);
  const logChannelId = input.logChannelId !== undefined ? input.logChannelId : existing?.logChannelId ?? null;
  const moderatorRoleIds =
    input.moderatorRoleIds !== undefined
      ? input.moderatorRoleIds
      : existing?.moderatorRoleIds ?? [];
  getDb()
    .prepare(`
      INSERT INTO ${TABLE} (guild_id, log_channel_id, moderator_role_ids, updated_at)
      VALUES (@guild_id, @log_channel_id, @moderator_role_ids, datetime('now'))
      ON CONFLICT(guild_id) DO UPDATE SET
        log_channel_id     = excluded.log_channel_id,
        moderator_role_ids = excluded.moderator_role_ids,
        updated_at         = datetime('now')
    `)
    .run({
      guild_id: input.guildId,
      log_channel_id: logChannelId,
      moderator_role_ids: JSON.stringify(moderatorRoleIds),
    });
  const stored = getGuildModerationSettingsForGuild(input.guildId);
  if (!stored) throw new Error(`Failed to upsert guild ${input.guildId} moderation settings`);
  return stored;
}

/** Remove a guild's settings row (e.g. when the bot leaves the guild). */
export function deleteGuildModerationSettings(guildId: string): void {
  getDb().prepare(`DELETE FROM ${TABLE} WHERE guild_id = ?`).run(guildId);
}

function decodeRow(row: {
  guild_id: string;
  log_channel_id: string | null;
  moderator_role_ids: string | null;
  updated_at: string;
}): GuildModerationSettings {
  let moderatorRoleIds: string[] = [];
  if (row.moderator_role_ids) {
    try {
      const parsed = JSON.parse(row.moderator_role_ids);
      if (Array.isArray(parsed)) moderatorRoleIds = parsed.filter((x): x is string => typeof x === "string");
    } catch {
      // Ignore malformed JSON; treat as empty list.
    }
  }
  return {
    guildId: row.guild_id,
    logChannelId: row.log_channel_id,
    moderatorRoleIds,
    updatedAt: row.updated_at,
  };
}
