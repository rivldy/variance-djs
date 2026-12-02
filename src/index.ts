import { BotClient } from './core/BotClient';
import { setupGlobalErrorHandlers } from './utils/errorHandler';
import { logger } from './utils/logger';
import "dotenv/config";

setupGlobalErrorHandlers();

logger.info('Starting bot...');
new BotClient().start(process.env.DISCORD_TOKEN!);
