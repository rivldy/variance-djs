import { BotClient } from './core/BotClient';
import "dotenv/config";

new BotClient().start(process.env.DISCORD_TOKEN!);
