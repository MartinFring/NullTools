/* Goals › Plan parts 2–4 (0.60): Get stronger (the fight model), Save for (programme, home, horses) and Gathering (only
 * when it pays off). Tested at the seams the Plan tab uses: a Player context built from a storage record, then
 * NT.fight.stronger, NT.goals.saveFor and NT.goals.gatherAdvice. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, PC_FILES, NOW } = require('./load');
const S = load([...PC_FILES, 'shared/goals.js']);
const F = S.NT.fight, M = S.NT_MONSTERS, ST = S.NT.stables, G = S.NT.goals;

// a Training Hall page as the game draws it (trimmed): stat cards with "In battle", and the active school's strengths
const hall = ({ stats, battle, school, traits, active = true }) => `<div class="gym-meta"><b>1.6×</b> <span>gains</span></div>
${Object.entries(stats).map(([k, v]) => `<form class="card stat-card"><h3>${k}</h3>
  <div class="stat-value" title="${v} trained">${v.toLocaleString('en')}</div>
  <div class="stat-battle">In battle <b>${battle[k].toLocaleString('en')}</b> <span class="good">+1%</span></div></form>`).join('')}
<section class="card my-school"><div class="my-school-title"><h2>${school} <a class="wiki-help" href="/wiki/martial-schools">?</a></h2></div>
  <div class="my-school-rank"><div><b>Rank 3</b> · Apprentice</div><div class="bar bar-xp" title="1,709 / 14,250 school XP"><div class="bar-fill"></div></div><div class="muted small">12,541 XP to rank 4 · Journeyman</div></div>
  ${active ? '<div class="my-school-status good-box">Active with <b>Some Weapon</b></div>' : ''}
  <h3 class="good">Strengths</h3><ul class="trait-list">${traits.map((t) => `<li>${t} <span class="muted small">(Master: +150%)</span></li>`).join('')}</ul>
  <h3 class="bad">Weaknesses</h3><ul class="trait-list"><li><b>−8%</b> Accuracy in battle</li></ul></section>`;

// a player like the one the model was checked against (25 Dec 2026, Wildwood cards): Polearm, opening blow ×1.71
const ANSJO = { Strength: 21512, Defense: 1354, Accuracy: 4101, Evasion: 4600 };
const POLEARM = ['Reach: you always strike first', 'Opening blow does <b>×1.71</b> damage', '<b>+6%</b> damage against bosses'];
function trainOf(opts) { const t = S.NT.parseTraining(hall(opts)); t.gain = opts.gain ?? 125; return t; }
function pcWith({ battle = ANSJO, stats = battle, school = 'Polearm', traits = POLEARM, level = 23, hp = 650, monsters, train = true, extra = {} } = {}) {
  const r = { nt_snap: { level, bars: { health: { cur: hp, max: hp }, courage: { cur: 50, max: 105, per: 1, every: 300 }, focus: { max: 400 }, energy: { max: 180 } } }, ...extra };
  if (train) r.nt_train = trainOf({ stats, battle, school, traits });
  if (monsters) r.nt_monsters = monsters;
  return S.NT.playerContext.build(r);
}

test('the Training Hall gives battle stats and the active school with its strengths at your rank', () => {
  const t = trainOf({ stats: { Strength: 502, Defense: 10, Accuracy: 100, Evasion: 192 }, battle: { Strength: 688, Defense: 10, Accuracy: 92, Evasion: 228 }, school: 'Greatsword',
    traits: ['<b>+15%</b> Strength in battle', 'Executioner: <b>+30%</b> damage against an enemy below half health'] });
  assert.deepStrictEqual(plain(t.battle), { Strength: 688, Defense: 10, Accuracy: 92, Evasion: 228 });
  assert.deepStrictEqual(plain(t.school), { name: 'Greatsword', rank: 3, xpLeft: 12541, active: true, traits: ['+15% Strength in battle', 'Executioner: +30% damage against an enemy below half health'] });
});

test('school abilities are read from their lines; a stat % is left to the battle stats', () => {
  const ab = (name, traits) => F.abilities({ name, active: true, traits });
  assert.equal(ab('Polearm', ['Opening blow does ×1.71 damage']).opening, 1.71);
  const gs = ab('Greatsword', ['+15% Strength in battle', 'Executioner: +30% damage against an enemy below half health']);
  assert.equal(gs.exec, 0.3); assert.equal(gs.dmg, 1);
  const maul = ab('Maul', ['Smashes through 15% of the enemy\'s Defense', '14% chance per hit to stun']);
  assert.equal(maul.smash, 0.15); assert.equal(maul.stun, 0.14);
  assert.equal(ab('Bow', ['1 free shot while the enemy closes in']).shots, 1);
  assert.equal(ab('Sword & Shield', ['20% chance to block a blow that hits you, halving it']).block, 0.2);
  const dg = ab('Dagger', ['A third of your hits are critical, for ×2.1 damage']); assert.equal(dg.critX, 2.1); assert.ok(Math.abs(dg.critP - 1 / 3) < 1e-9);
  const un = ab('Unarmed', ['Momentum: +3% damage for every hit in a row, up to +17%']); assert.equal(un.mom, 0.03); assert.equal(un.momMax, 0.17);
  // a school ability we can't read is named, not guessed
  assert.deepStrictEqual(plain(ab('Polearm', ['Reach: you always strike first']).missed), ['first blow']);
  // no school weapon in hand: no abilities
  assert.equal(F.abilities({ name: 'Polearm', active: false, traits: ['Opening blow does ×1.71 damage'] }).opening, 1);
});

test('the model matches the game\'s own % on the Wildwood cards (25 Dec 2026), on the careful side', () => {
  const me = { S: 21512, D: 1354, A: 4101, E: 4600, hp: 650, ab: F.abilities({ name: 'Polearm', active: true, traits: ['Opening blow does ×1.71 damage'] }) };
  const game = { 'Rotroot Treant': 97, 'Fey Knight': 75, 'Glade Wyrmling': 43, 'Elder Treant': 11, 'Hollow Stag': 100 };
  for (const [name, g] of Object.entries(game)) {
    const w = F.simulate(me, M.statsOf(name), 4000).win * 100;
    assert.ok(w <= g + 1.5 && w >= g - 7, `${name}: model ${w.toFixed(1)} vs game ${g}`);
  }
});

test('Get stronger: the next step is above the strongest monster you beat at 95%, and Defense is the fastest stat', () => {
  const R = F.stronger(pcWith());
  assert.ok(R.safe && R.safe.level <= 24, R.safe?.name);
  assert.equal(R.targets.length, 3);
  const t = R.targets[0];
  assert.ok(t.mo.level >= R.safe.level && t.today < 0.95, t.mo.name);
  assert.ok(R.targets.every((x) => !x.mo.boss && x.mo.level <= 33));
  const fey = F.stronger(pcWith(), { pin: 'Fey Knight' }).targets[0];
  assert.equal(fey.mo.name, 'Fey Knight'); assert.ok(fey.pinned);
  assert.equal(fey.best.stat, 'Defense');
  assert.ok(fey.best.add > 1500 && fey.best.add < 4000, String(fey.best.add));
  assert.equal(fey.best.sessions, Math.ceil(fey.best.add / 125));
  assert.ok(!fey.alts.some((a) => a.stat === 'Strength' && a.add < fey.best.add));
  // the game's card at full health is "today" when it has been read
  const carded = F.stronger(pcWith({ monsters: { 'Fey Knight': { win: 0.75, winFull: 0.75 } } }), { pin: 'Fey Knight' }).targets[0];
  assert.equal(carded.today, 0.75); assert.equal(carded.game, 0.75);
});

test('Get stronger works for a new player too, and asks for the Training Hall when it hasn\'t been read', () => {
  const s = { Strength: 60, Defense: 55, Accuracy: 50, Evasion: 52 };
  const R = F.stronger(pcWith({ battle: s, school: 'Sword & Shield', traits: ['20% chance to block a blow that hits you, halving it'], level: 3, hp: 120 }));
  assert.ok(R.targets.length >= 1);
  assert.ok(R.targets.every((x) => x.mo.level <= 13));
  assert.deepStrictEqual(plain(F.stronger(pcWith({ train: false })).missing), ['training']);
});

test('trips: a journey is logged when the place changes; minutes a day count the on-foot time of the last 7 days', () => {
  let t = ST.addTrip([], 'city', 'wildwood', NOW - 2 * 86400e3);
  t = ST.addTrip(t, 'wildwood', 'city', NOW - 86400e3);
  t = ST.addTrip(t, 'city', 'city', NOW);   // standing still is no journey
  assert.equal(t.length, 2);
  const m = ST.minutesPerDay(t, NOW);
  assert.equal(m.trips, 2); assert.equal(Math.round(m.perDay), 8);   // 2 × 8 min over 2 days
  assert.equal(ST.minutesPerDay([], NOW), null);
  assert.equal(ST.addTrip([{ from: 'city', to: 'coast', at: NOW - 15 * 86400e3 }], 'a', 'b', NOW).length, 1);   // older than 14 days is dropped
});

test('Stables page: on foot; the horse you ride is worked out from your journey times when the page hasn\'t been read', () => {
  const page = '<section class="card lodge-head"><h2>On foot</h2><div class="muted">Normal speed</div></section><div class="school-grid horse-shop"><div class="school-card"><b>Riding Horse</b><table class="table horse-tiers small"><tbody><tr class=""><td>Common</td></tr></tbody></table></div></div>';
  assert.deepStrictEqual(plain(ST.parse(page)).riding, null);
  const mine = page.replace('On foot', 'Bramble').replace('Normal speed', 'Riding Horse · Common · 15% quicker').replace('<div class="school-card">', '<div class="school-card school-mine">');
  const p = plain(ST.parse(mine)); assert.deepStrictEqual(p.riding, { kind: 'regular', tier: 1 }); assert.deepStrictEqual(p.owned, { regular: 1 });
  const cur = ST.current(pcWith({ extra: { nt_travel: { f: 0.85 } } }));
  assert.equal(cur.name, 'Riding Horse'); assert.equal(cur.tier, 1); assert.equal(cur.src, 'map');
});

test('Save for: next quality up on your horse and the other kinds at Common, with time saved from your own trips', () => {
  const trips = [{ from: 'city', to: 'wildwood', at: NOW - 3600e3 }, { from: 'wildwood', to: 'city', at: NOW - 1800e3 }];
  const pc = pcWith({ extra: { nt_travel: { f: 0.85 }, nt_stables: { riding: { kind: 'regular', tier: 1 }, owned: { regular: 1 } }, nt_trips: trips, nt_gold: { g: 130000, at: NOW } } });
  const H = ST.options(pc, { now: NOW });
  // the Sturdy Draught Horse (6% quicker) would be slower than your Riding Horse: left out
  assert.deepStrictEqual(plain(H.opts.map((o) => o.name)), ['Swift Courser, Common', 'Riding Horse → Sound']);
  const up = H.opts.find((o) => o.name === 'Riding Horse → Sound');
  assert.equal(up.price, 200000); assert.equal(up.dSlots, 0);
  const sw = H.opts.find((o) => o.name === 'Swift Courser, Common');
  assert.equal(sw.dSlots, -4); assert.ok(sw.savedPerDay > 0);
  const rows = G.saveFor(null, pc, 5000).rows;
  assert.ok(rows.length === 2 && rows.every((r) => r.kind === 'horse'));
  assert.ok(rows.find((r) => /Swift Courser/.test(r.title)).afford);
  assert.ok(rows.find((r) => /Sound/.test(r.title)).days > 0);
  // feed above what your courage earns a day is warned about
  assert.ok(G.saveFor(null, pc, 1000).rows.find((r) => /Swift Courser/.test(r.title)).warn);
});

test('Gathering shows a skill only when it pays off: beats your best hunt, or a new spot opens within a level', () => {
  const pc = pcWith({ extra: { nt_skills: { skills: { Woodcutting: { level: 29, tool: 'Iron Hatchet' }, Mining: { level: 5 } } } } });
  const gathers = S.NT.planner.gatherTable(pc);
  const hunts = (tpc) => [{ name: 'X', win: 0.9, gpc: tpc, tpc }];
  const rich = G.gatherAdvice(pc, { gathers, hunts: hunts(0.1) });
  assert.ok(rich.rows.some((r) => r.skill === 'Woodcutting'));
  const poor = G.gatherAdvice(pc, { gathers, hunts: hunts(1e6) });
  const wc = poor.rows.find((r) => r.skill === 'Woodcutting');
  // Woodcutting 29 → Saltreach Shallows at 30: shown for the new spot even when hunting pays more
  if (gathers.find((x) => x.skill === 'Woodcutting' && x.level === 30)?.toolOk) assert.ok(wc && wc.reasons.some((x) => /opens at level 30/.test(x)));
  assert.ok(!poor.rows.some((r) => r.skill === 'Mining'));
  // every skill has its (!) text
  assert.ok(Object.keys(poor.tips).length === 5 && /Woodcutting/.test(poor.tips.Woodcutting));
});

/* ---------- parts 5–8: weapons and armour, armour materials, guild territories, mastery echoes, Stables markup ---------- */
const GR = S.NT.gear, TE = S.NT.terr, B = S.NT_BESTIARY;
// the Arms & Armour page (trimmed, the game's markup of 25 Dec 2026)
const armsPage = ({ weapon = 'Fenwatch Partisan', wInfo = 'Rare · +40% Strength · +60% Precision · Polearm rank 2', pieces }) => `<section class="card gear-summary">
  <div class="gear-total"><span class="gear-total-icon"></span><span><b>Strength 21,512</b>
  <small>${weapon} +40% · Polearm school +5% · Boons +2% · 14,590 trained</small></span></div>
  <div class="gear-total"><span class="gear-total-icon"></span><span><b>Defense 1,354</b><small>Armour +8% · 1,254 trained</small></span></div>
  <div class="gear-total"><span class="gear-total-icon"></span><span><b>Accuracy 4,101</b><small>No bonuses · 4,101 trained</small></span></div>
  <div class="gear-total"><span class="gear-total-icon"></span><span><b>Evasion 4,600</b><small>Armour +14% · 4,035 trained</small></span></div></section>
<section class="card gear-slot filled"><div class="gear-slot-head">Weapon</div><div class="gear-item"><div class="gear-item-main"><b>${weapon}</b><div class="muted small">${wInfo}</div></div></div></section>
${pieces.map(([slot, name, info]) => `<section class="card gear-slot filled"><div class="gear-slot-head">${slot}</div><div class="gear-item"><div class="gear-item-main"><b>${name}</b><div class="muted small">${info}</div></div></div></section>`).join('')}`;
const MEDIUM = [['Head', 'Mail Coif', 'Medium · +2% Defense · +2% Evasion'], ['Chest', 'Mail Shirt', 'Medium · +4% Defense · +4% Evasion'], ['Legs', 'Mail Chausses', 'Medium · +2% Defense · +2% Evasion'],
  ['Hands', 'Quilted Gloves', 'Light · +3% Evasion'], ['Feet', 'Quilted Boots', 'Light · +3% Evasion']];

