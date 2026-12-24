/* Gold per hour counts hunting time only: a night between two hunts must not water it down (Log › Fights showed that until 0.56.3). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, NOW } = require('./load.js');

test('gold per hour ignores the hours between sessions', () => {
  const { NT } = load(['shared/core.js', 'tierlist/stats.js']);
  const fights = {};
  // two sessions of 31 fights a minute apart, 12 hours between them, 10g a fight
  for (const start of [NOW - 13 * 3600e3, NOW - 3600e3]) for (let i = 0; i <= 30; i++) fights[start + i] = { id: start + i, monster: 'Wasp', won: true, gold: 10, xp: 1, items: [{ name: 'Wasp Stinger', n: 1 }], ts: start + i * 60000 };
  const t = NT.stats.compute(fights, { range: 'all', now: NOW }).tot;
  assert.equal(Math.round(t.goldH), 600);
});
