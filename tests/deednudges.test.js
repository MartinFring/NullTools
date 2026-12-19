/* Deed nudges: weekly goal rule, seen history, nudge rules, Marketplace 1,000g rule */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');
const FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/deednudges.js'];
const S = load(FILES);
const M = S.NT.missions;
const D = S.NT.deedNudges || {};

test('weekly goal counts only when every mission is handed in', () => {
  assert.equal(M.todayCounts({ handed: 4, total: 8 }), false);
  assert.equal(M.todayCounts({ handed: 8, total: 8 }), true);
  assert.equal(M.todayCounts({ handed: 0, total: 0 }), false);
  assert.equal(M.leftToday({ handed: 5, total: 8 }), 3);
});

test('supply kinds', () => {
  assert.equal(D.supplyKind('Greater Healing Draught'), 'draught');
  assert.equal(D.supplyKind('Healing Salve'), 'salve');
  assert.equal(D.supplyKind('Yuletide Stormbrew Mead'), 'ale');
  assert.equal(D.supplyKind('Stamina Tonic'), 'tonic');
  assert.equal(D.supplyKind('Candied Figs'), 'sweet');
  assert.equal(D.supplyKind('Dawnbreak Elixir'), null);
});
test('API back-fill (real answer shape)', () => {
  const hunting = { ok: true, data: { '2026-12-18': { gold: 1, slain: { 'Barkskin Troll': 18, 'Hungry Wolf': 2, 'Stocking Thief': 3 }, bosses: { 'The Thornmother': 1 } } } };
  const consumables = { ok: true, data: { '2026-12-19': { 'Healing Salve': 2, 'Liquid Courage': 6 } } };
  const s = plain(D.addApi(D.emptySeen(), { hunting, consumables }));
  assert.deepEqual(Object.keys(s.grounds).sort(), ['Nullvald Outskirts', 'Whispering Wildwood']);
  assert.ok(s.bosses['The Thornmother']);
  assert.deepEqual(Object.keys(s.kinds).sort(), ['ale', 'salve']);
});
test('bad API answers are ignored', () => {
  assert.deepEqual(plain(D.addApi(D.emptySeen(), { hunting: { ok: false, error: 'bad_key' }, consumables: null })), plain(D.emptySeen()));
});
test('fight log adds won grounds and bosses', () => {
  const s = plain(D.addFights(D.emptySeen(), [{ monster: 'Field Rat', won: true }, { monster: 'Grimtusk the Boar King', won: true }, { monster: 'Grey Wolf', won: false }]));
  assert.deepEqual(Object.keys(s.grounds), ['Nullvald Outskirts']);
  assert.deepEqual(Object.keys(s.bosses), ['Grimtusk the Boar King']);
});
test('done deeds are remembered', () => {
  const s = plain(D.addDeeds(D.emptySeen(), { a: { id: 'a', done: true }, b: { id: 'b', done: false } }));
  assert.deepEqual(s.everDone, { a: 1 });
});