test('Arms & Armour: battle stats with trained, the weapon (school, rank, Strength) and each armour piece', () => {
  const a = plain(GR.parse(armsPage({ pieces: MEDIUM })));
  assert.deepStrictEqual(a.stats.Strength, { battle: 21512, trained: 14590 });
  assert.deepStrictEqual(a.weapon, { name: 'Fenwatch Partisan', str: 0.4, school: 'Polearm', rank: 2 });
  assert.equal(a.pieces.length, 5); assert.deepStrictEqual(a.pieces[1], { slot: 'chest', name: 'Mail Shirt', weight: 'medium', D: 0.04, E: 0.04 });
  assert.equal(GR.weightOf(a.pieces), 'medium');
  assert.equal(GR.parse('<p>no gear here</p>'), null);
});

test('Save for: the next weapon and armour set, each with the win chance against your next step before → after', () => {
  const pc = pcWith({ stats: { Strength: 14590, Defense: 1254, Accuracy: 4101, Evasion: 4035 }, extra: { nt_arms: GR.parse(armsPage({ pieces: MEDIUM })) } });
  const mo = M.statsOf('Fey Knight');
  const o = GR.options(pc, mo);
  const w = o.opts.find((x) => x.kind === 'weapon'), ar = o.opts.find((x) => x.kind === 'armour');
  assert.equal(w.rank, 3); assert.equal(w.price, 500e3); assert.equal(w.needRank, null);   // the Training Hall says Polearm rank 3
  assert.ok(w.after > w.before);
  assert.equal(ar.tier, 2); assert.equal(ar.weight, 'medium'); assert.equal(ar.price, 12e3);
  assert.ok(ar.after >= ar.before);
  assert.deepStrictEqual(plain(ar.mats), [{ name: 'Goat Hide', qty: 12 }, { name: 'Copper Ore', qty: 12 }, { name: 'Mill Spider Thread', qty: 5 }]);
  const sf = G.saveFor(null, pc, 50e3, o);
  const row = sf.rows.find((r) => r.kind === 'weapon');
  assert.match(row.gain, /^Win chance ~\d+% → ~\d+%$/); assert.equal(row.sub, '');
  assert.deepStrictEqual(plain(row.mats.find((m) => m.name === 'Copper Ore')), { name: 'Copper Ore', qty: 15, have: null }); assert.equal(row.matsOk, false);
  // a rank too low for the weapon is said, with the school XP to go (Training Hall's "XP to rank" + the wiki's table)
  const low = pcWith({ extra: { nt_arms: GR.parse(armsPage({ pieces: MEDIUM })) } }); low.train.school.rank = 2; low.train.school.xpLeft = 7741;
  const lw = GR.options(low, mo).opts.find((x) => x.kind === 'weapon');
  assert.equal(lw.needRank, 3); assert.equal(lw.rankXp, 7741);
  assert.equal(GR.schoolXpTo(5, { rank: 2, xpLeft: 7741 }), 7741 + 46350 - 13500);
  assert.equal(GR.schoolXpTo(3, { rank: 2 }), null);
  // never "affordable" while the rank is missing; the wait is the school XP when it is longer than the gold; it comes last
  low.funds = 1e9;
  const ls = G.saveFor(null, low, 50e3, GR.options(low, mo), 1000);
  const lr = ls.rows.find((r) => r.kind === 'weapon');
  assert.equal(lr.afford, false); assert.match(lr.dayTxt, /^rank 3 in ~8 days$/); assert.match(lr.sub, /needs Polearm rank 3 \(7,741 school XP to go\)/);
  assert.ok(ls.rows.findIndex((r) => r.kind === 'armour') < ls.rows.findIndex((r) => r.kind === 'weapon'));
  delete low.train.school.xpLeft;
  assert.equal(G.saveFor(null, low, 50e3, GR.options(low, mo), 1000).rows.find((r) => r.kind === 'weapon').dayTxt, 'rank 3 first');
  // armour you lack the materials for: where to gather them and the courage it takes
  const P = { gathers: S.NT.planner.gatherTable({ skills: {} }) };
  const am = G.armourMaterials(pc, o, P);
  assert.deepStrictEqual(plain(am.rows.map((r) => [r.name, r.left, r.skill])), [['Goat Hide', 12, 'Trapping'], ['Copper Ore', 12, 'Mining']]);
  assert.ok(am.rows.every((r) => r.courage > 0));
  // without the Arms & Armour page there is nothing to compare
  assert.deepStrictEqual(plain(GR.options(pcWith(), mo).opts), []);
});

