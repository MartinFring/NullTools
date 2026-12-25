/* Sell advice and deals (NT.sellPlan, NT.dealFor): the cases that were wrong before 0.34.1. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, NOW, PC_FILES } = require('./load');

const NT = load(PC_FILES).NT;
const H = 3600e3;
// [hours ago, qty, price each] → the market page's "Latest sales"
const sales = (rows) => rows.map(([h, qty, price]) => ({ ts: NOW - h * H, qty, price }));
const every = (n, hours, qty, price) => Array.from({ length: n }, (_, i) => [1 + i * hours, qty, price]);
// a Player context from a storage record: the default settings (14 market days, 20% deals, no Haggler) unless given
const pc = (record = {}) => NT.playerContext.build(record);

test('a big stack that sells fast is listed whole, not 20 units', () => {
  const p = { shop: 100, cheapest: 52, forSale: 40, sales: sales(every(25, 6, 15, 50)) };
  const pl = NT.sellPlan(p, null, pc(), 300);
  assert.equal(pl.listQty, 300);
  assert.equal(pl.merchQty, 0);
  assert.ok(pl.eta <= 7);
});

test('starter loot that barely sells still goes to merchants', () => {
  const p = { shop: 10, cheapest: 6, forSale: 200, sales: sales([[10, 1, 6], [50, 2, 5], [120, 1, 6]]) };
  const pl = NT.sellPlan(p, null, pc(), 20);
  assert.equal(pl.route, 'merchants');
  assert.equal(pl.listQty, 0);
});

test('a rare item with steady trades is listed at the low end, not dumped at merchants', () => {
  const p = { shop: 2000, cheapest: 5300, forSale: 1, sales: sales([[20, 1, 5200], [60, 1, 4900], [130, 1, 5100], [300, 1, 5000]]) };
  const pl = NT.sellPlan(p, null, pc(), 1);
  assert.equal(pl.listQty, 1);
  assert.ok(pl.rare);
  assert.equal(pl.net, Math.floor(Math.min(4900, 2000 * 3) * 0.95));   // low end of real trades, after tax
});

test('a rare item with wild prices is not trusted', () => {
  const p = { shop: 2000, sales: sales([[20, 1, 9000], [60, 1, 2500], [130, 1, 15000]]) };
  assert.equal(NT.sellPlan(p, null, pc(), 1).listQty, 0);
});

test('merchants pay 20% rounded down', () => {
  assert.equal(NT.merchantPrice({ shop: 13 }), 2);
  assert.equal(NT.merchantPrice({ shop: 2500 }), 500);
});

test('the Haggler rank from the Boons page lowers the tax', () => {
  assert.equal(NT.taxRate(pc({ nt_boons: { ranks: { haggler: 10 } } })), 0);
  assert.equal(NT.taxRate(pc({ nt_boons: null })), 0.05);
  assert.equal(NT.taxRate(pc({ nt_cfg: { haggler: 4 } })), 0.03);
});

test('an offer under the merchant price is a certain deal, even without sales', () => {
  const d = NT.dealFor({ name: 'Ore', shop: 500, cheapest: 60 }, pc());
  assert.equal(d.kind, 'flip');
  assert.equal(d.profit, 40);
});

test('a steady seller under its fair price is a deal; a falling one is judged on recent sales', () => {
  const steady = { name: 'Hide', shop: 100, cheapest: 70, sales: sales(every(20, 6, 10, 100)) };
  const d = NT.dealFor(steady, pc());
  assert.equal(d.kind, 'market');
  assert.equal(Math.round(d.off * 100), 30);
  // older sales at 100, the newest third at 72: an offer at 70 is no deal
  const falling = { name: 'Hide', shop: 100, cheapest: 70, sales: sales([...every(8, 4, 10, 72), ...every(14, 6, 10, 100).map(([h, q, pr]) => [h + 40, q, pr])]) };
  assert.equal(NT.dealFor(falling, pc()), null);
});

test('a rare item under every real sale of the last 30 days is a deal', () => {
  const p = { name: 'Trophy', shop: 2000, cheapest: 3000, sales: sales([[20, 1, 5200], [60, 1, 4900], [130, 1, 5100]]) };
  const d = NT.dealFor(p, pc());
  assert.equal(d.kind, 'rare');
  assert.ok(d.off > 0.35);
  // an offer above the lowest sale is not
  assert.equal(NT.dealFor(Object.assign({}, p, { cheapest: 4950 }), pc()), null);
});

test('no deal from a 7-day average polluted by a gold-moving trade', () => {
  // the game's average says 600g, but real trades sit at 150g: an offer at 300g is twice the real price
  const p = { name: 'Stinger', shop: 90, cheapest: 300, avg7: 600, sold7: 60, sales: sales([...every(20, 6, 3, 150), [3, 1, 10600]]) };
  assert.equal(NT.dealFor(p, pc()), null);
});

test('an item you keep (Bank or keep-all) with a cheap offer is still a buy deal, never a flip or resale', () => {
  // under what merchants pay (80g) and 30% under its fair price: a flip for anyone else
  const hide = { name: 'Hide', shop: 400, cheapest: 70, sales: sales(every(20, 6, 10, 100)) };
  assert.equal(NT.dealFor(hide, pc()).kind, 'flip');
  for (const rec of [{ nt_keepall: ['Hide'] }, { nt_bank: { jump: [{ name: 'Hide', qty: 3 }], later: [] } }]) {
    const d = NT.dealFor(hide, pc(rec));
    assert.equal(d.kind, 'market');
    assert.equal(Math.round(d.off * 100), 30);
    assert.equal(d.profit, null);   // no resale figure: you are keeping it
    assert.deepEqual([...NT.findDeals({ 1: hide }, pc(rec)).map((x) => x.kind)], ['market']);
  }
});

test('findDeals lists certain profit first', () => {
  const list = NT.findDeals({
    1: { name: 'Hide', shop: 100, cheapest: 50, sales: sales(every(20, 6, 10, 100)) },
    2: { name: 'Ore', shop: 500, cheapest: 90 },
  }, pc());
  assert.deepEqual([...list.map((d) => d.kind)], ['flip', 'market']);
});
test('fight log: shortened gold "11.7k g" is gold, not loot, and old fights are repaired (19 Dec 2026)', () => {
  const f = { id: 1, gold: 0, xp: 10, items: [{ name: '11.7k g', n: 1 }, { name: '1.5m g', n: 1 }, { name: 'Wisp Lantern', n: 1 }] };
  assert.equal(NT.repairFight(f), true);
  assert.equal(f.gold, 11700 + 1500000);
  assert.deepEqual(f.items.map((x) => x.name), ['Wisp Lantern']);
  assert.equal(NT.repairFight(f), false);
});
test('market: "Merchants pay 6g" (since 9 Dec 2026) gives the shop value, "Shop value 90g" still works', () => {
  assert.deepEqual({ ...NT.shopOf('Ash Log Merchants pay 6g') }, { merchant: 6, shop: 30 });
  assert.deepEqual({ ...NT.shopOf('Merchants pay 21.6k g') }, { merchant: 21600, shop: 108000 });
  assert.deepEqual({ ...NT.shopOf('Shop value 90g') }, { shop: 90 });
  assert.equal(NT.merchantPrice({ merchant: 6, shop: 30 }), 6);
  const html = '<tr data-type="material" data-suggest-name="Ash Log" data-suggest-icon="x.png"><td><a href="market?view=7">Ash Log</a><div>Merchants pay 6g</div></td><td><b>12g</b></td><td class="num">10<div>2 sellers</div></td><td>–</td></tr>';
  const r = NT.parseMarketList(html)['7'];
  assert.equal(r.shop, 30); assert.equal(r.merchant, 6); assert.equal(r.cheapest, 12);
});

test('Latest sales: many tags before a price read fast (CodeQL alert 6, slow regex)', () => {
  const row = (price) => `<tr><td title="4 Dec 2026, 02:43">x</td><td class="num">3</td><td><span><b>${price}g</b></span></td></tr>`;
  const ok = NT.parseMarketView(`<h3>Latest sales</h3><table>${row('1,250')}</table>`);
  assert.equal(JSON.stringify(ok.sales.map((s) => [s.qty, s.price])), '[[3,1250]]');
  const evil = `<h3>Latest sales</h3><table><tr><td title="x">a</td><td>1</td><td>${'<a0>'.repeat(40)}!</td></tr></table>`;
  const t = Date.now(); NT.parseMarketView(evil);
  assert.ok(Date.now() - t < 500, 'reading took too long');
});

test('Latest sales: a row without a gold price does not swallow the next sale (Graphify review of PR 19)', () => {
  const html = '<h3>Latest sales</h3><table>'
    + '<tr><td title="4 Dec 2026, 01:00">a</td><td class="num">5</td><td>—</td></tr>'
    + '<tr><td title="4 Dec 2026, 02:00">b</td><td class="num">2</td><td><b>300g</b></td></tr></table>';
  const s = NT.parseMarketView(html).sales;
  assert.equal(JSON.stringify(s.map((x) => [x.qty, x.price, new Date(x.ts).getUTCHours()])), '[[2,300,2]]');
});
