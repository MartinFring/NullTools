/* Next up (v0.59): one best step, planned backwards from the next happy jump, and the steps after it (the route).
 * Example players only; amounts and rules from the wiki (consumables, meters, bosses, exterminations). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, NOW, PC_FILES } = require('./load');
const T = NOW / 1000, H = 3600;
const bar = (cur, max, { per = 5, every = 900 } = {}) => ({ label: '', href: '', cur, max, per, every, next: T + 300 });
const bars = (o = {}) => ({ energy: bar(100, 100), courage: bar(0, 50, { per: 1, every: 300 }), focus: bar(200, 200), health: bar(100, 100, { per: 1 }), ...o });
const snap = (b = {}, o = {}) => ({ at: NOW, loggedIn: true, level: 22, id: '7', bars: bars(b), cds: {}, badges: {}, bosses: [], ...o });
const inv = (o) => ({ at: NOW, items: Object.entries(o).map(([name, qty], i) => ({ id: String(i + 1), name, qty, type: 'consumable', category: 'Consumables', tradable: true })) });
const S = load(PC_FILES), NT = S.NT;
const run = (rec) => NT.planner.plan(NT.playerContext.build({ nt_fights: {}, nt_monsters: {}, nt_here: { node: 'city', at: NOW }, ...rec }));
// the kit the planner picks for this player (with or without an Elixir in the bag), so the tests follow its choice
const kitOf = (elixir, b = {}) => Object.fromEntries(run({ nt_snap: snap(b), nt_gold: { g: 0 }, nt_inventory: inv(elixir ? { 'Dawnbreak Elixir': 1 } : { X: 1 }) }).jump.cur.items.map((p) => [p.name, p.n]));
const KIT = kitOf(false), KITX = { ...kitOf(true), 'Dawnbreak Elixir': 1 };
const skills = { skills: Object.fromEntries(['Mining', 'Foraging'].map((k) => [k, { level: 12, tool: 'Worn Pick', condition: 90 }])) };
const titles = (P) => P.recs.map((r) => r.title);

test('cooldown has room, no kit yet but affordable: get the kit, not "Train"', () => {
  const P = run({ nt_snap: snap(), nt_gold: { g: 200000 }, nt_inventory: inv({ X: 1 }) });
  assert.match(P.recs[0].title, /^Get your jump kit: /);
  assert.ok(!titles(P).some((t) => /^Train – /.test(t)), 'no plain training: the energy goes into the jump');
  assert.match(P.route[0], /^jump/);
});
test('a kit you cannot afford is not a plan: train as usual', () => {
  const P = run({ nt_snap: snap(), nt_gold: { g: 50 }, nt_inventory: inv({ X: 1 }) });
  assert.match(P.recs[0].title, /^Train – energy 100\/100/);
  assert.deepStrictEqual(plain(P.route), []);
});
test('no jump because the kit is out of reach: Train says why, and that the booster cooldown is not the reason', () => {
  const P = run({ nt_snap: snap(), nt_gold: { g: 50 }, nt_inventory: inv({ X: 1 }) });
  assert.match(P.recs[0].why, /No happy jump yet: your kit costs .+, more than your gold\. The booster cooldown is not what stops it/);
});
test('someone who never jumps gets no jump advice', () => {
  const P = run({ nt_snap: snap(), nt_gold: { g: 200000 }, nt_inventory: inv(KITX), nt_goals: { skip: { jump: true } } });
  assert.match(P.recs[0].title, /^Train – /);
  assert.ok(!titles(P).some((t) => /jump/i.test(t)));
});
test('kit and Elixir ready with courage left: empty courage first, then jump, Dawnbreak, hunt', () => {
  const P = run({ nt_snap: snap({ courage: bar(50, 50, { per: 1, every: 300 }) }), nt_inventory: inv(KITX), nt_skills: skills });
  assert.match(P.recs[0].title, /^Empty your courage first: gather .+ at (Millbrook Fields|Greystone Quarry)/);
  assert.match(P.route[0], /^jump/); assert.match(P.route[1], /Dawnbreak/);
});
test('courage at zero: jump now', () => {
  const P = run({ nt_snap: snap(), nt_inventory: inv(KITX), nt_skills: skills });
  assert.match(P.recs[0].title, /^Happy jump ready/);
  assert.match(P.route[0], /Dawnbreak/);
});
test('without an Elixir courage is not wasted, so the jump comes first', () => {
  const P = run({ nt_snap: snap({ courage: bar(50, 50, { per: 1, every: 300 }) }), nt_inventory: inv(KIT), nt_skills: skills });
  assert.match(P.recs[0].title, /^Happy jump ready/);
});
test('mission orders go before gathering when emptying courage', () => {
  const at = NT.missions.dayStartUTC() + 60;
  const missions = [...Array(4)].map(() => ({ kind: 'collect', target: 'Wisp Lantern', need: 9, have: 0 })).concat({ kind: 'hunt', target: 'Field Rat', need: 3, have: 0 });
  const P = run({ nt_snap: snap({ courage: bar(50, 50, { per: 1, every: 300 }) }), nt_inventory: inv(KITX), nt_skills: skills, nt_guild: { at, missions, today: { handed: 0, total: 8 } },
    nt_monsters: { 'Field Rat': { courage: 4, win: 0.99, gMin: 1, gMax: 2, xp: 1, lvl: 1 } } });
  assert.match(P.recs[0].title, /^Empty your courage first: slay 3 more Field Rat/);
});
const day = (last) => ({ at: NT.missions.dayStartUTC() + 60, missions: [...Array(7)].map(() => ({ kind: 'hunt', target: 'Field Rat', need: 1, have: 1, handed: true })).concat(last), today: { handed: 7, total: 8 } });
test('last mission is training: the jump finishes it, then hand in for the Dawnbreak and train again', () => {
  const P = run({ nt_snap: snap(), nt_inventory: inv(KIT), nt_guild: day({ kind: 'train', target: 'Energy', need: 60, have: 0 }) });
  assert.match(P.recs[0].title, /^Happy jump ready/);
  assert.match(P.route[0], /hand in/i); assert.match(P.route[0], /Dawnbreak/);
});
test('last mission is a gather you have courage for: it earns the Dawnbreak, so it comes before the jump', () => {
  const P = run({ nt_snap: snap({ courage: bar(50, 50, { per: 1, every: 300 }) }), nt_inventory: inv(KIT), nt_skills: skills, nt_guild: day({ kind: 'gather', target: 'Rabbit Pelt', need: 10, have: 6 }) });
  assert.match(P.recs[0].title, /^Finish the last Guild mission/);
  assert.match(P.route.join(), /hand in/i); assert.match(P.route.join(), /jump/);
});
test('all missions ready: hand in for the Dawnbreak before you jump', () => {
  const P = run({ nt_snap: snap(), nt_inventory: inv(KIT), nt_guild: day({ kind: 'gather', target: 'Rabbit Pelt', need: 10, have: 10, ready: true }) });
  assert.match(P.recs[0].title, /^Hand in/);
});
test('a programme you can afford together with the kit comes before the jump', () => {
  const tr = { at: NOW, prog: 1, next: { name: 'Sparring', mult: 1.25, price: 5000 } };
  const P = run({ nt_snap: snap(), nt_gold: { g: 6000 }, nt_inventory: inv(KIT), nt_train: tr });
  assert.match(P.recs[0].title, /^Learn Sparring/);
  assert.match(P.route[0], /^jump/);
});

/* hold or train while the booster cooldown runs */
const kitMin = () => { const c = run({ nt_snap: snap(), nt_inventory: inv(KIT) }).jump.cur; return (c.slotsUsed - 1) * 30; };
const cd = (waitMin) => ({ cds: { booster: { end: T + (1440 - kitMin() + waitMin) * 60 } } });
test('room for the kit in half an hour: hold the energy', () => {
  const P = run({ nt_snap: snap({}, cd(30)), nt_inventory: inv(KIT) });
  assert.ok(!titles(P).some((t) => /^Train – /.test(t)));
  assert.ok(titles(P).some((t) => /^Hold your energy/.test(t)));
});
test('hours to go: train now, a full bar gives nothing back', () => {
  const P = run({ nt_snap: snap({}, cd(6 * 60)), nt_inventory: inv(KIT) });
  assert.match(P.recs[0].title, /^Train – /);
  assert.match(P.recs[0].why, /next jump/);
});
test('the faster refill of supporters makes holding pay for a shorter time', () => {
  const wait = (every, min) => NT.nextUp.holdPays({ energy: { cur: 100, max: 100, per: 5, every }, focus: bar(200, 200), waitMin: min, addE: 0, addF: 500 });
  const edge = (every) => { let m = 0; while (m < 600 && wait(every, m + 5)) m += 5; return m; };
  assert.ok(edge(900) >= 60 && edge(900) <= 180, String(edge(900)));
  assert.ok(edge(600) < edge(900));
});

