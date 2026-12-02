# Variance

A modern Discord bot built with **discord.js v14**, **TypeScript**, and a decorator-based architecture for clean, maintainable command and event handling.

---

## ✨ Features

- **Decorator-based commands & events** — Clean syntax with `@CommandInfo` and `@EventInfo` decorators
- **Auto-loading system** — Commands and events are discovered and registered automatically from the filesystem
- **Slash commands only** — Modern Discord interactions (no legacy prefix commands)
- **Centralized error handling** — Global handlers for `uncaughtException` and `unhandledRejection`
- **Structured logging** — Timestamped logs with command execution tracking (user, guild, command name)
- **TypeScript strict mode** — Full type safety with `discord.js` types
- **Hot reload in development** — `tsx watch` for instant feedback during development

---

## 📦 Project Structure

```
src/
├── commands/           # Slash command implementations
│   ├── EchoCommand.ts  # Example: repeats user input
│   └── PingCommand.ts  # Example: responds with "Pong!"
├── core/               # Core framework classes
│   ├── BotClient.ts    # Extended Discord Client with auto-loader
│   ├── Command.ts      # Abstract base class for commands
│   ├── Event.ts        # Abstract base class for events
│   ├── Loader.ts       # Filesystem-based module loader
│   └── decorators.ts   # @CommandInfo / @EventInfo decorators
├── events/             # Discord event handlers
│   ├── InteractionCreateEvent.ts  # Command dispatch + logging
│   └── ReadyEvent.ts             # Startup logging
├── utils/              # Utilities
│   ├── errorHandler.ts # Global error handlers
│   └── logger.ts       # Timestamped console logger
├── deploy.ts           # Slash command deployment script
└── index.ts            # Entry point
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js ≥ 18** (see `engines` in `package.json`)
- A Discord **Bot Token** from the [Developer Portal](https://discord.com/developers/applications)

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd Variance

# Install dependencies
npm install

# Configure environment
cp .env.example .env  # Then edit .env with your token
```

### Environment Variables

Create a `.env` file in the project root:

```env
DISCORD_TOKEN=your_bot_token_here
```

---

## 🛠 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start bot in development mode with hot reload (`tsx watch`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run compiled bot from `dist/` |
| `npm run typecheck` | Type-check without emitting files |
| `npm run deploy` | Register slash commands with Discord (run after adding commands) |

---

## ➕ Adding a New Command

Create a file in `src/commands/` (e.g., `MyCommand.ts`):

```ts
import { ChatInputCommandInteraction } from "discord.js";
import { Command } from "../core/Command";
import { CommandInfo } from "../core/decorators";

@CommandInfo({
  name: "mycommand",
  description: "Description shown in Discord",
  configure: (builder) =>
    builder.addStringOption((opt) =>
      opt.setName("input").setDescription("User input").setRequired(true)
    ),
})
export default class MyCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    const input = i.options.getString("input", true);
    await i.reply(`You said: ${input}`);
  }
}
```

**That's it.** The loader auto-discovers and registers it on startup.

> **After adding commands**, run `npm run deploy` to push them to Discord.

---

## 📡 Adding a New Event

Create a file in `src/events/` (e.g., `GuildCreateEvent.ts`):

```ts
import { Event } from "../core/Event";
import { EventInfo } from "../core/decorators";

@EventInfo("guildCreate")
export default class GuildCreateEvent extends Event<"guildCreate"> {
  execute(guild) {
    this.client.logger?.info?.(`Joined new guild: ${guild.name} (${guild.id})`);
  }
}
```

Events are auto-registered. Use `once: true` in `@EventInfo` for one-time events (e.g., `clientReady`).

---

## 🛡 Error Handling & Logging

### Global Handlers (in `src/utils/errorHandler.ts`)

- **`uncaughtException`** — Logs full error + stack, exits process
- **`unhandledRejection`** — Logs rejection reason + stack

### Logger (in `src/utils/logger.ts`)

```ts
import { logger } from "./utils/logger";

logger.info("Bot started");
logger.warn("Something unusual");
logger.error("Operation failed", { context: "details" });
logger.command("ping", "123456", "User#1234", "987654", "My Server");
```

**Output format:**
```
[2025-01-15 14:32:10.123] INFO  Bot started
[2025-01-15 14:32:15.456] WARN  Something unusual
[2025-01-15 14:32:20.789] ERROR Operation failed {"context":"details"}
[2025-01-15 14:32:25.001] INFO  Command executed {"command":"ping","user":{"id":"123456","username":"User#1234"},"guild":{"id":"987654","name":"My Server"}}
```

---

## 🔧 Configuration

### TypeScript

Configured in `tsconfig.json` with:
- `strict: true`
- `module: NodeNext` / `moduleResolution: NodeNext`
- Decorators enabled (`experimentalDecorators: true`)
- Source maps for debugging

### Discord Intents

Default: `GatewayIntentBits.Guilds` (in `BotClient.ts`). Add more as needed:

```ts
super({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});
```

---

## 📄 License

ISC — see `package.json` for details.

---

## 👤 Author

**rivldy** — [GitHub](https://github.com/rivldy) (or your preferred link)