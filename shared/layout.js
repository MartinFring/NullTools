/* NullTools – the window's sections and views (v0.61: they follow the game's own menu), which view belongs to which game page,
 * the one-line "what this view is for", and moving a layout saved by an older version over to this one. Pure data and functions:
 * the window (content/window.js) and the tests use the same map. */
(function (g) {
  'use strict';
  const NT = g.NT = g.NT || {};

  // [key, icon, name, the game's own name (hover), views [[key, name]]] – Now and Goals first (ansjo, 25 Dec 2026), then the game's
  // menu order; at most 4 views a section
  const SECTIONS = [
    ['now', '⏱', 'Now', 'What to do right now', [['meters', 'Now']]],
    ['goals', '🎯', 'Goals', 'Guild, Deeds and what you save for', [['savefor', 'Save for'], ['missions', 'Missions'], ['deeds', 'Deeds'], ['mygoals', 'Priorities']]],
    ['train', '🏋', 'Training', 'Training Hall', [['kits', 'Kits'], ['gains', 'Gains'], ['programme', 'Programme']]],
    ['market', '⚖', 'Market', 'Marketplace', [['market', 'Worth listing'], ['prices', 'Prices']]],
    ['hunt', '⚔', 'Hunting', 'Hunting Grounds and Fight log', [['monsters', 'Monsters'], ['loot', 'Fights'], ['stats', 'Stats']]],
    ['gather', '⛏', 'Gathering', 'Gathering', [['gather', 'Gathering']]],
    ['items', '🎒', 'Items', 'Inventory and Arms & Armour', [['bag', 'Bag'], ['upgrades', 'Upgrades'], ['items', 'Keep or sell'], ['track', 'Tracked']]],
  ];
  const SEC_KEYS = SECTIONS.map((s) => s[0]);
  const VIEW_KEYS = SECTIONS.flatMap((s) => s[4].map((v) => v[0]));

  // what each view is for, shown under the view tabs the first few times a view is opened
  const WHAT = {
    meters: 'What to do right now', kits: 'Today\'s training, your happy jump kit and the jump step by step',
    gains: 'Which stat gets you to a 95% win against your next monsters', programme: 'Where gold buys the most training: programmes and your home',
    market: 'What is worth listing and buy orders that pay', prices: 'Your items whose price is rising or dropping',
    monsters: 'Where to hunt: win chance, gold and XP per courage', loot: 'Loot and drops from your fights', stats: 'Gold, XP and loot per hour',
    gather: 'When gathering pays, and armour you can gather for', bag: 'What you carry and your travel pack',
    upgrades: 'Weapon, armour and tool upgrades, and what they need', items: 'What to sell, keep or give a merchant', track: 'Your farming and shopping list',
    savefor: 'Your home and horses, best gain first', missions: 'Guild missions and progress', deeds: 'Deeds close to done',
    mygoals: 'Your main goal, what you never do and the suggestions you ignored',
  };

  // the game page you're on → the view about it (the longest matching path wins)
  const PAGE_VIEW = {
    'training-hall': 'kits', market: 'market', shops: 'items', 'shops/blacksmith': 'upgrades', inventory: 'bag', 'arms-and-armour': 'upgrades',
    'hunting-grounds': 'monsters', 'fight-log': 'loot', gathering: 'gather', 'adventurers-guild': 'missions', deeds: 'deeds', lodgings: 'savefor', stables: 'savefor',
  };
  function viewForPath(path) {
    const p = String(path || '').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
    let best = null;
    for (const k of Object.keys(PAGE_VIEW)) if ((p === k || p.startsWith(k + '/')) && (!best || k.length > best.length)) best = k;
    return best ? PAGE_VIEW[best] : null;
  }

  /* A layout saved before v0.61 (sections Now · Goals · Items · Log, a Plan view, views moved between sections) moved over
   * once. Returns the same object, changed; running it again changes nothing. */
  const OLD_VIEW = { planner: 'kits', bank: 'kits' };   // v0.61: Plan and the Train Planner are Training › Kits
  const OLD_SEC = { log: 'hunt' };
  function migrate(ui) {
    if (!ui || typeof ui !== 'object' || ui.layoutV === 2) return ui;
    const view = (k) => (OLD_VIEW[k] || k);
    for (const key of ['tab', 'back']) if (typeof ui[key] === 'string') ui[key] = view(ui[key]);
    if (typeof ui.startOn === 'string') ui.startOn = view(ui.startOn);
    if (ui.startOn && ui.startOn !== 'now' && ui.startOn !== 'last' && !VIEW_KEYS.includes(ui.startOn)) ui.startOn = 'last';
    ui.subs = {};
    ui.viewSec = {};   // views can no longer move to another section (v0.61)
    ui.secOrder = [];  // the old order was for other sections: start from the game's order
    const vo = {};
    for (const [sk, list] of Object.entries(ui.viewOrder || {})) {
      const s = SECTIONS.find((x) => x[0] === (OLD_SEC[sk] || sk)); if (!s || !Array.isArray(list)) continue;
      const own = s[4].map((v) => v[0]), keep = list.map(view).filter((k) => own.includes(k));
      if (keep.length) vo[s[0]] = [...new Set(keep)];
    }
    ui.viewOrder = vo;
    if (Array.isArray(ui.hiddenSec)) ui.hiddenSec = [...new Set(ui.hiddenSec.map((k) => OLD_SEC[k] || k).filter((k) => SEC_KEYS.includes(k)))];
    if (Array.isArray(ui.hidden)) ui.hidden = [...new Set(ui.hidden.map(view))].filter((k) => VIEW_KEYS.includes(k) || k.startsWith('s_'));
    for (const key of ['secNames', 'secIcons']) if (ui[key] && typeof ui[key] === 'object') for (const k of Object.keys(ui[key])) if (!SEC_KEYS.includes(k)) delete ui[key][k];
    if (ui.viewNames && typeof ui.viewNames === 'object') for (const k of Object.keys(ui.viewNames)) if (!VIEW_KEYS.includes(k)) delete ui.viewNames[k];
    if (ui.preset && !['all', 'min', 'hunt', 'trade'].includes(ui.preset)) ui.preset = null;
    ui.layoutV = 2;
    return ui;
  }

  NT.layout = { SECTIONS, SEC_KEYS, VIEW_KEYS, WHAT, PAGE_VIEW, viewForPath, migrate };
})(typeof self !== 'undefined' ? self : globalThis);
