/* Small hand-written checks for the helpers the page parsers lean on, and edge cases worth naming. */
'use strict';
process.env.TZ = 'UTC';

const test = require('node:test');
const assert = require('node:assert/strict');
const { load, plain, NOW } = require('./load');
const { NT } = load();

test('parseGold reads g, k and m amounts', () => {
  assert.equal(NT.parseGold('1,234g'), 1234);
  assert.equal(NT.parseGold('10.6k'), 10600);
  assert.equal(NT.parseGold('2.5m'), 2500000);
  assert.equal(NT.parseGold('1.2K'), 1200);
  assert.equal(NT.parseGold('179g'), 179);
  assert.equal(NT.parseGold(null), null);
  assert.equal(NT.parseGold('none'), null);
});

test('parseGoldOnHand', () => {
  assert.equal(NT.parseGoldOnHand('<p>You have <b>3,457g on hand</b></p>'), 3457);
  assert.equal(NT.parseGoldOnHand('<p>nothing here</p>'), null);
});

test('stripTags decodes entities and collapses space', () => {
  assert.equal(NT.stripTags('<b>Bob&#39;s</b>\n  &quot;Ale&quot; &amp; <i>more</i>'), 'Bob\'s "Ale" & more');
});

test('parseSnapshot: a page without meters is a logged-out page', () => {
  const s = NT.parseSnapshot('<html><body>Log in</body></html>');
  assert.equal(s.loggedIn, false);
  assert.deepEqual(plain(s.bars), {});
  assert.equal(s.at, NOW);
});

test('parseSnapshot: hidden badge counts as 0', () => {
  const s = NT.parseSnapshot('<a data-bar="energy" data-cur="1" data-max="2">x</a><span class="badge" data-badge="events" hidden>4</span>');
  assert.equal(s.badges.events, 0);
});

test('parseTraining and parseBoons return null on the wrong page', () => {
  assert.equal(NT.parseTraining('<main>Inventory</main>'), null);
  assert.equal(NT.parseBoons('<main>Inventory</main>'), null);
  assert.equal(NT.parseGathering('<main>Inventory</main>'), null);
});

test('mergeMarketView keeps older history days', () => {
  const old = { hist: [[1, 10, 9, 11, 2], [2, 12, 10, 13, 1]] };
  const v = { hist: [[2, 20, 20, 20, 5], [3, 30, 30, 30, 1]], cheapest: 5 };
  const m = NT.mergeMarketView(old, v);
  assert.deepEqual(plain(m.hist.map((x) => x[0])), [1, 2, 3]);
  assert.equal(m.hist[1][1], 20);
  assert.equal(m.cheapest, 5);
});

test('happy jump: booster slots and the Dawnbreak Elixir', () => {
  const { NT: P } = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/bosses.js', 'shared/depths.js', 'shared/nextup.js', 'shared/planner.js']);
  const pl = P.planner;
  // seen in game: 49 Honey Cakes (30 min each) fit from an empty 24 h booster cooldown
  assert.equal(pl.slotsFor(0), 49);
  assert.equal(pl.slotsFor(10), 69);
  const shop = (name, effect, price, cd) => ({ name, effect, price: `${price}g`, stats: [`+${cd} booster cooldown`], needs: [] });
  const recipes = [shop('Stamina Tonic', '+25 energy', 600, '2 h'), shop('Honey Cake', '+25 focus', 200, '30 min')];
  const en = { cur: 180, max: 180 }, fo = { cur: 300, max: 300 };
  const input = { recipes, skills: {}, level: 9, boons: { ranks: {} }, snap: {} };
  const without = pl.jumpPlanner(input, { have: { 'Stamina Tonic': 40, 'Honey Cake': 60 }, gold: 0, en, fo });
  const withEl = pl.jumpPlanner(input, { have: { 'Stamina Tonic': 40, 'Honey Cake': 60, 'Dawnbreak Elixir': 1 }, gold: 0, en, fo });
  const sweets = (J) => J.best.picks.reduce((a, p) => a + p.n, 0);
  assert.ok(withEl.best.slotsUsed <= 49);
  // the Elixir keeps over-max focus, so with one the kit leans more on sweets
  assert.ok(sweets(withEl) > sweets(without), `${sweets(withEl)} > ${sweets(without)}`);
  assert.ok(withEl.best.elixirFocus >= 300);
  assert.equal(without.best.elixirFocus, null);
});

test('decode unescapes once (code scanning: double unescaping)', () => {
  assert.equal(NT.decode('Fish &amp; Chips'), 'Fish & Chips');
  assert.equal(NT.decode('&amp;lt;b&amp;gt;'), '&lt;b&gt;');
  assert.equal(NT.decode('a &lt; b'), 'a < b');
});

test('textOf gives plain text and never leaves a tag behind', () => {
  assert.equal(NT.textOf('Train <b>Strength</b> <small>(3 left)</small>'), 'Train Strength (3 left)');
  assert.ok(!/[<>]/.test(NT.textOf('<scr<script>ipt>alert(1)</script>')));
  assert.equal(NT.textOf(null), '');
});
