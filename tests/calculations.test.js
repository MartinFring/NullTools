/* The sums behind the advice (v0.57.0 review): exact gold, what you can really spend, what a haul really sells for,
 * win chances that follow your strength, courage estimates, and a "normal day" that is a real day. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, NOW, PC_FILES } = require('./load');

const S = load([...PC_FILES, 'shared/home.js', 'shared/goals.js', 'tierlist/stats.js']);
const NT = S.NT, P = NT.planner;
const build = (r = {}) => NT.playerContext.build(r);
const near = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} is not about ${b}`);

/* ---------- exact gold amounts ---------- */
test('a shortened gold amount is read exactly from its title', () => {
  assert.match(NT.exactGold('<b><span title="15,412g">15.4k</span></b>'), />15,412g</);
  assert.match(NT.exactGold('<span class="x" title="15,412g">15.4k g</span>'), />15,412g</);
  assert.equal(NT.stripTags(NT.exactGold('<span title="15,412g">15.4k</span> g on hand')), '15,412g on hand');
  assert.equal(NT.exactGold('<span title="4 Dec 2026, 02:43">1h</span>'), '<span title="4 Dec 2026, 02:43">1h</span>');
});
test('gold on hand, merchant prices, buy orders and sales read the exact amount, or "k g" when there is none', () => {
  assert.equal(NT.parseGoldOnHand('<p><span title="15,412g">15.4k</span> on hand</p>'), 15412);
  assert.equal(NT.parseGoldOnHand('<p>15.4k g on hand</p>'), 15400);
  const inv = (price) => NT.parseInventory(`<div class="item-row" id="item-9" data-suggest-name="Relic" data-suggest-meta="×1 · Loot">Sell to merchants (${price} each)</div>`)[0].merchant;
  assert.equal(inv('21.6k g'), 21600);
  assert.equal(inv('<span title="21,640g">21.6k g</span>'), 21640);
  const list = (buy) => NT.parseMarketList(`<tr data-type="material" data-suggest-name="Relic" data-suggest-icon="x"><td><a href="market?view=9">Relic</a></td><td><b>1g</b></td><td>1</td><td>Up to ${buy}<div>wants 1</div></td></tr>`)[9].buyOrder;
  assert.equal(list('21.6k g'), 21600);
  assert.equal(list('<span title="21,640g">21.6k g</span>'), 21640);
  const sale = (price) => NT.parseMarketView(`<h3>Latest sales</h3><table><tr><td title="4 Dec 2026, 02:43">1d</td><td class="num">2</td><td>${price}</td></tr></table>`).sales[0].price;
  assert.equal(sale('21.6k g'), 21600);
  assert.equal(sale('<span title="21,640g">21.6k g</span>'), 21640);
  const g = NT.parseGuild('<div class="card mission"><div class="muted small">Hunt · <span></span></div><b>Slay 3 × Wolf</b><div class="small">0 / 3 · <span class="tag">12.5k g</span> <span class="tag">14 XP</span></div></div>');
  assert.equal(g.missions[0].gold, 12500);
});
test('an ask to undercut: the exact title, else the lowest amount the rounded text can mean', () => {
  assert.equal(NT.askPrice('2,962', null), 2962);
  assert.equal(NT.askPrice('15.4k', '15,412g'), 15412);
  assert.equal(NT.askPrice('15.4k', null), 15350);
  assert.equal(NT.askPrice('1.25m', ''), 1245000);
});

/* ---------- what you can spend ---------- */
test('the Bank counts as spendable gold: the game takes carried gold first, then the Bank', () => {
  const pc = build({ nt_gold: { g: 3000 }, nt_bankgold: { g: 90000, at: NOW - 3600e3 } });
  assert.equal(pc.gold, 3000);
  assert.equal(pc.bankGold, 90000);
  assert.equal(pc.funds, 93000);
  assert.ok(NT.playerContext.KEYS.includes('nt_bankgold'));
});
test('a Bank amount read more than a week ago is not trusted, and unknown carried gold stays unknown', () => {
  assert.equal(build({ nt_gold: { g: 3000 }, nt_bankgold: { g: 90000, at: NOW - 8 * 86400e3 } }).funds, 3000);
  assert.equal(build({ nt_gold: { g: 3000 } }).funds, 3000);
  assert.equal(build({}).funds, null);
});
test('a programme you can pay from the Bank is suggested; "Bank your gold" still looks at carried gold only', () => {
  const rec = { nt_snap: { level: 20, bars: { energy: { cur: 10, max: 100, per: 5, every: 900 }, focus: { cur: 100, max: 100 } } }, nt_gold: { g: 500 }, nt_bankgold: { g: 40000, at: NOW },
    nt_train: { prog: 1.25, next: { name: 'Sparring Bouts', mult: 1.6, price: 25000 } }, nt_inventory: { items: [] } };
  const recs = P.plan(build(rec)).recs;
  assert.ok(recs.some((r) => /^Learn Sparring Bouts/.test(r.title)));
  assert.ok(!recs.some((r) => /^Bank your/.test(r.title)));
});

