/* "✋ Keep all": an item the player chose to keep is never offered for sale, and switching it off brings the advice back. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js']);
const I = S.NT.items;
const stone = { name: 'Fieldstone', qty: 22, category: 'Materials', tradable: true };

test('default advice sells the spare Fieldstone', () => {
  I.setKeepAll([]);
  assert.ok(I.advise(stone, {}).sell > 0);
});
test('keep all: nothing to sell, the whole stack kept, the reason first', () => {
  I.setKeepAll(I.toggleKeepAll([], 'Fieldstone', true));
  const a = I.advise(stone, {});
  assert.equal(a.sell, 0); assert.equal(a.keep, 22); assert.equal(a.mine, true);
  assert.match(a.label, /your choice/); assert.match(a.why[0], /you chose to keep all/);
});
test('switching it off restores the advice', () => {
  const list = I.toggleKeepAll(['Fieldstone', 'Rabbit Pelt'], 'Fieldstone', false);
  assert.deepStrictEqual([...list], ['Rabbit Pelt']);
  I.setKeepAll(list);
  assert.ok(I.advise(stone, {}).sell > 0);
});