/* mid-jump */
test('bonus focus still up: finish training before anything else', () => {
  const P = run({ nt_snap: snap({ focus: bar(900, 200), energy: bar(300, 100) }, { bosses: [{ name: 'The Thornmother', region: 'Whispering Wildwood', level: 19, end: T + 3000 }] }),
    nt_inventory: inv({ X: 1 }), nt_monsters: { 'The Thornmother': { win: 0.9, courage: 14 } } });
  assert.match(P.recs[0].title, /^Train now: /);
});
test('the jump helper is running: its step is Next up', () => {
  const P = run({ nt_snap: snap(), nt_inventory: inv(KITX), nt_jumprun: { at: NOW - 60000, i: 0, steps: [{ k: 'item', name: 'Honey Cake', qty: 4 }, { k: 'train' }, { k: 'item', name: 'Dawnbreak Elixir', qty: 1 }, { k: 'train', again: true }] } });
  assert.match(P.recs[0].title, /^Jump: use 4× Honey Cake/);
  assert.deepStrictEqual(plain(P.route), ['Train max', 'Dawnbreak Elixir', 'Train max again']);
});

/* bosses */
const thorn = (min) => ({ bosses: [{ name: 'The Thornmother', region: 'Whispering Wildwood', level: 19, left: 1, total: 1, end: T + min * 60 }] });
const c50 = { courage: bar(50, 50, { per: 1, every: 300 }) };
const card = (win) => ({ 'The Thornmother': { win, courage: 14 } });
test('a boss you can beat, reach and claim comes before the jump', () => {
  const P = run({ nt_snap: snap(c50, thorn(40)), nt_inventory: inv(KIT), nt_monsters: card(0.8) });
  assert.match(P.recs[0].title, /^Boss awake: The Thornmother/);
  assert.match(P.recs[0].why, /80%/); assert.equal(P.recs[0].where, 'Whispering Wildwood');
  assert.match(P.route[0], /^jump/);
});
for (const [why, rec] of [
  ['too weak', { nt_snap: snap(c50, thorn(40)), nt_monsters: card(0.4) }],
  ['no courage', { nt_snap: snap({}, thorn(40)), nt_monsters: card(0.9) }],
  ['gone before you arrive', { nt_snap: snap(c50, thorn(8)), nt_monsters: card(0.9) }],
  ['still on claim wait', { nt_snap: snap(c50, thorn(40)), nt_monsters: card(0.9), nt_bosslog: { claims: { 'The Thornmother': T - H } } }],
  ['switched off', { nt_snap: snap(c50, thorn(40)), nt_monsters: card(0.9), nt_cfg: { mods: { boss: false } } }],
]) test(`no boss step when ${why}`, () => assert.ok(!titles(run({ nt_inventory: inv({ X: 1 }), ...rec })).some((t) => /^Boss awake/.test(t))));
test('not enough courage yet, but enough before the boss leaves: save it, and say when', () => {
  const low = { courage: bar(5, 50, { per: 1, every: 300 }) };
  const P = run({ nt_snap: snap(low, thorn(58)), nt_inventory: inv({ X: 1 }), nt_monsters: card(1), nt_here: { node: 'wildwood', at: NOW } });
  assert.ok(titles(P).some((t) => /^Save your courage for The Thornmother/.test(t)), titles(P).join(' | '));
  assert.ok(!titles(P).some((t) => /^Spend courage/.test(t)));
  assert.ok(!titles(run({ nt_snap: snap(low, thorn(20)), nt_inventory: inv({ X: 1 }), nt_monsters: card(1), nt_here: { node: 'wildwood', at: NOW } })).some((t) => /^Save your courage/.test(t)));
});
test('missions you can hand in come before waiting for courage, also for someone whose goal is hunting', () => {
  const at = NT.missions.dayStartUTC() + 60;
  const P = run({ nt_snap: snap({ courage: bar(5, 50, { per: 1, every: 300 }), energy: bar(0, 100) }, thorn(58)), nt_inventory: inv({ X: 1 }), nt_monsters: card(1), nt_here: { node: 'wildwood', at: NOW },
    nt_goals: { prio: ['hunt'], main: { type: 'zone' } }, nt_guild: { at, missions: [{ kind: 'gather', target: 'Rabbit Pelt', need: 4, have: 4, ready: true }], today: { handed: 3, total: 8 } } });
  assert.match(P.recs[0].title, /^Hand in/); assert.ok(titles(P).some((t) => /^Save your courage/.test(t)));
});
test('a likely time window: leave early enough to be there', () => {
  const wakes = [...Array(15)].map((_, i) => T + 1500 - (15 - i) * 4 * H);
  const P = run({ nt_snap: snap({ ...c50, energy: bar(0, 100) }), nt_inventory: inv({ X: 1 }), nt_monsters: card(0.9), nt_bosslog: { wakes: { 'The Thornmother': wakes } } });
  assert.match(P.recs[0].title, /^Head for Whispering Wildwood: The Thornmother is likely/);
});

