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
| Paths (specialisation) | Every character chooses a primary profession and a secondary specialisation when created (Burak's specialisation design, 10 Dec 2026). Six paths in 0.1: Blacksmith, Miner, Woodcutter, Fisherman, Explorer, Herbalist. The other four are shown but locked until the version that opens them, one per version (Burak's roadmap, 10 Dec 2026): Merchant 0.2 (guild economy and trading), Scholar 0.3 (libraries, research and historical knowledge), Diplomat 0.4 (alliances and political relationships), Warrior 0.5 (combat and territorial defence). All ten from 0.5. | Rule 9: specialists need each other; no character can do everything. |
| Mastery limits | Every skill starts at 1. Primary profession up to 99, secondary specialisation up to 60, every other skill up to 40 (`CONFIG.mastery`, configurable). Experience beyond a limit is not gained, and the result screen says so. | A limit you can grind past is no limit. *Open:* question 9. |
| Specialist work | Some activities need the specialisation, not merely the level: open to primary *or* secondary (`specialist: 'any'`, one gathering spot per path) or to the primary only (`'primary'`, fine steel tools for Blacksmiths). Every basic activity stays open to everyone. | Solo players can progress in everything up to 40; the best work and finds need the right path. |
| Profession titles | 15 named titles per profession, at levels 1, 10, 20, 30, 40, 50, 60, 65, 70, 75, 80, 85, 90, 95 and 99 (Profession Title System, 10 Dec 2026; `src/content/titles.ts`). A title holds from its level until the next milestone, by the skill's *active* level. General skills reach the level-40 title, a specialisation the level-60 title, and only the primary profession goes higher (`CONFIG.titles.primaryOnlyAbove`). The server records each title once (`character_titles`) with a chronicle entry, including several crossed by one reward; starting titles at level 1 are recorded quietly. Titles stay in the record after a profession change, but only the active one is shown as current. The primary profession's current title is the character's rank. | "A profession title tells people what you have mastered." Names and numbers stay provisional until balancing and lore work. |
| Title categories | Profession titles (skill), historical titles (verified deeds) and political titles (appointments, later). A title is a name, never a permission: authority, command and territory come from appointments ("Royal Envoy" is skill, not an appointment). Players can hide their titles from others; the choice is stored now and respected once others can see characters (0.3). | Earned, never bought (rule 3); strangers stay strangers (rule 5). |
| Historical titles | Proven by the server, not by a level. A first-ever title goes to one character per world, claimed atomically (`world_firsts`), and only in a persistent, never-reset world (`CONFIG.worldPersistent`). The First Forgemaster (first to Smithing 99) exists in 0.1, but the prototype world is not persistent, so nobody receives it yet. Planned: The Ancient Founder (0.2, founding the first settlements), The First Pioneer (0.5, first verified discovery of a territory), The Unlikely Victor (0.6, winning a war against overwhelming odds), The Last King and The Keeper of the Banner (0.7), The Twice-Founded (0.8, a kingdom's founding and restoration). | "A historical title tells people why you should be remembered." |
| The first rank ladder | Novice to Legendary achievements for the primary profession (10 Dec 2026) were retired the same day for profession titles: anyone who earned one keeps it; nobody earns one again. The 12 profession-only Earned Words lines now need the profession and its skill at 10 or 20. | History is permanent; content can retire, not vanish. |
| Changing path | Free for 7 days after the first choice (`CONFIG.mastery.freeChangeSeconds`), not while an activity runs. Experience above a new limit is archived (`archived_xp`), never lost, and returns when a later choice raises the limit. After 7 days the path is set until a formal change ("The Calling") exists. | The Calling's first stage. Achievements and Earned Words stay whatever happens (history is permanent). |
| Characters from before paths | Keep everything and choose a path the next time they open the app; nothing new can start until they do. Their 7 free days start then. | No lost progress (rule 1). |
| Succession and dynasties | Prepared, not playable: every character belongs to a dynasty with a generation number, and every path choice is kept with its reason (creation, first choice, free change, calling, succession). | App 0.8 (The Legacy) builds on it without changing old rows. |

## Numbers

| Topic | 0.1 value |
|---|---|
| Skills | Woodcutting, Mining, Fishing, Herbalism, Exploration, Smithing (Herbalism added to the GDD's MVP five) |
| Level limits | 99 primary profession · 60 secondary specialisation · 40 every other skill (`CONFIG.mastery`) |
| Title milestones | 1 · 10 · 20 · 30 · 40 · 50 · 60 · 65 · 70 · 75 · 80 · 85 · 90 · 95 · 99, for every profession; 150 profession titles, 90 of them enabled in 0.1 |
| Title rarity | levels 1–19 Common · 20–39 Uncommon · 40–59 Rare · 60–79 Epic · 80–89 Legendary · 90–98 Mythic · 99 Ascendant (colours in `src/theme`, next to Antique Gold, always with the name) |
| Free path change | 7 days after the first choice |
| Total level milestones | 25, 50, 100, 150, 200, 250, 300 (the highest possible total is 99 + 60 + 4 × 40 = 319) |
| XP curve | XP from level l to l+1 = 2.3 · l^2.4 · 1.016^l + 40 → level 2 = 42, 10 = 1,958, 30 = 98,005, 50 ≈ 0.7 M, 99 ≈ 14 M |
| Pacing target (one skill) | level 2 in the first 15-minute task, 10 in one 8-hour task, 30 in about two weeks |
| Gathering rate | ~20–30 items per hour at the required level with worn tools |
| Success chance | base for the action + 1% per level above the requirement, max 95% |
| Tools | worn ×1.00 · iron ×0.80 (use at level 5) · steel ×0.65 (use at level 20) · fine steel ×0.55 (use at level 30; only a primary Blacksmith can forge it, from Smithing 30) time per attempt |
| Specialist gathering | From level 15, for the path as primary or secondary: old-growth timber (heartwood 3%), the deep vein (rough garnet 2%), the night waters (golden riverfish 0.8% instead of 0.2%), the moonlit glade (moonpetal 1.5% instead of 0.4%), the old barrow (more curios) |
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
4. **Unplaced systems.** Expeditions and collections (ch. 8) and seasonal world events (ch. 27)
   have no app version in the new roadmap; ch. 31 still shows the old one. Two now have a likely
   home: player trading and the marketplace (ch. 7) with the Merchant in 0.2 ("guild economy and
   trading"), and duels and the Arena (ch. 20) with 0.5's "individual combat" (within rule 7:
   only duels both sides accept). Confirm both.
5. **Early tester group.** The social bet can only be tested with other people; a closed group
   from 0.3 would de-risk 0.4–0.8.
6. **Settlement stages.** GDD ch. 5 proposes six stages (Outpost, Hamlet, Village, Township,
   Stronghold, Kingdom), extending the original four, but leaves what unlocks each one open.
   App 0.2 builds settlements, so the stages and their requirements need deciding first.
7. **War and death before launch.** GDD ch. 31 puts conquest, sanctuary, monarchs and permadeath
   after launch; the roadmap puts The Fall (0.7) and The Legacy (0.8) before 1.0. Proposal: keep
   the roadmap order, but build 0.6–0.8 so each system can be switched off at launch if testing
   (question 5) says it isn't ready.
8. **The Calling after day 7.** How a formal change of profession works: what it costs, how long
   it takes, and whether a master's old profession keeps a higher limit than 60 (the design's
   example: Smithing 99 → 60 active, Mining 60 → 40). The database already archives experience
   and keeps every choice, so any answer fits.
9. **Experience beyond a limit.** In 0.1 it is simply not gained. The alternative is to bank it
   in the archive, but then a later change of path would hand back months of free progress.
10. **Which title others see.** From 0.3 other players see characters. Only the active
    profession rank, or a title the player picks (a historical one, say)? Hiding all titles is
    already possible.
