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

@CommandInfo({
  name: "ban",
  description: "Ban a member from the server.",
  configure: (b) =>
    b.addUserOption((o) => o.setName("member").setDescription("Member to ban").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Reason for the ban"))
      .addIntegerOption((o) =>
        o
          .setName("days")
          .setDescription("Days of messages to delete (0-7)")
          .setMinValue(0)
          .setMaxValue(7),
      ),
})
export default class BanCommand extends Command {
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
    if (!canUseModCommand(guild, member, PermissionsBitField.Flags.BanMembers)) {
      await i.reply({
        embeds: [errorEmbed("Permission Missing", "You don't have the **Ban Members** permission.")],
        flags: 64,
      });
      return;
    }

    const reason = optionReason(i);
    const days = i.options.getInteger("days") ?? 0;
    await target.ban({ reason, deleteMessageDays: days });
    await i.reply({
      embeds: [
        replyEmbed(
          "Member Banned",
          [
            `**Target:** ${target}`,
            `**Reason:** ${reason}`,
            `**Message purge:** ${days} day${days === 1 ? "" : "s"}`,
          ].join("\n"),
          DANGER,
        ),
      ],
    });
    await postReport(
      guild,
      reportEmbed("ban", i.user, target.user, reason, `Deleted ${days} day(s) of messages`),
    );
    recordModeration({
      action: "ban",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: target.id,
      targetName: target.user.username,
      reason,
      data: { deleteMessageDays: days },
    });
    await dmNotify(
      i,
      target.id,
      `🔨 You were banned from **${guild.name}**${
        reason && reason !== "No reason given" ? ` — ${reason}` : ""
      }.`,
    );
  }
}
