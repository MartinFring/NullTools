# Deed Nudges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tell players, inside the existing Goals › Deeds tab and with one-line hints on game pages, about deed progress they would otherwise lose or miss.

**Architecture:** One pure module `shared/deednudges.js` (`NT.deedNudges`) holds every rule and the "seen" history merge; it is unit-tested with `node --test`. Content code only gathers inputs (pages, fight log, Player API through the existing `msg({type:'api'})`) into storage key `nt_deedseen`, and renders the result in `content/tabs/deeds.js` plus small page hints.

**Tech Stack:** Plain JS MV3 extension (Chrome + Firefox/Android), no build step, `node --test` with `tests/load.js` sandbox.

**Spec:** `docs/superpowers/specs/2026-12-19-deed-nudges-design.md`

## Global Constraints

- Read-only: NullTools never clicks, lists, buys or uses anything. Page hints count only trusted clicks (`e.isTrusted`).
- No new tab, card, section or setting. Everything shows in Goals › Deeds ("Don't miss" block at the top) and in inline page hints. Nothing is added to Now or the planner. Switch: existing `cfg.mods.deeds`.
- Copy: one short line per nudge, action on the right. No explanation paragraphs.
- Days are UTC; weeks Monday–Sunday UTC.
- Never turn "sell to merchant" advice into "list it": Jack of All Wares hints only on items whose advice is already List.
- Player API is optional: with no key or any error, everything works from page data and no error is shown.
- Keep Chrome and Firefox/Android working; check the phone bottom sheet (≈390 px).
- Every edited JS file passes `node --check`.

## Review Focus

- **Stale missions board** (read yesterday or last week): no "N hand-ins left today" from old data → test in Task 3.
- **Deeds page never opened** (`nt_deeds` missing): only the "Open the Deeds page once" nudge → test in Task 3.
- **Deed already done / boss far above level / ground above level**: no nudge → tests in Task 3.
- **Names the bestiary doesn't know** (event thieves like "Stocking Thief", Depths foes): ignored, no crash, not counted as a ground → test in Task 2.
- **API answer with the wrong shape or `ok:false`**: merge is a no-op → test in Task 2.

---

### Task 1: Weekly goal needs all of the day's missions

**Files:**
- Modify: `shared/missions.js` (line ~105–109)
- Test: `tests/deednudges.test.js` (new file, shared by later tasks)

**Interfaces:**
- Produces: `NT.missions.todayCounts(L) -> boolean` (true when `L.total > 0 && L.handed >= L.total`); `NT.missions.leftToday(L) -> number` (`max(0, L.total - L.handed)`).

- [ ] **Step 1: Write the failing test** `weekly goal counts only when every mission is handed in`: `todayCounts({handed:4,total:8}) === false`, `todayCounts({handed:8,total:8}) === true`, `todayCounts({handed:0,total:0}) === false`, `leftToday({handed:5,total:8}) === 3`. Load with `load(['shared/core.js','shared/bestiary.js','shared/deeds.js','shared/missions.js'])`.
- [ ] **Step 2: Run** `node --test tests/deednudges.test.js` → FAIL (`todayCounts` not a function).
- [ ] **Step 3: Implement** both functions and use them in the board text: "`N` more hand-ins make today count for the weekly goal" with `N = leftToday(L)`.
- [ ] **Step 4: Run** `node --test` → all pass.
- [ ] **Step 5: Commit** `fix: weekly mission goal needs all of the day's missions`.

### Task 2: Seen history (pages + API) and supply kinds

**Files:**
- Create: `shared/deednudges.js` (add to manifest content scripts after `shared/missions.js`, and to `tierlist`/`options` pages only if they load shared scripts that need it — not required)
- Test: `tests/deednudges.test.js`

