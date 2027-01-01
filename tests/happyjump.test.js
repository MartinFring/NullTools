/* Happy jump audit (v0.56.0): an example player with 200 energy, 400 focus, 1 Honey Cake and a
 * Dawnbreak Elixir in the bag. Wiki: consumables (prices, cooldowns, tolerance fades 10% of the bar a day). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const { NT } = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/bosses.js', 'shared/depths.js', 'shared/nextup.js', 'shared/planner.js']);
const pl = NT.planner;
const shop = (name, effect, price, cd, tol, needs = []) => ({ name, effect, price: `${price}g`, stats: [`+${cd} booster cooldown`, `+${tol} tolerance`], needs });
const recipes = [shop('Stamina Tonic', '+25 energy', 600, '2 h', 60), shop('Honey Cake', '+25 focus', 200, '30 min', 15),
  shop('Candied Figs', '+75 focus', 1000, '30 min', 30)];
const en = { cur: 200, max: 200 }, fo = { cur: 400, max: 400 };
// tolerance at its cleanse price is left out here (cfg.tolCost): these tests are about owned items and gold, not tolerance
const input = { recipes, skills: {}, level: 21, boons: { ranks: {} }, snap: {}, tracked: {}, cfg: { tolCost: false } };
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

test('big gold amounts read as "21.8k", never "21.8kg" or "21.8k g"', () => {
  assert.equal(pl.fmtG(NT.fmtNum, 21800), '21.8k');
  assert.equal(NT.fmtGold(670400), '670.4k');
  assert.equal(NT.fmtGold(600), '600g');
  assert.equal(NT.fmtGold(1475100), '1.5m');
  assert.equal(NT.fmtGold(999000), '999.0k');
  assert.equal(pl.fmtG(NT.fmtNum, 7400), '7400g');
  const J = pl.jumpPlanner(input, { have, gold: 0, en, fo });
  const html = pl.jumpHtml(J, { esc: NT.esc, fmt: NT.fmtNum }).html + pl.jumpHtml(J, { esc: NT.esc, fmt: NT.fmtNum }).info;
  assert.doesNotMatch(html, /\dkg|\dk g/);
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

/* 20 Dec 2026: the happy jump's Biggest kit was 8 Stamina Tonics + 17 Candied Figs, but the Training calculator
 * said 10 + 9 trains ~30 more. Neither sum was wrong: with a Dawnbreak Elixir in the bag the planner counts a second
 * Train max after the Elixir (leftover focus above max is kept), and the calculator didn't. Now both count it. */
test('happy jump and Training calculator agree on the Elixir round', () => {
  const en2 = { cur: 200, max: 200 }, fo2 = { cur: 450, max: 450 };
  const inp = { ...input, boons: { ranks: { discipline: 1 } } };
  const kit = (t, f) => ({ energy: 200 + 25 * t, focus: 450 + 75 * f });
  const args = { perSession: 2.5, prog: 1, discipline: 0 };
  const run = (k, elixir) => pl.calcJump(args, { ...k, emax: 200, fmax: 450, elixir }).units;
  // with an Elixir: the planner's Biggest is 8 + 17, and the calculator agrees it trains more than 10 + 9
  const J = pl.jumpPlanner(inp, { have: { 'Dawnbreak Elixir': 1 }, gold: null, en: en2, fo: fo2 });
  assert.equal(pl.kitKey(J.biggest), 'Candied Figs:17|Stamina Tonic:8');
  assert.ok(run(kit(8, 17), true) > run(kit(10, 9), true));
  // …and the extra it shows is the planner's extra (programme ×1, so units are the planner's)
  const extra = run(kit(8, 17), true) - run({ energy: 200, focus: 450 }, true);
  assert.ok(Math.abs(extra - J.biggest.extra) < 0.01, `calculator ${extra} vs planner ${J.biggest.extra}`);
  // without an Elixir: Biggest is 10 + 9 and the calculator agrees
  const J0 = pl.jumpPlanner(inp, { have: {}, gold: null, en: en2, fo: fo2 });
  assert.equal(pl.kitKey(J0.biggest), 'Candied Figs:9|Stamina Tonic:10');
  assert.ok(run(kit(10, 9), false) > run(kit(8, 17), false));
  const extra0 = run(kit(10, 9), false) - run({ energy: 200, focus: 450 }, false);
  assert.ok(Math.abs(extra0 - J0.biggest.extra) < 0.01);
});

test('the Plan tab shows one kit at a time: the tracked one first, the switch for the others', () => {
  const J = pl.jumpPlanner(input, { have, gold: 1e6, en, fo });
  const card = (view) => pl.jumpCardHtml(J, { esc: NT.esc, fmt: NT.fmtNum, view });
  const first = card();
  assert.equal((first.html.match(/data-trkkit=/g) || []).length, 1, 'one track button');
  assert.equal(first.kit, J.cur || J.best, 'the kit the plan follows shows first');
  assert.ok(first.info.length > 0, 'the guide still sits behind (i)');
  if (J.biggest && pl.kitKey(J.biggest) !== pl.kitKey(J.best)) {
    assert.match(first.html, /data-hjview="biggest"/);
    assert.equal(card('biggest').kit, J.biggest);
  }
  assert.doesNotMatch(first.html, /\bNaN\b|\bundefined\b/);
});
