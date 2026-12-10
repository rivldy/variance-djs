// Must stay first: other modules read env vars when they are imported.
import "dotenv/config";
import { BotClient } from './core/BotClient';
import { setupGlobalErrorHandlers } from './utils/errorHandler';
import { logger } from './utils/logger';
import { initDb, closeDb } from './db/database';
import figlet from 'figlet';

setupGlobalErrorHandlers();

console.log(figlet.textSync('Variance', { font: 'Standard', horizontalLayout: 'default' }));
logger.startup('Starting Variance...');
initDb();

// Gracefully flush the SQLite WAL on exit.
process.on('SIGINT', () => {
  logger.info('Shutting down...');
  closeDb();
  process.exit(0);
});

new BotClient().start(process.env.DISCORD_TOKEN!);
