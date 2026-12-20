/* Happy jump audit (v0.56.0): ansjo's real numbers from 20 Dec 2026 – 200 energy, 400 focus, 1 Honey Cake and a
 * Dawnbreak Elixir in the bag. Wiki: consumables (prices, cooldowns, tolerance fades 10% of the bar a day). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const { NT } = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js']);
const pl = NT.planner;
const shop = (name, effect, price, cd, tol, needs = []) => ({ name, effect, price: `${price}g`, stats: [`+${cd} booster cooldown`, `+${tol} tolerance`], needs });
const recipes = [shop('Stamina Tonic', '+25 energy', 600, '2 h', 60), shop('Honey Cake', '+25 focus', 200, '30 min', 15),
  shop('Candied Figs', '+75 focus', 1000, '30 min', 30)];
const en = { cur: 200, max: 200 }, fo = { cur: 400, max: 400 };
const input = { recipes, skills: {}, level: 21, boons: { ranks: {} }, snap: {}, tracked: {} };
const have = { 'Honey Cake': 1, 'Dawnbreak Elixir': 1 };

test('the kit uses the sweets you own before telling you to buy more', () => {
  const J = pl.jumpPlanner(input, { have, gold: 0, en, fo });
  const cake = J.best.items.find((p) => p.name === 'Honey Cake');
  assert.ok(cake, 'kit has Honey Cakes');
  assert.equal(cake.ownN, 1, 'the owned cake is part of the kit');
  const shouldBuy = J.best.items.reduce((a, p) => a + (p.n - p.ownN) * NT.items.goldOf(p.r.price), 0);
  assert.equal(J.best.toBuyGold, shouldBuy);
});

test('today\'s training uses your own sweets first too', () => {
  const T = pl.trainingPlan({ ...input, bankReserved: {} }, { have: { 'Honey Cake': 4 }, gold: 10000, en: { cur: 200, max: 200 }, fo });
  for (const o of T.now.opts) {
    const bought = o.picks.filter((p) => !p.own && p.name === 'Honey Cake').reduce((a, p) => a + p.n, 0);
    const owned = o.picks.filter((p) => p.own && p.name === 'Honey Cake').reduce((a, p) => a + p.n, 0);
    if (bought) assert.equal(owned, 4, `buys ${bought} cakes while owning 4 unused`);
  }
});

test('both kits can be followed: the one on your tracking list becomes the plan', () => {
  const J0 = pl.jumpPlanner(input, { have, gold: 0, en, fo });
  assert.ok(J0.biggest && J0.biggest.extra > J0.best.extra);
  assert.equal(J0.follow, 'best');
  const tracked = {};
  for (const p of J0.biggest.items) tracked[p.name] = { name: p.name, qty: p.n };
  const J1 = pl.jumpPlanner({ ...input, tracked }, { have, gold: 0, en, fo });
  assert.equal(J1.follow, 'biggest');
  assert.equal(pl.kitKey(J1.cur), pl.kitKey(J1.biggest));
  const html = pl.jumpHtml(J1, { esc: NT.esc, fmt: NT.fmtNum }).html;
  assert.equal((html.match(/data-trkkit=/g) || []).length, 2, 'a track button on both kits');
});

test('gains are labelled as sessions at ×1, not as extra sessions', () => {
  const J = pl.jumpPlanner(input, { have, gold: 0, en, fo });
  const html = pl.jumpHtml(J, { esc: NT.esc, fmt: NT.fmtNum }).html;
  assert.doesNotMatch(html, /extra sessions/);
  assert.match(html, /sessions at ×1/);
});

test('big gold amounts read as "21.8k g", never "21.8kg"', () => {
  assert.equal(pl.fmtG(NT.fmtNum, 21800), '21.8k g');
  assert.equal(pl.fmtG(NT.fmtNum, 7400), '7400g');
  const J = pl.jumpPlanner(input, { have, gold: 0, en, fo });
  const html = pl.jumpHtml(J, { esc: NT.esc, fmt: NT.fmtNum }).html + pl.jumpHtml(J, { esc: NT.esc, fmt: NT.fmtNum }).info;
  assert.doesNotMatch(html, /\dkg/);
});

test('tolerance fades 576 a day: how many daily jumps before boosters stop', () => {
  assert.equal(pl.jumpsBeforeLimit(500), Infinity);        // fades faster than it builds
  assert.equal(pl.jumpsBeforeLimit(576), Infinity);
  // 720 a day: +144 net, the 37th jump would pass 5,760
  const n = pl.jumpsBeforeLimit(720);
  let t = 0, k = 0; while (t + 720 <= 5760) { t += 720; k++; t = Math.max(0, t - 576); }
  assert.equal(n, k);
  assert.ok(n > 8, 'more than the old "jumps from zero" (5760 / 720 = 8)');
  assert.equal(pl.jumpsBeforeLimit(6000), 0);
});
