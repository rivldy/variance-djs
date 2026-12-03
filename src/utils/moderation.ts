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
import { logger } from "./logger";
import { addModerationRecord, type ModerationRecordInput } from "../db/moderationRepo";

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

/** Whether a member may run moderation commands on this guild. */
export function canModerate(guild: Guild, member: GuildMember): boolean {
  if (member.id === guild.ownerId) return true;
  if (member.permissions.has(Admin)) return true;
  const { adminRoleId } = getModerationSettings(guild);
  if (adminRoleId && member.roles.cache.has(adminRoleId)) return true;
  return false;
}

/**
 * Resolve the channel that receives moderation / auto-mod reports.
 * Prefers the per-guild env setting, then the global env setting, then the
 * guild's system channel. Returns null if nothing usable is configured.
 */
export function resolveLogChannel(guild: Guild): GuildTextBasedChannel | null {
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
  if (guild.systemChannel) return guild.systemChannel;
  return null;
}

/** Send a moderation report to the log channel. No-op (with a warn) if none. */
export async function postReport(guild: Guild, embed: EmbedBuilder): Promise<void> {
  const channel = resolveLogChannel(guild);
  if (!channel) {
    logger.warn("No moderation log channel configured; report not posted", {
      guild: { id: guild.id, name: guild.name },
      hint: "Set MOD_LOG_CHANNEL_ID or the admin role's system channel.",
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

/** Build a standard moderation report embed. */
export function reportEmbed(action: ModAction, actor: UserLike, target: UserLike, reason: string, extra?: string): EmbedBuilder {
  const titles: Record<ModAction, string> = {
    kick: "👢 Member Kicked",
    ban: "🔨 Member Banned",
    unban: "✅ Ban Lifted",
    timeout: "⏳ Member Timed Out",
    untimeout: "⏱️ Timeout Removed",
    purge: "🧹 Messages Purged",
    automod: "🛡️ Auto-Modulation",
  };
  const embed = new EmbedBuilder()
    .setTitle(titles[action])
    .setColor(
      action === "ban" || action === "kick" || action === "timeout"
        ? 0x992222
        : 0x556688,
    )
    .addFields(
      { name: "Action", value: action.toUpperCase(), inline: true },
      { name: "Moderator", value: actor.username, inline: true },
      { name: "Target", value: target.username, inline: true },
      { name: "Reason", value: reason || "No reason given" },
    )
    .setTimestamp();
  if (extra) embed.addFields({ name: "Details", value: extra });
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
  content: "You lack permission to use this command.",
  flags: MessageFlags.Ephemeral,
} as const;

/** Context returned by {@link requireModeration} once permission is granted. */
export interface ModContext {
  guild: NonNullable<ChatInputCommandInteraction["guild"]>;
  member: GuildMember;
}

/**
 * Resolve the guild + invoking member and enforce the permission gate.
 * Returns null (and replies ephemerally) when the command cannot proceed.
 */
export async function requireModeration(
  i: ChatInputCommandInteraction,
): Promise<ModContext | null> {
  if (!i.inGuild() || !i.guild) {
    await i.reply({
      content: "This command can only be used in a server.",
      flags: MessageFlags.Ephemeral,
    });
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

/** Read an optional string "reason" option. */
export function optionReason(i: ChatInputCommandInteraction): string {
  return i.options.getString("reason") ?? "No reason given";
}

/** The bot's own id, to avoid moderating itself. */
export function selfId(i: ChatInputCommandInteraction): Snowflake {
  return i.client.user?.id ?? i.user.id;
}
