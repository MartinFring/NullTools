/* Bosses: who is awake, when you can claim one again, and when the next is likely (only when the sightings back it) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, NOW, PC_FILES } = require('./load');
const FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/bosses.js'];
const S = load(FILES), BO = S.NT.bosses;
const T = NOW / 1000, MIN = 60, H = 3600;
const GRIM = 'Grimtusk the Boar King', THORN = 'The Thornmother', SALT = 'Captain Saltbones';

test('the bosses above the menu are read: name, place, how many are left and when it leaves', () => {
  const end = T + 40 * MIN;
  const html = '<a data-bar="energy" data-cur="5" data-max="100"></a>' +
    `<a class="nav-boss" href="hunting-grounds" title="Boss awake: ${SALT} in The Sunken Coast (level 32), 3 of 5 left"><b class="nav-boss-name">x</b> <span data-countdown="${end}">40m</span></a>` +
    `<a class="nav-boss" href="hunting-grounds" title="Boss awake: ${THORN} in Whispering Wildwood (level 19)"><span data-countdown="${end}">40m</span></a>`;
  const b = plain(S.NT.parseSnapshot(html).bosses);
  assert.deepStrictEqual(b[0], { name: SALT, region: 'The Sunken Coast', level: 32, left: 3, total: 5, end, href: 'hunting-grounds' });
  assert.equal(b[1].name, THORN); assert.equal(b[1].left, null);
});

test('one appearance is stored once, however often it is seen', () => {
  let log = BO.note(null, { bosses: [{ name: SALT, end: T + 1800 }] });
  assert.deepStrictEqual(plain(log.wakes[SALT]), [T - 1800]);
  assert.equal(BO.note(log, { bosses: [{ name: SALT, end: T + 1801 }] }), null, 'nothing new: nothing to save');
  log = BO.note(log, { bosses: [{ name: SALT, end: T + 1800 + 3 * H }] }, T + 3 * H);
  assert.equal(log.wakes[SALT].length, 2);
});
test('a boss line without a real name or time is not a sighting', () => {
  assert.equal(BO.note(null, { bosses: [{ name: 'The Hollow King', end: T + 60 }, { name: SALT, end: 0 }, { name: SALT, end: T + 9 * H }] }), null);
});

test('recent boss kills: which boss, when, and whether you were one of the slayers', () => {
  const html = '<section class="card"><h2>Recent boss kills</h2><ul class="events">' +
    `<li><span class="muted small">17m 31s ago</span><div><img title="${SALT}"> <b>${SALT}</b> in The Sunken Coast: slain by <a class="plink" href="profile/12">Aldo</a>.</div></li>` +
    `<li><span class="muted small">1h 2m ago</span><div><b>${GRIM}</b> in Nullvald Outskirts: 2 of 3 slain by <a class="plink" href="profile/7">Bryn</a> and <a href="profile/12">Aldo</a>.</div></li></ul></section>`;
  const k = plain(BO.parseKills(html, '7', T));
  assert.deepStrictEqual(k, [{ name: SALT, at: T - 1051, mine: false }, { name: GRIM, at: T - 3720, mine: true }]);
  assert.deepStrictEqual(plain(BO.parseKills('<h2>Other</h2><ul><li>x</li></ul>', '7', T)), []);
});

test('your own kills in My log give the exact time', () => {
  const html = `<ul class="events"><li><span class="muted small" title="5 Dec 2026, 11:42">2h ago</span><div>Slew the boss ${THORN}: +900g, +22 experience.</div></li></ul>`;
  assert.deepStrictEqual(plain(BO.parseOwnKills(html)), [{ name: THORN, at: Date.UTC(2026, 11, 5, 11, 42) / 1000 }]);
});

const pc = (o = {}) => ({ snap: { level: 22, bosses: [], bars: {} }, monsters: {}, fights: {}, bossLog: null, here: null, travelSpeed: 1, ...o });
const awake = (name, region, leftMin) => ({ name, region, level: 32, left: 1, total: 1, end: T + leftMin * MIN, href: 'hunting-grounds' });
const row = (p, name) => BO.status(p, T).find((b) => b.name === name);

test('only bosses within reach: up to 5 levels above you, not outgrown (more than 15 below)', () => {
  assert.deepStrictEqual(plain(BO.status(pc({ snap: { level: 28, bosses: [] } }), T).map((b) => b.name)), [THORN, SALT]);
  assert.deepStrictEqual(plain(BO.status(pc({ snap: { level: 3, bosses: [] } }), T).map((b) => b.name)), [GRIM]);
});
test('a won boss fight means a 4 hour wait for that boss only; a loss does not', () => {
  const fights = { 1: { monster: THORN, boss: true, won: true, ts: (T - H) * 1000 }, 2: { monster: GRIM, boss: true, won: false, ts: (T - H) * 1000 } };
  const p = pc({ snap: { level: 18, bosses: [] }, fights });
  assert.equal(row(p, THORN).claimAt, T + 3 * H);
  assert.equal(row(p, GRIM).claimAt, null);
});
test('the same claim read twice (fight page, then the kill list) keeps the first time', () => {
  const log = BO.note(null, { kills: [{ name: THORN, at: T - H, mine: true }] });
  assert.equal(BO.note(log, { kills: [{ name: THORN, at: T - 600, mine: true }] }).claims[THORN], T - H);
  assert.equal(row(pc({ bossLog: { claims: { [THORN]: T - 600 } }, fights: { 1: { monster: THORN, boss: true, won: true, ts: (T - H) * 1000 } } }), THORN).claimAt, T + 3 * H);
});
test('win chance: the card first, else your own fights, else unknown', () => {
  assert.equal(row(pc({ monsters: { [THORN]: { win: 0.7 } } }), THORN).win, 0.7);
  const fights = Object.fromEntries([1, 2, 3, 4].map((i) => [i, { monster: THORN, boss: true, won: i > 1, ts: (T - i * 86400) * 1000 }]));
  assert.equal(row(pc({ fights }), THORN).win, 0.75);
  assert.equal(row(pc(), THORN).win, null);
});
test('travel: nothing when you are there, through the city at most when you are elsewhere', () => {
  assert.equal(row(pc({ here: { node: 'wildwood' } }), THORN).travel, 0);
  assert.equal(row(pc({ here: { node: 'city' } }), THORN).travel, 8);
  assert.equal(row(pc({ here: { node: 'coast' } }), THORN).travel, 20);
});
test('an awake boss shows until its hour is up', () => {
  assert.equal(row(pc({ snap: { level: 30, bosses: [awake(SALT, 'The Sunken Coast', 20)] } }), SALT).awake.end, T + 20 * MIN);
  assert.equal(row(pc({ snap: { level: 30, bosses: [awake(SALT, 'The Sunken Coast', -1)] } }), SALT).awake, null);
});

/* ---- time windows ---- */
const seq = (gaps, start = T - 5 * 86400) => gaps.reduce((a, g) => [...a, a[a.length - 1] + g], [start]);
// a repeatable pseudo-random row, so the test is the same every run
const rnd = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('regular gaps: a window around the next one, with how many sightings it rests on', () => {
  const r = rnd(3), w = seq([...Array(13)].map(() => 4 * H + (r() - 0.5) * 16 * MIN));
  const last = w[w.length - 1], p = BO.predict(w, last + 2 * H);
  assert.ok(p, 'a window');
  assert.equal(p.n, 14);
  assert.ok(p.from < last + 4 * H && p.to > last + 4 * H, 'around 4 h after the last');
  assert.ok(p.to - p.from <= H, 'an hour wide at most');
});
test('regular gaps with some appearances missed still work', () => {
  const r = rnd(9), w = seq([1, 2, 1, 1, 3, 1, 2, 1, 1, 1, 2, 1, 1].map((k) => k * 3 * H + (r() - 0.5) * 10 * MIN));
  const last = w[w.length - 1], p = BO.predict(w, last + H);
  assert.ok(p && p.from < last + 3 * H && p.to > last + 3 * H);
});
test('too few sightings: no window', () => assert.equal(BO.predict(seq([4 * H, 4 * H, 4 * H, 4 * H]), T), null));
test('random gaps: no window (at most a rare fluke)', () => {
  let shown = 0;
  for (let s = 1; s <= 200; s++) { const r = rnd(s * 7919), w = seq([...Array(20)].map(() => (1.2 + r() * 5) * H)); if (BO.predict(w, w[w.length - 1] + H)) shown++; }
  assert.ok(shown <= 6, `${shown} of 200 random schedules gave a window`);
});
test('no sighting for days: the old rhythm is not trusted', () => {
  const w = seq([...Array(14)].map(() => 4 * H));
  assert.equal(BO.predict(w, w[w.length - 1] + 3 * 86400), null);
});
test('a window that has passed without a sighting moves on to the next one', () => {
  const w = seq([...Array(14)].map(() => 4 * H)), last = w[w.length - 1];
  const p = BO.predict(w, last + 5 * H);
  assert.ok(p.from > last + 7 * H && p.to < last + 9 * H);
});