test('guild territories: held pins count per hunting ground; journeys and bonus materials follow the wiki table', () => {
  const page = `<a class="terr-pin" href="territories/oldroot#territory" aria-label="Oldroot, empty"></a>
    <a class="terr-pin claim terr-c2 mine" href="territories/sawpit#territory" aria-label="The Sawpit, empty, claimed by Us"></a>
    <a class="terr-pin held terr-c2 mine" href="territories/icefall#territory" aria-label="Icefall, held by Us"></a>
    <a class="terr-pin held terr-c2 mine" href="territories/cairn-ridge#territory" aria-label="Cairn Ridge, held by Us"></a>
    <div class="terr-tops"><section class="card"><h2> Your guild's land</h2><p class="muted">It can hold up to 5 territories.</p></section></div>`;
  const t = plain(TE.parse(page));
  assert.deepStrictEqual(t.held, { 'Frostpeak Reaches': 2 });   // a claim isn't land yet
  assert.equal(t.cap, 5);
  assert.equal(TE.journeyCut(t, 'Frostpeak Reaches'), 0.1); assert.equal(TE.bonusAdd(t, 'Frostpeak'), 0.04);
  assert.equal(TE.journeyCut(t, 'Gravemoor'), 0); assert.equal(TE.journeyCut(null, 'Gravemoor'), 0);
  // journeys there are 10% shorter, and the map's minutes are read back to your own speed
  const pc = { travelSpeed: 1, terr: t };
  assert.equal(B.travelMin('Frostpeak Reaches', pc), Math.round(B.TRAVEL_MIN['Frostpeak Reaches'] * 0.9));
  const gt = S.NT.planner.gatherTable({ skills: {}, terr: t });
  const fp = gt.find((x) => x.region === 'Frostpeak Reaches'), gm = gt.find((x) => x.region === 'Gravemoor');
  assert.equal(Math.round((fp.bonusP - gm.bonusP) * 100), 4);
});

