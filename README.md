# Variance

A modern Discord bot built with **discord.js v14**, **TypeScript**, and a decorator-based architecture for clean, maintainable command and event handling.

---

## ✨ Features

- **Decorator-based commands & events** — Clean syntax with `@CommandInfo` and `@EventInfo` decorators
- **Auto-loading system** — Commands and events are discovered and registered automatically from the filesystem
- **Slash commands only** — Modern Discord interactions (no legacy prefix commands)
- **Moderation suite** — `kick`, `ban`, `timeout`, and `purge` commands with permission gating and admin log reporting
- **Auto-Modulation** — Detects phishing links, profanity spam, and excessive mentions; auto-deletes offending messages and reports to a dedicated admin log channel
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
│   ├── PingCommand.ts  # Example: responds with "Pong!"
│   ├── KickCommand.ts  # Moderation: kick a member
│   ├── BanCommand.ts   # Moderation: ban a member
│   ├── TimeoutCommand.ts # Moderation: temporary mute
│   └── PurgeCommand.ts   # Moderation: bulk-delete messages
├── core/               # Core framework classes
│   ├── BotClient.ts    # Extended Discord Client with auto-loader
│   ├── Command.ts      # Abstract base class for commands
│   ├── Event.ts        # Abstract base class for events
│   ├── Loader.ts       # Filesystem-based module loader
│   └── decorators.ts   # @CommandInfo / @EventInfo decorators
├── config/             # Runtime configuration
│   └── automod.ts      # Auto-mod thresholds, profanity list, phishing patterns
├── events/             # Discord event handlers
│   ├── InteractionCreateEvent.ts  # Command dispatch + logging
│   ├── MessageCreateEvent.ts      # Auto-modulation on new messages
│   └── ReadyEvent.ts             # Startup logging
├── utils/              # Utilities
│   ├── errorHandler.ts # Global error handlers
│   ├── logger.ts       # Timestamped console logger
│   ├── automod.ts      # Pure violation-detection logic (phishing/profanity/mentions/spam)
│   ├── moderation.ts   # Permission checks, log-channel resolution, report embeds
│   └── spamTracker.ts  # Per-guild sliding-window message counter
├── deploy.ts           # Slash command deployment script
└── index.ts            # Entry point
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js ≥ 22.12** (see `engines` in `package.json`)
- A Discord **Bot Token** from the [Developer Portal](https://discord.com/developers/applications)

### Installation

```bash
# Clone the repository
git clone https://github.com/rivldy/variance-djs
cd variance-djs

# Install dependencies
npm install

# Configure environment
cp .env.example .env  # Then edit .env with your token
```

### Environment Variables

Create a `.env` file in the project root:

```env
# Required
DISCORD_TOKEN=your_bot_token_here

# Optional — moderation / auto-mod
# Channel that receives moderation + auto-mod reports (admin log).
# Used when no channel is saved with /modlog set. There is no other fallback.
MOD_LOG_CHANNEL_ID=
# Role whose members may run moderation commands and change moderation settings.
ADMIN_ROLE_ID=
# Auto-mod tuning (defaults shown)
AUTOMOD_MAX_MESSAGES_PER_WINDOW=5
AUTOMOD_SPAM_WINDOW_MS=5000
AUTOMOD_MAX_MENTIONS=3
AUTOMOD_PROFANITY_THRESHOLD=1
AUTOMOD_DELETE_OFFENDING=true

# Optional — where the SQLite database file lives (default: ./variance.db)
VAR_DB_PATH=
```

> **Note:** `Client ID` (`CLIENT_ID`) and `GUILD_ID` are used by `npm run deploy`.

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

## 🛡 Moderation & Auto-Mod

### Slash Commands

| Command | What it does | Permission required |
|---------|--------------|---------------------|
| `/kick` | Kicks a member (optionally with a reason) | `Kick Members` or an allowed role |
| `/ban` | Bans a member, optionally deleting up to 7 days of messages | `Ban Members` or an allowed role |
| `/unban` | Lifts a ban on a user | `Ban Members` or an allowed role |
| `/timeout` | Temporarily mutes a member for 1m → 1w | `Moderate Members` or an allowed role |
| `/untimeout` | Removes an active timeout from a member | `Moderate Members` or an allowed role |
| `/purge` | Bulk-deletes up to 100 recent messages (optionally one member's) | `Manage Messages` or an allowed role |

Every action is **permission-gated** (owner, `Administrator`, the listed permission, or an allowed role:
`ADMIN_ROLE_ID` or one added with `/modconfig add`)
and writes a formatted report to the admin log channel. The bot can never moderate itself
or the guild owner.

**DM notifications:** whenever a mod or admin runs any moderation command
(`/kick`, `/ban`, `/unban`, `/timeout`, `/untimeout`), the bot also sends a private
message to the affected user explaining the action and reason. DMs are best-effort —
if the user has DMs disabled, the send fails silently and is logged; the moderation
action itself is never blocked.

### Persistence (SQLite)

Every moderation action — manual commands and auto-modulation — is written to an
embedded SQLite database (default `./variance.db`, override with `VAR_DB_PATH`).
The schema is a single `moderation_records` table:

| Column | Meaning |
|--------|---------|
| `id` | Auto-increment PK |
| `action` | `kick` / `ban` / `unban` / `timeout` / `untimeout` / `purge` / `automod` |
| `guild_id`, `actor_id`, `actor_name` | Who did it, in which server |
| `target_id`, `target_name` | Who was affected |
| `reason` | The supplied reason |
| `data` | JSON, action-specific (e.g. purge count, ban `deleteMessageDays`, timeout duration, auto-mod violation codes) |
| `created_at` | ISO timestamp |

Queries are exposed in `src/db/moderationRepo.ts`:

```ts
import { queryModerationRecords, countModerationRecords } from "./db/moderationRepo";

// all timeout records for a guild, newest first
const records = queryModerationRecords({ action: "timeout", guildId: "…" });
const n = countModerationRecords({ targetId: "…" });
```

The DB is opened automatically at startup (`src/db/database.ts`) and closed on
`SIGINT`. Writes are best-effort — a database error is logged and never blocks
the moderation action. The `.db`, `.db-wal`, `.db-shm` files are git-ignored.

### Auto-Modulation

The `messageCreate` event scans every non-bot, non-admin message for:

- **Phishing links** — suspicious domains, shorteners, and `discord.gg` invite patterns
- **Profanity spam** — configurable word list, with separator-obfuscation handling (`f.u.c.k`)
- **Excessive mentions** — more than `AUTOMOD_MAX_MENTIONS` user/role/@everyone mentions
- **Message spam** — more than `AUTOMOD_MAX_MESSAGES_PER_WINDOW` messages within the window

On a violation the bot **deletes the offending message** (if enabled) and posts a
report embed to the admin log channel. All thresholds and the profanity list live in
`src/config/automod.ts`; detection logic is pure and unit-testable in `src/utils/automod.ts`.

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

Enabled in `BotClient.ts`: `Guilds`, `GuildMessages`, and `MessageContent`.

```ts
super({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});
```

> ⚠️ `MessageContent` is a **privileged intent**. Enable it in the
> [Developer Portal](https://discord.com/developers/applications)
> (Bot → Privileged Gateway Intents → Message Content) or auto-modulation
> will only see message metadata, not text.

### Native module (SQLite)

The moderation database uses **better-sqlite3** (v12), a native addon.

**If you get an error like** `compiled against a different Node.js version
using NODE_MODULE_VERSION …` **or** `Could not locate the bindings file`,
your installed binary doesn't match your current Node version. Fix:

```bash
npm rebuild better-sqlite3   # or: npm run rebuild:db
```

- better-sqlite3 **v12 ships prebuilt binaries** for Node 20 and newer
  (linux, macOS, Windows, glibc & musl), so the rebuild usually just
  downloads the right one — no C/C++ toolchain needed.
- `npm install` / `npm ci` auto-runs this via a `postinstall` hook.
- `npm run dev` / `npm start` run a pre-check (`scripts/checkDb.js`) that
  auto-rebuilds on mismatch instead of crashing.
- Only if no prebuilt binary exists for your platform does it compile from
  source, which then requires a C/C++ toolchain + Python.

---

## 📄 License

ISC — see `package.json` for details.

---

## 👤 Author

**rivldy** — [GitHub](https://github.com/rivldy)
