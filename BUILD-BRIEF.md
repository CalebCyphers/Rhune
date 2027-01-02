# BUILD-BRIEF — B1–B4 (the bot re-found)

*Prepared by Kane · 2026-12-24 · for Kaia's calls. Companion to the rules vault's `BOT-SCOPE.md`.*

> **Status (2027-01-01): DONE.** All four phases shipped on the
> `feat/b2-realm-sheet` branch — B1 (asset character model) · B2 (realm sheet) ·
> B3 (moves refresh) · B4 (dice). 127 tests passing, lint clean. This brief is
> kept as the plan of record; see `IMPLEMENTATION_PLAN.md` for the current state
> and the remaining open items (deploy the rebuild; create `rhune_realms`).

---

## 0. Where this comes from

The ruleset is **coherent and complete** (the W7 gate passed 2026-12-24). The bot is the last piece, and it is **downstream of the rules** — it mirrors them, it doesn't lead them. This brief turns `BOT-SCOPE.md` into a build plan.

**What exists today:** `/data/.openclaw/workspace/Rhune` — discord.js v14 + PocketBase, ~7,800 lines across ~32 files, **49 tests passing**, deployed live (`rhune-bot.fly.dev`). Commands: `/roll` · `/coinflip` · `/char` · `/move` · `/notes`.

**The problem:** the character model is built on **playbooks** (deprecated) and **traits** (deleted). Assets — the thing that replaced them — have almost no support. It's a vocabulary for a game that moved.

---

## 1. Kaia's calls (2026-12-24)

| # | Call | Decision |
| --- | --- | --- |
| B1 | Character model | **Clean rewrite** — rebuild the asset layer from scratch, not an in-place patch |
| B2 | Realm sheet | **Port it fresh** from the rules |
| B3 | Rolls & moves | **Fold in** the new moves (Aid · Struggle as One · Persuade-vs-PCs) |
| B4 | Remaining needs | **Clean dice interface.** No community roller. Deprivation dropped (in-fiction) |
| — | Order | **B1 → B2 → B3 → B4**, one branch/PR per chunk |
| — | Database | **Keep PocketBase** |

---

## 2. The staleness map (what must die, what survives)

**Must go:**
- `lib/playbooks.js` (1,419 lines — the largest file) → replaced by **assets**.
- `lib/traits.js` + `lib/traits_data.js` → **traits are deleted**.
- The `playbook` field + `choices` blob on the character record.
- `load_current` / `load_max` (the old Load sheet) → **Preparation** (party-wide, not per-character).
- `pool_strip.js` (the retired stat-dice engine).

**Survives:**
- The **dice engine** (2d6+stat, adv/dis, Die of Fate) — the core loop is unchanged.
- The **roll bands** (10+/7–9/6−) and the global **XP-on-6−** rule.
- The sheet core: **stats · HP · debilities · XP**.
- The **moves reference + triggers**.
- The async design (OOC/IC, by-post) and all the engineering scaffolding (tests, CI, deploy).

---

## 3. The target character model

The current record carries `playbook` + a `choices` blob (background, instinct, traits, moves, possessions). The new record is **asset-shaped**:

```
guild_id, owner_user_id, name          (unchanged scoping)
stats        { STR, DEX, CON, INT, WIS, CHA }   −1…+3, fixed for life
hp, hp_max   (hp_max default 16)
xp           (default 0)
assets       [ { type: 'path'|'companion', key, name, unlocked: [0, 2] } ]   ← the identity layer
deed_assets  [ earned, unlocked in play ]
instinct     one word (Ambition, Compassion, …)
appearance   { age, voice, build, bearing }
bond         what you're fighting for (bond to the realm)
background   backstory roll/pick
special_possessions []
debilities   []  (weakened · dazed · miserable)
```

**Creation flow** (mirrors `RULES/character-creation.md`): **assets before stats** → 2 Paths + 1 asset → persona table (d20, *suggests* Paths) → backstory → bond → stats → HP → Instinct/Appearance → name → possessions. The realm step sits between Part 1 and Part 2.

**Source of truth for asset data:** `RULES/assets/` in the rules vault (77 Paths · 9 Companions · 16 Deeds, one page each, cross-linked). The bot needs a machine-readable mirror of that deck (see B1a).

---

## 4. The phases

Each phase is a reviewable stop. B1 is split into four chunks because it's ~3,900 lines of character-layer code.

### B1 — Re-found the character model on assets

- **B1a — Data model.** The character record shape + `lib/characters_pb.js`. Swap `playbook`/`choices`/traits for the asset shape above. Define the machine-readable asset catalog (mirroring `RULES/assets/`). Foundational — everything reads from it.
- **B1b — Creation wizard.** Rebuild `lib/create_wizard.js` to the current flow (assets → stats → persona → instinct/appearance → bond). Retire the playbook/trait steps.
- **B1c — Sheet + embed.** `lib/character_embed.js` + `lib/sheet_buttons.js`: render assets instead of playbook/traits. Wire asset names to their rules-site pages.
- **B1d — Edit views + cleanup.** `lib/edit_views.js` + `lib/edit_ops.js`, then **delete** `playbooks.js`, `traits.js`, `traits_data.js`. Update `index.js` imports.

### B2 — The realm sheet
Port the realm fresh: four stats (Fortunes · Population · Prosperity · Defenses), **Surplus**, three debilities (diminished · lacking · malcontent), holdings as pure fiction, improvements. Mirror `RULES/03-homefront-keep/realm-sheet.md` + `realm-stats.md`. Replaces "steading".

### B3 — Rolls & moves refresh
Pass the move data against the current moveset. Confirm the **12+ tier**, **XP-on-6−**, and the **Preparation pool** (party-wide). Fold in the three new moves (**Aid · Struggle as One · Persuade-vs-PCs**). Drop the dead stat-dice code.

### B4 — The remaining bot-needs
A **clean, easy dice-rolling interface**. Whatever else the register shows open. *(No community roller. No deprivation.)*

---

## 5. v1 bar (Kaia, confirmed 2026-12-24)

**Character sheet (on assets) + realm sheet + rolls + moves.** That's "done" for the next playtest.

---

## 6. Risks

- **The deployed bot runs old rules.** If a playtest happens before the rebuild, the bot will disagree with the site. A known, chosen gap.
- **No migration tooling.** PocketBase schema lives on the hosted instance (`the-crucible-database.fly.dev`); there's no `pb_migrations/` in the repo. B1a must document the collection changes for manual application.
- **`Rhune/` is a separate repo.** Its own branch/PR discipline (which it already has).
