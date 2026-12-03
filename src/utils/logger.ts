import chalk, {type ChalkInstance} from 'chalk';

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

function formatTimestamp(): string {
  const now = new Date();
  return now.toISOString().replace('T', ' ').substring(0, 23);
}

const levelColors: Record<LogLevel, ChalkInstance> = {
  info: chalk.blue,
  warn: chalk.yellow,
  error: chalk.red,
  debug: chalk.gray,
};

const levelLabels: Record<LogLevel, string> = {
  info: 'INFO ',
  warn: 'WARN ',
  error: 'ERROR',
  debug: 'DEBUG',
};

function formatMessage(entry: LogEntry): string {
  const timestamp = chalk.gray(`[${entry.timestamp}]`);
  const level = levelColors[entry.level](levelLabels[entry.level]);
  const meta = entry.meta ? ` ${chalk.dim(JSON.stringify(entry.meta))}` : '';
  return `${timestamp} ${level} ${entry.message}${meta}`;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(formatMessage({ timestamp: formatTimestamp(), level: 'info', message, meta }));
  },

  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(formatMessage({ timestamp: formatTimestamp(), level: 'warn', message, meta }));
  },

  error(message: string, meta?: Record<string, unknown>) {
    console.error(formatMessage({ timestamp: formatTimestamp(), level: 'error', message, meta }));
  },

  debug(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === 'development') {
      console.log(formatMessage({ timestamp: formatTimestamp(), level: 'debug', message, meta }));
    }
  },

  command(commandName: string, userId: string, username: string, guildId: string | null, guildName: string | null) {
    this.info('Command executed', {
      command: chalk.cyan(commandName),
      user: { id: userId, username: chalk.green(username) },
      guild: guildId ? { id: guildId, name: chalk.magenta(guildName) } : chalk.dim('DM'),
    });
  },

  startup(message: string) {
    console.log(chalk.green.bold(`✓ ${message}`));
  },

  ready(message: string) {
    console.log(chalk.blue.bold(`✦ ${message}`));
  },
};