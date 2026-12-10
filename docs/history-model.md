# The history model

The Guildhouse's promise is that what a character *says*, *wears* and *claims* comes from what
actually happened to them (GDD ch. 10–12, 24–27). App 0.1 records that history from the first
second of play, in a structured, append-only form, so later versions can build on it without
changing it.

```
 something happens          (server function, one transaction)
        │
        ▼
 events  ──────────────►  event_participants   who took part, and in what role
        │
        ├──► character_counters               running totals, for fast checks
        │
        ├──► character_achievements           milestones, with the event that proved them
        │
        ├──► character_words                  Earned Words, with the event that unlocked them
        │
        ├──► character_paths                  every path choice, with its reason
        │
        ├──► character_titles                 every title ever earned (kept after a path change)
        │
        └──► world_firsts                     first-ever titles: one character per world

 chronicle = a read-only view over a character's events (get_chronicle)
```

## Rules

1. **Append-only.** `events`, `event_participants`, `character_achievements`, `character_words`,
   `character_paths`, `character_titles`, `world_firsts` and `ledger` reject every `UPDATE`
   (trigger `game_private.forbid_update`).
   Rows go away only when the whole account is deleted.
2. **Server-written.** Only the game-rule functions insert history, inside the same transaction as
   the change they describe. A client can never claim an event.
3. **Facts, not prose.** Events store ids and numbers. The app turns them into words in the
   player's language (`src/lib/text.ts`, `chronicleText`). Text can change; facts can't.
4. **Evidence.** Every achievement and every Earned Words line points at the event that caused it
   (`evidence_event_id` / `facts.evidence`). "Why can Thoren say this?" always has an answer.
5. **Versioned shapes.** Each event row has `type` and `schema_version`. To change what a type
   records, add fields or bump the version. Never rewrite old rows.

## Events (schema_version 1)

Every event has `id`, `seq` (global order), `world_id` (`eldervale-1`), `occurred_at` (server
time), `region_id` and `facts`:

| type | facts | in chronicle |
|---|---|---|
| `character.arrived` | `name`, `region` | yes |
| `activity.completed` | `activity`, `action`, `skill`, `kind` (gather/craft), `started_at`, `ended_at`, `stopped_early`, `attempts`, `successes`, `crafts`, `planned_count`, `gained` {item: qty}, `consumed` {item: qty}, `xp`, `level_from`, `level_to`, `tool_item` | no (routine) |
| `skill.level_up` | `skill`, `from`, `to`, `activity` | no (milestones are achievements) |
| `item.found` | `item`, `qty`, `first` (first ever for this character), `action`, `activity` | yes |
| `item.crafted` | `item`, `instance` (the unique tool's id), `action`, `activity` | yes |
| `contract.fulfilled` | `contract`, `giver`, `item`, `qty`, `reward_coins` | yes |
| `achievement.unlocked` | `achievement`, `category`, `rarity`, `evidence` | yes |
| `words.earned` | `words`, `tone`, `rarity`, `evidence` | yes |
| `path.chosen` | `primary`, `secondary`, `reason` (`creation` or `first_choice`), `from_primary`, `from_secondary` (null), `skills` (levels that changed) | yes |
| `path.changed` | as `path.chosen`, with `reason` `free_change` (later `calling`), the previous paths in `from_*`, and `skills`: `[{ skill, level_from, level_to, xp, archived_xp }]` | yes |
| `title.unlocked` | profession: `title`, `category`, `path`, `skill`, `milestone`, `level` (active level then), `role`, `rarity`, `evidence`; historical: `title`, `category`, `rarity`, `evidence`, and for a first-ever title `world_first`, `world` | yes |

Starting titles (level 1) get no event of their own: their `character_titles` row points at the
event that caused it (the character's arrival). Since the titles change, a collect result also
lists `titles`; older results don't have it.

Since the paths change (10 Dec 2026), `activity.completed` also records `xp_over_cap` (experience
beyond the skill's limit, not gained) and `cap`; `xp` is what was actually gained. Older rows
don't have these fields.

`item.found` is written for curios and anything rare or better, so the chronicle stays a story
rather than a log.

### Participants and roles

Each event has one or more participants with a `role`. In 0.1 every event is personal, so the
role is `self`. The same shape carries the later versions:

- a shared expedition: one event, six participants, roles `explorer`, `miner`, `scholar`…
- the fall of Greywatch: one event, roles `defender`, `attacker`, `refugee`, `host`, `diplomat`
  (GDD ch. 12: "different perspectives on one event").

## Counters

Running totals per character, bumped in the same transaction as the event:

| key | meaning |
|---|---|
| `arrived` | 1 once the character exists |
| `activities_total`, `activities:<skill>` | collected activities |
| `attempts:<skill>`, `successes:<skill>` | gathering attempts and successes |
| `gathered:<item>`, `gathered_category:<category>`, `gathered_skill:<skill>` | items gathered |
| `crafted:<item>`, `crafted_category:<category>` | items made |
| `contracts_fulfilled`, `contracts:<template>`, `contracts_giver:<giver>` | village contracts |
| `paths_chosen` | path choices (creation, first choice, free changes) |

Counters are a cache of the events: they could be rebuilt from `events` at any time.

## Conditions

Achievements and Earned Words share one small condition language (JSON), evaluated by
`game_private.check_condition` on the server and typed in `src/content/types.ts`:

```jsonc
{ "type": "skill_level", "skill": "mining", "gte": 30 }
{ "type": "total_level", "gte": 100 }
{ "type": "counter", "key": "gathered:old_boot", "gte": 20 }
{ "type": "achievement", "id": "first_tool" }
{ "type": "path", "path": "blacksmith" }                  // primary profession
{ "type": "path", "path": "miner", "role": "any" }        // primary or secondary
{ "all": [ … ] }   { "any": [ … ] }
```

GDD ch. 10 asks that conditions "distinguish participation from victory". That is why leaves are
precise facts (a counter, a level, a specific achievement) rather than vague scores.

## How later versions plug in

| Version | Built on this |
|---|---|
| 0.3 The Tavern | `say_words(template_id)` checks `character_words`; speech events get participants for everyone nearby (`role: speaker / listener`). |
| 0.3 Shared memories | A memory is an event with two or more participants. New leaf: `{ "type": "shared_event", "with": "<character>", "event_type": "…" }`. |
| 0.6–0.7 Echoes of History | World events with many participants and roles; new leaf `{ "type": "event_role", "event_type": "battle.final_siege", "role": "defender" }`. Lines exist only for people who were there. |
| 0.7–0.8 Death and legacy | `characters.life_status`, `died_at`, `predecessor_id`, `dynasty_id` and `generation` already exist. A deceased character's events stay; a successor continues the dynasty (generation + 1), chooses a path freely (`character_paths.reason = 'succession'`) and gets third-person lines through the predecessor ("My father stood at the gates…"), never first-person ones. |
| Later · The Calling | A formal change of profession is a new `character_paths` row (`reason = 'calling'`) and a `path.changed` event; `game_private.apply_mastery` already archives experience above the new limits and restores it if they rise. |
| 0.2–0.8 Historical titles | A title with `category = 'historical'` and a condition (the language above); events from founding, discovery, war and restoration feed new condition leaves. First-ever ones set `world_first` and are claimed through `world_firsts`. |
| Later · Political titles | `category = 'political'`, granted by an appointment record (office, who appointed, from and to), never by a level; the appointment, not the title, carries any authority. |
| 0.8 Guild Chronicle and Gazette | Public events of a guild or the world are rendered from the same facts with authored templates. |
