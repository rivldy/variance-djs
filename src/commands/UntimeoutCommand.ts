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
import { SUCCESS, PRIMARY } from "../utils/theme";

@CommandInfo({
  name: "untimeout",
  description: "Remove an active timeout (mute) from a member.",
  configure: (b) =>
    b.addUserOption((o) => o.setName("member").setDescription("Member to un-timeout").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Reason")),
})
export default class UntimeoutCommand extends Command {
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

    const reason = optionReason(i);
    const wasTimedOut = target.communicationDisabledUntil !== null;
    await target.timeout(null, reason);

    await i.reply({
      embeds: [
        replyEmbed(
          wasTimedOut ? "Timeout Removed" : "No Active Timeout",
          [
            `**Target:** ${target}`,
            wasTimedOut
              ? "Active timeout has been lifted."
              : `${target} was not currently timed out.`,
            `**Reason:** ${reason}`,
          ].join("\n"),
          wasTimedOut ? SUCCESS : PRIMARY,
        ),
      ],
    });
    await postReport(
      guild,
      reportEmbed(
        "untimeout",
        i.user,
        target.user,
        reason,
        wasTimedOut ? "Active timeout removed." : "No active timeout found.",
      ),
    );
    recordModeration({
      action: "untimeout",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: target.id,
      targetName: target.user.username,
      reason,
      data: { hadActiveTimeout: wasTimedOut },
    });
    if (wasTimedOut) {
      await dmNotify(
        i,
        target.id,
        `⏱️ Your timeout in **${guild.name}** was removed${
          reason && reason !== "No reason given" ? ` — ${reason}` : ""
        }.`,
      );
    }
  }
}
