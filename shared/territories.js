/* NullTools – guild territories (wiki/territories, read 25 Dec 2026). Each territory your guild holds in a hunting ground
 * makes journeys to and from it 5% shorter and adds 2% to the chance of a bonus material when gathering there.
 *   NT.terr.GROUNDS            hunting ground → its three territories
 *   NT.terr.parse(html)        the Territories page → { at, held: { ground: count }, names, cap }
 *   NT.terr.journeyCut(t, g)   share cut off a journey to or from ground g (0–0.15)
 *   NT.terr.bonusAdd(t, g)     what the guild's land adds to the bonus material chance there (0–0.06)
 * Works the same with no guild or no land: everything is 0. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});

  const GROUNDS = {
    'Whispering Wildwood': ['Oldroot', 'Owlmere', 'The Sawpit'],
    'The Sunken Coast': ['Cliffhead', "Wreckers' Cove", 'Arch Isle'],
    'Mirefen Marsh': ['Heron Pools', 'Crooked Fen', 'Leech Hollow'],
    'Sunscorch Expanse': ['Vulture Shelf', 'Red Dunes', 'The Dry Wells'],
    'Gravemoor': ['Candle Hill', "Widow's Row", 'Gallows Cross'],
    'Frostpeak Reaches': ['Cairn Ridge', 'Icefall', 'Whitefang Pass'],
    'Stormcrag Highlands': ['Drake Roost', 'Splitrock', 'Thunder Shelf'],
    'Emberveil Wastes': ['Blackgate', 'Ashmouth', 'Red Falls'],
  };
  const groundOf = (name) => Object.keys(GROUNDS).find((k) => GROUNDS[k].includes(name)) || null;
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  // a ground by its name as other pages write it ("Wildwood", "The Sunken Coast", "Sunken Coast")
  const groundKey = (s) => { const n = norm(s).replace(/^the/, ''); return Object.keys(GROUNDS).find((k) => { const x = norm(k).replace(/^the/, ''); return x === n || x.includes(n) || n.includes(x); }) || null; };

  /* Your guild's territories: map pins marked "mine" that aren't only being claimed, and any territory linked from the
   * "Your guild's land" card. (Read 25 Dec 2026 while the guild held none; the held markup is a best guess from the
   * map's legend: "Yours".) */
  function parse(html) {
    html = String(html || '');
    if (!/terr-pin|Your guild's land|Your guild&#039;s land/.test(html)) return null;
    const txt = (h) => NT.stripTags(String(h || ''));
    const names = new Set();
    for (const m of html.matchAll(/<a class="(terr-pin[^"]*)"[^>]*aria-label="([^"]*)"/g)) {
      const cls = m[1].split(/\s+/);
      if (cls.includes('mine') && !cls.includes('claim')) names.add(NT.decode(m[2]).split(',')[0].trim());
    }
    const card = (html.match(/<section class="card">\s*<h2>(?:(?!<\/h2>)[\s\S])*?Your guild(?:'|&#039;|’)s land[\s\S]*?<\/section>/) || [])[0] || '';
    for (const m of card.matchAll(/<a[^>]*href="[^"]*territories\/[^"#]+[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
      const t = txt(m[1]); const hit = Object.values(GROUNDS).flat().find((x) => t.startsWith(x));
      if (hit) names.add(hit);
    }
    const held = {};
    for (const n of names) { const gr = groundOf(n); if (gr) held[gr] = Math.min(3, (held[gr] || 0) + 1); }
    const cap = +((txt(card).match(/up to (\d+) territor/) || [])[1] || 0) || null;
    return { at: Date.now(), held, names: [...names], cap };
  }

  const heldIn = (t, ground) => { const k = groundKey(ground); return k ? Math.min(3, +(t?.held?.[k] || 0)) : 0; };
  const journeyCut = (t, ground) => 0.05 * heldIn(t, ground);
  const bonusAdd = (t, ground) => 0.02 * heldIn(t, ground);

  NT.terr = { GROUNDS, groundOf, groundKey, parse, heldIn, journeyCut, bonusAdd };
})(typeof self !== 'undefined' ? self : this);
