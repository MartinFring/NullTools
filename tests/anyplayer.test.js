/* NullTools is public: the advice has to hold for every kind of player, from the first minute to the top level,
 * supporter or not, and also when only a few game pages have been read. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, NOW, PC_FILES } = require('./load');
const S = load([...PC_FILES, 'shared/home.js', 'shared/goals.js']);
const NT = S.NT, P = NT.planner, B = S.NT_BESTIARY;
const t = Math.floor(NOW / 1000);
const shop = (id, name, desc, price, cd, tol, needs = []) => ({ id, name, desc, price: `${price}g`, stats: [`+${cd} booster cooldown`, `+${tol} tolerance`], needs, path: 'shops/apothecary' });
const SHOPS = { at: NOW, items: { 1: shop(1, 'Stamina Tonic', '+25 energy.', 600, '2 h', 60), 2: shop(2, 'Honey Cake', '+25 focus.', 200, '30 min', 15), 3: shop(3, 'Candied Figs', '+75 focus.', 1000, '30 min', 30, [{ name: 'Wild Honeycomb', qty: 2 }]) } };
const bars = (e, c, f, every) => ({ energy: { cur: e, max: e, per: 5, every, next: t + 60 }, courage: { cur: c, max: c, per: 1, every: 300, next: t + 60 },
  focus: { cur: f, max: f, per: 5, every: 300, next: t + 60 }, health: { cur: 80, max: 100, per: 10, every: 300, next: t + 60 } });
const cards = (level) => Object.fromEntries(Object.values(B.MONSTERS).filter((m) => !m.boss && m.level <= level + 8).map((m) => [m.name, { lvl: m.level, courage: 4, win: m.level <= level ? 0.9 : 0.4, gMin: 10 * m.level, gMax: 20 * m.level, xp: 2 * m.level }]));
const player = ({ level, e, c, f, every, prog, focus = f, gold, bank, boons = {}, gain }) => ({
  nt_snap: { level, xp: { cur: 1, max: 100 }, bars: bars(e, c, f, every), cds: {} }, nt_gold: { g: gold, at: NOW }, nt_bankgold: { g: bank, at: NOW }, nt_shops: SHOPS,
  nt_boons: { ranks: boons }, nt_train: { at: NOW, prog, focus, focusMult: NT.focusMult(focus), stats: {} }, nt_cal: gain ? { gain, focus, prog, at: NOW } : null,
  nt_monsters: cards(level), nt_fights: {}, nt_inventory: { items: [] } });
const max10 = Object.fromEntries(['discipline', 'ironstomach', 'constitution', 'haggler', 'luck', 'wayfarer', 'energy', 'focus'].map((k) => [k, 10]));
const PLAYERS = {
  'just installed, nothing read': {},
  'only the top bar read': { nt_snap: { level: 1, bars: bars(100, 50, 100, 900) } },
  'level 1, no gold': player({ level: 1, e: 100, c: 50, f: 100, every: 900, prog: 1, gold: 0, bank: 0, gain: 1.4 }),
  'level 1, no focus left': player({ level: 1, e: 100, c: 50, f: 100, focus: 0, every: 900, prog: 1, gold: 50, bank: 0, gain: 1.01 }),
  'level 45, no supporter, never trained with NullTools': player({ level: 45, e: 150, c: 75, f: 250, every: 900, prog: 2.1, gold: 9000, bank: 1e5 }),
  'level 100 supporter with every Boon and the last programme': player({ level: 100, e: 300, c: 150, f: 5000, every: 600, prog: 10, gold: 1e6, bank: 3e8, boons: max10, gain: 63 }),
};
const esc = (s) => String(s), fmt = (n) => { assert.ok(n == null || typeof n === 'string' || Number.isFinite(n), `not a number: ${n}`); return String(n); };
for (const [who, record] of Object.entries(PLAYERS)) test(`the plan works for: ${who}`, () => {
  const pc = NT.playerContext.build(record), plan = P.plan(pc);
  const text = plan.recs.map((r) => `${r.title} ${r.why}`).join('\n')
    + JSON.stringify(plan.jump ? P.jumpHtml(plan.jump, { esc, fmt }) : '') + JSON.stringify(plan.train ? P.trainHtml(plan.train, { esc, fmt, href: '#' }) : '');
  assert.doesNotMatch(text, /\bNaN\b|\bundefined\b|\bInfinity\b/);
  const F = pc.snap?.bars?.focus?.max, E = pc.snap?.bars?.energy;
  if (E) {
    const G = NT.goals.statOptions({ maxFocus: F, prog: pc.train?.prog || 1, energyMax: E.max, energyDay: NT.barPerDay(E), gold: pc.funds });
    assert.ok(Number.isFinite(G.base) && G.base > 0);
  }
});
test('a session is worked out from the player, whatever their level, focus, programme and Discipline', () => {
  for (const [focus, prog, discipline, gain] of [[0, 1, 0, 1.01], [100, 1.25, 3, 2], [5000, 10, 10, 63]]) {
    const base = NT.calBase({ focus, prog, gain }, discipline);
    assert.ok(Math.abs(P.calcTraining({ energy: 5, focus, prog, discipline, base }).rows[0].stats - gain) < 1e-9);
  }
});
test('different bonuses per stat: the gain is their average', () => {
  const page = (mults) => NT.parseTraining(`<div class="gym-meta"><b class="focus-mult">×1.35</b><b>1×</b><span>gains</span></div><i data-train-est="{&quot;m&quot;:[0,2]}"></i>${mults.map((m) => `<i data-train-mult="${m}"></i>`).join('')}`);
  assert.equal(page([1, 1, 1.2, 1.2]).gain, 2.2);
  assert.equal(page([]).gain, 2);
});
