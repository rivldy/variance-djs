import { DEFAULT_AUTOMOD, type AutoModConfig } from "../config/automod";

/** A single violation detected in a message. */
export interface Violation {
  /** Stable machine-readable reason. */
  code: "phishing" | "spam" | "mentions";
  /** Human-readable description for the admin log. */
  detail: string;
}

/**
 * Detect auto-mod violations in a single message.
 *
 * Pure and deterministic (given `mentionCount` / `spamCount`), so it is easy
 * to unit test. The caller supplies the message text and the precomputed
 * mention/spam signals; this module decides which rules trip and why.
 */
export function detectViolations(
  text: string,
  signals: {
    mentionCount: number;
    /** How many messages this user has sent in the current window. */
    spamCount: number;
    config?: Pick<AutoModConfig, "maxMentions" | "maxMessagesPerWindow" | "profanities" | "profanityThreshold" | "phishingPatterns">;
  },
): Violation[] {
  const config = signals.config ?? DEFAULT_AUTOMOD;
  const violations: Violation[] = [];

  // 1. Phishing links
  const phish = config.phishingPatterns.find((re) => re.test(text));
  if (phish) {
    violations.push({ code: "phishing", detail: `Phishing/suspicious link detected: ${phish.source}` });
  }

  // 2. Excessive mentions
  if (signals.mentionCount > config.maxMentions) {
    violations.push({
      code: "mentions",
      detail: `Message mentions ${signals.mentionCount} targets (limit ${config.maxMentions})`,
    });
  }

  // 3. Profanity spam — flag when distinct profanity hits reach the threshold
  const hits = countProfanityHits(text, config);
  if (hits.length >= config.profanityThreshold && hits.length > 0) {
    violations.push({
      code: "spam",
      detail: `Profane content detected (${hits.length} hit(s): ${hits.join(", ")})`,
    });
  }

  // 4. Raw spam (too many messages in the window)
  if (signals.spamCount > config.maxMessagesPerWindow) {
    violations.push({
      code: "spam",
      detail: `Message spam detected (${signals.spamCount} messages in ${config.maxMessagesPerWindow} limit)`,
    });
  }

  return violations;
}

/**
 * Count distinct profanity hits in a message. A word matches when it appears as
 * a whole word (word boundary) or embedded (e.g. "f*ck", "fucK").
 */
export function countProfanityHits(
  text: string,
  config: Pick<AutoModConfig, "profanities" | "profanityThreshold">,
): string[] {
  // Strip common obfuscation separators so "f*ck" / "sh.i.t" still match.
  const lower = text.toLowerCase().replace(/[.*_~!@#$%^&\+=]+/g, "");
  const hits: string[] = [];
  for (const word of config.profanities) {
    if (lower.includes(word.toLowerCase())) hits.push(word);
  }
  return hits;
}

/** Count user + role + @everyone/@here mentions in a Discord message. */
export function countMentions(mentions: unknown): number {
  // discord.js Message#mentions exposes: users (User/Member map), roles.
  const m = mentions as {
    users?: Map<string, unknown>;
    roles?: Map<string, unknown>;
    everyone?: boolean;
    here?: boolean;
  };
  const users = m.users?.size ?? 0;
  const roles = m.roles?.size ?? 0;
  const everyone = m.everyone ? 1 : 0;
  const here = m.here ? 1 : 0;
  return users + roles + everyone + here;
}
