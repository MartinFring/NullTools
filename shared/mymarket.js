/* NullTools – My market alerts: which of your own listings someone else now undercuts.
 * Reads Marketplace › My market (/market/mine) with regex, so it also works in the service worker (no DOMParser there).
 *
 *   NT.myMarket.parse(html)        your listings, or null when the page can't be read (never "nothing listed" by mistake)
 *   NT.myMarket.alerts(rec, pc)    the ones to tell the player about, with the same advice as the ↓ button (NT.undercutFor)
 *   NT.myMarket.text(alert)        that advice in words
 *
 * An alert's key is the item plus the other seller's ask: told once, and told again only when somebody asks a new price. */
(function (g) {
  'use strict';
  const NT = g.NT, { stripTags, exactGold, askPrice, num } = NT;
  function attr(tag, name) { const m = tag.match(new RegExp('\\b' + name + '=(["\'])(.*?)\\1', 'i')); return m ? NT.decode(m[2]) : null; }
  const ASK = /Someone else asks\s*([\d,.]+\s*[km]?)\s*g/i;
  const EVERY = 10 * 60000;      // how often the background looks
  const FRESH = 60 * 60000;      // an older reading says nothing about now

  function parse(html) {
    html = exactGold(html);
    const from = html.search(/<h[1-4][^>]*>\s*My listings/i);
    if (from < 0) return null;
    // buy orders and the watchlist below have price fields too
    const rest = html.slice(from), end = rest.search(/<h[1-4][^>]*>(?:\s|<[^>]*>)*(?:My buy orders|Watchlist)/i);
    const part = end < 0 ? rest : rest.slice(0, end);
    const out = [];
    for (const tr of part.split(/<tr\b/i).slice(1)) {
      const price = (tr.match(/<input\b[^>]*>/gi) || []).find((t) => /price/i.test(attr(t, 'name') || '') && !/^(hidden|checkbox)$/i.test(attr(t, 'type') || ''));
      if (!price) continue;   // the heading row
      const cell = (tr.match(/<td\b[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || '';
      const name = stripTags(cell).replace(/\s*Someone else asks[\s\S]*$/i, '').trim();
      if (!name) continue;
      const m = stripTags(cell).match(ASK);
      out.push({ item: (cell.match(/[?&;]view=(\d+)/) || [])[1] || null, name, price: num(attr(price, 'value')) || null, ask: m ? askPrice(m[1]) : null });
    }
    // the heading counts them ("4 of 20"): rows we can't read must not look like an empty market
    const count = +(stripTags(part.slice(0, 600)).match(/My listings\s*·?\s*(\d+)\s+of\s+\d+/i) || [])[1] || 0;
    return count && !out.length ? null : out;
  }

  function alerts(rec, pc, t = Date.now()) {
    if (!rec?.listings || !(t - rec.at < FRESH)) return [];
    const by = {};
    for (const l of rec.listings) {
      if (!l.ask) continue;
      const p = (l.item && pc.prices[l.item]) || pc.priceBy[l.name] || null;
      const u = NT.undercutFor(l.ask, l.price, p, pc);
      if (!u) continue;
      const key = `${l.item || l.name}|${l.ask}`;
      if (by[key]) { by[key].n++; continue; }
      by[key] = { key, item: l.item, name: l.name, price: l.price, ask: l.ask, n: 1, u, kind: !u.ok ? 'merchant' : u.low ? 'low' : 'undercut' };
    }
    return Object.values(by);
  }
  const unseen = (rec, list) => { const s = new Set(rec?.seen || []); return list.filter((a) => !s.has(a.key)); };

  const G = (n) => Math.round(n).toLocaleString('en') + 'g';
  function text(a) {
    const them = `Someone else asks ${G(a.ask)}${a.price ? `, you ask ${G(a.price)}` : ''}.`;
    if (a.kind === 'merchant') return `${them} Don't undercut: merchants pay ${G(a.u.merchant)}, more than you'd get after tax.`;
    if (a.kind === 'low') return `${them} That's well under what it really sells for (${G(a.u.ref)}), so waiting may pay more.`;
    return `${them} ${G(a.u.price)} would make yours the cheapest.`;
  }
  const title = (list) => (list.length === 1 ? `${list[0].name}: someone asks less` : `${list.length} of your listings: someone asks less`);

  NT.myMarket = { KEY: 'nt_mymarket', PATH: 'market/mine', EVERY, FRESH, parse, alerts, unseen, text, title };
})(typeof self !== 'undefined' ? self : this);
