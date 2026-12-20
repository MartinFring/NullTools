/* Planner: "move on" to the next hunting ground only when you can beat what's left */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, PC_FILES } = require('./load');
const S = load(PC_FILES);
const P = S.NT.planner;
// "Next up" for a storage record, through the Player context every surface builds
const planFor = (record, s = S) => s.NT.planner.plan(s.NT.playerContext.build(record));
const OUT = ['Field Rat', 'Stray Dog', 'Feral Boar', 'Hungry Wolf', 'Living Scarecrow', 'Drainage Slime', 'Old Mill Spider', 'Bandit Captain', 'Goblin Raid Leader'];
const card = (win) => ({ courage: 4, win, gMin: 200, gMax: 400, xp: 17 });
const zone = (monsters) => planFor({ nt_snap: { level: 10, bars: {} }, nt_monsters: monsters, nt_fights: {}, nt_inventory: { items: [] } }).recs.find((r) => r.icon === '🧭');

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
  const r = planFor({ nt_snap: { level: 10, bars: {} }, nt_monsters: m, nt_fights: {}, nt_inventory: { items: [] } }).recs.find((x) => /^Best gold/.test(x.title));
  assert.equal(r.where, 'Nullvald Outskirts');
  assert.match(r.link, /^hunting-grounds#nt-go=outskirts&nt-m=/);
  assert.match(P.recParts(r).title, /📍 Nullvald Outskirts · no travel time/);
});
test('one Guild mission left comes first, with what is still needed and where', () => {
  const S2 = load(PC_FILES);
  const at = S2.NT.missions.dayStartUTC() + 60;
  const ms = [...Array(7)].map((_, i) => ({ kind: 'hunt', target: 'Field Rat', need: 1, have: 1, handed: true }));
  ms.push({ kind: 'gather', target: 'Rabbit Pelt', need: 10, have: 6, handed: false });
  const m = Object.fromEntries(OUT.map((n) => [n, card(0.95)]));
  const recs = planFor({ nt_snap: { level: 10, bars: {} }, nt_monsters: m, nt_fights: {}, nt_inventory: { items: [] }, nt_guild: { at, missions: ms, today: { handed: 7, total: 8 } } }, S2).recs;
  assert.match(recs[0].title, /^Finish the last Guild mission: 4 more Rabbit Pelt/);
  assert.match(recs[0].why, /7\/8 handed in/);
  assert.equal(recs[0].link, 'gathering');
});
test('Best gold = gold per courage only, same as the Hunting Grounds page (loot does not flip it)', () => {
  // ansjo 2026-12-19: page said Barkskin Troll 284 g/courage best, Next up said Owlbear because loot was added in
  const fights = {};
  let id = 0;
  const add = (monster, gold, loot, n) => { for (let i = 0; i < n; i++) fights[++id] = { id, monster, won: true, gold, xp: 46, items: loot ? [{ name: 'Wisp Lantern', n: 1 }] : [] }; };
  add('Barkskin Troll', 1704, false, 10);   // 1704 / 6 = 284 g/courage
  add('Owlbear', 1868, true, 10);           // 1868 / 7 = 266.9 g/courage, + a 500g lantern every fight
  const monsters = { 'Barkskin Troll': { courage: 6, win: 1, gMin: 1100, gMax: 2300, xp: 46, lvl: 19 }, Owlbear: { courage: 7, win: 1, gMin: 1292, gMax: 2692, xp: 56, lvl: 20 } };
  // merchants pay 500g for a lantern (20% of its 2,500g shop value)
  const P2 = planFor({ nt_snap: { level: 20, bars: {} }, nt_monsters: monsters, nt_fights: fights, nt_inventory: { items: [] },
    nt_prices: { 1: { id: '1', name: 'Wisp Lantern', shop: 2500 } }, nt_here: { node: 'wildwood' } });
  const r = P2.recs.find((x) => /^Best gold/.test(x.title));
  assert.match(r.title, /Barkskin Troll/);
  assert.match(r.why, /284\.0g per courage/);
  assert.equal(r.walk, 'you’re here');
});
