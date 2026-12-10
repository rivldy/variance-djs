import {
  ChatInputCommandInteraction,
  Guild,
  PermissionsBitField,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  canUseModCommand,
  dmNotify,
  errorEmbed,
  optionReason,
  postReport,
  recordModeration,
  replyEmbed,
  reportEmbed,
  requireModeration,
} from "../utils/moderation";
import { SUCCESS } from "../utils/theme";

/**
 * Check whether a user is currently banned, returning the ban record if so.
 * Banned users are not in the member cache, so look them up from the ban list.
 */
async function findBan(guild: Guild, userId: string) {
  return guild.bans.fetch(userId).catch(() => null);
}

@CommandInfo({
  name: "unban",
  description: "Lift a ban on a user.",
  configure: (b) =>
    b.addUserOption((o) => o.setName("user").setDescription("Banned user to unban").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Reason for the unban")),
})
export default class UnbanCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    const ctx = await requireModeration(i);
    if (!ctx) return;
    const { guild, member } = ctx;

    if (!canUseModCommand(guild, member, PermissionsBitField.Flags.BanMembers)) {
      await i.reply({
        embeds: [errorEmbed("Permission Missing", "You don't have the **Ban Members** permission.")],
        flags: 64,
      });
      return;
    }

    const target = i.options.getUser("user", true);
    const ban = await findBan(guild, target.id);
    if (!ban) {
      await i.reply({
        embeds: [errorEmbed("Not Banned", `**${target.username}** is not currently banned.`)],
        flags: 64,
      });
      return;
    }

    const reason = optionReason(i);
    await guild.bans.remove(target.id, reason);
    await i.reply({
      embeds: [
        replyEmbed(
          "Ban Lifted",
          [
            `**Target:** ${target.username}`,
            `**Reason:** ${reason}`,
          ].join("\n"),
          SUCCESS,
        ),
      ],
    });
    await postReport(
      guild,
      reportEmbed("unban", i.user, target, reason, `User id ${target.id}`),
    );
    recordModeration({
      action: "unban",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: target.id,
      targetName: target.username,
      reason,
    });
    await dmNotify(
      i,
      target.id,
      `✅ Your ban from **${guild.name}** was lifted${
        reason && reason !== "No reason given" ? ` — ${reason}` : ""
      }.`,
    );
  }
}
