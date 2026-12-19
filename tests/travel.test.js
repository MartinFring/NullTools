/* Travel minutes with a horse and the Wayfarer Boon (wiki: travel, stables) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const B = load(['shared/core.js', 'shared/bestiary.js']).NT_BESTIARY;

test('factor learned from the map in the city: 8 min on foot shown as 6', () => {
  const f = B.travelFactor({ wildwood: 6, coast: 9, mirefen: 12 });
  assert.equal(f, 0.75);
  B.setTravel({ f }, null);
  assert.equal(B.travelMin('Whispering Wildwood'), 6);
  assert.equal(B.travelMin('Nullvald Outskirts'), 0);
});
test('no map read yet: Wayfarer rank alone (2% per rank)', () => {
  B.setTravel(null, { ranks: { wayfarer: 5 } });
  assert.equal(B.travelMin('Emberveil Wastes'), 41);   // 45 × 0.9 = 40.5
  B.setTravel(null, null);
  assert.equal(B.travelMin('Whispering Wildwood'), 8);
});
test('nonsense on the map is ignored', () => {
  assert.equal(B.travelFactor({ wildwood: 50 }), null);
  assert.equal(B.travelFactor({}), null);
});
test('"Return to Nullvald · 6 min 48s" on Whispering Wildwood gives the real factor', () => {
  const f = B.factorFromReturn('Whispering Wildwood Monsters Lv 10–32 Return to Nullvald · 6 min 48s Gather here', 'wildwood');
  assert.equal(f, 0.85);
  B.setTravel({ f }, null);
  assert.equal(B.travelLabel('Whispering Wildwood'), '6 min 48s');
  assert.equal(B.factorFromReturn('no return button here', 'wildwood'), null);
  B.setTravel(null, null);
  assert.equal(B.travelLabel('Whispering Wildwood'), '8 min');
});
