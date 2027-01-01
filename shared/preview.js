/* NullTools – the settings preview (v0.42). A small sample of the window in the player's current look, shown beside the
 * in-game window's Settings and on the All settings page. Pointing at (or pressing) a setting marks the parts it changes;
 * pointing at a feature on the All settings page shows a sample of what that feature adds to the game.
 * Colours are the palette's own hex values so every theme recolours them (NT.THEME.themed). */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});
  // which marked parts (data-pv tokens) each setting changes, and the line that says so
  const LOOK = {
    theme: ['all', 'Theme changes every colour in NullTools: the window, the popup, the Library and these pages.'],
    accent: ['acc', 'Accent colour changes the marked parts: buttons, the selected section, headings and tags.'],
    icons: ['ic', 'Icons swaps the marked icons: the side rail, shortcuts and item lines.'],
    hfont: ['hf', 'Heading font changes the marked titles.'],
    bfont: ['bf', 'Body font changes all the marked text.'],
    density: ['den', 'Density changes the space inside the marked cards and lines.'],
    corners: ['cor', 'Corners rounds or squares the marked cards and buttons.'],
    w: ['win', 'Width changes this window itself: watch it as you pick.'], h: ['win', 'Height changes this window itself.'],
    scale: ['all', 'Text size makes everything in the window bigger or smaller.'], opacity: ['win', 'Opacity lets the game show through this window.'],
    dock: ['win', 'Position: floating over the page, or docked to the left or right edge. Docked, the game moves over so the window never covers it.'],
  };
  const T = (cls, txt) => `<span class="pvt ${cls}" data-pv="acc">${txt}</span>`;
  // the three samples: what Now, Items and Goals look like with your look
  function sample(kind) {
    const rail = (on) => `<nav class="pvr" data-pv="den">${[['now', '⏱', 'Now'], ['train', '🏋', 'Training'], ['items', '🎒', 'Items'], ['goals', '🎯', 'Goals']].map(([k, i, l]) => `<span class="${k === on ? 'on' : ''}" data-pv="${k === on ? 'acc ic cor' : 'ic'}">${i}<i data-pv="bf">${l}</i></span>`).join('')}</nav>`;
    let c = '';
    if (kind === 'items') {
      c = `<div class="pvh" data-pv="hf acc">Keep or sell</div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">🧺</b> Nettle Bundle</span>${T('lst', 'List 300')}</div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">💀</b> Copper Trinket</span>${T('mer', 'Merchant')}</div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">🍯</b> Wild Honey</span>${T('keep', 'Keep 40')}</div>
        <div class="pvbs"><span class="pvb" data-pv="cor bf">Library</span><span class="pvb pr" data-pv="acc cor">🎒 Pack it</span></div>`;
    } else if (kind === 'goals') {
      c = `<div class="pvh" data-pv="hf acc">My goal</div>
        <div class="pvc" data-pv="den cor"><b data-pv="bf">Reach Whispering Wilds</b><small data-pv="bf">2 monsters still under 80% win · about 3 days</small><span class="pvbar" data-pv="acc"><i style="width:62%"></i></span></div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">🏋</b> Train strength</span><small>+14 a day</small></div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">⚔</b> Old Mill Spider</span><small>~92% win</small></div>`;
    } else {
      c = `<div class="pvh" data-pv="hf acc">Now</div>
        <div class="pvn" data-pv="den cor"><small data-pv="bf">Next up · Now</small><b data-pv="bf">Train – energy 100/100</b><span data-pv="bf">20 sessions available</span><span class="pvb pr" data-pv="acc cor">Go to Training Hall →</span></div>
        <div class="pvsc" data-pv="den"><span data-pv="ic cor">⚔ Hunting</span><span data-pv="ic cor">🏋 Training</span><span data-pv="ic cor">⛏ Gathering</span></div>
        <div class="pvl" data-pv="den bf"><span><b data-pv="ic">🧺</b> Nettle Bundle</span>${T('lst', 'List 300')}</div>`;
    }
    return `<div class="pvm" data-pv="all">${rail(kind === 'items' ? 'items' : kind === 'goals' ? 'goals' : 'now')}<div class="pvx">${c}</div></div>`;
  }
  // All settings → Features (and other options): a sample of what each one adds, on the page where it shows
  const SPOT = (cls) => `data-pv="feat" class="${cls}"`;
  const FEAT = {
    'mods.meters': ['the in-game window', 'Meters adds live countdowns for your bars to the window (the game\'s top bar already shows the numbers).', `<div class="pvc"><b>⚡ Energy 85/100</b><small>full in 25m</small><span ${SPOT('pvbar')}><i style="width:85%"></i></span></div>`],
    'mods.focus': ['the in-game window', 'Training timer adds the Training line: sessions you can do, focus and when sweets fade.', `<div ${SPOT('pvc')}><b>🏋 Training</b><small>20 sessions · focus 1900/2000 · sweets fade in 6m</small></div>`],
    'mods.hunt': ['the Hunting Grounds page', 'Hunting efficiency adds the marked tags to monster cards in the game.', `<div class="pvc"><b>💀 Old Mill Spider</b><small>Nullvald Outskirts · Lv 6</small><div ${SPOT('pvtags')}>${T('use', '★ Best gold')}${T('lst', '12.4g / courage')}${T('keep', '31 XP / courage')}</div></div>`],
    'mods.deeds': ['the Deeds page and Goals › Deeds', 'Deed planner sorts your deeds into almost done, quick wins and later, with time estimates.', `<div ${SPOT('pvc')}><b>🏆 Almost done</b><small>Slay 100 spiders · 92/100 · ~10 min</small></div>`],
    'mods.bag': ['the in-game window (Items › Bag)', 'Inventory & travel pack adds the Bag: use, pack and unpack, loadouts, without opening the Inventory page.', `<div ${SPOT('pvc')}><b>🎒 Travel pack 6/8</b><small>Loadout "Foraging" · 🎒 Pack it</small></div>`],
    'mods.planner': ['the window, the popup and the Library', 'Planner adds Next up and the Plan: the best monster, gathering spot, upgrades, deeds and missions for you.', `<div ${SPOT('pvn')}><small>Next up · Hunt</small><b>Best gold: Old Mill Spider</b><span>📍 Nullvald Outskirts · no travel time</span></div>`],
    'mods.boss': ['the in-game window (Now) and the popup', 'Bosses shows who is awake, when you can claim one again and when one is likely. It reads the pages you open and sends no alerts.', `<div ${SPOT('pvc')}><b>💀 Grimtusk the Boar King</b><small>awake, 42m left · no travel</small></div>`],
    donateReward: ['Next up', 'After a won Extermination, Next up reminds you to donate the pay before it says to bank your gold.', `<div ${SPOT('pvn')}><small>Next up · Gold</small><b>Donate your Extermination pay: 900g</b><span class="pvb pr">Go to your guild →</span></div>`],
    'mods.missions': ['the window and the Guild page', 'Mission tracker shows the Guild missions with live progress and what each one still needs.', `<div ${SPOT('pvc')}><b>📜 Missions 7/8</b><small>Rabbit Pelt 6/10 · Whispering Wilds</small></div>`],
    'mods.loot': ['Hunting › Fights and Stats', 'Loot & drop log reads your Fight log: win rate, gold, XP and drops per monster.', `<div ${SPOT('pvc')}><b>📊 Last 7 days</b><small>212 fights · 94% won · 1,840g · 3,120 XP</small></div>`],
    undercut: ['Marketplace › My market', 'Under a listing where someone else asks less, a button fills in a price just under theirs. You still press Save all changes yourself.', `<div class="pvc"><b>Silverleaf</b><small style="color:#e07560">Someone else asks 2,945g</small><span ${SPOT('pvtags')} style="color:#8fd16f;border:1px solid #8fd16f;border-radius:10px;padding:1px 8px;font-size:12px">↓ 2,944g</span></div>`],
    undercutStep: ['Marketplace › My market', 'How many gold under the other offer the ↓ button fills in. 1 = one gold cheaper.', `<div class="pvc"><b>Silverleaf</b><small style="color:#e07560">Someone else asks 2,945g</small><span ${SPOT('pvtags')} style="color:#8fd16f;border:1px solid #8fd16f;border-radius:10px;padding:1px 8px;font-size:12px">↓ 2,944g</span></div>`],
    marketAlert: ['every Nullvald page', 'A note in the corner when another seller is cheaper on one of your listings. It links to My market; you set the price yourself.', `<div ${SPOT('pvc')}><b>Silverleaf: someone asks less</b><small>Someone else asks 2,945g, you ask 2,962g.</small></div>`],
    marketAlertDesktop: ['your desktop', 'The same note as a notification from your browser, for when the game is not in front.', `<div ${SPOT('pvc')}><b>Silverleaf: someone asks less</b><small>Someone else asks 2,945g, you ask 2,962g.</small></div>`],
    'mods.compare': ['other adventurers\' profile pages', 'Compare profiles adds, under each stat, how many more (green) or fewer (red) you have.', `<div class="pvc"><b>731</b><small>Monsters slain</small><span ${SPOT('pvtags')} style="color:#7fd17f;font-weight:600">+112</span></div>`],
    showWindow: ['every Nullvald page', 'Shows the NullTools window on the game. Everything is also in the toolbar popup.', `<div ${SPOT('pvc')}><b>NullTools</b><small>The window with Now, Goals, Items and Log</small></div>`],
    market: ['the Inventory and Marketplace pages', 'Market values adds the marked advice to the game\'s Inventory and Marketplace.', `<div class="pvl"><span>🧺 Nettle Bundle ×1,240</span><span ${SPOT('pvtags')}>${T('lst', 'List 300 · ~6 days')}${T('mer', '940 to merchants')}</span></div>`],
    'mods.items': ['your Inventory page and Items › Keep or sell', 'Keep-or-sell advice adds the S–C grade and keep / sell amounts.', `<div class="pvl"><span>🍯 Wild Honey ×64</span><span ${SPOT('pvtags')}>${T('use', 'A')}${T('keep', 'Keep 40')}${T('mer', 'Sell 24')}</span></div>`],
    badge: ['the toolbar icon', 'The number on the NullTools toolbar icon.', `<div ${SPOT('pvc')}><b>🧰 <span class="pvt use">22</span></b><small>Courage, energy, health or focus</small></div>`],
  };
  const MARKET = {
    balanced: 'Balanced: List 300 · about 6 days, the rest to merchants.',
    quick: 'Quick sales: List 120 (sells within a week), 180 to merchants.',
    patient: 'Patient: List all 300 · about 6 days, at a better price.',
    hunter: 'Bargain hunter: deal tags from 10% under the real price.',
  };
  const CSS = `
  .pvm{display:flex;border:1px solid #3d3020;border-radius:8px;overflow:hidden;background:#221a14;font-family:Inter,system-ui,sans-serif;font-size:12px;color:#e9dcc4}
  .pvr{width:46px;flex:none;display:flex;flex-direction:column;gap:2px;padding:5px 3px;border-right:1px solid #3d3020;background:rgba(0,0,0,.2)}
  .pvr span{display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 0;border-radius:6px;color:#9c8b6c;font-size:15px} .pvr span i{font-style:normal;font-size:9.5px;font-weight:600}
  .pvr span.on{background:#4a3818;color:#f0d08a;box-shadow:inset 3px 0 0 #d9a441}
  .pvx{flex:1;min-width:0;padding:8px 9px;display:flex;flex-direction:column;gap:6px}
  .pvh{font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.05em;color:#d6aa55;font-size:13.5px}
  .pvn{position:relative;border:1px solid #6b5228;border-radius:8px;background:#2a2017;padding:8px 9px;display:flex;flex-direction:column;gap:2px;overflow:hidden}
  .pvn::before{content:"";position:absolute;left:0;right:0;top:0;height:3px;background:linear-gradient(90deg,#c0461c,#e3b65c)}
  .pvn small{color:#ff9d4d;font-size:10.5px;font-weight:650} .pvn b{font-size:12.5px} .pvn span{color:#b9a888;font-size:11px}
  .pvb{display:inline-block;align-self:flex-start;margin-top:4px;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 9px;font-size:11.5px}
  .pvb.pr{background:linear-gradient(#c8963e,#a77a2c);color:#1d1712;border-color:#e0b45a;font-weight:650}
  .pvbs{display:flex;gap:5px}
  .pvsc{display:grid;grid-template-columns:repeat(3,1fr);gap:4px} .pvsc span{border:1px solid #3d3020;border-radius:6px;padding:4px 5px;text-align:center;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pvl{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 0;border-bottom:1px dotted #3a2e20;font-size:12px} .pvl small{color:#9c8b6c}
  .pvl b{font-weight:400}
  .pvc{border:1px solid #3d3020;border-radius:8px;background:rgba(0,0,0,.2);padding:7px 9px;display:flex;flex-direction:column;gap:3px} .pvc small{color:#9c8b6c;font-size:11px}
  .pvbar{display:block;height:6px;border-radius:3px;background:#1a140f;overflow:hidden} .pvbar i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .pvtags{display:flex;gap:4px;flex-wrap:wrap}
  .pvt{flex:none;font-size:10.5px;font-weight:650;border:1px solid;border-radius:9px;padding:0 7px;line-height:17px;white-space:nowrap}
  .pvt.lst{color:#8fd16f;border-color:#4f7a3a} .pvt.mer{color:#c9b894;border-color:#6b5432} .pvt.keep{color:#6fb0f0;border-color:#3d5a7a} .pvt.use{color:#e3b65c;border-color:#8a6a2a}
  .pv-compact .pvn,.pv-compact .pvc{padding:5px 7px} .pv-compact .pvx{gap:4px;padding:6px 7px} .pv-compact .pvl{padding:2px 0}
  .pv-sharp .pvm,.pv-sharp .pvm *{border-radius:2px!important}
  .pvwhat{display:flex;gap:7px;align-items:flex-start;font-size:11.5px;line-height:1.35;color:#6fb0f0;background:rgba(111,176,240,.08);border:1px solid rgba(111,176,240,.35);border-radius:7px;padding:6px 8px;margin-bottom:8px;min-height:34px}
  .pvwhat b{color:#e9dcc4;font-weight:650}
  [data-hl] [data-pv~="feat"],[data-hl="theme"] .pvm,[data-hl="scale"] .pvm,[data-hl="accent"] [data-pv~="acc"],[data-hl="icons"] [data-pv~="ic"],[data-hl="hfont"] [data-pv~="hf"],
  [data-hl="bfont"] [data-pv~="bf"],[data-hl="density"] [data-pv~="den"],[data-hl="corners"] [data-pv~="cor"]{outline:2px dashed #6fb0f0;outline-offset:2px;border-radius:5px}
  `;
  NT.preview = { LOOK, FEAT, MARKET, sample, CSS };
})(typeof self !== 'undefined' ? self : this);
