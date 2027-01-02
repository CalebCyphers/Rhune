# Rhune (Discord Bot)

Rhunebot is a Discord bot for **async, play-by-post** tabletop play — built to
support the *Rhune* TTRPG. It tracks the character sheet and the realm, rolls
dice, and serves the move reference, all in-channel.

Stack: **discord.js v14** + **PocketBase** (the shared state store). Node,
CommonJS. Deployed on Fly.io (`rhune-bot`).

- **Rules:** the `rhune-ttrpg` repository/vault. The bot mirrors the rules; it
  doesn't lead them.
- **Status:** the B1–B4 rebuild is done (character model on assets, the realm
  sheet, the moves refresh, a clean dice interface). See
  `BUILD-BRIEF.md` for the build and `AUDIT.md` for the code read-through.

---

## Slash commands

| Command | What it does |
| --- | --- |
| `/roll` | Open the roll builder: pick dice, advantage/disadvantage, then roll |
| `/coinflip` | Heads or tails |
| `/char` | Character management (create · sheet · edit · conditions) |
| `/moves` | Browse the move reference by category |
| `/notes` | View or edit a character's freeform notes |
| `/realm` | The realm sheet (GM-tracked): create · sheet · set/mod · debilities · lists |

### `/roll`
Opens a builder — pick a die type (d4–d12), a count, and optionally
**advantage** or **disadvantage**, then hit Roll.

- A multi-die roll shows the dice and their **sum**, so you can add your stat
  and read the band (10+ / 7–9 / 6−) without counting.
- Advantage/disadvantage rolls one extra die and drops the lowest/highest.

### `/char`
Per-server, and scoped to you. Most subcommands act on your **active
character** by default, or take a `target` (name or record id).

- `create` — make a character (`name`, optional `set_active`)
- `list` — your characters (`all:true` for every character in the server)
- `rename` · `delete` · `active` · `sheet`
- `set` — set absolute values (`hp`, `hp_max`, `xp`) — owner only
- `mod` — change values by deltas (`hp`, `hp_max`, `xp`) — owner only
- `condition add` / `condition remove` — track conditions

The sheet itself is button-driven: stats, HP, debilities, XP, and **assets**
(paths, companions, deeds). Asset names link to their rules-site pages.

### `/moves`
Browse the core move reference by category (Basic · Special · Follower ·
Expedition · Homefront). Each move links to its full rules text on the site.

### `/realm`
One realm per server. `create` and every mutation are **GM-only** (guild
owner); reads are open.

- `create` / `sheet` / `delete`
- `set` / `mod` — the four stats (Fortunes · Population · Prosperity ·
  Defenses) and Surplus
- `debility add` / `debility remove` — diminished · lacking · malcontent
- `list add` / `list remove` — resources, fortifications, holdings,
  improvements, residents

---

## RNG

All randomness uses the [`chance`](https://www.npmjs.com/package/chance)
library (`lib/dice.js`, `commands/coinflip.js`, `lib/id.js`). A stray
`Math.random()` or another RNG dependency is a bug — remove it and use Chance.

---

## Development

### Setup

1. Copy `.env.example` → `.env` and fill it in:

   - `BOT_TOKEN` — Discord bot token
   - `CLIENT_ID` — Discord application (client) id
   - `BOT_STATUS` — `online` · `idle` · `dnd` · `invisible`
   - `PB_URL` — PocketBase base URL (source of truth)
   - `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` — PocketBase admin auth
   - `GUILD_ID` *(optional)* — if set, commands deploy to that one guild for
     fast iteration; unset, they deploy globally

2. Install deps and run:

```bash
npm install
npm run dev            # run the bot (auto-deploys slash commands on startup)
npm run deploy:commands # deploy slash commands only
```

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `npm start` | Run the bot |
| `npm run deploy:commands` | Deploy slash commands (guild-scoped if `GUILD_ID` is set) |
| `npm run lint` | ESLint |
| `npm test` | Node's built-in test runner |
| `npm run test:watch` | Tests in watch mode |

### Tests & CI

Tests live in `test/` and run on Node's built-in runner (`node --test`). CI
(`.github/workflows/ci.yml`) runs `npm ci` → `lint` → `test` on every PR and on
pushes to `main`.

### Generated data

Some `lib/` modules are **generated from the rules vault** — don't hand-edit
them; regenerate instead:

| Generator | Output |
| --- | --- |
| `node scripts/gen-asset-catalog.js` | `lib/asset_catalog.js` (the asset deck mirror) |
| `node scripts/gen-move-triggers.js` | `lib/move_triggers.js` (move "when…" triggers) |
| `node scripts/gen-site-links.js` | `lib/site_links.js` (rules-site URLs) |
| `node scripts/gen-dice-assets.js` | the dice face images |

Each generator expects the `rhune-ttrpg` vault as a sibling directory
(`../rhune-ttrpg`).

### Repo workflow

Feature branches + PRs; `main` is protected. `main` is deployed to Fly.io.

---

## PocketBase

The bot keeps no local database — **PocketBase is the source of truth**. One
shared instance serves all guilds (`lib/pb.js` handles lazy connect, re-auth on
token expiry, and bounded retry).

Collections (overridable via env):

| Collection | Holds |
| --- | --- |
| `rhune_characters` | character records |
| `rhune_user_active_character` | each user's active character per guild |
| `rhune_character_conditions` | conditions |
| `rhune_inventory_state` | inventory |
| `rhune_realms` | the realm, one per guild |
| `rhune_roll_logs` | the roll log |

> **Schema is managed by hand.** There is no migration tooling in this repo —
> collections live on the hosted instance and must be created/edited there.

---

If you're looking for the tabletop rules, see the separate `rhune-ttrpg`
repository.
