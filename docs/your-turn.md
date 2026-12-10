# Your turn: three screens for App 0.1

The backend, the rules and the reference screens are done and tested. These
three screens are yours. Each one already exists as a **working stub** (plain
text and buttons, marked with a dashed orange "Your turn" box), so the game is
playable while you build the real thing.

Do them in order: each one adds a little more.

| Task | Screen | File | Size |
|---|---|---|---|
| 1 | Earned Words | `src/app/(tabs)/character/words.tsx` | small |
| 2 | Inventory | `src/app/(tabs)/character/inventory.tsx` | medium |
| 3 | Village Contracts | `src/app/(tabs)/adventure/contracts.tsx` | medium |

---

## Before you start

1. **Run the game locally** (no Supabase needed):
   ```bash
   npm run local          # terminal 1: the local backend (prints the .env values to use)
   npx expo start         # terminal 2: then press w for the browser, or scan the QR code with Expo Go
   ```
   With `EXPO_PUBLIC_LOCAL_BACKEND=true`, the Adventure tab shows **developer tools** that skip
   time (+15 min, +60 min, +480 min). Use them instead of waiting for real timers. They also age
   contract requests, which you need for Task 3.

   **Paths (since 10 December):** every character now has a primary profession and a secondary
   specialisation. A new character chooses them after the portrait and name. A character you made
   before this change is sent to **Choose Your Path** the next time you open the app: pick one
   and carry on (nothing is lost; you can change it freely for 7 days).

2. **Read one reference screen first.** `src/app/(tabs)/character/chronicle.tsx` is short and uses
   every pattern you need: `useGameState()`, translated text, theme components, an empty state.

3. **Rules of the house** (the tests check some of these):
   - **Never call Supabase from a screen.** Use the hooks in `src/state/game.ts`. Every mutation
     returns the full new state from the server, so the screen updates by itself.
   - **Every visible string goes through `t('…')`** with its key in `src/i18n/en.json`.
     `npm test` fails if a key you use is missing. Game names come from helpers in
     `src/lib/text.ts` (`itemName`, `wordsText`, `contractTitle`, …).
   - **Use the theme**: `Screen`, `Panel`, `T` (text variants), `Button`, `ItemIcon`,
     `ItemLine`, `Quote`, `Pill`, `ProgressBar`, colours from `@/theme`. No new hex colours.
   - **Accessibility**: buttons have clear titles; anything tappable has an
     `accessibilityRole`; don't use colour alone to say something (GDD ch. 28).
   - The server is the judge. The app may *disable* a button that would fail, but it must still
     handle the error the server returns (show it with `<ErrorText error={mutation.error} />`).

4. **Work on a branch** and open a pull request when a task is done; I'll review it:
   ```bash
   git checkout -b feature/earned-words
   npm run check          # content up to date + typecheck + tests
   git push -u origin feature/earned-words
   ```
   When you're done, delete the `<YourTurn … />` box from the screen.

---

## Task 1 · Earned Words

**What it's for (GDD ch. 10):** the defining mechanic. A character can only say lines that their
own verified history unlocked. In App 0.3 these lines are spoken in the tavern; in 0.1 the player
collects them and chooses one to show under their portrait.

**What you have**

| Data / helper | What it gives you |
|---|---|
| `state.words` | Lines this character has earned: `[{ id, earned_at }]`, oldest first |
| `state.character.chosen_words` | The id of the line currently shown, or `null` |
| `useChooseWords()` | `mutate(id)` shows a line; `mutate(null)` stops showing one |
| `getWords(id)` | `{ tone, rarity, conditions }` from `src/content/words.ts` |
| `wordsText(id)`, `toneName(tone)`, `rarityName(rarity)` | Display text |
| `CONTENT.words` | Every line in the game, including ones not earned yet |
| `<Quote>`, `<Pill>`, `rarityColors` | Ready-made pieces |

**Steps**
1. Title area: how many lines are earned out of how many exist (`state.words.length` / `CONTENT.words.length`).
   There are 31 lines; 12 of them belong to one profession each (only a character whose
   profession is Blacksmith, with Smithing 10 or 20, can say the Blacksmith lines, and so on).
2. One card per earned line, **newest first**: the line in a `<Quote>`, a tone `<Pill>`, the
   rarity in its colour *and* its name, and "Earned 8 December 2026" (`formatDate`).
3. Mark the chosen line clearly (gold border via `<Panel highlight>`, plus a text label such as
   "Shown on your character").
4. Tapping a card chooses it (`choose.mutate(id)`); tapping the chosen one again, or a
   "Stop showing" button, clears it (`choose.mutate(null)`).
5. Empty state when nothing is earned yet: say how to earn the first line (finish any task).

**Done when**
- [ ] Every earned line appears once, newest first, with tone, rarity and date.
- [ ] Choosing a line updates the Character tab's header immediately (no reload).
- [ ] The text of a line is **never** shown before it's earned (that's the whole point).
- [ ] Works with 0, 1 and many lines; no hard-coded English.

