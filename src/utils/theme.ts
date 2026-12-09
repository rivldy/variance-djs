/**
 * Central colour palette for moderation embeds.
 *
 * Purple-based professional theme. Every moderation-facing embed should
 * pull its colours from here so the look stays consistent.
 */

/** Primary accent — used for most action embeds. */
export const PRIMARY = 0x8b5cf6; // vivid violet

/** Success / positive outcomes (unban, untimeout, whitelist add). */
export const SUCCESS = 0x22c55e; // green

/** Warning / caution outcomes (purge, rank guard, not configured). */
export const WARNING = 0xf59e0b; // amber

/** Danger / destructive outcomes (kick, ban, timeout). */
export const DANGER = 0xef4444; // red

/** Muted — informational embeds (show settings, list whitelist). */
export const MUTED = 0x64748b; // slate

/**
 * Resolve the accent colour for a given moderation action.
 * Positive actions get green, destructive actions get red, everything
 * else defaults to the primary purple.
 */
export function accentFor(action: string): number {
  switch (action) {
    case "kick":
    case "ban":
    case "timeout":
      return DANGER;
    case "unban":
    case "untimeout":
      return SUCCESS;
    case "purge":
      return WARNING;
    default:
      return PRIMARY;
  }
}
