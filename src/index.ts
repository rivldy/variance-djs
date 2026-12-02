import { BotClient } from './core/BotClient';
import { setupGlobalErrorHandlers } from './utils/errorHandler';
import { logger } from './utils/logger';
import figlet from 'figlet';
import "dotenv/config";

setupGlobalErrorHandlers();

console.log(figlet.textSync('Variance', { font: 'Standard', horizontalLayout: 'default' }));
logger.startup('Starting Variance...');
new BotClient().start(process.env.DISCORD_TOKEN!);
