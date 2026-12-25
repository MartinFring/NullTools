# Game-menu tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native, chosen by ansjo: "Gör det här noggrant nu").

**Goal:** The in-game window's sections follow the game's own menu (Now, Training, Market, Hunting, Gathering, Items, Goals) so every view has one obvious home.

**Architecture:** The section/view map, the page→view map, the "what this view is for" lines and the migration of saved layouts move into a new pure module `shared/layout.js` (`NT.layout`), testable in node. `content/window.js` reads it instead of its own `SECTIONS0`. The old Plan view is split into renderers for its parts; new small renderers cover Monsters, Prices and Upgrades.

**Tech Stack:** plain JS content scripts (Chrome MV3 + Firefox), node:test.

**Spec:** `docs/superpowers/specs/2026-12-25-window-nav-mockup.html` (v3) + the agreed answers Q1–Q10 in the project thread (25 Dec 2026).

## Global Constraints
- Tab names (Q1): Now · Training · Market · Hunting · Gathering · Items · Goals; full game name as hover title.
- Order (Q2): the game's menu order as above.
- Keep or sell lives in Items (Q3). Items = Bag · Upgrades · Keep or sell · Tracked (Q4). Training = Kits · Planner · Gains · Programme (Q5, Train Planner kept as "Planner").
- No new tabs for Guild/Lodgings/Temple/Shops/Bank (Q6): Missions, Deeds, Save for → Goals; bosses stay on Now.
- Customise (Q7): hide + reorder sections/views/cards, rename and icons stay; "Move to another section" is removed.
- Phone (Q8): the bottom bar wraps to two rows, icon + short name.
- Library (Q9): nav shows only Items and Recipes; other Library views stay reachable as "⤢ Larger".
- Release (Q10): 0.61.0 entry, after 0.60.0. Read-only rule unchanged. Max 4 views per section.
- App text in English, plain words for players.

## Review Focus
1. A saved `ui.tab`/`startOn`/`subs` pointing at a removed view (`planner`) → window opens on Training › Kits, no blank body.
2. A saved layout with `hiddenSec: ['log']`, `viewSec`, old `secOrder` → migrates once (`ui.layoutV = 2`), Hunting hidden, no moved views.
3. A pasted NT1 share code from 0.60 → sanitised through the same migration.
4. A feature turned off (loot off, planner off) → its views and empty sections leave the rail.
5. Phone width 390 px → 9 rail buttons in two rows, nothing cut off.

---

### Task 1: `shared/layout.js` + tests
- Create `shared/layout.js` exporting `NT.layout = { SECTIONS, SEC_KEYS, PAGE_VIEW, WHAT, viewForPath(path), migrate(ui) }`.
  - `SECTIONS`: `[key, icon, label, title, [[viewKey, label], …]]`.
  - `PAGE_VIEW`: `training-hall→kits, market→market, shops→items, inventory→bag, arms-and-armour→upgrades, shops/blacksmith→upgrades, hunting-grounds→monsters, fight-log→loot, gathering→gather, adventurers-guild→missions, deeds→deeds, lodgings→savefor, stables→savefor`; longest prefix wins.
  - `migrate(ui)`: idempotent; when `ui.layoutV !== 2`: `planner→kits` in tab/startOn/back, drop `viewSec`, `secOrder`, `viewOrder` of removed sections, `hiddenSec log→hunt`, drop `secNames/secIcons.log`, drop `subs`; set `layoutV = 2`.
- Test `tests/layout.test.js`: every view in exactly one section; ≤4 views per section; `viewForPath('/shops/blacksmith?x')==='upgrades'`, `('/shops/tavern')==='items'`, `('/wiki')===null`; migrate cases from Review Focus 1–2; migrate twice = same result.
- Add to manifest content_scripts before `shared/icons.js`, and to `tools/build_firefox.py` if it lists files.

### Task 2: window.js uses NT.layout
- `SECTIONS0`, `SEC0` from `NT.layout`; settings section kept internal.
- Run `NT.layout.migrate(ui)` once at `buildUi()` and in `sanitizeLayout()`.
- Remove "Move to …" menu items and `viewSec` handling; presets rewritten for new keys (Minimal: hide hunt, gather, goals; Hunter: hunt first; Trader: market + items first).
- Render map: add `kits, gains, programme, savefor, monsters, prices, upgrades, gather`; drop `planner`.
- `enabledViews`: planner-based views follow `m.planner`, loot views `m.loot`, market views `C.cfg.market`.
- Badges: missions; `upgrades` = affordable gear upgrades; drop `planner`.
- Rail button title = full game name.

### Task 3: split Plan into views (content/tabs/planner.js)
- `C.renderKitsTab()` (training line + happy jump card + shopping for training), `C.renderGainsTab()` (Get stronger), `C.renderSaveForTab()` (home + horse rows only), `C.renderGatherTab()`, `C.renderUpgradesTab()` (weapon/armour rows from saveFor gear, armour-upgrade rec, `NT.items.toolPlan` next tools, other upgrade recs).
- Remove `renderPlannerTab`, fold buttons.
- goals.js: `C.renderProgrammeTab()` = `statHtml`; `renderGoalsTab` without it (view "Priorities").

### Task 4: Monsters and Prices views
- `content/tabs/hunts.js`: `C.renderMonstersTab()` – `plannerNow().hunts`, top 10 by gold/courage: name (link to hunting grounds), Lv, win %, g/courage, XP/courage; ⤢ Larger → Library `planner`.
- `content/tabs/market.js`: `C.renderPricesTab()` – your priced items: 5 rising, 5 dropping (by `assessMarket().trend`), sold 7d; ⤢ Larger → Library `market`.

### Task 5: "For this page", first-3-opens line, ⤢ Larger
- Body top: `📍 For this page: <view> [Open]` when `viewForPath(location.pathname)` is enabled and not on screen.
- Under the view tabs: `WHAT[view]` while `ui.seenV[view] < 3` (counted once per view switch).
- ⤢ Larger link on track, stats, prices, monsters, upgrades (tools).

### Task 6: phone, Library, docs
- CSS `.w.mob .tabs{flex-wrap:wrap}` buttons `flex:1 0 19%`.
- tierlist.html: hide Tools, Market prices, Plan, Training calc, Hunting stats, Tracked nav buttons (views still open by `?view=`).
- CHANGELOG `## 0.61.0 – Tabs that match the game` (unreleased, after 0.60.0), README tab list, GLOSSARY if it lists sections.

### Task 7: verify
- `node --check` every edited JS; `node --test tests/*.test.js` (baseline: 1 known failure in "Latest sales" test).
- Headless Chrome with a fixture page: desktop window + 390 px; each section opens; migration from a 0.60 `ui`.
