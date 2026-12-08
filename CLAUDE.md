# The Guildhouse: notes for Claude

Burak Inanir's year-long game project (Dec 2026 → Dec 2027): a social idle strategy RPG for iOS
and Android, built version by version from the Game Design Document (GDD, versions 0.1 → 1.0)
along the app roadmap in README.md. Work split for App 0.1: Claude builds foundations and
reference screens; Burak builds the screens in docs/your-turn.md. Review his pull requests
against that file's acceptance criteria.

Also read AGENTS.md (Expo's own guidance: SDK 58, check versioned docs before using Expo APIs).

Read docs/design.md before designing or changing a feature: the game's design rules, from GDD 0.1
and Burak's design conversation. A feature that would break one is Burak's decision, not an
implementation detail: ask.

## Non-negotiable architecture

- **The server decides.** All game logic lives in Postgres functions
  (supabase/migrations/*_game_rules.sql). Clients may only read their own rows (RLS) and call
  `public.*` functions; they never write tables. New mutations: SECURITY DEFINER,
  `set search_path = ''`, lock the character row (`game_private.my_character(true)`), use
  `now()`, write history in the same transaction, then add a revoke/grant pair in a grants
  migration.
- **Exactly once.** Anything that pays out must be idempotent (stored result on repeat) and go
  through `game_private.add_items` / `remove_items` / `create_instance` so the ledger stays exact.
- **History is append-only** (docs/history-model.md). Never update events, participants,
  achievements, words or ledger rows. Change an event's shape by adding fields or bumping
  `schema_version`.
- **Migrations are append-only.** Never edit a migration that may have run on Burak's Supabase
  project; add a new timestamped file. Then `npm run content` (it rebuilds setup.sql too).
- **Content is the single source of truth** (src/content). After changing it: `npm run content`.
  English text for every content id lives in src/i18n/en.json; tests enforce it.
- **Text by id**: the server never sends display text. All UI strings go through `t()`.
- **Theme**: "Antique Gold", chosen by Burak (src/theme/index.ts). Screens use `colors`,
  `type` and the shared components; no hex values in screens.

## Working here

- `npm run check` must pass (content up to date, both typechecks, all tests).
- `npm run local` gives a Supabase-compatible backend on PGlite, with a dev-only fast-forward.
- Tests live in tests/; DB tests use local-backend/db.ts (real migrations on PGlite).
- Expo installs: use `EXPO_OFFLINE=1 npx expo install <pkg>` in sandboxes without access to
  Expo's API.
- Numbers are provisional until GDD 0.3; record rule decisions in docs/decisions.md.
- Commit in small, meaningful steps; Burak reviews history on GitHub. Author commits as his
  account (earne-sys, with the email on his own commits in `git log`) and add no Co-Authored-By
  or Claude-Session lines: he wants only earne-sys shown as a contributor and credits Claude in
  the repo description himself.
