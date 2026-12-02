import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js"
import { COMMAND_META, CommandOptions } from "./decorators";

export abstract class Command {
  readonly data: SlashCommandBuilder;

  constructor() {
    const meta = (this.constructor as any)[COMMAND_META] as CommandOptions | undefined;
    if (!meta) throw new Error(`${this.constructor.name} not using @CommandInfo`);
    this.data = new SlashCommandBuilder()
      .setName(meta.name)
      .setDescription(meta.description)
    meta.configure?.(this.data);
  }

  abstract execute(i: ChatInputCommandInteraction): Promise<void>;
}
