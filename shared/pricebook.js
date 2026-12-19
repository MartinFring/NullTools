/* NullTools – Price book: the one writer of Marketplace prices (nt_prices).
 * Every List read and View read goes through apply(), which folds it into the latest stored Price book.
 * Readings are applied one at a time, each against a fresh read of storage, so none is lost.
 * apply(reading) resolves to the stored Price book after that reading. Readings:
 *   { type: 'list', full, list }      list = parseMarketList(); full = an unfiltered page (only then are unlisted items cleared)
 *   { type: 'view', id, name, view }  view = parseMarketView() of market?view=id
 *   { type: 'viewFailed', id, name }  the item page could not be read: back off (PriceBook.retrying)
 * Storage is passed in (chrome.storage.local in the background, an in-memory store in tests). Needs core.js.
 * Content scripts load this file only for PriceBook.pageReading(); they send the reading to the background
 * ({ type: 'priceReading', reading }) and never write the Price book themselves. */
(function (g) {
  'use strict';
  const RETRY = 3600e3;   // back-off after a failed View read

  function PriceBook(storage) {
    const { KEYS } = g.NT;

    async function applyNow(reading) {
      const prices = (await storage.get(KEYS.prices))[KEYS.prices] || {};
      const t = Date.now(), out = {};
      if (reading.type === 'list') {
        if (reading.full) for (const p of Object.values(prices)) { p.cheapest = null; p.forSale = 0; p.buyOrder = null; } // no longer listed
        for (const [id, p] of Object.entries(reading.list || {})) prices[id] = Object.assign(prices[id] || {}, p, { listAt: t });
        if (reading.full) out[KEYS.marketAt] = t;
      } else if (reading.type === 'view') {
        const id = String(reading.id);
        const m = g.NT.mergeMarketView(prices[id] || { id, name: reading.name }, reading.view || {});
        prices[id] = Object.assign(m, { viewAt: t, viewCheapest: m.cheapest ?? null });
        delete prices[id].retryAt;
      } else if (reading.type === 'viewFailed') {
        // one broken item page shouldn't slow every sync: leave it alone for an hour
        const id = String(reading.id);
        prices[id] = Object.assign(prices[id] || { id, name: reading.name }, { retryAt: t + RETRY });
      }
      out[KEYS.prices] = prices;
      await storage.set(out);
      return prices;
    }

    // one at a time: each reading waits for the one before it, whether that one worked or not
    let tail = Promise.resolve();
    function apply(reading) {
      const run = tail.then(() => applyNow(reading));
      tail = run.catch(() => {});
      return run;
    }

    return { apply };
  }

  g.NT = g.NT || {};
  // is this item backed off after a failed View read? (the background skips it until then)
  PriceBook.retrying = (p, t = Date.now()) => !!(p?.retryAt && p.retryAt > t);
  // the reading a Marketplace page gives, from its location.search and HTML (the page sends it to the background)
  PriceBook.pageReading = (search, html) => {
    const q = new URLSearchParams(search || '');
    const id = q.get('view');
    if (id) { const view = g.NT.parseMarketView(html); return { type: 'view', id, name: view.name, view }; }
    const filtered = ['cat', 'q', 'type'].some((k) => q.has(k));
    if (!filtered && [...q.keys()].length) return null;   // not the list as the background reads it (a later page, a tab): learn nothing
    return { type: 'list', full: !filtered, list: g.NT.parseMarketList(html) };
  };
  g.NT.PriceBook = PriceBook;
})(typeof self !== 'undefined' ? self : this);
