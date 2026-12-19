/* Player API helpers: key handling and the daily-section reader (shape not seen yet, so both common shapes) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const A = load(['shared/core.js', 'shared/api.js']).NT.api;

test('the key is stored apart from nt_ data and stripped from page loads', () => {
  assert.ok(!A.KEY.startsWith('nt_'));               // backup/restore only handle nt_ keys
  const all = { nt_cfg: {}, [A.KEY]: 'secret-key-1234' };
  A.strip(all);
  assert.ok(!(A.KEY in all));
  assert.ok('nt_cfg' in all);
});
test('key check and mask', () => {
  assert.equal(A.validKey('abc'), false);
  assert.equal(A.validKey('has space in it'), false);
  assert.equal(A.validKey('nv_9f3a1b2c3d4e5f60'), true);
  assert.equal(A.mask('nv_9f3a1b2c3d4e5f60'), '••••••••5f60');
});
test('daily sections: array of days or object keyed by date', () => {
  const a = A.daysOf({ updated: '2026-12-19 10:00', days: [{ date: '2026-12-13', xp: 100, level: 20 }, { date: '2026-12-12', xp: 50, level: 19 }] });
  assert.deepEqual(a.map((d) => d.date), ['2026-12-12', '2026-12-13']);
  const s = A.sumDays(a);
  assert.equal(s.xp, 150);
  assert.equal(s.level, 20);                          // levels are not summed: the last day counts
  const b = A.daysOf({ days: { '2026-12-14': { earned: { hunting: 300, merchants: 20 } }, '2026-12-15': { earned: { hunting: 100 } } } });
  assert.equal(A.sumDays(b)['earned.hunting'], 400);
  assert.equal(A.label('earned.hunting'), 'Earned › hunting');
});
test('range never asks for more than the given days', () => {
  const r = A.range(7, Date.UTC(2026, 11, 19, 12));
  assert.deepEqual({ ...r }, { from: '2026-12-13', to: '2026-12-19' });
});
test('real shape: level_reached and end_of_day keep the last day, flows are summed', () => {
  const days = A.daysOf({ days: [
    { date: '2026-12-13', xp: 9000, level_reached: 18, strength: { gain: 3000, energy: 2000, end_of_day: 5000 } },
    { date: '2026-12-14', xp: 6000, level_reached: 19, strength: { gain: 1500, energy: 1000, end_of_day: 6500 } },
    { date: '2026-12-15', xp: 4100, level_reached: 20, strength: { gain: 1600, energy: 1055, end_of_day: 8100 } }] });
  const s = A.sumDays(days);
  assert.equal(s.level_reached, 20);                 // not 57
  assert.equal(s['strength.end_of_day'], 8100);      // not 19,600
  assert.equal(s['strength.gain'], 6100);
  assert.equal(s.xp, 19100);
  assert.ok(A.isLast('strength.end_of_day') && !A.isLast('strength.gain'));
});
