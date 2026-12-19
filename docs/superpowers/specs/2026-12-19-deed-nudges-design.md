# Deed nudges – design

Date: 2026-12-19 · Status: draft for ansjo · Base: v0.52.0 (main 667a230)

## Why

The cat reminder (v0.52) showed that some deed progress is easy to throw away:
only 14 pets a day count, so a day you forget is gone for good. ansjo wants the
same kind of help for every deed where a player can miss Boons without noticing,
both things that expire **and** things that are simply easy to overlook while
playing. The users are ansjo and his guild; most of the guild are not supporters.

## Goals

- No new section. Nudges live in what already exists: the full list at the top of
  **Goals › Deeds** ("Don't miss", most urgent first), and urgent ones as normal
  **Deed** suggestions in Now (planner category `deeds`).
- Short hints right where the player acts (Marketplace form, missions board,
  Hunting Grounds map, Lodgings, shops), in the same style as the cat tag.
- Works for every player from what NullTools reads on game pages. Supporters
  with a Player API key get extra history (kills per monster, bosses,
  consumables, back to early Dec 2026), so "never done X" nudges are right more often.

## Non-goals

- No clicking, listing, buying or using for the player (NullTools is read-only).
- No new notification system. Desktop badge/notifications are out of scope here;
  the game already sends a mission reminder at 20:00 UTC.
- No reminders for deeds that just come with normal play and can't be missed
  (Monster Slayer counts, levels, stats, Old Hand).

## Anti-goals (would make this a failure even if it works)

- Nagging: a nudge for a deed the player is already done with, one they told us
  to ignore, or one they can't reach yet (boss far above their level).
- Breaking the sell-advice rule: a nudge must never turn "sell to merchant" into
  "list it". Jack of All Wares hints only appear on items NullTools already
  advises listing.
- Guessing game rules. Every rule below is from the wiki (scraped 2026-12-19).

## Constraints

- Plain JS, no build step; Chrome and Firefox/Android. Phone layout (bottom sheet)
  must show the Don't miss block.
- Player API: supporters only, 20 calls/min, answers rebuilt once a minute, key only
  read by background.js `apiCall()` (cache 15 min). History: hunting seen back to
  5 Dec, consumables from 12 Dec (ansjo's key). No region per kill, no single
  Marketplace sales, no bars or timers.
- Days are UTC (game day). Weeks run Monday–Sunday UTC.

## Approaches considered

1. **Pages for everyone, API fills the gaps** – chosen by ansjo. Every nudge
   works from page reading; the API back-fills history for supporters.
2. API only for the "easy to miss" group – less code, but only supporters benefit.
3. Deeds page counts only – simple, but can never say *which* ground, boss or
   supply is missing.

## The nudges

Each nudge appears only while its deed (next rank) is not done, per the last
parsed Deeds page (`nt_deeds`) or API `deeds`. Before the Deeds page has ever
been read, one nudge says "Open the Deeds page once so NullTools knows what's left".

### Lost if you wait

| # | Deed | Rule (wiki) | Nudge | Source |
|---|------|-------------|-------|--------|
| 1 | Week In, Week Out | A day counts only when **all 8** missions are handed in that UTC day; 5 of 7 days a week | "3 hand-ins left today · 4 h until reset · week 3/5". Urgent in the last 6 h of the UTC day, or when the week can no longer reach 5 without today | Missions board (`nt_guild`) |
| 2 | Archie's / Daisy's Friend | 14 pets a day count | Existing cat tag; also listed in Don't miss when not done today | `nt_pets` |
| 3 | Homeowner / Home Comforts via pledge | 14 days in a row in pledge's home with upkeep paid; unpaid upkeep restarts the 14 days | "Upkeep due in 5 h, bank + gold can't cover it" | Lodgings page (next due, upkeep), gold/bank from top bar or API `profile` |
| 4 | Guarded, Voice of the Realm, Ever Watchful | Lost (with 5 Boons each) when 2FA/Discord/app notifications are turned off | "You lost Voice of the Realm – relink Discord to get 5 Boons back" when a deed seen done is no longer done | Deeds page / API `deeds` |
| 5 | Realm Event | Rewards only during the event | "Stolen Presents ends in 2 days" | Small static table from the wiki (start, end, where) |

Calls made in this doc (marked so ansjo can check them):
- *#3 (my call):* the nudge covers the player's **own share** of upkeep only (each
  side pays its share from their own bank and gold; we can't see the partner's).
  It shows for owners and pledges alike, since either side's unpaid share restarts
  the 14 days and stops the home's focus.
