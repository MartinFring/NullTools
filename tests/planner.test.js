/* Planner: "move on" to the next hunting ground only when you can beat what's left */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js']);
const P = S.NT.planner;
const OUT = ['Field Rat', 'Stray Dog', 'Feral Boar', 'Hungry Wolf', 'Living Scarecrow', 'Drainage Slime', 'Old Mill Spider', 'Bandit Captain', 'Goblin Raid Leader'];
const card = (win) => ({ courage: 4, win, gMin: 200, gMax: 400, xp: 17 });
const zone = (monsters) => P.plan({ snap: { level: 10, bars: {} }, monsters, fights: {}, inv: { items: [] }, valueOf: () => 0 }).recs.find((r) => r.icon === '🧭');

test('two hard monsters left: Coming up, not Move on', () => {
  const m = Object.fromEntries(OUT.map((n) => [n, card(0.95)])); m['Bandit Captain'] = card(0.69); m['Goblin Raid Leader'] = card(0.07);
  const r = zone(m);
  assert.equal(r.tag, 'Coming up');
  assert.match(r.why, /Goblin Raid Leader \(~7% win\)/);
});
test('everything easy: Move on', () => {
  const r = zone(Object.fromEntries(OUT.map((n) => [n, card(0.92)])));
  assert.match(r.title, /^Move on to Whispering Wildwood/);
});
test('too few monsters seen: not sure yet', () => {
  const r = zone({ 'Field Rat': card(0.99) });
  assert.equal(r.tag, 'Coming up'); assert.match(r.why, /Not sure yet/);
});
test('hunt suggestions say where the monster lives and link to that place', () => {
  const m = Object.fromEntries(OUT.map((n) => [n, card(0.95)]));
  const r = P.plan({ snap: { level: 10, bars: {} }, monsters: m, fights: {}, inv: { items: [] }, valueOf: () => 0 }).recs.find((x) => /^Best gold/.test(x.title));
  assert.equal(r.where, 'Nullvald Outskirts');
  assert.match(r.link, /^hunting-grounds#nt-go=outskirts&nt-m=/);
  assert.match(P.recParts(r).title, /📍 Nullvald Outskirts · no travel time/);
});
test('one Guild mission left comes first, with what is still needed and where', () => {
  const S2 = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js']);
  const at = S2.NT.missions.dayStartUTC() + 60;
  const ms = [...Array(7)].map((_, i) => ({ kind: 'hunt', target: 'Field Rat', need: 1, have: 1, handed: true }));
  ms.push({ kind: 'gather', target: 'Rabbit Pelt', need: 10, have: 6, handed: false });
  const m = Object.fromEntries(OUT.map((n) => [n, card(0.95)]));
  const recs = S2.NT.planner.plan({ snap: { level: 10, bars: {} }, monsters: m, fights: {}, inv: { items: [] }, valueOf: () => 0, guild: { at, missions: ms, today: { handed: 7, total: 8 } } }).recs;
  assert.match(recs[0].title, /^Finish the last Guild mission: 4 more Rabbit Pelt/);
  assert.match(recs[0].why, /7\/8 handed in/);
  assert.equal(recs[0].link, 'gathering');
});
