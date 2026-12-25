/* Your home (shared/home.js): reading the Lodgings page, and what each improvement or move would give and cost */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, plain, NOW } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/planner.js', 'shared/home.js', 'shared/goals.js']);
const H = S.NT.home, G = S.NT.goals;
const PAGE = fs.readFileSync(path.join(__dirname, 'pages', 'lodgings-home.html'), 'utf8');

test('the Lodgings page: home, focus, upkeep, improvements, trade-in and the game\'s prices', () => {
  const r = plain(H.parse(PAGE, NOW));
  assert.equal(r.name, 'Room at the Copper Kettle');
  assert.equal(r.maxFocus, 465);
  assert.equal(r.upkeepShare, 1000);
  assert.equal(r.dueAt, 1796488620000);               // the exact time from data-countdown
  assert.match(r.shared, /lives here with you/);
  assert.deepEqual(r.built, { study: false, garden: true, bathhouse: false, staff: false });
  assert.deepEqual(r.improvements.find((i) => i.key === 'bathhouse'), { key: 'bathhouse', built: false, focus: 15, pct: 1, price: 15000, logs: 30, wood: 'Ash Log', have: 12 });
  assert.equal(r.tradeIn, 82500);
  assert.deepEqual(r.forSale.map((h) => [h.name, h.price, h.pct]), [['Cot in the Common Hall', null, -3], ['Room at the Copper Kettle', null, null],
    ['Terrace House', 517500, 4], ['Townhouse', 1920000, 9], ["Merchant's House", 4920000, 15]]);
});
test('the free cot, as on a new adventurer\'s page: no upkeep and nothing to improve', () => {
  const cot = '<section class="card lodge-head"><div class="lodge-main"><h2>Cot in the Common Hall</h2></div><div class="lodge-facts"><div><span class="muted small">Max focus</span><b>100</b></div><div><span class="muted small">Your upkeep</span><b>None</b></div></div></section>';
  const r = plain(H.parse(cot, NOW));
  assert.deepEqual([r.name, r.maxFocus, r.upkeepShare, r.dueAt], ['Cot in the Common Hall', 100, 0, null]);
  assert.deepEqual(r.built, {});
  assert.ok(!H.options(r, 100).some((o) => o.kind === 'improve'));
  assert.equal(H.parse('<p>no home here</p>'), null);
});
test('improvement logs follow the wiki table', () => {
  const at = (home, imp) => H.logsFor(H.homeBy(home), H.impBy(imp));
  assert.deepEqual(['Study', 'Garden', 'Bathhouse', 'Household staff'].map((i) => at('Terrace House', i)), [25, 25, 38, 63]);
  assert.deepEqual(['Study', 'Bathhouse', 'Household staff'].map((i) => at("Merchant's House", i)), [35, 53, 88]);
  assert.deepEqual(['Study', 'Bathhouse', 'Household staff'].map((i) => at('The Sunspire above Crown Hill', i)), [60, 90, 150]);
});
test('options: improvements left, and moves that leave the improvements behind', () => {
  const r = H.parse(PAGE, NOW), o = H.options(r, 465);
  assert.deepEqual(plain(o.filter((x) => x.kind === 'improve').map((x) => [x.name, x.focus, x.cash, x.logs.need, x.logs.have])),
    [['Study', 480, 10000, 20, 0], ['Bathhouse', 480, 15000, 30, 12], ['Household staff', 495, 25000, 50, 0]]);
  // 465 = 150 home + 15 Garden + 300 that moves with you (Boons, guild hall). A Terrace House: 250 + 300 = 550, not 565.
  const t = o.find((x) => x.name === 'Terrace House');
  assert.equal(t.focus, 550);
  assert.equal(t.cash, 517500);                       // what the game asks
  assert.equal(t.lost, 517500 - (0.75 * 600e3 - 82500));   // = a quarter of its price
  assert.equal(t.lost, 150000);
  assert.equal(t.upkeep, 2000);
  for (const x of o.filter((y) => y.kind === 'improve')) assert.equal(x.lost, 0.25 * x.cash);
});
test('without the page\'s prices, the trade-in counts the improvements too', () => {
  const o = H.options({ name: 'Townhouse', built: { study: true, garden: true, bathhouse: true, staff: true } }, 600);
  const m = o.find((x) => x.name === "Merchant's House");
  assert.equal(m.focus, 600);                         // a full Townhouse is 600: a bare Merchant's House adds nothing
  assert.equal(m.cash, 5e6 - 0.75 * 3.2e6);    // paid 2m + 60% for the four improvements
  assert.equal(m.lost, 0.25 * 5e6);
});
test('debt: no focus from the home, so 100 plus what moves with you', () => {
  assert.equal(H.debtFocus(H.parse(PAGE, NOW), 465), 400);
  assert.equal(H.debtFocus({ name: 'Townhouse' }, 600), null);   // improvements not read: don't guess
});
test('where gold buys training: improvements listed, real focus, and the cost you don\'t get back', () => {
  const r = G.statOptions({ maxFocus: 465, home: H.parse(PAGE, NOW), prog: 2.8, energyMax: 150, energyDay: 720, gold: 512177 });
  const by = (n) => r.opts.find((o) => o.name === n);
  assert.ok(by('Study') && by('Bathhouse') && by('Household staff'));
  assert.match(by('Terrace House').note, /465 → 550/);
  assert.equal(by('Terrace House').price, 517500);
  assert.equal(by('Terrace House').per30, (150000 + 30 * 2000) / (30 * by('Terrace House').extraDay));
  assert.equal(by('Battlefield Conditioning').lost, 350e3);   // a programme is paid once, nothing comes back
  assert.match(G.statLine(by('Study')), /for 10k \+ 20 Ash Log \(you have 0\) \(7,500g back if you move or sell\)/);
  assert.ok(by('Study').per30 < by('Terrace House').per30);
  for (let i = 1; i < r.opts.length; i++) assert.ok(r.opts[i - 1].per30 <= r.opts[i].per30);
});
test('a move that adds no focus is named, not ranked', () => {
  const r = G.statOptions({ maxFocus: 600, home: { name: 'Townhouse', built: { study: true, garden: true, bathhouse: true, staff: true } }, prog: 1, energyMax: 100 });
  assert.deepEqual(plain(r.noGain), ["Merchant's House"]);
  assert.ok(r.opts.some((o) => o.name === 'Grand Townhouse on Lantern Row'));
});
