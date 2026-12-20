/* Travel minutes with a horse and the Wayfarer Boon (wiki: travel, stables) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, PC_FILES } = require('./load');
const S = load(PC_FILES);
const B = S.NT_BESTIARY;
// a Player context from a storage record: the map factor (nt_travel) and the synced Boons page (nt_boons)
const pc = (travel, boons) => S.NT.playerContext.build({ nt_travel: travel, nt_boons: boons });

test('factor learned from the map in the city: 8 min on foot shown as 6', () => {
  const f = B.travelFactor({ wildwood: 6, coast: 9, mirefen: 12 });
  assert.equal(f, 0.75);
  assert.equal(B.travelMin('Whispering Wildwood', pc({ f }, null)), 6);
  assert.equal(B.travelMin('Nullvald Outskirts', pc({ f }, null)), 0);
});
test('no map read yet: Wayfarer rank alone (2% per rank)', () => {
  assert.equal(B.travelMin('Emberveil Wastes', pc(null, { ranks: { wayfarer: 5 } })), 41);   // 45 × 0.9 = 40.5
  assert.equal(B.travelMin('Whispering Wildwood', pc(null, null)), 8);
});
test('nonsense on the map is ignored', () => {
  assert.equal(B.travelFactor({ wildwood: 50 }), null);
  assert.equal(B.travelFactor({}), null);
});
test('"Return to Nullvald · 6 min 48s" on Whispering Wildwood gives the real factor', () => {
  const f = B.factorFromReturn('Whispering Wildwood Monsters Lv 10–32 Return to Nullvald · 6 min 48s Gather here', 'wildwood');
  assert.equal(f, 0.85);
  assert.equal(B.travelLabel('Whispering Wildwood', pc({ f }, null)), '6 min 48s');
  assert.equal(B.factorFromReturn('no return button here', 'wildwood'), null);
  assert.equal(B.travelLabel('Whispering Wildwood', pc(null, null)), '8 min');
});
