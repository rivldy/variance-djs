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

/**
 * /modconfig — manage per-guild moderation settings at runtime.
 *
 * Admin-only (same gate as /modlog). Subcommands:
 *   /modconfig roles add <role>   — allow the role to run moderation commands
 *   /modconfig roles remove <role> — remove a role from the whitelist
 *   /modconfig roles list         — show the current whitelist
 *   /modconfig roles clear        — reset the whitelist to empty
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
      await i.reply({ content: "This command can only be used in a server.", flags: MessageFlags.Ephemeral });
      return;
    }
    const member = i.member as import("discord.js").GuildMember | null;
    if (!member || !canConfigureModeration(i.guild, member)) {
      await i.reply({
        content: "Only the server owner or an admin may configure moderation settings.",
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
        content: "No roles are whitelisted for moderation. Only the server owner, Administrators, and members of the configured admin role may run moderation commands.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const lines = ids.map((id) => {
      const r = i.guild!.roles.cache.get(id);
      return r ? `- <@&${id}> (\`${id}\`)` : `- \`${id}\` (no longer exists)`;
    });
    await i.reply({
      content: `Moderation whitelist (${ids.length} role${ids.length === 1 ? "" : "s"}):\n${lines.join("\n")}`,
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
        await i.reply({ content: `<@&${role.id}> is already in the whitelist.`, flags: MessageFlags.Ephemeral });
        return;
      }
      current.push(role.id);
      setGuildModeratorRoleIds(i.guild!.id, current);
      await i.reply({ content: `✅ Added <@&${role.id}> to the moderation whitelist.`, flags: MessageFlags.Ephemeral });
    } else {
      if (!current.includes(role.id)) {
        await i.reply({ content: `<@&${role.id}> is not in the whitelist.`, flags: MessageFlags.Ephemeral });
        return;
      }
      const idx = current.indexOf(role.id);
      if (idx !== -1) current.splice(idx, 1);
      setGuildModeratorRoleIds(i.guild!.id, current);
      await i.reply({ content: `✅ Removed <@&${role.id}> from the moderation whitelist.`, flags: MessageFlags.Ephemeral });
    }
  }

  private async handleRolesClear(i: ChatInputCommandInteraction): Promise<void> {
    setGuildModeratorRoleIds(i.guild!.id, []);
    await i.reply({ content: "✅ Moderator whitelist reset to empty.", flags: MessageFlags.Ephemeral });
  }
}

