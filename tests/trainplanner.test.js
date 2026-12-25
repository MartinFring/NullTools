/* Train Planner: what a kit leaves you with, and when a jump can start (wiki: meters, consumables, training-hall) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, PC_FILES } = require('./load');
const S = load(PC_FILES);
const P = S.NT.planner;
// the Player context for a storage record: the shops read (nt_shops, from a list of shop items), your level, no boons,
// and materials whose merchants pay `matValue` each (shop value 5×)
const pcFor = ({ items, level, mats = [], matValue = 0 }) => S.NT.playerContext.build({
  nt_shops: { at: 1, items: Object.fromEntries(items.map((it, i) => [i + 1, { id: i + 1, ...it }])) },
  nt_snap: { level, bars: {} }, nt_boons: { ranks: {} },
  nt_prices: Object.fromEntries(mats.map((name, i) => [i + 1, { id: String(i + 1), name, shop: matValue * 5 }])),
});
// a shop booster as the Shops page stores it: its effect is in the description
const shop = (name, effect, price, cd, needs = []) => ({ name, desc: `${effect}.`, price: `${price}g`, stats: [`+${cd} booster cooldown`], needs });
const max = { energy: 100, courage: 50, focus: 100 };

test('boosterOf reads the shop effect', () => {
  assert.deepEqual({ ...P.boosterOf('+25 energy') }, { k: 'energy', n: 25 });
  assert.deepEqual({ ...P.boosterOf('+1,500 focus') }, { k: 'focus', n: 1500 });
  assert.equal(P.boosterOf('+40 health'), null);
});
test('tonics, ales and sweets add to the right bars, with the wiki caps', () => {
  const R = P.kitAfter({ max, start: { energy: 100, courage: 50, focus: 100 }, items: [
    { name: 'Stamina Tonic', qty: 8, energy: 25 }, { name: 'Liquid Courage', qty: 12, courage: 5 }, { name: 'Sugared Plums', qty: 13, focus: 50 }] });
  assert.equal(R.after.energy, 300);
  assert.equal(R.after.courage, 100);            // 50 + 60, capped at twice the max
  assert.equal(R.lost.courage, 10);
  assert.equal(R.after.focus, 750);              // sweets have no cap
  assert.equal(R.round1.sessions, 60);
  assert.equal(R.round2, null);
  assert.ok(R.vsNormal > 0.8 && R.vsNormal < 1.1);   // 60 sessions at high focus: about what a whole day (96 sessions) gives
});
test('energy stops at 1,000', () => {
  const R = P.kitAfter({ max, start: { energy: 100 }, items: [{ name: 'Phoenixfire Tonic', qty: 12, energy: 150 }] });
  assert.equal(R.after.energy, 1000); assert.equal(R.lost.energy, 900); assert.equal(R.round1.sessions, 200);
});
test('the Dawnbreak Elixir gives a second Train max and keeps extra focus', () => {
  const R = P.kitAfter({ max, items: [{ name: 'Honey Cake', qty: 40, focus: 25 }, { name: 'Dawnbreak Elixir', qty: 1 }] });
  assert.equal(R.after.focus, 1100);
  assert.equal(R.round1.sessions, 20);
  assert.equal(R.round2.sessions, 20);
  assert.equal(R.round2.focus, 1100 - 20 * 2.5);
  assert.equal(R.sessions, 40);
});
test('stats when NullTools knows what a session gives', () => {
  const R = P.kitAfter({ max, items: [{ name: 'Stamina Tonic', qty: 4, energy: 25 }], prog: 1.25, statPer: 10 * 1.25 });
  assert.ok(R.stats > 0);
  const plain = P.calcTraining({ energy: 200, focus: 100, prog: 1.25 });
  assert.equal(R.stats, Math.round(plain.units * 10));
});
test('ready time waits for full bars and booster cooldown room, then the next quarter hour', () => {
  const now = 1796479200;   // 14:00 UTC
  assert.equal(P.jumpReadyAt({ now }).ready, true);
  const r = P.jumpReadyAt({ now, energyFullAt: now + 600, cdLeftMin: 0, kitMin: 600 });
  assert.equal(r.ready, false); assert.deepEqual([...r.waitFor], ['energy']); assert.equal(r.startAt, now + 900);
  // 20 h of cooldown left and a kit of 8 h (minus the last item): wait 4 h
  const c = P.jumpReadyAt({ now, cdLeftMin: 1200, kitMin: 480 });
  assert.deepEqual([...c.waitFor], ['cooldown']); assert.equal(c.at, now + 240 * 60);
});
test('a kit bigger than one booster cooldown never fits', () => {
  const r = P.jumpReadyAt({ now: 1796479200, kitMin: 1530 });
  assert.equal(r.fits, false); assert.equal(r.ready, false);
});
test('kit presets: Budget uses shop-gold items only, Best gains is the biggest, all fit one cooldown', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min'),
    shop('Sugared Plums', '+50 focus', 480, '30 min', [{ name: 'Wild Honeycomb', qty: 1 }]), shop('Starfall Sugarwork', '+300 focus', 3600, '30 min', [{ name: 'Snowberries', qty: 2 }])];
  const pc = pcFor({ items, level: 30, mats: ['Wild Honeycomb', 'Snowberries'], matValue: 20 });
  const opts = { have: {}, gold: null, en: { cur: 150, max: 150 }, fo: { cur: 500, max: 500 } };
  const ps = P.kitPresets(pc, opts);
  assert.deepEqual(ps.map((p) => p.key), ['budget', 'medium', 'best']);
  const st = ps[0].kit;
  assert.ok(st.items.every((p) => ['Stamina Tonic', 'Honey Cake'].includes(p.name)), st.items.map((p) => p.name).join());
  for (const p of ps) assert.ok(p.kit.slotsUsed <= 49);
  assert.ok(ps[2].kit.extra >= ps[1].kit.extra && ps[1].kit.extra > 0);
});
test('kit presets: when Medium equals Budget it says so (the Medium button then picks the same kit)', () => {
  const pc = pcFor({ items: [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min')], level: 10 });
  const ps = P.kitPresets(pc, { have: {}, gold: null, en: { cur: 100, max: 100 }, fo: { cur: 100, max: 100 } });
  const mid = ps.find((p) => p.key === 'medium');
  assert.equal(mid.same, 'Budget kit');
});
test('kit presets: Budget uses what you own and fits your gold, Medium sits between, Best gains is biggest (19 Dec 2026)', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Heartwood Tonic', '+50 energy', 1500, '2 h', [{ name: 'Heartwood', qty: 2 }]),
    shop('Honey Cake', '+25 focus', 200, '30 min'), shop('Sugared Plums', '+50 focus', 480, '30 min', [{ name: 'Wild Honeycomb', qty: 1 }]),
    shop('Candied Figs', '+75 focus', 900, '30 min', [{ name: 'Wild Blueberries', qty: 1 }])];
  const pc = pcFor({ items, level: 20, mats: ['Heartwood', 'Wild Honeycomb', 'Wild Blueberries'], matValue: 80 });
  const ps = P.kitPresets(pc, { have: { 'Sugared Plums': 10, 'Candied Figs': 7 }, gold: 1677, en: { cur: 200, max: 200 }, fo: { cur: 400, max: 400 } });
  const [st, mid, late] = ps;
  assert.ok(st.kit.items.some((p) => p.name === 'Sugared Plums' && p.ownN > 0), 'Budget uses the plums you own');
  assert.ok(st.kit.toBuyGold <= 1677, `Budget fits your gold (${st.kit.toBuyGold})`);
  assert.ok(!st.kit.items.some((p) => p.name === 'Heartwood Tonic'), 'Budget buys nothing that needs materials');
  assert.ok(mid.kit.extra > st.kit.extra && mid.kit.extra < late.kit.extra && !mid.same, 'Medium sits between Budget and Best');
  assert.ok(late.kit.extra >= mid.kit.extra);
  assert.equal(new Set(ps.map((p) => p.kit.items.map((x) => x.name + x.n).join())).size, 3);
});

// 25 Dec 2026, ansjo's screenshot: 30/205 energy, 498/525 focus, an Elixir and 4 figs. A custom 9 tonics + 13 figs gave
// +950 against Late's +930: Late was the best from full bars, the window showed "Bars now". Best gains now follows the bars.
test('kit presets: Best gains is the biggest from the bars you start from, Medium is never Budget or Best (25 Dec 2026)', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min'),
    shop('Sugared Plums', '+50 focus', 480, '30 min', [{ name: 'Wild Honeycomb', qty: 1 }]), shop('Candied Figs', '+75 focus', 900, '30 min', [{ name: 'Wild Blueberries', qty: 1 }])];
  const pc = pcFor({ items, level: 23, mats: ['Wild Honeycomb', 'Wild Blueberries'], matValue: 40 });
  const have = { 'Dawnbreak Elixir': 1, 'Candied Figs': 4, 'Sugared Plums': 1, 'Honey Cake': 1 }, en = { cur: 30, max: 205 }, fo = { cur: 498, max: 525 };
  const units = (k, start) => P.kitAfter({ items: [...k.items.map((p) => ({ name: p.name, qty: p.n, energy: p.energy || 0, focus: p.focus || 0 })), { name: 'Dawnbreak Elixir', qty: 1 }],
    start, max: { energy: 205, focus: 525 } }).units;
  for (const from of [null, { energy: 30, focus: 498 }]) {
    const ps = P.kitPresets(pc, { have, gold: 20000, en, fo, from });
    const [bud, mid, best] = ps, start = from || {};
    // no kit that fits one cooldown trains more than Best gains (tonics take 4 slots, sweets 1)
    let top = 0;
    for (let t = 0; t <= 12; t++) for (let f = 0; f + 4 * t <= 49; f++) top = Math.max(top, units({ items: [{ name: 'T', n: t, energy: 25 }, { name: 'F', n: f, focus: 75 }] }, start));
    assert.ok(units(best.kit, start) >= top * 0.997, `Best gains ${units(best.kit, start).toFixed(1)} vs ${top.toFixed(1)} (${from ? 'bars now' : 'full bars'})`);
    assert.ok(!mid.same && !best.same, ps.map((p) => p.name + ': ' + p.kit.items.map((x) => x.n + ' ' + x.name).join(' + ')).join(' / '));
    assert.ok(bud.kit.cost <= mid.kit.cost && mid.kit.cost <= best.kit.cost && bud.kit.extra < mid.kit.extra && mid.kit.extra < best.kit.extra);
    assert.deepEqual(ps.map((p) => p.name), ['Budget kit', 'Medium cost/gain', 'Best gains>cost']);
  }
});
// 25 Dec 2026, audit against a brute-force search: focus was capped at +5,000 (49 Starfall scored like 17, the kit
// filled up with Honey Cakes)
test('Best gains reaches past +5,000 focus (25 Dec 2026)', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Heartwood Tonic', '+50 energy', 2000, '2 h', [{ name: 'Heartwood', qty: 1 }]),
    shop('Honey Cake', '+25 focus', 200, '30 min'), shop('Candied Figs', '+75 focus', 1000, '30 min', [{ name: 'Wild Honeycomb', qty: 2 }]),
    shop('Starfall Sugarwork', '+300 focus', 3600, '30 min', [{ name: 'Snowberries', qty: 2 }])];
  const pc = pcFor({ items, level: 60, mats: ['Heartwood', 'Wild Honeycomb', 'Snowberries'], matValue: 40 });
  const big = P.kitPresets(pc, { have: { 'Dawnbreak Elixir': 1 }, gold: null, en: { cur: 1000, max: 1000 }, fo: { cur: 2000, max: 2000 } }).find((p) => p.key === 'best').kit;
  assert.deepEqual(big.items.map((p) => `${p.n} ${p.name}`), ['49 Starfall Sugarwork']);
});

/* 25 Dec 2026 (ansjo's rules): tolerance has a price, Budget is the most training per gold, Medium the knee */
const tshop = (name, effect, price, cd, tol, needs = []) => ({ name, desc: `${effect}.`, price: `${price}g`, stats: [`+${cd} booster cooldown`, `+${tol} tolerance`], needs });
const BOOSTERS = [tshop('Stamina Tonic', '+25 energy', 600, '2 h', 60), tshop('Heartwood Tonic', '+50 energy', 2000, '3 h', 90),
  tshop('Honey Cake', '+25 focus', 200, '30 min', 15), tshop('Candied Figs', '+75 focus', 1000, '30 min', 30),
  tshop('Sugared Plums', '+50 focus', 480, '30 min', 25, [{ name: 'Wild Honeycomb', qty: 1 }])];
