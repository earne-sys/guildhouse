# The Guildhouse: design rules

The rules every feature must follow, taken from GDD 0.1 (the 49-page "Design Bible", 8 Dec 2026)
and the design conversation it was written from. "Ch." refers to GDD 0.1 chapters. The GDD's
numbers stay provisional until they are balanced; these rules do not.

If a feature would break one of these rules, that is a design decision for Burak, not an
implementation detail: stop and ask.

## The rules

1. **Five minutes, then real life** (ch. 1–2). Work continues while the app is closed, and
   absence is never punished: no streaks, no decay, no lost progress. Notifications inform; they
   never nag.
   *In code:* timed work is settled from server timestamps when it is collected (0.1 does this).

2. **The server decides** (ch. 17, 30). Every reward, roll and battle is settled once on the
   server, stored and never rerolled. Odds are locked before a result is drawn, and every result
   can be explained afterwards (battle reports).
   *In code:* the architecture rules in CLAUDE.md (server functions, exactly-once, the ledger).

3. **Earned, never bought** (ch. 29). Money buys cosmetics and the Adventurer's Patronage only:
   never resources, levels, equipment, speed, odds, rerolls or resurrection. No loot boxes.
   Historical items, titles and words can never be bought, traded or transferred.

4. **Characters speak with what they've lived** (ch. 9–10). No free-text chat and no private
   messages. Every line a character can say is unlocked by verified history. Practical teamwork
   (expeditions, resources, alliances, war) goes through structured requests, not text.
   *In code:* dialogue lines are content with conditions; the server sends line IDs and each
   device shows the translated text (0.1's Earned Words already works this way).

5. **Strangers stay strangers** (ch. 11). Nothing about another character is visible by default.
   Players reveal themselves gradually as relationships grow, and fame travels as rumours, not
   leaderboards. A player may keep personal deeds unattributed; public guild acts (treaties,
   wars, transfers) stay on the record.
   *In code:* RLS lets players read only their own rows; anything about other characters comes
   from a server function that returns only what the viewer's relationship allows.

6. **History is permanent and personal** (ch. 11–12, 25). Every meaningful act is recorded with
   who did what, so one battle can be remembered differently by a defender, a smith and a
   diplomat. Nobody can claim what they didn't witness: an heir says "my father stood at the
   gates", never "I stood".
   *In code:* append-only events with each participant's role (docs/history-model.md); the
   account outlives the character (one living character per account, `predecessor_id`).

7. **Peace is a choice, war is a decision** (ch. 16–20). Players fight only in declared, phased
   guild wars or in duels both sides accept, and duel requests can be switched off. The weaker
   side always keeps a real chance (Pr(A) = P_A^k / (P_A^k + P_B^k), starting with k = 4), and
   preparation, strategy and every profession shift the odds. A lost battle costs something,
   never months of progress.

8. **Loss is real, rare and announced** (ch. 21–25). A homeland falls only after three defeats in
   one conquest campaign. A character can die permanently only where the player knowingly
   accepted the risk: final-siege volunteers, legendary expeditions, and a captured monarch after
   the victors' council votes. Never from absence or everyday play. Accounts and purchases are
   never lost.

9. **Every profession matters** (ch. 4, 16). A master fisherman, smith or scholar must be as
   useful to the guild, and as able to earn titles, as a commander. Every character follows a
   path: one primary profession and one secondary specialisation, so each is valuable and none
   can do everything. Basic work stays open to everyone; titles, the best work and some Earned
   Words need the specialisation itself, not just the level.
   *In code:* mastery limits, specialist checks and the `path` condition run on the server
   (`*_paths_game_rules.sql`); the limits are content (`CONFIG.mastery`). Profession titles show
   what a character has mastered and follow the same limits; a title is a name, never a
   permission (authority comes from appointments). `*_titles_game_rules.sql` decides them.

10. **No one can own the world** (ch. 15, 19). Territory caps by guild level, rising upkeep, war
    exhaustion, alliance and deployment limits, protection for new guilds and new frontiers keep
    room for newcomers. A conquered homeland counts against the conqueror's cap.

11. **An original world** (ch. 3). Original lore, names and art. Oakshield, Merkwood and other
    Tolkien-like names are placeholders, to be replaced before release.

12. **Build small, prove it, then grow** (ch. 31). Each system ships in its smallest useful form
    and is tested with real players before a heavier system depends on it.

## Additions for GDD 0.2

The design conversation agreed on these, but GDD 0.1 leaves them out or only hints at them:

- **Tavern access levels.** Hosts choose who may enter: everyone; friendly and allied guilds;
  allied and invited guilds; invitation only; guild members only. Switches allow or block duel
  requests, guestbook messages and requests for diplomatic meetings. A "public chat" switch also
  appeared in the conversation; it breaks rule 4, so it stays out. Ch. 30 only mentions "access
  rules".
- **Structured requests.** Ch. 13 handles diplomatic proposals through controls, but the wider
  rule (every practical request goes through menus and ready-made requests) isn't written down.
- **Dialogue line fields.** Ch. 30 lists template ID, constraints and translation key. The
  conversation adds personality (tone), location, audience (the relationship level needed),
  rarity, cooldown and possible replies.
- **Trading safeguards.** Player-to-player trading (ch. 7) also needs protection against bots and
  fraud, not only fees, expiry and history.
- **Sharing.** Funny tavern stories and Gazette headlines should make good screenshots for
  friends, Discord and Reddit: the game's main way to grow without ads.
- **Restoration steps.** After a government in exile (ch. 22, 26) come the Rebirth (a temporary
  settlement), the Reconquest (retaking the homeland with allies) and then the Restoration.
- **Small items.** Clash of Clans as an inspiration (settlements built together, no forced PvP),
  and the alternative names (Hearth & Guild, Oak & Oath, Stone & Banner, Hearthbound and others).

Open questions are listed in [decisions.md](decisions.md#questions-for-gdd-02).
