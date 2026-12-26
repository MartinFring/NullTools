/* NullTools – weapons and armour (wiki/weapons-and-armour, read 25 Dec 2026) for Goals › Plan › Save for and Gathering:
 * what the next weapon or armour set does to your win chance against your next-step monster.
 *   NT.gear.WEAPONS / SETS / SHARE   the Forge's weapons and the Iron Mantle's full sets
 *   NT.gear.parse(html)              the Arms & Armour page → { at, stats, weapon, pieces }
 *   NT.gear.options(pc, mo)          the next weapon and the next armour set, each with the win chance before and after
 * Plain data in, plain data out. NullTools never buys or equips for you. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});

  // Brannoc's Forge: school rank, Strength in battle, price, materials (bows / other weapons). Hand wraps: same ranks.
  const WEAPONS = [
    { rank: 1, str: 0.10, price: 250, bow: '', other: '' },
    { rank: 2, str: 0.30, price: 90e3, bow: 'Birch Log:6,Goat Horn:2,Silverleaf:1', other: 'Copper Ore:8,Tin Ore:4,Silverleaf:1' },
    { rank: 3, str: 0.50, price: 500e3, bow: 'Oak Log:8,Goat Horn:4,Heartwood:1', other: 'Copper Ore:15,Tin Ore:8,Oak Log:2,Heartwood:1' },
    { rank: 5, str: 0.70, price: 1.2e6, bow: 'Alder Log:10,Goat Horn:6,Hydra Scale:1', other: 'Bog Iron:12,Alder Log:4,Hydra Scale:1' },
    { rank: 8, str: 0.90, price: 2.2e6, bow: 'Ironwood Log:8,Elk Antler:2,Mammoth Ivory:1', other: 'Cobalt Ore:10,Ironwood Log:4,Mammoth Ivory:1' },
  ];
  const WRAPS = { 2: 'Goat Hide:6,Silverleaf:1', 3: 'Deer Hide:8,Heartwood:1', 5: 'Bog Iron:8,Seal Pelt:4,Hydra Scale:1', 8: 'Cobalt Ore:8,Drake Hide:4,Mammoth Ivory:1' };
  // The Iron Mantle: full sets per tier { light: [Defense, Evasion], medium, heavy, price }
  const SETS = [
    { tier: 1, light: [-0.02, 0.19], medium: [0.10, 0.10], heavy: [0.19, -0.02], price: 252 },
    { tier: 2, light: [-0.04, 0.29], medium: [0.15, 0.15], heavy: [0.29, -0.04], price: 12e3 },
    { tier: 3, light: [-0.05, 0.40], medium: [0.21, 0.21], heavy: [0.40, -0.05], price: 152e3 },
    { tier: 4, light: [-0.07, 0.53], medium: [0.28, 0.28], heavy: [0.53, -0.07], price: 800e3 },
    { tier: 5, light: [-0.08, 0.66], medium: [0.34, 0.34], heavy: [0.66, -0.08], price: 1.6e6 },
    { tier: 6, light: [-0.10, 0.80], medium: [0.41, 0.41], heavy: [0.80, -0.10], price: 2.6e6 },
  ];
  const SHARE = { head: 0.15, chest: 0.35, legs: 0.2, hands: 0.15, feet: 0.15 };
  const mats = (s) => (s ? s.split(',').map((x) => { const [name, q] = x.split(':'); return { name, qty: +q }; }) : []);

  // armour materials for a full set: the gathered ones per piece (chest twice), one loot per piece (shared/items.js ARMOUR)
  function setMaterials(tier, weight) {
    const row = (NT.items?.ARMOUR || []).find((r) => r[0] === tier);
    if (!row) return [];
    const k = { light: 2, medium: 3, heavy: 4 }[weight];
    const out = mats(row[k]).map((m) => ({ name: m.name, qty: m.qty * 6 }));   // 4 pieces ×1 + chest ×2
    out.push({ name: row[1], qty: 5 });
    return out;
  }

  /* Arms & Armour page: your battle stats with what adds to them, the weapon you hold and each armour piece.
   * stats: { Strength: { battle, trained } … }, weapon: { name, str, school, rank } | null, pieces: [{ slot, name, weight, D, E }] */
  function parse(html) {
    html = String(html || '');
    if (!/gear-summary|gear-slot/.test(html)) return null;
    const txt = (h) => NT.stripTags(String(h || '').replace(/&nbsp;/g, ' ')).replace(/\u2212/g, '-');
    const num = (s) => +String(s).replace(/[^\d.]/g, '');
    const stats = {};
    for (const m of html.matchAll(/<div class="gear-total">([\s\S]*?)<\/div>/g)) {
      const t = txt(m[1]), s = t.match(/(Strength|Defense|Accuracy|Evasion)\s+([\d,]+)/), tr = t.match(/([\d,]+)\s+trained/);
      if (s) stats[s[1]] = { battle: num(s[2]), trained: tr ? num(tr[1]) : num(s[2]) };
    }
    let weapon = null; const pieces = [];
    for (const m of html.matchAll(/<section class="card gear-slot[^"]*">([\s\S]*?)<\/section>/g)) {
      const slot = txt((m[1].match(/<div class="gear-slot-head">([\s\S]*?)<\/div>/) || [])[1] || '').toLowerCase();
      const name = txt((m[1].match(/<div class="gear-item-main">\s*<b>([\s\S]*?)<\/b>/) || [])[1] || '');
      if (!name) continue;
      const info = txt((m[1].match(/<div class="gear-item-main">\s*<b>[\s\S]*?<\/b>\s*<div class="muted small">([\s\S]*?)<\/div>/) || [])[1] || '');
      const pct = (re) => { const x = info.match(re); return x ? parseFloat(x[1]) / 100 : 0; };
      if (slot === 'weapon') {
        const sc = info.match(/([A-Z][\w &]+?) rank (\d+)/);
        weapon = { name, str: pct(/([+-]?[\d.]+)% Strength/), school: sc ? sc[1].trim() : null, rank: sc ? +sc[2] : null };
      } else if (SHARE[slot] != null) {
        const w = (info.match(/\b(Light|Medium|Heavy)\b/) || [])[1];
        pieces.push({ slot, name, weight: w ? w.toLowerCase() : null, D: pct(/([+-]?[\d.]+)% Defense/), E: pct(/([+-]?[\d.]+)% Evasion/) });
      }
    }
    return { at: Date.now(), stats, weapon, pieces };
  }

  // the weight you wear most (by share of the set), null without armour
  function weightOf(pieces) {
    const by = {};
    for (const p of pieces || []) if (p.weight) by[p.weight] = (by[p.weight] || 0) + SHARE[p.slot];
    return Object.keys(by).sort((a, b) => by[b] - by[a])[0] || null;
  }

  // school XP a rank needs, counted from 0 (wiki/martial-schools, 26 Dec 2026). A won fight gives the courage it cost.
  const SCHOOL_XP = [0, 0, 4050, 13500, 27750, 46350, 69000, 95550, 125900, 159800, 197300];
  /* School XP still to earn before `rank`: what the Training Hall says is left to the next rank, plus the full ranks after it.
   * null when the Training Hall hasn't been read with a rank and XP left. */
  function schoolXpTo(rank, sc) {
    if (!sc?.rank || sc.rank >= rank) return sc?.rank ? 0 : null;
    if (sc.xpLeft == null) return null;
    return sc.xpLeft + (SCHOOL_XP[rank] - SCHOOL_XP[sc.rank + 1]);
  }

  /* The next weapon at the Forge that beats yours and the next full armour set of the weight you wear, each with your win
   * chance against `mo` before and after (NT.fight's model). Needs the Arms & Armour page and the Training Hall. */
  function options(pc, mo, opts = {}) {
    const A = pc.arms, F = NT.fight;
    if (!A || !F || !mo) return { missing: !A ? ['arms'] : [] , opts: [] };
    const you = F.meOf(pc, opts.hp);
    if (you.missing) return { missing: you.missing, opts: [] };
    const st = A.stats || {}, me = you.me;
    const tr = (k) => st[k]?.trained || pc.train?.stats?.[k] || 0;
    const before = F.simulate(me, mo, 1500).win;
    const out = [];
    // a weapon: its Strength % replaces your weapon's
    const curW = A.weapon?.str || 0, school = A.weapon?.school || pc.train?.school?.name || null;
    const w = WEAPONS.find((x) => x.str > curW + 1e-9);
    if (w && tr('Strength')) {
      const S = me.S + tr('Strength') * (w.str - curW);
      const after = F.simulate({ ...me, S }, mo, 1500).win;
      const kind = school === 'Bow' ? 'bow' : school === 'Unarmed' ? 'wraps' : 'weapon';
      const mySc = pc.train?.school?.name === school ? pc.train.school : null;
      const myRank = mySc ? mySc.rank : A.weapon?.rank ?? null;
      const needRank = myRank != null && myRank < w.rank ? w.rank : null;
      out.push({ kind: 'weapon', name: kind === 'wraps' ? `Rank ${w.rank} hand wraps` : `Rank ${w.rank} ${kind === 'bow' ? 'bow' : `${school || ''} weapon`.trim()}`, rank: w.rank, school,
        str: w.str, price: w.price, mats: mats(kind === 'bow' ? w.bow : kind === 'wraps' ? WRAPS[w.rank] : w.other),
        needRank, rankXp: needRank && mySc ? schoolXpTo(w.rank, mySc) : null, before, after, stat: 'Strength', from: curW, to: w.str });
    }
    // armour: the next full set of your weight that adds more than what you wear
    const weight = weightOf(A.pieces) || opts.weight || null;
    if (weight && tr('Defense') && tr('Evasion')) {
      const cur = (A.pieces || []).reduce((a, p) => ({ D: a.D + p.D, E: a.E + p.E }), { D: 0, E: 0 });
      const main = (v) => (weight === 'light' ? v[1] : weight === 'heavy' ? v[0] : v[0] + v[1]);
      const set = SETS.find((x) => main(x[weight]) > main([cur.D, cur.E]) + 1e-9);
      if (set) {
        const [dD, dE] = set[weight];
        const D = me.D + tr('Defense') * (dD - cur.D), E = me.E + tr('Evasion') * (dE - cur.E);
        const after = F.simulate({ ...me, D, E }, mo, 1500).win;
        out.push({ kind: 'armour', name: `Tier ${set.tier} ${weight} armour (full set)`, tier: set.tier, weight, price: set.price, mats: setMaterials(set.tier, weight), before, after });
      }
    }
    return { opts: out, weight, before, mo };
  }

  /* Every Forge weapon and Iron Mantle piece by name (shop pages read 25 Dec 2026), and the rare weapons (wiki ladder):
   * name → { kind, tier | rank, weight | school }. Forge ranks go 1, 2, 3, 5, 8 in shop order. */
  const ARMOUR_NAMES = {
    light: ['Quilted', 'Hardened Leather', 'Studded Leather', 'Reinforced Leather', 'Lamellar Leather', 'Layered Leather'].map((p) => ['Cap', 'Gambeson|Jerkin|Coat', 'Trousers', 'Gloves', 'Boots'].map((s) => s.split('|').map((x) => `${p} ${x}`))),
    medium: [['Mail Coif', 'Mail Shirt', 'Mail Chausses', 'Mail Mittens', 'Mail Boots'], ['Riveted Mail Coif', 'Riveted Mail Hauberk', 'Riveted Mail Chausses', 'Riveted Mail Mittens', 'Riveted Mail Boots'],
      ['Steel Scale Coif', 'Steel Scale Coat', 'Steel Scale Leggings', 'Steel Scale Gloves', 'Steel Scale Boots'], ['Brigandine Cap', 'Brigandine', 'Brigandine Leggings', 'Brigandine Gloves', 'Brigandine Boots'],
      ['Banded Helm', 'Banded Mail', 'Banded Leggings', 'Banded Gauntlets', 'Banded Boots'], ['Plated Mail Coif', 'Plated Mail Hauberk', 'Plated Mail Leggings', 'Plated Mail Gauntlets', 'Plated Mail Boots']],
    heavy: [['Iron Helm', 'Iron Cuirass', 'Iron Greaves', 'Iron Gauntlets', 'Iron Sabatons'], ['Splinted Helm', 'Splinted Mail', 'Splinted Greaves', 'Splinted Gauntlets', 'Splinted Sabatons'],
      ['Half Plate Helm', 'Half Plate', 'Half Plate Greaves', 'Half Plate Gauntlets', 'Half Plate Sabatons'], ['Steel Plate Helm', 'Steel Plate Armour', 'Steel Plate Greaves', 'Steel Plate Gauntlets', 'Steel Plate Sabatons'],
      ['Tempered Plate Helm', 'Tempered Full Plate', 'Tempered Plate Greaves', 'Tempered Plate Gauntlets', 'Tempered Plate Sabatons'], ['Fluted Plate Helm', 'Fluted Full Plate', 'Fluted Plate Greaves', 'Fluted Plate Gauntlets', 'Fluted Plate Sabatons']],
  };
  const FORGE = {
    Polearm: ['Ash Spear', 'Iron Pike', 'Steel Halberd', "Guardsman's Glaive", "Warden's Partisan"], Bow: ['Hunting Shortbow', 'Yew Longbow', 'Composite Bow', 'Heavy Crossbow', "Warden's Recurve"],
    Dagger: ['Iron Knife', 'Steel Stiletto', 'Rondel Dagger', 'Parrying Dirk', 'Misericorde'], Greatsword: ['Militia Greatsword', 'Steel Claymore', "Watchman's Zweihänder", 'Bastion Greatblade', "Executioner's Greatsword"],
    Maul: ['Wooden Maul', 'Iron-Banded Maul', 'Steel Warhammer', 'Siegebreaker Maul', 'Wallbreaker'], 'Sword & Shield': ['Arming Sword & Buckler', 'Steel Sword & Kite Shield', 'Watch Blade & Heater Shield', "Knight's Sword & Tower Shield", "Wall-Guard's Blade & Pavise"],
    'Twin Axes': ['Paired Hatchets', 'Twin Bearded Axes', 'Steel Hand-Axes', "Raider's Twin Axes", "Reaver's Pair"], Unarmed: ['Cloth Hand Wraps', 'Leather Hand Wraps', 'Iron Knuckles', 'Studded Cestus', 'Steel Gauntlets'],
  };
  const RARE = {   // [name, rank, Strength %]
    Greatsword: [['Steel Greatsword', 1, 20], ['Steel Longsword', 1, 20], ['Dwarf-Forged Greatsword', 2, 40], ['Obsidian Warblade', 4, 60], ["Warden's Greatblade", 6, 80], ['Emberheart', 9, 100]],
    Maul: [['Dwarven War Hammer', 1, 20], ['Ironbound Maul', 2, 40], ['Barrow-Breaker', 4, 60], ['Plate-Splitter', 6, 80], ['Mountainfall', 9, 100]],
    Polearm: [['Boar Spear', 1, 20], ['Fenwatch Partisan', 2, 40], ['Stormwatch Spear', 4, 60], ['Dragonfang Glaive', 6, 80], ['Sunforged Halberd', 6, 80], ['Starsteel Halberd', 9, 100]],
    Bow: [['Hunting Bow', 1, 20], ['Ashwood Warbow', 2, 40], ['Gravemoor Yew Longbow', 4, 60], ['Drakebone Recurve', 6, 80], ['Thunderhead Greatbow', 9, 100]],
    'Sword & Shield': [['Iron Shortsword', 1, 20], ['Iron Sword & Buckler', 1, 20], ['Glacier Brand', 2, 40], ['Bulwark Blade', 4, 60], ["Saltreach Captain's Sword", 6, 80], ["First Warden's Oath", 9, 100]],
    'Twin Axes': [["Woodcutter's Axes", 1, 20], ["Raider's Hatchets", 2, 40], ['Icehewn Axes', 4, 60], ['Drakescale Choppers', 6, 80], ['Cinderfall Reavers', 9, 100]],
    Dagger: [["Poacher's Knife", 1, 20], ['Featherlight Blade', 2, 40], ["Serpent's Tooth Dirk", 4, 60], ['Starfall Blade', 6, 80], ['Nightfall Kris', 9, 100]],
    Unarmed: [["Brawler's Knuckles", 1, 20], ['Sandpacked Wraps', 2, 40], ['Bonecrusher Cestus', 4, 60], ['Drakehide Gauntlets', 6, 80], ["Titan's Grip", 9, 100]],
  };
  const BY_NAME = {};
  for (const [weight, tiers] of Object.entries(ARMOUR_NAMES)) tiers.forEach((t, i) => t.flat().forEach((n) => { BY_NAME[n] = { kind: 'armour', tier: i + 1, weight }; }));
  for (const [school, list] of Object.entries(FORGE)) list.forEach((n, i) => { BY_NAME[n] = { kind: 'weapon', school, rank: WEAPONS[i].rank, str: WEAPONS[i].str, rare: false }; });
  for (const [school, list] of Object.entries(RARE)) for (const [n, rank, s] of list) BY_NAME[n] = { kind: 'weapon', school, rank, str: s / 100, rare: true };
  // one colour per tier, like loot rarity (ansjo 25 Dec 2026): 1 grey, 2 green, 3 blue, 4 purple, 5 orange, 6 gold.
  // A weapon's rank maps onto the same six steps (ranks 1, 2, 3–4, 5–6, 7–8, 9–10).
  const TIER_COLOURS = ['#a89f92', '#6fcf5a', '#5aa9f0', '#b77cf0', '#f0913a', '#f0d04a'];
  const colourStep = (t) => (t.kind === 'armour' ? t.tier : t.rank <= 2 ? t.rank : t.rank <= 4 ? 3 : t.rank <= 6 ? 4 : t.rank <= 8 ? 5 : 6);
  /* "Tier 2" for armour, "Rank 2" for a weapon (the school rank it needs), with a longer hover text; null when unknown */
  function tierOf(name) {
    const t = BY_NAME[String(name || '').replace(/&amp;/g, '&').trim()];
    if (!t) return null;
    const step = colourStep(t), colour = TIER_COLOURS[step - 1];
    if (t.kind === 'armour') return { ...t, step, colour, label: `Tier ${t.tier}`, tip: `Tier ${t.tier} of 6, ${t.weight} armour (The Iron Mantle)` };
    return { ...t, step, colour, label: `Rank ${t.rank}`, tip: `${t.school} weapon: needs ${t.school} rank ${t.rank}, +${Math.round(t.str * 100)}% Strength${t.rare ? ' (rare drop)' : " (Brannoc's Forge)"}` };
  }

  /* The next full armour set of the weight you wear most (no fight model, so Next up can check it on every page):
   * its price, the materials you still lack with their Marketplace price, and the whole cost. null without the Arms &
   * Armour page or when you already wear the best set. */
  function nextSet(pc) {
    const A = pc.arms;
    if (!A?.pieces) return null;
    const weight = weightOf(A.pieces);
    if (!weight) return null;
    const cur = A.pieces.reduce((a, p) => ({ D: a.D + p.D, E: a.E + p.E }), { D: 0, E: 0 });
    const main = (v) => (weight === 'light' ? v[1] : weight === 'heavy' ? v[0] : v[0] + v[1]);
    const set = SETS.find((x) => main(x[weight]) > main([cur.D, cur.E]) + 1e-9);
    if (!set) return null;
    let cost = set.price, priced = true;
    const mats = setMaterials(set.tier, weight).map((m) => {
      const left = Math.max(0, m.qty - (pc.have?.[m.name] || 0)), pr = left && pc.priceOf ? pc.priceOf(m.name) : null;
      if (left) { if (pr > 0) cost += pr * left; else priced = false; }
      return { ...m, left, gold: left && pr > 0 ? pr * left : 0 };
    });
    const [dD, dE] = set[weight];
    return { tier: set.tier, weight, price: set.price, mats, cost, priced, dD: dD - cur.D, dE: dE - cur.E };
  }

  NT.gear = { TIER_COLOURS, tierOf, BY_NAME, nextSet, WEAPONS, WRAPS, SETS, SHARE, setMaterials, parse, weightOf, options, SCHOOL_XP, schoolXpTo };
})(typeof self !== 'undefined' ? self : this);