/* missions about to run out (midnight UTC) */
test('missions that end soon and can still be finished come before the jump', () => {
  const S2 = load(PC_FILES), late = Date.UTC(2026, 11, 5, 22, 30);
  require('node:vm').runInContext(`Date.now = () => ${late}`, S2);
  const t = late / 1000, b = (o) => ({ ...o, next: t + 300 });
  const P = S2.NT.planner.plan(S2.NT.playerContext.build({ nt_fights: {}, nt_monsters: {}, nt_here: { node: 'city' }, nt_inventory: { at: late, items: inv(KIT).items }, nt_skills: skills,
    nt_snap: { ...snap({ energy: b(bar(100, 100)), courage: b(bar(50, 50, { per: 1, every: 300 })), focus: b(bar(200, 200)) }), at: late },
    nt_guild: { at: S2.NT.missions.dayStartUTC() + 60, missions: ['Rabbit Pelt', 'Wheat Sheaf', 'Fieldstone'].map((x) => ({ kind: 'gather', target: x, need: 4, have: 0 })), today: { handed: 5, total: 8 } } }));
  assert.match(P.recs[0].title, /^Missions end in 1h 30m/);
});

/* Exterminations and the reward */
const dep = (o) => ({ at: T - 600, guild: '8', join: [], me: 'ready', until: null, ...o });
const joinable = { join: [{ name: 'The Sump', joined: 2, size: 5, started: false }] };
test('a party you can join is part of the route before the jump', () => {
  const P = run({ nt_snap: snap(), nt_inventory: inv(KIT), nt_depths: dep(joinable) });
  assert.match(P.recs[0].title, /^Join the Extermination The Sump \(2 of 5\)/);
  assert.equal(P.recs[0].link, 'guild/8?tab=depths');
});
test('too hurt to go down, or still waiting: no Extermination step', () => {
  for (const r of [{ nt_snap: snap({ health: bar(10, 100, { per: 1 }) }), nt_depths: dep(joinable) }, { nt_snap: snap(), nt_depths: dep({ ...joinable, me: 'wait', until: T + H }) }])
    assert.ok(!titles(run({ nt_inventory: inv(KIT), ...r })).some((t) => /Extermination/.test(t)));
});
test('not looked at for hours and free to join: a reminder to look', () => {
  assert.ok(titles(run({ nt_snap: snap(), nt_inventory: inv({ X: 1 }), nt_depths: dep({ at: T - 9 * H, me: 'wait', until: T - H }) })).some((t) => /^Check for an Extermination/.test(t)));
});
test('donation reminder: before "Bank your gold", only when turned on', () => {
  const r = { nt_snap: snap({ energy: bar(0, 100) }), nt_gold: { g: 9000 }, nt_inventory: inv({ X: 1 }), nt_depths: dep({ won: { at: T - 60, gold: 971, floor: 'The Sump' } }) };
  const P = run({ ...r, nt_cfg: { donateReward: 'chest' } }), t = titles(P);
  const d = t.findIndex((x) => /^Donate your Extermination pay: 971g/.test(x));
  assert.ok(d >= 0 && d < t.findIndex((x) => /^Bank your/.test(x)));
  assert.match(P.recs[d].why, /Common Chest/);
  assert.ok(!titles(run(r)).some((x) => /^Donate/.test(x)));
});

