/* What the code review before 0.57.2 found: each test failed before its fix. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { load, NOW, ROOT, PC_FILES } = require('./load');
const S = load([...PC_FILES, 'shared/home.js', 'shared/goals.js']);
const NT = S.NT, P = NT.planner, B = S.NT_BESTIARY;
const near = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} is not about ${b}`);
const fight = (monster, won, gold, drop, i) => ({ monster, won, gold: won ? gold : 0, xp: won ? 1 : 0, ts: NOW - (i + 1) * 60e3, items: won && drop ? [{ name: drop, n: 1 }] : [] });
const book = (...list) => Object.fromEntries(list.map((f, i) => [i, f]));

/* Field Rat pays the most gold; Barn Owl pays less gold but drops a Pelt, so it pays more in all */
function twoHunts(spot) {
  const fights = book(...[...Array(10)].map((_, i) => fight('Field Rat', true, 50, null, i)), ...[...Array(10)].map((_, i) => fight('Barn Owl', true, 40, 'Pelt', i)));
  const pc = NT.playerContext.build({ nt_fights: fights, nt_monsters: { 'Field Rat': { courage: 5, win: 1, winFull: 1, winFullAt: NOW }, 'Barn Owl': { courage: 5, win: 1, winFull: 1, winFullAt: NOW } },
    nt_skills: { skills: Object.fromEntries(['Mining', 'Woodcutting', 'Foraging', 'Fishing', 'Trapping'].map((s) => [s, { skill: s, level: 1, tool: 'Worn Tool' }])) },
    nt_snap: { level: 5, bars: { courage: { cur: 50, max: 50, per: 1, every: 300 } } }, nt_inventory: { items: [] } });
  return { ...pc, valueOf: (n) => (n === 'Pelt' ? 500 : spot) };
}
const courageTip = (plan) => plan.recs.find((r) => r.icon === '🔥').title;
const gatherTip = (plan) => plan.recs.find((r) => /^Best gathering/.test(r.title)).why;
test('hunt or gather: gathering has to beat the hunt that pays most with its loot', () => {
  const plan = P.plan(twoHunts(60)), spot = plan.gathers.find((s) => s.open);
  const [rat, owl] = ['Field Rat', 'Barn Owl'].map((n) => plan.hunts.find((h) => h.name === n));
  assert.ok(spot.vpc > rat.tpc && spot.vpc < owl.tpc, `${rat.tpc} < ${spot.vpc} < ${owl.tpc}`);
  assert.match(courageTip(plan), /hunt Barn Owl/);
  assert.match(gatherTip(plan), /hunting pays more \(108\.0g/);
  // the star stays on gold alone, like the Hunting Grounds page
  assert.ok(plan.recs.some((r) => r.title === 'Best gold: Field Rat'));
});
test('hunt or gather: the best gold hunt stays the target when gathering pays less than it', () => {
  assert.match(courageTip(P.plan(twoHunts(1))), /hunt Field Rat/);
});
test('a savings goal uses the hunt that pays most with its loot', () => {
  const hunts = P.huntTable(twoHunts(1));
  const r = NT.goals.plan({ type: 'gold', gold: 10000 }, { hunts, gold: 0, bars: { courage: { cur: 50, max: 50, per: 1, every: 300 } } });
  assert.ok(r.steps.some((s) => s.t === 'Hunt Barn Owl'), JSON.stringify(r.steps));
});

/* ---------- loot ---------- */
test('old losses do not shrink the loot: drops per win times the win chance now', () => {
  const fights = book(...[...Array(10)].map((_, i) => fight('Field Rat', true, 50, 'Pelt', i)), ...[...Array(30)].map((_, i) => fight('Field Rat', false, 0, null, 10 + i)));
  const pc = { ...NT.playerContext.build({ nt_fights: fights, nt_monsters: { 'Field Rat': { courage: 5, win: 0.9, winFull: 0.9, winFullAt: NOW } } }), valueOf: () => 100 };
  const r = P.huntTable(pc)[0];
  near(r.lootFight, 90); near(r.drops[0].per, 0.9);
});
test('a monster you have only lost to has no loot numbers, and nothing breaks', () => {
  const r = P.huntTable(NT.playerContext.build({ nt_fights: book(fight('Field Rat', false, 0, null, 1)), nt_monsters: { 'Field Rat': { courage: 5, win: 0.5, gMin: 1, gMax: 3 } } }))[0];
  assert.equal(r.lootFight, 0); assert.equal(r.drops.length, 0); assert.equal(r.gpc, 0.2);
});

/* ---------- one win chance everywhere ---------- */
const lostSince = book(...[...Array(10)].map((_, i) => fight('Field Rat', false, 0, null, i)));
const card = { 'Field Rat': { courage: 4, win: 0.9, winFull: 0.9, winFullAt: NOW - 86400e3 } };
test('missions count your fights since the card was read, like the planner', () => {
  const r = NT.missions.plan({ kind: 'hunt', target: 'Field Rat', need: 9, liveHave: 0 }, { monsters: card, fights: lostSince });
  assert.match(r.text, /~45% win/); assert.equal(r.courage, 80); assert.equal(r.warn, true);
});
test('win chances for the Deeds tab come from the same sum', () => {
  near(P.winOf('Field Rat', card, lostSince), 0.45);
  assert.equal(P.winOf('Unknown Beast', {}, {}), null);
});

/* ---------- reading the cards ---------- */
test('a first card read while hurt is marked, and is no reason to say a hunting ground is too hard', () => {
  const m = P.monsterCard(undefined, { win: 0.3, courage: 5 }, { hp: 0.2, at: 1 });
  assert.equal(m.hurt, true);
  const full = P.monsterCard(m, { win: 0.9, courage: 5 }, { hp: 1, at: 2 });
  assert.ok(!full.hurt);
  const region = B.REGIONS[0], names = Object.values(B.MONSTERS).filter((x) => x.region === region.name && !x.boss).map((x) => x.name);
  const text = (hurt) => P.plan(NT.playerContext.build({ nt_snap: { level: region.max, bars: {} }, nt_monsters: Object.fromEntries(names.map((n) => [n, { ...m, hurt, region: region.name }])) })).recs.map((r) => r.title + ' ' + r.why).join('\n');
  assert.match(text(false), /still hard here/);
  assert.doesNotMatch(text(true), /still hard here/);
});
test('a card without a readable win chance keeps the last one', () => {
  const m = P.monsterCard({ win: 0.8, winFull: 0.8, winFullAt: 5 }, { win: null, courage: 5 }, { hp: 1, at: 9 });
  assert.equal(m.win, 0.8); assert.equal(m.winFull, 0.8); assert.equal(m.winFullAt, 5);
});

/* ---------- amounts and places ---------- */
test('a title that is not an amount of gold is not an ask', () => {
  assert.equal(NT.askPrice('2,945', '4 Dec 2026, 02:43'), 2945);
  assert.equal(NT.askPrice('15.4k', '15,412 gold each'), 15412);
});
test('an exact amount only replaces the same amount, whatever the quotes', () => {
  assert.equal(NT.stripTags(NT.exactGold("<span title='15,412g'>15.4k</span>")), '15,412g');
  assert.equal(NT.exactGold('<b title="5,000g">3</b>'), '<b title="5,000g">3</b>');
});
test('the place in the fight log drops any age', () => {
  for (const age of ['9h 37m ago', 'just now', 'yesterday']) {
    const f = { region: `Whispering Wildwood · ${age}`, items: [] };
    NT.repairFight(f); assert.equal(f.region, 'Whispering Wildwood');
  }
});

/* ---------- cats ---------- */
test("the game's own 'full' mark on a cat is remembered, so the Deeds tab knows too", () => {
  const store = {}, el = { dataset: {}, style: {}, className: 'cat', id: '', getAttribute: (a) => (a === 'alt' ? 'Daisy' : null), querySelector: () => null, closest: () => null,
    hasAttribute: (a) => a === 'data-pet-full', addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1 }) };
  const C = { cfg: { mods: {} }, path: '/home', load: (k, d) => store[k] ?? d, save: (k, v) => { store[k] = v; } };
  const sb = { NT: { content: C }, scrollX: 0, scrollY: 0, addEventListener() {}, setTimeout() {},
    document: { querySelectorAll: () => [el], createElement: () => ({ style: {} }), body: { appendChild() {} } } };
  sb.self = sb; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'content/pages/cats.js'), 'utf8'), sb);
  C.catsPage();
  assert.equal(store.nt_pets?.daisy, 14);
  assert.equal(store.nt_pets.archie, 0);
});
