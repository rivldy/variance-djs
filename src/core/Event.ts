import type { ClientEvents } from "discord.js";
import type { BotClient } from "./BotClient";
import { EVENT_META, EventOptions } from "./decorators";

export abstract class Event<K extends keyof ClientEvents = keyof ClientEvents> {
  readonly name: K;
  readonly once: boolean;

  constructor(protected client: BotClient) {
    const meta = (this.constructor as any)[EVENT_META] as EventOptions<K> | undefined;
    if (!meta) throw new Error(`${this.constructor.name} is not using @EventInfo`);
    this.name = meta.name;
    this.once = meta.once ?? false;
  }

  abstract execute(...args: ClientEvents[K]): void | Promise<void>;
}
