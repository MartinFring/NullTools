/* Deed nudges: weekly goal rule, seen history, nudge rules, Marketplace 1,000g rule */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');
const FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/deednudges.js'];
const S = load(FILES);
const M = S.NT.missions;
const D = S.NT.deedNudges || {};

test('weekly goal counts only when every mission is handed in', () => {
  assert.equal(M.todayCounts({ handed: 4, total: 8 }), false);
  assert.equal(M.todayCounts({ handed: 8, total: 8 }), true);
  assert.equal(M.todayCounts({ handed: 0, total: 0 }), false);
  assert.equal(M.leftToday({ handed: 5, total: 8 }), 3);
});

test('supply kinds', () => {
  assert.equal(D.supplyKind('Greater Healing Draught'), 'draught');
  assert.equal(D.supplyKind('Healing Salve'), 'salve');
  assert.equal(D.supplyKind('Yuletide Stormbrew Mead'), 'ale');
  assert.equal(D.supplyKind('Stamina Tonic'), 'tonic');
  assert.equal(D.supplyKind('Candied Figs'), 'sweet');
  assert.equal(D.supplyKind('Dawnbreak Elixir'), null);
});
test('API back-fill (real answer shape)', () => {
  const hunting = { ok: true, data: { '2026-12-18': { gold: 1, slain: { 'Barkskin Troll': 18, 'Hungry Wolf': 2, 'Stocking Thief': 3 }, bosses: { 'The Thornmother': 1 } } } };
  const consumables = { ok: true, data: { '2026-12-19': { 'Healing Salve': 2, 'Liquid Courage': 6 } } };
  const s = plain(D.addApi(D.emptySeen(), { hunting, consumables }));
  assert.deepEqual(Object.keys(s.grounds).sort(), ['Nullvald Outskirts', 'Whispering Wildwood']);
  assert.ok(s.bosses['The Thornmother']);
  assert.deepEqual(Object.keys(s.kinds).sort(), ['ale', 'salve']);
});
test('bad API answers are ignored', () => {
  assert.deepEqual(plain(D.addApi(D.emptySeen(), { hunting: { ok: false, error: 'bad_key' }, consumables: null })), plain(D.emptySeen()));
});
test('fight log adds won grounds and bosses', () => {
  const s = plain(D.addFights(D.emptySeen(), [{ monster: 'Field Rat', won: true }, { monster: 'Grimtusk the Boar King', won: true }, { monster: 'Grey Wolf', won: false }]));
  assert.deepEqual(Object.keys(s.grounds), ['Nullvald Outskirts']);
  assert.deepEqual(Object.keys(s.bosses), ['Grimtusk the Boar King']);
});
test('done deeds are remembered', () => {
  const s = plain(D.addDeeds(D.emptySeen(), { a: { id: 'a', done: true }, b: { id: 'b', done: false } }));
  assert.deepEqual(s.everDone, { a: 1 });
});

/* ---------- nudge rules (clock: Sat 2026-12-05 14:00 UTC) ---------- */
const { NOW } = require('./load');
const deed = (id, name, extra = {}) => ({ id, name, done: false, cur: null, goal: null, ...extra });
const deedsOf = (...ds) => Object.fromEntries(ds.map((d) => [d.id, d]));
const ids = (list) => plain(list).map((n) => n.id);
const live = (handed, days, stale = false) => ({ handed, total: 8, stale, guild: { week: { days, of: 7 } } });

