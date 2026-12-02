import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { join } from 'path';
import { Loader } from './core/Loader';
import { Command } from './core/Command';

(async () => {
  const commands = await Loader.load<Command>(join(__dirname, 'commands'));
  const rest = new REST().setToken(process.env.DISCORD_TOKEN!);
  const { CLIENT_ID, GUILD_ID } = process.env;
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID!, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID!);
  await rest.put(route, { body: commands.map((c) => c.data.toJSON()) });
  console.log(`${commands.length} commands has been registered.`);
})();
