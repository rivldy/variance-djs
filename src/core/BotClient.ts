import { Client, GatewayIntentBits, Collection } from 'discord.js';
import { join } from 'path';
import { Command } from './Command';
import { Event } from './Event';
import { Loader } from './Loader';

export class BotClient extends Client {
  commands = new Collection<string, Command>();

  constructor() {
    super({
      intents: [
        GatewayIntentBits.Guilds,
        // Auto-modulation needs to see messages and their text content.
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
      ],
    });
  }

  async start(token: string) {
    const commands = await Loader.load<Command>(join(__dirname, "../commands"));
    for (const c of commands) this.commands.set(c.data.name, c);

    const events = await Loader.load<Event<any>>(join(__dirname, "../events"), this);
    for (const e of events) {
      const handler = (...args: unknown[]) => e.execute(...args);
      if (e.once) this.once(e.name as string, handler);
      else this.on(e.name as string, handler);
    }

    await this.login(token);
  }
}
