/* NullTools – deed nudges: deed progress you would otherwise lose or miss (spec: docs/superpowers/specs/2026-12-19-deed-nudges-design.md).
 * Pure rules + "seen" history (grounds hunted, bosses slain, supply kinds used, items sold), fed from the fight log,
 * game pages and, for supporters, the Player API. Shown only in Goals › Deeds and as one-line page hints. */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  NT.KEYS.deedSeen = 'nt_deedseen';

  const emptySeen = () => ({ grounds: {}, bosses: {}, kinds: {}, sold: {}, everDone: {}, ignored: {}, apiAt: 0 });
  const fill = (s) => Object.assign(emptySeen(), s || {});

  // wiki/consumables: the five kinds for Well Supplied. Meals and the Dawnbreak Elixir are none of them.
  const KINDS = {
    draught: ['Minor Healing Draught', 'Greater Healing Draught', 'Superior Healing Draught', 'Elixir of Life'],
    salve: ['Healing Salve', 'Nettle Poultice', "Healer's Balm", 'Ashlily Unguent'],
    ale: ['Liquid Courage', 'Bramble Ale', 'Sunscorch Grog', 'Stormbrew Mead'],
    tonic: ['Stamina Tonic', 'Heartwood Tonic', 'Hydrablood Tonic', 'Phoenixfire Tonic'],
    sweet: ['Honey Cake', 'Sugared Plums', 'Candied Figs', 'Spiced Marzipan', 'Starfall Sugarwork', 'Festival Ticket', "Founders' Feast Invitation"],
  };
  const KIND_OF = {};
  for (const [k, names] of Object.entries(KINDS)) for (const n of names) KIND_OF[n.toLowerCase()] = k;
  const supplyKind = (name) => KIND_OF[String(name || '').replace(/^Yuletide\s+/i, '').trim().toLowerCase()] || null;

  function addMonster(s, name) {
    const m = B.findMonster(name);
    if (!m) return;                                   // event thieves, Depths foes: not a hunting ground
    if (m.boss) s.bosses[m.name] = 1; else s.grounds[m.region] = 1;
  }
  function addFights(seen, fights) {
    const s = fill(seen);
    for (const f of fights || []) if (f && f.won && f.monster) addMonster(s, f.monster);
    return s;
  }
  const days = (ans) => (ans && ans.ok === true && ans.data && typeof ans.data === 'object' ? Object.values(ans.data) : []);
  function addApi(seen, { hunting, consumables } = {}) {
    const s = fill(seen);
    for (const d of days(hunting)) {
      for (const n of Object.keys(d?.slain || {})) addMonster(s, n);
      for (const n of Object.keys(d?.bosses || {})) addMonster(s, n);
    }
    for (const d of days(consumables)) for (const n of Object.keys(d || {})) { const k = supplyKind(n); if (k) s.kinds[k] = 1; }
    return s;
  }
  function addDeeds(seen, deeds) {
    const s = fill(seen);
    for (const d of Object.values(deeds || {})) if (d && d.done && d.id) s.everDone[d.id] = 1;
    return s;
  }

  /* ---------- the nudges ---------- */
  // wiki/realm-events. End: "before Christmas morning" – taken as 25 Dec 00:00 UTC (to confirm in game).
  const EVENTS = [{ key: 'stolen-presents', name: 'The Stolen Presents', start: '2026-12-17T00:00:00Z', end: '2026-12-25T00:00:00Z', link: 'events', act: 'hand in presents' }];
  const KEEP = ['Guarded', 'Voice of the Realm', 'Ever Watchful'];
  const DAY = 86400e3, H = 3600e3;
  const byName = (deeds, name) => Object.values(deeds || {}).find((d) => d && d.name === name) || null;
  const open = (d) => d && !d.done;
  const hrs = (ms) => Math.max(1, Math.ceil(ms / H));
  const gold = (n) => Math.round(n).toLocaleString('en-US') + 'g';
  const names = (xs) => xs.length > 3 ? xs.slice(0, 3).join(', ') + ', …' : xs.join(', ');
  const progress = (d, n) => (d.cur != null && d.goal != null ? `${d.cur}/${d.goal}` : `${n}`);

  // grounds/bosses you can reach and haven't been seen beating; "sure" when the seen count matches the Deeds page count
  function wandererCandidates(state) {
    const d = byName(state.deeds, 'Wanderer');
    if (!open(d)) return null;
    const seen = fill(state.seen), lvl = state.level || 1;
    const left = B.REGIONS.filter((r) => r.min <= lvl && !seen.grounds[r.name]).map((r) => r.name);
    return { deed: d, left, sure: Object.keys(seen.grounds).length >= (d.cur || 0) };
  }
  function crownCandidates(state) {
    const d = byName(state.deeds, 'Every Crown');
    if (!open(d)) return null;
    const seen = fill(state.seen), lvl = state.level || 1;
    const left = B.REGIONS.filter((r) => r.boss[1] <= lvl + 5 && !seen.bosses[r.boss[0]]).map((r) => r.boss[0]);
    return { deed: d, left, sure: Object.keys(seen.bosses).length >= (d.cur || 0) };
  }

  /* Each nudge is either timed (Don't miss: a deadline – day reset, upkeep, event end – or progress you'd lose) or a
   * tip (tip: true: progress with no hurry, like a new ground for Wanderer). ansjo, 20 Dec 2026: only what you can
   * really miss belongs under Don't miss; tips are listed below the deeds. */
  function list(state, now = Date.now()) {
    const st = state || {}, seen = fill(st.seen), out = [];
    if (!st.deeds) return [{ id: 'open-deeds', deed: '', text: 'Open the Deeds page once so NullTools knows what is left', action: 'Deeds', link: 'deeds', urgency: 1, until: null }];
    const add = (n) => out.push(Object.assign({ action: 'Go', link: '', urgency: 0, until: null, tip: false }, n));
    const today = new Date(now).toISOString().slice(0, 10), reset = (Math.floor(now / DAY) + 1) * DAY;

    // 1. weekly mission day (all of the day's missions; 5 of 7 days, Monday–Sunday UTC)
    const wk = byName(st.deeds, 'Week In, Week Out'), L = st.guildLive;
    if (open(wk) && L && !L.stale && !NT.missions.todayCounts(L)) {
      const days = L.guild?.week?.days ?? 0, need = Math.max(0, 5 - days);
      const daysLeft = 7 - ((new Date(now).getUTCDay() + 6) % 7);          // today included
      if (need > 0 && need <= daysLeft) {
        const h = hrs(reset - now);
        add({ id: 'week', deed: wk.name, text: `${NT.missions.leftToday(L)} hand-ins left today · ${h} h left · week ${days}/5`,
          action: 'Guild', link: 'adventurers-guild', urgency: h <= 6 || need > daysLeft - 1 ? 3 : 1, until: reset });
      }
    }
    // 2. cats: 14 pets a day count
    for (const cat of ['archie', 'daisy']) {
      const Cat = cat[0].toUpperCase() + cat.slice(1), d = byName(st.deeds, `${Cat}'s Friend`);
      if (!open(d)) continue;
      const n = st.pets && st.pets.day === today ? st.pets[cat] || 0 : 0;
      if (n < 14) add({ id: 'pet-' + cat, deed: d.name, text: `Pet ${Cat} · ${n}/14 today`, action: 'Home', link: 'home', urgency: 1, until: reset });
    }
    // 3. upkeep (own share) due within a day and not enough gold: a missed payment restarts the 14 days
    const hm = st.home, gd = st.gold, homeDeed = open(byName(st.deeds, 'Homeowner')) || open(byName(st.deeds, 'Home Comforts'));
    if (homeDeed && hm && hm.upkeepShare > 0 && hm.dueAt > now && hm.dueAt - now <= DAY && gd) {
      const have = (gd.bank || 0) + (gd.carried || 0);
      if (have < hm.upkeepShare) add({ id: 'upkeep', deed: homeDeed.name, text: `Upkeep ${gold(hm.upkeepShare)} due in ${hrs(hm.dueAt - now)} h · you have ${gold(have)}`,
        action: 'Bank', link: 'bank', urgency: hm.dueAt - now <= 6 * H ? 3 : 2, until: hm.dueAt });
    }
    // 4. deeds you have to keep
    for (const name of KEEP) {
      const d = byName(st.deeds, name);
      if (d && !d.done && seen.everDone[d.id]) add({ id: 'lost-' + d.id, deed: name, text: `${name} lost · 5 Boons on hold`, action: 'Deeds', link: 'deeds', urgency: 3 });
    }
    // 5. realm events
    for (const ev of EVENTS) {
      const s = Date.parse(ev.start), e = Date.parse(ev.end);
      if (now < s || now >= e) continue;
      const left = e - now, when = left > 2 * DAY ? `${Math.floor(left / DAY)} days` : `${hrs(left)} h`;
      add({ id: 'event-' + ev.key, deed: ev.name, text: `${ev.name} ends in ${when} · ${ev.act}`, action: 'Event', link: ev.link, urgency: left <= 2 * DAY ? 2 : 0, until: e });
    }
    // 6. Wanderer, 7. Every Crown
    for (const [id, c, verb] of [['wanderer', wandererCandidates(st), 'Hunt once in'], ['crown', crownCandidates(st), 'Slay']]) {
      if (!c || !c.left.length) continue;
      const p = progress(c.deed, '');
      add({ id, deed: c.deed.name, link: 'hunting-grounds', action: 'Map', tip: true,
        text: c.sure ? `${verb} ${c.left.slice(0, 3).join(' or ')}${c.left.length > 3 ? ' …' : ''} · ${c.deed.name} ${p}`
          : `${c.deed.name} ${p} · one of these is new to you: ${names(c.left)}` });
    }
    // 8. Well Supplied
    const ws = byName(st.deeds, 'Well Supplied');
    if (open(ws)) {
      const left = Object.keys(KINDS).filter((k) => !seen.kinds[k]);
      const a = { draught: 'a healing draught', salve: 'a salve', ale: 'an ale', tonic: 'a tonic', sweet: 'a sweet' };
      if (left.length) add({ id: 'supplied', deed: ws.name, text: `Still to try: ${left.map((k) => a[k]).join(', ')} · Well Supplied`, action: 'Shop', link: 'shops/apothecary', tip: true });
    }
    return out.filter((n) => !seen.ignored[n.id]).sort((a, b) => b.urgency - a.urgency);
  }

  /* ---------- page readers ---------- */
  // a gold amount: the exact figure in a title="1,234g" when the game shortens it ("1.2k"), else the text
  const goldIn = (h) => { const t = (h.match(/title="([\d,]+)\s*g"/) || [])[1]; return NT.parseGold(t || NT.stripTags(h)); };
  // Lodgings › Your home: <div class="lodge-facts"><div><span class="muted small">Your upkeep</span><b>…</b></div> …
  function parseUpkeep(html, now = Date.now()) {
    const facts = {};
    for (const m of String(html || '').matchAll(/<div><span class="muted small">([^<]+)<\/span><b>([\s\S]*?)<\/b><\/div>/g)) facts[m[1].trim().toLowerCase()] = m[2];
    const up = facts['your upkeep'];
    if (up == null || !/\d/.test(NT.stripTags(up))) return null;          // "None" on the free cot
    // when the next payment is due (wiki: the page shows it; exact label not seen yet): "in 5h 30m"
    const dueK = Object.keys(facts).find((k) => /next|due/.test(k));
    const t = dueK ? NT.stripTags(facts[dueK]) : '';
    const h = +((t.match(/(\d+)\s*h/) || [])[1] || 0), mn = +((t.match(/(\d+)\s*m(?!o)/) || [])[1] || 0);
    return { upkeepShare: goldIn(up), dueAt: h || mn ? now + (h * 60 + mn) * 60e3 : null };
  }
  // Bank: <div class="big-number">…</div><div class="muted">In the bank</div>
  function parseBank(html) {
    const m = String(html || '').match(/<div class="big-number">([\s\S]*?)<\/div>\s*<div class="muted">In the bank<\/div>/);
    return m ? goldIn(m[1]) : null;
  }

  // wiki/marketplace: sales and purchases count for the Marketplace deeds only when worth 1,000g or more in all (before tax)
  const MKT_MIN = 1000;
  const saleCounts = (each, qty) => ({ counts: each > 0 && each * qty >= MKT_MIN, minQty: each > 0 ? Math.ceil(MKT_MIN / each) : Infinity });
  // Marketplace › History: rows "Sold" with qty × each ≥ 1,000g → item names (Jack of All Wares)
  function parseSoldHistory(html) {
    const out = new Set();
    for (const m of String(html || '').matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
      const td = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]);
      if (td.length < 5 || !/>\s*Sold\s*</.test(td[1])) continue;
      const name = NT.stripTags(td[2]).trim(), qty = NT.parseGold(NT.stripTags(td[3])), each = goldIn(td[4]);
      if (name && saleCounts(each, qty).counts) out.add(name);
    }
    return [...out];
  }

  // Sell form line: Stallkeeper (1,000g in all) and Jack of All Wares, the latter only where NullTools already advises listing
  function sellHint({ each, qty, name, listAdvised, stall, jack, sold }) {
    const out = [], c = saleCounts(each, qty);
    if (stall && each > 0 && each < MKT_MIN) out.push(c.counts ? `Counts for Stallkeeper if a buyer takes ${c.minQty}+` : "Under 1,000g in all · won't count for Stallkeeper");
    if (jack && listAdvised && c.counts && name && !(sold || {})[name]) out.push(`New kind for Jack of All Wares${jack.cur != null ? ` (${jack.cur}/${jack.goal})` : ''}`);
    return out;
  }
  // Player API profile: the bank balance under a key named bank / gold_bank / bank_gold / in_bank (not bank_slots etc.)
  function bankFromProfile(p) {
    let b = null;
    const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 4 || b != null) return;
      for (const [k, v] of Object.entries(o)) { if (b == null && typeof v === 'number' && /^(bank|gold_?bank|bank_?gold|in_?bank)$/i.test(k)) b = v; else walk(v, d + 1); } };
    walk(p, 0); return b;
  }

  NT.deedNudges = { sellHint, bankFromProfile, saleCounts, parseSoldHistory, parseUpkeep, parseBank, emptySeen, supplyKind, KINDS, addFights, addApi, addDeeds, EVENTS, list, wandererCandidates, crownCandidates };
})(self);
