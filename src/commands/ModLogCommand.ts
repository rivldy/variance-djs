import {
  ChannelType,
  PermissionsBitField,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  canConfigureModeration,
  getGuildLogChannel,
  isUsableLogChannel,
  setGuildLogChannel,
} from "../utils/moderationSettings";
import { errorEmbed, resolveLogChannel, replyEmbed, warnEmbed } from "../utils/moderation";
import { PRIMARY, SUCCESS } from "../utils/theme";

/**
 * /modlog — configure which channel receives moderation reports for this
 * guild.
 *
 *   /modlog set <channel>   → point the log channel at <channel>
 *   /modlog clear          → unset the DB-stored channel (falls back to env)
 *   /modlog show           → display the currently-resolved log channel
 *
 * Only guild owners, Administrators, or members holding the configured
 * `ADMIN_ROLE_ID` may run this. The command is guild-only.
 */
@CommandInfo({
  name: "modlog",
  description: "Configure the channel that receives moderation logs.",
  configure: (b) =>
    b
      .addSubcommand((s) =>
        s
          .setName("set")
          .setDescription("Set the moderation log channel")
          .addChannelOption((o) =>
            o
              .setName("channel")
              .setDescription("Text channel to receive moderation logs")
              .addChannelTypes(ChannelType.GuildText)
              .setRequired(true),
          ),
      )
      .addSubcommand((s) => s.setName("clear").setDescription("Remove the saved log channel"))
      .addSubcommand((s) => s.setName("show").setDescription("Show the current log channel")),
})
export default class ModLogCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    if (!i.inGuild() || !i.guild) {
      await i.reply({
        embeds: [errorEmbed("Guild Only", "This command can only be used inside a server.")],
        flags: 64,
      });
      return;
    }
    const guild = i.guild;
    const member = i.member;
    if (!member) {
      await i.reply({
        embeds: [errorEmbed("Member Not Found", "Could not resolve your membership.")],
        flags: 64,
      });
      return;
    }
    if (!canConfigureModeration(guild, member as unknown as GuildMember)) {
      await i.reply({
        embeds: [
          errorEmbed(
            "Permission Denied",
            "You lack permission to configure the moderation log channel. Only the server owner, Administrators, or the configured admin role may use this command.",
          ),
        ],
        flags: 64,
      });
      return;
    }

    const sub = i.options.getSubcommand(true);

    if (sub === "show") {
      const resolved = resolveLogChannel(guild);
      if (resolved) {
        await i.reply({
          embeds: [
            replyEmbed(
              "Moderation Log Channel",
              [
                `**Current channel:** <#${resolved.id}>`,
                "All moderation reports will be posted to this channel.",
              ].join("\n"),
              PRIMARY,
            ),
          ],
          flags: 64,
        });
      } else {
        await i.reply({
          embeds: [
            warnEmbed(
              "No Log Channel Configured",
              "No moderation log channel is configured. Use `/modlog set <channel>` to set one.",
            ),
          ],
          flags: 64,
        });
      }
      return;
    }

    if (sub === "clear") {
      const before = getGuildLogChannel(guild.id);
      if (!before) {
        await i.reply({
          embeds: [warnEmbed("Nothing to Clear", "No saved log channel to clear.")],
          flags: 64,
        });
        return;
      }
      setGuildLogChannel(guild.id, null);
      const fallback = resolveLogChannel(guild);
      await i.reply({
        embeds: [
          replyEmbed(
            "Log Channel Cleared",
            fallback
              ? `Cleared the saved channel. Now falling back to <#${fallback.id}>.`
              : "Cleared the saved channel. No fallback channel available.",
            SUCCESS,
          ),
        ],
        flags: 64,
      });
      return;
    }

    // sub === "set"
    const rawChannel = i.options.getChannel("channel", true);
    const guildChannel = rawChannel ? guild.channels.cache.get(rawChannel.id) : null;
    if (!guildChannel || !guildChannel.isTextBased() || guildChannel.type !== ChannelType.GuildText) {
      await i.reply({
        embeds: [errorEmbed("Invalid Channel", "Please provide a valid text channel.")],
        flags: 64,
      });
      return;
    }
    if (!isUsableLogChannel(guild, guildChannel)) {
      await i.reply({
        embeds: [errorEmbed("Channel Unusable", "That channel cannot be used as a log channel.")],
        flags: 64,
      });
      return;
    }

    // Bot must be able to see + post in the channel.
    const me = guild.members.me;
    if (!me) {
      await i.reply({
        embeds: [errorEmbed("Member Not Found", "Could not resolve my membership.")],
        flags: 64,
      });
      return;
    }
    const perms = guildChannel.permissionsFor(me);
    if (!perms || !perms.has(PermissionsBitField.Flags.ViewChannel)) {
      await i.reply({
        embeds: [errorEmbed("No Access", "I don't have access to that channel.")],
        flags: 64,
      });
      return;
    }

    const row = setGuildLogChannel(guild.id, guildChannel.id);
    await i.reply({
      embeds: [
        replyEmbed(
          "Log Channel Updated",
          [
            `**Channel:** <#${row.logChannelId}>`,
            "All moderation reports will now be posted to this channel.",
          ].join("\n"),
          SUCCESS,
        ),
      ],
      flags: 64,
    });
  }
}
