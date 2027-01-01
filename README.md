<p align="center">
  <img src="docs/images/hero.webp" alt="NullTools – the companion for Nullvald" width="100%">
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/github/manifest-json/v/MartinFring/NullTools?label=version&color=e3b65c&labelColor=2c231b">
  <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-e3b65c?labelColor=2c231b&logo=googlechrome&logoColor=f0d08a">
  <img alt="No automation" src="https://img.shields.io/badge/automation-none-8fd16f?labelColor=2c231b">
  <img alt="Themes" src="https://img.shields.io/badge/themes-8-7fb0ff?labelColor=2c231b">
</p>

# NullTools

This extension is for the online text-based game [Nullvald](https://www.nullvald.com). It helps with visuals and statistics: a TornTools-style companion that shows what to do next, at a glance, while you play. It never plays for you: it reads game pages, and only acts (pack, use, equip) when you click a button.

## A quick tour

### The in-game window
Floats over every game page. You can drag it, resize it, pin it beside the game with 📌 (the game moves over so nothing is covered), or hide it with <kbd>Alt</kbd>+<kbd>N</kbd>. The side rail shows a badge wherever something needs you.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/images/window-overview.webp" alt="Now section"><br><b>Now</b><br><sub>Next-up card, shortcuts, status chips</sub></td>
    <td align="center" width="33%"><img src="docs/images/window-planner.webp" alt="Training view"><br><b>Training › Kits</b><br><sub>Happy jump kit, today's training</sub></td>
    <td align="center" width="33%"><img src="docs/images/window-inventory.webp" alt="Bag view"><br><b>Items › Bag</b><br><sub>Use, pack, unpin, save a loadout</sub></td>
  </tr>
</table>

### Toolbar popup and window settings
<table>
  <tr>
    <td align="center" width="45%"><img src="docs/images/popup.webp" alt="Toolbar popup" width="340"><br><b>Popup</b><br><sub>Quick links, next-up card and every timer, one click away</sub></td>
    <td align="center" width="55%"><img src="docs/images/window-settings.webp" alt="Window settings" width="400"><br><b>Make it yours</b><br><sub>Theme, icon pack, fonts, density, size, opacity, docking and which tabs to show</sub></td>
  </tr>
</table>

### The Library
A full-page companion (opened from the Library button in the window's rail): planner, keep-or-sell tier list, recipes, tool upgrades, a market check and your farming list.

<p align="center"><img src="docs/images/library-plan.webp" alt="Plan in the Library" width="100%"><br><sub><b>Plan</b>: what to do now, the best monsters for gold and XP, and which consumables to craft next – with where every material comes from</sub></p>

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/images/library-items.webp" alt="Items list"><br><b>Items</b><br><sub>S/A/B/C tiers: what to keep, what to sell, and what it makes</sub></td>
    <td align="center" width="50%"><img src="docs/images/library-market.webp" alt="Market prices"><br><b>Market prices</b><br><sub>What your items sell for and how fast, grouped by kind, plus a list of items with no known use yet</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/images/library-calc.webp" alt="Training calculator"><br><b>Training calculator</b><br><sub>Check a focus jump session by session, with the gains your own Training Hall shows</sub></td>
    <td align="center" width="50%"><img src="docs/images/library-tools.webp" alt="Tool upgrades"><br><b>Tools</b><br><sub>Every gathering tool upgrade: what you have, what's missing and where to get it</sub></td>
  </tr>
</table>

### Themes, accents and icon styles
<p align="center">
  <img src="docs/images/themes-loop.webp" alt="Themes cycling" width="280">
  &nbsp;&nbsp;
  <img src="docs/images/themes.webp" alt="Modern dark with Colour icons, Modern light with Glossy, Forest with Pixel, Crimson with serif fonts, Brass with a teal accent" width="100%">
</p>
<p align="center"><sub>Modern dark + Colour icons · Modern light + Glossy · Forest + Pixel · Crimson + Serif · Brass + Teal accent. Switch them under ⚙ Settings (bottom of the window's rail, or in the Library).</sub></p>

> Screenshots use sample data. The hero and theme pictures show an older layout. Game artwork is left out.

## Features
- **In-game window** (draggable, resizable, dockable):
  - seven sections, Now and Goals first and the rest named after the game's own menu, in a side rail with badges (⟳ Refresh in the title bar reads inventory, prices, shops and training again) (on a phone: Now, Goals, Training, Items and More along the bottom; More holds the other sections, the Library and Settings). When the game page you're on has its own view, a "📍 For this page" line takes you there in one press; the window never switches by itself:
    - **Now** (what should I do now?): a Next-up card, Shortcuts (your most used pages and one-tap travel to the hunting grounds), status chips and the training line. The four bar tiles are off by default (the game's top bar shows them); turn them on in ✎ Customise
    - **Goals:** Save for (your home and horses), Guild missions, Deeds, Priorities (one main goal, what you never do, suggestions you ignored and items you keep all of)
    - **Training:** Kits (today's energy, then the Train Planner: three steps: pick a kit – Budget (most training per gold, within the gold you carry and have in the Bank), Medium cost/gain (where more gold stops paying) or Best gains>cost (biggest), each showing the gold still to spend, a saved kit or your own – edit it in one list, and see your energy, courage and focus after it, the sessions it gives and when to start; Start jump opens the step-by-step happy jump helper with a quarter-hour timer; set things aside for later or for sale), Gains (which stat gets you to a 95% win against your next monsters), Programme (where gold buys the most training: programme, home improvements, a better home or a daily happy jump)
    - **Market:** Worth listing (buy orders that beat merchants, and real deals) and Prices (what you own whose price is rising or dropping, backed by real sales)
    - **Hunting:** Monsters (where to hunt: win chance, gold and XP per courage), Fights (loot log) and Stats (gold, XP and loot per hour, gold per day, best monsters, and for supporters the game's own numbers from the Player API)
    - **Gathering:** your five skills (level, what your spot gives and what it's used for, the next spot, the best material later), when gathering pays more than hunting, and the armour you can gather for
    - **Items:** Bag (inventory & travel pack: pack, unpack, keep packed, named loadouts you can load or pack in one press, foldable categories, a clear warning when you're outside the city), Upgrades (weapon, armour and tool upgrades: your win chance against your next monster with each one, and the materials they take, linked to the Marketplace), Keep or sell (items NullTools knows no use for get no advice – your call; one answer per item, like "Sell 1,228 · keep 1"; press Keep all on an item you don't want to farm again and no sell advice touches it), Tracked (your shopping / tracking list)
  - each view says what it is for the first three times you open it; ⤢ Larger opens the bigger copy in the Library (Tracked, Stats, Prices, Monsters, Upgrades)
  - **⋯ on every suggestion:** ignore it (with Undo) or change your goals; the planner, popup and hub all follow your main goal
  - **✎ Customise** (title bar), in four tabs: **Layout** (starter layouts, rename sections and views, section icons, pick the view the window opens on, ↑ ↓ and hide), **Now** (per card options: how many suggestions, which shortcuts, chips on one line, training line or card), **Window** (rail icons/names, badge style, item tags everywhere / only in NullTools / off) and **Share** (layout code). Every change has Undo; the buttons only show while ✎ is on.
  - **⚙ Settings** (bottom of the rail, next to the Library): one settings page for everything – look, window size and position, features, market numbers, backup – opened over the game, with a live preview of what each setting changes
  - every block is its own card with a coloured edge for its kind (sell, keep, later, gathering, training, fights, goals); help text sits behind a small ⓘ, and buttons, tabs and badges show a hint on hover (tap ⓘ on a phone)
  - item tooltips: hover any material or consumable for what it's used for, its S–C grade and why – also on item names in Market (Deals, Prices), Hunting drops, Tracked and Items (dotted underline)
- **Next up** plans backwards from your next happy jump: kit, courage, jump, Dawnbreak Elixir, train again, with the following steps in one line. It holds your energy when a jump is close and sends you to a boss you can beat and reach in time.
  - **Bosses on Now:** awake, when you can claim one again, and a likely time window once your own sightings show a rhythm. Read from pages you open; no extra requests, no alerts.
- **Toolbar popup:** a launcher: Next up, what needs you, quick links, the Library and Open NullTools.
- **Library** (the old Items hub, opened from the Library button at the bottom of the window's rail): look-up views first (Items: one line per item with a details panel, filter buttons and foldable tiers, and a "spare to sell" count that lists exactly those items; Recipes, Tools, Market prices with its own Scan button and an Unknown use list), then the wider versions of window views (Plan, Training calc, Hunting stats, Tracked):
  - **Planner:** what to do now, a happy-jump planner (the best tonic + sweet kit for one full booster cooldown, Torn-style), the best monsters for gold and XP, a shopping list with where every material comes from, gathering and upgrades.
  - **Materials tier list:** what to keep and what to sell.
  - **Recipes:** sorting, progression stages, best value for your gold.
  - **Training calc:** focus-jump calculator – your natural max energy plus the tonics and sweets you pick, programme, session by session. The sidebar has quick buttons to scan the market and inventory or sync the fight log now.
  - **Tools:** gathering tool upgrade tracker.
  - **Market:** fair prices, trends, and flags for odd trades.
  - **Tracked:** recipes you're farming for.
- **Compare profiles:** on another adventurer's profile, every stat (duels, monsters, bosses, missions, days, level, gathering skills, deed categories and ranks done) shows how many more (green +N) or fewer (red −N) you have. School and Adventurers' Guild ranks are compared too, school only when you're in the same school. Your own numbers come from your own profile page. Turn it off under Settings › Features.
- **Pet the cats reminder (home page):** the napping cat (Archie or Daisy) glows with *Pet Daisy · 3/14 today* until the 14 pets a day that count for its deed are done. It counts your own pets only.
- **Don't miss (Goals › Deeds):** deed progress you'd lose or miss (weekly mission day, cats, upkeep, lost keep-up deeds, events); progress with no hurry (new grounds, bosses, supplies) is under Tips for open deeds, plus hints on the map and Marketplace (1,000g rule, Jack of All Wares).
- **Travel times with your horse:** read from the Hunting Grounds map while you're in the city (falls back to the Wayfarer Boon), so every travel time matches the game.
- **Quick undercut (Marketplace › My market):** when someone else asks less than you, a ↓ button under the listing fills in a price just under theirs (1g by default, change it in Settings › Market values). **Undercut all** does every listing at once. It only fills in the price field: you still press the game's own **Save all changes**. When that would pay less than merchants after tax, it shows a red, locked ✋ label with the merchant price instead; press it to undercut anyway, and warns (⚠) when the other offer is far under what the item really sells for.
- **Notify me when ready:** a 🔔 button on Next up steps that wait for a time (enough courage for an awake boss, a happy jump). You get a note in the game, and a desktop notification if you allow it. Only when you press it, and only while your browser is open.
- **My market alerts:** every 10 minutes, while your browser is open and you're logged in, NullTools reads My market and shows a note in the game when another seller asks less than you, with the same advice as the ↓ button. Told once per offer. A desktop notification is optional (off by default, Settings › Market values). It never changes a price.
- **Look settings:** eight themes (Nullvald, Midnight, Parchment, Modern dark, Modern light, Forest, Crimson, High contrast), accent colours, five Icons8 icon styles (iOS outline, iOS filled, Colour, Glossy, Pixel), heading and body fonts, density, corners, opacity and an Alt+N hotkey.
- **Toolbar badge** with the bar of your choice (courage by default).

## Privacy and the Player API key

NullTools keeps everything it reads in your browser's own extension storage. Nothing is sent to the developer or anyone else: game data only goes to and from nullvald.com. The popup, Settings and Library pages load their fonts from Google Fonts, so Google sees your IP address when they open. Full policy: [PRIVACY.md](PRIVACY.md).

If you're a supporter and add a Player API key (Settings › Player API):
- the key is stored only on that device, in `chrome.storage.local` (never synced);
- only the background script reads it, and sends it only to `https://www.nullvald.com/api.php` in the `Authorization` header, never in the address, without cookies;
- it's left out of backups, CSV exports and layout codes, and game pages can't read it;
- **Remove key** deletes it. If you think someone has seen it, delete it in the game too and make a new one. Never paste it in a chat or an issue.

## Install (Chrome / Edge / Brave)
1. Download this repository (green **Code** button → **Download ZIP**, or `git clone https://github.com/MartinFring/NullTools.git`) and keep the folder somewhere permanent – Chrome loads it from there.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the downloaded folder (the one containing `manifest.json`).
4. Pin NullTools to the toolbar (puzzle-piece icon → pin).
5. Open Nullvald once while logged in. The dashboard fills in straight away.

To update: `git pull` (or download the ZIP again over the old folder), then press the ⟳ reload button on the NullTools card in `chrome://extensions`. If you load it unpacked, NullTools also notices a new version on disk and reloads itself.

If you used the "Nullvald – Toolkit" userscript, turn it off in Tampermonkey: NullTools replaces it.

## Install on Android (Firefox)

Chrome on Android can't run extensions, but Firefox for Android can. On a phone the in-game window becomes a bottom sheet (tap the round button to open it, tap the title bar to fold it), and the popup and Library fit the screen.

1. On your phone, download `nulltools-firefox-<version>.xpi` from the [latest release](https://github.com/MartinFring/NullTools/releases/latest). That file is signed by Mozilla and installs in regular Firefox. (The `-unsigned.xpi` only installs in Firefox Nightly. You can also build it yourself with `python3 tools/build_firefox.py`, which writes `dist/nulltools-firefox-<version>.xpi`.)
2. In Firefox for Android: open the menu → **Settings** → **About Firefox**, tap the logo five times to unlock the debug menu, then go back to Settings → **Install extension from file** and pick the `.xpi`.
3. Allow the extension to run on nullvald.com when Firefox asks, then open the game.

Prices and inventory sync whenever you open the game, because Android may pause background work.

New versions are built, signed and attached to a GitHub release automatically; see [the maintainer signing guide](.github/firefox-signing.md) for how that is set up.

## Development
- Plain Manifest V3, no build step: edit the files and reload the extension.
- `shared/`: logic shared by every surface
  - `core.js`: parsers, the market check and the theme engine
  - `planner.js`, `goals.js`, `items.js`, `missions.js`, `deeds.js`, `bestiary.js`, `bosses.js`, `depths.js`, `nextup.js`: game data and advice
  - `profile.js`: reads a profile page and compares it with yours; `icons.js`: the embedded Icons8 icons; `itemtip.js`: item tooltips; `preview.js`: the live settings preview; `embed.js`: lets pages shown over the game close with Esc
- `content/`: the script that runs on the game's pages, split up so each part is easy to find
  - `base.js`: shared state and helpers (storage, icons, links); `main.js`: start-up, runs last
  - `window.js`: the in-page window (CSS, section rail and view tabs, Settings, title bar, redraw); `overlay.js`: opens the Library and settings over the game
  - `tabs/`: one file per window view (overview, planner, goals, inventory, bank, tracker, missions, items, deeds, loot, market, stats)
  - `pages/`: what NullTools adds to game pages (hunting grounds, market, shops, gathering, lodgings, adventurer profiles)
  - The files share `NT.content`, and their order in `manifest.json` matters: `base.js` first, `main.js` last.
- `tierlist/`: the Library page; `popup/`: the toolbar popup; `options/`: the Settings page; `background.js`: the service worker (badge, alarms, sync)
- `tests/`: parser and advice tests on saved game pages. Run `node --test` from the repository root. `tests/pages/` holds page fixtures for the headless browser checks.
- `tools/build_firefox.py`: builds the Firefox / Android package into `dist/`.
- `icons8.json` records which Icons8 pack and icon ids are used. Keep new icons in the same pack.
- See [CHANGELOG.md](CHANGELOG.md) for the version history.

## Credits & licence

**Interface icons: [Icons by Icons8](https://icons8.com)** (iOS outline, iOS filled, Color, Fluency and Arcade sets; free licence with attribution).
- Used under the [Icons8 Universal Multimedia License Agreement](https://intercom.help/icons8-7fb7577e8170/en/articles/5534926-universal-multimedia-license-agreement-for-icons8). **By installing or using NullTools you agree to those terms for the icons.**
- Do not extract the icons from NullTools or reuse them as separate files, and do not remove the Icons8 credit links. If you pass NullTools on, keep this section and the credits.
- The icons are embedded in `shared/icons.js` and coloured by the theme at display time. The icon files themselves are not modified.

**Game content:** item icons, monster pictures, and all game names and information belong to [Nullvald](https://www.nullvald.com). NullTools only reads and displays them from the game's own pages.

**Code licence:** the NullTools source code is open source under the [MIT License](LICENSE) – anyone may use, fork and continue the project. The Icons8 icons and Nullvald's game content are not covered by it; see [LICENSE](LICENSE) for the details. Forks may keep the icons on Icons8's terms (keep the credits) or swap in their own.

NullTools is a free fan-made helper. It is not affiliated with Nullvald or Icons8.
