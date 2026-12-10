import {
  ChatInputCommandInteraction,
  PermissionsBitField,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  canUseModCommand,
  dmNotify,
  errorEmbed,
  isProtectedTarget,
  optionReason,
  postReport,
  recordModeration,
  replyEmbed,
  reportEmbed,
  requireModTarget,
  requireModeration,
  selfId,
} from "../utils/moderation";
import { DANGER } from "../utils/theme";

/** Duration presets offered as named choices. */
const DURATIONS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "6h": 21_600_000,
  "1d": 86_400_000,
  "1w": 604_800_000,
};

@CommandInfo({
  name: "timeout",
  description: "Temporarily mute (timeout) a member.",
  configure: (b) =>
    b.addUserOption((o) => o.setName("member").setDescription("Member to timeout").setRequired(true))
      .addStringOption((o) =>
        o
          .setName("duration")
          .setDescription("How long (1m, 5m, 15m, 1h, 6h, 1d, 1w)")
          .setRequired(true)
          .setChoices(...Object.entries(DURATIONS).map(([name]) => ({ name, value: name }))),
      )
      .addStringOption((o) => o.setName("reason").setDescription("Reason for the timeout")),
})
export default class TimeoutCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    const ctx = await requireModeration(i);
    if (!ctx) return;
    const { guild, member } = ctx;

    const target = await requireModTarget(i, ctx);
    if (!target) return;
    if (isProtectedTarget(target, selfId(i))) {
      await i.reply({
        embeds: [errorEmbed("Protected Target", "Cannot moderate the bot or the server owner.")],
        flags: 64,
      });
      return;
    }
    if (!canUseModCommand(guild, member, PermissionsBitField.Flags.ModerateMembers)) {
      await i.reply({
        embeds: [errorEmbed("Permission Missing", "You don't have the **Moderate Members** permission.")],
        flags: 64,
      });
      return;
    }

    const duration = i.options.getString("duration", true);
    const ms = DURATIONS[duration];
    if (!ms) {
      await i.reply({
        embeds: [errorEmbed("Invalid Duration", `Unknown duration \`${duration}\`.`)],
        flags: 64,
      });
      return;
    }

    const reason = optionReason(i);
    const until = new Date(Date.now() + ms);
    await target.timeout(ms, reason);
    await i.reply({
      embeds: [
        replyEmbed(
          "Member Timed Out",
          [
            `**Target:** ${target}`,
            `**Duration:** ${duration}`,
            `**Expires:** <t:${Math.floor(until.getTime() / 1000)}:R>`,
            `**Reason:** ${reason}`,
          ].join("\n"),
          DANGER,
        ),
      ],
    });
    await postReport(
      guild,
      reportEmbed("timeout", i.user, target.user, reason, `Duration ${duration}, until ${until.toISOString()}`),
    );
    recordModeration({
      action: "timeout",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: target.id,
      targetName: target.user.username,
      reason,
      data: { duration, untilMs: until.getTime() },
    });
    await dmNotify(
      i,
      target.id,
      `⏳ You were timed out in **${guild.name}** for **${duration}**${
        reason && reason !== "No reason given" ? ` — ${reason}` : ""
      }.`,
    );
  }
}
