/* My market quick undercut (NT.undercutFor): fill in just under a cheaper ask, never under what merchants pay. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, NOW, PC_FILES } = require('./load');

const NT = load(PC_FILES).NT;
// a Player context from a storage record with these settings (default: no Haggler, 20% deals, 1g step)
const cfg = (o = {}) => NT.playerContext.build({ nt_cfg: o });

test('one gold under the cheaper ask', () => {
  const u = NT.undercutFor(2945, 2962, { shop: 3000 }, cfg());
  assert.equal(u.price, 2944);
  assert.equal(u.ok, true);
  assert.equal(u.net, Math.floor(2944 * 0.95));
});

test('the step setting is used', () => {
  assert.equal(NT.undercutFor(1995, 2000, { shop: 1500 }, cfg({ undercutStep: 5 })).price, 1990);
});

test('nothing to do when you are already cheaper', () => {
  assert.equal(NT.undercutFor(2945, 2944, { shop: 3000 }, cfg()), null);
  assert.equal(NT.undercutFor(2945, '2,900', { shop: 3000 }, cfg()), null);
});

test('a tie is undercut too', () => {
  assert.equal(NT.undercutFor(500, 500, { shop: 600 }, cfg()).price, 499);
});

test('never under what merchants pay after tax', () => {
  // merchants pay 20% of 1,000 = 200g; 205g × 0.95 = 194g < 200g
  const u = NT.undercutFor(206, 300, { shop: 1000 }, cfg());
  assert.equal(u.price, 205);
  assert.equal(u.ok, false);
  assert.equal(u.floor, 211);   // 211 × 0.95 = 200.45 → 200g
  assert.equal(NT.undercutFor(212, 300, { shop: 1000 }, cfg()).ok, true);
});

test('Haggler 10 means no tax, so the floor is the merchant price', () => {
  assert.equal(NT.undercutFor(201, 300, { shop: 1000 }, cfg({ haggler: 10 })).ok, true);
  assert.equal(NT.undercutFor(200, 300, { shop: 1000 }, cfg({ haggler: 10 })).ok, false);
});

test('a dump far under real sales is flagged, not blocked', () => {
  const sales = Array.from({ length: 30 }, (_, i) => ({ ts: NOW - (1 + i * 5) * 3600e3, qty: 3, price: 1000 }));
  const u = NT.undercutFor(600, 1000, { shop: 500, sales }, cfg());
  assert.equal(u.ok, true);
  assert.equal(u.low, true);
  assert.equal(NT.undercutFor(990, 1000, { shop: 500, sales }, cfg()).low, false);
});

test('no ask, no button', () => {
  assert.equal(NT.undercutFor(null, 100, {}, cfg()), null);
  assert.equal(NT.undercutFor(0, 100, {}, cfg()), null);
});