**Stretch:** below the earned lines, show *locked* lines as "? ? ?" with only a hint of how to
earn them. A line's `conditions` usually point at an achievement (`{ type: 'achievement', id }`),
so the hint can be `achievementTitle(id)`; for counter conditions you can show progress from
`state.counters` (for example `gathered:old_boot` 7 / 20). Profession lines need two things at
once (`all`): the profession (`{ type: 'path', path }`) and the skill level, so their hint can
read "Blacksmith, Smithing 10" (`pathName`, `skillName`).

---

## Task 2 · Inventory

**What it's for (GDD ch. 4, 7, 8):** what a character owns. Stackable resources feed other
professions; tools are unique objects with a history ("forged by Thoren during Oakshield's first
winter"). In App 0.2 these will be donated to guild projects.

**What you have**

| Data / helper | What it gives you |
|---|---|
| `state.inventory` | Stackable items: `{ birch_log: 26, coin: 25, … }` (only amounts above 0) |
| `state.tools` | Unique tools: `[{ id, item_id, created_at, origin, equipped }]` |
| `state.equipment` | Which tool is in each slot: `{ axe: '<tool id>', pickaxe: …, rod: …, sickle: … }` |
| `useEquipTool()` | `mutate(toolId)` equips a tool in its slot |
| `getItem(id)` | `{ category, rarity, value, tool?: { slot, tier, timeFactor, useSkill, useLevel } }` |
| `itemName`, `itemDesc`, `rarityName`, `skillName` | Display text; `t(\`itemCategories.${category}\`)` for group titles |
| `<ItemIcon itemId size />`, `<ItemLine />`, `rarityColors` | Ready-made pieces |

`origin` tells you where a tool came from: `{ kind: 'starter' }` or
`{ kind: 'crafted', by_name: 'Thoren', by: '<character id>', region: 'greenlands' }`.

**Steps**
1. Group stackable items by `getItem(id).category` in a sensible order (coins first, then timber,
   stone, ore, gems, fish, herbs, bars, maps, curios, oddities). Section title per group.
2. Each item: icon, name, amount. Tapping shows its description and rarity (an expanding row is
   enough; a modal is fine too).
3. A **Tools** section grouped by slot (axe, pickaxe, rod, sickle). Tiers go worn → iron → steel →
   fine steel (only a Blacksmith can forge fine steel, but anyone can use it). For each tool: icon, name,
   "Equipped" label if `equipped`, how much faster it is (`1 - timeFactor`, as a percentage),
   and its provenance: "Starting tool" or "Forged by Thoren on 8 December 2026".
4. An **Equip** button on tools that aren't equipped. Disable it (and say why) when the
   character's level in `tool.useSkill` is below `tool.useLevel`.
5. Show `ErrorText` for the equip mutation.

**Done when**
- [ ] Every item with an amount above 0 appears exactly once, in its group.
- [ ] Tools show where they came from and whether they're equipped.
- [ ] Equipping a tool changes the "≈ …/h" estimate on the Adventure tab.
- [ ] A tool you're not skilled enough for can't be equipped, and the screen says why.

**Stretch:** a small collection strip for curios: all five curios from `CONTENT.items` with
`category === 'curio'`, found ones in colour and unknown ones as silhouettes
(a first step towards the collection journal of GDD ch. 8).

---

## Task 3 · Village Contracts

**What it's for (GDD ch. 7):** "Early versions can use NPC contracts." The people of Eldenford
ask for things, which gives every resource a use before guilds and trading exist. Three requests
are always open; delivering one brings a new one.

**What you have**

| Data / helper | What it gives you |
|---|---|
| `state.contracts` | Open requests: `[{ id, template_id, posted_at, set_aside_at }]` |
| `getContract(template_id)` | `{ giver, itemId, qty, rewardCoins, skillId, minLevel }` |
| `contractTitle`, `contractText`, `giverName`, `itemName` | Display text |
| `useFulfilContract()` | `mutate(id)`; on success go to `router.push('/result')` (it's ready for contracts) |
| `useSetAsideContract()` | `mutate(id)`; only allowed once `set_aside_at` has passed |
| `useServerNow()` + `formatCountdown(ms)` | Server time for the countdown until set-aside is allowed |

**Steps**
1. One card per request: the giver (`giverName`), the title, the flavour text (in italics),
   the requested item with icon, and a progress bar "have / need" using `state.inventory`.
2. The reward: coin icon and amount.
3. **Deliver**: enabled only when you have enough; on success, show the result screen.
4. **Set aside**: enabled when `useServerNow() >= Date.parse(set_aside_at)`; before that, show
   "You can set this aside in 1:23:45". Setting aside replaces the request with another one.
5. A short intro line at the top (who posts these and why), plus errors via `ErrorText`.

**Done when**
- [ ] Deliver is disabled without enough items, and the server's error still shows if it fails.
- [ ] After delivering, the result screen shows the coins and a new request takes its place.
- [ ] Set aside works only after two hours (test it with the +480 min button).
- [ ] The countdown updates every second and uses server time, not the phone's clock.

**Stretch:** highlight requests you can deliver right now at the top of the list, and show on the
Adventure tab's "Village contracts" row which giver is waiting.

---

When all three are merged, App 0.1 is complete. Then we update the GDD to 0.2 together
(see `docs/decisions.md`) and start App 0.2, The Founding.
