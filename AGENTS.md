# AGENTS.md

Guidance for AI coding agents working on **Variance**, a Discord bot built with **discord.js v14**, **TypeScript** (strict, CommonJS output), decorator-based commands/events, and **SQLite** via `better-sqlite3`.

---

## 🛠 Commands

```bash
npm install          # also rebuilds better-sqlite3 (postinstall)
npm run dev          # tsx watch, with DB pre-check
npm run typecheck    # tsc --noEmit
npm run build        # compile to dist/
npm start            # run dist/, with DB pre-check
npm run deploy       # register slash commands
npm run rebuild:db   # fix native ABI mismatch
```

- Use **Node.js 22.12+** (`chalk@6` is ESM-only).
- There is **no test suite and no linter**. Before finishing, run `npm run typecheck` and `npm run build`. Do not claim tests passed.
- `npm run deploy` changes commands on Discord. Ask before running it.

---

## 📦 Layout

```
src/
├── commands/   # One slash command per file: <Name>Command.ts
├── events/     # One event handler per file: <Name>Event.ts
├── core/       # BotClient, Command, Event, Loader, decorators
├── config/     # Defaults and env-driven config
├── db/         # Connection, schema, repositories (all SQL lives here)
├── utils/      # Shared logic, camelCase file names
├── deploy.ts   # Slash command registration
└── index.ts    # Entry point
scripts/checkDb.js  # Plain CJS pre-flight check for better-sqlite3
```

---

## ✍️ Code Style

- 2-space indent, semicolons, trailing commas in multiline lists.
- Prefer double quotes. Some older files use single quotes; match the file you edit and do not reformat unrelated code.
- `PascalCase` for classes, `camelCase` for functions, `UPPER_SNAKE_CASE` for constants.
- Use `import type` / inline `type` for type-only imports. Relative imports, no extensions, no path aliases.
- Use `/** */` JSDoc on exported helpers; explain **why**, not what.
- Code, comments, and user-facing bot messages are in **English**.

---

## ➕ Commands and Events

The loader picks up every `.ts`/`.js` file in `commands/` and `events/`. No manual registration. Do not put helper files there.

```ts
@CommandInfo({
  name: "mycommand",
  description: "Description shown in Discord",
  configure: (b) =>
    b.addStringOption((o) => o.setName("input").setDescription("User input").setRequired(true)),
})
export default class MyCommand extends Command {
  async execute(i: ChatInputCommandInteraction) {
    await i.reply(i.options.getString("input", true));
  }
}
```

- Events use `@EventInfo("eventName", once)` and extend `Event<"eventName">`. The arguments are positional, not an object.
- Slash commands only. No prefix commands.
- A new event may need a new gateway intent in `BotClient.ts`. Flag privileged intents to the user.
- Keep the error handling in `BotClient.start` and `InteractionCreateEvent`.
- Call `deferReply` before work that may take more than 3 seconds.

---

## 🛡 Moderation Commands

Follow the order used in `KickCommand.ts`:

1. `requireModeration(i)`: guild, mod-log, and permission gate. Return if `null`.
2. `requireModTarget(i, ctx)` for member targets: role rank guard.
3. `isProtectedTarget(target, selfId(i))`: never act on the bot or owner.
4. `canUseModCommand(guild, member, flag)` for the command's permission.
5. Perform the Discord action.
6. Reply with `replyEmbed`.
7. `postReport` with `reportEmbed`.
8. `recordModeration`.
9. `dmNotify` the target, where relevant.

- Errors and permission denials are **ephemeral**.
- Use `errorEmbed`, `warnEmbed`, `replyEmbed`, and colors from `utils/theme.ts`. No new hardcoded colors.
- Prefer `MessageFlags.Ephemeral` over the literal `64` in new code.
- Database writes and DMs are best-effort: log failures, never block the action.
- A new action type must be added to `ModAction` in **both** `db/moderationRepo.ts` and `utils/moderation.ts`, plus `reportEmbed` titles and `accentFor`.

---

## 🗄 Database

- Use `getDb()`; `initDb()` runs once in `index.ts`.
- Keep SQL in `src/db/` and bind values as parameters.
- Schema changes must be additive and safe on existing databases (`CREATE TABLE IF NOT EXISTS`, or check `PRAGMA table_info` before `ALTER TABLE`).
- `snake_case` columns map to `camelCase` TypeScript fields.

---

## ⚙️ Config and Logging

- Keep `import "dotenv/config"` first in `index.ts`.
- Document new env vars in `.env.example`.
- Use `logger` from `utils/logger.ts` with a metadata object, not `console.log` (startup banner and `deploy.ts` are exceptions).
- Env vars: `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `MOD_LOG_CHANNEL_ID`, `ADMIN_ROLE_ID`, `VAR_DB_PATH`, `NODE_ENV`, `AUTOMOD_*`.
- Mod-log channel priority: database, then `MOD_LOG_CHANNEL_ID`. There is **no** system channel fallback.
- Never commit `.env`, tokens, or `*.db*` files.

---

## 🔀 Git

- Conventional Commits: `feat:`, `fix:`, `docs:`, `style:`.
- Explain the reason and verification in the body for non-trivial changes.
- Work on a `feature/<name>` branch and merge through a pull request.
- Update `README.md` when commands, env vars, or behavior change.