const pcWith = (level, cfg = {}, extra = {}) => S.NT.playerContext.build({
  nt_shops: { at: 1, items: Object.fromEntries(BOOSTERS.map((it, i) => [i + 1, { id: i + 1, ...it }])) },
  nt_snap: { level, bars: {} }, nt_boons: { ranks: {} }, nt_cfg: cfg, ...extra });
const bars = { en: { cur: 300, max: 300 }, fo: { cur: 600, max: 600 } };

test('tolerance costs the cleanse price per point: free below level 10, a third less at Constitution 10', () => {
  assert.equal(P.tolPointGold(9), 0);
  assert.ok(Math.abs(P.tolPointGold(10) - 63400 / 5760) < 1e-9);
  assert.ok(Math.abs(P.tolPointGold(15) - (63400 + 205700) / 2 / 5760) < 1e-9);
  assert.ok(Math.abs(P.tolPointGold(100, 10) - 2.1e6 / 8640) < 1e-9);
});
test('kit costs count tolerance unless it is turned off in Settings', () => {
  const on = P.jumpPlanner(pcWith(50), { have: {}, gold: null, ...bars });
  const off = P.jumpPlanner(pcWith(50, { tolCost: false }), { have: {}, gold: null, ...bars });
  assert.ok(on.tolGold > 100 && off.tolGold === 0);
  const k = off.biggest, tol = k.items.reduce((a, p) => a + p.n * (p.r.stats.join(' ').match(/\+(\d+) tolerance/) || [0, 0])[1], 0);
  assert.ok(tol > 0);
  // the same kit is dearer by its tolerance at the cleanse price
  const same = on.spellOf ? on.frontier().find((c) => Math.abs(c.extra - k.extra) < 1e-9) : null;
  if (same) assert.ok(same.cost > k.cost);
});
test('Budget is the most training per gold within your gold, and never a nibble', () => {
  for (const gold of [3000, 20000, 200000]) {
    const pc = pcWith(30), J = P.jumpPlanner(pc, { have: {}, gold, ...bars, sunk: true, shopOnly: true, marketMats: true });
    const ps = P.kitPresets(pc, { have: {}, gold, ...bars }), b = ps.find((p) => p.key === 'budget').kit;
    assert.ok(b.cost <= gold + 1e-6, `within ${gold}`);
    if (!J.valueBest(gold, 0.5 * J.base)) continue;   // nothing bigger than a nibble fits: the old Starter rule
    assert.ok(b.extra >= 0.5 * J.base - 1e-6, 'not a nibble');
    for (const c of J.frontier()) if (c.cost > 0 && c.cost <= gold && c.extra >= 0.5 * J.base) assert.ok(b.extra / b.cost >= c.extra / c.cost - 1e-9, `${gold}: ${c.extra}/${c.cost} beats Budget`);
  }
});
test('Budget only buys materials that really sell on the market', () => {
  const pc = pcWith(30), ps = P.kitPresets(pc, { have: {}, gold: 200000, ...bars });
  assert.ok(!ps.find((p) => p.key === 'budget').kit.items.some((p) => p.name === 'Sugared Plums'), 'no market data for Wild Honeycomb');
  // once you own the plums they're fine
  const own = P.kitPresets(pc, { have: { 'Sugared Plums': 30 }, gold: 200000, ...bars });
  assert.ok(own.find((p) => p.key === 'budget').kit.items.some((p) => p.name === 'Sugared Plums'));
});
test('Medium sits at the knee: dearer than Budget, cheaper than Best, and better per gold than Best', () => {
  const pc = pcWith(30), ps = P.kitPresets(pc, { have: {}, gold: null, ...bars });
  const [b, m, t] = ['budget', 'medium', 'best'].map((k) => ps.find((p) => p.key === k).kit);
  assert.ok(m.cost > b.cost && m.cost < t.cost, `${b.cost} < ${m.cost} < ${t.cost}`);
  assert.ok(m.extra / m.cost > t.extra / t.cost);
});
