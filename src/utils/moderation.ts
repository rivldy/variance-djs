import {
  EmbedBuilder,
  Guild,
  GuildMember,
  GuildTextBasedChannel,
  MessageFlags,
  PermissionsBitField,
  type Snowflake,
  type ChatInputCommandInteraction,
} from "discord.js";
import { getModerationSettings } from "../config/automod";
import {
  getGuildModerationSettingsForGuild,
} from "../db/moderationSettingsRepo";
import { logger } from "./logger";
import { addModerationRecord, type ModerationRecordInput } from "../db/moderationRepo";
import { getGuildModeratorRoleIds } from "./moderationSettings";
import { PRIMARY, accentFor } from "./theme";

// ── Shared reply embeds (purple accent theme) ──────────────────────────────

/**
 * Build a compact embed for a command's user-facing reply.
 *
 * `title`   — short headline, e.g. "Member Kicked"
 * `detail`  — multi-line description body
 * `color`   — accent colour; defaults to PRIMARY (purple)
 */
export function replyEmbed(
  title: string,
  detail: string,
  color: number = PRIMARY,
): EmbedBuilder {
  return new EmbedBuilder().setColor(color).setTitle(title).setDescription(detail);
}

/** Compact warning embed (amber). */
export function warnEmbed(title: string, detail: string): EmbedBuilder {
  return new EmbedBuilder().setColor(0xf59e0b).setTitle(title).setDescription(detail);
}

/** Compact error embed (red). */
export function errorEmbed(title: string, detail: string): EmbedBuilder {
  return new EmbedBuilder().setColor(0xef4444).setTitle(title).setDescription(detail);
}

/**
 * Persist a moderation record to SQLite. Best-effort: a DB failure must never
 * block or break the moderation action itself, so any error is caught + logged.
 */
