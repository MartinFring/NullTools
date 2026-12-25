/* The window's sections follow the game's menu (v0.61): one home per view, page → view, and old layouts moved over */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');
const L = load(['shared/core.js', 'shared/layout.js']).NT.layout;

test('every view has exactly one section, and no section has more than 4 views', () => {
  const all = L.SECTIONS.flatMap((s) => s[4].map((v) => v[0]));
  assert.equal(new Set(all).size, all.length);
  for (const s of L.SECTIONS) assert.ok(s[4].length <= 4, s[0]);
  assert.deepEqual(plain(L.SEC_KEYS), ['now', 'goals', 'train', 'market', 'hunt', 'gather', 'items']);
  for (const k of all) assert.ok(L.WHAT[k], 'what line for ' + k);
});

test('the game page picks the view about it, the longest path first', () => {
  assert.equal(L.viewForPath('/shops/blacksmith?forge=tools'), 'upgrades');
  assert.equal(L.viewForPath('/shops/tavern'), 'items');
  assert.equal(L.viewForPath('/training-hall'), 'kits');
  assert.ok(!L.VIEW_KEYS.includes('bank'), 'the Train Planner is part of Kits');
  assert.equal(L.viewForPath('/market#x'), 'market');
  assert.equal(L.viewForPath('/marketing'), null);
  assert.equal(L.viewForPath('/wiki'), null);
  for (const v of Object.values(L.PAGE_VIEW)) assert.ok(L.VIEW_KEYS.includes(v), v);
});

test('a 0.60 layout moves over: Plan opens Kits, Log becomes Hunting, moved views go home', () => {
  const ui = { tab: 'planner', startOn: 'planner', back: 'planner', subs: { goals: 'planner' }, hiddenSec: ['log', 'goals'], hidden: ['planner', 'deeds', 's_look'],
    viewSec: { market: 'goals' }, secOrder: ['now', 'log', 'goals', 'items'], viewOrder: { log: ['stats', 'loot'], items: ['market', 'items', 'bag', 'bank'] },
    secNames: { log: 'Diary', items: 'Stuff' }, secIcons: { log: '📜' }, viewNames: { planner: 'P', bag: 'Sack' }, preset: 'hunt' };
  const m = plain(L.migrate(ui));
  assert.equal(m.tab, 'kits'); assert.equal(m.startOn, 'kits'); assert.equal(m.back, 'kits');
  assert.deepEqual(m.subs, {}); assert.deepEqual(m.viewSec, {}); assert.deepEqual(m.secOrder, []);
  assert.deepEqual(m.hiddenSec, ['hunt', 'goals']);
  assert.deepEqual(m.hidden, ['kits', 'deeds', 's_look']);
  assert.deepEqual(m.viewOrder, { hunt: ['stats', 'loot'], items: ['items', 'bag'] });
  assert.deepEqual(m.secNames, { items: 'Stuff' }); assert.deepEqual(m.secIcons, {}); assert.deepEqual(m.viewNames, { bag: 'Sack' });
  assert.equal(m.preset, 'hunt'); assert.equal(m.layoutV, 2);
});

test('moving over twice changes nothing, and a new layout is left alone', () => {
  const once = plain(L.migrate({ tab: 'planner', hiddenSec: ['log'] }));
  assert.deepEqual(plain(L.migrate(JSON.parse(JSON.stringify(once)))), once);
  const fresh = { layoutV: 2, tab: 'gains', secOrder: ['items'] };
  assert.deepEqual(plain(L.migrate(fresh)), { layoutV: 2, tab: 'gains', secOrder: ['items'] });
  assert.equal(L.migrate(null), null);
  assert.equal(plain(L.migrate({ startOn: 'nothing' })).startOn, 'last');
});
