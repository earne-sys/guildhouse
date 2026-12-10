# The Guildhouse

*Find your fellowship. Build your legacy.*

A persistent medieval fantasy civilisation for iOS and Android: a social idle strategy RPG where
everything a character does becomes verified history, and that history decides what the
character can say, wear and claim. Design: **GDD 0.1** (8 December 2026).

This repository is **App 0.1, the Prototype**: character creation, professions and paths,
resource gathering, smithing and inventory, built on the foundations the rest of the year needs.

<p>
  <img src="docs/images/adventure.png" width="190" alt="Adventure tab" />
  <img src="docs/images/action.png" width="190" alt="Choosing how long to chop birch" />
  <img src="docs/images/result.png" width="190" alt="Result after forging an iron axe" />
  <img src="docs/images/chronicle.png" width="190" alt="The character's chronicle" />
</p>

## What's in App 0.1

- **Accounts and character creation.** Email sign-in, so a character survives reinstalls and
  phone changes. A layered portrait, a name, and a start in Eldenford, the Greenlands, as an
  ordinary traveller with 25 coins and worn tools.
- **Six professions.** Woodcutting, Mining, Fishing, Herbalism, Exploration and Smithing:
  20 gathering activities and 14 smithing recipes.
- **Choose your path.** Every character picks a primary profession (Blacksmith, Miner,
  Woodcutter, Fisherman, Explorer or Herbalist) and a secondary specialisation. All skills start
  at 1; the profession goes to 99, the specialisation to 60, everything else to 40. Specialist
  work and some Earned Words need the path, not just the level. Paths can be changed freely for
  7 days; experience above a new limit is archived, never lost. Merchant (0.2), Scholar (0.3),
  Diplomat (0.4) and Warrior (0.5) open later.
- **Titles.** 15 named titles per profession, from Forge Apprentice to Living Anvil, held by
  active level: general skills reach the level-40 title, a specialisation the level-60 one, and
  only the profession goes higher. Every title earned stays in the character's record; the
  Titles screen shows what's earned, current, next and out of reach. Historical titles (first
  in the world) are prepared for persistent worlds.
- **Timed activities on server time.** Choose 15 minutes to 10 hours; the activity runs on the
  server while the app is closed. Collect when it's done, or stop early and keep what's finished.
  Collecting is exactly-once: a double tap or a reconnect can never pay twice.
- **The Smithing loop** from GDD ch. 7: ore → bars → better tools → faster gathering. Tools are
  unique items that remember who forged them.
- **Inventory**, **village contracts** (NPC requests for coins) and **Earned Words**: lines a
  character can speak only because of what they actually did.
- **A permanent Chronicle** and a structured, append-only history (events, counters,
  achievements, Earned Words) ready for shared memories, Echoes of History and legacy.
- Guild, Tavern and World tabs, locked and labelled with the version that opens them.

## Quick start (no Supabase needed)

You need Node.js 20 or newer, and the **Expo Go** app on your phone if you want to play there.

```bash
npm install
npm run local        # starts the local backend and prints the .env values to use
cp .env.example .env # then paste those values into .env
npx expo start       # press w for the browser, or scan the QR code with Expo Go
```

The local backend runs the real database migrations on PGlite (Postgres in WebAssembly) and
answers the same API as Supabase. Your phone must be on the same Wi-Fi as your computer. With
`EXPO_PUBLIC_LOCAL_BACKEND=true`, the Adventure tab shows developer buttons that skip time.

## Connect a Supabase project

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard's Authentication settings, keep the **Email** provider on. While developing
   you can turn off **Confirm email** so new accounts can sign in straight away.
3. Open the **SQL editor**, paste the whole of `supabase/setup.sql` and run it **once**.
4. From the project's API settings, copy the **project URL** and the **publishable key** into
   `.env` (see `.env.example`). Never put the secret `service_role` key in the app.
5. Restart Expo with `npx expo start --clear`.

Later changes:

- **Schema or rules:** add a *new* file in `supabase/migrations/` (never edit one that has already
  run) and run it in the SQL editor, or use the Supabase CLI (`npx supabase link`, then
  `npx supabase db push`).
