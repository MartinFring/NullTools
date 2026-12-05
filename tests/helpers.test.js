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
