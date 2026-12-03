import type { Guild } from "discord.js";

/**
 * Sliding-window spam counter, keyed by guild then by user.
 *
 * Counts are scoped per guild so the same user spamming in two different
 * servers does not stack against one window. Each user's message
 * timestamps are kept; entries older than the window are pruned on every
 * call, so memory is bounded. Not persisted — a restart resets counters,
 * which is acceptable for a lightweight anti-spam filter.
 */
export class SpamTracker {
  private readonly byGuild = new Map<string, Map<string, number[]>>();

  private guildMap(guildId: string): Map<string, number[]> {
    let m = this.byGuild.get(guildId);
    if (!m) {
      m = new Map();
      this.byGuild.set(guildId, m);
    }
    return m;
  }

  /**
   * Record a message and return how many messages this user has sent within
   * the current window (including this one).
   */
  record(guild: Guild, userId: string, now: number = Date.now(), windowMs: number): number {
    const users = this.guildMap(guild.id);
    let stamps = users.get(userId);
    if (!stamps) {
      stamps = [];
      users.set(userId, stamps);
    }
    const cutoff = now - windowMs;
    while (stamps.length > 0 && stamps[0] <= cutoff) stamps.shift();
    stamps.push(now);
    return stamps.length;
  }

  /** Forget one user (call after acting on their spam). */
  reset(guild: Guild, userId: string): void {
    this.guildMap(guild.id).delete(userId);
  }

  /** Drop a whole guild's counters. */
  clearGuild(guild: Guild): void {
    this.byGuild.delete(guild.id);
  }

  /** Drop everything. */
  clear(): void {
    this.byGuild.clear();
  }
}

/** Single global tracker; the bot is a single process. */
export const spamTracker = new SpamTracker();