**Interfaces:**
- Produces:
  - `NT.KEYS.deedSeen = 'nt_deedseen'`; shape `{ grounds:{[region]:1}, bosses:{[name]:1}, kinds:{[kind]:1}, sold:{[item]:1}, everDone:{[deedId]:1}, ignored:{[nudgeId]:1}, apiAt:0 }`.
  - `NT.deedNudges.emptySeen() -> Seen`
  - `NT.deedNudges.supplyKind(itemName) -> 'draught'|'salve'|'ale'|'tonic'|'sweet'|null` — strip a leading "Yuletide "; table from wiki/consumables: draught = Minor/Greater/Superior Healing Draught, Elixir of Life; salve = Healing Salve, Nettle Poultice, Healer's Balm, Ashlily Unguent; ale = Liquid Courage, Bramble Ale, Sunscorch Grog, Stormbrew Mead; tonic = Stamina/Heartwood/Hydrablood/Phoenixfire Tonic; sweet = Honey Cake, Sugared Plums, Candied Figs, Spiced Marzipan, Starfall Sugarwork, Festival Ticket, Founders' Feast Invitation. Meals and Dawnbreak Elixir → null.
  - `NT.deedNudges.addFights(seen, fights) -> seen` — for each won row (`row.won`) use `NT_BESTIARY.findMonster(row.monster)`: boss → `bosses[name]`, else `grounds[region]`.
  - `NT.deedNudges.addApi(seen, { hunting, consumables }) -> seen` — each is the raw API answer `{ ok, data: { 'YYYY-MM-DD': … } }`; hunting day `slain` names → grounds, `bosses` names → bosses; consumables day item names → `kinds` via `supplyKind`. Ignores anything not `ok:true` with an object `data`.
  - `NT.deedNudges.addDeeds(seen, deeds) -> seen` — marks `everDone[id]` for every parsed deed with `done`.

- [ ] **Step 1: Write failing tests**
  - `supply kinds`: `supplyKind('Greater Healing Draught')==='draught'`, `('Healing Salve')==='salve'`, `('Yuletide Stormbrew Mead')==='ale'`, `('Stamina Tonic')==='tonic'`, `('Candied Figs')==='sweet'`, `('Dawnbreak Elixir')===null`.
  - `API back-fill`: feed ansjo's real shape — `hunting.data['2026-12-18'] = { slain:{'Barkskin Troll':18,'Hungry Wolf':2,'Stocking Thief':3}, bosses:{'The Thornmother':1} }`, `consumables.data['2026-12-19'] = {'Healing Salve':2,'Liquid Courage':6}` → `grounds` has exactly `Whispering Wildwood` and `Nullvald Outskirts`, `bosses['The Thornmother']`, `kinds` has `salve` and `ale`.
  - `bad API answers are ignored`: `addApi(emptySeen(), { hunting:{ok:false,error:'bad_key'}, consumables:null })` deep-equals `emptySeen()`.
  - `fight log`: `addFights` with `[{monster:'Field Rat',won:true},{monster:'Grimtusk the Boar King',won:true},{monster:'Grey Wolf',won:false}]` → grounds only Outskirts, bosses Grimtusk.
- [ ] **Step 2: Run** `node --test tests/deednudges.test.js` → FAIL.
- [ ] **Step 3: Implement** the functions above in `shared/deednudges.js` (IIFE on `g.NT`, same pattern as `shared/deeds.js`).
- [ ] **Step 4: Run** `node --test` → pass.
- [ ] **Step 5: Commit** `feat: deed nudges – seen history from fights and Player API`.

### Task 3: The nudge rules

**Files:**
- Modify: `shared/deednudges.js`
- Test: `tests/deednudges.test.js`

**Interfaces:**
- Consumes: Task 1 `todayCounts/leftToday`, Task 2 `Seen`; `NT.missions.live(guild, fights, inv)` (returns `{handed,total,ready,stale,…}`); parsed deeds from `NT.KEYS.deeds` (`{list:{[id]:{id,name,done,cur,goal,next}}}`, see `shared/deeds.js parseDeeds`).
- Produces: `NT.deedNudges.list(state, nowMs) -> Nudge[]`, sorted by `urgency` desc, ignored ids removed.
  - `state = { deeds, seen, guildLive, guildAt, pets, home, gold, level }` (`home` from Task 5, may be null).
  - `Nudge = { id, deed, text, action, link, urgency /*0..3*/, until /*ms|null*/ }`.
  - Ids: `week`, `pet-archie`, `pet-daisy`, `upkeep`, `lost-<deedId>`, `event-<key>`, `wanderer`, `crown`, `supplied`, `open-deeds`.
  - `NT.deedNudges.EVENTS = [{ key:'stolen-presents', name:'The Stolen Presents', start:'2026-12-17', end:'2026-12-25T00:00:00Z', link:'events' }]` (end from wiki "before Christmas morning"; ansjo to confirm in game).
