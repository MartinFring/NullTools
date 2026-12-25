/* 0.60: event copies count as the usual item, Library › Items categories, and the "New" marks (nt_seen) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, NOW, PC_FILES } = require('./load');
const S = load(PC_FILES);
const I = S.NT.items;
const pc = (record = {}) => S.NT.playerContext.build(record);
const inv = (items) => ({ nt_inventory: { at: NOW, items } });

test('event copies: "Yuletide X" is X when X is a known item, else it stays', () => {
  assert.equal(I.baseName('Yuletide Stormbrew Mead'), 'Stormbrew Mead');
  assert.equal(I.baseName('Yuletide Hydrablood Tonic'), 'Hydrablood Tonic');
  assert.equal(I.baseName('Yuletide Festival Ticket'), 'Festival Ticket');
  assert.equal(I.baseName('Yuletide Wreath'), 'Yuletide Wreath');   // not a known item: not an alias
  assert.equal(I.baseName('Stormbrew Mead'), 'Stormbrew Mead');
  assert.equal(I.isEventCopy('Yuletide Stormbrew Mead'), true);
  assert.equal(I.isEventCopy('Yuletide Wreath'), false);
});

test('what you own: an event copy also counts as the usual item (player context and planner)', () => {
  const items = [{ name: 'Stormbrew Mead', qty: 2 }, { name: 'Yuletide Stormbrew Mead', qty: 3, tradable: false }];
  assert.deepEqual(plain(I.haveOf(items)), { 'Stormbrew Mead': 5, 'Yuletide Stormbrew Mead': 3 });
  const c = pc(inv(items));
  assert.equal(c.have['Stormbrew Mead'], 5);
  assert.equal(I.ownedOf('Stormbrew Mead', c), 5);
});

test('the happy jump helper uses the bound event copy first, then the usual one', () => {
  const rows = [{ id: '1', name: 'Hydrablood Tonic', forms: { use: {} } }, { id: '2', name: 'Yuletide Hydrablood Tonic', forms: { use: {} } }, { id: '3', name: 'Hydrablood Tonic', forms: {} }];
  assert.equal(I.pickUseRow(rows, 'Hydrablood Tonic').id, '2');
  assert.equal(I.pickUseRow(rows.filter((r) => r.id !== '2'), 'Hydrablood Tonic').id, '1');
  assert.equal(I.pickUseRow([rows[2]], 'Hydrablood Tonic'), null);   // no Use form: nothing to use
});

test('bound event copies are never sell advice', () => {
  const c = pc(inv([{ name: 'Yuletide Stormbrew Mead', qty: 3, tradable: false, type: 'consumable' }]));
  const row = I.allItems(c.inv, c, { wide: true }).find((x) => x.name === 'Yuletide Stormbrew Mead');
  assert.equal(row.cat, 'special');
  assert.equal(row.core, false);   // no keep/sell advice in Library
});

test('categories: inventory type first, else where it comes from', () => {
  assert.equal(I.categoryOf('Ash Log', { type: 'resource' }), 'materials');
  assert.equal(I.categoryOf('Copper Trinket', { type: 'material' }), 'loot');
  assert.equal(I.categoryOf('Honey Cake', { type: 'consumable' }), 'consumables');
  assert.equal(I.categoryOf('Supporter Pack', { type: 'special' }), 'special');
  assert.equal(I.categoryOf('Yuletide Stormbrew Mead', { type: 'consumable' }), 'special');
  assert.equal(I.categoryOf('Ash Log'), 'materials');                // gathered (bestiary)
  assert.equal(I.categoryOf('Shark Tooth'), 'loot');                 // monster loot
  assert.equal(I.categoryOf("Grimtusk's Tusk"), 'loot');             // boss trophy
  assert.equal(I.categoryOf('Stormbrew Mead'), 'consumables');       // a shop consumable
  assert.equal(I.categoryOf('Strange Glowing Pebble'), 'other');
});

test('Library list: wide adds consumables and special items, materials keep their advice', () => {
  const items = [{ name: 'Ash Log', qty: 40, type: 'resource', category: 'Materials' }, { name: 'Honey Cake', qty: 2, type: 'consumable', category: 'Consumable' },
    { name: 'Quilted Cap', qty: 1, type: 'armor', category: 'Armour' }, { name: 'Founders Crest', qty: 1, type: 'special', category: 'Special', tradable: false }];
  const c = pc(inv(items));
  const narrow = I.allItems(c.inv, c), wide = I.allItems(c.inv, c, { wide: true });
  const by = (l, n) => l.find((x) => x.name === n);
  assert.equal(by(narrow, 'Honey Cake'), undefined);                 // the old list (used by sell advice) is unchanged
  assert.equal(by(wide, 'Honey Cake').cat, 'consumables');
  assert.equal(by(wide, 'Founders Crest').cat, 'special');
  assert.equal(by(wide, 'Quilted Cap'), undefined);                  // gear stays out
  assert.ok(by(wide, 'Stormbrew Mead'));                             // shop consumables you don't own are listed too
  const ash = by(wide, 'Ash Log');
  assert.equal(ash.core, true); assert.equal(ash.cat, 'materials');
  assert.equal(narrow.length, wide.filter((x) => x.core).length);    // every old row is still a core row
});

test('New marks: the first reading is a baseline, later items are new for 7 days', () => {
  const day = 86400e3;
  const first = I.noteSeen(null, [{ name: 'Ash Log', type: 'resource' }, { name: 'Yuletide Stormbrew Mead', type: 'consumable', tradable: false }, { name: 'Iron Sword', type: 'weapon' }], NOW);
  assert.equal(first['Ash Log'].first, 0);                           // already there: not new
  assert.equal(first['Yuletide Stormbrew Mead'].first, NOW);         // event items count as new even on the first reading
  assert.equal(first['Iron Sword'], undefined);                      // gear isn't listed
  assert.equal(first['Yuletide Stormbrew Mead'].tradable, false);
  const later = I.noteSeen(first, [{ name: 'Ash Log', type: 'resource' }, { name: 'Glimmer Shell', type: 'material', icon: 'x.png', merchant: 12 }], NOW + day);
  assert.equal(later['Glimmer Shell'].first, NOW + day);
  assert.equal(later['Glimmer Shell'].merchant, 12);
  assert.equal(I.isNew(later['Glimmer Shell'], NOW + 2 * day), true);
  assert.equal(I.isNew(later['Glimmer Shell'], NOW + 9 * day), false);
  assert.equal(I.isNew(later['Ash Log'], NOW + day), false);
  assert.equal(I.newCount(later, NOW + 2 * day), 2);
  assert.equal(I.noteSeen(later, [{ name: 'Ash Log', type: 'resource' }], NOW + day + 60e3), null);   // nothing changed: no write
});
