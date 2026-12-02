import type { ClientEvents, SlashCommandBuilder } from "discord.js";

export const COMMAND_META = Symbol("command");
export const EVENT_META = Symbol("event");

export interface CommandOptions {
  name: string;
  description: string;
  configure?: (builder: SlashCommandBuilder) => void;
}

export interface EventOptions<K extends keyof ClientEvents> {
  name: K;
  once?: boolean;
}

export function CommandInfo(options: CommandOptions): ClassDecorator {
  return (target) => {
    (target as any)[COMMAND_META] = options;
  };
}

export function EventInfo<K extends keyof ClientEvents>(
  name: K,
  once = false
): ClassDecorator {
  return (target) => {
    (target as any)[EVENT_META] = { name, once } satisfies EventOptions<K>;
  }
}
