import { Interaction, MessageFlags } from "discord.js";
import { Event } from "../core/Event";
import { EventInfo } from "../core/decorators";
import { logger } from "../utils/logger";

@EventInfo("interactionCreate")
export default class InteractionCreateEvent extends Event<"interactionCreate"> {
  async execute(i: Interaction) {
    if (!i.isChatInputCommand()) return;
    const cmd = this.client.commands.get(i.commandName);
    if (!cmd) return;
    try {
      logger.command(
        i.commandName,
        i.user.id,
        i.user.username,
        i.guildId,
        i.guild?.name ?? null
      );
      await cmd.execute(i);
    } catch (err) {
      logger.error('Command execution failed', {
        command: i.commandName,
        user: { id: i.user.id, username: i.user.username },
        guild: i.guildId ? { id: i.guildId, name: i.guild?.name ?? null } : 'DM',
        error: err instanceof Error ? err.message : String(err),
      });
      const msg = { content: "Error occured.", flags: MessageFlags.Ephemeral } as const;
      if (i.replied || i.deferred) await i.followUp(msg);
      else await i.reply(msg);
    }
  }
}