export function recordModeration(input: ModerationRecordInput): void {
  try {
    addModerationRecord(input);
  } catch (err) {
    logger.error("Failed to persist moderation record", {
      action: input.action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const Admin = PermissionsBitField.Flags.Administrator;

/**
 * Base moderation gate: a member passes when ANY of these hold:
 *   1. Guild owner
 *   2. Has the Discord `Administrator` permission
 *   3. Has the Discord moderation flag relevant to the command
 *      (`KickMembers`, `BanMembers`, `ModerateMembers`, `ManageMessages`)
 *   4. Member of the configured admin role (`ADMIN_ROLE_ID` env)
 *   5. Member of a role in the per-guild DB whitelist
 *      (`moderator_role_ids`, managed via `/modconfig`)
 *
 * Cases 3 and 5 are the two ways a default Discord "Moderator" role — which
 * ships without Administrator — can run moderation commands: either grant
 * the role the moderation flags in the Discord client (case 3), or add the
 * role to the bot's whitelist (case 5). Either is sufficient; no
 * combination of the two is required.
 */
export function canModerate(guild: Guild, member: GuildMember): boolean {
  if (member.id === guild.ownerId) return true;
  const perms = member.permissions;
  if (perms.has(PermissionsBitField.Flags.Administrator)) return true;
  if (
    perms.has(PermissionsBitField.Flags.KickMembers) ||
    perms.has(PermissionsBitField.Flags.BanMembers) ||
    perms.has(PermissionsBitField.Flags.ModerateMembers) ||
    perms.has(PermissionsBitField.Flags.ManageMessages)
  ) {
    return true;
  }
  const { adminRoleId } = getModerationSettings(guild);
  if (adminRoleId && member.roles.cache.has(adminRoleId)) return true;
  const whitelist = getGuildModeratorRoleIds(guild.id);
  if (whitelist.length > 0 && member.roles.cache.some((r) => whitelist.includes(r.id))) {
    return true;
  }
  return false;
}

/**
 * Per-command gate: the member needs the command's native Discord permission,
 * OR to be the owner, hold `ADMIN_ROLE_ID`, or hold a `/modconfig` role.
 * `permissions.has` already lets Administrators through.
 */
export function canUseModCommand(guild: Guild, member: GuildMember, flag: bigint): boolean {
  if (member.id === guild.ownerId) return true;
  if (member.permissions.has(flag)) return true;
  const { adminRoleId } = getModerationSettings(guild);
  if (adminRoleId && member.roles.cache.has(adminRoleId)) return true;
  const whitelist = getGuildModeratorRoleIds(guild.id);
  return member.roles.cache.some((r) => whitelist.includes(r.id));
}

/**
 * Resolve the channel that receives moderation / auto-mod reports.
 * Priority: DB-stored channel (set by admin via /modlog) > global env
 * `MOD_LOG_CHANNEL_ID`. Returns null when nothing is configured.
 *
 * The guild system channel is intentionally NOT used as a fallback: a
 * fresh server with no explicit log setup must be forced to run
 * `/modlog set <channel>` first.
 */
export function resolveLogChannel(guild: Guild): GuildTextBasedChannel | null {
  const db = getGuildModerationSettingsForGuild(guild.id);
  if (db?.logChannelId) {
    const ch = guild.channels.cache.get(db.logChannelId);
    if (ch && ch.isTextBased()) return ch as GuildTextBasedChannel;
  }
  const { logChannelId } = getModerationSettings(guild);
  if (logChannelId) {
    const ch = guild.channels.cache.get(logChannelId);
    if (ch && ch.isTextBased()) return ch as GuildTextBasedChannel;
  }
  const global = process.env.MOD_LOG_CHANNEL_ID;
  if (global) {
    const ch = guild.channels.cache.get(global);
    if (ch && ch.isTextBased()) return ch as GuildTextBasedChannel;
  }
  return null;
}

/**
 * Whether a moderation log channel is effectively configured for this
 * guild. A channel is "configured" when at least one of these holds:
 *   - the DB row has a non-null `log_channel_id` that points to a live
 *     text channel in the guild, or
 *   - `MOD_LOG_CHANNEL_ID` env is set and points to a live text channel.
 *
 * The `modlog` subcommand itself bypasses this gate (it must stay usable
 * even when no channel is configured yet).
 */
export function isModLogConfigured(guild: Guild): boolean {
  const ch = resolveLogChannel(guild);
  logger.debug("isModLogConfigured check", {
    guild: { id: guild.id, name: guild.name },
    dbRow: getGuildModerationSettingsForGuild(guild.id) ?? null,
    envModLog: process.env.MOD_LOG_CHANNEL_ID ?? null,
    resolved: ch ? { id: ch.id, name: ch.name } : null,
  });
  return ch !== null;
}

/** Send a moderation report to the log channel. No-op (with a warn) if none. */
export async function postReport(guild: Guild, embed: EmbedBuilder): Promise<void> {
  const channel = resolveLogChannel(guild);
  if (!channel) {
    logger.warn("No moderation log channel configured; report not posted", {
      guild: { id: guild.id, name: guild.name },
      hint: "Run /modlog set <channel> or set MOD_LOG_CHANNEL_ID.",
    });
    return;
  }
  try {
    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.error("Failed to post moderation report", {
      guild: { id: guild.id, name: guild.name },
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export type ModAction = "kick" | "ban" | "unban" | "timeout" | "untimeout" | "purge" | "automod";

/** Minimal user-shaped object used in reports (tag is optional). */
export interface UserLike {
  id: string;
  username: string;
  tag?: string;
}

/** Build a professional moderation report embed (purple accent theme). */
export function reportEmbed(action: ModAction, actor: UserLike, target: UserLike, reason: string, extra?: string): EmbedBuilder {
  const titles: Record<ModAction, string> = {
    kick:    "Member Kicked",
    ban:     "Member Banned",
    unban:   "Ban Lifted",
    timeout: "Member Timed Out",
    untimeout: "Timeout Removed",
    purge:   "Messages Purged",
    automod: "Auto-Modulation Triggered",
  };
  const embed = new EmbedBuilder()
    .setColor(accentFor(action))
    .setTitle(`Moderation Log — ${titles[action]}`)
    .setDescription(
      [
        `**Moderator:** ${actor.username}${actor.tag ? " (" + actor.tag + ")" : ""}`,
        `**Target:** ${target.username}`,
        `**Reason:** ${reason || "No reason given"}`,
        ...(extra ? [`**Details:** ${extra}`] : []),
      ].join("\n"),
    )
    .setFooter({ text: `Guild • ${new Date().toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}` })
    .setTimestamp();
  return embed;
}

/**
 * DM the user affected by a moderation action.
 *
 * Sends a short, plain message (no embed) so it reads like a notice. Best
 * effort: if the user has DMs disabled or has never DM'd the bot, the send
 * fails and we log it — the moderation action itself is unaffected.
 */
export async function dmNotify(i: ChatInputCommandInteraction, userId: string, text: string): Promise<void> {
  try {
    const user = await i.client.users.fetch(userId);
    await user.send(text);
  } catch (err) {
    logger.warn("Failed to DM user about moderation action", {
      user: userId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Whether a user is the bot itself (never moderate the bot) or the guild owner.
 */
export function isProtectedTarget(member: GuildMember, selfId: Snowflake): boolean {
  return member.id === selfId || member.id === member.guild.ownerId;
}

/** Ephemeral "insufficient permissions" reply used by moderation commands. */
export const PERMISSION_DENIED = {
  embeds: [
    errorEmbed(
      "Permission Denied",
      [
        "You lack the required permission to use this command.",
        "Ask a server administrator to grant you the necessary role or permission.",
      ].join("\n"),
    ),
  ],
  flags: MessageFlags.Ephemeral,
} as const;

/**
 * Ephemeral reply shown when a moderation command is invoked but the guild
 * has no log channel configured yet. The action is NOT performed; the
 * moderator must run `/modlog set <channel>` first (or an admin must set
 * `MOD_LOG_CHANNEL_ID`).
 */
export const MOD_LOG_NOT_CONFIGURED = {
  embeds: [
    warnEmbed(
      "Moderation Log Not Configured",
      [
        "No moderation log channel is configured for this server.",
        "An admin must run `/modlog set <channel>` first, or set the `MOD_LOG_CHANNEL_ID` environment variable.",
        "**No action was taken.**",
      ].join("\n"),
    ),
  ],
  flags: MessageFlags.Ephemeral,
} as const;

/**
 * Highest position of a member's non-default roles.
 * The "@everyone" default role (position 0) is ignored so a member with no
 * assigned roles returns 0 rather than the position of the base role.
 */
export function highestRolePosition(member: GuildMember): number {
  let max = 0;
  for (const role of member.roles.cache.values()) {
    if (role.id === member.guild.id) continue; // @everyone
    if (role.position > max) max = role.position;
  }
  return max;
}

/**
 * Ephemeral reply shown when the invoking moderator's highest role is not
 * strictly above the target's highest role (i.e. they are equal or lower).
 * The action is NOT performed. The bot cannot kick/ban/timeout an admin of
 * equal or higher rank — this is a Discord hard rule, not a soft guard.
 */
export function modTargetTooHigh(target: GuildMember) {
  return {
    embeds: [
      warnEmbed(
        "Cannot Moderate",
        [
          `**Target:** ${target.user.tag ?? target.id}`,
          "Their highest role is equal to or higher than yours.",
          "A moderator must hold a role strictly above the target to act on them.",
        ].join("\n"),
      ),
    ],
  };
}

/** Context returned by {@link requireModeration} once permission is granted. */
export interface ModContext {
  guild: NonNullable<ChatInputCommandInteraction["guild"]>;
  member: GuildMember;
}

/**
 * Resolve the guild + invoking member and enforce the permission gate.
 * Also enforces the log-channel gate: if no moderation log channel is
 * configured for this guild yet, the command bails with
 * {@link MOD_LOG_NOT_CONFIGURED} and returns null so the action is not
 * performed. Returns null (and replies ephemerally) in either case.
 */
export async function requireModeration(
  i: ChatInputCommandInteraction,
): Promise<ModContext | null> {
  if (!i.inGuild() || !i.guild) {
    await i.reply({
      embeds: [errorEmbed("Guild Only", "This command can only be used inside a server.")],
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }
  // Log-channel gate: a guild that has never run /modlog (and has no
  // MOD_LOG_CHANNEL_ID env) cannot use moderation
  // commands. This is what makes "admin wajib set channel mod log" true.
  if (!isModLogConfigured(i.guild)) {
    logger.info("Moderation command blocked: no mod log configured", {
      command: i.commandName,
      guild: { id: i.guild.id, name: i.guild.name },
    });
    await i.reply(MOD_LOG_NOT_CONFIGURED);
    return null;
  }
  const member = i.member as GuildMember | null;
  if (member && !canModerate(i.guild, member)) {
    await i.reply(PERMISSION_DENIED);
    return null;
  }
  if (!member) {
    // In a guild, `i.member` should resolve for a cached user; fetch to be safe.
    const fetched = await i.guild.members.fetch(i.user.id).catch(() => null);
    if (fetched && !canModerate(i.guild, fetched)) {
      await i.reply(PERMISSION_DENIED);
      return null;
    }
    return null;
  }
  return { guild: i.guild, member };
}

/**
 * Resolve the target user of a moderation interaction and enforce the
 * "moderator rank must be strictly above the target rank" rule.
 *
 * Returns the target member, or null when:
 *   - the target could not be fetched, or
 *   - the target is the bot itself / guild owner (handled via the caller's
 *     {@link isProtectedTarget} check), or
 *   - the moderator's highest role position is <= the target's highest role
 *     position (in which case the interaction is already replied to with
 *     {@link modTargetTooHigh}).
 *
 * Callers should check {@link isProtectedTarget} first, then this, so the
 * bot/owner guard stays separate from the rank guard.
 */
export async function requireModTarget(
  i: ChatInputCommandInteraction,
  ctx: ModContext,
): Promise<GuildMember | null> {
  const { guild, member } = ctx;
  const targetId = i.options.getUser("member")?.id;
  const target: GuildMember | null = targetId
    ? await guild.members.fetch(targetId).catch(() => null)
    : null;
  if (!target) {
    await i.reply({
      embeds: [errorEmbed("Member Not Found", "Could not find that member in this server.")],
      flags: 64,
    });
    return null;
  }
  // Rank guard: moderator's highest role must be strictly above the
  // target's highest role. Equal or lower = "cannot moderate".
  // The guild owner outranks everyone, whatever their role positions.
  if (member.id !== guild.ownerId && highestRolePosition(member) <= highestRolePosition(target)) {
    await i.reply({ ...modTargetTooHigh(target), flags: 64 });
    return null;
  }
  return target;
}

/** Read an optional string "reason" option. */
export function optionReason(i: ChatInputCommandInteraction): string {
  return i.options.getString("reason") ?? "No reason given";
}

/** The bot's own id, to avoid moderating itself. */
export function selfId(i: ChatInputCommandInteraction): Snowflake {
  return i.client.user?.id ?? i.user.id;
}
