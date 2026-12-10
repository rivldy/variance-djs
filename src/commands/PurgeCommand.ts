import {
  ChannelType,
  ChatInputCommandInteraction,
  MessageFlags,
  PermissionsBitField,
  type GuildTextBasedChannel,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  canUseModCommand,
  errorEmbed,
  optionReason,
  postReport,
  recordModeration,
  replyEmbed,
  reportEmbed,
  requireModeration,
  warnEmbed,
} from "../utils/moderation";
import { WARNING } from "../utils/theme";

const MAX_BULK = 100;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const Ephemeral = MessageFlags.Ephemeral;

@CommandInfo({
  name: "purge",
  description: "Bulk delete recent messages in this channel.",
  configure: (b) =>
    b.addIntegerOption((o) =>
      o
        .setName("amount")
        .setDescription("Number of messages to delete (1-100)")
        .setMinValue(1)
        .setMaxValue(MAX_BULK)
        .setRequired(true),
    )
      .addUserOption((o) => o.setName("member").setDescription("Only delete this member's messages"))
      .addStringOption((o) => o.setName("reason").setDescription("Reason for the purge")),
})
export default class PurgeCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    const ctx = await requireModeration(i);
    if (!ctx) return;
    const { guild, member } = ctx;

    if (!canUseModCommand(guild, member, PermissionsBitField.Flags.ManageMessages)) {
      await i.reply({
        embeds: [errorEmbed("Permission Missing", "You don't have the **Manage Messages** permission.")],
        flags: Ephemeral,
      });
      return;
    }

    const channel = i.channel as GuildTextBasedChannel | null;
    if (!channel?.isTextBased() || channel.type !== ChannelType.GuildText) {
      await i.reply({
        embeds: [errorEmbed("Invalid Channel", "Purge only works in a text channel.")],
        flags: Ephemeral,
      });
      return;
    }

    const amount = Math.min(i.options.getInteger("amount", true), MAX_BULK);
    const reason = optionReason(i);
    const targetUser = i.options.getUser("member");

    await i.deferReply({ flags: Ephemeral });

    const deletable = (createdTs: number) => Date.now() - createdTs < WEEK_MS;

    let deleted = 0;
    try {
      if (targetUser) {
        const fetched = await channel.messages.fetch({ limit: MAX_BULK });
        const toDelete = [...fetched.values()].filter(
          (m) => m.author.id === targetUser.id && deletable(m.createdTimestamp),
        );
        if (toDelete.length === 0) {
          await i.editReply({
            embeds: [warnEmbed("Nothing to Purge", "No deletable messages found for that user.")],
          });
          return;
        }
        await channel.bulkDelete(toDelete, true);
        deleted = toDelete.length;
      } else {
        const fetched = await channel.messages.fetch({ limit: amount });
        const toDelete = [...fetched.values()].filter((m) => deletable(m.createdTimestamp));
        if (toDelete.length === 0) {
          await i.editReply({
            embeds: [warnEmbed("Nothing to Purge", "No deletable messages in this channel.")],
          });
          return;
        }
        await channel.bulkDelete(toDelete, true);
        deleted = toDelete.length;
      }
    } catch {
      await i.editReply({
        embeds: [warnEmbed("Purge Failed", "Failed to delete messages (older than 7 days cannot be bulk-deleted).")],
      });
      return;
    }

    const targetName = targetUser ? targetUser.username : "Channel-wide";
    const targetId = targetUser ? targetUser.id : "channel-wide";
    await postReport(
      guild,
      reportEmbed(
        "purge",
        i.user,
        { id: targetId, username: targetName },
        reason,
        `${deleted} message(s) removed from ${channel.name}`,
      ),
    );
    recordModeration({
      action: "purge",
      guildId: guild.id,
      actorId: i.user.id,
      actorName: i.user.username,
      targetId: targetUser ? targetUser.id : null,
      targetName,
      reason,
      data: { deleted, channel: channel.name, channelId: channel.id },
    });
    await i.editReply({
      embeds: [
        replyEmbed(
          "Messages Purged",
          [
            `**Channel:** ${channel.name}`,
            `**Deleted:** ${deleted} message(s)`,
            targetUser ? `**Target:** ${targetUser}` : null,
            `**Reason:** ${reason}`,
          ].filter(Boolean).join("\n"),
          WARNING,
        ),
      ],
    });
  }
}
