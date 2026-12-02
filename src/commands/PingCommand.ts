import { ChatInputCommandInteraction } from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";

@CommandInfo({ name: "ping", description: "Pong!" })
export default class PingCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    await i.reply("Pong!");
  }
}