test('no deeds page yet: only ask to open it', () => {
  assert.deepEqual(ids(D.list({ seen: D.emptySeen() }, NOW)), ['open-deeds']);
});
test('weekly day left', () => {
  const n = plain(D.list({ deeds: deedsOf(deed('weeks', 'Week In, Week Out')), seen: D.emptySeen(), guildLive: live(5, 3) }, NOW)).find((x) => x.id === 'week');
  assert.ok(n);
  assert.match(n.text, /3 hand-ins left/);
  assert.match(n.text, /week 3\/5/);
});
test('stale board says nothing about today', () => {
  assert.ok(!ids(D.list({ deeds: deedsOf(deed('weeks', 'Week In, Week Out')), seen: D.emptySeen(), guildLive: live(5, 3, true) }, NOW)).includes('week'));
});
test('done deeds stay quiet', () => {
  assert.ok(!ids(D.list({ deeds: deedsOf(deed('grounds', 'Wanderer', { done: true })), seen: D.emptySeen(), level: 40 }, NOW)).includes('wanderer'));
});
test('bosses above level are left out', () => {
  const n = plain(D.list({ deeds: deedsOf(deed('boss_kinds', 'Every Crown', { cur: 0, goal: 3 })), seen: D.emptySeen(), level: 10 }, NOW)).find((x) => x.id === 'crown');
  assert.ok(n);
  assert.doesNotMatch(n.text, /Vulcanor/);
});
test('history incomplete says it softly', () => {
  const seen = D.emptySeen(); seen.grounds = { 'Nullvald Outskirts': 1, 'Whispering Wildwood': 1, 'The Sunken Coast': 1 };
  const n = plain(D.list({ deeds: deedsOf(deed('grounds', 'Wanderer', { cur: 4, goal: 5 })), seen, level: 60 }, NOW)).find((x) => x.id === 'wanderer');
  assert.match(n.text, /one of these is new to you/);
});
test('history complete names the ground', () => {
  const seen = D.emptySeen(); seen.grounds = { 'Nullvald Outskirts': 1, 'Whispering Wildwood': 1 };
  const n = plain(D.list({ deeds: deedsOf(deed('grounds', 'Wanderer', { cur: 2, goal: 5 })), seen, level: 60 }, NOW)).find((x) => x.id === 'wanderer');
  assert.match(n.text, /^Hunt once in The Sunken Coast/);
});
test('lost keep-up deed', () => {
  const seen = D.emptySeen(); seen.everDone = { x: 1 };
  const n = plain(D.list({ deeds: deedsOf(deed('x', 'Voice of the Realm')), seen }, NOW)).find((x) => x.id === 'lost-x');
  assert.equal(n.urgency, 3);
});
test('ignored nudge hidden', () => {
  const seen = D.emptySeen(); seen.ignored = { week: 1 };
  assert.ok(!ids(D.list({ deeds: deedsOf(deed('weeks', 'Week In, Week Out')), seen, guildLive: live(5, 3) }, NOW)).includes('week'));
});
test('cats until 14 pets today', () => {
  const d = deedsOf(deed('pa', "Archie's Friend"), deed('pd', "Daisy's Friend"));
  const l = ids(D.list({ deeds: d, seen: D.emptySeen(), pets: { day: '2026-12-05', archie: 14, daisy: 3 } }, NOW));
  assert.ok(l.includes('pet-daisy') && !l.includes('pet-archie'));
});
test('upkeep warning only when gold is short', () => {
  const home = { upkeepShare: 5000, dueAt: NOW + 3 * 3600e3 };
  const deeds = deedsOf(deed('home', 'Homeowner'));
  assert.ok(ids(D.list({ deeds, seen: D.emptySeen(), home, gold: { bank: 1000, carried: 2000 } }, NOW)).includes('upkeep'));
  assert.ok(!ids(D.list({ deeds, seen: D.emptySeen(), home, gold: { bank: 6000, carried: 0 } }, NOW)).includes('upkeep'));
});
test('event only while it runs', () => {
  const s = { deeds: {}, seen: D.emptySeen() };
  assert.ok(!ids(D.list(s, NOW)).some((i) => i.startsWith('event-')));                       // 5 Dec: before it starts
  assert.ok(ids(D.list(s, Date.parse('2026-12-24T10:00:00Z'))).includes('event-stolen-presents'));
});
test('Well Supplied lists kinds still to try', () => {
  const seen = D.emptySeen(); seen.kinds = { draught: 1, ale: 1, tonic: 1, sweet: 1 };
  const n = plain(D.list({ deeds: deedsOf(deed('supplies', 'Well Supplied')), seen }, NOW)).find((x) => x.id === 'supplied');
  assert.match(n.text, /salve/);
  assert.doesNotMatch(n.text, /tonic/);
});

