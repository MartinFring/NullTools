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
test('stats when the training calculator is calibrated', () => {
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
test('kit presets: Starter uses shop-gold items only, Late is the biggest, all fit one cooldown', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min'),
    shop('Sugared Plums', '+50 focus', 480, '30 min', [{ name: 'Wild Honeycomb', qty: 1 }]), shop('Starfall Sugarwork', '+300 focus', 3600, '30 min', [{ name: 'Snowberries', qty: 2 }])];
  const pc = pcFor({ items, level: 30, mats: ['Wild Honeycomb', 'Snowberries'], matValue: 20 });
  const opts = { have: {}, gold: null, en: { cur: 150, max: 150 }, fo: { cur: 500, max: 500 } };
  const ps = P.kitPresets(pc, opts);
  assert.deepEqual(ps.map((p) => p.key), ['starter', 'mid', 'late']);
  const st = ps[0].kit;
  assert.ok(st.items.every((p) => ['Stamina Tonic', 'Honey Cake'].includes(p.name)), st.items.map((p) => p.name).join());
  for (const p of ps) assert.ok(p.kit.slotsUsed <= 49);
  assert.ok(ps[2].kit.extra >= ps[1].kit.extra && ps[1].kit.extra > 0);
});
test('kit presets: when Mid equals Starter it says so (the Mid button then picks the same kit)', () => {
  const pc = pcFor({ items: [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min')], level: 10 });
  const ps = P.kitPresets(pc, { have: {}, gold: null, en: { cur: 100, max: 100 }, fo: { cur: 100, max: 100 } });
  const mid = ps.find((p) => p.key === 'mid');
  assert.equal(mid.same, 'Starter kit');
});
test('kit presets: Starter uses what you own and fits your gold, Mid steps up, Late is biggest (ansjo, 19 Dec 2026)', () => {
  const items = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Heartwood Tonic', '+50 energy', 1500, '2 h', [{ name: 'Heartwood', qty: 2 }]),
    shop('Honey Cake', '+25 focus', 200, '30 min'), shop('Sugared Plums', '+50 focus', 480, '30 min', [{ name: 'Wild Honeycomb', qty: 1 }]),
    shop('Candied Figs', '+75 focus', 900, '30 min', [{ name: 'Wild Blueberries', qty: 1 }])];
  const pc = pcFor({ items, level: 20, mats: ['Heartwood', 'Wild Honeycomb', 'Wild Blueberries'], matValue: 80 });
  const ps = P.kitPresets(pc, { have: { 'Sugared Plums': 10, 'Candied Figs': 7 }, gold: 1677, en: { cur: 200, max: 200 }, fo: { cur: 400, max: 400 } });
  const [st, mid, late] = ps;
  assert.ok(st.kit.items.some((p) => p.name === 'Sugared Plums' && p.ownN > 0), 'Starter uses the plums you own');
  assert.ok(st.kit.toBuyGold <= 1677, `Starter fits your gold (${st.kit.toBuyGold})`);
  assert.ok(!st.kit.items.some((p) => p.name === 'Heartwood Tonic'), 'Starter buys nothing that needs materials');
  assert.ok(mid.kit.extra >= st.kit.extra * 1.25 && !mid.same, 'Mid is a real step up');
  assert.ok(late.kit.extra >= mid.kit.extra);
  assert.equal(new Set(ps.map((p) => p.kit.items.map((x) => x.name + x.n).join())).size, 3);
});
