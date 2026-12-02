import { Interaction, MessageFlags } from 'discord.js';
import { Event } from '../core/Event';
import { EventInfo } from '../core/decorators';

@EventInfo("interactionCreate")
export default class InteractionCreateEvent extends Event<"interactionCreate"> {
  async execute(i: Interaction) {
    if (!i.isChatInputCommand()) return;
    const cmd = this.client.commands.get(i.commandName);
    if (!cmd) return;
    try {
      await cmd.execute(i);
    } catch (err) {
      console.error(err);
      const msg = { content: "Error occured.", flags: MessageFlags.Ephemeral } as const;
      if (i.replied || i.deferred) await i.followUp(msg);
      else await i.reply(msg);
    }
  }
}
