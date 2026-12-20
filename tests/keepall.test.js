/* "✋ Keep all": an item the player chose to keep is never offered for sale, and switching it off brings the advice back. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, PC_FILES } = require('./load');
const S = load(PC_FILES);
const I = S.NT.items;
const stone = { name: 'Fieldstone', qty: 22, category: 'Materials', tradable: true };
// a Player context from a storage record with this keep-all list (nt_keepall)
const withKeepAll = (list) => S.NT.playerContext.build({ nt_keepall: list });

test('default advice sells the spare Fieldstone', () => {
  assert.ok(I.advise(stone, withKeepAll([])).sell > 0);
});
test('keep all: nothing to sell, the whole stack kept, the reason first', () => {
  const a = I.advise(stone, withKeepAll(I.toggleKeepAll([], 'Fieldstone', true)));
  assert.equal(a.sell, 0); assert.equal(a.keep, 22); assert.equal(a.mine, true);
  assert.match(a.label, /your choice/); assert.match(a.why[0], /you chose to keep all/);
});
test('switching it off restores the advice', () => {
  const list = I.toggleKeepAll(['Fieldstone', 'Rabbit Pelt'], 'Fieldstone', false);
  assert.deepStrictEqual([...list], ['Rabbit Pelt']);
  assert.ok(I.advise(stone, withKeepAll(list)).sell > 0);
});
