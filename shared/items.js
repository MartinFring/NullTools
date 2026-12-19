/* NullTools – item tier list: what materials & loot are for, what to keep and what is safe to sell.
 * Sources: wiki/consumables (shop recipes), wiki/weapons-and-armour (gear materials),
 * wiki/adventurers-guild (gathering orders ×10, collections of monster loot), wiki/shops (merchants pay 20%). */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  // advice takes a Player context (shared/playercontext.js) in place of cfg plus what the setters stored
  const isPC = (x) => !!(x && x.isPlayerContext);

  // [use, kind, materials "Name:qty,…", extra]
  const RECIPES = [
    // consumables – bought at Willowmere Apothecary / The Honeycomb; the shop takes the materials from storage
    ['Greater Healing Draught', 'consumable', 'Nettle Bundle:1', '400g · +150 health'],
    ['Superior Healing Draught', 'consumable', 'Sea Salt:2', '3,000g · +500 health'],
    ['Elixir of Life', 'consumable', 'Heather:2', '15k · +1,500 health'],
    ['Nettle Poultice', 'consumable', 'Nettle Bundle:2,Wild Garlic:1', '2,500g · salve'],
    ["Healer's Balm", 'consumable', 'Dates:2,Medicinal Leech:1', '10k · salve'],
    ['Ashlily Unguent', 'consumable', 'Ash Lily:2,Salamander Skin:1', '30k · salve'],
    ['Liquid Courage', 'consumable', 'Wheat Sheaf:2', '360g · +5 courage'],
    ['Bramble Ale', 'consumable', 'Wheat Sheaf:2,Wild Blueberries:1', '1,200g · ale'],
    ['Sunscorch Grog', 'consumable', 'Dates:2,Cranberries:1', '4,800g · ale'],
    ['Stormbrew Mead', 'consumable', 'Highland Tea:2,Static Shard:1', '6,500g · ale'],
    ['Heartwood Tonic', 'consumable', 'Forest Mushrooms:2,Heartwood:1', '2,000g · tonic'],
    ['Hydrablood Tonic', 'consumable', 'Mire Eel:2,Hydra Scale:1', '8,000g · tonic'],
    ['Phoenixfire Tonic', 'consumable', 'Firepepper:2,Phoenix Ash:1', '12k · tonic'],
    ['Sugared Plums', 'consumable', 'Wild Honeycomb:1', '480g · focus sweet'],
    ['Candied Figs', 'consumable', 'Wild Honeycomb:2', '1,000g · focus sweet'],
    ['Spiced Marzipan', 'consumable', 'Wild Honeycomb:2,Wild Blueberries:1', '2,400g · focus sweet'],
    ['Starfall Sugarwork', 'consumable', 'Snowberries:2,Wild Honeycomb:2', '3,600g · focus sweet'],
    ['Festival Ticket', 'consumable', 'Black Pearl:2', '140k'],
    ["Founders' Feast Invitation", 'consumable', 'Scarab Amulet:1', '600k'],
    // weapons (rank 2+) and hand wraps
    ['Rank 2 bow', 'weapon', 'Birch Log:6,Goat Horn:2,Silverleaf:1', '90k'],
    ['Rank 2 weapon', 'weapon', 'Copper Ore:8,Tin Ore:4,Silverleaf:1', '90k'],
    ['Rank 3 bow', 'weapon', 'Oak Log:8,Goat Horn:4,Heartwood:1', '500k'],
    ['Rank 3 weapon', 'weapon', 'Copper Ore:15,Tin Ore:8,Oak Log:2,Heartwood:1', '500k'],
    ['Rank 5 bow', 'weapon', 'Alder Log:10,Goat Horn:6,Hydra Scale:1', '1.2m'],
    ['Rank 5 weapon', 'weapon', 'Bog Iron:12,Alder Log:4,Hydra Scale:1', '1.2m'],
    ['Rank 8 bow', 'weapon', 'Ironwood Log:8,Elk Antler:2,Mammoth Ivory:1', '2.2m'],
    ['Rank 8 weapon', 'weapon', 'Cobalt Ore:10,Ironwood Log:4,Mammoth Ivory:1', '2.2m'],
    ['Leather Hand Wraps', 'weapon', 'Goat Hide:6,Silverleaf:1', '90k'],
    ['Iron Knuckles', 'weapon', 'Deer Hide:8,Heartwood:1', '500k'],
    ['Studded Cestus', 'weapon', 'Bog Iron:8,Seal Pelt:4,Hydra Scale:1', '1.2m'],
    ['Steel Gauntlets', 'weapon', 'Cobalt Ore:8,Drake Hide:4,Mammoth Ivory:1', '2.2m'],
  ];
  // armour: per piece (chest needs twice the gathered materials) + 1 monster loot per piece; a set = 5 pieces
  const ARMOUR = [
    [2, 'Mill Spider Thread', 'Goat Hide:3', 'Goat Hide:2,Copper Ore:2', 'Copper Ore:4,Tin Ore:2'],
    [3, 'Shark Tooth', 'Deer Hide:3', 'Deer Hide:2,Tin Ore:3', 'Copper Ore:6,Tin Ore:3'],
    [4, 'Hydra Scale', 'Seal Pelt:3', 'Seal Pelt:2,Bog Iron:3', 'Bog Iron:6,Peat Brick:1'],
    [5, 'Sunstone', 'Moor Wolf Pelt:3', 'Moor Wolf Pelt:2,Iron Ore:3', 'Iron Ore:6,Coal:1'],
    [6, 'Thunderstone', 'Drake Hide:3', 'Drake Hide:2,Cobalt Ore:3', 'Cobalt Ore:6,Gold Ore:2'],
  ];
  const ARMOUR_PIECES = 5, ARMOUR_GATHER_MULT = 6;   // 4 pieces ×1 + chest ×2

  const norm = B.norm;
  // "+50 focus" / "Restores 5 courage" / "Cuts 45 min off a Temple stay" / gear stats → short effect label
  function shortEffect(it) {
    const d = it.desc || '';
    let m;
    if ((m = d.match(/([+−-])\s?([\d,]+) (focus|courage|energy|health)/i))) return `${m[1] === '+' ? '+' : '−'}${m[2]} ${m[3].toLowerCase()}`;
    if ((m = d.match(/Restores ([\d,]+) (health|courage|energy|focus)/i))) return `+${m[1]} ${m[2].toLowerCase()}`;
    if ((m = d.match(/(?:Cuts|Takes) ([\d,]+)\s*(min(?:ute)?s?|h(?:ours?)?)\b[^.]*?off/i))) return `−${m[1]} ${/^h/i.test(m[2]) ? 'h' : 'min'} Temple`;
    const st = (it.stats || []).filter((x) => !/cooldown|tolerance/i.test(x)).slice(0, 3).join(' · ');
    return st || d.slice(0, 40);
  }
  const EFFECTS = {   // wiki: consumables page
    'Greater Healing Draught': '+150 health', 'Superior Healing Draught': '+500 health', 'Elixir of Life': '+1,500 health',
    'Nettle Poultice': '−45 min Temple', "Healer's Balm": '−90 min Temple', 'Ashlily Unguent': '−180 min Temple',
    'Liquid Courage': '+5 courage', 'Bramble Ale': '+10 courage', 'Sunscorch Grog': '+20 courage', 'Stormbrew Mead': '+30 courage',
    'Heartwood Tonic': '+50 energy', 'Hydrablood Tonic': '+100 energy', 'Phoenixfire Tonic': '+150 energy',
    'Sugared Plums': '+50 focus', 'Candied Figs': '+75 focus', 'Spiced Marzipan': '+150 focus', 'Starfall Sugarwork': '+300 focus',
    'Festival Ticket': '+2,500 focus', "Founders' Feast Invitation": '+5,000 focus',
  };
  const BOOSTER_RE = /focus|courage|energy/i;
  const shopFor = (kind, name) => kind === 'weapon' ? 'shops/blacksmith' : kind === 'armour' ? 'shops/armorer'
    : /focus/i.test(EFFECTS[name] || '') ? 'shops/confectioner' : 'shops/apothecary';

  // wiki: meals – The Copper Kettle (11 Dec 2026). Not on the synced shop pages yet, so always added from this table.
  const MEALS = [
    ['Perch and Venison Pie', '+6% Strength', 'Pond Perch:2,Venison Haunch:1', 2000], ['Roast Duck and Pike', '+12% Strength', 'Tarn Pike:2,Wild Duck:1', 8000], ['Drake-Bone Stew', '+18% Strength', 'Falls Salmon:2,Drake Bone:1', 15000],
    ['Crayfish Broth', '+6% Defense', 'Quarry Carp:2,Crayfish:1', 2000], ['Oyster Chowder', '+12% Defense', 'Sea Bass:2,Rock Oyster:1', 8000], ['Caldera Crab Bake', '+18% Defense', 'Steamfin:2,Caldera Crab:1', 15000],
    ['Trout Skewers', '+6% Accuracy', 'Brook Trout:2,Wild Garlic:1', 2000], ['Saffron Carp', '+12% Accuracy', 'Oasis Carp:2,Saffron:1', 8000], ['Eagle Egg Kedgeree', '+18% Accuracy', 'Falls Salmon:2,Eagle Egg:1', 15000],
    ['Smoked Carp Strips', '+6% Evasion', 'Quarry Carp:2,Birch Bark Roll:1', 2000], ['Samphire Sea Bass', '+12% Evasion', 'Sea Bass:2,Samphire:1', 8000], ['Char Roe Platter', '+18% Evasion', 'Ice Char:2,Char Roe:1', 15000],
    ['Oak Gall Paste', '−3% monster Str/Def', 'Oak Gall:2,Pond Perch:1', 2000], ['Leech-Blood Paste', '−6% monster Str/Def', 'Medicinal Leech:2,Mire Eel:1', 8000], ['Frostcap Paste', '−9% monster Str/Def', 'Frostcap Lichen:2,Ice Char:1', 15000],
    ['Ochre Pepper Pot', '−3% monster Acc/Eva', "Red Ochre:2,Potter's Clay:1", 2000], ['Acacia Smoke Pot', '−6% monster Acc/Eva', 'Acacia Gum:2,Sea Salt:1', 8000], ['Firepepper Flash Pot', '−9% monster Acc/Eva', 'Firepepper:2,Lightning-Struck Wood:1', 15000],
    ['Honeyed Perch Broth', '+0.5% health each turn', 'Pond Perch:2,Wild Honeycomb:1', 2000], ['Clam and Eel Broth', '+1% health each turn', 'Mire Eel:2,Oasis Clam:1', 8000], ['Silver Eel Consommé', '+1.5% health each turn', 'Silver Eel:2,Falls Salmon:1', 15000],
    ['Toadstool Venom', 'poison 3% of each hit', 'Forest Mushrooms:2,Flint Nodule:1', 2000], ['Nightcap Venom', 'poison 6% of each hit', 'Nightcap Mushroom:2,Tarn Pike:1', 8000], ['Ember Tusk Venom', 'poison 9% of each hit', 'Ember Resin:2,Cinder Boar Tusk:1', 15000],
  ];
  function addMeals(add) {
    for (const [use, effect, mats, price] of MEALS) for (const pair of mats.split(',')) {
      const [n, q] = pair.split(':');
      add(n, { use, kind: 'consumable', qty: +q, effect: effect + ' · 15 min', meal: true, booster: false, healing: false, shopPath: 'shops', shopName: 'The Copper Kettle', price: price.toLocaleString('en-US') + 'g', productId: null, icon: null });
    }
  }
  // wiki: bosses – trophies exist only to be sold
  const TROPHIES = new Set(["Grimtusk's Tusk", "Thornmother's Crown", "Saltbones' Cursed Compass", "Greymire's Elixir", "Sand Pharaoh's Death Mask",
    'Crown of the Grave King', "Frostbeard's Rune Axe", "Skyrend's Storm Feather", 'Heart of Vulcanor'].map((n) => n.toLowerCase()));
  const isTrophy = (name) => TROPHIES.has(String(name || '').toLowerCase());

  // uses from the static wiki tables (fallback before the first shop sync)
  function staticUses() {
    const U = {};
    const add = (name, use) => { const k = norm(name); (U[k] ||= { name, uses: [] }).uses.push(use); };
    for (const [use, kind, mats, note] of RECIPES) {
      const effect = EFFECTS[use] || note;
      for (const pair of mats.split(',')) {
        const [n, q] = pair.split(':');
        add(n, { use, kind, qty: +q, effect, booster: kind === 'consumable' && BOOSTER_RE.test(EFFECTS[use] || ''),
                 healing: kind === 'consumable' && !BOOSTER_RE.test(EFFECTS[use] || ''), shopPath: shopFor(kind, use), productId: null, icon: null });
      }
    }
    for (const [tier, loot, light, medium, heavy] of ARMOUR) {
      add(loot, { use: `Tier ${tier} armour set (1 per piece)`, kind: 'armour', qty: ARMOUR_PIECES, effect: 'loot', shopPath: 'shops/armorer' });
      for (const [w, mats] of [['light', light], ['medium', medium], ['heavy', heavy]]) {
        for (const pair of mats.split(',')) { const [n, q] = pair.split(':'); add(n, { use: `Tier ${tier} ${w} armour set`, kind: 'armour', qty: +q * ARMOUR_GATHER_MULT, effect: `${q} per piece, chest ×2`, shopPath: `shops/armorer?weight=${w}` }); }
      }
    }
    addMeals(add);
    return U;
  }

  // uses from the game's own shop pages (NT.KEYS.shops) – icons, item ids, effects, exact shop page
  function catalogUses(catalog) {
    const U = {};
    const add = (name, use) => { const k = norm(name); (U[k] ||= { name, uses: [] }).uses.push(use); };
    const items = Object.values(catalog.items || {});
    const effectOf = shortEffect;
    const toolNames = new Set(items.filter((it) => /forge=tools/.test(it.path || '')).map((it) => norm(it.name)));
    // armour: sum a whole set (same shop tab + same monster-loot piece)
    const sets = {};
    for (const it of items) {
      if (!it.needs.length) continue;
      const kind = it.shop === 'armorer' ? 'armour' : /forge=tools/.test(it.path || '') ? 'tool' : it.shop === 'blacksmith' ? 'weapon' : 'consumable';
      if (kind === 'armour') {
        const loot = it.needs.find((n) => n.qty === 1 && !B.findMaterial(n.name));
        const key = it.path + '|' + (loot?.name || it.needs.map((n) => n.name).join('+'));
        const set = (sets[key] ||= { path: it.path, pieces: [], totals: {} });
        set.pieces.push(it);
        for (const n of it.needs) set.totals[n.name] = (set.totals[n.name] || 0) + n.qty;
        continue;
      }
      const booster = kind === 'consumable' && it.stats.some((x) => /booster cooldown/i.test(x));
      for (const n of it.needs) {
        if (toolNames.has(norm(n.name))) continue;   // the previous tool isn't a material
        add(n.name, { use: it.name, kind, qty: n.qty, effect: effectOf(it), booster, healing: kind === 'consumable' && !booster,
                      shopPath: it.path, shopName: it.shopName, productId: it.id, icon: it.icon, price: it.price, desc: it.desc, matId: n.matId });
      }
    }
    for (const set of Object.values(sets)) {
      const w = (set.path.match(/weight=(\w+)/) || [])[1] || '';
      const first = set.pieces[0];
      const label = `${first.name.split(' ').slice(0, -1).join(' ') || first.name} set${w ? ' (' + w + ')' : ''}`;
      for (const [mat, qty] of Object.entries(set.totals)) {
        add(mat, { use: label, kind: 'armour', qty, effect: `${set.pieces.length} pieces · ${first.stats.filter((x) => !/cooldown/i.test(x)).slice(0, 2).join(' · ')}`,
                   shopPath: set.path, shopName: first.shopName, productId: first.id, icon: first.icon, price: first.price });
      }
    }
    if (!items.some((it) => /kettle/i.test(it.shopName || ''))) addMeals(add);
    return U;
  }

  let USES = staticUses(), catalogAt = 0;
  function useCatalog(catalog) {
    if (catalog?.items && catalog.at !== catalogAt && Object.keys(catalog.items).length) { USES = catalogUses(catalog); catalogAt = catalog.at; }
    else if (!catalog && catalogAt) { USES = staticUses(); catalogAt = 0; }
  }
  // the uses index for a catalog, without changing what useCatalog stored (the last one is remembered: catalogs are big)
  const STATIC_USES = USES; let usesMemo = { at: null, U: null };
  function usesFor(catalog) {
    if (!(catalog?.items && Object.keys(catalog.items).length)) return STATIC_USES;
    if (usesMemo.at !== catalog.at || catalog.at == null) usesMemo = { at: catalog.at, U: catalogUses(catalog) };
    return usesMemo.U;
  }
  const usesOf = (name, pc) => ((isPC(pc) ? pc.uses : USES) || USES)[norm(name)]?.uses || [];
  // the wiki recipes in the shop catalog's shape – what the planner uses before the shops have been read
  const wikiRecipes = () => RECIPES.map(([use, kind, mats, note]) => ({
    id: null, name: use, shopName: kind === 'weapon' ? "Brannoc's Forge" : /focus/.test(EFFECTS[use] || '') ? 'The Honeycomb' : 'Willowmere Apothecary',
    path: kind === 'weapon' ? 'shops/blacksmith' : /focus/.test(EFFECTS[use] || '') ? 'shops/confectioner' : 'shops/apothecary',
    icon: null, desc: '', stats: [], effect: EFFECTS[use] || '', price: note.split(' · ')[0],
    needs: mats.split(',').map((x) => { const [n, q] = x.split(':'); return { name: n, qty: +q }; }),
  }));

  // Where an item comes from (gathered via the bestiary table, else monster loot)
  // wiki: consumables + weapons-and-armour (monster loot used in recipes) -> [where, level]
  const LOOT_SOURCES = {
    'Mill Spider Thread': ['Old Mill Spider (Outskirts, Lv 8)', 8], 'Silverleaf': ['Whispering Wildwood monsters (Lv 14–17)', 14],
    'Heartwood': ['Whispering Wildwood monsters (Lv 21–24)', 21], 'Shark Tooth': ['Sunken Coast monsters (Lv 25–28)', 25],
    'Black Pearl': ['Sunken Coast monsters (Lv 29–32)', 29], 'Hydra Scale': ['Mirefen Marsh monsters (Lv 43–46)', 43],
    'Scarab Amulet': ['Sunscorch Expanse monsters (Lv 51–54)', 51], 'Sunstone': ['Sunscorch Expanse monsters (Lv 62–65)', 62],
    'Static Shard': ['Stormcrag Highlands monsters (Lv 76–79)', 76], 'Mammoth Ivory': ['Frostpeak Reaches monsters (Lv 76–79)', 76],
    'Thunderstone': ['Stormcrag Highlands monsters (Lv 84–87)', 84], 'Salamander Skin': ['Emberveil Wastes monsters (Lv 89–91)', 89],
    'Phoenix Ash': ['Emberveil Wastes monsters (Lv 96–98)', 96],
  };
  function sourceOf(name, invItem) {
    const gi = B.findMaterial(name);
    if (gi) return { type: gi.bonus ? 'bonus' : 'gathered', text: `${gi.skill} at ${gi.spot}${gi.bonus ? ' (bonus find)' : ''} · lv ${gi.level}`, level: gi.level };
    if (invItem?.dropFrom) { const [p, mon, reg, lv] = invItem.dropFrom.split('|'); return { type: 'loot', text: `${p}% drop from ${mon} (${reg.trim()}, Lv ${lv})`, level: +lv }; }
    if (LOOT_SOURCES[name]) return { type: 'loot', text: LOOT_SOURCES[name][0], level: LOOT_SOURCES[name][1] };
    return { type: 'unknown', text: '' };
  }

  const TIERS = [
    ['S', 'Always keep', 'Booster ingredients (sweets, ales, tonics – save them for a training burst) and gear materials', '#f0c060'],
    ['A', 'Keep for recipes', 'Needed for healing items or Copper Kettle meals you buy at the shops', '#8fd16f'],
    ['B', 'Keep a few for missions', 'No recipe – but Guild gathering orders (×10) and collections ask for these', '#7fb0ff'],
    ['C', 'Safe to sell', 'Boss trophies – made to be sold', '#e07560'],
    ['?', 'No known use', 'NullTools knows no use for it yet. It may get one in a later update, so no advice – your call', '#9c8b6c'],
  ];

  // General tier of an item (independent of what you own)
  function tierOf(name, invItem, pc) {
    const uses = usesOf(name, pc);
    const src = sourceOf(name, invItem);
    if (uses.length) {
      const important = uses.some((x) => x.booster || x.kind !== 'consumable') || new Set(uses.map((x) => x.use)).size >= 2;
      return { tier: important ? 'S' : 'A', uses, src };
    }
    if (isTrophy(name)) return { tier: 'C', uses, src, trophy: true };
    if (src.type === 'gathered' || src.type === 'loot') return { tier: 'B', uses, src };
    return { tier: '?', uses, src, unknown: true };
  }

  // How many to keep
  // by: cfg, or a Player context (its cfg, catalog uses and tracked list)
  function reserveOf(name, invItem, by) {
    const pc = isPC(by) ? by : undefined, cfg = pc ? pc.cfg : by;
    const uses = usesOf(name, pc);
    const src = sourceOf(name, invItem);
    const crafts = 5;   // enough for a few crafts; for more, put the draught on your tracking list (0.39: no longer a setting)
    let keep = 0, all = false; const why = [];
    const boosters = uses.filter((x) => x.booster);
    if (boosters.length && cfg?.keepBoosters !== false) {
      all = true;
      const eff = boosters.map((x) => String(x.effect || '') + ' ' + (x.desc || '')).join(' ');
      const plan = /focus/i.test(eff) ? 'eat them right before a big training session'
        : /energy/i.test(eff) ? 'build up energy over a day or two, then train in one go'
        : /courage/i.test(eff) ? 'drink before a long hunt or a day of missions' : 'save them up';
      why.push(`booster ingredient (${[...new Set(boosters.map((x) => x.use))].slice(0, 2).join(', ')}) – ${plan}`);
    } else if (boosters.length) {
      keep = Math.max(keep, Math.max(...boosters.map((x) => x.qty)) * crafts); why.push(`${crafts} × ${boosters[0].use}`);
    }
    const healing = uses.filter((x) => x.healing || x.meal);
    if (healing.length) { keep = Math.max(keep, Math.max(...healing.map((x) => x.qty)) * crafts); why.push(`${crafts} × ${healing[0].use}`); }
    const gear = uses.filter((x) => x.kind !== 'consumable');
    if (gear.length) {
      const g0 = gear.reduce((a, b) => (b.qty > a.qty ? b : a));
      keep = Math.max(keep, g0.qty); why.push(`${g0.kind === 'tool' ? 'tool upgrade' : 'gear'} (${g0.use} needs ${g0.qty})`);
    }
    if (src.type === 'gathered') { if (keep < 10 && !all) why.push('Guild gathering orders (×10)'); keep = Math.max(keep, 10); }
    else if (src.type === 'loot' && !uses.length) { keep = Math.max(keep, 3); why.push('Guild collections (×3)'); }
    const tn = trackedNeeds(pc)[name];
    if (tn) { keep = Math.max(keep, tn); why.unshift(`tracked recipes need ${tn}`); }
    return { keep: all ? Infinity : keep, all, why };
  }

  // Items › Bank: pinned for the next happy jump and "later" items are set aside – never offered for sale
  let BANKRES = {};
  function setBank(b) {
    BANKRES = {};
    for (const e of [...(b?.jump || []), ...(b?.later || [])]) BANKRES[e.name] = (BANKRES[e.name] || 0) + (e.qty || 0);
  }
  const bankReserved = (name, pc) => (isPC(pc) ? pc.bankReserved : BANKRES)[name] || 0;
  const bankJump = (b, name) => (b?.jump || []).find((e) => e.name === name)?.qty || 0;

  // "Keep all" the player chose for an item (nt_keepall: list of item names) – every sell advice leaves it alone
  let KEEPALL = new Set();
  function setKeepAll(list) { KEEPALL = new Set(Array.isArray(list) ? list : []); }
  const keptAll = (name, pc) => (isPC(pc) ? !!pc.kept[name] : KEEPALL.has(name));
  // the new list after switching an item on or off (the caller saves it under KEYS.keepAll)
  function toggleKeepAll(list, name, on) {
    const s = new Set(Array.isArray(list) ? list : []);
    if (on) s.add(name); else s.delete(name);
    return [...s];
  }

  // Personal advice for an inventory row
  // by: cfg (with what the setters stored), or a Player context
  function advise(invItem, by) {
    const pc = isPC(by) ? by : undefined;
    const t = tierOf(invItem.name, invItem, pc);
    const r = reserveOf(invItem.name, invItem, by);
    const qty = invItem.qty || 0, banked = bankReserved(invItem.name, pc);
    if (banked) r.why = [`${banked} set aside in your Bank`, ...r.why];
    if (keptAll(invItem.name, pc)) return { ...t, keep: qty, sell: 0, reserve: qty, all: true, mine: true, why: ['you chose to keep all of these', ...r.why], label: 'Keep all (your choice)' };
    if (t.tier === '?') return { ...t, keep: 0, sell: 0, reserve: 0, all: false, unknown: true, why: r.why, label: 'No known use – your call' };
    const sell = Math.max(0, (t.tier === 'C' ? qty : qty - r.keep) - banked);
    const label = t.tier === 'C' ? 'Safe to sell (boss trophy)' : r.all ? 'Keep all (booster)' : !sell ? `Keep all (${r.keep} useful)` : `Keep ${r.keep}, sell ${sell}`;
    return { ...t, keep: qty - sell, sell, reserve: r.all ? qty : r.keep, all: r.all, why: r.why, label };
  }

  // every known item for the full tier list (`pc` optional: a Player context – its catalogue's uses instead of useCatalog's)
  function allItems(inv, pc) {
    const names = new Map();
    for (const u of Object.values((isPC(pc) && pc.uses) || USES)) names.set(norm(u.name), u.name);
    for (const gi of Object.values(B.GATHER)) names.set(norm(gi.material), gi.material);
    for (const it of inv?.items || []) if (/materials|loot/i.test(it.category || '') || it.dropFrom) names.set(norm(it.name), it.name);
    const invBy = Object.fromEntries((inv?.items || []).map((i) => [norm(i.name), i]));
    return [...names.values()].map((name) => ({ name, inv: invBy[norm(name)] || null, ...tierOf(name, invBy[norm(name)], isPC(pc) ? pc : undefined) }));
  }
  const isMaterial = (it) => /materials|loot/i.test(it.category || '') || ['resource', 'material'].includes(it.type) || !!it.dropFrom;

  /* ---------- prices like "2,500g", "25k", "1.2m" ---------- */
  function goldOf(price) {
    const m = String(price || '').replace(/,/g, '').match(/([\d.]+)\s*([km]?)/i);
    if (!m) return null;
    return Math.round(+m[1] * (m[2].toLowerCase() === 'k' ? 1e3 : m[2].toLowerCase() === 'm' ? 1e6 : 1));
  }

  /* ---------- gathering tool upgrades ----------
   * Tools live on Brannoc's Forge, one tab per skill. Each tier opens a band of gathering zones ("Foraging 20–30")
   * and needs the previous tool + materials + gold. */
  const TOOL_SKILLS = ['Mining', 'Woodcutting', 'Foraging', 'Fishing', 'Trapping'];
  function toolLadder(catalog, skill) {
    const k = skill.toLowerCase();
    return Object.values(catalog?.items || {})
      .filter((it) => (it.path || '').includes('forge=tools') && (it.path || '').includes('skill=' + k))
      .map((it) => {
        const band = (it.stats || []).map((x) => x.match(/(\d+)\s*[–-]\s*(\d+)/)).find(Boolean);
        return { ...it, zoneMin: band ? +band[1] : 0, zoneMax: band ? +band[2] : 0, gold: goldOf(it.price),
                 lasts: num((it.stats || []).find((x) => /^Lasts/i.test(x)) || '') || null };
      })
      .sort((a, b) => a.zoneMin - b.zoneMin);
  }
  const num = (s) => +String(s).replace(/[^\d]/g, '') || 0;

  // opts: { catalog, skills (nt_skills.skills), inv (nt_inventory), gold (number|null), prices (name -> price obj), cfg }
  function toolPlan({ catalog, skills, inv, gold, priceOf }) {
    const have = {};
    for (const it of inv?.items || []) have[norm(it.name)] = (have[norm(it.name)] || 0) + (it.qty || 0);
    const out = [];
    for (const skill of TOOL_SKILLS) {
      const ladder = toolLadder(catalog, skill);
      const sk = skills?.[skill] || null;
      if (!ladder.length && !sk) continue;
      let cur = sk?.tool ? ladder.findIndex((t) => norm(t.name) === norm(sk.tool)) : -1;
      if (cur < 0) for (let i = ladder.length - 1; i >= 0; i--) if (have[norm(ladder[i].name)] || (ladder[i].stats || []).some((x) => /^Owned/i.test(x))) { cur = i; break; }
      const current = cur >= 0 ? ladder[cur] : null;
      const next = ladder[cur + 1] || null;
      const plan = { skill, level: sk?.level ?? null, xp: sk?.xp, xpNext: sk?.xpNext, condition: sk?.condition ?? null,
                     toolName: sk?.tool || current?.name || null, current, next, ladder, mats: [], ready: false, pct: 0 };
      if (next) {
        let need = 0, got = 0, buyCost = 0, buyKnown = true;
        for (const n of next.needs) {
          const isTool = ladder.some((t) => norm(t.name) === norm(n.name));
          const h = isTool && current && norm(current.name) === norm(n.name) ? Math.max(1, have[norm(n.name)] || 0) : (have[norm(n.name)] || 0);
          const miss = Math.max(0, n.qty - h);
          const src = isTool ? null : B.findMaterial(n.name);
          const lvlNow = src ? (skills?.[src.skill]?.level ?? null) : null;
          const p = priceOf ? priceOf(n.name) : null;
          if (miss) { if (p) buyCost += p * miss; else buyKnown = false; }
          plan.mats.push({ ...n, have: h, miss, isTool, src, canGather: src && lvlNow != null ? lvlNow >= src.level : null, skillLevel: lvlNow, unit: p });
          if (!isTool) { need += n.qty; got += Math.min(h, n.qty); }
        }
        const g = next.gold || 0;
        plan.goldNeed = g; plan.goldHave = gold; plan.goldMiss = gold != null ? Math.max(0, g - gold) : null;
        plan.matsDone = plan.mats.every((m) => !m.miss);
        plan.ready = plan.matsDone && plan.goldMiss === 0;
        // progress: materials weighed equally with gold
        const mp = need ? got / need : 1;
        const gp = g ? Math.min(1, (gold ?? 0) / g) : 1;
        plan.pct = Math.round(((mp + gp) / 2) * 100);
        plan.buyRest = buyCost; plan.buyPartial = !buyKnown;
        plan.zoneGap = sk?.level != null ? Math.max(0, next.zoneMin - sk.level) : null;
      }
      out.push(plan);
    }
    return out;
  }

  /* ---------- best value for the buck ----------
   * Effective cost = shop gold + materials valued at what you could sell them for (opportunity cost).
   * amount per 1,000g and per hour of cooldown, and how many you can afford right now with your gold + materials. */
  const FAMILY = [[/focus/, 'focus', '🎯'], [/courage/, 'courage', '🔥'], [/energy/, 'energy', '⚡'], [/health/, 'health', '❤'], [/Temple/, 'temple', '⛪']];
  function amountOf(effect) {
    const m = String(effect || '').match(/([\d,]+)\s*(?:(min|h)\b)?/);
    if (!m) return 0;
    return num(m[1]) * (m[2] === 'h' ? 60 : 1);
  }
  function cooldownMin(stats) {
    const m = (stats || []).join(' ').match(/\+\s*([\d.]+)\s*(min|h)\s+(?:booster|medical) cooldown/i);
    return m ? +m[1] * (m[2] === 'h' ? 60 : 1) : null;
  }
  function bestValue(recipes, { have = {}, gold = null, valueOf = () => 0 } = {}) {
    const fams = {};
    for (const r of recipes) {
      const eff = r.effect || shortEffect(r);
      const fam = FAMILY.find(([re]) => re.test(eff));
      if (!fam || r.locked === 'never') continue;
      const amount = amountOf(eff);
      const g = goldOf(r.price);
      if (!amount || g == null) continue;
      let matCost = 0;
      for (const n of r.needs || []) matCost += (valueOf(n.name) || 0) * n.qty;
      const cost = g + matCost;
      const cd = cooldownMin(r.stats);
      const byMats = (r.needs || []).length ? Math.min(...r.needs.map((n) => Math.floor((have[n.name] || 0) / n.qty))) : Infinity;
      const byGold = gold != null && g ? Math.floor(gold / g) : (g ? null : Infinity);
      const afford = byGold == null ? null : Math.min(byMats, byGold);
      (fams[fam[1]] ||= { key: fam[1], icon: fam[2], list: [] }).list.push({
        r, amount, gold: g, matCost, cost, per1k: cost ? (amount / cost) * 1000 : Infinity,
        perHour: cd ? amount / (cd / 60) : null, cd, afford: afford === Infinity ? null : afford, byMats, byGold,
      });
    }
    for (const f of Object.values(fams)) {
      const can = f.list.filter((x) => x.afford == null || x.afford > 0);
      const pick = (arr, key) => arr.reduce((a, b) => (b[key] != null && (a == null || b[key] > a[key]) ? b : a), null);
      f.bestCost = pick(f.list, 'per1k');
      f.bestCd = pick(f.list.filter((x) => x.perHour != null), 'perHour');
      f.bestNow = pick(can, 'per1k');
      f.list.sort((a, b) => b.per1k - a.per1k);
    }
    return fams;
  }

  /* ---------- progression stage ----------
   * The wiki has no "beginner / late game" labels, so the stage comes from the facts it does give:
   * where a recipe's materials come from (zone level for gathering, monster level for loot).
   * No materials = Starter (the wiki's cheapest options, and what new adventurers get one of each). */
  const STAGES = [
    ['starter', 'Starter', 0, 'No materials – the cheapest options (you start with one of each)', '#a0a0a0'],
    ['early', 'Early', 1, 'Materials from Millbrook Fields & Greystone Quarry (skill 1–19) or the Outskirts', '#8fd16f'],
    ['mid', 'Mid', 20, 'Materials from Wildwood, Sunken Coast, Mirefen (level 20–49)', '#7fb0ff'],
    ['late', 'Late', 50, 'Materials from Sunscorch, Gravemoor, Frostpeak (level 50–79)', '#c58cff'],
    ['end', 'Endgame', 80, 'Materials from Stormcrag & Emberveil (level 80+)', '#f0a050'],
  ];
  function levelOfMaterial(name) { const s = sourceOf(name); return s.level ?? null; }
  function stageOf(recipe) {
    const needs = (recipe.needs || []).filter((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name));
    if (!needs.length) return { ...stageObj(STAGES[0]), level: 0 };
    const lv = Math.max(...needs.map((n) => levelOfMaterial(n.name) ?? 0));
    const st = [...STAGES].reverse().find((x) => x[2] && lv >= x[2]) || STAGES[1];
    return { ...stageObj(st), level: lv };
  }
  const stageObj = (x) => ({ key: x[0], label: x[1], min: x[2], desc: x[3], color: x[4] });
  // "you can get it now": every material's source is within your reach (gathering skill / hunting level)
  function reachOf(recipe, { skills, level } = {}) {
    const out = [];
    for (const n of recipe.needs || []) {
      const g = B.findMaterial(n.name);
      if (g) { const lv = skills?.[g.skill]?.level; out.push({ name: n.name, ok: lv == null ? null : lv >= g.level, why: `${g.skill} ${g.level}` }); continue; }
      const s = sourceOf(n.name);
      if (s.level != null) out.push({ name: n.name, ok: level == null ? null : level + 5 >= s.level, why: `monsters Lv ${s.level}` });
    }
    return { ok: out.every((x) => x.ok !== false), blocked: out.filter((x) => x.ok === false) };
  }

  // wiki tips shown on recipe cards (consumables page, "Advice from Odessa" + table "in a row")
  const WIKI_TIPS = {
    sweets: 'Eat sweets right before training – focus over max fades at the next quarter hour.',
    tonic: 'Energy over max never fades – drink tonics over a day or two, then train it all at once (cap 1,000).',
    ale: 'Courage over max doesn\'t fade (up to 2× max) – a few ales cover a long hunt.',
    draught: 'Always carry draughts – outside Nullvald you can only use your travel pack. Works mid-fight.',
    salve: 'Salves only work in the Temple – cheap ones for short stays, strong ones for long stays.',
    tolerance: 'Boosters build tolerance (cap 5,760) – take breaks so they keep working.',
  };
  function tipsOf(r) {
    const n = (r.name || '') + ' ' + (r.desc || '') + ' ' + (r.effect || '');
    const t = [];
    if (/focus/i.test(n)) t.push(WIKI_TIPS.sweets); else if (/energy/i.test(n)) t.push(WIKI_TIPS.tonic);
    else if (/courage/i.test(n)) t.push(WIKI_TIPS.ale); else if (/Temple/i.test(n)) t.push(WIKI_TIPS.salve);
    else if (/health/i.test(n)) t.push(WIKI_TIPS.draught);
    if ((r.stats || []).some((x) => /booster cooldown/i.test(x))) t.push(WIKI_TIPS.tolerance);
    return t;
  }

  /* ---------- tracked recipes → farming list ---------- */
  let TRACKED = {};    // key -> { qty, name, needs:[{name,qty}] }
  // what you own, so the list knows what's still to get (null until an inventory has been read)
  let HAVE = null;
  const setHave = (inv) => { if (!inv?.items) return; HAVE = {}; for (const it of inv.items) HAVE[it.name] = (HAVE[it.name] || 0) + (it.qty || 0); };
  const setTracked = (t, inv) => { TRACKED = t || {}; if (inv) setHave(inv); };
  // `pc` (optional): a Player context – its tracked list and owned items instead of what setTracked stored
  const haveOf = (pc) => (isPC(pc) ? pc.have : HAVE);
  const ownedOf = (name, pc) => { const H = haveOf(pc); return H ? H[name] || 0 : 0; };
  const trackLeft = (t, pc) => Math.max(0, (t.qty || 1) - ownedOf(t.name, pc));   // how many you still need
  const isObtained = (t, pc) => !!haveOf(pc) && trackLeft(t, pc) === 0;
  // openTracked(pc) with a Player context, or openTracked(list) / openTracked() as before
  const openTracked = (T = TRACKED) => { const pc = isPC(T) ? T : null; return Object.values((pc ? pc.tracked : T) || {}).filter((t) => !isObtained(t, pc)); };
  function trackedNeeds(pc) {   // material name -> total qty wanted
    const m = {};
    // only for what you still have to make – an obtained item needs no more materials
    for (const t of Object.values((isPC(pc) ? pc.tracked : TRACKED) || {})) { const left = trackLeft(t, pc); if (left) for (const n of t.needs || []) m[n.name] = (m[n.name] || 0) + n.qty * left; }
    return m;
  }
  // `pc` (optional): a Player context – its tracked list instead of what setTracked stored
  function farmList({ have = {}, skills, level, priceOf, pc } = {}) {
    const P = isPC(pc) ? pc : undefined, T = (P ? P.tracked : TRACKED) || {};
    const need = trackedNeeds(P);
    return Object.entries(need).map(([name, qty]) => {
      const h = have[name] || 0, miss = Math.max(0, qty - h);
      const g = B.findMaterial(name), s = sourceOf(name);
      const lv = g ? skills?.[g.skill]?.level : null;
      return { name, qty, have: h, miss, src: s, gather: g, canGather: g ? (lv == null ? null : lv >= g.level) : null, skillLevel: lv,
               canHunt: !g && s.level != null && level != null ? level + 5 >= s.level : null,
               cost: priceOf && miss ? (priceOf(name) || 0) * miss : 0,
               for: Object.values(T).filter((t) => (t.needs || []).some((n) => n.name === name)).map((t) => t.name) };
    }).sort((a, b) => (!!b.miss - !!a.miss) || b.miss - a.miss);
  }

  // one entry of the tracking list (kept in chrome.storage nt_tracked, keyed by item id or name)
  const trackKey = (r) => String(r.id || r.name);
  const trackRec = (r, qty = 1) => ({ name: r.name, qty, path: r.path || null, id: r.id || null, icon: r.icon || null, price: r.price || '',
    needs: (r.needs || []).filter((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name)).map((n) => ({ name: n.name, qty: n.qty })) });
  // returns a new list with `r` set to `qty` (0 removes it)
  function trackSet(list, r, qty) {
    const t = { ...(list || {}) }, k = trackKey(r);
    for (const [kk, v] of Object.entries(t)) if (kk !== k && v.name === r.name) delete t[kk];   // one entry per item
    if (qty > 0) t[k] = { ...trackRec(r, qty), ...(t[k] ? { icon: t[k].icon || r.icon || null } : {}) }; else delete t[k];
    return t;
  }
  const trackedQty = (list, name) => Object.values(list || {}).find((v) => v.name === name)?.qty || 0;
  /* ---------- item tooltip: what it is, what it's for, why it has its grade ---------- */
  function explain(name, invItem, by) {
    const pc = isPC(by) ? by : undefined;
    const uses = usesOf(name, pc);
    const src = sourceOf(name, invItem);
    const effect = EFFECTS[name] || (invItem?.desc ? shortEffect(invItem) : '') || '';
    const type = String(invItem?.type || invItem?.category || '').toLowerCase();
    const graded = uses.length || (invItem ? isMaterial(invItem) : src.type !== 'unknown');
    const out = { name, effect, src: src.text || '', uses: [], tier: null, tierLabel: '', tierColor: '', gradeWhy: '', keep: '', tips: [], kind: '' };
    // products it goes into, one line each (armour sets collapsed already)
    const seen = new Map();
    for (const u of uses) if (!seen.has(u.use)) seen.set(u.use, { use: u.use, qty: u.qty, effect: u.effect && u.effect !== 'loot' ? u.effect : '', kind: u.kind, booster: !!u.booster });
    out.uses = [...seen.values()].sort((a, b) => (b.booster - a.booster) || (a.kind === 'consumable') - (b.kind === 'consumable'));
    if (!graded) {
      out.kind = /consum|potion|food/.test(type) || effect ? 'Consumable' : /tool/.test(type) ? 'Gathering tool' : /weapon/.test(type) ? 'Weapon' : /arm/.test(type) ? 'Armour' : '';
      if (effect) out.tips = tipsOf({ name, desc: invItem?.desc || '', effect, stats: invItem?.stats || [] }).slice(0, 1);
      return out;
    }
    const t = tierOf(name, invItem, pc);
    const T = TIERS.find((x) => x[0] === t.tier);
    Object.assign(out, { tier: t.tier, tierLabel: T[1], tierColor: T[3] });
    const names = (arr) => { const n = [...new Set(arr.map((u) => u.use))]; return n.slice(0, 2).join(', ') + (n.length > 2 ? ` +${n.length - 2} more` : ''); };
    const boost = uses.filter((u) => u.booster), gear = uses.filter((u) => u.kind !== 'consumable');
    if (t.tier === 'S') out.gradeWhy = boost.length ? `Goes into boosters (${names(boost)}) – worth saving for a training jump.`
      : gear.length ? `Needed for ${gear.some((u) => u.kind === 'tool') ? 'tool upgrades' : 'gear'} (${names(gear)}).`
      : `Used in ${seen.size} different recipes.`;
    else if (t.tier === 'A') out.gradeWhy = uses.some((u) => u.meal) ? `Used for Copper Kettle meals (${names(uses)}).` : `Used for healing items (${names(uses)}).`;
    else if (t.tier === 'B') out.gradeWhy = `No shop recipe uses it, but Guild ${src.type === 'loot' ? 'collections ask for 3' : 'gathering orders ask for 10'}.`;
    else if (t.tier === 'C') out.gradeWhy = 'Boss trophy – made to be sold.';
    else out.gradeWhy = 'No known use yet. It may get one in a later game update, so NullTools gives no sell or keep advice.';
    if (invItem) { const a = advise(invItem, by); out.keep = a.label + (a.why.length ? ` – ${a.why.join('; ')}` : ''); }
    return out;
  }

  NT.items = { setKeepAll, keptAll, toggleKeepAll, setBank, bankReserved, bankJump, explain, setHave, ownedOf, trackLeft, isObtained, openTracked, trackKey, trackRec, trackSet, trackedQty, STAGES, stageOf, reachOf, tipsOf, WIKI_TIPS, setTracked, trackedNeeds, farmList, get TRACKED() { return TRACKED; }, goldOf, TOOL_SKILLS, toolLadder, toolPlan, bestValue, amountOf, cooldownMin, shortEffect, RECIPES, ARMOUR, EFFECTS, MEALS, isTrophy, TIERS, useCatalog, usesFor, wikiRecipes, usesOf, tierOf, reserveOf, advise, allItems, sourceOf, isMaterial, get USES() { return USES; } };
})(typeof self !== 'undefined' ? self : this);
