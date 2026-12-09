import {
  ChatInputCommandInteraction,
  GuildMember,
  MessageFlags,
  Role,
  SlashCommandSubcommandBuilder,
} from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";
import {
  canConfigureModeration,
  setGuildModeratorRoleIds,
  getGuildModeratorRoleIds,
} from "../utils/moderationSettings";
import {
  errorEmbed,
  replyEmbed,
  resolveLogChannel,
  warnEmbed,
} from "../utils/moderation";
import { PRIMARY, SUCCESS, MUTED, WARNING } from "../utils/theme";

/**
 * /modconfig — manage per-guild moderation settings at runtime.
 *
 * Admin-only (same gate as /modlog). Subcommands:
 *   /modconfig add <role>    — allow the role to run moderation commands
 *   /modconfig remove <role> — remove a role from the whitelist
 *   /modconfig list          — show the current whitelist
 *   /modconfig clear         — reset the whitelist to empty
 *
 * A default Discord "Moderator" role has no moderation flags. This command
 * is how a server admin widens the whitelist without touching Discord
 * permissions: add the role here and the bot lets its members through the
 * `canModerate` gate.
 */
@CommandInfo({
  name: "modconfig",
  description: "Manage moderation settings (admin only).",
  configure: (b) => {
    const addSub = new SlashCommandSubcommandBuilder()
      .setName("add")
      .setDescription("Allow a role to run moderation commands");
    addSub.addRoleOption((o) => o.setName("role").setDescription("Role to add").setRequired(true));
    b.addSubcommand(addSub);

    const removeSub = new SlashCommandSubcommandBuilder()
      .setName("remove")
      .setDescription("Remove a role from the whitelist");
    removeSub.addRoleOption((o) => o.setName("role").setDescription("Role to remove").setRequired(true));
    b.addSubcommand(removeSub);

    b.addSubcommand((sc) => sc.setName("list").setDescription("Show the current moderator role whitelist"));
    b.addSubcommand((sc) => sc.setName("clear").setDescription("Reset the moderator role whitelist to empty"));
    return b;
  },
})
export default class ModConfigCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    if (!i.inGuild() || !i.guild) {
      await i.reply({
        embeds: [errorEmbed("Guild Only", "This command can only be used inside a server.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const member = i.member as GuildMember | null;
    if (!member || !canConfigureModeration(i.guild, member)) {
      await i.reply({
        embeds: [
          errorEmbed(
            "Permission Denied",
            "Only the server owner, Administrators, or the configured admin role may configure moderation settings.",
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const sub = i.options.getSubcommand();
    switch (sub) {
      case "add":
      case "remove":
        await this.handleRolesChange(i, i.options.getRole("role") as Role, sub === "add");
        break;
      case "clear":
        await this.handleRolesClear(i);
        break;
      case "list":
      default:
        await this.handleRolesList(i);
        break;
    }
  }

  private async handleRolesList(i: ChatInputCommandInteraction): Promise<void> {
    const ids = getGuildModeratorRoleIds(i.guild!.id);
    if (ids.length === 0) {
      await i.reply({
        embeds: [
          replyEmbed(
            "Moderator Whitelist",
            [
              "**Status:** Empty",
              "No roles are whitelisted. Members need native Discord permissions (Kick/Ban/Timeout/Manage Messages) to use moderation commands.",
              "Use `/modconfig add <role>` to whitelist a role.",
            ].join("\n"),
            MUTED,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const lines = ids.map((id) => {
      const r = i.guild!.roles.cache.get(id);
      return r ? `• ${r}` : `• <@&${id}> (no longer exists)`;
    });
    const logChannel = resolveLogChannel(i.guild!);
    await i.reply({
      embeds: [
        replyEmbed(
          "Moderator Whitelist",
          [
            `**Count:** ${ids.length} role${ids.length === 1 ? "" : "s"}`,
            `**Roles:**`,
            lines.join("\n"),
            `**Log channel:** ${logChannel ? `<#${logChannel.id}>` : "Not configured — run `/modlog set`."}`,
          ].join("\n"),
          PRIMARY,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  }

  private async handleRolesChange(
    i: ChatInputCommandInteraction,
    role: Role,
    add: boolean,
  ): Promise<void> {
    const current = getGuildModeratorRoleIds(i.guild!.id);
    if (add) {
      if (current.includes(role.id)) {
        await i.reply({
          embeds: [errorEmbed("Already Whitelisted", `${role} is already in the moderator whitelist.`)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      current.push(role.id);
      setGuildModeratorRoleIds(i.guild!.id, current);
      await i.reply({
        embeds: [
          replyEmbed(
            "Role Whitelisted",
            [
              `**Role:** ${role}`,
              `**Whitelist:** ${current.length} role(s)`,
              "Members with this role can now execute moderation commands.",
            ].join("\n"),
            SUCCESS,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } else {
      if (!current.includes(role.id)) {
        await i.reply({
          embeds: [errorEmbed("Not Whitelisted", `${role} is not in the moderator whitelist.`)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const idx = current.indexOf(role.id);
      if (idx !== -1) current.splice(idx, 1);
      setGuildModeratorRoleIds(i.guild!.id, current);
      await i.reply({
        embeds: [
          replyEmbed(
            "Role Removed",
            [
              `**Role:** ${role}`,
              `**Whitelist:** ${current.length} role(s) remaining`,
              "Members with this role can no longer moderate via whitelist.",
            ].join("\n"),
            SUCCESS,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  private async handleRolesClear(i: ChatInputCommandInteraction): Promise<void> {
    const current = getGuildModeratorRoleIds(i.guild!.id);
    if (current.length === 0) {
      await i.reply({
        embeds: [warnEmbed("Nothing to Clear", "The moderator whitelist is already empty.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    setGuildModeratorRoleIds(i.guild!.id, []);
    await i.reply({
      embeds: [
        replyEmbed(
          "Whitelist Cleared",
          [
            `**Removed:** ${current.length} role(s)`,
            "No roles are whitelisted. Members need native Discord permissions to moderate.",
          ].join("\n"),
          WARNING,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  }
}
