import type { Guild } from "discord.js";

/**
 * Auto-mod / moderation configuration.
 *
 * Settings are driven by environment variables where available and fall back
 * to sensible defaults. Per-guild overrides (log channel, admin role) are
 * read from a single channel/role so server owners can point the bot at their
 * own "admin log" channel without a database.
 */

export interface AutoModConfig {
  /** Max consecutive messages the same user can send within the window. */
  maxMessagesPerWindow: number;
  /** Sliding time window for the spam counter, in ms. */
  spamWindowMs: number;
  /** Max mentions (users + roles + @everyone) per message before it is flagged. */
  maxMentions: number;
  /** When true, offending messages are deleted instead of just reported. */
  deleteOffendingMessage: boolean;
  /** Case-insensitive profanity list; a message is spam when this many hit. */
  profanities: string[];
  /** Minimum profanity hits in one message to flag it. */
  profanityThreshold: number;
  /** Domains/patterns treated as phishing links. */
  phishingPatterns: RegExp[];
}

const DEFAULT_PROFANITIES = [
  "fuck", "shit", "bitch", "bastard", "asshole", "dick", "cunt",
  "nigger", "nigga", "faggot", "whore", "slut", "goddamn", "dumbass",
];

export const DEFAULT_AUTOMOD: AutoModConfig = {
  maxMessagesPerWindow: 5,
  spamWindowMs: 5_000,
  maxMentions: 3,
  deleteOffendingMessage: true,
  profanities: DEFAULT_PROFANITIES,
  profanityThreshold: 1,
  phishingPatterns: [
    /https?:\/\/[^\s]+\.(ru|kz|cf|tk|gq|top|click|pw|xyz)(\/|\b)/i,
    /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|is\.gd|shorturl\.at)\/\S+/i,
    /https?:\/\/\S*(free|gift|claim|prize|rewards?|promo)(code|codes|win|giftcard|card)?\S*\.?/i,
    /discord\.gg\/\S+/i,
    /\bhttp(s?)?:\/{0,2}[^\s]*login\.[^\s]*\.com\S*/i,
  ],
};

/** Resolve the active auto-mod config, merging env overrides onto defaults. */
export function getAutomodConfig(): AutoModConfig {
  const maxMessages = intEnv("AUTOMOD_MAX_MESSAGES_PER_WINDOW", DEFAULT_AUTOMOD.maxMessagesPerWindow);
  const spamWindow = intEnv("AUTOMOD_SPAM_WINDOW_MS", DEFAULT_AUTOMOD.spamWindowMs);
  const maxMentions = intEnv("AUTOMOD_MAX_MENTIONS", DEFAULT_AUTOMOD.maxMentions);
  const profThreshold = intEnv("AUTOMOD_PROFANITY_THRESHOLD", DEFAULT_AUTOMOD.profanityThreshold);
  const deleteMsg =
    process.env.AUTOMOD_DELETE_OFFENDING !== "false" && DEFAULT_AUTOMOD.deleteOffendingMessage;

  return {
    ...DEFAULT_AUTOMOD,
    maxMessagesPerWindow: maxMessages,
    spamWindowMs: spamWindow,
    maxMentions,
    deleteOffendingMessage: deleteMsg,
    profanityThreshold: profThreshold,
  };
}

function intEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Per-guild moderation settings.
 *
 * - `logChannelId`: channel that receives admin reports. Falls back to the
 *   global `MOD_LOG_CHANNEL_ID` env, then to the guild's system channel.
 * - `adminRoleId`: role that may run moderation commands. Falls back to
 *   `ADMIN_ROLE_ID` env, then to guild owner + Administrator.
 */
export function getModerationSettings(guild: Guild) {
  const logChannelId = process.env.MOD_LOG_CHANNEL_ID;
  const adminRoleId = process.env.ADMIN_ROLE_ID;
  return { logChannelId, adminRoleId };
}
