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

function formatMessage(entry: LogEntry): string {
  const level = entry.level.toUpperCase().padEnd(5);
  const meta = entry.meta ? ` ${JSON.stringify(entry.meta)}` : '';
  return `[${entry.timestamp}] ${level} ${entry.message}${meta}`;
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
      command: commandName,
      user: { id: userId, username },
      guild: guildId ? { id: guildId, name: guildName } : 'DM',
    });
  },
};