test('mastery echoes count in every fight; the school you use works in full instead of its own echo', () => {
  const t = S.NT.parseTraining(hall({ stats: ANSJO, battle: ANSJO, school: 'Polearm', traits: POLEARM }) + `<section class="card mastery-echoes"><ul class="echo-list">
    <li class="echo-off"><span><b>Greatsword</b> <span class="tag">Master it to keep this</span><br><span class="small">+22% damage against an enemy below half health</span></span></li>
    <li class="echo-on"><span><b>Polearm</b><br><span class="small">Opening blow does ×2.6 damage, +5% damage against bosses</span></span></li>
    <li class="echo-on"><span><b>Dagger</b><br><span class="small">+12% critical hit chance, harder critical hits (×2.1 instead of ×1.75)</span></span></li>
    <li class="echo-on"><span><b>Unarmed</b><br><span class="small">+6% Accuracy, and Momentum: +3% damage for every hit in a row, up to +17%</span></span></li></ul></section>`);
  assert.deepStrictEqual(plain(t.echoes.map((e) => e.school)), ['Polearm', 'Dagger', 'Unarmed']);
  const a = F.abilities(t.school, t.echoes);
  assert.equal(a.opening, 1.71);   // its own school, not the echo
  assert.equal(a.exec, 0);         // Greatsword not mastered
  assert.equal(Math.round(a.critP * 100), 22); assert.equal(a.critX, 2.1);
  assert.equal(a.mom, 0.03); assert.equal(a.momMax, 0.17);
  const off = F.abilities({ ...t.school, active: false }, t.echoes);
  assert.equal(off.opening, 2.6); assert.deepStrictEqual(plain(off.missed), []);   // no weapon of the school: only echoes
});