/* ---------- what a haul sells for ---------- */
const oneBuyer = { 7: { id: '7', name: 'Pelt', shop: 100, buyOrder: 1000, wants: 1 } };
test('one buyer who wants one piece does not set the price of the whole stack', () => {
  const pc = build({ nt_prices: oneBuyer });
  assert.equal(pc.valueOf('Pelt'), 950);
  near(pc.valueOf('Pelt', 10), (950 + 9 * 20) / 10);
});
test('monster loot is valued as a full courage bar of drops', () => {
  const fights = Object.fromEntries([...Array(10)].map((_, i) => [i, { monster: 'Field Rat', won: true, gold: 10, xp: 1, ts: NOW - i * 1e6, items: [{ name: 'Pelt', n: 1 }] }]));
  const pc = build({ nt_prices: oneBuyer, nt_fights: fights, nt_monsters: { 'Field Rat': { courage: 5, win: 1, gMin: 10, gMax: 10, xp: 1 } }, nt_snap: { level: 5, bars: { courage: { cur: 50, max: 50 } } } });
  near(P.huntTable(pc)[0].lootFight, (950 + 9 * 20) / 10);
});
test('spare items are priced for the amount you would sell', () => {
  const pc = build({ nt_prices: { 7: { id: '7', name: "Grimtusk's Tusk", shop: 2000, buyOrder: 5000, wants: 1 } }, nt_snap: { level: 5, bars: {} },
    nt_inventory: { items: [{ id: '7', name: "Grimtusk's Tusk", qty: 10, tradable: true, category: 'Loot', type: 'material', merchant: 400 }] }, nt_cfg: {} });
  const a = NT.items.advise(pc.inv.items[0], pc), r = P.plan(pc).recs.find((x) => x.icon === '🪙');
  if (a.sell) near(NT.parseGold(r.title.match(/~([\d,.]+k?)/)[1]), NT.sellPlan(pc.prices[7], pc.inv.items[0], pc, a.sell).total, 0.05);
  else assert.fail('the fixture item should have spare units: ' + JSON.stringify(a));
});
test('hunting stats value loot by a day of drops, not one unit', () => {
  const fights = Object.fromEntries([...Array(10)].map((_, i) => [i, { monster: 'Field Rat', won: true, gold: 0, xp: 0, ts: NOW - i * 60e3, items: [{ name: 'Pelt', n: 1 }] }]));
  const pc = build({ nt_prices: oneBuyer });
  near(NT.stats.compute(fights, { range: 'all', valueOf: pc.valueOf }).tot.loot, 950 + 9 * 20);
});

/* ---------- spend courage: like with like ---------- */
test('a full courage bar is compared with loot on both sides', () => {
  // the hunt pays 50g gold + a drop worth 200g for 5 courage: 50g per courage with loot, 10 without
  const fights = Object.fromEntries([...Array(10)].map((_, i) => [i, { monster: 'Field Rat', won: true, gold: 50, xp: 1, ts: NOW - i * 1e6, items: [{ name: 'Pelt', n: 1 }] }]));
  const pc = build({ nt_prices: { 7: { id: '7', name: 'Pelt', shop: 1000 } }, nt_fights: fights, nt_monsters: { 'Field Rat': { courage: 5, win: 1, gMin: 50, gMax: 50, xp: 1 } },
    nt_skills: { skills: Object.fromEntries(['Mining', 'Woodcutting', 'Foraging', 'Fishing', 'Trapping'].map((s) => [s, { skill: s, level: 1, tool: 'Worn Tool' }])) },
    nt_snap: { level: 5, bars: { courage: { cur: 50, max: 50 } } }, nt_inventory: { items: [] } });
  const plan = P.plan(pc), spot = plan.gathers.find((s) => s.open);
  assert.ok(spot.vpc < plan.hunts[0].tpc);
  const forced = { ...pc, valueOf: (n, q) => (n === 'Pelt' ? 200 : 40) };   // gathering ~ between gold-only and gold + loot
  const f = P.plan(forced), best = f.gathers.find((s) => s.open);
  assert.ok(best.vpc > f.hunts[0].gpc && best.vpc < f.hunts[0].tpc, `${best.vpc} vs ${f.hunts[0].gpc} / ${f.hunts[0].tpc}`);
  assert.match(f.recs.find((r) => r.icon === '🔥').title, /hunt Field Rat/);
});

