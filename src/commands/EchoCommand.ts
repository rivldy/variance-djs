import { ChatInputCommandInteraction } from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";

@CommandInfo({
  name: "echo",
  description: "Repeating text",
  configure: (b) =>
    b.addStringOption((o) =>
      o.setName("text").setDescription("Text").setRequired(true)
    ),
})
export default class EchoCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    await i.reply(i.options.getString("text", true));
  }
}
