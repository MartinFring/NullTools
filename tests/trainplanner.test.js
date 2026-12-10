/* Train Planner: what a kit leaves you with, and when a jump can start (wiki: meters, consumables, training-hall) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js']);
const P = S.NT.planner;
const max = { energy: 100, courage: 50, focus: 100 };

test('boosterOf reads the shop effect', () => {
  assert.deepEqual({ ...P.boosterOf('+25 energy') }, { k: 'energy', n: 25 });
  assert.deepEqual({ ...P.boosterOf('+1,500 focus') }, { k: 'focus', n: 1500 });
  assert.equal(P.boosterOf('+40 health'), null);
});
test('tonics, ales and sweets add to the right bars, with the wiki caps', () => {
  const R = P.kitAfter({ max, start: { energy: 100, courage: 50, focus: 100 }, items: [
    { name: 'Stamina Tonic', qty: 8, energy: 25 }, { name: 'Liquid Courage', qty: 12, courage: 5 }, { name: 'Sugared Plums', qty: 13, focus: 50 }] });
  assert.equal(R.after.energy, 300);
  assert.equal(R.after.courage, 100);            // 50 + 60, capped at twice the max
  assert.equal(R.lost.courage, 10);
  assert.equal(R.after.focus, 750);              // sweets have no cap
  assert.equal(R.round1.sessions, 60);
  assert.equal(R.round2, null);
  assert.ok(R.vsNormal > 3);
});
test('energy stops at 1,000', () => {
  const R = P.kitAfter({ max, start: { energy: 100 }, items: [{ name: 'Phoenixfire Tonic', qty: 12, energy: 150 }] });
  assert.equal(R.after.energy, 1000); assert.equal(R.lost.energy, 900); assert.equal(R.round1.sessions, 200);
});
test('the Dawnbreak Elixir gives a second Train max and keeps extra focus', () => {
  const R = P.kitAfter({ max, items: [{ name: 'Honey Cake', qty: 40, focus: 25 }, { name: 'Dawnbreak Elixir', qty: 1 }] });
  assert.equal(R.after.focus, 1100);
  assert.equal(R.round1.sessions, 20);
  assert.equal(R.round2.sessions, 20);
  assert.equal(R.round2.focus, 1100 - 20 * 2.5);
  assert.equal(R.sessions, 40);
});
test('stats when the training calculator is calibrated', () => {
  const R = P.kitAfter({ max, items: [{ name: 'Stamina Tonic', qty: 4, energy: 25 }], prog: 1.25, statPer: 10 * 1.25 });
  assert.ok(R.stats > 0);
  const plain = P.calcTraining({ energy: 200, focus: 100, prog: 1.25 });
  assert.equal(R.stats, Math.round(plain.units * 10));
});
test('ready time waits for full bars and booster cooldown room, then the next quarter hour', () => {
  const now = 1796479200;   // 14:00 UTC
  assert.equal(P.jumpReadyAt({ now }).ready, true);
  const r = P.jumpReadyAt({ now, energyFullAt: now + 600, cdLeftMin: 0, kitMin: 600 });
  assert.equal(r.ready, false); assert.deepEqual([...r.waitFor], ['energy']); assert.equal(r.startAt, now + 900);
  // 20 h of cooldown left and a kit of 8 h (minus the last item): wait 4 h
  const c = P.jumpReadyAt({ now, cdLeftMin: 1200, kitMin: 480 });
  assert.deepEqual([...c.waitFor], ['cooldown']); assert.equal(c.at, now + 240 * 60);
});
test('a kit bigger than one booster cooldown never fits', () => {
  const r = P.jumpReadyAt({ now: 1796479200, kitMin: 1530 });
  assert.equal(r.fits, false); assert.equal(r.ready, false);
});