test('Stables page as the game draws it: your horses from "Your horses", the one you ride from the head card', () => {
  const page = `<section class="card lodge-head"><h2>Riding Bramble</h2><div class="muted">Common Riding Horse · 15% quicker journeys</div></section>
    <div class="horse-list"><div class="horse-row horse-riding"><div class="horse-cell"><div><b>Bramble</b><div class="muted small">Common Riding Horse · 12 slots · 15% quicker journeys · 500g/day</div></div></div></div>
    <div class="horse-row"><div class="horse-cell"><div><b>Fine Dobbin</b><div class="muted small">Sound Swift Courser · 8 slots · 40% quicker journeys · 4,800g/day</div></div></div></div></div>
    <div class="school-grid horse-shop"><div class="school-card"><b>Riding Horse</b><table class="table horse-tiers small"><tbody><tr class="selected"><td>Common</td></tr></tbody></table></div></div>`;
  const p = plain(ST.parse(page));
  assert.deepStrictEqual(p.riding, { kind: 'regular', tier: 1 });   // the horse's name "Fine Dobbin" is not a quality
  assert.deepStrictEqual(p.owned, { regular: 1, fast: 2 });
  assert.equal(p.foot, false);
});

test('Next up says when the next armour set is within your gold (materials owned or bought on the Marketplace)', () => {
  const arms = GR.parse(armsPage({ pieces: MEDIUM }));
  const items = (o) => ({ at: NOW, items: Object.entries(o).map(([name, qty], i) => ({ id: String(i + 1), name, qty, category: 'Materials', tradable: true })) });
  const P = (extra) => S.NT.planner.plan(S.NT.playerContext.build({ nt_snap: { at: NOW, level: 23, bars: {} }, nt_arms: arms, nt_gold: { g: 20000, at: NOW }, ...extra }));
  const ready = P({ nt_inventory: items({ 'Goat Hide': 12, 'Copper Ore': 12, 'Mill Spider Thread': 5 }) });
  const r = ready.recs.find((x) => /^Upgrade your armour/.test(x.title));
  assert.match(r.title, /tier 2 medium set \(~12(\.0)?k/); assert.match(r.why, /you have the materials/);
  // materials missing and no market price NullTools trusts: no promise
  assert.ok(!P({ nt_inventory: items({ X: 1 }) }).recs.some((x) => /^Upgrade your armour/.test(x.title)));
  const ns = GR.nextSet(S.NT.playerContext.build({ nt_arms: arms }));
  assert.equal(ns.tier, 2); assert.equal(Math.round(ns.dD * 100), 7); assert.equal(Math.round(ns.dE * 100), 1);
});

test('gear tiers by name: armour pieces get their tier, weapons the school rank they need', () => {
  assert.deepStrictEqual(plain(GR.tierOf('Riveted Mail Coif')).label, 'Tier 2');
  assert.equal(GR.tierOf('Mail Coif').tier, 1); assert.equal(GR.tierOf('Quilted Gloves').tier, 1);
  assert.equal(GR.tierOf('Hardened Leather Boots').tier, 2); assert.equal(GR.tierOf('Hardened Leather Boots').weight, 'light');
  assert.equal(GR.tierOf('Fluted Full Plate').tier, 6);
  assert.equal(GR.tierOf('Fenwatch Partisan').label, 'Rank 2'); assert.equal(GR.tierOf('Steel Halberd').rank, 3);
  assert.equal(GR.tierOf('Arming Sword &amp; Buckler').rank, 1);
  assert.equal(GR.tierOf('Healing Draught'), null);
});
test('tier colours: 1 grey, 2 green, 3 blue, 4 purple, 5 orange; a weapon rank maps onto the same steps', () => {
  assert.equal(GR.tierOf('Mail Coif').colour, GR.TIER_COLOURS[0]); assert.equal(GR.tierOf('Riveted Mail Coif').colour, GR.TIER_COLOURS[1]);
  assert.equal(GR.tierOf('Brigandine').step, 4); assert.equal(GR.tierOf('Banded Mail').step, 5);
  assert.equal(GR.tierOf('Fenwatch Partisan').step, 2); assert.equal(GR.tierOf('Stormwatch Spear').step, 3); assert.equal(GR.tierOf('Starsteel Halberd').step, 6);
});
