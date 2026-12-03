import { Client, GatewayIntentBits, Collection } from 'discord.js';
import { join } from 'path';
import { Command } from './Command';
import { Event } from './Event';
import { Loader } from './Loader';
import { logger } from '../utils/logger';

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
      // Wrap every handler so no async exception escapes unhandled.
      // Discord.js event listeners must never reject — that would surface as
      // uncaughtException / unhandledRejection.
      const handler = async (...args: unknown[]) => {
        try {
          await e.execute(...args);
        } catch (err) {
          logger.error(`Event handler failed: ${e.name}`, {
            event: e.name,
            error: err instanceof Error ? err.stack : String(err),
          });
        }
      };
      if (e.once) this.once(e.name as string, handler);
      else this.on(e.name as string, handler);
    }

    await this.login(token);
  }
}
