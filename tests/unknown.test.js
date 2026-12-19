/* Sell or keep: items with no known use get no advice; boss trophies are sold; Copper Kettle meals count as a use */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/items.js']);
const I = S.NT.items;

test('an item with no known use and no known source: no sell, no keep', () => {
  const a = I.advise({ name: 'Strange Glowing Pebble', qty: 7 }, {});
  assert.equal(a.tier, '?');
  assert.equal(a.sell, 0);
  assert.equal(a.unknown, true);
  assert.match(a.label, /No known use/);
});
test('boss trophies stay safe to sell', () => {
  const a = I.advise({ name: "Grimtusk's Tusk", qty: 2 }, {});
  assert.equal(a.tier, 'C');
  assert.equal(a.sell, 2);
});
test('Copper Kettle meals are a use for fish', () => {
  const uses = I.usesOf('Pond Perch');
  assert.ok(uses.some((u) => u.meal && u.use === 'Perch and Venison Pie'));
  assert.ok(['S', 'A'].includes(I.tierOf('Pond Perch').tier));
  assert.ok(I.reserveOf('Pond Perch', null, {}).keep >= 10);
});
test('meals are added even when the synced shop catalogue lacks the Kettle', () => {
  I.useCatalog({ at: 1, items: { 1: { name: 'Greater Healing Draught', shop: 'apothecary', path: 'shops/apothecary', needs: [{ name: 'Nettle Bundle', qty: 1 }], stats: [] } } });
  assert.ok(I.usesOf('Ice Char').some((u) => u.meal));
  I.useCatalog(null);
});