/* the live page, 25 Dec 2026 */
const bossCard = (win, extra = '') => `<div class="card quest monster boss-card"><div class="monster-icon"><img title="${THORN}"></div><div class="quest-main">
  <h3>${THORN} <span class="tag tag-gold">BOSS</span> <span class="muted small">Lv 19</span></h3><div class="quest-meta">
  <span class="tag"><img src="assets/icons/courage.png?v=1" alt="🔥"> 14</span> <span class="tag"><img src="assets/icons/gold.png?v=1" alt="🪙"> 11k g–17k g</span>
  <span class="tag"><img src="assets/icons/ui/sparkle.png?v=1" alt="✨"> 228 XP</span>${extra}</div></div>
  <div class="quest-side"><div class="threat threat-easy" title="Estimated">Easy<small>~${win}% win</small></div></div></div><div class="monster-list"></div>`;
test("the boss's own card on the Hunting Grounds: courage and win chance", () => {
  assert.deepStrictEqual(plain(BO.parseCard(bossCard(97))), { name: THORN, lvl: 19, courage: 14, win: 0.97, boss: true });
  assert.equal(BO.parseCard('<div class="monster-list"></div>'), null);
});
test('a boss card never turns up among the monsters to hunt', () => {
  const P = load(PC_FILES).NT.planner;
  assert.deepStrictEqual(plain(P.huntTable({ monsters: { [THORN]: { ...BO.parseCard(bossCard(97)), gMin: 9000, gMax: 9000 } }, fights: {}, level: 20 })), []);
});
test('"Boss slain" in the fight log is a win, also in fights stored before', () => {
  const html = `<table class="table fight-table"><tr><td><img src="a.png" title="${THORN}"> ${THORN} <span class="tag tag-gold">Boss</span><div class="muted small">Whispering Wildwood</div></td><td class="good">Boss slain</td><td>900g</td><td title="5 Dec 2026, 11:42">2h ago</td><td><a href="fight?b=1">Report</a></td></tr></table>`;
  const f = S.NT.parseFightLog(html).rows[0];
  assert.equal(f.won, true); assert.equal(f.boss, true);
  const old = { boss: true, result: 'Boss slain', won: false, items: [], ts: 1, utc: 1 };
  assert.ok(S.NT.repairFight(old)); assert.equal(old.won, true);
});