/* ---------- win chance ---------- */
const fightsOf = (list) => Object.fromEntries(list.map((won, i) => [i, { monster: 'Field Rat', won, gold: won ? 100 : 0, xp: won ? 10 : 0, ts: NOW - (list.length - i) * 3600e3, items: [] }]));
const winOf = (card, fights) => P.huntTable(build({ nt_monsters: { 'Field Rat': { courage: 5, gMin: 90, gMax: 110, xp: 10, ...card } }, nt_fights: fights }))[0];
test('old losses do not hide that you got stronger: a full-health card leads, fights since then adjust it', () => {
  const old = fightsOf([...Array(30).fill(false), ...Array(10).fill(true)]);
  near(winOf({ win: 0.95, winFull: 0.95, winFullAt: NOW }, old).win, 0.95);
  // 5 losses since the reading: (10 × 0.95 + 0) / 15
  near(winOf({ win: 0.95, winFull: 0.95, winFullAt: NOW - 5.5 * 3600e3 }, fightsOf(Array(5).fill(false))).win, 9.5 / 15);
});
test('without a full-health reading your last 20 fights count, not all of them', () => {
  assert.equal(winOf({ win: 0.5 }, fightsOf([...Array(30).fill(false), ...Array(20).fill(true)])).win, 1);
});
test('gold per fight is what a win pays times the win chance', () => {
  const r = winOf({ win: 0.5, winFull: 0.5, winFullAt: NOW }, fightsOf([...Array(10).fill(false), ...Array(10).fill(true)]));
  near(r.goldFight, 50); near(r.gpc, 10); assert.equal(r.useHist, true);
});
test('reading a card while hurt keeps the full-health chance', () => {
  const full = P.monsterCard({}, { win: 0.9, courage: 5 }, { hp: 1, at: 100 });
  assert.equal(full.winFull, 0.9); assert.equal(full.winFullAt, 100);
  const hurt = P.monsterCard(full, { win: 0.3, courage: 5 }, { hp: 0.2, at: 200 });
  assert.equal(hurt.win, 0.3); assert.equal(hurt.winFull, 0.9); assert.equal(hurt.winFullAt, 100);
  // hurt and still better than the last full reading: you are at least this strong
  assert.equal(P.monsterCard(full, { win: 0.95 }, { hp: 0.5, at: 300 }).winFull, 0.95);
  assert.equal(P.monsterCard({}, { win: 0.3 }, { hp: null, at: 1 }).winFull, undefined);
});

/* ---------- courage estimates ---------- */
test('a gather gives two materials on average, and bonus finds get an estimate', () => {
  const B = S.NT_BESTIARY, all = Object.values(B.GATHER), main = all.find((x) => !x.bonus), bonus = all.find((x) => x.bonus);
  const m = (t, need) => NT.missions.plan({ kind: 'gather', target: t, need, liveHave: 0 }, {});
  assert.equal(m(main.material, 11).courage, 6 * main.courage);
  assert.equal(m(bonus.material, 2).courage, 8 * bonus.courage);
});
test('a hunt mission uses your full-health win chance', () => {
  const r = NT.missions.plan({ kind: 'hunt', target: 'Field Rat', need: 9, liveHave: 0 }, { monsters: { 'Field Rat': { win: 0.3, winFull: 0.9, courage: 4 } } });
  assert.equal(r.courage, 40); assert.ok(!r.warn);
});

/* ---------- a normal day ---------- */
test('a normal day is a day of energy, not one full bar', () => {
  const kit = { max: { energy: 100, courage: 50, focus: 100 }, items: [{ name: 'Stamina Tonic', qty: 8, energy: 25 }] };
  const bar = P.trainGain(100, 100).g;
  near(P.kitAfter({ ...kit, energyDay: 480 }).vsNormal, P.trainGain(300, 100).g / (bar * 4.8));
  near(P.kitAfter({ ...kit, energyDay: 720 }).vsNormal, P.trainGain(300, 100).g / (bar * 7.2));   // supporters refill every 10 minutes
});
test('the programme suggestion uses your own energy refill', () => {
  const T = (every) => P.trainingPlan(build({ nt_train: { prog: 1.25, next: { name: 'Sparring Bouts', mult: 1.6, price: 25000 } }, nt_snap: { bars: { energy: { cur: 0, max: 100, per: 5, every } } } }), { gold: 0, en: { cur: 0, max: 100 }, fo: { cur: 100, max: 100 } }).prog.perExtra;
  near(T(900) / T(600), 1.5);
});
test('Constitution raises the tolerance limit by 5% a rank', () => {
  assert.equal(P.tolLimit({ constitution: 4 }), 6912);
  assert.equal(P.tolLimit({}), 5760);
  assert.equal(P.tolLimit(null), 5760);
});
test('the tables work without a price lookup (every object inherits a valueOf that is not one)', () => {
  const fights = { 1: { monster: 'Field Rat', won: true, gold: 10, xp: 1, ts: NOW, items: [{ name: 'Pelt', n: 1 }] } };
  assert.equal(P.huntTable({ fights, monsters: { 'Field Rat': { courage: 5, win: 1, gMin: 10, gMax: 10, xp: 1 } } })[0].lootFight, 0);
  assert.ok(P.gatherTable({})[0].vpc > 0);
});

