import {
  ChatInputCommandInteraction,
  GuildMember,
  PermissionsBitField,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  dmNotify,
  isProtectedTarget,
  optionReason,
  postReport,
  recordModeration,
  reportEmbed,
  requireModeration,
  selfId,
} from "../utils/moderation";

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

    const targetId = i.options.getUser("member")?.id;
    const target: GuildMember | null = targetId
      ? await guild.members.fetch(targetId).catch(() => null)
      : null;
    if (!target) {
      await i.reply({ content: "That member is not in this server.", flags: 64 });
      return;
    }
    if (isProtectedTarget(target, selfId(i))) {
      await i.reply({ content: "Cannot moderate that user.", flags: 64 });
      return;
    }
    if (!member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
      await i.reply({ content: "You don't have the Moderate Members permission.", flags: 64 });
      return;
    }

    const reason = optionReason(i);
    const wasTimedOut = target.communicationDisabledUntil !== null;
    await target.timeout(null, reason);

    await i.reply(
      wasTimedOut
        ? `Removed timeout from ${target}`
        : `${target} was not timed out.`,
    );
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