/* before a trip */
test('no healing draughts in the pack before a trip: pack first', () => {
  const r = { nt_snap: snap({ ...c50, energy: bar(0, 100) }), nt_monsters: { Owlbear: { courage: 5, win: 0.95, gMin: 900, gMax: 1000, xp: 40, lvl: 20 } }, nt_inventory: inv({ 'Healing Draught': 5 }) };
  const P = run({ ...r, nt_pack: { used: 1, slots: 5, heal: false } });
  assert.match(P.recs[0].title, /^Pack healing draughts/);
  assert.match(P.recs[1].title, /Owlbear/);
  for (const o of [{ nt_pack: { used: 1, slots: 5, heal: true } }, { nt_pack: { used: 1, slots: 5 } }, { nt_pack: { used: 1, slots: 5, heal: false }, nt_here: { node: 'wildwood' } }])
    assert.ok(!titles(run({ ...r, ...o })).some((t) => /^Pack healing/.test(t)));
});
test('an ignored step stays away, and out of the route', () => {
  const base = { nt_snap: snap(c50), nt_inventory: inv(KITX), nt_skills: skills };
  const first = run(base).recs[0];
  const P = run({ ...base, nt_goals: { ignored: [{ key: first.key, title: first.title }] } });
  assert.match(P.recs[0].title, /^Happy jump ready/);
});
test('a brand new player gets a step and no route', () => {
  const P = run({ nt_snap: snap({}, { level: 1 }), nt_gold: { g: 100 }, nt_inventory: { at: NOW, items: [] } });
  assert.ok(P.recs.length); assert.deepStrictEqual(plain(P.route), []);
});

test('steps that wait for a time can be turned into a reminder', () => {
  const P = run({ nt_snap: snap({ courage: bar(5, 50, { per: 1, every: 300 }) }, thorn(58)), nt_inventory: inv({ X: 1 }), nt_monsters: card(1), nt_here: { node: 'wildwood', at: NOW } });
  const r = P.recs.find((x) => /^Save your courage/.test(x.title)).remind;
  assert.equal(r.at, T + 300 + 8 * 300); assert.equal(r.until, T + 58 * 60); assert.equal(r.need, 14); assert.equal(r.boss, 'The Thornmother');
  const J = run({ nt_snap: snap({ energy: bar(80, 100) }), nt_inventory: inv(KIT) }).recs.find((x) => /^Hold your energy/.test(x.title));
  assert.ok(J.remind.at > T); assert.equal(J.remind.key, 'jump');
});