- **Game content:** edit `src/content/`, run `npm run content`, then run `supabase/seed.sql` in the
  SQL editor. The seed is safe to run again and again.

## Commands

| Command | What it does |
|---|---|
| `npx expo start` | Start the app (Expo Go, browser, emulators) |
| `npm run local` | Local backend on port 54321 (data kept in `.local-db/`; delete it to start over) |
| `npm run content` | Regenerate `supabase/seed.sql`, `supabase/setup.sql` and the content version |
| `npm test` | 76 tests: content integrity, game rules, paths, titles and security on a real Postgres |
| `npm run typecheck` | TypeScript for the app and for the Node tools |
| `npm run check` | All of the above; run it before every pull request |

## How it fits together

```
 Expo app (React Native + TypeScript)                Supabase
 ┌──────────────────────────────────┐   RPC   ┌───────────────────────────────────┐
 │ screens  → hooks (src/state)     │ ──────► │ public.* game functions           │
 │          → api (zod-validated)   │ ◄────── │   (SECURITY DEFINER, server time) │
 │ content (names, icons, previews) │  state  │ game_private.* helpers            │
 └──────────────────────────────────┘         │ Postgres tables + RLS (read-only) │
          ▲                                   └───────────────────────────────────┘
          │ src/content/*.ts ── npm run content ──► supabase/seed.sql
```

- **The server decides.** Clients can read their own rows and nothing else, and can write
  nothing. Every change goes through a game function that checks the player, locks their
  character, uses server time and writes history in the same transaction.
- **Content is data.** Skills, items, actions, recipes, contracts, achievements and Earned Words
  live in `src/content/`. The app reads them for names and previews; the generator turns the same
  data into the seed the server's rules use, so the two can't drift (the app warns if they do).
- **History is append-only.** See [docs/history-model.md](docs/history-model.md).
- **Text by id.** The server sends ids and numbers; the app translates (`src/i18n/en.json`).
  Polish and Turkish can be added as `pl.json` / `tr.json`.

```
src/app/          screens (Expo Router)            supabase/migrations/  schema, security, rules, grants
src/components/   theme-aware building blocks      supabase/seed.sql     generated content
src/content/      game data (single source)        local-backend/        PGlite + Supabase-like API
src/state/        hooks: game state and actions    scripts/              content generator
src/api/          typed API calls and contracts    tests/                vitest suites
src/i18n/         translations                     docs/                 guides and decisions
```

## Docs

- [docs/design.md](docs/design.md): the design rules every feature must follow, and what GDD 0.2
  should add
- [docs/your-turn.md](docs/your-turn.md): the three screens to build next (Earned Words,
  Inventory, Village Contracts), with steps and acceptance criteria
- [docs/history-model.md](docs/history-model.md): events, counters, achievements and Earned Words
- [docs/decisions.md](docs/decisions.md): what 0.1 decided, and questions for GDD 0.2

## Roadmap

| Version | Milestone | New paths | Status |
|---|---|---|---|
| **App 0.1 · Prototype** | Individual progression: character creation, professions and paths, gathering, inventory | Blacksmith, Miner, Woodcutter, Fisherman, Explorer, Herbalist | **in progress** |
| App 0.2 · The Founding | Guild creation and settlement construction; guild economy and trading | Merchant | |
| App 0.3 · The Tavern | Earned Words, character interactions, social discovery; libraries and research | Scholar | |
| App 0.4 · The Fellowship | Diplomacy, tavern visits, alliances | Diplomat | |
| App 0.5 · The Frontier | World map, territorial ownership, expansion; individual combat | Warrior | |
| App 0.6 · The Age of Banners | Guild warfare, combat probability, strategic preparation | | |
| App 0.7 · The Fall | Homeland destruction, refugees, executions, permadeath | | |
| App 0.8 · The Legacy | Dynasties, succession, historical memories, restoration (dynasties are already recorded) | | |
| App 0.9 · Beta | Balancing, testing, optimisation, monetisation | | |
| App 1.0 · The First Age | Official iOS and Android release | | |

All names, art and lore are original placeholders. Working names from the GDD still need the
trademark and store review it describes (ch. 3) before release.
