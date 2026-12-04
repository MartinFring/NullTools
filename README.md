# NullTools

This extension is for the online text-based game [Nullvald](https://www.nullvald.com). It helps with visuals and statistics: a TornTools-style companion that shows what to do next, at a glance, while you play. It is read-only: it reads game pages and never clicks or plays for you.

## Features
- **In-game window** (draggable, resizable, dockable):
  - side rail with badges
  - an Overview dashboard: a Next-up card, bar tiles and status chips
  - tabs: Planner, Inventory & travel pack (pack, unpack, pin, loadouts), Guild missions, Items keep/sell, Bosses, Deeds, Medical, Loot log
- **Toolbar popup:** the same dashboard, quick links and foldable detail sections.
- **Items hub:**
  - **Planner:** best next hunt, gathering spot, upgrades, deeds and missions.
  - **Materials tier list:** what to keep and what to sell.
  - **Recipes:** sorting, progression stages, best value for your gold.
  - **Tools:** gathering tool upgrade tracker.
  - **Market:** fair prices, trends, and flags for odd trades.
  - **Tracked:** recipes you're farming for.
- **Look settings:** four themes (Brass, Midnight, Parchment, High contrast), heading and body fonts, density, corners, opacity and an Alt+N hotkey.
- **Alerts and toolbar badge** for full bars, bosses, missions and cooldowns.

## Install (Chrome / Edge / Brave)
1. Download this repository (green **Code** button → **Download ZIP**, or `git clone https://github.com/MartinFring/NullTools.git`) and keep the folder somewhere permanent – Chrome loads it from there.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `nulltools` folder (the one containing `manifest.json`).
4. Pin NullTools to the toolbar (puzzle-piece icon → pin).
5. Open Nullvald once while logged in. The dashboard fills in straight away.

To update: `git pull` (or download the ZIP again over the old folder), then press the ⟳ reload button on the NullTools card in `chrome://extensions`. If you load it unpacked, NullTools also notices a new version on disk and reloads itself.

If you used the "Nullvald – Toolkit" userscript, turn it off in Tampermonkey: NullTools replaces it.

## Development
- Plain Manifest V3, no build step: edit the files and reload the extension.
- `shared/` holds the logic shared by every surface:
  - `core.js`: parsers, the market check and the theme engine
  - `planner.js`, `items.js`, `missions.js`, `deeds.js`, `bestiary.js`
  - `icons.js`: the embedded Icons8 icons
- `icons8.json` records which Icons8 pack and icon ids are used. Keep new icons in the same pack.
- See [CHANGELOG.md](CHANGELOG.md) for the version history.

## Credits & licence

**Interface icons: [Icons by Icons8](https://icons8.com)** (iOS outline set, free licence with attribution).
- Used under the [Icons8 Universal Multimedia License Agreement](https://intercom.help/icons8-7fb7577e8170/en/articles/5534926-universal-multimedia-license-agreement-for-icons8). **By installing or using NullTools you agree to those terms for the icons.**
- Do not extract the icons from NullTools or reuse them as separate files, and do not remove the Icons8 credit links. If you pass NullTools on, keep this section and the credits.
- The icons are embedded in `shared/icons.js` and coloured by the theme at display time. The icon files themselves are not modified.

**Game content:** item icons, monster pictures, and all game names and information belong to [Nullvald](https://www.nullvald.com). NullTools only reads and displays them from the game's own pages.

NullTools is a free fan-made helper. It is not affiliated with Nullvald or Icons8.
