/* My market alerts (NT.myMarket): read your listings, find the ones someone else undercuts, tell each offer once. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { load, plain, NOW, PC_FILES } = require('./load');

const NT = load([...PC_FILES, 'shared/mymarket.js']).NT, M = NT.myMarket;
const page = (rows, count = rows.length) => `<h2>My listings <span class="muted">· ${count} of 20</span></h2><table class="table market-mine"><thead><tr><th>Item</th></tr></thead><tbody>${rows.join('')}</tbody></table>
  <h2>My buy orders <span>· 1 of 20</span></h2><table><tr><td><a href="market?view=9">Iron</a><div>Someone else asks 5g</div></td><td><input type="text" name="price" value="9"></td></tr></table>`;
const row = (id, name, price, ask = '') => `<tr><td><a href="market?view=${id}"><img src="x.png" alt=""> ${name}</a>${ask ? `<div class="small bad">Someone else asks ${ask}</div>` : ''}</td>
  <td><input type="number" name="qty" value="4"></td><td><form id="listing-${id}"><input type="hidden" name="_csrf" value="t"><input type="text" name="price" value="${price}"></form></td><td><input type="checkbox" name="anon"> +5% tax</td></tr>`;
const pc = (prices = {}, cfg = {}) => NT.playerContext.build({ nt_cfg: cfg, nt_prices: prices });

test('reads item, price and the other ask, and leaves buy orders alone', () => {
  const l = plain(M.parse(page([row(1, 'Wisp Lantern', '5674', '5,673g'), row(2, 'Lucky Rabbit&#39;s Foot', '1,728')])));
  assert.deepEqual(l, [{ item: '1', name: 'Wisp Lantern', price: 5674, ask: 5673 }, { item: '2', name: "Lucky Rabbit's Foot", price: 1728, ask: null }]);
});
test('a shortened ask uses the exact amount from its title', () => {
  assert.equal(M.parse(page([row(1, 'Glacier Brand', 30695, '<span title="30,412g">30.4k</span> g')]))[0].ask, 30412);
});
test('a page it cannot read is null, an empty market is an empty list', () => {
  assert.equal(M.parse('<h1>Log in</h1>'), null);
  assert.equal(M.parse(page(['<li>new layout</li>'], 4)), null);
  assert.deepEqual(plain(M.parse(page([]))), []);
});
test('the real page fixture layout, where item and price share a form', () => {
  const html = fs.readFileSync(path.join(__dirname, 'pages/market-mine.html'), 'utf8');
  const l = M.parse(html);
  assert.equal(l.length, 7);
  assert.deepEqual(plain(l[2]), { item: '502', name: 'Silverleaf', price: 2962, ask: 2945 });
});
test('same advice as the undercut button', () => {
  const rec = { at: NOW, listings: M.parse(page([row(1, 'Lantern', 5674, '5,673g'), row(2, 'Pelt', 300, '206g'), row(3, 'Cheap', 10, '20g')])) };
  const a = M.alerts(rec, pc({ 1: { name: 'Lantern', shop: 3000 }, 2: { name: 'Pelt', shop: 1000 } }));
  assert.deepEqual(plain(a.map((x) => [x.name, x.kind])), [['Lantern', 'undercut'], ['Pelt', 'merchant']]);
  assert.match(M.text(a[0]), /asks 5,673g, you ask 5,674g\. 5,672g would/);
  assert.match(M.text(a[1]), /merchants pay 200g/);
});
test('told once per offer, again on a new price; old readings say nothing', () => {
  const at = (ask, t = NOW) => ({ at: t, listings: [{ item: '1', name: 'L', price: 100, ask }] });
  const first = M.alerts(at(90), pc());
  assert.equal(M.unseen({ seen: [first[0].key] }, first).length, 0);
  assert.equal(M.unseen({ seen: [first[0].key] }, M.alerts(at(80), pc())).length, 1);
  assert.equal(M.alerts(at(90, NOW - 2 * 3600e3), pc()).length, 0);
});
test('two listings of one item under the same offer are one alert', () => {
  const l = { item: '1', name: 'L', price: 100, ask: 90 };
  const a = M.alerts({ at: NOW, listings: [l, { ...l, price: 95 }] }, pc());
  assert.equal(a.length, 1); assert.equal(a[0].n, 2);
});