/* ---------- read from the live game pages (24 Dec 2026) ---------- */
// the real Training Hall at level 22: 395 focus, Battlefield Conditioning 3.5×, 15 energy; the page says "≈ +24"
const HALL = (est) => `<a data-bar="focus" data-label="Focus" data-cur="395" data-max="465"></a>
  <div class="gym-meta"><div><b class="focus-mult">×1.80</b><span>Focus</span></div><div><b>3.5×</b><span>gains</span></div></div>
  <section class="card amount-picker" data-train-est="${est.replace(/"/g, '&quot;')}"></section>
  <div class="train-est small" data-train-mult="1.0251" data-train-stat="Strength">≈ <b>+24</b> Strength</div>`;
const EST = '{"m":[0,7.685,15.361,23.024],"s":[0,59.054,117.976,176.698],"w":0.0866}';
test('the focus curve matches every value in the wiki table and the Training Hall', () => {
  for (const [f, x] of [[0, 1], [100, 1.35], [250, 1.63], [500, 1.9], [1000, 2.2], [2000, 2.52], [3000, 2.72], [395, 1.8]]) assert.equal(NT.focusMult(f).toFixed(2), x.toFixed(2), `focus ${f}`);
  assert.equal(P.focusMult(-5), 1);
});
test('the Training Hall tells NullTools what a session gives, so nobody has to calibrate', () => {
  const t = NT.parseTraining(HALL(EST));
  near(t.gain, 7.685 * 1.0251, 0.0001);
  const base = NT.calBase(NT.calFromTraining(t), 1);
  // worked back to a whole Train max it must say what the game says: 23.6, shown as 24
  const R = P.calcTraining({ energy: 15, focus: 395, prog: 3.5, discipline: 1, base });
  assert.equal(R.stats, 24);
  near(R.rows.reduce((a, r) => a + r.stats, 0), 23.024 * 1.0251, 0.001);
});
test('no energy, or an older page: no gain is read and what was known stays', () => {
  assert.equal(NT.calFromTraining(NT.parseTraining(HALL('{"m":[0],"s":[0],"w":0.0866}'))), null);
  assert.equal(NT.calFromTraining(NT.parseTraining(HALL('null'))), null);
  assert.equal(NT.calFromTraining(null), null);
});
test('Discipline read after the Training Hall is not counted twice', () => {
  const pc = build({ nt_cal: NT.calFromTraining(NT.parseTraining(HALL(EST))), nt_boons: { ranks: { discipline: 10 } } });
  near(pc.cal.base * 1.05 * 3.5 * NT.focusMult(395), 7.685 * 1.0251, 0.0001);
});
test('a Train max is rounded up once, not once per session', () => {
  assert.equal(P.calcTraining({ energy: 500, focus: 0, prog: 1, base: 1.1 }).stats, 110);
});
test('the fight log place is only the place, not how long ago', () => {
  const row = `<table class="table fight-table"><tr><td><img src="a.png" title="Dryad Warden"> Dryad Warden<div class="muted small">Whispering Wildwood<span class="show-sm"> · 9h 37m ago</span></div></td>
    <td>Won</td><td>1,454g · 58 XP</td><td title="24 Dec 2026, 13:19">9h 37m ago</td><td><a href="fight?b=1">Report</a></td></tr></table>`;
  assert.equal(NT.parseFightLog(row).rows[0].region, 'Whispering Wildwood');
  const old = { 1: { id: '1', region: 'Whispering Wildwood · 9h 37m ago', gold: 5, items: [] } };
  NT.repairFights(old); assert.equal(old[1].region, 'Whispering Wildwood');
});
test('journey times count the seconds: 6 min 48s is 15% quicker than 8 min, not 25%', () => {
  const B = S.NT_BESTIARY;
  assert.equal(B.minutesIn('Travel · 6 min 48s'), 6.8);
  assert.equal(B.minutesIn('Travel · 17 min'), 17);
  assert.equal(B.minutesIn('Walk out · no travel time'), null);
  const shown = { wildwood: B.minutesIn('6 min 48s'), coast: B.minutesIn('10 min 12s') };
  assert.equal(B.travelFactor(shown), 0.85);
});