/* ---------- page readers (markup from the real Lodgings and Bank pages, 5 Dec 2026) ---------- */
test('upkeep from the Lodgings page', () => {
  const free = '<div class="lodge-facts"><div><span class="muted small">Max focus</span><b>300</b></div><div><span class="muted small">Your upkeep</span><b>None</b></div></div>';
  assert.equal(D.parseUpkeep(free, NOW), null);
  const paid = '<div class="lodge-facts"><div><span class="muted small">Max focus</span><b>600</b></div><div><span class="muted small">Your upkeep</span><b><span title="4,000g">4k</span> a day</b></div>' +
    '<div><span class="muted small">Next upkeep</span><b>in 5h 30m</b></div></div>';
  assert.deepEqual(plain(D.parseUpkeep(paid, NOW)), { upkeepShare: 4000, dueAt: NOW + 5.5 * 3600e3 });
  const noDue = paid.replace(/<div><span class="muted small">Next upkeep[\s\S]*?<\/div>(?=<\/div>$)/, '');
  assert.deepEqual(plain(D.parseUpkeep(noDue, NOW)), { upkeepShare: 4000, dueAt: null });
});
test('bank balance from the Bank page', () => {
  assert.equal(D.parseBank('<section class="card center"><div class="big-number">0g</div><div class="muted">In the bank</div></section>'), 0);
  assert.equal(D.parseBank('<div class="big-number"><span title="1,234,567g">1.2m</span></div><div class="muted">In the bank</div>'), 1234567);
  assert.equal(D.parseBank('<div class="big-number">5g</div><div class="muted">On hand</div>'), null);
});

/* ---------- Marketplace: a sale or buy counts for the deeds only when worth 1,000g or more in all ---------- */
test('1,000g rule', () => {
  assert.deepEqual(plain(D.saleCounts(600, 1)), { counts: false, minQty: 2 });
  assert.equal(D.saleCounts(1000, 1).counts, true);
  assert.equal(D.saleCounts(250, 4).counts, true);
  assert.equal(D.saleCounts(0, 3).counts, false);
});
test('sold items from Marketplace history (real markup)', () => {
  const row = (tag, name, qty, each) => `<tr><td class="muted small" title="5 Dec 2026, 16:12">1h ago</td><td><span class="tag tag-good">${tag}</span></td>` +
    `<td><a href="market?view=1"><img src="x.png" alt="" class="emo"> ${name}</a></td><td class="num">${qty}</td><td>${each}</td><td>1g<div class="muted small">after 1g tax</div></td><td><a class="plink" href="profile/1">X</a></td></tr>`;
  const html = `<table class="table market-history"><thead><tr><th>When</th></tr></thead><tbody>${row('Sold', 'Millpond Pearl', 1, '950g')}${row('Sold', 'Boar Bristle', 2, '600g')}${row('Bought', 'Fey Dust', 5, '1.2k')}</tbody></table>`;
  assert.deepEqual(plain(D.parseSoldHistory(html)), ['Boar Bristle']);
});