- Rules. Find deeds by **name** (`deed.name`, e.g. 'Week In, Week Out', 'Wanderer', 'Every Crown', 'Well Supplied', "Archie's Friend", 'Guarded', 'Voice of the Realm', 'Ever Watchful'); the fixture only has `slayer` and `wasps` ids, so real ids are unknown. `lost-<id>` uses whatever id the page gave.
  - No `deeds` → only `open-deeds`.
  - `week`: when Week In, Week Out not fully done, `guildAt` is today (UTC) and `!todayCounts`. Text "`N` hand-ins left today · `H` h left · week `d`/5". Urgency 3 in the last 6 h of the UTC day or when `5 - week.days > days left in week incl. today - 1`; else 1.
  - `pet-<cat>`: deed not done and `pets.day` ≠ today or count < 14. Urgency 1.
  - `lost-<id>`: for Guarded / Voice of the Realm / Ever Watchful, `seen.everDone[id]` and not done now. Urgency 3. Text "`Name` lost – 5 Boons on hold".
  - `upkeep`: `home.upkeepShare > 0`, `home.dueAt` within 24 h and `gold.bank + gold.carried < home.upkeepShare`. Urgency 3 within 6 h, else 2.
  - `event-<key>`: `start ≤ now < end`. Urgency 2 in the last 48 h, else 0.
  - `wanderer`, `crown`, `supplied`: deed not done. Candidates = regions with `min ≤ level` (bosses: boss level ≤ level + 5) not in seen. If seen count ≥ the page's `cur`: text names them ("Hunt once in Mirefen Marsh"); if lower: "one of these is new to you: A, B, …" (max 3 names, then "…"). Urgency 0.

- [ ] **Step 1: Write failing tests** (fixed clock 2026-12-05 14:00 UTC from `tests/load.js`):
  - `no deeds page yet` → `list({seen:emptySeen()}, NOW).map(n=>n.id)` deep-equals `['open-deeds']`.
  - `weekly day left` → guild today, `handed:5,total:8,week {days:3,of:7}` → nudge `week`, text contains `3 hand-ins left`.
  - `stale board` → same but `guildAt` = yesterday → no `week`.
  - `done deeds stay quiet` → Wanderer `done:true` → no `wanderer`.
  - `bosses above level are left out` → level 10, no bosses seen → `crown` text does not contain `Vulcanor`.
  - `history incomplete says it softly` → Wanderer `cur:4`, seen 3 grounds → text contains `one of these is new to you`.
  - `lost keep-up deed` → deed named 'Voice of the Realm' with id `x`, `everDone.x` set and deed not done → `lost-x`, urgency 3.
  - `ignored nudge hidden` → `seen.ignored.week=1` → no `week`.
- [ ] **Step 2: Run** `node --test tests/deednudges.test.js` → FAIL.
- [ ] **Step 3: Implement** `list` and `EVENTS`.
- [ ] **Step 4: Run** `node --test` → pass.
- [ ] **Step 5: Commit** `feat: deed nudge rules`.

### Task 4: Feed the seen history and show "Don't miss" in the Deeds tab

**Files:**
- Modify: `content/tabs/deeds.js`, `manifest.json` (content script entry for `shared/deednudges.js`), `content/main.js` (merge on load)
- Test: Playwright check per `codebase.md` "UI check that works" (fixtures + seeded storage), desktop and 390 px.

**Interfaces:**
- Consumes: Tasks 2–3; `msg({ type:'api', section, from, to })` (as in `content/tabs/stats.js:31`).
- Produces: `C.deedState() -> state` for Task 3's `list`; `C.refreshDeedSeen()`.

- [ ] **Step 1:** In `content/main.js` after fights are loaded: `seen = addFights(addDeeds(load(deedSeen), load(KEYS.deeds)?.list), C.fights)`; save. If `Date.now() - seen.apiAt > 3600e3`, request `hunting` and `consumables` with `from:'2026-12-05'`, `to:` today; `addApi`; set `apiAt`; save. Errors: keep page data, no message.
- [ ] **Step 2:** In `renderDeedsTab`, above the tracker: up to 3 rows of `list(...)`, then "`N` more" to open the rest. Row = icon, `text`, action link on the right, ⋯ with "Ignore" (sets `seen.ignored[id]`). Hidden when `cfg.mods.deeds === false`. No new CSS classes beyond one block class; reuse existing row styles.
- [ ] **Step 3:** `node --check` on edited files; `node --test` → pass.
- [ ] **Step 4:** Playwright: seed `nt_deeds` from `tests/fixtures/deeds.html` parse, `nt_guild` with 5/8 today → Goals › Deeds shows the week row; screenshot desktop and 390 px; text fits one line.
- [ ] **Step 5: Commit** `feat: Don't miss list in the Deeds tab`.

