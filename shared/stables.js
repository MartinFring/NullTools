/* NullTools – horses (wiki/stables, read 25 Dec 2026) and your own journeys, for Goals › Plan › Save for.
 *   NT.stables.HORSES            the three kinds: pack slots and, per quality, quicker %, price and feed per day
 *   NT.stables.parse(html)       the Stables page (Lodgings & Stables › Stables) → { at, riding, owned }
 *   NT.stables.current(pc)       the horse you ride: { kind, tier, quick, slots } (on foot: kind null)
 *   NT.stables.addTrip(list, from, to, now)  your trips log (nt_trips) with one more journey
 *   NT.stables.minutesPerDay(trips, now)     on-foot minutes of your journeys a day, over the last 7 days
 *   NT.stables.options(pc)       the horses worth a look: one quality up on yours, and the other kinds at Common
 * Plain data in, plain data out. NullTools never buys or rides for you. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});
  const B = () => g.NT_BESTIARY;

  const QUALITY = ['Common', 'Sound', 'Fine', 'Prized', 'Champion'];
  // kind: the game's form value (kind=sturdy|regular|fast); tiers: [quicker, price, feed per day]
  const HORSES = [
    { kind: 'sturdy', name: 'Sturdy Draught Horse', slots: 20, tiers: [[0.06, 120e3, 1200], [0.08, 600e3, 4800], [0.10, 3e6, 19200], [0.12, 15e6, 76800], [0.14, 75e6, 307200]] },
    { kind: 'regular', name: 'Riding Horse', slots: 12, tiers: [[0.15, 50e3, 500], [0.20, 250e3, 2000], [0.25, 1.25e6, 8000], [0.30, 6.25e6, 32000], [0.35, 31.25e6, 128000]] },
    { kind: 'fast', name: 'Swift Courser', slots: 8, tiers: [[0.30, 120e3, 1200], [0.40, 600e3, 4800], [0.50, 3e6, 19200], [0.60, 15e6, 76800], [0.70, 75e6, 307200]] },
  ];
  const FOOT_SLOTS = 6;
  const horseBy = (k) => HORSES.find((h) => h.kind === k || h.name === k) || null;
  const tierOf = (q) => { const i = QUALITY.findIndex((x) => x.toLowerCase() === String(q || '').toLowerCase()); return i < 0 ? null : i + 1; };

  /* The Stables page. The card on top says what you ride ("On foot", or a horse with its kind and quality); a horse card you
   * own is marked like your home on the Lodgings page (school-mine), and the row of the quality you own stands out.
   * Kept loose on purpose: anything we can't place is left out rather than guessed. */
  function parse(html) {
    html = String(html || '');
    if (!/horse-shop|horse-tiers/.test(html)) return null;
    const txt = (h) => NT.stripTags(String(h || '').replace(/&nbsp;/g, ' '));
    const headH = (html.match(/<section class="card lodge-head">([\s\S]*?)<\/section>/) || [])[1] || '';
    const head = txt(headH);
    // "<Quality> <Horse> · …" (the line under a horse's name); the name itself is free text, so read the line when there is one
    const find = (t) => { const h = HORSES.find((x) => t.includes(x.name)); const q = QUALITY.find((x) => new RegExp('\\b' + x + '\\b').test(t)); return h ? { kind: h.kind, tier: q ? tierOf(q) : null } : null; };
    const line = (h) => txt((h.match(/<div class="muted[^"]*">([\s\S]*?)<\/div>/) || [])[1] || '');
    const foot = /\bOn foot\b/.test(head);
    const riding = foot ? null : find(line(headH)) || find(head);
    const owned = {};
    const up = (k, t) => { if (k && (!owned[k] || (t || 1) > owned[k])) owned[k] = t || 1; };
    // "Your horses": one horse-row per horse you own (25 Dec 2026)
    for (const r of html.split(/<div class="horse-row\b/).slice(1)) { const f = find(line(r.slice(0, 1500))); if (f) up(f.kind, f.tier); }
    if (!Object.keys(owned).length) {   // older page: the shop card or tier row marked as yours
      for (const c of html.split(/<div class="school-card\b/).slice(1)) {
        const h = HORSES.find((x) => c.includes(x.name));
        if (!h) continue;
        const mine = /^[^>]*\b(school-mine|mine|owned|yours)\b/.test(c);
        const row = (c.match(/<tr class="[^"]*\b(?:mine|owned|current|yours|on)\b[^"]*">\s*<td>\s*(\w+)/) || [])[1];
        if (mine || row) up(h.kind, tierOf(row) || (riding?.kind === h.kind ? riding.tier : null) || 1);
      }
    }
    if (riding) up(riding.kind, riding.tier);
    return { at: Date.now(), riding, owned, foot };
  }

  // the horse you ride: the Stables page, else worked out from how quick your journeys are (map times, less Wayfarer)
  function current(pc) {
    const rec = pc.stables;
    if (rec && (rec.riding || rec.foot)) {
      if (!rec.riding) return { kind: null, tier: null, quick: 0, slots: FOOT_SLOTS, src: 'page' };
      const h = horseBy(rec.riding.kind), t = rec.riding.tier || 1;
      return { kind: h.kind, name: h.name, tier: t, quick: h.tiers[t - 1][0], slots: h.slots, src: 'page' };
    }
    const wf = Math.min(10, +(pc.boons?.ranks?.wayfarer || 0)), sp = pc.travelSpeed || 1;
    const q = 1 - sp / (1 - 0.02 * wf);
    if (!(q > 0.03)) return { kind: null, tier: null, quick: 0, slots: FOOT_SLOTS, src: sp < 1 ? 'map' : null };
    let best = null;
    for (const h of HORSES) h.tiers.forEach(([qk], i) => { const d = Math.abs(qk - q); if (!best || d < best.d) best = { d, h, t: i + 1 }; });
    if (best.d > 0.025) return { kind: null, tier: null, quick: q, slots: null, src: 'map', unsure: true };
    return { kind: best.h.kind, name: best.h.name, tier: best.t, quick: best.h.tiers[best.t - 1][0], slots: best.h.slots, src: 'map' };
  }

  /* Trips log: a journey is seen when the place you stand changes between two pages (Hunting Grounds or Gathering map).
   * Kept 14 days, at most 300 entries. */
  function addTrip(list, from, to, now = Date.now()) {
    const out = (Array.isArray(list) ? list : []).filter((t) => now - t.at < 14 * 86400e3);
    if (from && to && from !== to) out.push({ from, to, at: now });
    return out.slice(-300);
  }
  // the on-foot minutes of a journey between two places (one end is usually the city): the longer leg
  function walkMin(t) {
    const Bs = B(); if (!Bs) return 0;
    const name = (n) => Object.keys(Bs.NODE).find((k) => Bs.NODE[k] === n);
    return Math.max(Bs.TRAVEL_MIN[name(t.from)] || 0, Bs.TRAVEL_MIN[name(t.to)] || 0);
  }
  // { perDay: on-foot minutes a day, trips: journeys seen, days } over the last 7 days, or null with no journeys seen
  function minutesPerDay(trips, now = Date.now()) {
    const recent = (trips || []).filter((t) => now - t.at < 7 * 86400e3);
    if (!recent.length) return null;
    const days = Math.max(1, Math.min(7, (now - Math.min(...recent.map((t) => t.at))) / 86400e3));
    const walk = recent.reduce((a, t) => a + walkMin(t), 0);
    return { perDay: walk / days, trips: recent.length, days };
  }

  /* Horses worth a look (ansjo, 25 Dec 2026): one quality up on the horse you ride (you pay the difference), and the
   * other kinds at Common if you don't own one. Each: { name, kind, tier, quick, price, feed, slots, dSlots, savedPerTrip,
   * savedPerDay, feedWarn } – minutes saved count your own journeys over the last 7 days, worked out on your current speed. */
  function options(pc, opts = {}) {
    const cur = current(pc), owned = pc.stables?.owned || {};
    const Bs = B(), hereName = Bs && pc.here?.node ? Object.keys(Bs.NODE).find((k) => Bs.NODE[k] === pc.here.node) : null;
    opts = { ...opts, walk: opts.walk || (hereName && Bs.TRAVEL_MIN[hereName]) || 8 };
    const trips = minutesPerDay(pc.trips, opts.now);
    const sp = pc.travelSpeed || 1;                       // your journeys now: horse and Wayfarer together
    const base = sp / (1 - (cur.quick || 0));             // the same without the horse
    const out = [];
    const add = (h, t, price, label) => {
      const [quick, , feed] = h.tiers[t - 1], newSp = base * (1 - quick);
      if (newSp >= sp - 1e-9) return;                     // no quicker than now
      const typical = opts.walk || 8;               // one journey to where you hunt now (8 min: the Wildwood on foot)
      out.push({ name: label, kind: h.kind, tier: t, quality: QUALITY[t - 1], quick, price, feed, slots: h.slots,
        dSlots: cur.slots != null ? h.slots - cur.slots : null,
        savedPerTrip: typical * (sp - newSp), savedPerDay: trips ? trips.perDay * (sp - newSp) : null,
        feedWarn: opts.earnDay != null && feed > opts.earnDay });
    };
    if (cur.kind) {
      const h = horseBy(cur.kind);
      if (cur.tier < 5) add(h, cur.tier + 1, h.tiers[cur.tier][1] - h.tiers[cur.tier - 1][1], `${h.name} → ${QUALITY[cur.tier]}`);
    }
    for (const h of HORSES) if (h.kind !== cur.kind && !owned[h.kind]) add(h, 1, h.tiers[0][1], `${h.name}, Common`);
    return { cur, trips, opts: out.sort((a, b) => b.quick - a.quick) };
  }

  NT.stables = { QUALITY, HORSES, FOOT_SLOTS, horseBy, tierOf, parse, current, addTrip, walkMin, minutesPerDay, options };
})(typeof self !== 'undefined' ? self : this);
