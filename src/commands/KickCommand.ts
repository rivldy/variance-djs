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
  name: "kick",
  description: "Kick a member from the server.",
  configure: (b) =>
    b.addUserOption((o) => o.setName("member").setDescription("Member to kick").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Reason for the kick")),
})
export default class KickCommand extends Command {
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
    if (!canUseModCommand(guild, member, PermissionsBitField.Flags.KickMembers)) {
      await i.reply({
        embeds: [errorEmbed("Permission Missing", "You don't have the **Kick Members** permission.")],
        flags: 64,
      });
      return;
    }

    const reason = optionReason(i);
    await target.kick(reason);
    await i.reply({
      embeds: [
        replyEmbed(
          "Member Kicked",
          [
            `**Target:** ${target}`,
            `**Reason:** ${reason}`,
          ].join("\n"),
          DANGER,
        ),
      ],
    });
    await postReport(guild, reportEmbed("kick", i.user, target.user, reason));
    recordModeration({
      action: "kick",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: target.id,
      targetName: target.user.username,
      reason,
    });
    await dmNotify(
      i,
      target.id,
      `👢 You were kicked from **${guild.name}**${
        reason && reason !== "No reason given" ? ` — ${reason}` : ""
      }.`,
    );
  }
}
