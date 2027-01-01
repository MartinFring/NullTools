/* NullTools – shared core (used by background, popup, options and content script).
 * Parses Nullvald page HTML with regex so it also works in the service worker (no DOMParser there). */
(function (g) {
  'use strict';
  const ORIGIN = 'https://www.nullvald.com';

  const DEFAULT_CFG = {
    mods: { meters: true, hunt: true, focus: true, loot: true, deeds: true, missions: true, items: true, planner: true, bag: true, compare: true, pets: true, boss: true },
    keepBoosters: true,         // tier list: keep every ingredient of sweets/ales/tonics (save them for a training burst)
    tolCost: true,              // Train Planner kits: count tolerance at the Temple's cleanse price
    priceCap: 3, priceOutlier: 10,    // all of today's missions ready to hand in
    showWindow: true,           // in-page toolkit window
    // background
    poll: true,                 // check the game in the background when no tab has updated recently
    pollMinutes: 5,
    badge: 'courage',           // energy | courage | health | focus | none
    // misc
    donateReward: 'off',        // after a won Extermination, remind to donate the pay: off | treasury | chest
    ironStomach: 0,
    haggler: 0,                 // Haggler Boon rank: market tax 5% − 0.5% per rank
    // market
    market: true,               // market values on inventory & Marketplace
    priceSync: true,            // refresh prices in the background
    dealPct: 20,                // highlight offers this % below the fair price (median of real trades)
    dealScan: 6,                // market items you don't own to check for deals per background run (0 = off)
    marketDays: 14,             // only list on the Marketplace what should sell within this many days; the rest goes to merchants
    undercut: true,             // My market: a button per listing that fills in a price just under the cheaper offer (you save it yourself)
    undercutStep: 1,            // how many gold under the other offer
    marketAlert: true,          // My market: look every 10 minutes and say so in the game when someone asks less than you
    marketAlertDesktop: false,  // the same as a desktop notification (asks the browser for permission when turned on)
    lootRange: 'all',
    huntSort: 'default',
  };

  function mergeCfg(saved) {
    const c = JSON.parse(JSON.stringify(DEFAULT_CFG));
    if (!saved) return c;
    for (const k of Object.keys(saved)) {
      if (c[k] && typeof c[k] === 'object' && !Array.isArray(c[k])) Object.assign(c[k], saved[k]);
      else c[k] = saved[k];
    }
    return c;
  }

  const decode = (s) => String(s || '')
    .replace(/&#0?39;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&'); // &amp; last, so "&amp;lt;" stays "&lt;" (no double unescape)
  const stripTags = (s) => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  // Plain text of an HTML snippet we built ourselves (titles with <b>, <small> …). Uses the
  // browser's parser where there is one (popup, content script); a page is never run by it.
  const textOf = (h) => {
    if (typeof DOMParser === 'function') return (new DOMParser().parseFromString(String(h ?? ''), 'text/html').body.textContent || '').trim();
    let s = String(h ?? ''), prev;
    do { prev = s; s = s.replace(/<[^<>]*>/g, ''); } while (s !== prev);
    return s.replace(/[<>]/g, '').trim();
  };
  const num = (s) => +String(s == null ? '' : s).replace(/[,\s]/g, '') || 0;
  const attr = (tag, name) => { const m = tag.match(new RegExp('\\b' + name + '="([^"]*)"')); return m ? decode(m[1]) : null; };

  /* ---------- page → snapshot ---------- */
  function parseSnapshot(html) {
    const snap = { at: Date.now(), loggedIn: false, bars: {}, cds: {}, badges: {}, bosses: [] };
    // Top bar meters: <a class="top-stat bar-row" href="training-hall" data-bar="energy" data-label="Energy" data-cur= data-max= data-per= data-next= data-every=>
    for (const m of html.matchAll(/<a\b[^>]*\bdata-bar="(\w+)"[^>]*>/g)) {
      const tag = m[0];
      if (attr(tag, 'data-cur') == null) continue;
      snap.bars[m[1]] = {
        label: attr(tag, 'data-label') || m[1], href: attr(tag, 'href') || '',
        cur: num(attr(tag, 'data-cur')), max: num(attr(tag, 'data-max')),
        per: num(attr(tag, 'data-per')), next: num(attr(tag, 'data-next')), every: num(attr(tag, 'data-every')),
      };
    }
    snap.loggedIn = Object.keys(snap.bars).length > 0;
    if (!snap.loggedIn) return snap;

    let m;
    if ((m = html.match(/class="top-me-name"[^>]*>([^<]+)</))) snap.name = decode(m[1]).trim();
    if ((m = html.match(/href="profile\/(\d+)"/))) snap.id = m[1];
    if ((m = html.match(/class="top-me-level">\s*Lv\s*(\d+)/))) snap.level = +m[1];
    if ((m = html.match(/title="Experience:\s*([\d,]+)\s*\/\s*([\d,]+)/))) snap.xp = { cur: num(m[1]), max: num(m[2]) };
    if ((m = html.match(/data-server-time="(\d+)"/))) snap.serverSkew = +m[1] - Math.floor(Date.now() / 1000);
    if ((m = html.match(/<a class="location"[^>]*>([\s\S]*?)<\/a>/))) snap.location = stripTags(m[1]);
    snap.inFight = /You(?:&#0?39;|')re in a fight/i.test(html);

    // Cooldowns: <a class="top-cd" title="Booster cooldown …"> <span class="top-cd-label">Booster</span> <span class="top-cd-val"><span data-countdown="…">
    for (const c of html.matchAll(/<a class="top-cd([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g)) {
      const label = stripTags((c[3].match(/<span class="top-cd-label">([\s\S]*?)<\/span>/) || [])[1] || '').toLowerCase();
      if (!label) continue;
      const end = num((c[3].match(/data-countdown="(\d+)"/) || [])[1]);
      const title = attr(c[2], 'title') || '';
      const pct = (title.match(/(\d+)%\s*full/) || [])[1];
      const cap = (title.match(/until it reaches (\d+) hours/) || [])[1];
      snap.cds[label] = { end, pct: pct != null ? +pct : null, capH: cap ? +cap : null };
    }

    // Bosses above the menu: <a class="nav-boss" title="Boss awake: NAME in PLACE (level N), 3 of 5 left"> … <span data-countdown="…">
    for (const b of html.matchAll(/<a class="nav-boss"([^>]*)>([\s\S]*?)<\/a>/g)) {
      const t = (attr(b[1], 'title') || '').match(/Boss awake:\s*(.+?) in (.+?) \(level (\d+)\)(?:,\s*(\d+) of (\d+) left)?/i);
      if (!t) continue;
      snap.bosses.push({ name: t[1].trim(), region: t[2].trim(), level: +t[3], left: t[4] ? +t[4] : null, total: t[5] ? +t[5] : null,
                         end: num((b[2].match(/data-countdown="(\d+)"/) || [])[1]), href: attr(b[1], 'href') || 'hunting-grounds' });
    }

    // Badges: <span class="badge" data-badge="messages" hidden>0</span>
    for (const bd of html.matchAll(/data-badge="(\w+)"([^>]*)>(\d+)</g)) snap.badges[bd[1]] = /hidden/.test(bd[2]) ? 0 : +bd[3];
    return snap;
  }

  /* ---------- gold amounts: "1,234g", "10.6k", "2.5m" ---------- */
  function parseGold(s) {
    if (s == null) return null;
    const m = String(s).replace(/,/g, '').match(/([\d.]+)\s*([km])?/i);
    if (!m) return null;
    let v = parseFloat(m[1]);
    if (m[2]) v *= m[2].toLowerCase() === 'k' ? 1e3 : 1e6;
    return Math.round(v);
  }

  /* The game shortens big amounts ("15.4k g") but keeps the exact one in the title: <span title="15,412g">15.4k</span>.
   * Puts the exact amount in the text, so every parser below reads 15,412 instead of 15,400. */
  const exactGold = (html) => String(html ?? '').replace(/<(\w+)([^>]*\btitle=(["'])([\d,]+)\s*g(?:old)?\3[^>]*)>\s*([\d.,]+\s*[km]?)\s*g?\s*<\/\1>(?:\s*g\b)?/gi,
    (all, tag, attrs, q, exact, shown) => (Math.abs(parseGold(shown) - parseGold(exact)) <= 0.1 * parseGold(exact) ? `<${tag}${attrs}>${exact}g</${tag}>` : all));   // only when both say the same amount
  /* Someone else's ask, to undercut: the exact amount from a title when there is one. "15.4k" alone can mean anything from
   * 15,350 up, so take the lowest: a price just under it is cheaper than theirs for certain. */
  function askPrice(text, title) {
    const exact = String(title ?? '').match(/^\s*(\d[\d,]*)\s*(?:g(?:old)?\b.*)?$/i);
    if (exact) return parseGold(exact[1]);
    const v = parseGold(text), m = String(text ?? '').replace(/,/g, '').match(/\d+(?:\.(\d+))?\s*([km])/i);
    if (v == null || !m) return v;
    return Math.round(v - ((m[2].toLowerCase() === 'k' ? 1e3 : 1e6) / 10 ** (m[1] || '').length) / 2);
  }

  // on phones the fight log adds the age to the place: "Whispering Wildwood · 9h 37m ago"
  const placeOnly = (s) => (typeof s === 'string' ? s.replace(/\s*·\s*(?:[^·]*\bago|just now|yesterday)\s*$/i, '') : s);
  // a boss win reads "Boss slain" where other fights say "Won"
  const isWin = (result) => /won|victory|boss slain/i.test(result || '');
  /* Puts right what older versions stored wrong. Returns true if it changed anything.
   * before 0.49: "11.7k g" read as a loot item (the game shortened big gold amounts on 13 Dec 2026), moved back into gold / XP
   * before 0.59: boss wins stored as losses, and the time read as this computer's own time while the game writes UTC (utc: 1 = right) */
  function repairFight(f) {
    if (!f || !Array.isArray(f.items)) return false;
    let changed = false;
    if (!f.won && isWin(f.result)) { f.won = true; changed = true; }
    if (f.ts && !f.utc) { f.ts -= new Date(f.ts).getTimezoneOffset() * 60000; f.utc = 1; changed = true; }
    const place = placeOnly(f.region);
    if (place !== f.region) { f.region = place; changed = true; }
    f.items = f.items.filter((it) => {
      const m = String(it.name || '').trim().match(/^([\d,.]+\s*[km]?)\s*(g|XP)?$/i);
      if (!m || !/\d/.test(m[1])) return true;
      const v = parseGold(m[1]) * (it.n || 1);
      if (/xp/i.test(m[2] || '')) f.xp = (f.xp || 0) + v; else f.gold = (f.gold || 0) + v;
      changed = true; return false;
    });
    return changed;
  }
  const repairFights = (fights) => { let n = 0; for (const f of Object.values(fights || {})) if (repairFight(f)) n++; return n; };

  /* ---------- Fight log (/fight-log/pve) ---------- */
  function parseFightLog(html) {
    html = exactGold(html);
    const rows = [];
    // raw HTML has no <tbody> (browsers add it) – take everything after </thead>
    const table = (html.match(/<table class="table fight-table">([\s\S]*?)<\/table>/) || [])[1] || '';
    const body = table.replace(/<thead>[\s\S]*?<\/thead>/, '');
    for (const tr of body.split(/<tr[\s>]/).slice(1)) {
      const tds = [...tr.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
      const id = (tr.match(/fight\?b=(\d+)/) || [])[1];
      if (tds.length < 4 || !id) continue;
      const region = placeOnly(stripTags((tds[0][2].match(/<div[^>]*>([\s\S]*?)<\/div>/) || [])[1] || ''));
      const boss = /class="tag[^"]*"[^>]*>\s*Boss\s*</.test(tds[0][2]);
      const monster = stripTags(tds[0][2].replace(/<div[\s\S]*?<\/div>/, '').replace(/<span class="tag[\s\S]*?<\/span>/g, ''));
      const img = tds[0][2].match(/<img[^>]*src="([^"]+)"[^>]*title="([^"]+)"/) || tds[0][2].match(/<img[^>]*title="([^"]+)"[^>]*src="([^"]+)"/);
      const icon = img ? (img[1].includes('/') ? img[1] : img[2]) : null;
      const result = stripTags(tds[1][2]);
      const rewards = stripTags(tds[2][2]);
      let gold = 0, xp = 0; const items = [];
      for (const part of rewards.split('·').map((x) => x.trim()).filter(Boolean)) {
        let m;
        if (/in the temple/i.test(part)) continue;
        // since 13 Dec 2026 big amounts are shortened: "21.6k g", "1.5m g" (and possibly "1.2k XP")
        if ((m = part.match(/^([\d,.]+\s*[km]?)\s*g$/i))) gold += parseGold(m[1]);
        else if ((m = part.match(/^([\d,.]+\s*[km]?)\s*XP$/i))) xp += parseGold(m[1]);
        else if ((m = part.match(/^([\d,]+)\s*[×x]\s*(.+)$/))) items.push({ name: m[2], n: num(m[1]) });
        else if ((m = part.match(/^(.+?)\s*[×x]\s*([\d,]+)$/))) items.push({ name: m[1], n: num(m[2]) });
        else if (!/^[-—–]$/.test(part)) items.push({ name: part, n: 1 });
      }
      const when = attr(tds[3][1], 'title') || '';
      rows.push({ id, monster, region, boss, won: isWin(result), result, gold, xp, items,
                  ts: Date.parse(when.replace(',', '') + ' UTC') || null, utc: 1, icon });
    }
    const pg = stripTags((html.match(/<div class="pager">([\s\S]*?)<\/div>/) || [])[1] || '').match(/Page\s+(\d+)\s+of\s+(\d+)/i);
    return { rows, page: pg ? +pg[1] : 1, pages: pg ? +pg[2] : 1 };
  }

  /* ---------- Inventory (/inventory) ----------
   * <div class="item-row" id="item-97" data-type="material" data-suggest-name="Copper Trinket"
   *      data-suggest-icon="assets/icons/gold.png" data-suggest-meta="×9 · Loot"> … Sell to merchants (58g each) */
  function parseInventory(html) {
    html = exactGold(html);
    const items = [];
    const parts = html.split(/<div class="item-row\b/).slice(1);
    for (const p of parts) {
      const tag = p.slice(0, p.indexOf('>') + 1);
      const id = (attr(tag, 'id') || '').replace('item-', '');
      const name = attr(tag, 'data-suggest-name');
      if (!id || !name) continue;
      // the row ends where the next row or section starts – good enough for these markers
      const body = p.slice(0, 6000);
      const meta = attr(tag, 'data-suggest-meta') || '';
      const qty = +(meta.match(/×\s*([\d,]+)/) || [0, 1])[1].toString().replace(/,/g, '') || 1;
      const merchant = parseGold((stripTags(body).match(/Sell to merchants \(\s*([\d,.]+\s*[km]?)\s*g each\s*\)/) || [])[1]);
      items.push({
        id, name, qty, type: attr(tag, 'data-type') || '', category: meta.split('·')[1]?.trim() || '',
        icon: attr(tag, 'data-suggest-icon'),
        tradable: !/Yours to keep/.test(body.split(/<div class="item-actions/)[0]),
        equipped: /\bEquipped\b/.test(body.split(/<div class="item-actions/)[0]),
        merchant,
        // "20% drop from the Orchard Wasp Swarm in Nullvald Outskirts (Lv 2)"
        // the gear line: "Greatsword rank 1" (weapons), "Head · Light" (armour) – what keep/sell counts as your next step
        gear: gearLine(stripTags(body.split(/<div class="item-actions/)[0])),
        dropFrom: ((stripTags(body.split(/<div class="item-actions/)[0]).match(/([\d.]+)% drop from (?:the |an? )?(.+?) in ([^(]+?) \(Lv (\d+)\)/) || []).slice(1).join('|')) || null,
      });
    }
    return items;
  }

  const WEAPON_TYPES = 'Greatsword|Maul|Polearm|Bow|Sword (?:&amp;|&) Shield|Twin Axes|Dagger|Unarmed';
  function gearLine(text) {
    const t = String(text || '');
    let m = t.match(new RegExp('\\b(' + WEAPON_TYPES + ') rank (\\d+)'));
    if (m) return { type: m[1].replace('&amp;', '&'), rank: +m[2] };
    m = t.match(/·\s*(Light|Medium|Heavy)\s*·/);
    return m ? { weight: m[1].toLowerCase() } : null;
  }

  /* Shop value: until 9 Dec 2026 the Marketplace showed "Shop value 90g"; since then it shows "Merchants pay 18g"
   * (a fifth of it, rounded down). Without this the shop value went missing and with it every merchant price and
   * the caps that keep thin market prices honest. Amounts of 10,000+ read "21.6k g". */
  function shopOf(text) {
    const t = String(text || '');
    let m = t.match(/Merchants pay\s*:?\s*([\d,.]+\s*[km]?)\s*g/i);
    if (m) { const mer = parseGold(m[1]); return mer != null ? { merchant: mer, shop: mer * 5 } : {}; }
    m = t.match(/Shop value\s*:?\s*([\d,.]+\s*[km]?)\s*g/i);
    return m ? { shop: parseGold(m[1]) } : {};
  }

  /* ---------- Marketplace list (/market) ----------
   * <tr data-type data-suggest-name data-suggest-icon> <td><a href="market?view=271">…Shop value 90g</td>
   *   <td><b>179g</b></td> <td class="num">10<div>2 sellers</div></td> <td>Up to 5,000g<div>wants 1</div></td> */
  function parseMarketList(html) {
    html = exactGold(html);
    const out = {};
    for (const m of html.matchAll(/<tr data-type="([^"]*)" data-suggest-name="([^"]*)" data-suggest-icon="([^"]*)"[^>]*>([\s\S]*?)<\/tr>/g)) {
      const id = (m[4].match(/market\?view=(\d+)/) || [])[1];
      if (!id) continue;
      const tds = [...m[4].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]);
      const cheapest = /<b>/.test(tds[1] || '') ? parseGold(stripTags(tds[1])) : null;
      const sale = stripTags(tds[2] || '');
      const buy = stripTags(tds[3] || '');
      out[id] = {
        id, name: decode(m[2]), icon: decode(m[3]), type: m[1],
        ...shopOf(stripTags(tds[0])),
        cheapest,
        forSale: +(sale.match(/^(\d[\d,]*)/) || [0, 0])[1].toString().replace(/,/g, ''),
        sellers: +(sale.match(/(\d+) sellers?/) || [0, 0])[1],
        buyOrder: /Up to/i.test(buy) ? parseGold((buy.match(/Up to ([\d,.]+\s*[km]?)\s*g/i) || [])[1]) : null,
        wants: +(buy.match(/wants (\d+)/) || [0, 0])[1],
      };
    }
    return out;
  }

  /* ---------- Market item page (/market?view=ID) ----------
   * <div class="card tile"><div class="tile-value">752g</div><div class="muted small">Average sold, last 7 days</div></div> */
  function parseMarketView(html) {
    html = exactGold(html);
    const r = {};
    for (const t of html.matchAll(/<div class="tile-value">([\s\S]*?)<\/div>\s*<div class="muted small">([\s\S]*?)<\/div>/g)) {
      const v = stripTags(t[1]), label = stripTags(t[2]);
      if (/cheapest now/i.test(label)) r.cheapest = /\d/.test(v) ? parseGold(v) : null;
      else if (/average sold/i.test(label)) r.avg7 = /\d/.test(v) ? parseGold(v) : null;
      else if (/lowest.*highest/i.test(label)) {
        const [lo, hi] = v.split(/[–-]/);
        r.low7 = /\d/.test(lo || '') ? parseGold(lo) : null; r.high7 = /\d/.test(hi || '') ? parseGold(hi) : null;
      } else if (/sold in the last 7 days/i.test(label)) r.sold7 = /\d/.test(v) ? parseGold(v) : 0;
    }
    Object.assign(r, shopOf(stripTags(html)));
    const name = html.match(/<h2>\s*([^<]+?)\s*<span class="tag/);
    if (name) r.name = decode(name[1]);
    // daily sold-price history: data-price-chart='{"from","to","points":[[day, avg, low, high, qty], …]}'
    const ch = html.match(/data-price-chart="([^"]*)"/);
    if (ch) { try { r.hist = (JSON.parse(decode(ch[1])).points || []).map((x) => x.slice(0, 5)); } catch (e) { /* ignore */ } }
    // latest individual sales: <td title="4 Dec 2026, 02:43">…</td><td class="num">10</td><td>73g…</td>
    // the title is realm time (UTC), like the fight log – not this computer's own time
    const ls = html.indexOf('Latest sales');
    if (ls > 0) {
      const tb = html.slice(ls, html.indexOf('</table>', ls) + 8);
      r.sales = [...tb.matchAll(/<tr>\s*<td[^>]*title="([^"]+)"[^>]*>(?:(?!<\/td>)[\s\S])*<\/td>\s*<td[^>]*>\s*([\d,]+)\s*<\/td>\s*<td[^>]*>\s*(?:<\w[^>]*>\s*)*([\d,.]+\s*[km]?)\s*g/g)]
        .map((m) => ({ ts: Date.parse(decode(m[1]).replace(',', '') + ' UTC') || null, qty: num(m[2]), price: parseGold(m[3]) }))
        .filter((x) => x.price > 0).slice(0, 25);
    }
    return r;
  }
  // a view of one range (e.g. 7 days) must not wipe a longer history we already have
  function mergeMarketView(old, v) {
    const out = Object.assign({}, old || {}, v);
    if (old?.hist && v.hist) { const m = new Map(old.hist.map((x) => [x[0], x])); for (const x of v.hist) m.set(x[0], x); out.hist = [...m.values()].sort((a, b) => a[0] - b[0]).slice(-120); }
    return out;
  }

  /* ---------- is the market price legit? ----------
   * Nullvald's market is young: early-game materials sell for many times their shop value, and some
   * trades are clearly not real (1g, 10,600g – gold moved between players). We value an item on what
   * it really sells for:
   *   1. samples = the latest individual sales + older daily averages (qty-weighted)
   *   2. drop trades below the merchant price (20% of shop value) or above OUTLIER× the shop value,
   *      and days whose range is that wild, then anything more than 4× away from the median
   *   3. fair = qty-weighted median of the last 7 days, trend = last 2 days vs the days before
   *   4. value used everywhere = min(fair, cheapest offer) and never above CAP× the shop value */
  // Market maths takes a Player context (shared/playercontext.js): its cfg and its market settings (cap, outlier, tax),
  // with the Haggler rank from the setting or the synced Boons page already resolved
  function wMedian(arr) {   // arr: [{price, qty}]
    const a = arr.filter((x) => x.qty > 0).sort((x, y) => x.price - y.price);
    const tot = a.reduce((s, x) => s + x.qty, 0); if (!tot) return null;
    let acc = 0; for (const x of a) { acc += x.qty; if (acc >= tot / 2) return x.price; } return a[a.length - 1].price;
  }
  function wQuant(arr, q) {
    const a = arr.filter((x) => x.qty > 0).sort((x, y) => x.price - y.price);
    const tot = a.reduce((s, x) => s + x.qty, 0); if (!tot) return null;
    let acc = 0; for (const x of a) { acc += x.qty; if (acc >= tot * q) return x.price; } return a[a.length - 1].price;
  }
  // pc: a Player context – its market settings
  function assessMarket(p, pc, nowMs = Date.now()) {
    if (!p) return null;
    const M = pc.market;
    const shop = p.shop || null;
    const lo = shop ? shop * 0.2 : 0, hi = shop ? shop * M.outlier : Infinity;
    const sales = (p.sales || []).map((s) => ({ ts: s.ts || nowMs, price: s.price, qty: s.qty || 1, src: 'sale' }));
    const oldestSale = sales.length ? Math.min(...sales.map((s) => s.ts)) : nowMs;
    const samples = [...sales]; let wildDays = 0;
    for (const [day, avg, low, high, qty] of p.hist || []) {
      const t = day * 1000;
      if (t + 86400e3 > oldestSale) continue;                    // already covered by individual sales
      if (shop && (low < lo || high > hi)) { wildDays++; if (low < lo && high > hi) continue; }   // average polluted by both ends
      samples.push({ ts: t + 43200e3, price: avg, qty: qty || 1, src: 'day' });
    }
    if (!samples.length && p.avg7 && (p.sold7 || 0) > 0) samples.push({ ts: nowMs, price: p.avg7, qty: p.sold7, src: 'avg7' });
    const inBounds = samples.filter((x) => x.price >= lo && x.price <= hi);
    const outUnits = samples.reduce((s, x) => s + x.qty, 0) - inBounds.reduce((s, x) => s + x.qty, 0);
    const m0 = wMedian(inBounds);
    const kept = m0 ? inBounds.filter((x) => x.price <= m0 * 4 && x.price >= m0 / 4) : inBounds;
    const outliers = samples.length - kept.length;
    const week = kept.filter((x) => x.ts >= nowMs - 7 * 86400e3);
    const base = week.length ? week : kept;
    const fair = wMedian(base);
    const units = base.reduce((s, x) => s + x.qty, 0);
    const spread = fair ? ((wQuant(base, 0.75) - wQuant(base, 0.25)) / fair) : null;
    // trend: the newest third of the units sold (last 14 days) against the rest
    const win = kept.filter((x) => x.ts >= nowMs - 14 * 86400e3).sort((a, b) => b.ts - a.ts);
    const wU = win.reduce((s, x) => s + x.qty, 0);
    const recent = [], before = []; let acc = 0;
    for (const x of win) { (acc < wU / 3 ? recent : before).push(x); acc += x.qty; }
    const rU = recent.reduce((s, x) => s + x.qty, 0), bU = before.reduce((s, x) => s + x.qty, 0);
    const trend = rU >= 3 && bU >= 3 && recent.length + before.length >= 3 ? wMedian(recent) / wMedian(before) - 1 : null;
    const recentMed = trend != null ? wMedian(recent) : null;
    // rare items (boss trophies, rare drops) sell a few a week at most: look at 30 days of real trades instead
    const m30 = kept.filter((x) => x.ts >= nowMs - 30 * 86400e3);
    const u30 = m30.reduce((s, x) => s + x.qty, 0);
    const trades30 = new Set(m30.map((x) => Math.floor(x.ts / 60000) + '|' + x.price)).size;
    const days30 = new Set(m30.map((x) => Math.floor(x.ts / 86400e3))).size;
    const fair30 = wMedian(m30), q25_30 = wQuant(m30, 0.25);
    const low30 = m30.length ? Math.min(...m30.map((x) => x.price)) : null;
    const spread30 = fair30 ? (wQuant(m30, 0.75) - q25_30) / fair30 : null;
    // a few trades on different days at about the same price is a real price, just a slow one
    const rareOk = trades30 >= 3 && days30 >= 2 && (spread30 ?? 1) < 0.6;
    const days = new Set(base.map((x) => Math.floor(x.ts / 86400e3))).size;
    // several rows in the same minute at the same price are one buyer clearing one listing – count them as one trade
    const trades = new Set(base.map((x) => Math.floor(x.ts / 60000) + '|' + x.price)).size;
    const conf = units >= 40 && trades >= 5 && days >= 2 && (spread ?? 1) < 0.6 ? 'high' : units >= 10 && trades >= 3 ? 'medium' : 'low';
    // value we actually use
    let value = fair;
    if (p.cheapest && (value == null || p.cheapest < value)) value = p.cheapest;
    if (conf === 'low' && shop) value = Math.min(value ?? Infinity, Math.round(shop * 1.5));
    if (value == null && p.buyOrder) value = p.buyOrder;
    const capped = shop && M.cap > 0 && value != null && value > shop * M.cap;
    if (capped) value = Math.round(shop * M.cap);
    if (value === Infinity) value = null;
    const ratio = fair && shop ? fair / shop : null;
    // ---- does it actually sell, and is the cheapest ask real? ----
    // real units sold in the last 7 days: bounds-filtered sales, or the game's own tile when nothing was filtered out
    const weekUnits = week.reduce((a, x) => a + x.qty, 0);
    const clean = !(outUnits > 0 || wildDays);
    const sold7 = clean ? Math.max(weekUnits, p.sold7 || 0) : weekUnits;
    const perDay = sold7 / 7;
    const forSale = p.forSale || 0;
    const supplyDays = perDay > 0 ? forSale / perDay : (forSale > 0 ? Infinity : 0);   // how long today's listings take to clear
    const ask = p.cheapest || null;
    // an ask is a price only when trades back it: far above what it really sells for (or above the shop cap) it is a hopeful listing
    const askGap = ask && fair ? ask / fair : null;
    const phantom = !!ask && ((askGap != null && askGap >= 2.5) || (fair == null && shop && ask > shop * M.cap));
    const unproven = !!ask && fair == null;
    const flags = [];
    if (outUnits > 0 || wildDays) flags.push('wild');
    if (conf === 'low') flags.push('thin');
    if (trend != null && trend <= -0.2) flags.push('falling'); else if (trend != null && trend >= 0.2) flags.push('rising');
    if (ratio != null && ratio >= 2.5) flags.push('inflated');
    if (phantom) flags.push('phantom');
    if (sold7 < 5 || trades < 3) flags.push('slow');
    if (supplyDays > 60 && forSale >= 10) flags.push('glut');
    const verdict = flags.includes('thin') ? 'thin' : flags.includes('falling') ? 'falling' : flags.includes('inflated') ? 'inflated' : flags.includes('rising') ? 'rising' : 'steady';
    return { value, fair, conf, trend, recentMed, u30, trades30, fair30, q25_30, low30, rareOk, ratio, shop, units, trades, perDay, sold7, days, forSale, sellers: p.sellers || 0, supplyDays, ask, askGap, phantom, unproven, spread, outliers, outUnits, wildDays, capped, flags, verdict, cheapest: p.cheapest || null, avg7: p.avg7 || null };
  }
  const VERDICTS = {
    steady: ['✓ Steady', '#8fd16f', 'Plenty of sales at consistent prices – the market price is believable.'],
    rising: ['📈 Rising', '#7fb0ff', 'Recent sales are 20%+ above the days before.'],
    falling: ['📉 Falling', '#e0a03a', 'Recent sales are 20%+ below the days before – sell sooner rather than later, and don\'t count on the average.'],
    inflated: ['⚠ Inflated', '#e07560', 'Selling for 2.5×+ its shop value – an early-market premium that usually drifts down as more players gather it.'],
    thin: ['❔ Too few sales', '#9c8b6c', 'Not enough real trades to trust a price – valued conservatively (cheapest offer, at most 1.5× shop value).'],
  };

  /* ---------- Adventurers' Guild (/adventurers-guild) ----------
   * <div class="card mission ready"> … <div class="muted small">Collection · <span class="rank-badge">F</span></div>
   *   <b>Bring in 3 × <img src="assets/icons/gold.png"> Copper Trinket (dropped by monsters)</b>
   *   <div class="small">3 / 3 owned · <b>Ready to hand in</b> · <span class="tag">700g</span> <span class="tag">14 XP</span> <span class="tag tag-gold">6 rank points</span> */
  function parseGuild(html) {
    html = exactGold(html);
    const text = stripTags(html);
    const g = { at: Date.now(), missions: [] };
    let m;
    if ((m = text.match(/([A-S])-rank adventurer/))) g.rank = m[1];
    if ((m = text.match(/([\d,]+)\s*\/\s*([\d,]+) rank points to ([A-S])-rank/))) { g.points = num(m[1]); g.nextPoints = num(m[2]); g.nextRank = m[3]; }
    if ((m = text.match(/([\d,]+) missions completed/))) g.completed = num(m[1]);
    if ((m = text.match(/Today's missions\s*·\s*(\d+)\s*\/\s*(\d+) handed in/i))) g.today = { handed: +m[1], total: +m[2] };
    if ((m = text.match(/This week:\s*(\d+)\s*\/\s*(\d+) days/i))) g.week = { days: +m[1], of: +m[2] };
    const parts = html.split(/<div class="card mission\b/).slice(1);
    for (const p of parts) {
      const cls = p.slice(0, p.indexOf('>'));
      const body = p.slice(0, 3000);
      const type = stripTags((body.match(/<div class="muted small">([\s\S]*?)<span/) || [])[1] || '').replace(/·\s*$/, '').trim();
      const headRaw = (body.match(/<b>([\s\S]*?)<\/b>/) || [])[1] || '';
      const head = stripTags(headRaw);
      const img = (headRaw.match(/<img[^>]*src="([^"]+)"/) || [])[1] || null;
      const small = stripTags((body.match(/<div class="small">([\s\S]*?)<\/div>/) || [])[1] || '');
      const prog = small.match(/^([\d,]+)\s*\/\s*([\d,]+)/);
      let verb = '', n = 0, target = head;
      if ((m = head.match(/^(Slay|Bring in|Catch|Gather|Spend)\s+([\d,]+)\s*×?\s*(.*)$/i))) { verb = m[1]; n = num(m[2]); target = m[3].trim(); }
      const kind = /hunt/i.test(type) ? 'hunt' : /collection/i.test(type) ? 'collect' : /gather/i.test(type) ? 'gather' : /train/i.test(type) ? 'train' : 'other';
      g.missions.push({
        type, kind, title: head, target: target.replace(/\s*\(dropped by monsters\)/i, '').trim(), targetIcon: img,
        need: prog ? num(prog[2]) : n, have: prog ? num(prog[1]) : 0, owned: /owned/.test(small),
        ready: /\bready\b/.test(cls) || /Ready to hand in/i.test(small),
        handed: /handed|turned-in|claimed/.test(cls) || /Handed in/i.test(small),
        gold: parseGold((small.match(/([\d,.]+\s*[km]?)\s*g\b/) || [])[1]) || 0,
        xp: num((small.match(/([\d,]+) XP/) || [])[1]), pts: num((small.match(/([\d,]+) rank points/) || [])[1]),
      });
    }
    return g;
  }

  /* ---------- Shops (/shops/apothecary, /shops/confectioner, /shops/armorer?weight=…, /shops/blacksmith?forge=…) ----------
   * <form class="card shop-item"> <input name="item" value="65"> <div class="shop-icon"><img src="…"></div> <h3>Greater Healing Draught</h3>
   *   <p class="muted small">Restores 150 health.</p> <div class="shop-stats"><span class="tag">+30 min medical cooldown</span></div>
   *   <ul class="shop-needs"><li>1× <button class="mat-pop" data-pop="mat-282"><img src="…nettle_bundle.png"> Nettle Bundle</button> <span>(0)</span></li></ul>
   *   <div class="price">400g <span>+ materials</span></div> */
  const SHOP_PAGES = [
    ['apothecary', 'shops/apothecary', 'Willowmere Apothecary'],
    ['confectioner', 'shops/confectioner', 'The Honeycomb'],
    ['armorer', 'shops/armorer?weight=light', 'The Iron Mantle (light)'],
    ['armorer', 'shops/armorer?weight=medium', 'The Iron Mantle (medium)'],
    ['armorer', 'shops/armorer?weight=heavy', 'The Iron Mantle (heavy)'],
    ...['greatsword', 'maul', 'polearm', 'bow', 'sword_shield', 'twin_axes', 'dagger', 'unarmed']
      .map((f) => ['blacksmith', `shops/blacksmith?forge=${f}`, `Brannoc's Forge (${f.replace('_', ' & ')})`]),
    ...['mining', 'woodcutting', 'foraging', 'fishing', 'trapping']
      .map((k) => ['blacksmith', `shops/blacksmith?forge=tools&skill=${k}`, `Brannoc's Forge (${k} tools)`]),
  ];
  function parseShop(html, page) {
    html = exactGold(html);
    const out = [];
    for (const part of html.split(/<form[^>]*class="card shop-item/).slice(1)) {
      const body = part.slice(0, part.indexOf('</form>') > 0 ? part.indexOf('</form>') : 4000);
      const id = (body.match(/name="item" value="(\d+)"/) || [])[1];
      const name = stripTags((body.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1] || '');
      if (!id || !name) continue;
      const needs = [...body.matchAll(/<li[^>]*>\s*([\d,]+)\s*×\s*<button[^>]*data-pop="mat-(\d+)"[^>]*>\s*(?:<img[^>]*src="([^"]+)"[^>]*>)?\s*([\s\S]*?)<\/button>(?:\s*<span[^>]*>\s*\(([\d,]+)\))?/g)]
        .map((m) => ({ qty: num(m[1]), matId: m[2], icon: m[3] || null, name: stripTags(m[4]), seen: m[5] != null ? num(m[5]) : null }));
      out.push({
        id, name, shop: page[0], path: page[1], shopName: page[2],
        icon: (body.match(/<div class="shop-icon">\s*<img[^>]*src="([^"]+)"/) || [])[1] || null,
        desc: stripTags((body.match(/<p class="muted small">([\s\S]*?)<\/p>/) || [])[1] || ''),
        stats: [...body.matchAll(/<span class="tag[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => stripTags(m[1])).filter(Boolean),
        needs, price: stripTags((body.match(/<div class="price">([\s\S]*?)<\/div>/) || [])[1] || '').replace(/\s*\+ materials/, ''),
        locked: /shop-item locked/.test('class="card shop-item' + part.slice(0, 40)),
      });
    }
    return out;
  }

  /* ---------- Gathering skills (/gathering) ----------
   * <div class="skill-tile"><div class="skill-head">…<b>Mining</b><small>Level 2</small></div> …
   *   <div class="muted small">185 / 252 to level 3</div> <div class="skill-tool small"><img src="…"> Worn Pickaxe <span class="condition" title="Condition: 100%"> */
  /* Boons page: <article class="boon" id="boon-ironstomach"> … <p class="small muted">Rank 3 / 10</p> */
  function parseBoons(html) {
    const ranks = {};
    for (const m of html.matchAll(/<article class="boon[^"]*"\s+id="boon-([\w-]+)"[\s\S]*?Rank\s+(\d+)\s*\/\s*\d+/g)) ranks[m[1]] = +m[2];
    return Object.keys(ranks).length ? { at: Date.now(), ranks } : null;
  }
  /* Training Hall: focus multiplier, current programme, next programme and trained stats */
  function parseTraining(html) {
    html = exactGold(html);
    if (!/class="gym-meta"/.test(html)) return null;
    const num = (x) => +String(x).replace(/[^\d.]/g, '');
    const kg = (x) => { const m = String(x).trim().match(/([\d.,]+)\s*(k|m)?/i); return m ? num(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : 1) : null; };
    const out = { at: Date.now(), stats: {} };
    let m;
    if ((m = html.match(/class="focus-mult">\s*×\s*([\d.]+)/))) out.focusMult = +m[1];
    if ((m = html.match(/<b>\s*([\d.]+)\s*×\s*<\/b>\s*<span>\s*gains/))) out.prog = +m[1];
    if ((m = html.match(/Next:\s*(?:<b>)?\s*([^·<]+?)\s*(?:<\/b>)?\s*·\s*([\d.]+)\s*×\s*·\s*(?:<[^>]+>\s*)*([\d.,]+\s*[km]?)/i))) out.next = { name: m[1].trim(), mult: +m[2], price: kg(m[3]) };
    for (const st of ['Strength', 'Defense', 'Accuracy', 'Evasion']) {
      const r = new RegExp('<h3>\\s*' + st + '\\s*</h3>\\s*<div class="stat-value"[^>]*>\\s*([\\d,]+)');
      if ((m = html.match(r))) out.stats[st] = num(m[1]);
    }
    // what one session gives right now, every bonus counted: the game's own estimate (data-train-est m[1] × data-train-mult)
    const est = decode((html.match(/data-train-est="([^"]*)"/) || [])[1] || ''), one = +(est.match(/"m":\[[^,\]]+,([\d.]+)/) || [])[1];
    // (the average of the four stats, in case a player's bonuses differ per stat)
    const mults = [...html.matchAll(/data-train-mult="([\d.]+)"/g)].map((x) => +x[1]).filter((x) => x > 0);
    if (one > 0) out.gain = one * (mults.length ? mults.reduce((a, b) => a + b, 0) / mults.length : 1);
    // the game's estimate for 1, 2, 3 … sessions (est.m, cumulative): how fast its gains fall tells how much focus a
    // session uses (focusPerSession below). Kept short: 200 sessions is plenty.
    try { const E = JSON.parse(est); if (Array.isArray(E?.m) && E.m.length > 3) out.estM = E.m.slice(0, 201).map((x) => Math.round(+x * 1e4) / 1e4); } catch (e) { /* no estimate */ }
    // battle stats ("In battle 688 +37%": trained plus weapon, armour, school and Boons) – what fights use (wiki/battles)
    out.battle = {};
    for (const st of ['Strength', 'Defense', 'Accuracy', 'Evasion']) {
      const r = new RegExp('<h3>\\s*' + st + '\\s*</h3>[\\s\\S]{0,600}?In battle\\s*<b>\\s*([\\d,]+)');
      if ((m = html.match(r))) out.battle[st] = num(m[1]);
    }
    if (!Object.keys(out.battle).length) delete out.battle;
    // your martial school: name, rank, active or not, and its strengths at your rank (NT.fight reads the abilities)
    const ms = (html.match(/<section class="card my-school">([\s\S]*?)<\/section>/) || [])[1];
    if (ms) {
      const strong = (ms.match(/<h3[^>]*>\s*Strengths\s*<\/h3>\s*<ul[^>]*>([\s\S]*?)<\/ul>/) || [])[1] || '';
      out.school = {
        name: decode(stripTags((ms.match(/<h2>([\s\S]*?)<(?:a|\/h2)/) || [])[1] || '')).trim(),
        rank: +((stripTags(ms).match(/Rank\s+(\d+)/) || [])[1] || 0) || null,
        // school XP still needed for the next rank ("7,741 XP to rank 3 · Apprentice"); null at rank 10 or when not shown
        xpLeft: num((stripTags(ms).match(/([\d,]+)\s*XP to rank/) || [])[1] || '') || null,
        active: /Active with/i.test(ms),
        traits: [...strong.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => decode(stripTags(x[1].replace(/<span class="muted[^"]*">[\s\S]*?<\/span>/g, ''))).replace(/\s+/g, ' ').trim()).filter(Boolean),
      };
    }
    // mastery echoes: a smaller version of a mastered school's signature ability, in every fight (li without echo-off)
    const ec = (html.match(/<section class="card mastery-echoes">([\s\S]*?)<\/section>/) || [])[1];
    if (ec) {
      out.echoes = [...ec.matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/g)].filter((x) => !/echo-off/.test(x[1])).map((x) => ({
        school: decode(stripTags((x[2].match(/<b>([\s\S]*?)<\/b>/) || [])[1] || '')),
        text: decode(stripTags((x[2].match(/<span class="small">([\s\S]*?)<\/span>/) || [])[1] || '')),
      })).filter((e) => e.school && e.text);
    }
    out.total = Object.values(out.stats).reduce((a, b) => a + b, 0) || null;
    if ((m = html.match(/data-bar="focus"[^>]*data-cur="(\d+)"/))) out.focus = +m[1];
    return out.prog ? out : null;
  }
  /* Focus one training session uses (the wiki only says 2–3), 25 Dec 2026, ansjo: from the Player API when you have it,
   * else from the Training Hall's own estimate, else 2.5. Returns { per, src: 'api' | 'hall' | null }.
   *  api:  days of the "training" section: focus spent ÷ sessions (at least 40 sessions)
   *  hall: est.m[n] is the game's expected gain for n sessions at your focus; session n gains base × focusMult(F0 − d(n−1)),
   *        so each session's share against the first one gives d. Sessions near 0 focus and tiny gains are left out. */
  function focusPerSession(train, apiCache) {
    for (const [k, hit] of Object.entries(apiCache || {})) {
      if (!k.startsWith('training|') || !NT.api) continue;
      const sum = NT.api.sumDays(NT.api.daysOf(hit?.data));
      const fk = Object.keys(sum).find((p) => /focus/i.test(p) && !/gain|stat/i.test(p)), sk = Object.keys(sum).find((p) => /session/i.test(p) && !/focus|energy/i.test(p));
      if (fk && sk && sum[sk] >= 40 && sum[fk] > 0) { const per = sum[fk] / sum[sk]; if (per >= 1 && per <= 5) return { per: Math.round(per * 100) / 100, src: 'api' }; }
    }
    const m = train?.estM, F0 = train?.focus;
    if (Array.isArray(m) && m.length > 6 && F0 > 30) {
      // fit d (and whether a session counts its focus before or after paying it) to the gains' shape, scale left free
      const g = []; for (let k = 1; k < m.length; k++) { const x = m[k] - m[k - 1]; if (!(x > 0)) break; g.push(x); }
      let best = null;
      if (g.length >= 6 && g[0] >= 3) for (let o = 0; o <= 1; o++) for (let d = 1; d <= 5.0001; d += 0.01) {
        let n = 0, gp = 0, pp = 0; const p = [];
        for (let k = 0; k < g.length; k++) { const F = F0 - d * (k + o); if (F < 20) break; p.push(focusMult(F)); n++; }
        if (n < 6) continue;
        for (let k = 0; k < n; k++) { gp += g[k] * p[k]; pp += p[k] * p[k]; }
        const c = gp / pp; let err = 0; for (let k = 0; k < n; k++) err += (g[k] - c * p[k]) ** 2;
        err /= n; if (!best || err < best.err - 1e-12) best = { err, d, o };
      }
      if (best) return { per: Math.round(best.d * 100) / 100, src: 'hall', after: !!best.o };
    }
    return { per: 2.5, src: null };
  }
  /* What focus does to a session's gain. This curve gives every value in the wiki's table (0 to 3,000 focus) and the
   * Training Hall's own ×1.80 at 395 focus (checked 24 Dec 2026). */
  const focusMult = (f) => (f > 0 ? 1 + 0.5 * Math.log(1 + f / 100) : 1);
  // what the Training Hall said a session gives (nt_cal); null without energy, so the last known gain stays
  const calFromTraining = (t) => (t?.gain > 0 && t.focus >= 0 && t.prog ? { gain: t.gain, focus: t.focus, prog: t.prog, at: t.at } : null);
  // stats per session at ×1 focus, before programme and Discipline. Worked out when needed: the Boons page may be read later.
  const calBase = (cal, discipline = 0) => (cal?.gain > 0 && cal.prog ? cal.gain / (focusMult(cal.focus) * cal.prog * (1 + 0.005 * discipline)) : cal?.base || null);
  // what selling an item really brings: merchants and buy orders are certain, a market price only counts
  // when there are enough real trades and it isn't flagged as inflated
  function sellNow(p, inv, pc) { return Math.max(0, Math.floor(sellPlan(p, inv, pc, 1).each)); }
  // per-unit value used by the planners: what one unit really brings
  const sellUnit = (p, inv, pc) => sellPlan(p, inv, pc, 1).each;
  /* What to do with `qty` of an item – the one place every screen asks:
   *   merchants  certain and instant, 20% of shop value
   *   order      a buy order pays out now, up to the amount it wants
   *   market     only what should sell within cfg.marketDays at today's real pace (units sold per day),
   *              and only when it beats merchants by a margin that is worth a listing slot (you get 20)
   * A cheapest ask never counts as a price on its own: it has to be backed by real trades. */
  function sellPlan(p, inv, pc, qty = 1) {
    const cfg = pc.cfg, M = pc.market;
    const tax = taxRate(pc), days = Math.max(1, +(cfg.marketDays ?? 14));
    const mer = merchantPrice(p, inv) || 0;
    const q = Math.max(1, qty | 0);
    const bo = p && p.buyOrder ? Math.floor(p.buyOrder * (1 - tax)) : 0;
    const a = p && (p.sales || p.hist || p.shop || p.avg7) ? assessMarket(p, pc) : null;
    const why = [], plan = { route: 'merchants', mer, boNet: bo, net: null, listQty: 0, orderQty: 0, merchQty: q, eta: null, a, why, perDay: a?.perDay ?? null };
    let left = q, total = 0;
    if (bo > mer && bo > 0) {                     // a buy order is real money held for you
      const n = Math.min(left, p.wants || left); plan.orderQty = n; left -= n; total += n * bo;
      why.push(`a buy order pays ${bo}g each for up to ${n}`);
    }
    if (left > 0 && a && a.fair) {
      const slow = a.flags.includes('slow') || a.conf === 'low';
      // rare but valuable (boss trophies, rare drops): only a few trades, but on different days at a steady price
      const rare = slow && a.rareOk && a.q25_30 != null;
      // the price to expect: never above the cheapest offer, the recent median when it is falling, or the shop-value cap;
      // a rare item is priced at the low end of its last 30 days of real trades
      let price = rare ? Math.min(a.q25_30, a.cheapest || Infinity)
        : Math.min(a.fair, a.cheapest || Infinity, a.recentMed != null && a.recentMed < a.fair ? a.recentMed : Infinity);
      if (M.cap > 0 && a.shop) price = Math.min(price, Math.round(a.shop * M.cap));
      const net = Math.floor(price * (1 - tax));
      plan.net = net; plan.rare = rare;
      const worth = rare ? net - mer >= Math.max(100, mer) : net >= mer * 1.2 && net - mer >= 2;
      const perDay = rare ? a.u30 / 30 : a.perDay;
      const pace = perDay * (a.flags.includes('glut') ? 0.5 : 1) * days;       // units that should sell in the window
      const cap = Math.floor(pace);
      if (slow && !(rare && worth)) why.push(`only ${a.sold7} sold in 7 days (${a.trades} trade${a.trades === 1 ? '' : 's'}) – too slow to list`);
      else if (!worth) why.push(`the market pays ${net}g after tax, not clearly more than merchants (${mer}g)`);
      else if (cap < 1) why.push(`selling about ${perDay.toFixed(1)}/day – a listing would sit for more than ${days} days`);
      else {
        // one listing holds any number of units (you get 20 listings), so the limit is what sells in the window
        const n = Math.min(left, cap);
        if (n * (net - mer) >= 25 || n === left && net - mer >= 10) {
          plan.listQty = n; left -= n; total += n * net; plan.eta = Math.max(1, Math.ceil(n / perDay)); plan.perDay = perDay;
          if (rare) why.push(`rare: ${a.trades30} trades in 30 days at about ${a.fair30}g – priced at the low end`);
          if (a.flags.includes('glut')) why.push(`${a.forSale} already listed vs ${a.sold7} sold a week – undercut to sell`);
        } else why.push(`gain from listing is only ${Math.round(n * (net - mer))}g – not worth a listing slot`);
      }
    } else if (left > 0 && a && a.ask) why.push(a.phantom ? `cheapest ask ${a.ask}g is not a real price – nothing sells near it` : 'no real sales yet – the asking price is unproven');
    plan.merchQty = left; total += left * mer;
    plan.total = total; plan.each = total / q;
    plan.route = plan.orderQty >= q ? 'order' : plan.listQty > 0 ? 'market' : plan.orderQty ? 'order' : 'merchants';
    return plan;
  }
  /* Is the cheapest offer a deal? The one check the Market tab, the Marketplace list and the hub share.
   *   flip    cheaper than merchants pay: certain profit, no sales needed
   *   market  well under what it really sells for: the fair price (or the recent median when it is falling),
   *           backed by real trades – a steady seller, or a rare item priced under every trade of the last 30 days
   * A false or hopeful listing never counts, and neither does an item without real sales.
   * pc: a Player context – an item in its Bank or on its keep-all list (pc.notForSale) is never a flip and gets no
   * resale profit (profit: null, kept: true): it can still be a buy deal (market / rare), as you keep what you buy. */
  function dealFor(p, pc) {
    if (!p || !p.cheapest) return null;
    const kept = !!(p.name && pc.notForSale(p.name));
    const cfg = pc.cfg;
    const ask = p.cheapest, tax = taxRate(pc), pct = Math.max(1, +(cfg.dealPct ?? 20)) / 100;
    const mer = merchantPrice(p);
    if (mer && ask < mer && !kept) return { kind: 'flip', ask, ref: mer, off: (mer - ask) / mer, profit: mer - ask, a: null };
    const a = p.sales || p.hist || p.avg7 ? assessMarket(p, pc) : null;
    if (!a || !a.fair || a.phantom) return null;
    const proven = a.conf !== 'low' && !a.flags.includes('slow');
    let ref = proven ? Math.min(a.fair, a.recentMed ?? Infinity) : a.fair30;
    if (!ref) return null;
    if (!proven && !(a.rareOk && a.low30 != null && ask < a.low30)) return null;
    const off = (ref - ask) / ref;
    if (off < pct) return null;
    if (kept) return { kind: proven ? 'market' : 'rare', ask, ref, off, profit: null, kept: true, a };
    return { kind: proven ? 'market' : 'rare', ask, ref, off, profit: Math.floor(ref * (1 - tax)) - ask, a };
  }
  function findDeals(prices, pc) {
    const out = [];
    for (const [id, p] of Object.entries(prices || {})) { if (!p?.name) continue; const d = dealFor(p, pc); if (d) out.push(Object.assign(d, { id, p })); }
    // certain profit first, then the deepest discount
    return out.sort((x, y) => (y.kind === 'flip') - (x.kind === 'flip') || y.off - x.off);
  }
  // is this item backed off after a failed View read? (the Price book sets retryAt; the background skips it until then)
  const viewBackedOff = (p, t = Date.now()) => !!(p?.retryAt && p.retryAt > t);
  /* The View reads worth doing for deals: after a List read, the item pages to read so the fair price behind a deal is
   * real – offers that already look like a deal first, then new cheaper offers, then items never read, then the oldest.
   * pc: a Player context (its cfg.dealScan, cfg.dealPct and market settings); own: ids of items you own (their pages are
   * read anyway). An item in the Bank or on keep-all is never a flip, so it is read even under the merchant price: only
   * real sales make it a (buy) deal. Returns [{ id, p }], at most cfg.dealScan (0–20). */
  function viewReadCandidates(prices, pc, own = [], t = Date.now()) {
    const cfg = pc.cfg;
    const n = Math.max(0, Math.min(20, +(cfg.dealScan ?? 6)));
    if (!n) return [];
    const ownIds = new Set([...own].map(String));
    const rank = (p) => {
      const age = t - (p.viewAt || 0);
      if (age < 30 * 60000 || viewBackedOff(p, t)) return null;                          // just read, or backed off
      const mer = merchantPrice(p);
      if (mer && p.cheapest < mer && !pc.notForSale(p.name)) return null;                // certain profit: no sales needed
      const fair = p.viewAt ? assessMarket(p, pc, t)?.fair : null;
      if (fair && p.cheapest <= fair * (1 - (cfg.dealPct || 20) / 100)) return 0;        // looks like a deal: confirm it
      if (p.viewCheapest && p.cheapest < p.viewCheapest) return 1;                       // a cheaper offer since we last looked
      if (!p.viewAt) return 2;
      return age > 24 * 3600000 ? 3 : null;
    };
    return Object.entries(prices || {})
      .filter(([id, p]) => p?.cheapest && p.name && !ownIds.has(id))
      .map(([id, p]) => ({ id, p, r: rank(p) })).filter((x) => x.r != null)
      .sort((x, y) => x.r - y.r || (x.p.viewAt || 0) - (y.p.viewAt || 0)).slice(0, n)
      .map(({ id, p }) => ({ id, p }));
  }
  function parseGathering(html) {
    const skills = {};
    for (const part of html.split(/<div class="skill-tile">/).slice(1)) {
      const body = part.slice(0, 1500);
      const name = stripTags((body.match(/<b>([\s\S]*?)<\/b>/) || [])[1] || '');
      if (!name) continue;
      const lvl = +(stripTags((body.match(/<small>([\s\S]*?)<\/small>/) || [])[1] || '').match(/\d+/) || [0])[0];
      const xp = stripTags(body).match(/([\d,]+)\s*\/\s*([\d,]+) to level/);
      const toolRaw = (body.match(/<div class="skill-tool[^"]*">([\s\S]*?)<span class="condition/) || [])[1] || '';
      const cond = (body.match(/Condition:\s*(\d+)%/) || [])[1];
      skills[name] = {
        skill: name, level: lvl, xp: xp ? num(xp[1]) : null, xpNext: xp ? num(xp[2]) : null,
        icon: (body.match(/<span class="skill-icon">\s*<img[^>]*src="([^"]+)"/) || [])[1] || null,
        tool: stripTags(toolRaw) || null, condition: cond != null ? +cond : null,
      };
    }
    return Object.keys(skills).length ? { at: Date.now(), skills } : null;
  }
  // "3,457g on hand" is shown on the Marketplace and shop pages
  const parseGoldOnHand = (html) => { const m = stripTags(exactGold(html)).match(/([\d,.]+\s*[km]?)\s*g on hand/i); return m ? parseGold(m[1]) : null; };


  /* ---------- look: themes & fonts shared by the in-game window, popup, hub and settings ----------
   * Every brass colour used in our CSS is a palette key. A theme overrides the base keys; page-only
   * shades follow a base key. Settings live in nt_ui (theme, hfont, bfont, density, corners). */
  const PAL = { bg1: '#2c231b', bg2: '#221a14', frame: '#7a5f36', line: '#3d3020', line2: '#4a3a25', line3: '#5a4629', dotted: '#3a2e20', text: '#e9dcc4', soft: '#c9b894',
    muted: '#9c8b6c', dim: '#7d6f58', soft2: '#b9a888', soft3: '#a8977a', title: '#e3b65c', head: '#d6aa55', act: '#f0d08a', act2: '#e3c17a', hover: '#d9a441', btnbg: '#3a2c1c',
    btnbd: '#6b5432', input: '#1a140f', inputbd: '#5e4a2c', menubg: '#1e1712', panel2: '#2a2017', on: '#4a3818', onbd: '#8a6a2a', ib: '#cdb991', good: '#8fd16f', warn: '#e0a03a', bad: '#e07560',
    // page-only shades → follow a base key in other themes
    pgbg: '#1d1712', pgbg2: '#2a211a', card: '#1f1813', deep: '#120e0a', deep2: '#2a2015', btnhov: '#4a3822', prim1: '#c8963e', prim2: '#a77a2c', primbd: '#e0b45a',
    bd2: '#6b5228', why: '#8f7f63', tip: '#c9b48a', fold: '#7d6a48', goodbd: '#4f7a3a', badbd: '#8a3a2a',
    foot: '#17120e', cnow: '#ff9d4d', chunt: '#ef6f62', cgath: '#7fcf6a', cupg: '#6fb0f0', cdeed: '#c58cf0', cmis: '#4fc9bf', cmon: '#f2c94c', qbar: '#1b1510', hov2: '#2e2318', sep: '#2e241a', okbg: '#2f5a2a', bvbg: '#3b2e14' };
  const ALIAS = { pgbg: 'bg2', pgbg2: 'bg1', card: 'bg2', deep: 'input', deep2: 'panel2', btnhov: 'on', prim1: 'hover', prim2: 'onbd', primbd: 'hover', bd2: 'btnbd', why: 'muted', tip: 'soft2', fold: 'dim', goodbd: 'good', badbd: 'bad', foot: 'bg2', qbar: 'bg2', hov2: 'panel2', sep: 'line', okbg: 'panel2', bvbg: 'on' };
  const THEMES = {
    // Brass is Nullvald itself: these are the game's own colours (nullvald.com :root, read 2026-12-05).
    // PAL above stays as-is: its hex values are the keys themed() maps our CSS through.
    brass: { label: 'Nullvald', sw: ['#13100d', '#4d3f31', '#f0c66e'], v: { bg1: '#201b16', bg2: '#13100d', menubg: '#1a1612', panel2: '#29221b',
      btnbg: '#29221b', input: '#110e0b', line: '#3a3027', line2: '#4d3f31', text: '#ece3d4', muted: '#a3937d', dim: '#a3927a', title: '#f0c66e',
      head: '#d9a94e', hover: '#d9a94e', btnbd: '#8a6c37', good: '#79c27d', bad: '#e05d55',
      pgbg: '#13100d', pgbg2: '#201b16', card: '#201b16', deep: '#110e0b', foot: '#13100d', qbar: '#1a1612', btnhov: '#352c23',
      prim1: '#c98d34', prim2: '#a8701f', primbd: '#d9a94e' } },
    midnight: { label: 'Midnight', sw: ['#1b2230', '#4f6585', '#9cc3ff'], v: { bg1: '#1f2735', bg2: '#161c27', frame: '#4f6585', line: '#2a3446', line2: '#344158', line3: '#3c4a63', dotted: '#263043', text: '#dfe6f0', soft: '#b9c4d4', muted: '#8f9bb0', dim: '#8b97ac', soft2: '#a3aec0', soft3: '#96a2b5', title: '#9cc3ff', head: '#8fb4ea', act: '#cfe1ff', act2: '#a9c8f5', hover: '#7fb0ff', btnbg: '#263247', btnbd: '#42577a', input: '#121822', inputbd: '#3a4a66', menubg: '#171e2a', panel2: '#202a3a', on: '#2b3f60', onbd: '#5a7cb0', ib: '#b4c3da' } },
    parchment: { label: 'Parchment', sw: ['#efe4cc', '#a8885a', '#5a3d1a'], v: { bg1: '#f3ead6', bg2: '#e9dcc0', frame: '#a8885a', line: '#d6c4a0', line2: '#cbb58c', line3: '#bda57a', dotted: '#d9c9a8', text: '#3a2c1c', soft: '#5a4630', muted: '#6b5a42', dim: '#74624a', soft2: '#6b5840', soft3: '#6f5c44', title: '#8a5a12', head: '#8a5f1c', act: '#6a3f00', act2: '#7a4c10', hover: '#b07a2a', btnbg: '#e6d5b0', btnbd: '#b89a68', input: '#fbf5e8', inputbd: '#c4ab80', menubg: '#f6eedd', panel2: '#eadcbe', on: '#e2c98e', onbd: '#a8792e', ib: '#6b5840', good: '#356b1c', warn: '#8a5508', bad: '#b3402c', cnow: '#9a4a00', chunt: '#b2382a', cgath: '#33701a', cupg: '#2a63a8', cdeed: '#7a3fa8', cmis: '#17706a', cmon: '#7d5a00' } },
    graphite: { label: 'Modern dark', sw: ['#16171b', '#34363d', '#a5b4fc'], v: { bg1: '#1b1c20', bg2: '#141518', frame: '#34363d', line: '#2a2c32', line2: '#33363d', line3: '#3d4048', dotted: '#26282d', text: '#ececf1', soft: '#cdcfd8', muted: '#a0a3b1', dim: '#9396a5', soft2: '#b8bac6', soft3: '#acaebb', title: '#c7d2fe', head: '#a5b4fc', act: '#e0e7ff', act2: '#c7d2fe', hover: '#8b95f9', btnbg: '#25262c', btnbd: '#41444d', input: '#111215', inputbd: '#3a3c44', menubg: '#18191d', panel2: '#222328', on: '#2c2f4d', onbd: '#7c83f3', ib: '#cdcfd8' } },
    daylight: { label: 'Modern light', sw: ['#ffffff', '#d5d8de', '#4f46e5'], v: { bg1: '#ffffff', bg2: '#f3f4f7', frame: '#cfd3da', line: '#e3e5ea', line2: '#d8dbe1', line3: '#cbcfd6', dotted: '#e6e8ec', text: '#1d2127', soft: '#353b43', muted: '#5a616b', dim: '#626973', soft2: '#454c55', soft3: '#4e555f', title: '#4338ca', head: '#4f46e5', act: '#312e81', act2: '#4338ca', hover: '#4338ca', btnbg: '#f1f2f5', btnbd: '#c9cdd5', input: '#ffffff', inputbd: '#c9cdd5', menubg: '#ffffff', panel2: '#f6f7f9', on: '#e3e7ff', onbd: '#6366f1', ib: '#353b43', good: '#15803d', warn: '#a35207', bad: '#b91c1c', cnow: '#b45309', chunt: '#b91c1c', cgath: '#15803d', cupg: '#1d4ed8', cdeed: '#7e22ce', cmis: '#0f766e', cmon: '#8a6100' } },
    forest: { label: 'Forest', sw: ['#1a221c', '#4b6b52', '#9fd49a'], v: { bg1: '#1c241e', bg2: '#141a15', frame: '#4b6b52', line: '#2b382e', line2: '#334337', line3: '#3d5042', dotted: '#283429', text: '#e4ede0', soft: '#c3d1bd', muted: '#97a891', dim: '#8fa189', soft2: '#afbfa8', soft3: '#a3b49c', title: '#a9dba3', head: '#94cc8d', act: '#d6f2cf', act2: '#b7e3ae', hover: '#7fc477', btnbg: '#243028', btnbd: '#456149', input: '#111712', inputbd: '#3e5643', menubg: '#171e18', panel2: '#212b23', on: '#2c4630', onbd: '#6fae67', ib: '#c3d1bd' } },
    crimson: { label: 'Crimson', sw: ['#221617', '#7a3a3c', '#f2a07b'], v: { bg1: '#241718', bg2: '#1a1011', frame: '#7a3a3c', line: '#3a2425', line2: '#472c2d', line3: '#563537', dotted: '#331f20', text: '#f1e2df', soft: '#d6bfba', muted: '#ad918c', dim: '#a68a85', soft2: '#c4aaa5', soft3: '#b89d98', title: '#f4b190', head: '#ec9c78', act: '#ffd9c6', act2: '#f6bea1', hover: '#e8865f', btnbg: '#321e1f', btnbd: '#6a3739', input: '#140c0d', inputbd: '#5a3133', menubg: '#1d1213', panel2: '#2c1b1c', on: '#4d2526', onbd: '#d06f4d', ib: '#d6bfba' } },
    contrast: { label: 'High contrast', sw: ['#000000', '#444444', '#ffd400'], v: { bg1: '#0b0b0b', bg2: '#000000', frame: '#ffd400', line: '#444444', line2: '#555555', line3: '#666666', dotted: '#333333', text: '#ffffff', soft: '#eeeeee', muted: '#cccccc', dim: '#aaaaaa', soft2: '#dddddd', soft3: '#d0d0d0', title: '#ffd400', head: '#ffd400', act: '#ffe866', act2: '#ffd400', hover: '#ffd400', btnbg: '#1a1a1a', btnbd: '#ffd400', input: '#000000', inputbd: '#888888', menubg: '#0e0e0e', panel2: '#1a1a1a', on: '#3a3000', onbd: '#ffd400', ib: '#ffffff', good: '#6dff6d', warn: '#ffb000', bad: '#ff6b6b', cnow: '#ffa040', chunt: '#ff7a6b', cgath: '#7dff7d', cupg: '#66c2ff', cdeed: '#e6a8ff', cmis: '#4ff0e0', cmon: '#ffe066' } },
  };
  // font stacks name real sans/serif fallbacks before the generic family – on some Linux setups system-ui resolves
  // to a monospace face
  const SANS = '"Segoe UI",Roboto,Ubuntu,Cantarell,"Noto Sans","DejaVu Sans","Helvetica Neue",Arial,sans-serif';
  const FONTS = { cinzel: 'Cinzel,Georgia,serif', inter: 'Inter,' + SANS, system: '-apple-system,BlinkMacSystemFont,' + SANS,
    serif: 'Georgia,"Iowan Old Style","Palatino Linotype","Book Antiqua","Noto Serif","DejaVu Serif",serif',
    readable: 'Verdana,"DejaVu Sans","Bitstream Vera Sans",Tahoma,sans-serif',
    mono: '"JetBrains Mono","Cascadia Mono","Fira Code","DejaVu Sans Mono",Consolas,monospace' };
  const FONT_LABEL = { cinzel: 'Cinzel', inter: 'Inter', system: 'System', serif: 'Serif', readable: 'Wide & readable', mono: 'Mono' };
  // accent colours you can lay over any theme
  const ACCENTS = { theme: ['Theme', null], gold: ['Gold', '#e3b65c'], amber: ['Amber', '#ff9d4d'], rose: ['Rose', '#f07fa0'], violet: ['Violet', '#a78bfa'],
    blue: ['Blue', '#7fb0ff'], teal: ['Teal', '#4fc9bf'], green: ['Green', '#7fcf6a'] };
  const LIGHT = new Set(['parchment', 'daylight']);
  const LOOK_DEFAULT = { theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'nullvald' };
  const HEX2VAR = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [v.toLowerCase(), k]));
  const themed = (css) => css.replace(/#[0-9a-fA-F]{6}\b/g, (h) => (HEX2VAR[h.toLowerCase()] ? `var(--${HEX2VAR[h.toLowerCase()]})` : h))
    .replace(/Cinzel,\s*Georgia,\s*serif/g, 'var(--hfont)').replace(/Inter,\s*system-ui,\s*sans-serif/g, 'var(--bfont)').replace(/font-variant:\s*small-caps/g, 'font-variant:var(--hvar)');
  function themeVars(look) {
    const L = Object.assign({}, LOOK_DEFAULT, look || {});
    const th = THEMES[L.theme] || THEMES.brass;
    const v = { ...PAL };
    Object.assign(v, th.v);
    if (L.theme !== 'brass' && THEMES[L.theme]) for (const [k, base] of Object.entries(ALIAS)) v[k] = v[base];
    const ac = ACCENTS[L.accent]?.[1];
    if (ac) {
      // lay the accent over the theme: headings, highlights, selected states. Light themes get a darker shade.
      const mix = (a, b, t) => '#' + [0, 2, 4].map((i) => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) * (1 - t) + parseInt(b.slice(1 + i, 3 + i), 16) * t).toString(16).padStart(2, '0')).join('');
      const light = LIGHT.has(L.theme), base = light ? mix(ac, '#000000', 0.42) : ac;
      Object.assign(v, { title: base, head: base, hover: light ? mix(ac, '#000000', 0.3) : ac, onbd: light ? mix(ac, '#000000', 0.3) : ac,
        act: light ? mix(ac, '#000000', 0.6) : mix(ac, '#ffffff', 0.45), act2: light ? mix(ac, '#000000', 0.5) : mix(ac, '#ffffff', 0.25),
        on: mix(v.bg1, ac, light ? 0.18 : 0.22), frame: light ? v.frame : mix(v.bg1, ac, 0.45) });
      v.prim1 = v.hover; v.primbd = v.hover; v.bvbg = v.on; v.btnhov = v.on;
    }
    return Object.entries(v).map(([k, c]) => `--${k}:${c}`).join(';') +
      `;--hfont:${FONTS[L.hfont] || FONTS.cinzel};--bfont:${FONTS[L.bfont] || FONTS.inter};--hvar:${L.hfont === 'cinzel' ? 'small-caps' : 'normal'}`;
  }
  // extension pages (popup, hub, settings): re-write our own stylesheets through the theme.
  // The raw CSS text is used (CSSOM would hand back rgb() colours that no longer match the palette).
  let lookCss = null;
  function setLookVars(L) {
    document.documentElement.style.cssText = themeVars(L);
    const b = document.documentElement.classList;
    b.toggle('nt-compact', L.density === 'compact'); b.toggle('nt-sharp', L.corners === 'sharp'); b.toggle('nt-light', LIGHT.has(L.theme));
  }
  async function applyLookToDocument(look) {
    const L = Object.assign({}, LOOK_DEFAULT, look || {});
    setLookVars(L);
    try { self.NT.ICONS?.setPack(L.icons); } catch (e) { /* icons optional */ }
    if (!lookCss) {
      lookCss = (async () => {
        const parts = [];
        for (const el of [...document.querySelectorAll('link[rel="stylesheet"], style')]) {
          if (el.id === 'nt-themed') continue;
          try {
            parts.push(el.tagName === 'LINK' ? await fetch(el.href).then((r) => r.text()) : el.textContent);
            if (el.tagName === 'LINK') el.disabled = true; else el.textContent = '';
          } catch (e) { /* keep the original sheet */ }
        }
        const st = document.createElement('style'); st.id = 'nt-themed'; st.textContent = themed(parts.join('\n')); document.head.appendChild(st);
      })();
    }
    await lookCss;
  }
  /* ---------- value maths ---------- */
  // 5% on every sale (listings and buy orders), minus 0.5% per Haggler rank – the Player context resolves the rank once
  const taxRate = (pc) => pc.market.tax;
  // Best estimate of what an item sells for on the market (before tax)
  function marketValue(p, pc) {
    if (!p) return null;
    if (p.sales || p.hist || p.shop) { const a = assessMarket(p, pc); if (a && a.value != null) return a.value; }
    if (p.avg7 && (p.sold7 || 0) >= 3) return p.avg7;
    if (p.cheapest && p.avg7) return Math.min(p.cheapest, p.avg7);
    return p.cheapest || p.avg7 || p.buyOrder || null;
  }
  // merchants pay 20% of the shop price, rounded down (wiki: Shops)
  const merchantPrice = (p, inv) => (inv && inv.merchant) || (p && p.merchant) || (p && p.shop ? Math.floor(p.shop * 0.2) : null);
  /* My market: the price that puts your listing just under someone else's cheaper ask.
   * Returns null when there is nothing to undercut (your price is already the lowest).
   * ok:false when that price would pay less than merchants after tax – then the listing should go to a shop instead.
   * low:true when it is far under what the item really sells for (someone is dumping): worth a second look. */
  function undercutFor(ask, mine, p, pc) {
    const cfg = pc.cfg;
    ask = +ask; mine = mine == null || mine === '' ? null : +String(mine).replace(/[,\s]/g, '');
    if (!(ask > 0)) return null;
    if (mine != null && mine > 0 && mine < ask) return null;
    const step = Math.max(1, Math.floor(+(cfg.undercutStep ?? 1) || 1));
    const price = ask - step;
    const tax = taxRate(pc);
    const mer = merchantPrice(p);
    // lowest price whose payout after tax still matches what merchants pay
    let floor = 1;
    if (mer) { floor = Math.max(1, Math.ceil(mer / (1 - tax))); while (Math.floor(floor * (1 - tax)) < mer) floor++; }
    const net = Math.floor(price * (1 - tax));
    const a = p && (p.sales || p.hist) ? assessMarket(p, pc) : null;
    const ref = a && a.fair && a.conf !== 'low' ? a.fair : null;
    const pct = Math.max(1, +(cfg.dealPct ?? 20)) / 100;
    const low = ref != null && price < ref * (1 - pct);
    return { price, step, net, floor, merchant: mer, ok: price >= floor, low, ref };
  }

  /* ---------- bar projection ---------- */
  const now = () => Math.floor(Date.now() / 1000);
  function projectBar(b, t = now()) {
    let cur = b.cur;
    if (b.per && b.every && b.next && cur < b.max && t >= b.next) {
      cur = Math.min(b.max, cur + (1 + Math.floor((t - b.next) / b.every)) * b.per);
    }
    let fullAt = null, nextTick = null;
    if (cur < b.max && b.per && b.every) {
      nextTick = b.next;
      if (nextTick <= t) nextTick += Math.ceil((t - nextTick + 1) / b.every) * b.every;
      fullAt = nextTick + (Math.ceil((b.max - cur) / b.per) - 1) * b.every;
    }
    // when does it reach a value (for thresholds)
    const reachAt = (v) => {
      if (cur >= v) return t;
      if (!b.per || !b.every || v > b.max) return null;
      return nextTick + (Math.ceil((v - cur) / b.per) - 1) * b.every;
    };
    return { cur, fullAt, nextTick, over: Math.max(0, cur - b.max), reachAt };
  }
  // what a bar gives back in a day at the game's own rate (energy: 480, or 720 for supporters)
  const barPerDay = (bar) => (bar?.per && bar?.every ? bar.per * (86400 / bar.every) : null);
  const nextQuarterHour = (t = now()) => (Math.floor(t / 900) + 1) * 900;

  /* ---------- formatting ---------- */
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    if (h) return `${h}h ${m}m`;
    if (m) return `${m}m ${String(s).padStart(2, '0')}s`;
    return `${s}s`;
  }
  const clock = (epoch) => new Date(epoch * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtNum = (n, d = 0) => (Math.abs(n) >= 999950 ? (n / 1e6).toFixed(1) + 'm' : Math.abs(n) >= 10000 ? (n / 1000).toFixed(1) + 'k' : (+n).toFixed(d));
  // gold: "600g" but "21.8k" and "1.5m" (ansjo, v0.56.2) – never "21.8kg", that reads as kilograms
  const fmtGold = (n, d = 0) => { const t = fmtNum(n, d); return /[km]$/.test(t) ? t : t + 'g'; };
  const abs = (path) => { try { return new URL(path || '', ORIGIN + '/').href; } catch (e) { return ORIGIN; } };
  const slug = (s) => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ---------- game knowledge (from the Nullvald wiki) ---------- */

  /* ---------- storage keys ---------- */
  const KEYS = {
    cfg: 'nt_cfg', snap: 'nt_snap', ui: 'nt_ui', fights: 'nt_fights', mons: 'nt_monsters',
    missions: 'nt_missions', icons: 'nt_icons', lastSync: 'nt_lastsync',
    prices: 'nt_prices', inventory: 'nt_inventory', fullImport: 'nt_fullimport', syncStatus: 'nt_syncstatus',
    marketAt: 'nt_market_at', guild: 'nt_guild', shops: 'nt_shops', skills: 'nt_skills', gold: 'nt_gold', tracked: 'nt_tracked', train: 'nt_train', cal: 'nt_cal', boons: 'nt_boons', goals: 'nt_goals', home: 'nt_home', keepAll: 'nt_keepall', seen: 'nt_seen',
  };

  g.NT = {
    ORIGIN, DEFAULT_CFG, KEYS,
    mergeCfg, parseSnapshot, projectBar, nextQuarterHour,
    exactGold, askPrice, barPerDay, SHOP_PAGES, parseShop, parseTraining, focusMult, focusPerSession, calFromTraining, calBase, parseBoons, sellNow, sellPlan, sellUnit, parseGathering, parseGoldOnHand, THEME: { PAL, THEMES, FONTS, FONT_LABEL, ACCENTS, LIGHT, LOOK_DEFAULT, themed, themeVars, applyLookToDocument }, assessMarket, dealFor, findDeals, viewReadCandidates, viewBackedOff, mergeMarketView, VERDICTS, parseGold, shopOf, parseGuild, parseFightLog, repairFight, repairFights, parseInventory, parseMarketList, parseMarketView, taxRate, marketValue, merchantPrice, undercutFor,
    fmtDur, clock, esc, fmtNum, fmtGold, abs, slug, num, decode, stripTags, textOf, now,
  };
})(typeof self !== 'undefined' ? self : this);
