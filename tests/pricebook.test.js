/* Price book (NT.PriceBook): how each List read and View read changes the stored Price book.
 * Readings come from the real page fixtures; storage is an in-memory store shaped like chrome.storage.local. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, plain, NOW } = require('./load');

const NT = load(['shared/core.js', 'shared/pricebook.js']).NT;
const page = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name + '.html'), 'utf8');
const H = 3600e3;
const PRICES = 'nt_prices', MARKET_AT = 'nt_market_at';

// get/set answer asynchronously, like chrome.storage.local, so readings started together really interleave
function memoryStore(data = {}) {
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    data,
    async get(keys) { await tick(); const out = {}; for (const k of [].concat(keys)) if (k in data) out[k] = plain(data[k]); return out; },
    async set(obj) { await tick(); Object.assign(data, plain(obj)); },
  };
}

test('a full List read clears items no longer listed and stamps the list and market-read times', async () => {
  const store = memoryStore({ [PRICES]: {
    999: { id: '999', name: 'Old Boot', cheapest: 50, forSale: 3, buyOrder: 40, viewAt: NOW - 2 * H },
    271: { id: '271', name: 'Wasp Stinger', cheapest: 300, forSale: 1, avg7: 150, viewAt: NOW - H },
  } });
  await NT.PriceBook(store).apply({ type: 'list', full: true, list: NT.parseMarketList(page('market')) });
  const book = store.data[PRICES];
  assert.deepEqual(book['999'], { id: '999', name: 'Old Boot', cheapest: null, forSale: 0, buyOrder: null, viewAt: NOW - 2 * H });
  assert.equal(book['271'].cheapest, 179);
  assert.equal(book['271'].forSale, 10);
  assert.equal(book['271'].buyOrder, 5000);
  assert.equal(book['271'].avg7, 150);           // what a View read learned stays
  assert.equal(book['271'].listAt, NOW);
  assert.equal(book['300'].listAt, NOW);
  assert.equal(store.data[MARKET_AT], NOW);
});

test('a filtered List read leaves items it does not show untouched and keeps the market-read time', async () => {
  const boot = { id: '999', name: 'Old Boot', cheapest: 50, forSale: 3, buyOrder: 40, listAt: NOW - 2 * H };
  const store = memoryStore({ [PRICES]: { 999: boot }, [MARKET_AT]: NOW - 2 * H });
  await NT.PriceBook(store).apply({ type: 'list', full: false, list: NT.parseMarketList(page('market')) });
  assert.deepEqual(store.data[PRICES]['999'], boot);
  assert.equal(store.data[PRICES]['271'].cheapest, 179);
  assert.equal(store.data[PRICES]['271'].listAt, NOW);
  assert.equal(store.data[MARKET_AT], NOW - 2 * H);
});

test('a View read merges the history and stamps when the item was viewed and its cheapest offer then', async () => {
  const store = memoryStore({ [PRICES]: {
    271: { id: '271', name: 'Wasp Stinger', cheapest: 300, listAt: NOW - H, hist: [[1796256000, 140, 130, 150, 20], [1796342400, 1, 1, 1, 1]] },
  } });
  await NT.PriceBook(store).apply({ type: 'view', id: '271', view: NT.parseMarketView(page('market-view')) });
  const p = store.data[PRICES]['271'];
  assert.deepEqual(p.hist, [[1796256000, 140, 130, 150, 20], [1796342400, 150, 120, 180, 40], [1796428800, 160, 140, 1200, 55]]);
  assert.equal(p.cheapest, 179);
  assert.equal(p.avg7, 152);
  assert.equal(p.listAt, NOW - H);
  assert.equal(p.viewAt, NOW);
  assert.equal(p.viewCheapest, 179);
});

test('a View read of an item with no offers records that there was no cheapest offer', async () => {
  const store = memoryStore();
  await NT.PriceBook(store).apply({ type: 'view', id: '500', name: 'Rare Gem', view: NT.parseMarketView(page('market-view-empty')) });
  const p = store.data[PRICES]['500'];
  assert.equal(p.id, '500');
  assert.equal(p.name, 'Rare Gem');
  assert.equal(p.viewAt, NOW);
  assert.equal(p.viewCheapest, null);
});

test('a failed View read backs the item off for an hour instead of retrying it every sync', async () => {
  const store = memoryStore({ [PRICES]: { 271: { id: '271', name: 'Wasp Stinger', cheapest: 179, viewAt: NOW - 7 * H } } });
  const book = NT.PriceBook(store);
  await book.apply({ type: 'viewFailed', id: '271', name: 'Wasp Stinger' });
  const p = store.data[PRICES]['271'];
  assert.equal(p.viewAt, NOW - 7 * H);            // still last seen 7 hours ago
  assert.equal(NT.PriceBook.retrying(p), true);
  assert.equal(NT.PriceBook.retrying(p, NOW + H + 1), false);
  // an item never seen before is backed off too
  await book.apply({ type: 'viewFailed', id: '42', name: 'Ash Log' });
  assert.equal(store.data[PRICES]['42'].name, 'Ash Log');
  assert.equal(NT.PriceBook.retrying(store.data[PRICES]['42']), true);
  // a View read that works ends the back-off
  await book.apply({ type: 'view', id: '271', view: NT.parseMarketView(page('market-view')) });
  assert.equal(NT.PriceBook.retrying(store.data[PRICES]['271']), false);
});

test('two readings started together both end up in the stored Price book', async () => {
  const store = memoryStore();
  const book = NT.PriceBook(store);
  await Promise.all([
    book.apply({ type: 'view', id: '42', name: 'Ash Log', view: NT.parseMarketView(page('market-view-empty')) }),
    book.apply({ type: 'list', full: false, list: NT.parseMarketList(page('market')) }),
  ]);
  assert.equal(store.data[PRICES]['42'].viewAt, NOW);
  assert.equal(store.data[PRICES]['271'].listAt, NOW);
});

test('a reading that fails does not stop the ones after it', async () => {
  const store = memoryStore();
  const book = NT.PriceBook(store);
  const bad = book.apply({ type: 'list', full: true, list: { get 1() { throw new Error('broken'); } } });
  const good = book.apply({ type: 'view', id: '42', name: 'Ash Log', view: {} });
  await assert.rejects(bad);
  await good;
  assert.equal(store.data[PRICES]['42'].viewAt, NOW);
});

// what the Marketplace page the player is on sends to the background (PriceBook.pageReading(location.search, html))
test('the unfiltered Marketplace page is a full List read', () => {
  const r = NT.PriceBook.pageReading('', page('market'));
  assert.equal(r.type, 'list');
  assert.equal(r.full, true);
  assert.equal(r.list['271'].cheapest, 179);
});

test('a category, search or type filter makes a filtered List read', () => {
  for (const search of ['?cat=materials', '?q=wasp', '?type=sell', '?cat=materials&page=2', '?q=']) {
    const r = NT.PriceBook.pageReading(search, page('market'));
    assert.equal(r.type, 'list', search);
    assert.equal(r.full, false, search);
    assert.equal(r.list['271'].cheapest, 179, search);
  }
});

test("an item's Marketplace page is a View read of that item", () => {
  const r = NT.PriceBook.pageReading('?view=271', page('market-view'));
  assert.equal(r.type, 'view');
  assert.equal(r.id, '271');
  assert.equal(r.name, 'Wasp Stinger');
  assert.equal(r.view.cheapest, 179);
  assert.equal(r.view.avg7, 152);
});

test('another Marketplace page (a later page, a tab) gives no reading', () => {
  for (const search of ['?page=2', '?tab=mine']) assert.equal(NT.PriceBook.pageReading(search, page('market')), null, search);
});
