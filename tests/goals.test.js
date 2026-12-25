/* Goals: XP to a level, where gold buys the most training, and the plan for each kind of goal */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js', 'shared/home.js', 'shared/goals.js']);
const G = S.NT.goals;

test('XP to the next level uses the bar when it is known', () => {
  assert.equal(G.xpTo(11, 10, { cur: 400, max: 1466 }), 1066);
  assert.equal(G.xpToNext(10), 1466);
  assert.ok(G.xpTo(12, 10, { cur: 0, max: 1466 }) > 1466 * 2);
  assert.equal(G.xpTo(5, 10, null), 0);
});
test('stat options: programme, two better homes and a daily jump, cheapest per extra session first', () => {
  const r = G.statOptions({ maxFocus: 300, home: 'Cot in the Common Hall', prog: 1.25, energyMax: 100, energyDay: 480, jump: { extra: 60, cost: 40000 }, gold: 30000 });
  const kinds = r.opts.map((o) => o.kind).sort();
  assert.deepEqual(kinds, ['home', 'home', 'jump', 'prog']);
  assert.equal(r.opts.find((o) => o.kind === 'prog').name, 'Sparring Bouts');
  const kettle = r.opts.find((o) => /Copper Kettle/.test(o.name));
  assert.equal(kettle.price, 100000); assert.match(kettle.note, /300 → 350/);
  for (let i = 1; i < r.opts.length; i++) assert.ok(r.opts[i - 1].per30 <= r.opts[i].per30);
  assert.equal(r.best, r.opts[0]);
  assert.equal(r.opts.find((o) => o.kind === 'prog').afford, true);
});
test('stat options leave homes out until Lodgings has been opened', () => {
  const r = G.statOptions({ maxFocus: 300, prog: 1, energyMax: 100 });
  assert.equal(r.homeKnown, false);
  assert.ok(!r.opts.some((o) => o.kind === 'home'));
});
test('moving trades your current home in at 75%', () => {
  const r = G.statOptions({ maxFocus: 450, home: 'Terrace House', prog: 1, energyMax: 100 });
  const t = r.opts.find((o) => o.name === 'Townhouse');
  assert.equal(t.price, 2e6 - 0.75 * 600e3); assert.equal(t.upkeep, 5000);
});
const hunts = [{ name: 'Old Mill Spider', region: 'Nullvald Outskirts', win: 0.9, gpc: 80, xpc: 4 }, { name: 'Field Rat', region: 'Nullvald Outskirts', win: 0.99, gpc: 20, xpc: 6 }];
const courage = { per: 1, every: 300 };
test('level goal: XP to go and days on the best XP monster', () => {
  const p = G.plan({ type: 'level', level: 11 }, { level: 10, xp: { cur: 466, max: 1466 }, bars: { courage }, hunts });
  assert.equal(p.title, 'Reach level 11');
  assert.match(p.facts[0], /1,000 XP to go/);
  assert.equal(p.steps[0].t, 'Hunt Field Rat');
  assert.ok(Math.abs(p.days - 1000 / (6 * 288)) < 1e-9);
});
test('gold goal: what is left and how long it takes', () => {
  const p = G.plan({ type: 'gold', gold: 100000, label: 'Room at the Copper Kettle', home: 'Room at the Copper Kettle' }, { gold: 40000, bars: { courage }, hunts });
  assert.match(p.title, /Save 100k/);
  assert.match(p.facts[0], /60k/);
  assert.equal(p.steps[0].t, 'Hunt Old Mill Spider');
  assert.ok(p.facts.some((f) => /1,000g upkeep/.test(f)));
});
test('zone goal: names what is still hard', () => {
  const p = G.plan({ type: 'zone' }, { region: { name: 'Nullvald Outskirts' }, nextRegion: { name: 'Whispering Wildwood' }, hunts: [...hunts, { name: 'Bandit Captain', region: 'Nullvald Outskirts', win: 0.5, gpc: 90, xpc: 5 }], bars: { courage } });
  assert.equal(p.title, 'Reach Whispering Wildwood');
  assert.match(p.facts[0], /Bandit Captain ~50%/);
});
test('the main goal puts its areas first in the plan', () => {
  const P = S.NT.planner;
  assert.deepEqual([...P.prioOf({ main: { type: 'level' } })].slice(0, 2), ['xp', 'hunt']);
  assert.deepEqual([...P.prioOf({ main: { type: 'gold' } })].slice(0, 2), ['gold', 'hunt']);
});
