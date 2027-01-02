# Rhunebot — Implementation Plan

*Current as of 2027-01-01. Supersedes the v0.2 plan (SQLite-era), which is kept
in git history.*

## What this is

Rhunebot is a Discord bot for **async, play-by-post** play of the *Rhune* TTRPG.
It tracks the character sheet and the realm, rolls dice, and serves the move
reference.

**Stack:** discord.js v14 + PocketBase. Node, CommonJS. Deployed on Fly.io
(`rhune-bot`).

**The bot mirrors the rules, it doesn't lead them.** The rules live in the
`rhune-ttrpg` vault; when they move, the bot follows.

## Architecture

- **Slash commands** — `commands/*.js`, each exporting `{ data, execute }`.
  Registered on startup (`Routes.applicationCommands`, or guild-scoped when
  `GUILD_ID` is set).
- **Library layer** — `lib/*.js`. Records + persistence (`*_pb.js`), schemas,
  embed/view builders, the dice engine, the move data, and generated data.
- **State** — PocketBase, one shared instance for all guilds. No local DB.
  See `README.md` for the collection list.
- **Generated data** — `lib/asset_catalog.js`, `lib/move_triggers.js`,
  `lib/site_links.js`, and the dice images come from `scripts/gen-*.js`, which
  read the rules vault. Don't hand-edit; regenerate.
- **Tests** — `test/`, Node's built-in runner. CI runs lint + test on PRs and
  on `main`.

## Where it stands

The **B1–B4 rebuild is done** (the `feat/b2-realm-sheet` line of work). See
`BUILD-BRIEF.md` for the brief and `BOT-SCOPE.md` in the vault for the scope.

- **B1 — Character model on assets.** ✅ Playbooks, traits, and `traits_data`
  are gone. The character record is asset-shaped; the sheet and the add/remove
  asset flow are live.
- **B2 — The realm sheet.** ✅ `/realm` (create · sheet · set/mod · debilities ·
  lists), one realm per guild, GM-tracked.
- **B3 — Moves refresh.** ✅ The three missing moves (Aid · Struggle as One ·
  Persuade-vs-PCs) are in; "steading" is swept to "realm"; the trigger
  generator points at the current vault layout.
- **B4 — Dice.** ✅ The retired pool/community engine is gone; a multi-die roll
  shows its sum so the band reads at a glance.

**The v1 bar** (Kaia, 2026-12-24): character sheet (on assets) + realm sheet +
rolls + moves. That bar is met.

## Open items

- **Deploy the rebuilt bot.** The live bot runs the pre-rebuild rules. The B1–B4
  work is on a branch, not yet deployed.
- **Create `rhune_realms` by hand** on the hosted PocketBase before `/realm`
  works live. There is no migration tooling — the schema is applied manually.
  Fields: `guild_id` (text), `name` (text), `stats` (json), `surplus` (number),
  `debilities` (json), and `resources` / `fortifications` / `holdings` /
  `improvements` / `residents` (json).
- **The deployed-bot rule gap.** Until the rebuild ships, the bot disagrees with
  the site on the realm and the moves. A known, chosen gap.

## Conventions

- **Feature branches + PRs.** `main` is protected and deploys.
- **Generated files are regenerated, not edited.**
- **The `chance` library is the only RNG.**
- **No local database.** PocketBase is the source of truth.