/* ---------- final review fixes ---------- */
test('nudge links go to real pages', () => {
  const s = { deeds: deedsOf(deed('grounds', 'Wanderer', { cur: 0, goal: 5 }), deed('boss_kinds', 'Every Crown', { cur: 0, goal: 3 }), deed('first_supplies', 'Well Supplied')), seen: D.emptySeen(), level: 30 };
  const by = Object.fromEntries(plain(D.list(s, NOW)).map((n) => [n.id, n.link]));
  assert.equal(by.wanderer, 'hunting-grounds');
  assert.equal(by.crown, 'hunting-grounds');
  assert.equal(by.supplied, 'shops/apothecary');
});
test('upkeep warning only while a home deed is open', () => {
  const home = { upkeepShare: 5000, dueAt: NOW + 3 * 3600e3 }, gold = { bank: 0, carried: 0 };
  const done = deedsOf(deed('home', 'Homeowner', { done: true }), deed('upgrades', 'Home Comforts', { done: true }));
  assert.ok(!ids(D.list({ deeds: done, seen: D.emptySeen(), home, gold }, NOW)).includes('upkeep'));
  const openOne = deedsOf(deed('home', 'Homeowner', { done: true }), deed('upgrades', 'Home Comforts'));
  assert.ok(ids(D.list({ deeds: openOne, seen: D.emptySeen(), home, gold }, NOW)).includes('upkeep'));
});
test('sell form hint', () => {
  const stall = { cur: 3, goal: 10 }, jack = { cur: 4, goal: 10 };
  assert.deepEqual(plain(D.sellHint({ each: 600, qty: 1, name: 'Bow', listAdvised: true, stall, jack, sold: {} })), ["Under 1,000g in all · won't count for Stallkeeper"]);
  assert.deepEqual(plain(D.sellHint({ each: 600, qty: 3, name: 'Bow', listAdvised: true, stall, jack, sold: {} })),
    ['Counts for Stallkeeper if a buyer takes 2+', 'New kind for Jack of All Wares (4/10)']);
  assert.deepEqual(plain(D.sellHint({ each: 600, qty: 3, name: 'Bow', listAdvised: false, stall: null, jack, sold: {} })), []);   // merchant advice: never nudge to list
  assert.deepEqual(plain(D.sellHint({ each: 2000, qty: 1, name: 'Bow', listAdvised: true, stall, jack, sold: { Bow: 1 } })), []);
});
test('bank balance from the API profile needs a bank gold key', () => {
  assert.equal(D.bankFromProfile({ data: { gold: { carried: 10, bank: 5000 } } }), 5000);
  assert.equal(D.bankFromProfile({ data: { bank_slots: 12, gold_bank: 700 } }), 700);
  assert.equal(D.bankFromProfile({ data: { bank_slots: 12 } }), null);
});

/* ---------- Don't miss is only for what you can miss (20 Dec 2026) ---------- */
test('progress hints with no hurry are tips, not Don\'t miss', () => {
  const seen = D.emptySeen(); seen.grounds = { 'Nullvald Outskirts': 1, 'Whispering Wildwood': 1 };
  const deeds = deedsOf(deed('grounds', 'Wanderer', { cur: 2, goal: 5 }), deed('boss_kinds', 'Every Crown', { cur: 0, goal: 3 }), deed('supplies', 'Well Supplied'),
    deed('pd', "Daisy's Friend"));
  const l = plain(D.list({ deeds, seen, level: 60, pets: { day: '2026-12-24', daisy: 3 } }, Date.parse('2026-12-24T10:00:00Z')));
  const tips = l.filter((n) => n.tip).map((n) => n.id).sort(), timed = l.filter((n) => !n.tip).map((n) => n.id).sort();
  assert.deepEqual(tips, ['crown', 'supplied', 'wanderer']);
  assert.deepEqual(timed, ['event-stolen-presents', 'pet-daisy']);
  for (const n of l.filter((x) => !x.tip)) assert.ok(n.until || n.urgency >= 2, `${n.id} has a deadline`);
});
test('the upkeep warning names the home deed it belongs to', () => {
  const home = { upkeepShare: 5000, dueAt: NOW + 3 * 3600e3 }, gold = { bank: 0, carried: 0 };
  const deeds = { 1: { id: 1, name: 'Homeowner', done: true }, 2: { id: 2, name: 'Home Comforts', done: false } };
  const n = D.list({ deeds, seen: D.emptySeen(), home, gold }, NOW).find((x) => x.id === 'upkeep');
  assert.equal(n.deed, 'Home Comforts');
});
