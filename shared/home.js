/* NullTools – your home (wiki: lodgings, read 25 Dec 2026). The game's rules for homes and improvements, a reader for the
 * Lodgings page, and what each step up would give and cost. Pure functions on NT.home: the window, Lodgings page and tests
 * share them.
 *
 * A home only changes max focus. Max focus = the home's focus + its improvements + what moves with you (Focus Boon, the
 * guild's Vigil Hall). Moving or selling trades the home and its improvements in at 75% of what you paid; improvements stay
 * behind. So a step up costs what you pay now minus what you would get back, plus upkeep (ansjo, 25 Dec 2026).
 * The game's own numbers win over the wiki table when NullTools has read them (buy price after trade-in, improvement price). */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});
  const BACK = 0.75;   // trade-in or sale: 75% of what you paid

  // home, max focus, price, upkeep a day, the wood its improvements need
  const HOMES = [['Cot in the Common Hall', 100, 0, 0, null], ['Room at the Copper Kettle', 150, 100e3, 1000, 'Ash Log'], ['Terrace House', 250, 600e3, 3000, 'Birch Log'],
    ['Townhouse', 400, 2e6, 8000, 'Oak Log'], ["Merchant's House", 600, 5e6, 15e3, 'Driftwood'], ['Grand Townhouse on Lantern Row', 900, 12e6, 30e3, 'Alder Log'],
    ['Parkside Mansion', 1400, 30e6, 60e3, 'Acacia Log'], ['Walled Estate in the Old Quarter', 2000, 70e6, 110e3, 'Yew Log'],
    ['High Hall on Crown Hill', 3000, 150e6, 200e3, 'Pine Log'], ['The Sunspire above Crown Hill', 4500, 350e6, 400e3, 'Ironwood Log']]
    .map(([name, focus, price, upkeep, wood], i) => ({ name, tier: i + 1, focus, price, upkeep, wood }));
  const homeBy = (name) => HOMES.find((h) => h.name === String(name || '').trim()) || null;
  // improvements: share of the home's focus and of its price; logs at the Room, +25% for each home above it (wiki table)
  const IMPROVE = [{ key: 'study', name: 'Study', focus: 0.1, price: 0.1, logs: 20 }, { key: 'garden', name: 'Garden', focus: 0.1, price: 0.1, logs: 20 },
    { key: 'bathhouse', name: 'Bathhouse', focus: 0.1, price: 0.15, logs: 30 }, { key: 'staff', name: 'Household staff', focus: 0.2, price: 0.25, logs: 50 }];
  const impBy = (name) => IMPROVE.find((i) => i.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;
  const logsFor = (home, imp) => Math.round(imp.logs * (1 + 0.25 * (home.tier - 2)) + 1e-9);

  // what a home gives and what you paid for it, with the improvements you built
  const builtSum = (built, k) => IMPROVE.reduce((a, i) => a + (built?.[i.key] ? i[k] : 0), 0);
  const focusOf = (home, built) => (home ? Math.round(home.focus * (1 + builtSum(built, 'focus'))) : null);
  const paidFor = (home, built) => (home ? home.price * (1 + builtSum(built, 'price')) : 0);

  /* ---------- the Lodgings page (markup seen live 25 Dec 2026) ---------- */
  const txt = (h) => NT.stripTags(String(h || '').replace(/&nbsp;/g, ' '));
  const goldOf = (h) => { const t = txt(h); return /\d/.test(t) ? NT.parseGold(t) : null; };
  const pctOf = (h) => { const m = txt(h).match(/([+\u2212-])\s*(\d+)%\s*training/); return m ? (m[1] === '+' ? 1 : -1) * +m[2] : null; };
  const cards = (html) => String(html || '').split(/<div class="school-card\b/).slice(1).map((c) => ({ mine: /^[^>]*school-mine/.test(c), html: c }));
  function parse(html, now = Date.now()) {
    html = String(html || '');
    const head = (html.match(/<section class="card lodge-head">([\s\S]*?)<\/section>/) || [])[1];
    const name = head && txt((head.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1]);
    if (!name) return null;
    const facts = {};
    for (const m of head.matchAll(/<div><span class="muted small">([^<]+)<\/span><b>([\s\S]*?)<\/b><\/div>/g)) facts[m[1].trim().toLowerCase()] = m[2];
    const out = { v: 2, at: now, name, maxFocus: goldOf(facts['max focus']), upkeepShare: 0, dueAt: null };
    const up = facts['your upkeep'];
    if (up && /\d/.test(txt(up))) out.upkeepShare = NT.parseGold(txt(NT.exactGold(up)));
    const dueK = Object.keys(facts).find((k) => /next|due/.test(k));
    if (dueK) {
      const cd = +((facts[dueK].match(/data-countdown="(\d+)"/) || [])[1] || 0), t = txt(facts[dueK]);
      const h = +((t.match(/(\d+)\s*h/) || [])[1] || 0), mn = +((t.match(/(\d+)\s*m(?!o)/) || [])[1] || 0);
      out.dueAt = cd ? cd * 1000 : h || mn ? now + (h * 60 + mn) * 60e3 : null;
    }
    const shared = txt((head.match(/<div class="lodge-main">[\s\S]*?<div class="muted">([\s\S]*?)<\/div>/) || [])[1]);
    if (shared) out.shared = shared;   // "X lives here with you · upkeep: Y pays all of it"
    // Improve your home: built or not, focus, gold price, logs needed and logs you have, the game's +N% training
    const imp = (html.match(/<h2>Improve your home<\/h2>([\s\S]*?)<\/section>/) || [])[1];
    if (imp) {
      out.built = {}; out.improvements = [];
      for (const c of cards(imp)) {
        const i = impBy(txt((c.html.match(/<b>([\s\S]*?)<\/b>/) || [])[1])); if (!i) continue;
        out.built[i.key] = c.mine;
        const btn = txt((c.html.match(/<button[^>]*>([\s\S]*?)<\/button>/) || [])[1]);
        const bm = btn.match(/Build\s*·\s*([\d.,]+\s*[km]?)\s*g?\s*\+\s*(\d+)\s+(.+)$/i), have = c.html.match(/You have (\d+) of (\d+)/);
        out.improvements.push({ key: i.key, built: c.mine, focus: +((txt(c.html).match(/\+\s*([\d,]+)\s*max focus/) || [])[1] || '').replace(/,/g, '') || null,
          pct: pctOf(c.html), price: bm ? NT.parseGold(bm[1]) : null, logs: bm ? +bm[2] : have ? +have[2] : null, wood: bm ? bm[3].trim() : null, have: have ? +have[1] : null });
      }
    } else if (homeBy(name)?.price === 0) out.built = {};   // the free cot can't be improved
    // the trade-in the sell form names, and each home for sale with the price the game asks after trade-in
    const sell = (html.match(/<form[^>]*class="lodge-sell"[\s\S]*?<b>([\s\S]*?)<\/b>/) || [])[1];
    if (sell) out.tradeIn = goldOf(sell);
    const sale = (html.match(/<details class="card lodge-sale"[^>]*>([\s\S]*?)<\/details>/) || [])[1];
    if (sale) out.forSale = cards(sale).map((c) => {
      const btn = txt((c.html.match(/<button[^>]*>([\s\S]*?)<\/button>/) || [])[1]), bm = btn.match(/Buy\s*·\s*([\d.,]+\s*[km]?)/i);
      return { name: txt((c.html.match(/<b>([\s\S]*?)<\/b>/) || [])[1]), mine: c.mine, pct: pctOf(c.html), price: bm ? NT.parseGold(bm[1]) : null };
    }).filter((h) => homeBy(h.name));
    return out;
  }

  /* ---------- what each step up gives and costs ----------
   * rec: the stored home (nt_home; an old record or a bare { name } works, without improvements); maxFocus: yours now.
   * Each option: { kind: 'improve' | 'home', name, focus (your max focus after it), add, cash (what you pay now),
   *   back (what that adds to your trade-in), lost (cash − back: the part you don't get back), upkeep (a day, more than now),
   *   logs { wood, need, have }, pct (the game's own +N% training, when read) } */
  function options(rec, maxFocus) {
    const cur = homeBy(rec?.name); if (!cur || !(maxFocus > 0)) return [];
    const built = rec.built || null;                         // null: not read yet (a record from before 0.60)
    const extra = Math.max(0, maxFocus - focusOf(cur, built || {}));   // Boons and the guild hall: they move with you
    const tradeIn = rec.tradeIn ?? BACK * paidFor(cur, built || {});
    const out = [];
    if (built && cur.price > 0) for (const i of IMPROVE) {
      if (built[i.key]) continue;
      const seen = (rec.improvements || []).find((x) => x.key === i.key) || {};
      const cash = seen.price ?? Math.round(i.price * cur.price), add = seen.focus ?? Math.round(i.focus * cur.focus);
      out.push({ kind: 'improve', key: i.key, name: i.name, focus: maxFocus + add, add, cash, back: BACK * cash, lost: cash - BACK * cash, upkeep: 0,
        logs: { wood: seen.wood || cur.wood, need: seen.logs ?? logsFor(cur, i), have: seen.have ?? null }, pct: seen.pct ?? null });
    }
    for (const h of HOMES.filter((x) => x.focus > cur.focus).slice(0, 2)) {
      const seen = (rec.forSale || []).find((x) => x.name === h.name) || {};
      const cash = seen.price ?? Math.max(0, h.price - tradeIn), F = extra + h.focus;
      const back = BACK * h.price - tradeIn;                    // the new trade-in, less the one you hand over
      out.push({ kind: 'home', name: h.name, focus: F, add: F - maxFocus, cash, back, lost: Math.max(0, cash - back), upkeep: h.upkeep - cur.upkeep, pct: seen.pct ?? null });
    }
    return out;
  }
  // unpaid upkeep: no focus from the home until the debt is paid, so max focus falls to 100 plus what moves with you
  const debtFocus = (rec, maxFocus) => { const cur = homeBy(rec?.name); return cur && rec.built ? Math.min(maxFocus, 100 + Math.max(0, maxFocus - focusOf(cur, rec.built))) : null; };

  NT.home = { HOMES, IMPROVE, BACK, homeBy, impBy, logsFor, focusOf, paidFor, parse, options, debtFocus };
})(typeof self !== 'undefined' ? self : this);
