/* Deed nudges: weekly goal rule, seen history, nudge rules, Marketplace 1,000g rule */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');
const FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js'];
const S = load(FILES);
const M = S.NT.missions;

test('weekly goal counts only when every mission is handed in', () => {
  assert.equal(M.todayCounts({ handed: 4, total: 8 }), false);
  assert.equal(M.todayCounts({ handed: 8, total: 8 }), true);
  assert.equal(M.todayCounts({ handed: 0, total: 0 }), false);
  assert.equal(M.leftToday({ handed: 5, total: 8 }), 3);
});