### Task 5: Upkeep due (Lodgings) and inline page hints (map, Use presses)

**Files:**
- Modify: `content/pages/lodgings.js`, `content/main.js` (map hint, next to the travel-speed reader), `content/pages/` inventory hook (where Inventory is decorated today)
- Real markup: ansjo's local reference `nullvald-webcode-reference-context/html/*.html` (read via device_bash, never copy into the repo). Add only small synthetic fixtures to `tests/fixtures/`.

**Interfaces:**
- Produces: `KEYS.home` gains `{ upkeepShare, dueAt }` (gold per day for the player's own share; ms of next payment). `NT.deedNudges.parseUpkeep(html) -> { upkeepShare, dueAt } | null` (pure, tested).

- [ ] **Step 1: Write failing test** `parseUpkeep` on a fixture built from the real Lodgings markup: returns the shown upkeep share and a `dueAt` matching the page's "next due" time; a free-cot page → `null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** and save into `KEYS.home` in `lodgingsPage()`.
- [ ] **Step 4:** Hunting Grounds map: on `.map-node[data-node]` whose region (via `NT_BESTIARY.NODE`) is a Wanderer candidate from Task 3, add a small dot with title "New ground for Wanderer". Only while Wanderer is not done.
- [ ] **Step 5:** Inventory: count trusted clicks on an item's Use button into `seen.kinds[supplyKind(name)]` (page-only users).
- [ ] **Step 6:** `node --check`, `node --test`, Playwright map + inventory check at 390 px. **Commit** `feat: upkeep warning and Wanderer map dots`.

### Task 6: Marketplace hints (≥1,000g rule, Jack of All Wares)

**Files:**
- Modify: `shared/deednudges.js`, `content/pages/market.js`
- Test: `tests/deednudges.test.js`; markup from the local reference (sell form, buy form, History tab).

**Interfaces:**
- Produces:
  - `NT.deedNudges.saleCounts(unitPrice, qty) -> { counts:boolean, minQty:number }` — counts when `unitPrice*qty >= 1000`; `minQty = ceil(1000/unitPrice)`.
  - `NT.deedNudges.parseSoldHistory(html) -> string[]` item names sold with total ≥ 1,000g.
- Hints:
  - Sell form, unit price < 1,000g: "A buyer must take `minQty`+ for the sale to count for Stallkeeper" (only if Stallkeeper not done).
  - Buy form, total < 1,000g: "Under 1,000g in all – won't count for Bargain Hunter" (only if not done).
  - Item view where NullTools advice is already List and item not in `seen.sold`: "New kind for Jack of All Wares (`cur`/`goal`)". Never on Merchant/Keep advice.

- [ ] **Step 1: Write failing tests** `saleCounts(600,1)` → `{counts:false,minQty:2}`; `saleCounts(1000,1).counts===true`; `saleCounts(250,4).counts===true`; `parseSoldHistory` on a History fixture: a 950g sale not listed, a 2×600g sale listed.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; hook hints and History parse (adds to `seen.sold`) in `market.js`.
- [ ] **Step 4:** `node --check`, `node --test`, Playwright on market fixtures desktop + 390 px. **Step 5: Commit** `feat: Marketplace deed hints`.

### Task 7: Ship v0.53.0

**Files:** `manifest.json`, `CHANGELOG.md`, `README.md`

- [ ] **Step 1:** Version → `0.53.0`; CHANGELOG entry in plain player words (one line per nudge kind + the weekly-goal fix); README feature list line for "Don't miss".
- [ ] **Step 2:** `node --test` all pass; `python3 tools/build_firefox.py` → `dist/nulltools-firefox-0.53.0.xpi`; copy to `/mnt/project-files/builds/`.
- [ ] **Step 3:** Commit, push branch, merge to main per project workflow; tell ansjo to pull and reload, and to upload the .xpi on AMO ("Upload New Version").
