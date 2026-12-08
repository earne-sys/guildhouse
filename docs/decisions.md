# Decisions made while building App 0.1 (input for GDD 0.2)

App 0.1 had to settle several questions the GDD leaves open (ch. 32, "Character progression" and
"Economy"). Every number below is **content data** in `src/content/` and can change without code
changes; GDD 0.3 ("Detailed gameplay rules and economic balancing") is where they become final.

## Rules

| Topic | Decision in 0.1 | Why |
|---|---|---|
| Authority | All rules run in Postgres functions; the app only reads its own data and calls them. | GDD ch. 30: "The client cannot award XP, set power, change territory or unlock dialogue on its own." |
| Time | Activities store server start and end times; results are worked out on collection. | Runs while the app is closed; changing the phone's clock does nothing. |
| Exactly once | Collecting twice returns the stored result; every item movement goes to a ledger. | GDD ch. 7 and 30: no duplication by reconnecting or double-tapping. |
| Outcome randomness | Each activity gets a secret seed; rolls are derived from it. | Reproducible and testable; battles in 0.6 will use a secure random source as ch. 17 asks. |
| Durations | 15 min, 30 min, 1 h, 2 h, 4 h, 8 h, 10 h. | Ch. 2's typical day; 10 h covers an overnight task. The explicit cap is ch. 4's "cap offline accumulation". |
| Stopping early | Allowed; pays for completed attempts only; the rest of the time is lost. | Simple and fair. *Open:* "collect and keep going" instead? |
| Absence | No penalty, ever. A finished activity waits indefinitely. | GDD ch. 2: absence must not wipe progress. |
| Crafting | Materials are reserved at the start, unused ones returned on collection. | Ledger stays exact; ready for 0.2, when items can also go to the guild. |
| Better tools | A forged tool that beats the equipped one is equipped automatically, if usable. | Fewer taps; the player can still change it in the inventory. |
| Accounts | Email and password, one living character per account. | Saves survive reinstalls and phone changes; account ≠ character for 0.7/0.8. |
| Names | 2–20 letters with single spaces, apostrophes or hyphens; not unique. | *Open:* full naming policy and filtering for 0.3, when names become visible. |

## Numbers

| Topic | 0.1 value |
|---|---|
| Skills | Woodcutting, Mining, Fishing, Herbalism, Exploration, Smithing (Herbalism added to the GDD's MVP five) |
| Level cap | 99 |
| XP curve | XP from level l to l+1 = 2.3 · l^2.4 · 1.016^l + 40 → level 2 = 42, 10 = 1,958, 30 = 98,005, 50 ≈ 0.7 M, 99 ≈ 14 M |
| Pacing target (one skill) | level 2 in the first 15-minute task, 10 in one 8-hour task, 30 in about two weeks |
| Gathering rate | ~20–30 items per hour at the required level with worn tools |
| Success chance | base for the action + 1% per level above the requirement, max 95% |
| Tools | worn ×1.00 · iron ×0.80 (use at level 5) · steel ×0.65 (use at level 20) time per attempt |
| Starting kit | 25 coins, worn axe, pickaxe, rod and sickle |
| Contracts | 3 open at a time; set aside after 2 hours; reward ≈ 1.5× the items' value |
| Region | The Greenlands, village of Eldenford (new name for the GDD's starter region) |
| Visual theme | "Antique Gold" (chosen 8 Dec 2026): background #1C1B17, surface #27251F, primary #C7AB6E, text #E5DFD0, muted text #AAA69B, border #3B3830. Replaces the GDD's sample forest palette (ch. 28); `src/theme/index.ts` |

## Questions for GDD 0.2

1. **Permanent history vs. deleting an account.** History is append-only, but privacy law and
   app-store rules require real account deletion. Proposal: on deletion, anonymise the character
   ("a traveller whose name is lost") rather than erase shared events, but only for events with
   other participants. Needs a decision before 0.3, when events start involving other players.
2. **Coins before 0.2.** Coins only come from contracts and exploration and have no use yet. They
   become guild donations and founding costs in 0.2. Is that fine for a prototype?
3. **Notifications.** Activities finish while the app is closed; an optional local notification
   ("Your woodcutting is done") fits GDD ch. 2's "optional and informative". Not built yet.
4. **Unplaced systems.** Player trading and the marketplace (ch. 7), expeditions and collections
   (ch. 8), duels and the Arena (ch. 20) and seasonal world events (ch. 27) have no app version in
   the new roadmap; ch. 31 still shows the old one.
5. **Early tester group.** The social bet can only be tested with other people; a closed group
   from 0.3 would de-risk 0.4–0.8.
6. **Settlement stages.** GDD ch. 5 proposes six stages (Outpost, Hamlet, Village, Township,
   Stronghold, Kingdom), extending the original four, but leaves what unlocks each one open.
   App 0.2 builds settlements, so the stages and their requirements need deciding first.
7. **War and death before launch.** GDD ch. 31 puts conquest, sanctuary, monarchs and permadeath
   after launch; the roadmap puts The Fall (0.7) and The Legacy (0.8) before 1.0. Proposal: keep
   the roadmap order, but build 0.6–0.8 so each system can be switched off at launch if testing
   (question 5) says it isn't ready.
