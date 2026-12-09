import {
  ChannelType,
  Guild,
  type BaseGuildTextChannel,
  type GuildMember,
  PermissionsBitField,
} from "discord.js";
import { getModerationSettings } from "../config/automod";
import {
  getGuildModerationSettingsForGuild,
  upsertGuildModerationSettings,
} from "../db/moderationSettingsRepo";

/**
 * Per-guild moderation settings, persisted in SQLite so admins can point the
 * bot at their own log channel at runtime — no restart, no env-var edit.
 *
 * Priority chain when resolving the log channel:
 *   1. DB row (set via /modlog command by an admin)
 *   2. `MOD_LOG_CHANNEL_ID` env (global override)
 */

/** True when only the guild owner / Administrator / Admin role may act. */
const Admin = PermissionsBitField.Flags.Administrator;

/**
 * Whether a member is allowed to configure moderation settings.
 * Mirrors {@link canModerate} from `utils/moderation.ts` but is scoped
 * to the "admin" subset (owner, admin, or the configured admin role).
 */
export function canConfigureModeration(guild: Guild, member: GuildMember): boolean {
  if (member.id === guild.ownerId) return true;
  if (member.permissions.has(Admin)) return true;
  const { adminRoleId } = getModerationSettings(guild);
  if (adminRoleId && member.roles.cache.has(adminRoleId)) return true;
  return false;
}

/**
 * Persist a new log channel for a guild. Returns the stored row.
 * The `moderatorRoleIds` whitelist is left untouched.
 */
export function setGuildLogChannel(guildId: string, logChannelId: string | null) {
  return upsertGuildModerationSettings({ guildId, logChannelId });
}

/**
 * Read the current DB-stored log channel for a guild. Returns null when
 * the guild has no row yet (i.e. `/modlog set` has never been run).
 */
export function getGuildLogChannel(guildId: string): string | null {
  return getGuildModerationSettingsForGuild(guildId)?.logChannelId ?? null;
}

/**
 * Read the current DB-stored moderator role whitelist for a guild.
 * Returns an empty array when the guild has no row or no roles configured.
 */
export function getGuildModeratorRoleIds(guildId: string): string[] {
  return getGuildModerationSettingsForGuild(guildId)?.moderatorRoleIds ?? [];
}

/**
 * Persist a new moderator role whitelist for a guild. Returns the stored
 * row. The log channel is left untouched.
 */
export function setGuildModeratorRoleIds(guildId: string, roleIds: string[]) {
  return upsertGuildModerationSettings({ guildId, moderatorRoleIds: roleIds });
}

/**
 * Validate that a candidate channel is a usable guild text channel
 * (not voice, category, forum, or DM). The `setChannelType(GuildText)`
 * filter on the slash option already narrows the picker, but the
 * command handler still re-checks here as a defence in depth.
 */
export function isUsableLogChannel(
  _guild: Guild,
  channel: BaseGuildTextChannel | null | undefined,
): boolean {
  if (!channel) return false;
  if (channel.type !== ChannelType.GuildText) return false;
  return true;
}