- *#5 (my call):* not tied to a deed. Shown to everyone while the event runs, until
  Ignored via ⋯. The table is updated in normal releases when the wiki lists a new event.

Fix along the way: the missions board says "4 more hand-ins make today count"
(`shared/missions.js`, `todayCounts = L.handed >= 4`). Since 14 Dec the rule is all
of the day's missions; this must change to "all 8".

### Easy to miss while playing

| # | Deed | Rule (wiki) | Nudge / hint | Source |
|---|------|-------------|--------------|--------|
| 6 | Wanderer | Slay monsters in 5 / 9 grounds | Don't miss: "Hunt once in Mirefen Marsh (Wanderer 4/5)". Map: small mark on grounds never hunted | Kills per monster → ground via `NT_BESTIARY`; pages: fight log; API `hunting.slain` |
| 7 | Every Crown | Slay 3 / 9 different bosses | "You've never slain Captain Saltbones" – only bosses in the player's level range | API `hunting.bosses`; pages: boss fight log |
| 8 | Well Supplied | Use a healing draught, a salve, an ale, a tonic and a sweet | "Still to try: a salve" with link to the shop | API `consumables` mapped to kind via item data; pages: Use presses seen on Inventory |
| 9 | Stallkeeper, Bargain Hunter (and all Marketplace deeds) | A sale or buy only counts when worth **1,000g or more in all** | Sell form: "At 600g each a buyer must take 2+ for this sale to count for Stallkeeper". Buy: "This buy is 800g in all – it won't count for Bargain Hunter" | Marketplace pages (form values) |
| 10 | Jack of All Wares | Sell 10 / 25 / 50 different items | On items NullTools already says to list: "New kind for Jack of All Wares (7/10)" | Marketplace History tab (items sold ≥1,000g) |

### When history is incomplete (my call)

Neither pages nor the API know everything from before NullTools/the API started
(the game ran since October). The Deeds page count ("Wanderer 4/5") is the truth;
the seen set only says *which*.
- Seen count equals the page count: name what's missing ("Hunt once in Mirefen Marsh").
- Seen count is lower: say it softly ("Wanderer 4/5 · one of these is new to you:
  Mirefen Marsh, Gravemoor, …") and never claim "you've never".
- Seen count is higher (page not read lately): trust seen, ask to open the Deeds page.

## How it fits the code

- `shared/deednudges.js` (new): pure function `NT.deedNudges(state, now)` → list of
  `{ id, deed, title, why, link, urgency, until }`. All rules live here; tested with
  `node --test` like the other parsers.
- `nt_deedseen` (new storage key): `{ grounds:{}, bosses:{}, kinds:{}, sold:{}, apiAt }`.
  Page readers add to it; the API merge adds to it. It only ever grows (deed ranks
  are kept for good).
- API merge: background fetches `hunting` and `consumables` (from 2026-12-05 to today)
  at most once an hour when a key is set, through the existing `apiCall()`.
- Goals › Deeds (`content/tabs/deeds.js`) gets a "Don't miss" block above the
  existing deed tracker, one line per nudge. Nudges that expire soon (#1–#3, and
  #4 when a deed was lost) are also fed to the planner as `cat: 'deeds'`
  suggestions, so they show in Now like other Deed suggestions, with the existing
  ⋯ menu (Ignore → Ignored list in Goals). No extra card in Now.
- Uses the existing `cfg.mods.deeds` switch; no new setting.

## Left to the builder

- Exact markup hooks on Marketplace form, History tab, map and Lodgings (real pages
  not all seen; use `local-sync.md` markup notes and ansjo's in-game check).
- How page reading spots kills, boss kills and Use presses (reuse fight-log parsing
  in `tabs/loot.js`/hunting page where it exists).
- Wording and icons, within the simplify rules: one line per row, action on the right.
