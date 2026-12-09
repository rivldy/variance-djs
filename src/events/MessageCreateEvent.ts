import {
  Message,
  type Guild,
  type GuildMember,
} from "discord.js";
import { Event } from "../core/Event";
import { EventInfo } from "../core/decorators";
import { getAutomodConfig } from "../config/automod";
import { detectViolations, countMentions, type Violation } from "../utils/automod";
import { postReport, reportEmbed, canModerate, selfId, recordModeration } from "../utils/moderation";
import { spamTracker } from "../utils/spamTracker";
import { logger } from "../utils/logger";

@EventInfo("messageCreate")
export default class MessageCreateEvent extends Event<"messageCreate"> {
  async execute(message: Message) {
    const guild = message.guild;
    if (!guild || message.author.bot) return;

    const config = getAutomodConfig();

    // Skip messages from members who can moderate (admins/owners) — they're
    // trusted not to self-trigger the filter.
    const author = message.member as GuildMember | null;
    if (author && canModerate(guild, author)) return;

    // Spam window only counts non-bot, non-privileged messages.
    const spamCount = spamTracker.record(guild, message.author.id, Date.now(), config.spamWindowMs);

    const signals = {
      mentionCount: countMentions(message.mentions),
      spamCount,
      config,
    };
    const violations = detectViolations(message.content ?? "", signals);
    if (violations.length === 0) return;

    // Delete the offending message if configured.
    let deleted = false;
    if (config.deleteOffendingMessage) {
      try {
        await message.delete();
        deleted = true;
      } catch {
        deleted = false;
      }
    }

    // Reset the spam counter once we've acted, so the user can recover.
    spamTracker.reset(guild, message.author.id);

    await this.report(guild, message, violations, deleted);
    logger.warn("Auto-mod violation handled", {
      guild: { id: guild.id, name: guild.name },
      user: { id: message.author.id, username: message.author.username },
      codes: violations.map((v) => v.code),
      deleted,
    });
  }

  private async report(
    guild: Guild,
    message: Message,
    violations: Violation[],
    deleted: boolean,
  ) {
    const reason = violations.map((v) => `${v.code}: ${v.detail}`).join(" | ");
    const snippet =
      message.content && message.content.length > 0
        ? `> ${message.content.slice(0, 300)}`
        : "(no text content)";
    const embed = reportEmbed(
      "automod",
      { id: "auto", username: "Auto-Mod" },
      message.author,
      reason,
      [
        deleted ? "Message auto-deleted." : "Message left in place (auto-delete disabled).",
        snippet,
      ].join("\n"),
    );
    await postReport(guild, embed);
    const channel = message.channel;
    const channelName =
      "name" in channel ? channel.name : channel.id;
    recordModeration({
      action: "automod",
      guildId: guild.id,
      actorId: "auto",
      actorName: "Auto-Mod",
      targetId: message.author.id,
      targetName: message.author.username,
      reason,
      data: {
        codes: violations.map((v) => v.code),
        deleted,
        channel: channelName,
        channelId: channel?.id ?? null,
      },
    });
  }
}
