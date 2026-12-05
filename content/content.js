/* NullTools – content script (runs on nullvald.com pages)
 * - sends the page's game snapshot to the extension (dashboard)
 * - hunting efficiency on /hunting-grounds
 * - loot & drop log from the Fight log
 * - mission tracking, item/monster icon library
 * - optional in-page window (Overview · Planner · Tracker · Inventory · Missions · Items · Deeds · Loot)
 * Read-only: never clicks game buttons.
 */
(async function () {
  'use strict';
  const { KEYS, mergeCfg, parseSnapshot, projectBar, nextQuarterHour, fmtDur, clock, esc, fmtNum, abs, slug, num,
          MED_CAP, MED_ITEMS, BOSS_CLAIM_CD, now, parseFightLog, parseInventory, parseMarketList, parseMarketView,
          taxRate, marketValue, merchantPrice } = self.NT;

  /* ---------------- storage (sync cache over chrome.storage.local) ---------------- */
  const cache = await chrome.storage.local.get(null);
  const load = (k, d) => (cache[k] == null ? d : cache[k]);
  /* When NullTools is updated/reloaded, Chrome cuts this (old) script off from the extension:
   * every chrome.* call then throws "Extension context invalidated". Detect it and shut down quietly. */
  let dead = false;
  const timers = [];
  const alive = () => { try { return !dead && !!chrome.runtime?.id; } catch (e) { return false; } };
  function shutdown() {
    if (dead) return;
    dead = true;
    timers.forEach(clearInterval);
    document.getElementById('nulltools-host')?.remove();
    console.info('[NullTools] Extension was updated – reload this tab to use the new version.');
  }
  const isGone = (e) => /context invalidated|Extension context/i.test(String(e?.message || e));
  const every = (ms, fn) => timers.push(setInterval(() => { if (!alive()) return shutdown(); fn(); }, ms));
  const msg = (m) => { if (!alive()) { shutdown(); return Promise.resolve(); } try { return chrome.runtime.sendMessage(m).catch(() => {}); } catch (e) { if (isGone(e)) shutdown(); return Promise.resolve(); } };
  const save = (k, v) => {
    cache[k] = v;
    if (!alive()) return shutdown();
    try { chrome.storage.local.set({ [k]: v }).catch((e) => { if (isGone(e)) shutdown(); }); } catch (e) { if (isGone(e)) shutdown(); else throw e; }
  };
  let cfg = mergeCfg(cache[KEYS.cfg]);
  self.NT.items.setTracked(cache[KEYS.tracked], cache[KEYS.inventory]);   // so badges know what you already own from the first paint
  self.NT.setMarketOpts(cfg);
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || dead) return;
    for (const [k, v] of Object.entries(ch)) cache[k] = v.newValue;
    if (ch[KEYS.cfg]) {
      const before = JSON.stringify({ m: cfg.mods, w: cfg.showWindow });
      cfg = mergeCfg(cache[KEYS.cfg]);
      if (JSON.stringify({ m: cfg.mods, w: cfg.showWindow }) !== before) location.reload();
    }
    if (ch[KEYS.ui] && typeof applyLook === 'function') safe(() => {   // look changed in the hub / settings / another tab
      const n = ch[KEYS.ui].newValue || {}; let changed = false;
      for (const k of ['theme', 'accent', 'hfont', 'bfont', 'density', 'corners', 'icons']) if (n[k] && n[k] !== ui[k]) { ui[k] = n[k]; changed = true; }
      if (changed && win) { applyLook(); if (!win.querySelector('.menu').hidden) renderMenu(); }
    });
    if (ch[KEYS.tracked] || ch[KEYS.inventory]) { self.NT.items.setTracked(cache[KEYS.tracked], cache[KEYS.inventory]); planCache = null; if (typeof refreshTrackUi === 'function') safe(refreshTrackUi); }
    if (ch[KEYS.fights]) fights = cache[KEYS.fights] || {};
    if (ch[KEYS.icons]) icons = normIcons(cache[KEYS.icons]);
    if (ch[KEYS.prices] || ch[KEYS.inventory]) safe(marketEnhance);
    if (ch[KEYS.deeds] || ch[KEYS.deedHist]) safe(renderDeedsPanel);
    if (ch[KEYS.guild] || ch[KEYS.fights] || ch[KEYS.inventory]) safe(renderGuildPanel);
    redraw(false);
  });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const path = location.pathname;

  /* ---------------- snapshot → extension ---------------- */
  let snap = null;
  function pushSnapshot() {
    const s = parseSnapshot(document.documentElement.outerHTML);
    if (!s.loggedIn) return;
    s.source = 'page';
    snap = s;
    save(KEYS.snap, s);
  }

  /* ---------------- icon library ---------------- */
  const FALLBACK = { item: 'assets/icons/ui/crate.png', potion: 'assets/icons/ui/potion.png', gold: 'assets/icons/gold.png' };
  const normIcons = (o) => Object.assign({ items: {}, monsters: {}, itemIds: {}, invAt: 0 }, o || {});
  let icons = normIcons(load(KEYS.icons));
  function harvestIcons(doc = document) {
    let n = 0;
    const setI = (map, name, src, overwrite) => {
      name = (name || '').replace(/\s+/g, ' ').trim(); if (!name || !src) return;
      src = abs(src);
      if (map[name] !== src && (overwrite || !map[name])) { map[name] = src; n++; }
    };
    for (const r of $$('.item-row[data-suggest-name][data-suggest-icon]', doc)) {
      const name = r.dataset.suggestName.trim();
      setI(icons.items, name, r.dataset.suggestIcon, true);
      const id = (r.id || '').match(/^item-(\d+)$/);
      if (id && icons.itemIds[name] !== id[1]) { icons.itemIds[name] = id[1]; n++; }
    }
    for (const card of $$('.monster', doc)) {
      const name = (card.querySelector('h3')?.firstChild?.textContent || '').trim();
      setI(icons.monsters, name, card.querySelector('.monster-icon img, img.monster-pic')?.getAttribute('src'), true);
      for (const tag of $$('.tag', card)) {
        const img = tag.querySelector('img'); const m = tag.textContent.trim().match(/^(.+?)\s+[\d.]+%$/);
        if (img && m) setI(icons.items, m[1], img.getAttribute('src'), false);
      }
    }
    for (const img of $$('img.monster-pic[title]', doc)) setI(icons.monsters, img.title, img.getAttribute('src'), false);
    if (n) save(KEYS.icons, icons);
  }
  function ic(kind, name, fallback) {
    const src = (kind === 'monster' ? icons.monsters : icons.items)[name] || (fallback ? abs(fallback) : '');
    return src ? `<img class="ic${kind === 'monster' ? ' mon' : ''}" src="${esc(src)}" alt="">` : '';
  }
  const itemHref = (name) => abs(icons.itemIds[name] ? `inventory#item-${icons.itemIds[name]}` : 'inventory');
  const wikiRegion = (region) => (region ? abs('wiki/' + slug(region)) : '');
  const link = (href, inner, title, wiki) =>
    `<a class="lnk" href="${esc(href)}" title="${esc(title || '')}">${inner}</a>` +
    (wiki ? ` <a class="wk" href="${esc(wiki)}" target="_blank" title="Open the wiki page">📖</a>` : '');

  /* ---------------- missions (battle page) ---------------- */
  function readMissions() {
    const lines = $$('.battle-mission');
    if (!lines.length) return;
    const list = lines.map((l) => {
      const txt = l.querySelector('span')?.textContent.replace(/\s+/g, ' ').trim() || '';
      const m = txt.match(/Slay\s+(\d+)\s*[×x]\s*(.+)$/i);
      const prog = (l.querySelector('b')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
      return {
        text: txt, monster: m ? m[2].trim() : null,
        need: prog ? +prog[2] : (m ? +m[1] : 0), have: prog ? +prog[1] : 0,
        done: l.classList.contains('done'),
      };
    });
    save(KEYS.missions, list);
    // update the matching guild missions (progress shown on the battle page is live)
    const gd = load(KEYS.guild);
    if (gd?.missions?.length) {
      let changed = false;
      for (const l of list) {
        const m = gd.missions.find((x) => !x.handed && l.text.includes(x.target));
        if (m && (m.have !== l.have || m.ready !== (l.done || l.have >= m.need))) {
          m.have = l.have; m.haveAt = Date.now(); m.ready = l.done || l.have >= m.need; changed = true;
        }
      }
      if (changed) save(KEYS.guild, gd);
    }
  }



  /* ---------------- loot & drop log (imported automatically by the background) ---------------- */
  let fights = load(KEYS.fights, {});
  function mergeFightsFromPage() {
    const { rows } = parseFightLog(document.documentElement.outerHTML);
    let added = 0;
    for (const f of rows) { delete f.icon; if (!fights[f.id]) { fights[f.id] = f; added++; } }
    if (added) save(KEYS.fights, fights);
  }
  let syncing = false;
  async function syncFights(full) {
    syncing = true; redraw(true);
    await msg({ type: 'syncFights', full });
    syncing = false; redraw(true);
  }
  const syncMsgText = () => load(KEYS.syncStatus, {}).fights?.msg || '';
  function lootStats(range = cfg.lootRange) {
    const minTs = range === '24h' ? Date.now() - 86400000 : range === '7d' ? Date.now() - 7 * 86400000 : 0;
    const per = {}; const tot = { n: 0, w: 0, gold: 0, xp: 0, first: Infinity, last: 0 };
    for (const f of Object.values(fights)) {
      if (minTs && (!f.ts || f.ts < minTs)) continue;
      const m = (per[f.monster] ||= { n: 0, w: 0, gold: 0, xp: 0, drops: {}, region: f.region });
      m.n++; tot.n++;
      if (f.won) { m.w++; tot.w++; }
      m.gold += f.gold; m.xp += f.xp; tot.gold += f.gold; tot.xp += f.xp;
      for (const it of f.items) m.drops[it.name] = (m.drops[it.name] || 0) + it.n;
      if (f.ts) { tot.first = Math.min(tot.first, f.ts); tot.last = Math.max(tot.last, f.ts); }
    }
    return { per, tot };
  }
  function exportCsv() {
    const rows = [['id', 'time', 'monster', 'region', 'result', 'gold', 'xp', 'items']];
    for (const f of Object.values(fights).sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
      rows.push([f.id, f.ts ? new Date(f.ts).toISOString() : '', f.monster, f.region, f.result, f.gold, f.xp, f.items.map((i) => `${i.n}x ${i.name}`).join('; ')]);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `nullvald-fights-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------------- hunting efficiency (/hunting-grounds) ---------------- */
  function parseMonsterCard(card) {
    const h3 = card.querySelector('h3');
    const lvl = +(h3?.querySelector('span')?.textContent.match(/\d+/) || [0])[0];
    const name = (h3?.firstChild?.textContent || h3?.textContent || '').trim();
    const tags = $$('.tag', card).map((t) => ({ t: t.textContent.replace(/\s+/g, ' ').trim(), title: t.title || '' }));
    const courage = num(tags.find((x) => /courage/i.test(x.title))?.t || 0) || 1;
    let gMin = 0, gMax = 0, xp = 0;
    for (const x of tags) {
      let m;
      if ((m = x.t.match(/([\d,]+)\s*g\s*[–-]\s*([\d,]+)\s*g/i))) { gMin = num(m[1]); gMax = num(m[2]); }
      else if ((m = x.t.match(/^([\d,]+)\s*g$/i))) gMin = gMax = num(m[1]);
      else if ((m = x.t.match(/([\d,]+)\s*XP/i))) xp = num(m[1]);
    }
    const win = (+((card.querySelector('.threat')?.textContent || '').match(/~?(\d+)%/) || [0, 0])[1]) / 100;
    const mission = !!card.querySelector('img[src*="adventurers_guild"], [class*="mission"], [title*="ission"]') || card.classList.contains('is-mission');
    return { name, lvl, courage, gMin, gMax, xp, win, mission };
  }
  function huntEnhance() {
    if (!/^\/hunting-grounds/.test(path)) return;
    const list = $('.monster-list');
    const cards = $$('.monster', list || document);
    if (!cards.length) return;
    const { per } = lootStats('all');
    const L = self.NT.missions.live(load(KEYS.guild), fights, load(KEYS.inventory));
    const missions = L && !L.stale
      ? L.missions.filter((m) => m.kind === 'hunt' && !m.handed && !m.ready).map((m) => ({ monster: m.target, done: false, left: m.need - m.liveHave }))
      : load(KEYS.missions, []);
    const mons = load(KEYS.mons, {});
    const rows = cards.map((card, i) => {
      const m = parseMonsterCard(card);
      mons[m.name] = { ...m, seen: Date.now() };
      const hist = per[m.name];
      const useHist = hist && hist.n >= 5;
      const avgGold = useHist && hist.w ? hist.gold / hist.w : (m.gMin + m.gMax) / 2;
      const winP = useHist ? hist.w / hist.n : m.win;
      const avgXp = useHist && hist.w ? hist.xp / hist.w : m.xp;
      if (!card.dataset.ntIdx) card.dataset.ntIdx = String(i);
      return { card, m, gpc: (avgGold * winP) / m.courage, xpc: (avgXp * winP) / m.courage, useHist, n: hist?.n || 0,
               isMission: m.mission || missions.some((x) => x.monster === m.name && !x.done) };
    });
    save(KEYS.mons, mons);
    const safe = rows.filter((r) => r.m.win >= 0.6);
    const bestG = safe.reduce((a, r) => (r.gpc > (a?.gpc ?? -1) ? r : a), null);
    const bestX = safe.reduce((a, r) => (r.xpc > (a?.xpc ?? -1) ? r : a), null);
    for (const r of rows) {
      let badge = r.card.querySelector('.nt-eff');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'nt-eff';
        Object.assign(badge.style, { marginTop: '6px', fontSize: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' });
        (r.card.querySelector('.quest-main') || r.card).appendChild(badge);
      }
      const pill = (txt, color, title) =>
        `<span title="${esc(title)}" style="padding:1px 7px;border-radius:10px;border:1px solid ${color};color:${color};background:rgba(0,0,0,.25)">${txt}</span>`;
      const src = r.useHist ? `your ${r.n} fights` : 'card estimate';
      const html =
        pill(`≈ ${r.gpc.toFixed(1)} g / courage`, r === bestG ? '#f0c060' : '#c9b894', `Expected gold per courage (avg gold × win chance ÷ courage), from ${src}`) +
        pill(`≈ ${r.xpc.toFixed(2)} XP / courage`, r === bestX ? '#8fd16f' : '#c9b894', `Expected XP per courage, from ${src}`) +
        (r === bestG ? pill('★ best gold', '#f0c060', 'Best gold/courage with ≥60% win') : '') +
        (r === bestX ? pill('★ best XP', '#8fd16f', 'Best XP/courage with ≥60% win') : '') +
        (r.isMission ? pill(`📜 mission${(missions.find((x) => x.monster === r.m.name) || {}).left ? ' · ' + missions.find((x) => x.monster === r.m.name).left + ' left' : ''}`, '#7fb0ff', "Wanted by today's Adventurers' Guild mission") : '') +
        (r.useHist ? pill(`${r.n} fights`, '#9c8b6c', 'Numbers based on your own fight log') : '');
      if (badge.dataset.h !== html) { badge.innerHTML = html; badge.dataset.h = html; }
      r.card.style.outline = r.isMission ? '2px solid rgba(127,176,255,.55)' : '';
      r.card.dataset.ntG = r.gpc; r.card.dataset.ntX = r.xpc;
    }
    if (list && !$('.nt-sortbar')) {
      const bar = document.createElement('div');
      bar.className = 'nt-sortbar';
      Object.assign(bar.style, { display: 'flex', gap: '6px', alignItems: 'center', margin: '0 0 10px', fontSize: '13px', color: '#c9b894' });
      bar.textContent = 'NullTools sort: ';
      for (const [k, label] of [['default', 'Game order'], ['gold', 'Gold / courage'], ['xp', 'XP / courage']]) {
        const b = document.createElement('button');
        b.className = 'btn btn-small'; b.type = 'button'; b.textContent = label; b.dataset.sort = k;
        b.addEventListener('click', () => { cfg.huntSort = k; save(KEYS.cfg, cfg); sortHunt(); });
        bar.appendChild(b);
      }
      list.parentElement.insertBefore(bar, list);
    }
    sortHunt();
  }
  function sortHunt() {
    const list = $('.monster-list'); if (!list) return;
    const cards = $$('.monster', list);
    const key = cfg.huntSort;
    const val = (c) => (key === 'gold' ? +c.dataset.ntG : key === 'xp' ? +c.dataset.ntX : -(+c.dataset.ntIdx));
    const sorted = [...cards].sort((a, b) => val(b) - val(a));
    if (sorted.some((c, i) => c !== cards[i])) sorted.forEach((c) => list.appendChild(c));
    $$('.nt-sortbar button').forEach((b) => b.classList.toggle('btn-primary', b.dataset.sort === key));
  }

  /* =====================================================================
   *  Market values (inventory, Marketplace list, Marketplace item page)
   * =================================================================== */
  const G = (n) => (n == null ? '—' : n >= 100000 ? fmtNum(n) + 'g' : Math.round(n).toLocaleString('en') + 'g');
  const prices = () => load(KEYS.prices, {});
  function savePrice(id, obj) {
    const p = prices(); p[id] = Object.assign(p[id] || { id }, obj); save(KEYS.prices, p);
  }
  // learn from the page we are on (free – no extra requests)
  function learnMarket() {
    const html = document.documentElement.outerHTML;
    if (/^\/inventory/.test(path)) {
      const pm = (document.querySelector('.pack-head')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)\s*slots/); if (pm) save('nt_pack', { used: +pm[1], slots: +pm[2], at: Date.now() });
      const items = parseInventory(html);
      if (items.length) save(KEYS.inventory, { at: Date.now(), items });
    }
    if (/^\/market/.test(path)) {
      const view = new URLSearchParams(location.search).get('view');
      if (view) { const p = prices(); p[view] = Object.assign(self.NT.mergeMarketView(p[view] || { id: view }, parseMarketView(html)), { viewAt: Date.now() }); save(KEYS.prices, p); }
      else if (!location.search || /^\?(cat|q|type)=/.test(location.search)) {
        const list = parseMarketList(html);
        const p = prices();
        for (const [id, v] of Object.entries(list)) p[id] = Object.assign(p[id] || {}, v, { listAt: Date.now() });
        save(KEYS.prices, p);
      }
    }
  }
  function priceInfo(id, inv) {
    const p = prices()[id];
    const mv = marketValue(p);
    const tax = taxRate(cfg);
    const net = mv != null ? Math.floor(mv * (1 - tax)) : null;
    const mer = merchantPrice(p, inv);
    return { p, mv, net, mer, tax, a: self.NT.assessMarket(p), src: 'NullTools fair price', plan: (qty) => self.NT.sellPlan(p, inv, cfg, qty) };
  }
  // one line per item: what to do with it and why – the reasons are what makes a suggestion trustworthy
  function routePills(pi, q, equipped) {
    if (equipped) return '';
    const pl = pi.plan(q), a = pl.a, G_ = G;
    const out = [];
    if (pl.orderQty) out.push(pill(`→ Buy order ×${pl.orderQty} · ${G_(pl.boNet)} each`, '#8fd16f', 'A buy order is waiting and pays more than merchants'));
    if (pl.listQty) {
      const gain = Math.round((pl.net - (pl.mer || 0)) * pl.listQty);
      out.push(pill(`→ List ${pl.listQty}${pl.listQty < q ? ` of ${q}` : ''} on Marketplace · ~${pl.eta}d · ${G_(pl.net)} each${gain > 0 ? ` (+${G_(gain)})` : ''}`, '#8fd16f',
        `About ${a.sold7} sold in the last 7 days (${a.perDay.toFixed(1)}/day), so this amount should clear in roughly ${pl.eta} day${pl.eta > 1 ? 's' : ''}`));
    }
    if (pl.merchQty) out.push(pill(`→ Merchants${pl.merchQty < q ? ` ×${pl.merchQty}` : ''} · ${G_(pl.mer)} each`, pl.listQty || pl.orderQty ? '#c9b894' : '#e0a03a',
      'Certain and instant (20% of shop value)'));
    if (pl.why.length && !pl.listQty && !pl.orderQty && !(a && a.phantom)) out.push(pill('ⓘ ' + pl.why[0], '#9c8b6c', pl.why.join('\n')));
    else if (pl.why.length && pl.listQty && a && a.flags.includes('glut')) out.push(pill('ⓘ ' + pl.why[pl.why.length - 1], '#9c8b6c', pl.why.join('\n')));
    return out.join('');
  }
  const pillCss = 'display:inline-block;padding:1px 7px;border-radius:10px;border:1px solid;background:rgba(0,0,0,.25);margin:2px 4px 0 0;font-size:12px';
  const pill = (txt, color, title) => `<span title="${esc(title || '')}" style="${pillCss};border-color:${color};color:${color}">${txt}</span>`;

  function decorateInventory() {
    self.NT.items.useCatalog(load(KEYS.shops)); self.NT.items.setTracked(load(KEYS.tracked), load(KEYS.inventory));
    const inv = load(KEYS.inventory, { items: [] });
    const byId = Object.fromEntries((inv.items || []).map((i) => [i.id, i]));
    let totReal = 0, totMer = 0, missing = 0, gain = 0;
    for (const row of $$('.item-row[id^="item-"]')) {
      const id = row.id.slice(5);
      const it = byId[id];
      if (!it || !it.tradable) continue;
      if (!row.dataset.ntItemRow && (self.NT.items.isMaterial(it) || /consumable/.test(row.dataset.type || it.type || ''))) { const nm = row.querySelector('.item-info b'); const icn = row.querySelector('.item-icon');
        for (const el of [nm, icn]) if (el) { el.dataset.ntItem = it.name; el.dataset.ntId = id; el.tabIndex = 0; }
        row.dataset.ntItemRow = '1'; }
      const pi = priceInfo(id, it); const { mv, net, mer, tax, src } = pi;
      const q = it.qty || 1;
      let html;
      // keep-or-sell tier (materials & loot only)
      let tierHtml = '', routeQty = q;
      if (cfg.mods.items !== false && self.NT.items.isMaterial(it)) {
        const a = self.NT.items.advise(it, cfg); routeQty = a.sell || 0;   // only the spare part is for sale
        const [, tl, , tc] = self.NT.items.TIERS.find((t) => t[0] === a.tier);
        const best = Math.floor(pi.plan(1).each);
        const uses = a.uses.length ? 'Used for: ' + [...new Set(a.uses.map((u) => u.use))].slice(0, 5).join(', ') : tl;
        tierHtml = `<span${self.NT.itemTip.attr(it.name, id)} style="${pillCss};border-color:${tc};color:#1d1712;background:${tc};font-weight:700">${a.tier}</span>` +
          pill(a.label + (a.sell && best ? ` (~${G(best * a.sell)})` : ''), a.sell ? (a.tier === 'C' ? '#e07560' : '#e0a03a') : '#8fd16f', a.why.length ? 'Keeping for ' + a.why.join('; ') : tl);
      }
      if (mv == null && !(pi.p && (pi.p.cheapest || pi.p.buyOrder))) {
        missing++;
        html = tierHtml + pill('No market data yet', '#9c8b6c', 'NullTools checks prices for your items in the background') +
          (mer ? pill(`→ Merchants · ${G(mer)} each`, '#e0a03a', 'Instant sale to a shop (20% of shop value)') : '') +
          `<a href="${abs('market?view=' + id)}" style="font-size:12px;color:#e3c17a">Market ↗</a>`;
        if (mer) { totMer += mer * q; totReal += mer * q; }
      } else {
        const pl = pi.plan(q), a = pi.a;
        totMer += (mer || 0) * q; totReal += pl.total; if (pl.total > (mer || 0) * q) gain += pl.total - (mer || 0) * q;
        const proven = a && a.fair && !a.flags.includes('slow') && a.conf !== 'low';
        html = tierHtml +
          (proven ? pill(`📈 ${G(a.fair)}`, '#e3c17a', `What it really sells for: ${a.sold7} sold in 7 days at about ${G(a.fair)}`) +
            pill(`${a.sold7}/wk`, a.flags.includes('slow') ? '#e0a03a' : '#9c8b6c', 'Units sold on the Marketplace in the last 7 days') : '') +
          (a && a.phantom ? pill(`⚠ ask ${G(a.ask)} not real`, '#e07560', 'The cheapest listing is far above anything that has actually sold. Treat it as a hopeful or false listing, not a price.') : '') +
          (a && !proven && !a.phantom && a.fair ? pill(`${a.sold7}/wk · rarely sells`, '#e0a03a', `Only ${a.sold7} sold in 7 days, so a listing may sit for a long time`) : '') +
          (routeQty > 0 ? routePills(pi, routeQty, it.equipped) : '') +
          (routeQty > 1 && pl.total ? pill(`×${routeQty} ≈ ${G(pi.plan(routeQty).total)}`, '#f0d08a', 'What the whole stack realistically brings') : '') +
          ` <a href="${abs('market?view=' + id)}" style="font-size:12px;color:#e3c17a">Market ↗</a>`;
      }
      let box = row.querySelector('.nt-val');
      if (!box) { box = document.createElement('div'); box.className = 'nt-val'; box.style.marginTop = '4px'; (row.querySelector('.item-info') || row).appendChild(box); }
      if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    }
    // summary card
    const title = $('.page-title');
    if (title && (inv.items || []).length) {
      let card = $('.nt-invsum');
      if (!card) {
        card = document.createElement('div');
        card.className = 'card nt-invsum';
        Object.assign(card.style, { display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', padding: '10px 14px', margin: '0 0 12px', fontSize: '13px' });
        title.after(card);
        card.addEventListener('click', async (e) => {
          if (e.target.closest('[data-nt-tier]')) { msg({ type: 'tierlist' }); return; }
          if (!e.target.closest('[data-nt-refresh]')) return;
          e.target.textContent = 'Refreshing…';
          await msg({ type: 'syncPrices' });
        });
      }
      const st = load(KEYS.syncStatus, {}).prices?.msg || '';
      let sellN = 0, sellG = 0;
      if (cfg.mods.items !== false) for (const it of (inv.items || []).filter((i) => i.tradable && self.NT.items.isMaterial(i))) {
        const a = self.NT.items.advise(it, cfg); if (!a.sell) continue;
        const pi = priceInfo(it.id, it); sellN += a.sell; sellG += pi.plan(a.sell).total;
      }
      const html = `<b style="font-family:Cinzel,Georgia,serif;color:#e3b65c">NullTools value</b>
        ${sellN ? `<span>📦 Safe to sell: <b>${sellN}</b> items ≈ <b>${G(sellG)}</b></span>` : ''}
        <span title="What your items realistically bring: merchants for what barely sells, the Marketplace only for what sells at a real pace">Realistic value: <b>${G(totReal)}</b></span>
        <span>All to merchants: <b>${G(totMer)}</b></span>
        ${gain > 0 ? `<span style="color:#8fd16f" title="Only counts items that actually sell">Worth listing: <b>+${G(gain)}</b></span>` : ''}
        ${missing ? `<span class="muted">${missing} item${missing > 1 ? 's' : ''} without market data</span>` : ''}
        <span class="muted small" style="margin-left:auto">${esc(st)}</span>
        <button class="btn btn-small" type="button" data-nt-tier>Tier list</button>
        <button class="btn btn-small" type="button" data-nt-refresh>Refresh prices</button>`;
      if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
    }
  }

  function decorateMarketList() {
    const inv = load(KEYS.inventory, { items: [] });
    const own = Object.fromEntries((inv.items || []).map((i) => [i.id, i.qty]));
    for (const tr of $$('table.market-browse tbody tr, table.market-browse tr[data-suggest-name]')) {
      const id = (tr.querySelector('a[href*="market?view="]')?.getAttribute('href').match(/view=(\d+)/) || [])[1];
      if (!id) continue;
      const p = prices()[id] || {};
      const bits = [];
      let deal = 0;
      if (p.avg7) {
        bits.push(pill(`7d avg ${G(p.avg7)}${p.sold7 ? ` · ${p.sold7} sold` : ''}`, '#c9b894', 'Average sold price, last 7 days'));
        if (p.cheapest) {
          deal = (p.avg7 - p.cheapest) / p.avg7;
          if (deal * 100 >= cfg.dealPct) bits.push(pill(`🔥 ${Math.round(deal * 100)}% below avg`, '#8fd16f', `Cheapest offer is ${Math.round(deal * 100)}% under the 7-day average`));
          else if (deal < -0.3) bits.push(pill(`${Math.round(-deal * 100)}% above avg`, '#e07560', 'Cheapest offer is well above the 7-day average'));
        }
      }
      // false / hopeful listings: the cheapest ask has to be backed by real sales
      {
        const am = p.shop || p.avg7 || p.sales || p.hist ? self.NT.assessMarket(p) : null;
        if (am && am.phantom) { bits.push(pill('⚠ ask not backed by sales', '#e07560', `Cheapest ask ${G(am.ask)} is ${am.askGap ? am.askGap.toFixed(1) + '× what it sells for' : 'far above shop value with no sales'} – likely a false or hopeful listing`)); deal = 0; }
        else if (am && am.flags.includes('slow') && p.sold7 != null) bits.push(pill(`${p.sold7 || 0} sold/wk · slow`, '#e0a03a', 'Very few sales – a listing here may sit for a long time. Merchants are the safer sale.'));
        else if (am && am.flags.includes('glut')) bits.push(pill(`${am.forSale} listed · ${am.sold7}/wk`, '#e0a03a', 'Far more listed than sells in a week'));
      }
      if (p.cheapest && p.shop && p.cheapest < p.shop * 0.2) bits.push(pill('💰 below merchant price', '#f0c060', 'Cheaper than what merchants pay – buy & sell to a shop for profit'));
      if (own[id]) bits.push(pill(`you own ${own[id]}`, '#7fb0ff', 'In your inventory'));
      const html = bits.join('');
      let box = tr.querySelector('.nt-mk');
      if (!box) { box = document.createElement('div'); box.className = 'nt-mk'; tr.querySelector('td')?.appendChild(box); }
      if (box && box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
      tr.style.background = deal * 100 >= cfg.dealPct ? 'rgba(111,207,90,.08)' : '';
    }
  }

  function decorateMarketView() {
    const id = new URLSearchParams(location.search).get('view');
    const tiles = $('.market-stats');
    if (!id || !tiles) return;
    const inv = load(KEYS.inventory, { items: [] });
    const it = (inv.items || []).find((i) => i.id === id);
    const { p, mv, net, mer, tax, a } = priceInfo(id, it);
    const lines = [];
    if (a) {
      const V = self.NT.VERDICTS[a.verdict];
      const pct = (x) => (x > 0 ? '+' : '') + Math.round(x * 100) + '%';
      lines.push(`<span style="display:inline-block;padding:1px 8px;border-radius:10px;border:1px solid ${V[1]};color:${V[1]};font-weight:600" title="${esc(V[2])}">${V[0]}</span> ` +
        `Fair price <b>${a.fair != null ? G(a.fair) : '?'}</b> <span style="color:#9c8b6c">(median of real trades${a.trades ? `, ${a.trades} trades · ${a.units} sold` : ''} · ${a.conf} confidence)</span>` +
        (a.trend != null ? ` · trend <b style="color:${a.trend < 0 ? '#e0a03a' : '#8fd16f'}">${pct(a.trend)}</b>` : '') +
        (a.ratio != null ? ` · <b>${a.ratio.toFixed(1)}×</b> shop value` : ''));
      const notes = [];
      if (a.flags.includes('wild')) notes.push(`ignored ${a.outliers} odd trade${a.outliers === 1 ? '' : 's'} (below merchant price or over ${self.NT.MKT.outlier}× shop value – usually gold moved between players)`);
      if (a.flags.includes('inflated') && a.verdict !== 'inflated') notes.push(self.NT.VERDICTS.inflated[2]);
      if (a.capped) notes.push(`capped at ${self.NT.MKT.cap}× shop value (${G(a.value)}) – change it in NullTools settings`);
      if (a.avg7 && a.fair && Math.abs(a.avg7 / a.fair - 1) > 0.25) notes.push(`the game's 7-day average (${G(a.avg7)}) is skewed by those trades`);
      if (notes.length) lines.push(`<span style="color:#9c8b6c">${notes.map(esc).join(' · ')}</span>`);
    }
    const proven = !!(a && a.fair && a.conf !== 'low' && !a.flags.includes('slow'));
    if (mv != null) {
      lines.push(proven ? `Value used by NullTools <b>${G(mv)}</b> → you'd receive <b>${G(net)}</b> each after ${Math.round(tax * 1000) / 10}% tax.`
        : `Reference price <b>${G(mv)}</b> <span style="color:#e0a03a">(not dependable – too few real sales)</span>.`);
      if (p?.cheapest && proven) lines.push(`Undercutting the cheapest offer (${G(p.cheapest)}) by 1g pays <b>${G(Math.floor((p.cheapest - 1) * (1 - tax)))}</b> after tax.`);
    }
    if (mer != null) lines.push(`Merchants pay <b>${G(mer)}</b> each, instantly${net != null && proven ? (net > mer ? ` – the Marketplace pays <b style="color:#8fd16f">${G(net - mer)} more</b> when it sells.` : ' – <b style="color:#e0a03a">better than the market after tax</b>.') : '.'}`);
    if (it && it.tradable) {
      const pl = self.NT.sellPlan(p, it, cfg, it.qty);
      const route = pl.listQty ? `list <b>${pl.listQty}</b> on the Marketplace (about ${pl.eta} day${pl.eta > 1 ? 's' : ''} at today's pace)${pl.merchQty ? `, sell the other <b>${pl.merchQty}</b> to merchants` : ''}`
        : pl.orderQty ? `fill the buy order for <b>${pl.orderQty}</b>${pl.merchQty ? `, merchants for the other ${pl.merchQty}` : ''}` : 'sell to <b>merchants</b>';
      lines.push(`You own <b>${it.qty}</b> – best use: ${route} ≈ <b style="color:#8fd16f">${G(pl.total)}</b>.` +
        (pl.why.length ? ` <span style="color:#9c8b6c">${esc(pl.why.join(' · '))}</span>` : ''));
    } else if (it) lines.push(`You own <b>${it.qty}</b> (not tradable).`);
    if (a && a.phantom) lines.unshift(`<b style="color:#e07560">⚠ Possible false listings:</b> the cheapest ask (${G(a.ask)}) is far above anything that has sold, so NullTools does not treat it as a price.`);
    else if (a && a.flags.includes('slow')) lines.push(`<span style="color:#e0a03a">Slow seller: ${a.sold7} sold in the last 7 days (${a.trades} trade${a.trades === 1 ? '' : 's'}).</span>`);

    let box = $('.nt-mkview');
    if (!box) {
      box = document.createElement('div'); box.className = 'card nt-mkview';
      Object.assign(box.style, { padding: '10px 14px', margin: '10px 0', fontSize: '13px', lineHeight: '1.6' });
      tiles.after(box);
    }
    const html = `<b style="font-family:Cinzel,Georgia,serif;color:#e3b65c">NullTools</b><br>${lines.join('<br>') || 'No price data yet.'}`;
    if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    // mark each offer / sale against the fair price, and flag trades the fair price ignores
    const ref = a?.fair || p?.avg7;
    if (ref) {
      for (const table of $$('main table')) {
        const heads = $$('th', table).map((th) => th.textContent.trim().toLowerCase());
        const col = heads.findIndex((h) => /price each/.test(h));
        if (col < 0) continue;
        for (const tr of $$('tbody tr, tr', table)) {
          const td = tr.children[col]; if (!td || td.tagName !== 'TD') continue;
          const price = self.NT.parseGold((td.firstChild?.textContent || td.textContent));
          if (!price) continue;
          const d = (price - ref) / ref;
          let tag = td.querySelector('.nt-d');
          if (!tag) { tag = document.createElement('span'); tag.className = 'nt-d'; tag.style.cssText = 'margin-left:6px;font-size:11.5px'; td.appendChild(tag); }
          const odd = p?.shop && (price < p.shop * 0.2 || price > p.shop * self.NT.MKT.outlier);
          const fake = !odd && a?.fair && price >= a.fair * 2.5;
          tag.textContent = odd ? 'ignored' : fake ? `⚠ ${(price / a.fair).toFixed(1)}× – not real` : `${d <= 0 ? '−' : '+'}${Math.abs(Math.round(d * 100))}%`;
          tag.style.color = odd ? '#9c8b6c' : fake ? '#e07560' : d * 100 <= -cfg.dealPct ? '#8fd16f' : d > 0.3 ? '#e07560' : '#9c8b6c';
          tag.title = odd ? 'Not a real price (below merchant price or far above shop value) – NullTools ignores it' : fake ? 'Far above anything that has actually sold – a hopeful or false listing' : 'Compared with the NullTools fair price (median of real trades)';
        }
      }
    }
  }
  function marketEnhance() {
    if (!cfg.market) return;
    if (/^\/inventory/.test(path)) decorateInventory();
    else if (/^\/market/.test(path)) {
      if (new URLSearchParams(location.search).get('view')) decorateMarketView();
      else decorateMarketList();
    }
  }

  /* =====================================================================
   *  Deed tracker
   * =================================================================== */
  const DEED_GROUP_LABEL = Object.fromEntries(self.NT.deeds.GROUPS.map(([k, l]) => [k, l]));
  function deedCtx() {
    const mons = {};
    for (const [name, m] of Object.entries(load(KEYS.mons, {}))) if (m && m.win != null) mons[name] = { win: m.win };
    return { level: (snap || load(KEYS.snap))?.level || 1, monsters: mons, fights: self.NT.deeds.fightRecord(fights) };
  }
  function deedGroups() {
    const dd = load(KEYS.deeds);
    if (!dd?.list) return null;
    return self.NT.deeds.assessAll(dd.list, load(KEYS.deedHist, {}), deedCtx());
  }
  function focusDeed(id) {
    const art = document.getElementById('deed-' + id);
    if (!art) { location.href = abs('deeds#deed-' + id); return; }
    const det = art.closest('details'); if (det) det.open = true;
    art.scrollIntoView({ behavior: 'smooth', block: 'center' });
    art.style.transition = 'box-shadow .3s'; art.style.boxShadow = '0 0 0 2px #e0b45a, 0 0 18px rgba(224,180,90,.5)';
    setTimeout(() => (art.style.boxShadow = ''), 2200);
  }
  function deedsPage() {
    if (!/^\/deeds/.test(path)) return;
    const list = self.NT.deeds.parseDeeds(document.documentElement.outerHTML);
    if (!Object.keys(list).length) return;
    msg({ type: 'storeDeeds', list });
    cache[KEYS.deeds] = { at: Date.now(), list };          // use immediately, history follows via storage
    renderDeedsPanel();
    if (/^#deed-/.test(location.hash)) setTimeout(() => focusDeed(location.hash.slice(6)), 300);
  }
  function renderDeedsPanel() {
    if (!/^\/deeds/.test(path)) return;
    const groups = deedGroups(); if (!groups) return;
    // panel at the top of the page (own shadow root so the game's CSS can't interfere)
    let host = $('#nulltools-deeds');
    if (!host) {
      const anchor = $('main details') || $('.page-title');
      if (!anchor) return;
      host = document.createElement('div'); host.id = 'nulltools-deeds'; host.style.margin = '0 0 14px';
      anchor.parentElement.insertBefore(host, anchor);
      const sr = host.attachShadow({ mode: 'open' });
      const css = self.NT.deeds.DL_CSS + `
        .card{background:linear-gradient(#2c231b,#221a14);border:1px solid #7a5f36;border-radius:10px;padding:12px 14px;color:#e9dcc4;font:13px/1.45 Inter,system-ui,sans-serif}
        .top{display:flex;align-items:center;gap:10px;margin-bottom:8px}
        .top b{font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.05em;color:#e3b65c;font-size:17px;flex:1}
        .top small{color:#9c8b6c}
        .cols{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}
        @media (max-width:900px){.cols{grid-template-columns:1fr}}
        button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 9px;cursor:pointer;font:inherit;font-size:12px}
        details summary{cursor:pointer;color:#9c8b6c;font-size:12px;margin-top:4px}
        .empty{color:#7d6f58;font-style:italic}`;
      try { const sh = new CSSStyleSheet(); sh.replaceSync(css); sr.adoptedStyleSheets = [sh]; }
      catch (e) { const st = document.createElement('style'); st.textContent = css; sr.appendChild(st); }
      sr.innerHTML = '<div class="card"></div>';
      sr.addEventListener('click', (e) => {
        const a = e.target.closest('a.dl-row'); if (a) { e.preventDefault(); focusDeed(a.dataset.deed); }
        if (e.target.closest('[data-hide]')) { cfg.deedPanelMin = !cfg.deedPanelMin; save(KEYS.cfg, cfg); renderDeedsPanel(); }
      });
    }
    const R = self.NT.deeds.renderGroups;
    const opts = { link: (id) => '#deed-' + id, icon: abs };
    const count = (k) => (groups[k] || []).length;
    const html = `<div class="top"><b>NullTools deed planner</b>
        <small>Lv ${deedCtx().level} · ${count('close')} almost done · ${count('quick')} quick wins · ${count('suited')} suited now</small>
        <button data-hide>${cfg.deedPanelMin ? 'Show' : 'Hide'}</button></div>
      ${cfg.deedPanelMin ? '' : `<div class="cols">
        <div>${R(groups, { ...opts, only: ['close', 'quick'], limitAll: 10 })}</div>
        <div>${R(groups, { ...opts, only: ['suited'], limitAll: 10 })}${R(groups, { ...opts, only: ['stretch'], limitAll: 6 })}</div></div>
        <details><summary>Later &amp; outgrown (${count('later') + count('outgrown')})</summary>${R(groups, { ...opts, only: ['later', 'outgrown'], limitAll: 99, compact: true })}</details>
        <div style="color:#8f7f63;font-size:11.5px;margin-top:6px">Win chances come from your Hunting Grounds cards when known, otherwise from monster levels (wiki bestiary). Time estimates use your progress over the last days.</div>`}`;
    const card = host.shadowRoot.querySelector('.card');
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }

    // badge on every deed card
    const all = Object.values(groups).flat();
    for (const { d, a } of all) {
      const art = document.getElementById('deed-' + d.id);
      if (!art || d.done) continue;
      let b = art.querySelector('.nt-deed');
      if (!b) { b = document.createElement('div'); b.className = 'nt-deed'; b.style.cssText = 'margin-top:6px;font-size:12px;display:flex;flex-wrap:wrap;gap:6px'; art.appendChild(b); }
      const color = { close: '#8fd16f', quick: '#f0c060', suited: '#e3c17a', stretch: '#e0a03a', later: '#9c8b6c', outgrown: '#7d6f58' }[a.group];
      const eta = a.etaDays != null ? self.NT.deeds.fmtEta(a.etaDays) : '';
      const bh = `<span style="padding:1px 8px;border-radius:10px;border:1px solid ${color};color:${color};background:rgba(0,0,0,.25)">${DEED_GROUP_LABEL[a.group]}</span>` +
        (eta ? `<span style="color:#c9b894" title="At your pace over the last days">⏱ ${eta}</span>` : '') +
        `<span style="color:#9c8b6c;font-style:italic">${esc(a.why)}</span>`;
      if (b.dataset.h !== bh) { b.innerHTML = bh; b.dataset.h = bh; }
    }
  }

  /* =====================================================================
   *  Adventurers' Guild missions
   * =================================================================== */
  const MSN = self.NT.missions;
  const missionLive = () => MSN.live(load(KEYS.guild), fights, load(KEYS.inventory));
  const missionOpts = (compact) => ({ compact, icon: abs, link: abs, ctx: { monsters: load(KEYS.mons, {}), inv: load(KEYS.inventory) } });
  function guildPage() {
    if (!/^\/adventurers-guild\/?$/.test(path)) return;
    const g = self.NT.parseGuild(document.documentElement.outerHTML);
    if (g.missions.length || g.rank) { save(KEYS.guild, g); }
    renderGuildPanel();
  }
  function renderGuildPanel() {
    if (!/^\/adventurers-guild\/?$/.test(path)) return;
    const list = $('.mission-list'); if (!list) return;
    let host = $('#nulltools-missions');
    if (!host) {
      host = document.createElement('div'); host.id = 'nulltools-missions'; host.style.margin = '0 0 14px';
      list.parentElement.insertBefore(host, list);
      const sr = host.attachShadow({ mode: 'open' });
      const css = MSN.MS_CSS + `
        .card{background:linear-gradient(#2c231b,#221a14);border:1px solid #7a5f36;border-radius:10px;padding:12px 14px;color:#e9dcc4;font:13px/1.45 Inter,system-ui,sans-serif}
        .top{display:flex;align-items:center;gap:10px;margin-bottom:8px}
        .top b{font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.05em;color:#e3b65c;font-size:17px;flex:1}
        button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 9px;cursor:pointer;font:inherit;font-size:12px}`;
      try { const sh = new CSSStyleSheet(); sh.replaceSync(css); sr.adoptedStyleSheets = [sh]; }
      catch (e) { const st = document.createElement('style'); st.textContent = css; sr.appendChild(st); }
      sr.innerHTML = '<div class="card"></div>';
      sr.addEventListener('click', (e) => { if (e.target.closest('[data-hide]')) { cfg.missionPanelMin = !cfg.missionPanelMin; save(KEYS.cfg, cfg); renderGuildPanel(); } });
    }
    const html = `<div class="top"><b>NullTools mission planner</b><button data-hide>${cfg.missionPanelMin ? 'Show' : 'Hide'}</button></div>` +
      (cfg.missionPanelMin ? '' : MSN.render(missionLive(), missionOpts(false)));
    const card = host.shadowRoot.querySelector('.card');
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  const renderMissionsTab = () => MSN.render(missionLive(), missionOpts(false));

  /* =====================================================================
   *  Shop pages: learn recipes from the page you're on, and highlight a linked item (#nt-item-ID)
   * =================================================================== */
  function shopPage() {
    if (!/^\/shops\//.test(path)) return;
    const here = path.slice(1) + location.search;
    const page = self.NT.SHOP_PAGES.find((p) => p[1] === here) ||
      self.NT.SHOP_PAGES.find((p) => here.startsWith(p[1].split('?')[0]) && (!p[1].includes('?') || here.includes(p[1].split('?')[1])));
    if (page) {
      const found = self.NT.parseShop(document.documentElement.outerHTML, page);
      if (found.length) {
        const cat = load(KEYS.shops) || { at: 0, items: {} };
        for (const it of found) cat.items[it.id] = it;
        cat.at = cat.at || Date.now();
        save(KEYS.shops, cat);
      }
    }
    shopTrackButtons(); shopTrackTab(); markTracked();
    const m = location.hash.match(/^#nt-item-(\d+)/);
    if (m) {
      const form = document.querySelector(`form.shop-item input[name="item"][value="${m[1]}"]`)?.closest('form');
      if (form) {
        setTimeout(() => {
          form.scrollIntoView({ behavior: 'smooth', block: 'center' });
          form.style.transition = 'box-shadow .3s'; form.style.boxShadow = '0 0 0 2px #e0b45a, 0 0 22px rgba(224,180,90,.55)';
          setTimeout(() => (form.style.boxShadow = ''), 3000);
        }, 250);
      }
    }
  }

  /* "In tracking list" badge on every item the list holds – shop cards, Inventory rows, Marketplace rows and item pages */
  const STAR = () => (self.NT.ICONS ? self.NT.ICONS.span('xp') : '★');
  const trkBadge = (q, done) => done
    ? `<span class="nt-trk-badge ok" title="On your NullTools tracking list and you have all ${q} – clear it in the Tracker tab">${self.NT.ICONS ? self.NT.ICONS.span('done') : '✓'}Obtained${q > 1 ? ` ×${q}` : ''}</span>`
    : `<span class="nt-trk-badge" title="On your NullTools tracking list${q > 1 ? ` (×${q})` : ''}">${STAR()}In tracking list${q > 1 ? ` ×${q}` : ''}</span>`;
  function pageTrkCss() {
    if (document.getElementById('nt-trk-css')) return;
    const st = document.createElement('style'); st.id = 'nt-trk-css';
    st.textContent = (self.NT.ICONS?.CSS || '') + `
      .nt-trkb{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex-basis:100%;margin-top:6px;white-space:nowrap}
      form.shop-item .row{flex-wrap:wrap}
      .nt-trkb .ni{width:15px;height:15px} .nt-trkb.on{border-color:#e0b45a;color:#f0d08a;box-shadow:inset 0 0 0 1px #e0b45a}
      .nt-trk-badge{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:1px 7px 1px 5px;border-radius:9px;font-size:11px;font-weight:600;line-height:1.5;vertical-align:2px;
        color:#f0d08a;background:rgba(224,180,90,.14);border:1px solid rgba(224,180,90,.45);white-space:nowrap;font-family:inherit;letter-spacing:0;text-transform:none}
      .nt-trk-badge .ni{width:12px;height:12px}
      .nt-trk-badge.ok{color:#9be07a;background:rgba(143,209,111,.12);border-color:rgba(143,209,111,.5)}
      .nt-trkb.ok{border-color:#8fd16f;color:#b6ec98;box-shadow:inset 0 0 0 1px #8fd16f}
      .nt-trk-done{margin:14px 0 4px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
      form.shop-item{position:relative} form.shop-item>.nt-trk-badge{position:absolute;top:10px;right:10px;margin:0}
      .tab.nt-tab{display:inline-flex;align-items:center;gap:6px} .tab.nt-tab .ni{width:15px;height:15px}
      .nt-trk-empty{padding:18px;opacity:.85}`;
    document.head.appendChild(st);
  }
  // name -> tracking entry, and whether you already have it all
  const trkInfo = (T, name) => { const q = self.NT.items.trackedQty(T, name); if (!q) return null;
    const t = Object.values(T).find((x) => x.name === name) || { name, qty: q }; return { q, done: self.NT.items.isObtained(t), have: self.NT.items.ownedOf(name) }; };
  const trkTabLabel = () => { const n = self.NT.items.openTracked(load(KEYS.tracked, {})).length; return `${STAR()}Tracking list${n ? ` (${n})` : ''}`; };
  function refreshTrackUi() {
    if (/^\/shops\//.test(location.pathname)) { shopTrackButtons(); const nt = document.querySelector('.tab.nt-tab'); if (nt) nt.innerHTML = trkTabLabel();
      if (location.hash === '#nt-tracked' && document.querySelector('.nt-trk-panel')) showTrackPanel(); }
    if (/^\/(shops|inventory|market)/.test(location.pathname)) markTracked();
  }
  function markTracked(root = document) {
    pageTrkCss();
    const T = load(KEYS.tracked, {}) || {};
    root.querySelectorAll('.nt-trk-badge:not(.nt-trk-chip)').forEach((b) => b.remove());
    const put = (el, name, where = 'afterend') => { const i = trkInfo(T, name); if (i && el) el.insertAdjacentHTML(where, trkBadge(i.q, i.done)); };
    for (const f of root.querySelectorAll('form.shop-item')) put(f, f.querySelector('h3')?.textContent.trim(), 'afterbegin');
    for (const b of root.querySelectorAll('.item-row .item-info > b')) put(b, b.textContent.trim());
    for (const b of root.querySelectorAll('table.market-browse td:first-child a b')) put(b.parentElement, b.textContent.trim());
    if (/^\/market/.test(location.pathname) && /view=/.test(location.search)) { const h2 = root.querySelector('main h2'); if (h2) put(h2.firstChild ? h2 : null, h2.childNodes[0]?.textContent.trim(), 'beforeend'); }
  }

  /* Shops: a "Tracking list" tab next to the shop tabs – every tracked item's real shop card in one place.
   * The cards are the game's own Buy forms (fetched from each shop page), pointed back at their shop. */
  function shopTrackTab() {
    const tabs = document.querySelector('main .tabs'); if (!tabs || tabs.querySelector('.nt-tab')) return;
    const a = document.createElement('a'); a.className = 'tab nt-tab'; a.href = '#nt-tracked';
    a.innerHTML = trkTabLabel(); a.title = 'Everything on your tracking list you still have to get';
    a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', '#nt-tracked'); showTrackPanel(); });
    tabs.appendChild(a);
    if (location.hash === '#nt-tracked') showTrackPanel();
  }
  async function showTrackPanel() {
    const tabs = document.querySelector('main .tabs'); if (!tabs) return;
    tabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.classList.contains('nt-tab')));
    // hide the current shop's content, keep the title row and the tabs
    let el = tabs.nextElementSibling;
    while (el) { if (!el.classList.contains('nt-trk-panel')) { el.dataset.ntHidden = '1'; el.style.display = 'none'; } el = el.nextElementSibling; }
    let panel = document.querySelector('.nt-trk-panel');
    if (!panel) { panel = document.createElement('div'); panel.className = 'nt-trk-panel'; tabs.after(panel); }
    const all = Object.values(load(KEYS.tracked, {}) || {});
    if (!all.length) { panel.innerHTML = `<div class="card nt-trk-empty">Nothing on your tracking list yet. Press <b>Add to tracking list</b> under any item's Buy button.</div>`; return; }
    const T = all.filter((t) => !self.NT.items.isObtained(t)), got = all.filter((t) => self.NT.items.isObtained(t));
    const gotHtml = got.length ? `<div class="nt-trk-done"><span class="muted small">Obtained:</span>${got.map((t) => `<span class="nt-trk-badge nt-trk-chip ok" style="margin:0">${self.NT.ICONS ? self.NT.ICONS.span('done') : '✓'}${esc(t.name)} ${fmtNum(self.NT.items.ownedOf(t.name))}/${fmtNum(t.qty || 1)}</span>`).join('')}<span class="muted small">– clear them in the NullTools Tracker tab.</span></div>` : '';
    if (!T.length) { panel.innerHTML = `<h2 class="section-title">Tracking list</h2><div class="card nt-trk-empty">You have everything on your tracking list. 🎉 Clear it in the NullTools <b>Tracker</b> tab, or add something new with <b>Add to tracking list</b> under any Buy button.</div>${gotHtml}`; return; }
    panel.innerHTML = `<h2 class="section-title">Tracking list</h2><div class="shop-grid shop-grid-4"></div>${gotHtml}<p class="muted small">Buying from here works like buying in the item's own shop – you'll land on that shop afterwards.</p>`;
    const grid = panel.querySelector('.shop-grid');
    const byPath = {};
    for (const t of T) (byPath[t.path || ''] ||= []).push(t);
    for (const [p, items] of Object.entries(byPath)) {
      let doc = null;
      if (p) { try { doc = new DOMParser().parseFromString(await (await fetch(abs(p), { credentials: 'include' })).text(), 'text/html'); } catch (e) { doc = null; } }
      for (const t of items) {
        const form = doc && t.id ? doc.querySelector(`form.shop-item input[name="item"][value="${t.id}"]`)?.closest('form') : null;
        if (form) {
          const f = document.importNode(form, true);
          f.setAttribute('action', abs(p));
          f.querySelectorAll('img[src]').forEach((im) => im.setAttribute('src', abs(im.getAttribute('src'))));
          const qty = f.querySelector('input[name="qty"]'); if (qty) qty.value = Math.max(1, self.NT.items.trackLeft(t) || t.qty || 1);
          grid.appendChild(f);
        } else {
          grid.insertAdjacentHTML('beforeend', `<div class="card shop-item"><h3>${esc(t.name)}</h3><p class="muted small">Couldn't load its shop card.</p><a class="btn" href="${esc(abs((t.path || 'shops') + (t.id ? '#nt-item-' + t.id : '')))}">Open its shop</a></div>`);
        }
      }
    }
    shopTrackButtons(); markTracked(panel);
  }

  // "Track" next to every Buy button: puts the item (at the amount in the quantity box) on your tracking list
  function shopTrackButtons() {
    pageTrkCss();
    const T = load(KEYS.tracked, {}) || {}, cat = load(KEYS.shops)?.items || {};
    for (const form of document.querySelectorAll('form.shop-item')) {
      const id = form.querySelector('input[name="item"]')?.value, name = form.querySelector('h3')?.textContent.trim();
      if (!id || !name) continue;
      const row = form.querySelector('.row') || form;
      let b = row.querySelector('.nt-trkb');
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'btn nt-trkb';
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const cur = self.NT.items.trackedQty(load(KEYS.tracked, {}), name);
          const r = cat[id] || { id, name, path: path.slice(1) + location.search };
          trackSet(r, cur ? 0 : Math.max(1, +form.querySelector('input[name="qty"]')?.value || 1));
          shopTrackButtons(); markTracked();
        });
        row.appendChild(b);
      }
      const i = trkInfo(T, name), q = i?.q || 0;
      b.classList.toggle('on', !!q && !i.done); b.classList.toggle('ok', !!i?.done); b.setAttribute('aria-pressed', !!q);
      b.title = i?.done ? `You have all ${q} (${fmtNum(i.have)} in your inventory). Click to take it off your list.` : q ? `On your tracking list (×${q}, you have ${fmtNum(i.have)}). Click to remove it.` : 'Add to your tracking list, at the amount in the box';
      b.innerHTML = i?.done ? `${self.NT.ICONS ? self.NT.ICONS.span('done') : '✓'}Obtained ×${q}` : `${self.NT.ICONS ? self.NT.ICONS.span('xp') : ''}${q ? `On tracking list ×${q}` : 'Add to tracking list'}`;
    }
  }

  /* =====================================================================
   *  Gathering page: next tool upgrade under each skill tile
   * =================================================================== */
  function gatheringPage() {
    if (!/^\/gathering\/?$/.test(path)) return;
    const prices = {}; for (const p of Object.values(load(KEYS.prices, {}))) if (p?.name) prices[p.name] = p;
    const plans = self.NT.items.toolPlan({ catalog: load(KEYS.shops), skills: load(KEYS.skills)?.skills, inv: load(KEYS.inventory),
      gold: load(KEYS.gold)?.g ?? snap?.gold ?? null, priceOf: (n) => self.NT.marketValue(prices[n]) });
    for (const tile of document.querySelectorAll('.skill-tile')) {
      const name = tile.querySelector('b')?.textContent.trim();
      const p = plans.find((x) => x.skill === name);
      let el = tile.querySelector('.nt-tool');
      if (!p || !p.next) { el?.remove(); continue; }
      if (!el) { el = document.createElement('a'); el.className = 'nt-tool'; tile.appendChild(el); }
      const mats = p.mats.filter((m) => !m.isTool);
      const got = mats.reduce((a, m) => a + Math.min(m.have, m.qty), 0), need = mats.reduce((a, m) => a + m.qty, 0);
      el.href = '#';
      if (!el.dataset.nt) { el.dataset.nt = 1; el.addEventListener('click', (e) => { e.preventDefault(); msg({ type: 'tierlist', view: 'tools' }); }); }
      el.title = 'NullTools: ' + p.mats.map((m) => `${m.name} ${Math.min(m.have, m.qty)}/${m.qty}`).join(', ') + ` · ${self.NT.fmtNum(p.goldNeed)}g`;
      el.style.cssText = `display:block;margin-top:6px;font-size:11.5px;text-decoration:none;color:${p.ready ? '#8fd16f' : '#d9b56a'};border-top:1px dashed rgba(217,164,65,.35);padding-top:4px`;
      el.textContent = p.ready ? `🛠 ${p.next.name} – ready to forge!` : `🛠 Next: ${p.next.name} · mats ${got}/${need} · ${self.NT.fmtNum(p.goldNeed)}g · ${p.pct}%`;
    }
  }

  /* =====================================================================
   *  In-page window
   * =================================================================== */
  function renderMeters() {
    const s = snap || load(KEYS.snap); const t = now();
    if (!s?.bars) return '<div class="empty">Top bar not found.</div>';
    let h = '';
    if (cfg.mods.planner !== false) {
      try {
        const r = plannerNow().recs[0];
        if (r) {
          const tl = r.link === 'tool' || r.link === 'tierlist';
          const href = tl ? '#' : abs(r.link || '');
          const dest = { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[r.link] || (tl ? 'NullTools' : 'it');
          const rp = self.NT.planner.recParts(r, { noCat: true, full: true });
          h += `<div class="nextup" data-cat="${esc(r.cat)}">${rp.icon}<div class="pm"><small class="up">Next up · ${esc(self.NT.planner.CAT[r.cat] || '')}</small>${rp.title}${rp.why}
            <a class="go" href="${esc(href)}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''}>Go to ${esc(dest)} →</a></div></div>`;
        }
      } catch (e) { /* planner optional */ }
    }
    const META = { energy: ['⚡', 'Energy'], courage: ['🔥', 'Courage'], health: ['❤️', 'Health'], focus: ['🎯', 'Focus'] };
    h += '<div class="tiles">';
    for (const key of ['energy', 'courage', 'health', 'focus']) {
      const b = s.bars[key]; if (!b) continue;
      const p = projectBar(b, t); const full = p.cur >= b.max;
      h += `<a class="tile ${key} ${full ? 'full' : ''}" href="${esc(abs(b.href))}" title="${esc(`${b.label}: ${p.cur}/${b.max}${p.fullAt ? ' · full at ' + clock(p.fullAt) : ''} – click to open where you spend it`)}">
        <span class="tl1">${META[key][0]} ${esc(META[key][1])}</span>
        <span class="big">${p.cur}<small>/${b.max}</small></span>
        <span class="tb"><i style="width:${Math.min(100, (p.cur / b.max) * 100)}%"></i></span>
        <span class="tl2">${full ? (p.over ? `FULL +${p.over}` : 'FULL') : 'full in ' + fmtDur(p.fullAt - t)}</span></a>`;
    }
    h += '</div>';
    // status chips – everything that needs you, at a glance
    const chips = [];
    try {
      const L = self.NT.missions.live(load(KEYS.guild), fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 Missions <span class="cb">${L.ready} ready</span></a>`);
      else if (L && !L.stale) chips.push(`<a class="chip" href="${abs('adventurers-guild')}">📜 ${L.handed}/${L.total} missions</a>`);
      else if (L?.stale) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 New missions</a>`);
    } catch (e) { /* */ }
    const pk = bag?.slots ? bag : load('nt_pack');
    chips.push(`<a class="chip" href="#" data-gotab="bag">🎒 Pack ${pk?.slots ? `${pk.used}/${pk.slots}` : '–'}</a>`);
    const bst = s.cds?.booster; const bLeft = bst?.end ? Math.max(0, bst.end - t) : 0;
    if (bLeft) chips.push(`<a class="chip" href="${abs('inventory')}">🍯 Boosters: ${fmtDur(bLeft)}</a>`);
    h += `<div class="chips">${chips.join('')}</div>`;
    if (cfg.mods.focus && (s.bars.energy || s.bars.focus)) {
      const e = s.bars.energy ? projectBar(s.bars.energy, t) : null, f = s.bars.focus ? projectBar(s.bars.focus, t) : null;
      const q = fmtDur(nextQuarterHour(t) - t);
      h += f && f.over > 0
        ? `<div class="trainline warn">🏋 <b>Train now</b> · +${f.over} bonus focus fades in ${q}</div>`
        : `<a class="trainline" href="${abs('training-hall')}"><b>Training</b> · ${e ? Math.floor(e.cur / 5) + ' sessions' : ''}${f ? ` · focus ${f.cur}/${s.bars.focus.max}` : ''} · sweets fade in ${q}</a>`;
    }
    return h;
  }
  function renderLoot() {
    const { per, tot } = lootStats();
    let h = `<div class="row-btns">
        <select data-cfg="lootRange"><option value="all">All time</option><option value="7d">Last 7 days</option><option value="24h">Last 24h</option></select>
        <button data-act="sync" ${syncing ? 'disabled' : ''} title="Check for new fights now">Sync now</button>
        <button data-act="syncall" ${syncing ? 'disabled' : ''} title="Re-read every page of your Fight log">Re-import all</button>
        <button data-act="csv">CSV</button></div>
      <div class="note">${esc(syncMsgText() || `${Object.keys(fights).length} fights stored.`)} Imported automatically.</div>`;
    if (!tot.n) return h + '<div class="empty">No fights yet – the first import runs automatically in the background.</div>';
    const hours = tot.last > tot.first ? (tot.last - tot.first) / 3600000 : 0;
    h += `<div class="grid">
      <div class="stat"><i>Fights</i><b>${tot.n}</b></div>
      <div class="stat"><i>Win rate</i><b>${Math.round((tot.w / tot.n) * 100)}%</b></div>
      <div class="stat"><i>Gold</i><b>${ic('item', '', FALLBACK.gold)}${fmtNum(tot.gold)}g</b></div>
      <div class="stat"><i>XP</i><b>${fmtNum(tot.xp)}</b></div>
      <div class="stat"><i>Avg gold/fight</i><b>${(tot.gold / tot.n).toFixed(1)}g</b></div>
      <div class="stat"><i>Gold/h (active)</i><b>${hours > 0.05 ? fmtNum(tot.gold / hours) : '–'}</b></div></div>`;
    const allDrops = {};
    for (const m of Object.values(per)) for (const [d, c] of Object.entries(m.drops)) allDrops[d] = (allDrops[d] || 0) + c;
    const dl = Object.entries(allDrops).sort((a, b) => b[1] - a[1]);
    if (dl.length) h += '<h6>Loot collected</h6><div class="loot">' + dl.map(([d, c]) =>
      `<a class="chip" href="${esc(itemHref(d))}" title="${esc(d)} – show in your inventory">${ic('item', d, FALLBACK.item)}<b>${c}</b> ${esc(d)}</a>`).join('') + '</div>';
    h += '<h6>Per monster</h6>';
    for (const [name, m] of Object.entries(per).sort((a, b) => b[1].n - a[1].n)) {
      const drops = Object.entries(m.drops).sort((a, b) => b[1] - a[1]);
      h += `<details class="mon"><summary><span>${link(abs('hunting-grounds'), ic('monster', name) + esc(name), 'Go to the Hunting Grounds', wikiRegion(m.region))}</span>
        <span>${m.n} · ${Math.round((m.w / m.n) * 100)}% · ${(m.gold / m.n).toFixed(0)}g</span></summary>
        <div class="kv"><span>Avg XP / fight</span><b>${(m.xp / m.n).toFixed(1)}</b></div>
        ${drops.length ? drops.map(([d, c]) => `<div class="kv"><span>${link(itemHref(d), ic('item', d, FALLBACK.item) + esc(d), 'Show in your inventory')}</span><b>${c} · ${((c / m.w || 0) * 100).toFixed(1)}%</b></div>`).join('')
          : '<div class="empty">No drops yet.</div>'}</details>`;
    }
    return h + '<div class="note">Drop rate = drops per won fight.</div>';
  }

  function renderItemsTab() {
    self.NT.items.useCatalog(load(KEYS.shops)); self.NT.items.setTracked(load(KEYS.tracked), load(KEYS.inventory));
    const inv = load(KEYS.inventory);
    if (!inv?.items?.length) return '<div class="empty">Open your Inventory once so NullTools knows what you carry.</div>';
    const rows = inv.items.filter((i) => self.NT.items.isMaterial(i)).map((it) => {
      const a = self.NT.items.advise(it, cfg); const pi = priceInfo(it.id, it);
      const pl = pi.plan(Math.max(1, a.sell || 1)); const each = pl.each;
      const where = pl.route === 'market' ? `list ~${pl.eta}d` : pl.route === 'order' ? 'buy order' : 'merchants';
      return { it, a, each, where };
    });
    const sell = rows.filter((r) => r.a.sell).sort((x, y) => y.each * y.a.sell - x.each * x.a.sell);
    const keep = rows.filter((r) => !r.a.sell);
    const total = sell.reduce((s, r) => s + r.each * r.a.sell, 0);
    const line = (r, right) => `<div class="kv"><span>${link(itemHref(r.it.name), `<span${self.NT.itemTip.attr(r.it.name, r.it.id)}>` + ic('item', r.it.name, FALLBACK.item) + esc(r.it.name) + '</span>', '')}
      <span class="sub"> ${r.a.tier}</span></span><b>${right}</b></div>`;
    let h = `<h6>Safe to sell ≈ ${fmtNum(total)}g</h6>` + (sell.length ? sell.map((r) => line(r, `${r.a.sell}× ${r.each ? '~' + fmtNum(r.each * r.a.sell) + 'g ' + r.where : ''}`)).join('') : '<div class="empty">Nothing spare right now.</div>');
    h += `<h6>Keep</h6>` + (keep.length ? keep.map((r) => line(r, `${r.it.qty} / ${r.a.reserve}`)).join('') : '<div class="empty">–</div>');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="tierlist">Open the full tier list</button></div>
      <div class="note">S always keep · A recipes · B Guild missions · C safe to sell. Change how much to keep in Settings.</div>`;
  }

  /* =====================================================================
   *  🧭 Planner tab (same engine as the Items page)
   * =================================================================== */
  let planCache = null;
  function plannerNow() {
    if (planCache && Date.now() - planCache.at < 15000) return planCache.P;
    self.NT.items.useCatalog(load(KEYS.shops)); self.NT.items.setTracked(load(KEYS.tracked), load(KEYS.inventory)); self.NT.planner.setFocusPoints(load(KEYS.focusPts));
    const byName = {}; for (const p of Object.values(prices())) if (p?.name) byName[p.name] = p;
    const tax = taxRate(cfg);
    const invBy = {}; for (const it of load(KEYS.inventory)?.items || []) invBy[it.name] = it;
    const valueOf = (n) => self.NT.sellNow(byName[n], invBy[n], cfg);   // what selling really brings – no inflated asks
    const recipes = Object.values(load(KEYS.shops)?.items || {}).map((it) => ({ ...it, effect: self.NT.items.shortEffect(it) }));
    const P = self.NT.planner.plan({ snap: snap || load(KEYS.snap) || {}, fights, monsters: load(KEYS.mons, {}), inv: load(KEYS.inventory), valueOf,
      priceOf: (n) => marketValue(byName[n]), gold: load(KEYS.gold)?.g ?? null, skills: load(KEYS.skills)?.skills || {}, catalog: load(KEYS.shops),
      deeds: load(self.NT.KEYS.deeds)?.list || null, deedHist: load(self.NT.KEYS.deedHist, {}), guild: load(KEYS.guild), train: load(KEYS.train), cal: load(KEYS.cal), boons: load(KEYS.boons), recipes, cfg });
    planCache = { at: Date.now(), P };
    return P;
  }
  let plSort = 'gold';
  function renderPlannerTab() {
    if (ui.plFoldV !== 2) { ui.plFold = [...new Set([...(ui.plFold || []).filter((k) => k !== 'Happy jump'), 'Gathering', 'Upgrades & gold'])]; ui.plFoldV = 2; saveUi(); }
    const P = plannerNow(), PL = self.NT.planner;
    if (!P.recs.length && !P.hunts.length) return '<div class="empty">Play a little – open Hunting Grounds, Gathering and your Inventory – and the planner fills up.</div>';
    let rp;
    const row = (r) => {
      const tl = r.link === 'tool' || r.link === 'tierlist';
      return `<a class="pl" href="${esc(tl ? '#' : abs(r.link || ''))}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''} title="${esc(r.why)}" data-cat="${esc(r.cat)}">${(rp = PL.recParts(r)).icon}<span class="pm">${rp.title}${rp.why}</span></a>`;
    };
    // each section can be hidden to its header (and a one-line summary); remembered per section
    const folded = new Set(ui.plFold || ['Gathering', 'Upgrades & gold']);
    const sec = (cat, title, sub, body, info, summary) => {
      if (!body) return '';
      const key = title.replace(/&amp;/g, '&'), isF = folded.has(key);
      const fold = `<button type="button" class="fold-b" data-fold="${esc(key)}" aria-expanded="${!isF}" title="${isF ? 'Show' : 'Hide'} ${esc(key)}">${isF ? 'Show' : (self.NT.ICONS ? self.NT.ICONS.span('minimize') : '–')}</button>`;
      return `<section class="pls ${isF ? 'folded' : ''}" data-cat="${cat}"><h6><span>${title}${sub ? ` <span class="sub">${sub}</span>` : ''}</span><span class="h6b">${info && !isF ? PL.infoHtml(info) : ''}${fold}</span></h6>${isF ? (summary ? `<div class="pls-sum" data-fold="${esc(key)}">${summary}</div>` : '') : body}</section>`;
    };
    let h = '';

    // 1. do now – full bars, missions to hand in, repairs
    h += sec('now', 'Do now', '', P.recs.filter((r) => r.cat === 'now' || r.cat === 'missions').slice(0, 4).map(row).join(''));

    // 1b. training – when a focus jump pays off (sweets push focus over max, then train a big pile of energy)
    // one Training section: what to do with today's energy, then the happy jump you're working towards
    const T = P.train;
    if (T || P.jump) {
      const tx = T ? PL.trainHtml(T, { esc, fmt: NT.fmtNum, href: abs('training-hall') }) : { html: '', info: '' };
      const jx = P.jump ? PL.jumpHtml(P.jump, { esc, fmt: NT.fmtNum }) : { html: '', info: '' }, B = P.jump?.best;
      const kit = B ? B.items.map((p) => `${p.n}× ${p.name}`).join(' + ') : '';
      const onList = B && B.items.every((p) => self.NT.items.trackedQty(load(KEYS.tracked, {}), p.name) >= p.n);
      // once the kit is on your list it shrinks to one line; open it for the details
      const jump = jx.html ? `<details class="hj-det" ${onList && !P.jump.ready ? '' : 'open'}><summary><span class="hj-lbl">Happy jump</span>${onList ? `<span class="hj-s">${esc(kit)} · on your tracking list</span>` : ''}</summary>${jx.html}</details>` : '';
      h += sec('craft', 'Training', '', tx.html + jump, tx.info + (jx.info ? '<hr>' + jx.info : ''),
        `${T ? `${T.E}/${T.Emax} energy · ${Math.round(T.F)}/${T.Fmax} focus` : ''}${B ? ` · jump: ${esc(kit)}${P.jump.ready ? ' – <b>ready</b>' : ''}` : ''}`);
    }

    // 2. monsters – gold and XP per courage, from your own fights
    const safe = P.hunts.filter((x) => x.win >= 0.6);
    const bestG = safe[0], bestX = [...safe].sort((a, b) => b.xpc - a.xpc)[0];
    const list = [...P.hunts.filter((x) => x.win >= 0.35)].sort(plSort === 'xp' ? (a, b) => (b.win >= 0.6) - (a.win >= 0.6) || b.xpc - a.xpc : (a, b) => (b.win >= 0.6) - (a.win >= 0.6) || b.gpc - a.gpc).slice(0, 6);
    if (list.length) {
      const sortBtn = (k, l) => `<button data-plsort="${k}" class="${plSort === k ? 'on' : ''}" aria-pressed="${plSort === k}">${l}</button>`;
      let t = `<div class="plh"><div class="seg sm">${sortBtn('gold', 'Gold / courage')}${sortBtn('xp', 'XP / courage')}</div></div><table class="mt"><tr><th>Monster</th><th>Win</th><th>Gold</th><th>XP</th></tr>`;
      for (const x of list) {
        const badge = x === bestG ? '<span class="bdg g">best gold</span>' : x === bestX ? '<span class="bdg x">best XP</span>' : '';
        t += `<tr class="${x.win < 0.6 ? 'risky' : ''}"><td><a href="${esc(abs('hunting-grounds'))}">${ic('monster', x.name)}<span><b>${esc(x.name)}</b>${x.level ? ` <span class="sub">Lv ${x.level}</span>` : ''}${badge}${x.missionLeft ? `<span class="bdg m">📜 ${x.missionLeft} left</span>` : ''}</span></a></td>
          <td class="${x.win >= 0.8 ? 'good' : x.win >= 0.6 ? '' : 'bad'}">${Math.round(x.win * 100)}%</td><td class="${plSort === 'gold' ? 'k' : ''}">${x.gpc.toFixed(1)}</td><td class="${plSort === 'xp' ? 'k' : ''}">${x.xpc.toFixed(2)}</td></tr>`;
      }
      t += `</table>`;
      var monInfo = `<b>Best monsters</b><p>Gold and XP per courage, including what the loot sells for (merchants, buy orders or proven market prices). ${list.some((x) => x.useHist) ? 'Numbers come from your own fights' : 'These are estimates from the monster cards – fight a few times for real numbers'}. A monster under 60% win is shown dimmed with its win chance in red.</p><p>The 📜 tag shows how many kills your open guild missions still need.</p>`;
      t += P.recs.filter((r) => r.cat === 'hunt' && (r.icon === '🧭' || r.icon === '🎯' || r.icon === '💀')).slice(0, 2).map(row).join('');
      h += sec('hunt', 'Best monsters', '', t, typeof monInfo !== 'undefined' ? monInfo : '');
    }

    // 3. shopping & crafting – only what the training plan or your tracked recipes call for
    if (P.crafts?.length) {
      let t = '';
      for (const c of P.crafts.slice(0, 6)) {
        const href = abs((c.r.path || 'shops') + (c.r.id ? '#nt-item-' + c.r.id : ''));
        const head = `<a class="ct-h" href="${esc(href)}">${ic('item', c.r.name, c.r.icon) || `<span class="nt-ci">${c.icon}</span>`}<span class="pm"><b class="nt-tt">${c.qty > 1 ? c.qty + '× ' : ''}${esc(c.r.name)}${wTrk(c.r.name)}</b>
          <small class="nt-why"><span class="nt-cat">${esc(c.famLabel || 'Recipe')}</span>${esc(c.why || c.effect)}${c.gold ? ` · ${NT.fmtNum(c.gold)}g` : ''}</small></span>
          <span class="ct-st">${c.ready ? ((c.r.needs || []).length ? '<span class="pill ok">Ready</span>' : '<span class="pill buy">Buy</span>') : `<span class="pill">${c.pct}%</span>`}</span></a>`;
        const bar = c.ready ? '' : `<span class="nt-pb"><i style="width:${c.pct}%"></i></span>`;
        const mats = c.missing.slice(0, 3).map((m) => `<li class="${m.open === false ? 'blk' : ''}"><a href="${esc(abs(m.link))}"><b>${m.miss}× ${esc(m.name)}</b> <span>${esc(m.where)}${m.courage ? ` · ~${m.courage} courage` : ''}</span></a></li>`).join('');
        t += `<div class="ct" data-cat="craft">${head}${bar}${mats ? `<ul>${mats}</ul>` : ''}</div>`;
      }
      h += sec('craft', 'Shopping &amp; crafting', '', t);
    }

    // 4. gathering and 5. upgrades & gold
    const gR = P.recs.filter((r) => r.cat === 'gather').slice(0, 3), uR = P.recs.filter((r) => r.cat === 'upgrade' || r.cat === 'money').slice(0, 3);
    h += sec('gather', 'Gathering', '', gR.map(row).join(''), '', gR.length ? esc(gR[0].title) + (gR.length > 1 ? ` · +${gR.length - 1} more` : '') : '');
    h += sec('upgrade', 'Upgrades &amp; gold', '', uR.map(row).join(''), '', uR.length ? esc(uR[0].title) + (uR.length > 1 ? ` · +${uR.length - 1} more` : '') : '');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="planner">Open the full planner</button></div>`;
  }

  /* =====================================================================
   *  ⭐ Tracker – your tracking / shopping list (shared with the Items hub's Tracked view)
   * =================================================================== */
  const catalogItems = () => Object.values(load(KEYS.shops)?.items || {});
  const recipeNamed = (n) => catalogItems().find((x) => x.name === n) || Object.values(load(KEYS.tracked, {}) || {}).find((x) => x.name === n) || null;
  function trackSet(r, qty) {
    const t = self.NT.items.trackSet(load(KEYS.tracked, {}), r, Math.max(0, Math.min(9999, qty | 0)));
    save(KEYS.tracked, t); self.NT.items.setTracked(t); planCache = null;
  }
  function trackKit(list) {
    let t = load(KEYS.tracked, {}) || {};
    for (const { name, qty } of list) { const r = recipeNamed(name); if (r) t = self.NT.items.trackSet(t, r, Math.max(qty, self.NT.items.trackedQty(t, name))); }
    save(KEYS.tracked, t); self.NT.items.setTracked(t); planCache = null;
  }
  let trkUndo = null;
  function renderTrackTab() {
    const T = load(KEYS.tracked, {}) || {}, list = Object.values(T);
    const have = {}; for (const it of load(KEYS.inventory)?.items || []) have[it.name] = (have[it.name] || 0) + (it.qty || 0);
    const goldOf = self.NT.items.goldOf, gold = load(KEYS.gold)?.g ?? snap?.gold ?? null;
    const star = self.NT.ICONS ? self.NT.ICONS.span('xp') : '';
    let h = `<section class="pls" data-cat="craft"><h6><span>Tracking list</span>${self.NT.planner.infoHtml(`<b>Your tracking list</b><p>Things you want to buy or craft. Add items with <b>Add to tracking list</b> next to Buy on any shop page, or <b>Add kit to tracking list</b> in the planner's Happy jump.</p><p>"Still to get" subtracts what's already in your inventory. Materials for everything on the list show up below and in the planner's Shopping &amp; crafting and gathering suggestions. The same list is in the Items hub under Tracked.</p>`)}</h6>`;
    if (!list.length) h += `<div class="empty">Nothing tracked yet. Press ${star} <b>Add to tracking list</b> next to Buy on a shop page, or <b>Add kit to tracking list</b> in the Planner's Happy jump.</div>`;
    let total = 0;
    const row = (t, done) => {
      const key = self.NT.items.trackKey(t), own = have[t.name] || 0, need = Math.max(0, (t.qty || 1) - own), g = goldOf(t.price) || 0;
      const href = abs((t.path || 'shops') + (t.id ? '#nt-item-' + t.id : ''));
      return `<div class="trk ${done ? 'done' : ''}" data-key="${esc(key)}"><a class="trk-n" href="${esc(href)}">${ic('item', t.name, t.icon) || '<span class="nt-ci">🧪</span>'}<span><b${self.NT.itemTip.attr(t.name)}>${esc(t.name)}</b><small>${done ? `<span class="good">${self.NT.ICONS ? self.NT.ICONS.span('done') : '✓'} ${fmtNum(own)} / ${fmtNum(t.qty || 1)} in your inventory</span>` : `${own ? `you have ${fmtNum(own)} · ` : ''}still to get <b>${fmtNum(need)}</b>${g ? ` · ${fmtNum(g)}g each` : ''}`}</small></span></a>
        <span class="trk-q">${done ? '' : `<button data-trkq="-1" aria-label="One fewer">−</button><input type="number" min="0" value="${t.qty || 1}" data-trkset aria-label="How many of ${esc(t.name)}"><button data-trkq="1" aria-label="One more">+</button>`}<button data-trkdel class="x" aria-label="Remove ${esc(t.name)}" title="Remove from the list">×</button></span></div>`;
    };
    const isDone = (t) => (have[t.name] || 0) >= (t.qty || 1);
    const open = list.filter((t) => !isDone(t)), done = list.filter(isDone);
    for (const t of open) { total += Math.max(0, (t.qty || 1) - (have[t.name] || 0)) * (goldOf(t.price) || 0); h += row(t, false); }
    if (list.length && !open.length) h += `<div class="empty">Everything on your list is in your inventory.</div>`;
    if (open.length) h += `<div class="trk-tot"><span>Still to buy: <b>${fmtNum(total)}g</b></span>${gold != null ? `<span>${fmtNum(gold)}g on hand</span>` : ''}</div>`;
    if (trkUndo && Date.now() - trkUndo.at < 10000) h += `<div class="trk-undo" role="status">Cleared ${trkUndo.n} obtained item${trkUndo.n === 1 ? '' : 's'}<button type="button" data-trkundo>Undo</button></div>`;
    if (done.length) h += `<h6 class="trk-dh"><span>Obtained (done) · ${done.length}</span><button type="button" class="fold-b" data-trkclear title="Take everything obtained off the list">Clear</button></h6>${done.map((t) => row(t, true)).join('')}`;
    // materials for everything still to get
    self.NT.items.setTracked(Object.fromEntries(Object.entries(T).filter(([, t]) => !isDone(t))));
    const farm = self.NT.items.farmList({ have, skills: load(KEYS.skills)?.skills, level: snap?.level }).filter((m) => m.miss > 0);
    self.NT.items.setTracked(T);
    if (farm.length) h += `<h6><span>Materials to get</span></h6><ul class="trk-m">${farm.map((m) => `<li>${ic('item', m.name)}<span><b>${fmtNum(m.miss)}× ${esc(m.name)}</b>${m.have ? ` <span class="sub">(have ${fmtNum(m.have)})</span>` : ''}<small>${esc(m.src?.text || 'Marketplace')}${m.canGather === false ? ' – skill too low for now' : ''}</small></span></li>`).join('')}</ul>`;
    // add anything the shops sell
    const names = catalogItems().map((x) => x.name).sort();
    h += `<div class="trk-add"><input list="nt-trk-names" placeholder="Add an item from the shops…" data-trkname aria-label="Item to track"><input type="number" min="1" value="1" data-trkn aria-label="How many"><button data-trkadd>Add</button>
      <datalist id="nt-trk-names">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>${names.length ? '' : '<div class="sub">Open the shops once so NullTools knows what they sell.</div>'}`;
    return h + `</section><div class="row-btns" style="margin-top:8px"><button data-act="tracked">Open in the Items hub</button></div>`;
  }

  /* =====================================================================
   *  🎒 Inventory & travel pack tab – uses the Inventory page's own forms
   * =================================================================== */
  const PACK_PER_SLOT = { consumable: 10, weapon: 1, armor: 1, armour: 1 };   // wiki: 10 consumables, 25 others, 1 gear per slot
  let bag = null, bagBusy = false, bagMsg = '', bagSel = {};
  function parseBag(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const formOf = (f) => {
      const fields = {}; f.querySelectorAll('input[type=hidden]').forEach((i) => (fields[i.name] = i.value));
      const q = f.querySelector('input[name=qty],input[name=times]');
      return { fields, qtyName: q?.name || null, max: q ? +q.max || null : null, def: q ? +q.value || 1 : null };
    };
    const rows = [...d.querySelectorAll('main .item-row')].map((r) => {
      const forms = {}; r.querySelectorAll('form').forEach((f) => { const a = f.querySelector('input[name=action]')?.value; if (a && !forms[a]) forms[a] = formOf(f); });
      const qty = +(r.querySelector('.item-info > .muted')?.textContent.match(/[\d,]+/)?.[0] || '1').replace(/,/g, '');
      return { id: (r.id || '').replace('item-', ''), type: r.dataset.type || '', name: r.querySelector('b')?.textContent.trim() || '', qty,
               icon: r.dataset.suggestIcon || null, desc: (r.querySelector('.item-info .small')?.textContent || '').trim().split('\n')[0],
               equipped: r.classList.contains('equipped'), tags: [...r.querySelectorAll('.tag')].map((t) => t.textContent.trim()), forms };
    }).filter((r) => r.id);
    const card = d.querySelector('.pack-card');
    const headTxt = card?.querySelector('.pack-head')?.textContent.replace(/\s+/g, ' ') || '';
    const sl = headTxt.match(/(\d+)\s*\/\s*(\d+)\s*slots/);
    const packed = [];
    card?.querySelectorAll('form').forEach((f) => {
      const a = f.querySelector('input[name=action]')?.value, id = f.querySelector('input[name=item]')?.value;
      if (!a || !id) return;
      let p = packed.find((x) => x.id === id);
      if (!p) {
        const box = f.closest('li,tr,.pack-item,.nowrap,div') || f.parentElement;
        const c = box.cloneNode(true); c.querySelectorAll('form,button').forEach((x) => x.remove());
        const name = (c.textContent || '').replace(/\s+/g, ' ').trim();
        p = { id, name: rows.find((r) => r.id === id)?.name || name, text: name, forms: {}, pinnedOnly: !!f.closest('.pack-pinned-out') };
        packed.push(p);
      }
      p.forms[a] = formOf(f);
    });
    const flash = [...d.querySelectorAll('.flash, .alert, .notice, [role=alert], .toast')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
    if (sl) save('nt_pack', { used: +sl[1], slots: +sl[2], at: Date.now() });
    return { at: Date.now(), csrf: d.querySelector('input[name=_csrf]')?.value || '', used: sl ? +sl[1] : null, slots: sl ? +sl[2] : null,
             mode: (headTxt.match(/slots\s*(.*?)(?:·|$)/) || [])[1]?.trim() || '', rows, packed, flash, empty: /Empty\./.test(card?.textContent || '') };
  }
  async function loadBag(force) {
    if (bagBusy || (!force && bag && Date.now() - bag.at < 30000)) return;
    bagBusy = true;
    try {
      const html = await fetch('/inventory', { credentials: 'same-origin' }).then((r) => r.text());
      if (/data-bar="/.test(html)) { bag = parseBag(html); const items = parseInventory(html); if (items.length) save(KEYS.inventory, { at: Date.now(), items }); }
    } catch (e) { bagMsg = 'Could not read your inventory: ' + e.message; }
    bagBusy = false; redraw(true);
  }
  async function bagPost(form, qty) {
    const body = new URLSearchParams(form.fields);
    if (!body.get('_csrf') && bag?.csrf) body.set('_csrf', bag.csrf);
    if (form.qtyName && qty != null) body.set(form.qtyName, String(qty));
    const r = await fetch('/inventory', { method: 'POST', body, credentials: 'same-origin' });
    const html = await r.text();
    if (/data-bar="/.test(html) && /pack-card|item-row/.test(html)) { bag = parseBag(html); const items = parseInventory(html); if (items.length) save(KEYS.inventory, { at: Date.now(), items }); }
    return bag?.flash || (r.ok ? 'Done' : 'HTTP ' + r.status);
  }
  async function bagAction(list) {   // list: [{ id, action, qty }]
    if (bagBusy) return;
    bagBusy = true; bagMsg = '…'; redraw(true);
    const out = [];
    try {
      for (const a of list) {
        const src = a.action === 'unpack' || a.action === 'unpin' || a.action === 'pin' ? (bag.packed.find((p) => p.id === a.id)?.forms[a.action] || bag.rows.find((r) => r.id === a.id)?.forms[a.action]) : bag.rows.find((r) => r.id === a.id)?.forms[a.action];
        if (!src) { out.push(`${a.action} not available for ${a.name || a.id}`); continue; }
        const res = await bagPost(src, a.qty);
        out.push(res);
      }
    } catch (e) { out.push('Failed: ' + e.message); }
    bagMsg = [...new Set(out)].join(' · ').slice(0, 300); bagBusy = false; bagSel = {};
    redraw(true);
    if (/^\/inventory/.test(path)) setTimeout(() => location.reload(), 600);
  }
  function slotsFor(type, qty) { const per = PACK_PER_SLOT[type] || 25; return Math.ceil(qty / per); }
  // small "in tracking list" mark for the window's own lists
  const wTrk = (name) => { const q = self.NT.items.trackedQty(load(KEYS.tracked, {}), name); return q ? ` <span class="wtrk" title="On your tracking list${q > 1 ? ' (×' + q + ')' : ''}">${self.NT.ICONS ? self.NT.ICONS.span('xp') : '★'}${q > 1 ? '×' + q : ''}</span>` : ''; };
  function renderBagTab() {
    if (!bag) { loadBag(false); return '<div class="empty">Reading your inventory…</div>'; }
    if (Date.now() - bag.at > 60000) loadBag(false);
    const loadout = load('nt_loadout', {});
    const cons = bag.rows.filter((r) => r.type === 'consumable');
    const tools = bag.rows.filter((r) => r.type === 'tool');
    const gear = bag.rows.filter((r) => r.type === 'weapon' || r.type === 'armor' || r.type === 'armour');
    const btn = (id, action, label, extra = '') => `<button data-bag="${esc(action)}" data-id="${esc(id)}" ${extra}${bagBusy ? ' disabled' : ''}>${label}</button>`;
    const pct = bag.slots ? Math.min(100, (bag.used / bag.slots) * 100) : 0;
    let h = `<h6>Travel pack <span class="sub">${bag.used ?? '?'} / ${bag.slots ?? '?'} slots${bag.mode ? ' · ' + esc(bag.mode) : ''}</span></h6><div class="mini big"><div style="width:${pct}%"></div></div>`;
    const inPack = bag.packed.filter((p) => !p.pinnedOnly);
    h += inPack.length ? inPack.map((p) => `<div class="kv"><span${self.NT.itemTip.attr(p.name, p.id)}>${ic('item', p.name, FALLBACK.item)}${esc(p.text || p.name)}</span><span class="row-btns">${p.forms.unpack ? btn(p.id, 'unpack', 'Unpack', p.forms.unpack.max ? `data-max="${p.forms.unpack.max}"` : '') : ''}${p.forms.pin ? btn(p.id, 'pin', '📍 Pin') : ''}${p.forms.unpin ? btn(p.id, 'unpin', 'Unpin') : ''}</span></div>`).join('')
      : '<div class="empty">Empty – outside Nullvald you only have what\'s in here.</div>';
    const pinnedOut = bag.packed.filter((p) => p.pinnedOnly);
    if (pinnedOut.length) h += `<div class="sub" style="margin-top:4px">📍 Pinned (packed again on your next trip): ${pinnedOut.map((p) => `${esc(p.name)} ${p.forms.unpin ? `<span class="row-btns" style="display:inline-flex">${btn(p.id, 'unpin', 'Unpin')}</span>` : ''}`).join(' ')}</div>`;
    if (bagMsg) h += `<div class="note">${esc(bagMsg)}</div>`;

    // consumables with a quantity picker → pack selected / loadout
    let selSlots = 0;
    h += `<h6>Consumables</h6>`;
    h += cons.length ? cons.map((r) => {
      const want = bagSel[r.id] ?? loadout[r.id] ?? 0;
      if (want > 0) selSlots += slotsFor(r.type, want);
      const max = r.forms.pack?.max || r.qty;
      return `<div class="kv bag"><span>${ic('item', r.name, r.icon || FALLBACK.potion)}<span><b class="nm"${self.NT.itemTip.attr(r.name, r.id)} tabindex="0">${esc(r.name)}</b> <span class="sub">×${r.qty}</span>${wTrk(r.name)}<br><span class="sub">${esc(self.NT.items.shortEffect({ desc: r.desc }) || r.desc.slice(0, 40))}</span></span></span>
        <span class="row-btns">${r.forms.use ? btn(r.id, 'use', 'Use') : ''}${r.forms.pack ? `<span class="pkg" title="How many to put in your travel pack (10 per slot)"><span class="pkl">to pack</span><input type="number" class="q" min="0" max="${max}" value="${want}" data-sel="${esc(r.id)}" aria-label="How many ${esc(r.name)} to pack">${btn(r.id, 'pack', 'Pack')}</span>` : ''}</span></div>`;
    }).join('') : '<div class="empty">No consumables.</div>';
    if (cons.some((r) => r.forms.pack)) {
      const free = bag.slots != null ? bag.slots - (bag.used || 0) : null;
      h += `<div class="row-btns" style="margin-top:6px">${btn('', 'packsel', `🎒 Pack selected (${selSlots} slot${selSlots === 1 ? '' : 's'})`)}<button data-bag="saveload" ${bagBusy ? 'disabled' : ''}>💾 Save as loadout</button>${Object.keys(loadout).length ? `<button data-bag="clearload">Clear loadout</button>` : ''}</div>
        ${free != null && selSlots > free ? `<div class="note warn">That needs ${selSlots} slots but only ${free} are free.</div>` : ''}`;
    }
    h += `<h6>Tools</h6>` + (tools.length ? tools.map((r) => `<div class="kv"><span>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${wTrk(r.name)}</span><span class="row-btns">${r.forms.pack ? btn(r.id, 'pack', 'Pack') : `<span class="sub">${esc(r.tags.join(' · '))}</span>`}</span></div>`).join('') : '<div class="empty">No tools.</div>');
    h += `<h6>Weapons &amp; armour</h6>` + (gear.length ? gear.map((r) => `<div class="kv"><span>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${wTrk(r.name)}${r.equipped ? ' <span class="good sub">equipped</span>' : ''}</span><span class="row-btns">${r.forms.equip ? btn(r.id, 'equip', 'Equip') : ''}${r.forms.unequip ? btn(r.id, 'unequip', 'Unequip', 'data-confirm="1"') : ''}${r.forms.pack ? btn(r.id, 'pack', 'Pack') : ''}</span></div>`).join('') : '<div class="empty">No weapons or armour.</div>');
    return h + `<div class="note">Pack before you leave town – you can't reach storage from the road. A slot holds 10 consumables, 25 other items or 1 weapon/armour piece; worn gear takes no slot. Back in Nullvald everything is unpacked except what you pin.</div>
      <div class="row-btns" style="margin-top:6px"><button data-bag="refresh">↻ Refresh</button><a class="lnk sub" href="${abs('inventory')}" style="margin-left:auto">Open Inventory ↗</a></div>`;
  }
  function bagClick(t) {
    const act = t.dataset.bag, id = t.dataset.id;
    const row = bag?.rows.find((r) => r.id === id);
    if (act === 'refresh') return loadBag(true);
    if (act === 'saveload') { const l = {}; for (const [k, v] of Object.entries(currentSel())) if (v > 0) l[k] = v; save('nt_loadout', l); bagMsg = Object.keys(l).length ? 'Loadout saved – it is pre-filled next time.' : 'Loadout cleared.'; return redraw(true); }
    if (act === 'clearload') { save('nt_loadout', {}); bagSel = {}; bagMsg = 'Loadout cleared.'; return redraw(true); }
    if (act === 'packsel') {
      const list = Object.entries(currentSel()).filter(([, v]) => v > 0).map(([k, v]) => ({ id: k, action: 'pack', qty: v, name: bag.rows.find((r) => r.id === k)?.name }));
      if (!list.length) { bagMsg = 'Pick how many of each to pack first.'; return redraw(true); }
      return bagAction(list);
    }
    if (act === 'unequip' && !confirm(`Unequip ${row?.name}? You'll fight without it until you equip it again.`)) return;
    if (act === 'pack') { const q = +(body.querySelector(`input[data-sel="${id}"]`)?.value || 0) || row?.forms.pack?.def || 1; return bagAction([{ id, action: 'pack', qty: q, name: row?.name }]); }
    if (act === 'use') return bagAction([{ id, action: 'use', qty: 1, name: row?.name }]);
    const p = bag?.packed.find((x) => x.id === id);
    return bagAction([{ id, action: act, qty: act === 'unpack' ? (p?.forms.unpack?.max || null) : null, name: p?.name || row?.name }]);
  }
  function currentSel() {
    const out = {};
    body.querySelectorAll('input[data-sel]').forEach((i) => (out[i.dataset.sel] = Math.max(0, Math.min(+i.max || 9999, +i.value || 0))));
    return out;
  }
  const TABS = [['meters', '⏱', 'Overview'], ['planner', '🧭', 'Planner'], ['bag', '🎒', 'Inventory'], ['track', '⭐', 'Tracker'], ['missions', '📋', 'Missions'], ['items', '📦', 'Items'], ['deeds', '🏅', 'Deeds'], ['loot', '📜', 'Loot']];
  function renderDeedsTab() {
    const groups = deedGroups();
    if (!groups) return '<div class="empty">Open the Deeds page once (or wait for the hourly check) so NullTools can read your deeds.</div>';
    return self.NT.deeds.renderGroups(groups, { only: ['close', 'quick', 'suited', 'stretch'], limit: { close: 6, quick: 5, suited: 6, stretch: 3 },
      link: (id) => abs('deeds#deed-' + id), icon: abs, compact: true }) +
      `<div class="note">Full planner with every deed on the <a class="lnk" href="${abs('deeds')}">Deeds page</a>.</div>`;
  }
  const CSS = `
  *{box-sizing:border-box}
  .w{position:fixed;width:300px;max-height:78vh;display:flex;flex-direction:column;background:linear-gradient(#2c231b,#221a14);
    border:1px solid #7a5f36;border-radius:10px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.6);user-select:none}
  .t{display:flex;align-items:center;gap:6px;padding:8px 10px;cursor:move;border-bottom:1px solid #4a3a25;background:rgba(0,0,0,.18);border-radius:10px 10px 0 0}
  .t b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:15px}
  .ib{background:none;border:1px solid #5a4629;color:#cdb991;border-radius:5px;width:22px;height:22px;padding:0;cursor:pointer;font-size:14px;line-height:18px}
  .ib:hover{border-color:#d9a441;color:#f0d08a}
  .tabs{display:flex;border-bottom:1px solid #3d3020}
  .tabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#9c8b6c;padding:6px 0;cursor:pointer;font:inherit;font-size:14px;white-space:nowrap}
  .tabs button .tl{display:none;font-size:12.5px}
  .tabs button.on{color:#f0d08a;border-bottom-color:#d9a441;flex:2.2}
  .tabs button.on .tl{display:inline}
  .b{padding:10px 12px 12px;overflow:auto;user-select:text}
  .w.min .tabs,.w.min .b{display:none}
  h6{margin:14px 0 6px;font-family:Inter,system-ui,sans-serif;font-weight:650;font-size:14px;letter-spacing:0;color:#e9dcc4;border-bottom:1px solid #3d3020;padding:0 0 3px 8px;position:relative}
  h6::before{content:"";position:absolute;left:0;top:2px;bottom:5px;width:3px;border-radius:2px;background:var(--cc,#d6aa55)}
  h6:first-child{margin-top:0}
  .tbl{width:100%;border-collapse:collapse;font-size:12.5px}
  .tbl th{text-align:left;color:#9c8b6c;font-weight:600;font-size:11px;padding:2px 3px}
  .tbl td{padding:4px 3px;border-top:1px dotted #3a2e20;vertical-align:top}
  .tbl tr.salve td{color:#b9a888}
  .sub{font-size:11px;color:#9c8b6c}
  .mini{height:4px;background:#1a140f;border-radius:3px;margin-top:3px;overflow:hidden}
  .mini.big{height:7px;margin:6px 0}
  .mini div{height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .warnrow td{background:rgba(224,160,58,.08)}
  .kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;border-bottom:1px dotted #3a2e20}
  .kv span{color:#c9b894}
  .note{margin-top:8px;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.25);font-size:12.5px;color:#b9a888}
  .empty{color:#7d6f58;font-style:italic;padding:4px 0}
  .warn{color:#e0a03a}.bad{color:#e07560}.good{color:#8fd16f}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
  .stat{background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px}
  .stat i{display:block;font-style:normal;font-size:11px;color:#9c8b6c}
  .stat b{font-size:14px;display:inline-flex;align-items:center}
  details.mon{border-bottom:1px dotted #3a2e20;padding:3px 0}
  details.mon summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer}
  details.mon summary span:last-child{color:#e3c17a;font-size:12.5px}
  details.mon .kv{padding-left:10px;font-size:12.5px}
  .row-btns{display:flex;gap:5px;flex-wrap:wrap}
  button.x{background:none;border:0;color:#9c8b6c;cursor:pointer}
  .row-btns button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 8px;cursor:pointer;font:inherit;font-size:12.5px}
  .row-btns button:disabled{opacity:.5}
  select{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  img.ic{width:16px;height:16px;flex:none;object-fit:contain;image-rendering:pixelated;margin-right:5px}
  img.ic.mon{width:22px;height:22px}
  a.lnk{display:inline-flex;align-items:center;color:#e9dcc4;text-decoration:none}
  a.lnk:hover{color:#f0d08a;text-decoration:underline;text-underline-offset:2px}
  a.wk{text-decoration:none;font-size:11px;opacity:.6} a.wk:hover{opacity:1}
  .loot{display:flex;flex-wrap:wrap;gap:5px}
  .chip{display:inline-flex;align-items:center;gap:3px;background:rgba(0,0,0,.25);border:1px solid #3d3020;border-radius:12px;padding:2px 8px 2px 5px;font-size:12.5px;color:#e9dcc4;text-decoration:none}
  .chip:hover{border-color:#d9a441} .chip b{color:#e3c17a}
  ${self.NT.deeds.DL_CSS.replace(/\n/g, ' ')}
  ${self.NT.missions.MS_CSS.replace(/\n/g, ' ')}
  .ms-head{gap:4px} .ms-rank{min-width:100%} .ms-row{padding:4px 2px} .ms-stat{padding:3px 2px;min-width:0} .ms-stat b{font-size:12.5px} .ms-stat small{font-size:11px} .ms-tips{font-size:11px}
  .dl-row{padding:4px 2px} .dl-ic{width:20px;height:20px}
  a.pl{display:flex;gap:9px;align-items:flex-start;padding:7px 6px;margin:0 -4px;border-radius:8px;border-bottom:1px solid #3d3020;color:#e9dcc4;text-decoration:none}
  a.pl:last-of-type{border-bottom:0}
  .pls h6{display:flex;align-items:baseline;gap:6px} .pls h6 .sub{font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:11px;color:#9c8b6c}
  .plh{display:flex;justify-content:flex-end;margin:-2px 0 4px} .seg.sm button{font-size:11px;padding:2px 8px;flex:none}
  table.mt{width:100%;border-collapse:collapse;font-size:12.5px} table.mt th{font-weight:500;font-size:11px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.mt th:first-child{text-align:left} table.mt td{padding:4px;border-bottom:1px solid #3d3020;text-align:right;font-variant-numeric:tabular-nums;color:#c9b894;white-space:nowrap}
  table.mt td:first-child{text-align:left;white-space:normal} table.mt td a{display:flex;align-items:center;gap:6px;color:#e9dcc4;text-decoration:none} table.mt td a:hover b{color:#f0d08a}
  table.mt td a img.ic{width:22px;height:22px} table.mt td.k{color:#e9dcc4;font-weight:700} table.mt tr.risky td{opacity:.75}
  td.good{color:#8fd16f} td.bad{color:#e07560}
  .bdg{display:inline-block;margin-left:5px;font-size:11px;font-weight:600;padding:0 5px;border-radius:8px;vertical-align:1px;white-space:nowrap}
  .bdg.g{color:var(--cmon);background:color-mix(in srgb,var(--cmon) 14%,transparent)} .bdg.x{color:var(--cupg);background:color-mix(in srgb,var(--cupg) 14%,transparent)}
  .bdg.m{color:var(--cmis);background:color-mix(in srgb,var(--cmis) 14%,transparent)} .bdg.t{color:var(--cdeed);background:color-mix(in srgb,var(--cdeed) 14%,transparent)}
  .mtn{margin:4px 0 6px}
  .tp-st{display:flex;gap:5px;flex-wrap:wrap;margin:2px 0 6px} .tp-st span{font-size:11px;color:#b9a888;background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:10px;padding:1px 7px}
  .tp-st b{color:#e9dcc4;font-weight:600}
  .tp-v{border-left:3px solid var(--cc);background:color-mix(in srgb,var(--cc) 9%,transparent);border-radius:0 7px 7px 0;padding:6px 8px;font-size:12.5px;line-height:1.4;color:#e9dcc4;margin-bottom:6px}
  .tp-v b{color:var(--cc)} .tp-v.no{--cc:var(--dim)} .tp-v small{display:block;color:#b9a888;font-size:11px;margin-top:2px}
  table.tpo{width:100%;border-collapse:collapse;font-size:12.5px;margin:2px 0 6px} table.tpo th{font-weight:500;font-size:11px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.tpo th:first-child,table.tpo td:first-child,table.tpo th:nth-child(2){text-align:left} table.tpo td{padding:3px 4px;border-bottom:1px solid #3d3020;text-align:right;color:#c9b894;font-variant-numeric:tabular-nums}
  table.tpo tr.best td{color:#e9dcc4;font-weight:600} table.tpo tr.best td:first-child::before{content:"★ ";color:var(--cc)} table.tpo td.sw{font-size:11px;color:#b9a888;font-weight:400;text-align:left;white-space:normal}
  .pls h6{justify-content:space-between;align-items:center} .pls h6>span:first-child{display:flex;align-items:baseline;gap:6px}
  .nfo{position:relative;display:inline-flex;font-family:Inter,system-ui,sans-serif;font-variant:normal}
  .nfo-b{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:transparent;color:#9c8b6c;cursor:pointer}
  .nfo-b .ni{width:16px;height:16px} .nfo-b:hover,.nfo.open .nfo-b{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .nfo-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .nfo-pop{display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:6;width:262px;max-width:calc(100vw - 40px);background:#1e1712;border:1px solid color-mix(in srgb,var(--cc) 45%,#3d3020);border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgba(0,0,0,.55);font-size:12.5px;line-height:1.5;color:#c9b894;text-align:left;font-weight:400;white-space:normal}
  .nfo:hover .nfo-pop,.nfo:focus-within .nfo-pop,.nfo.open .nfo-pop{display:block}
  .nfo-pop{max-height:70vh;overflow:auto} ul.why-s,ul.why-k{list-style:none;margin:4px 0 0;padding:0} ul.why-s li{margin:2px 0} ul.why-s b{color:#e9dcc4}
  ul.why-k li{padding:4px 0;border-top:1px solid #3d3020} ul.why-k li span{display:block;font-size:11px;color:#9c8b6c} ul.why-k li b{color:#e9dcc4;font-weight:600} ul.why-k li small{display:block;font-size:11px;color:#b9a888}
  ul.why-k li.chosen span{color:var(--cc);font-weight:600}
    .nfo-pop>b{display:block;font-size:12.5px;color:#e9dcc4;margin-bottom:4px} .nfo-pop p{margin:6px 0 0} .nfo-pop ol{margin:4px 0 0;padding-left:17px} .nfo-pop li{margin:2px 0} .nfo-pop a{color:#e3c17a}
  .tp-p{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;font-size:12.5px;margin:0 0 6px} .tp-p span{color:#9c8b6c;font-size:11px} .tp-p b{color:#e9dcc4} .tp-p small{flex-basis:100%;color:#b9a888;font-size:11px}
  ul.tpl{list-style:none;margin:4px 0 0;padding:0} ul.tpl li{padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px;color:#e9dcc4} ul.tpl li span{color:#9c8b6c}
  ul.tpl li small{display:block;font-size:11px;color:#b9a888} ul.tpl li.best b::before{content:"★ ";color:var(--cc)}
  details.tpd{margin:2px 0 4px} details.tpd summary{cursor:pointer;font-size:12.5px;color:#c9b894}
  .h6b{display:inline-flex;align-items:center;gap:2px}
  .fold-b{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border:0;border-radius:11px;background:transparent;color:#9c8b6c;cursor:pointer;font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:11px}
  .fold-b .ni{width:16px;height:16px} .fold-b:hover{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .fold-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .pls.folded h6{margin-bottom:2px} .pls-sum{font-size:12.5px;color:#b9a888;padding:0 0 6px;cursor:pointer;line-height:1.4} .pls-sum b{color:var(--cc)} .pls-sum:hover{color:#e9dcc4}
  .wtrk{display:inline-flex;align-items:center;gap:2px;margin-left:4px;font-size:11px;font-weight:600;color:#f0d08a;vertical-align:1px} .wtrk .ni{width:12px;height:12px}
  details.hj-det{margin:8px 0 2px;border-top:1px solid #3d3020;padding-top:6px} details.hj-det>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;margin-bottom:6px}
  details.hj-det>summary::-webkit-details-marker{display:none} details.hj-det>summary::before{content:"▸";color:var(--cc);font-size:11px} details.hj-det[open]>summary::before{content:"▾"}
  .hj-lbl{font-weight:650;color:#e9dcc4} .hj-s{font-size:11px;color:#b9a888;flex-basis:100%;padding-left:14px} details.hj-det[open] .hj-s{display:none}
  .nfo-pop hr{border:0;border-top:1px solid #3d3020;margin:10px 0}
  .hj-trk{grid-column:1/-1;justify-self:start;display:inline-flex;align-items:center;gap:5px;margin-top:5px;background:#2a2017;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 9px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-trk .ni{width:14px;height:14px} .hj-trk:hover{border-color:var(--cc);color:#f0d08a} .hj-trk.on{border-color:var(--cc);color:var(--cc);background:color-mix(in srgb,var(--cc) 12%,transparent)}
  .hj-trk:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .trk{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #3d3020} .trk-n{flex:1;display:flex;gap:8px;align-items:center;min-width:0;color:#e9dcc4;text-decoration:none}
  .trk-n img.ic{width:26px;height:26px} .trk-n>span{display:flex;flex-direction:column;min-width:0} .trk-n b{font-size:12.5px} .trk-n small{font-size:11px;color:#b9a888} .trk-n small b{color:#e9dcc4;font-size:11px} .trk-n:hover>span>b{color:#f0d08a}
  .trk-q{display:flex;align-items:center;gap:2px} .trk-q button{width:22px;height:22px;padding:0;background:#2a2017;border:1px solid #4a3a25;color:#e3c17a;border-radius:5px;cursor:pointer;font:inherit;font-size:14px;line-height:1}
  .trk-q button:hover{border-color:#d9a441} .trk-q button.x{margin-left:3px;color:#9c8b6c} .trk-q button.x:hover{color:#e07560;border-color:#e07560}
  .trk-q input{width:42px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px;text-align:center}
  ul.trk-m{list-style:none;margin:0;padding:0} ul.trk-m li{display:flex;gap:8px;align-items:flex-start;padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px} ul.trk-m li img.ic{width:20px;height:20px}
  ul.trk-m li>span{display:flex;flex-direction:column} ul.trk-m b{color:#e9dcc4;font-weight:600} ul.trk-m small{font-size:11px;color:#b9a888}
  .trk.done .trk-n{opacity:.8} .trk.done .trk-n small .good{display:inline-flex;align-items:center;gap:3px} .trk.done .ni{width:12px;height:12px}
  h6.trk-dh{justify-content:space-between;align-items:center;--cc:var(--good)} h6.trk-dh .fold-b{font-size:11px}
  .ic-x{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:6px;background:rgba(0,0,0,.25);color:#9c8b6c;vertical-align:middle;margin-right:4px} .ic-x .ni{width:14px;height:14px}
  .w.light .seg button.on,.w.light .packs .pk.on,.w.light .themes .th.on{box-shadow:inset 0 0 0 2px var(--onbd)}
  .trk-undo{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#e9dcc4;background:rgba(0,0,0,.25);border:1px solid #4a3a25;border-radius:7px;padding:5px 8px;margin:6px 0}
  .trk-undo button{background:none;border:1px solid #d9a441;color:#f0d08a;border-radius:5px;padding:2px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .pill{display:inline-block;font-size:11px;font-weight:650;padding:2px 8px;border-radius:9px;border:1px solid color-mix(in srgb,var(--cc) 45%,transparent);color:var(--cc)}
  .pill.ok{color:#8fd16f;border-color:rgba(143,209,111,.5)} .pill.buy{color:#f0d08a;border-color:#8a6a2a;background:#3a2c1c}
  .trk-tot{display:flex;justify-content:space-between;font-size:12.5px;color:#b9a888;padding:6px 0} .trk-tot b{color:#e9dcc4}
  .trk-add{display:flex;gap:4px;margin-top:8px} .trk-add input{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 6px;font:inherit;font-size:12.5px;min-width:0}
  .trk-add input[data-trkname]{flex:1} .trk-add input[data-trkn]{width:46px} .trk-add button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-kit{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:baseline;border-left:3px solid var(--cc);background:color-mix(in srgb,var(--cc) 9%,transparent);border-radius:0 8px 8px 0;padding:7px 9px;margin-bottom:6px}
  .hj-k{font-size:12.5px;color:#e9dcc4;line-height:1.35;grid-column:1/-1} .hj-gain{display:flex;align-items:baseline;gap:6px;grid-column:1/-1} .hj-gain b{font-size:18px;color:var(--cc);font-variant-numeric:tabular-nums} .hj-gain span{font-size:11px;color:#b9a888}
  .hj-kit small{grid-column:1/-1;font-size:11px;color:#b9a888}
  .hj-gold{display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;font-size:12.5px;color:#b9a888;margin:0 0 6px} .hj-gold b{color:#e9dcc4} .hj-gold .nt-pb{flex:1;min-width:70px;margin:0}
  ul.hj-alt{list-style:none;margin:0;padding:0} ul.hj-alt li{padding:4px 0;border-top:1px solid #3d3020;font-size:12.5px} ul.hj-alt li span{display:block;font-size:11px;color:#9c8b6c} ul.hj-alt li b{color:#e9dcc4;font-weight:600} ul.hj-alt li small{display:block;font-size:11px;color:#b9a888}
  .tp-n{font-size:11px;color:#9c8b6c;margin:2px 0 4px;line-height:1.4} .tp-n a{color:#e3c17a} .tp-n b{color:#e9dcc4}
  .ct{padding:7px 0;border-bottom:1px solid #3d3020} .ct:last-of-type{border-bottom:0}
  .ct-h{display:flex;gap:9px;align-items:flex-start;color:#e9dcc4;text-decoration:none} .ct-h:hover b.nt-tt{color:#f0d08a}
  .ct-h img.ic{width:28px;height:28px;flex:none;border-radius:6px;background:color-mix(in srgb,var(--cc) 12%,transparent)} .ct-h .pm{flex:1;display:flex;flex-direction:column;min-width:0}
  .ct-h b.nt-tt{font-size:14px} .ct-h small{font-size:12.5px} .ct-st{font-size:12.5px;color:var(--cc);white-space:nowrap} .ct-st .good{color:#8fd16f}
  .ct .nt-pb{margin-left:37px;max-width:none}
  .ct ul{list-style:none;margin:3px 0 0 37px;padding:0;font-size:12.5px} .ct li{padding:1px 0} .ct li a{color:#b9a888;text-decoration:none} .ct li a:hover span{color:#e9dcc4}
  .ct li b{color:#e9dcc4;font-weight:600} .ct li.blk b{color:#e0a03a}
  a.pl:hover{background:color-mix(in srgb,var(--cc) 8%,transparent)} a.pl:focus-visible{outline:2px solid var(--cc);outline-offset:-2px}
  a.pl .pm{display:flex;flex-direction:column;gap:1px;min-width:0;padding-top:1px}
  a.pl b.nt-tt{font-size:14px;line-height:1.3} a.pl small{font-size:12.5px;line-height:1.35}
  ${self.NT.planner.CAT_CSS.replace(/\n/g, ' ')}
  .stat .sub{font-size:11px}
  a.pl.top{border:1px solid #8a6a2a;border-radius:8px;background:linear-gradient(90deg,rgba(217,164,65,.14),rgba(0,0,0,.2));padding:7px 8px;margin-bottom:10px}
  a.pl .up{font-size:11px;font-weight:600;color:#d6aa55}
  .kv.bag{align-items:flex-start} .kv.bag > span:first-child{display:flex;align-items:flex-start} .kv .nm{color:#e9dcc4;font-weight:500}
  .w.wide{width:350px} .kv.bag .row-btns{flex-wrap:nowrap}
  .kv.bag{flex-wrap:wrap;row-gap:4px} .kv.bag>span:first-child{flex:1 1 100%} .kv.bag>.row-btns{margin-left:auto}
  .pkg{display:inline-flex;align-items:center;border:1px solid #5e4a2c;border-radius:6px;overflow:hidden;background:#1a140f} .pkg .pkl{font-size:11px;color:#9c8b6c;padding:0 4px 0 6px;white-space:nowrap}
  .pkg input.q{border:0;border-left:1px solid #3d3020;border-radius:0;width:40px;text-align:center} .pkg button{border:0 !important;border-left:1px solid #5e4a2c !important;border-radius:0 !important}
  input.q{width:44px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  .row-btns button{white-space:nowrap}
  /* v0.12 window chrome */
  .w{--line:#3d3020;transition:opacity .15s}
  .w:hover{opacity:1!important}
  .t .ctx{font-size:11px;color:#a8977a;display:flex;gap:6px;white-space:nowrap;overflow:hidden}
  .t .ctx .c{padding:0 5px;border-radius:8px;background:rgba(0,0,0,.3)} .t .ctx .c.full{color:#f0c060;box-shadow:inset 0 0 0 1px #8a6a2a}
  .w.min .t .ctx{font-size:12.5px}
  .tabs{overflow-x:auto;scrollbar-width:none;gap:1px;padding:0 4px} .tabs::-webkit-scrollbar{display:none}
  .tabs button{flex:none;display:flex;align-items:center;gap:4px;padding:7px 7px 6px;position:relative}
  .tabs button .tl{display:inline;font-size:12.5px}
  .tabs button.on{flex:none;color:#f0d08a}
  .w.narrow .tabs button:not(.on) .tl{display:none}
  .tabs .bd{font-size:9.5px;line-height:14px;min-width:14px;padding:0 4px;border-radius:7px;background:#c0392b;color:#fff;font-weight:700}
  .tabs button[data-tab="bag"] .bd{background:#4a3a25;color:#e3c17a}
  .tabs button[data-tab="planner"] .bd{background:#b8862b}
  .menu{position:absolute;top:38px;right:8px;left:8px;z-index:5;background:#1e1712;border:1px solid #7a5f36;border-radius:9px;padding:8px 10px 10px;box-shadow:0 10px 30px rgba(0,0,0,.6);max-height:calc(100% - 50px);overflow:auto;user-select:none}
  .menu .mh{font-family:Cinzel,Georgia,serif;font-variant:small-caps;color:#e3b65c;font-size:14px;margin:4px 0 4px;border-bottom:1px solid #3d3020}
  .menu .mpane>label{display:block;font-size:12px;font-weight:600;color:#b9a888;margin:8px 0 4px}
  .mtabs{display:flex;gap:4px;margin:0 0 6px;border-bottom:1px solid #3d3020} .mtabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#b9a888;padding:6px 0 7px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
  .mtabs button.on{color:#f0d08a;border-bottom-color:#d9a441} .mtabs button:focus-visible{outline:2px solid #d9a441;outline-offset:-2px}
  .seg button,.packs .pk,.themes .th,.mrow button{min-height:28px}
  .seg{display:flex;gap:3px} .seg button{flex:1;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:5px;padding:3px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .seg button.on,.packs .pk.on,.themes .th.on{background:color-mix(in srgb,#d9a441 24%,#2a2017);border-color:#d9a441;color:#f0d08a;font-weight:600;box-shadow:inset 0 0 0 1px #d9a441} .seg button:hover{border-color:#8a6a2a}
  .accents{display:grid;grid-template-columns:repeat(4,1fr);gap:4px} .accents .ac{display:flex;align-items:center;gap:6px;min-height:28px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:3px 7px;cursor:pointer;font:inherit;font-size:11px}
  .accents .ac i{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)} .accents .ac.on{border-color:#d9a441;color:#f0d08a;box-shadow:inset 0 0 0 1px #d9a441;font-weight:600} .accents .ac:hover{border-color:#8a6a2a}
  .seg.fonts{flex-wrap:wrap} .seg.fonts button{flex:1 1 30%}
  .themes{grid-template-columns:1fr 1fr}
  .packs{display:grid;grid-template-columns:1fr 1fr;gap:4px} .packs .pk:last-child:nth-child(odd){grid-column:1/-1} .packs .pk{display:flex;flex-direction:column;align-items:center;gap:4px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:6px 4px 5px;cursor:pointer;font:inherit;font-size:12.5px}
  .packs .pk:hover{border-color:#8a6a2a} .packs .pv{display:flex;gap:7px;color:#e9dcc4} .packs .pk.on .pv{color:#f0d08a} .packs .pv .ni{width:16px;height:16px}
  .packs .pk:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .menu .mpane>label.hk{text-transform:none;letter-spacing:0;font-size:12.5px;color:#e9dcc4;display:flex}
  .menu .mrow button.prim{background:#4a3818;border-color:#d9a441;color:#f0d08a;font-weight:600} .menu .mrow button.ghost{background:transparent}
  .tchk{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:12.5px} .tchk label{display:flex;align-items:center;gap:5px;cursor:pointer}
  .menu .hk{display:flex;align-items:center;gap:6px;font-size:12.5px;margin-top:8px;cursor:pointer}
  .mrow{display:flex;gap:5px;margin-top:9px} .mrow button{flex:1;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:4px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .menu .tip{font-size:11px;color:#7d6f58;margin-top:7px} .menu .tip a.cr{color:#9c8b6c;text-decoration:underline} .menu .tip a.cr:hover{color:#f0d08a}
  .grip{position:absolute;right:1px;bottom:1px;width:14px;height:14px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#7a5f36 50%,#7a5f36 58%,transparent 58%,transparent 70%,#7a5f36 70%,#7a5f36 78%,transparent 78%);border-bottom-right-radius:9px}
  .w.min .grip,.w.dock .grip{display:none}
  .w.dock{border-radius:0;max-height:none} .w.dock .t{border-radius:0;cursor:default} .w.dockl{border-left:0} .w.dockr{border-right:0}
  .w .b{flex:1;min-height:0}
  /* v0.13 – side rail + dashboard (Superdesign: glanceable dashboard + power-user sidebar) */
  .main{display:flex;flex:1;min-height:0}
  .tabs{flex-direction:column;flex:none;width:40px;overflow-y:auto;overflow-x:hidden;border-bottom:0;border-right:1px solid #3d3020;padding:4px 0;gap:2px;background:rgba(0,0,0,.14)}
  .tabs button{flex:none;width:100%;justify-content:center;padding:7px 0;border:0;border-left:3px solid transparent;border-bottom:0;border-radius:0;font-size:15px;position:relative}
  .tabs button:hover{background:rgba(217,164,65,.08)}
  .tabfly{position:absolute;z-index:8;transform:translateY(-50%);pointer-events:none;opacity:0;background:#1e1712;border:1px solid #7a5f36;color:#f0d08a;font-size:12.5px;font-weight:600;padding:3px 9px;border-radius:6px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.5);transition:opacity .12s}
  .tabfly.on{opacity:1} @media (prefers-reduced-motion:reduce){.tabfly{transition:none}}
  .tabs button.on{border-left-color:#d9a441;background:#4a3818;color:#f0d08a}
  .tabs .bd{position:absolute;top:1px;right:1px;font-size:8.5px;line-height:12px;min-width:12px;padding:0 3px}
  .col{flex:1;min-width:0;display:flex;flex-direction:column}
  .sect{padding:8px 12px 2px;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#d6aa55;font-size:14px}
  .w.min .main{display:none}
  .nextup{display:flex;gap:10px;align-items:flex-start;border:1px solid color-mix(in srgb,var(--cc) 55%,transparent);border-radius:9px;background:linear-gradient(135deg,color-mix(in srgb,var(--cc) 16%,transparent),rgba(0,0,0,.2));padding:9px 10px;margin-bottom:10px}
  .nextup .nt-ci{width:34px;height:34px;border-radius:9px} .nextup .nt-ci .ni{width:20px !important;height:20px !important} .nextup .pm{display:flex;flex-direction:column;gap:2px;min-width:0}
  .nextup .up{font-size:11px;font-weight:600;color:var(--cc)} .nextup b.nt-tt{font-size:14px}
  .nextup .pm>small.nt-why{font-size:12.5px;line-height:1.35}
  .nextup .go{align-self:flex-start;margin-top:6px;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 10px;font-size:12.5px;text-decoration:none}
  .nextup .go:hover{border-color:var(--cc);color:#f0d08a}
  .tiles{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}
  .tile{display:flex;flex-direction:column;gap:3px;padding:8px 9px;border:1px solid #4a3a25;border-radius:9px;background:rgba(0,0,0,.22);text-decoration:none;color:#e9dcc4;transition:border-color .15s}
  .tile:hover{border-color:#d9a441}
  .tile .tl1{font-size:12.5px;font-weight:600;color:#b9a888}
  .tile .big{font-size:21px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1;color:#f0d08a} .tile .big small{font-size:14px;color:#9c8b6c;font-weight:500}
  .tile .tb{height:6px;border-radius:4px;background:rgba(0,0,0,.4);overflow:hidden} .tile .tb i{display:block;height:100%;border-radius:4px;transition:width .4s}
  .tile.energy .tb i{background:linear-gradient(90deg,#3a8f3a,#6fcf5a)} .tile.courage .tb i{background:linear-gradient(90deg,#b25a1c,#f08a2a)}
  .tile.health .tb i{background:linear-gradient(90deg,#8e2a22,#d0473a)} .tile.focus .tb i{background:linear-gradient(90deg,#3d6fb5,#7fb0ff)}
  .tile .tl2{font-size:11px;color:#9c8b6c;font-weight:600;letter-spacing:.03em}
  .tile.full{border-color:#8a6a2a;box-shadow:0 0 0 1px rgba(224,160,58,.25),0 0 12px rgba(224,160,58,.12)} .tile.full .tl2{color:#e0a03a}
  .chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:9px}
  .chips .chip{font-size:12.5px;padding:3px 9px} .chips .chip.hot{border-color:#8a6a2a}
  .chip .cb{background:#c0392b;color:#fff;border-radius:7px;padding:0 5px;font-size:10px;font-weight:700;margin-left:2px}
  .trainline{display:block;padding:7px 10px;border-left:3px solid #d9a441;border-radius:6px;background:rgba(0,0,0,.22);font-size:12.5px;color:#c9b894;text-decoration:none}
  .trainline b{color:#e3b65c;font-weight:600} .trainline.warn{border-left-color:#e0a03a;color:#e0a03a}
  .themes{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .themes .th{display:flex;flex-direction:column;gap:4px;align-items:stretch;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:7px;padding:5px 6px;cursor:pointer;font:inherit;font-size:12.5px}
  .themes .sw{display:flex;height:12px;border-radius:3px;overflow:hidden} .themes .sw i{flex:1}
  .w.compact .b{padding:6px 9px 9px} .w.compact .kv{padding:1px 0} .w.compact h6{margin:8px 0 4px} .w.compact .tile{padding:5px 7px} .w.compact .tile .big{font-size:18px}
  .w.compact .nextup{padding:6px 8px} .w.compact .tabs button{padding:5px 0;font-size:14px} .w.compact .sect{padding:5px 9px 0}
  .w.sharp,.w.sharp *{border-radius:2px!important} .w.sharp .tabs .bd{border-radius:3px!important}
  .w.light{box-shadow:0 8px 28px rgba(0,0,0,.35)} .w.light .tile,.w.light .note,.w.light .stat,.w.light .trainline{background:rgba(255,255,255,.45)}
  .ni{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;flex:none;background:currentColor;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}.ni.nc{background:var(--m) center/contain no-repeat;-webkit-mask:none;mask:none}
  .ib:focus-visible,.tabs button:focus-visible,.seg button:focus-visible,.row-btns button:focus-visible,a:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .ib .ni{width:14px;height:14px;vertical-align:-2px} .tabs button .ni{width:19px;height:19px} .l .ni{width:22px;height:22px;vertical-align:-4px}
  .tile .tl1 .ni{width:14px;height:14px;vertical-align:-2px} .nextup .pi .ni{width:20px;height:20px} .chip .ni{width:14px;height:14px}
  .tile.energy .tl1 .ni:first-child{color:#6fcf5a} .tile.courage .tl1 .ni:first-child{color:#f08a2a} .tile.health .tl1 .ni:first-child{color:#d0473a} .tile.focus .tl1 .ni:first-child{color:#7fb0ff}
  .t .ctx .ni{width:12px;height:12px;vertical-align:-1px}
  .l{position:fixed;left:18px;bottom:18px;width:42px;height:42px;border-radius:50%;background:#2c231b;border:1px solid #d9a441;color:#e3b65c;font-size:19px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)}
  /* phones & tablets: the window becomes a bottom sheet, buttons get finger-sized, nothing needs dragging */
  .w.mob{left:0 !important;right:0 !important;top:auto !important;bottom:0 !important;width:100% !important;max-width:none;border-radius:16px 16px 0 0;border-bottom:0;
    padding-bottom:env(safe-area-inset-bottom);cursor:default;touch-action:pan-y}
  .w.mob:not(.min){height:72vh !important;height:72dvh !important;max-height:none !important}
  .w.mob .t{cursor:default;padding:10px 12px;border-radius:16px 16px 0 0;position:relative}
  .w.mob .t::before{content:'';position:absolute;left:50%;top:4px;width:36px;height:4px;margin-left:-18px;border-radius:2px;background:rgba(255,255,255,.22)}
  .w.mob .ib{width:40px;height:40px;border-radius:9px;font-size:16px}
  .w.mob .tabs{width:52px} .w.mob .tabs button{min-height:46px} .w.mob .grip{display:none}
  .w.mob .b{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
  .w.mob .b button,.w.mob .b a.btn,.w.mob .menu button{min-height:36px} .w.mob .b input,.w.mob .b select{min-height:36px;font-size:16px}
  .l.mob{left:auto;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));width:52px;height:52px;font-size:22px}
  `;

  const ui = Object.assign({ x: 20, y: 120, min: false, closed: false, tab: 'meters', w: 360, h: 0, scale: 1, opacity: 1, dock: 'free', hidden: [], hotkey: true,
    theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'ios7' }, load(KEYS.ui, {}));
  if (ui.w < 300) ui.w = 300;   // the side rail needs a little more room than the old tab strip
  const { THEMES, themed } = self.NT.THEME;
  const themeVars = () => self.NT.THEME.themeVars(ui);
  const saveUi = () => save(KEYS.ui, ui);
  // phone or small tablet (touch screen, or a narrow window): bottom sheet instead of a draggable window
  const isMobile = () => { try { return matchMedia('(max-width: 640px)').matches || (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 820); } catch (e) { return false; } };
  if (isMobile() && !load(KEYS.ui)) ui.closed = true;   // first run on a phone: start with just the round button, don't cover the game
  // item tooltips – on the game's pages and inside the window (the window's shadow root is open, so one listener covers both)
  try { self.NT.itemTip.attach(document, { vars: themeVars, items: () => load(KEYS.inventory)?.items || [], cfg: () => cfg, catalog: () => load(KEYS.shops) }); } catch (e) { console.warn('[NullTools] item tooltip', e); }
  let root, win, launcher, body, lastHtml = '';

  function buildUi() {
    const host = document.createElement('div');
    host.id = 'nulltools-host';
    Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: '0', height: '0', zIndex: '2147482999' });
    document.body.appendChild(host);
    root = host.attachShadow({ mode: 'open' });
    try { const s = new CSSStyleSheet(); s.replaceSync(themed(CSS)); root.adoptedStyleSheets = [s]; }
    catch (e) { const st = document.createElement('style'); st.textContent = themed(CSS); root.appendChild(st); }

    win = document.createElement('div');
    win.className = 'w';
    win.innerHTML = `<div class="t" title="Drag to move · double-click to minimise"><b>NullTools</b><span class="ctx"></span>
        <button class="ib" data-a="view" title="Window size, text size, tabs…">⋯</button>
        <button class="ib" data-a="min" title="Minimise (Alt+N hides the window)">–</button><button class="ib" data-a="close" title="Close – reopen with the 🧰 button or Alt+N">×</button></div>
      <div class="main"><nav class="tabs">${TABS.map(([k, i, l]) => `<button data-tab="${k}" title="${l}"><span class="ti">${i}</span><span class="bd"></span></button>`).join('')}</nav>
        <div class="col"><div class="sect"></div><div class="b"></div></div></div>
      <div class="menu" hidden></div>
      <div class="grip" title="Drag to resize"></div>`;
    root.appendChild(win);
    // Icons8 icons instead of emoji / text glyphs
    const I = self.NT.ICONS;
    if (I) {
      I.iconize(win.querySelector('.tabs'));
      const setI = (sel, name) => { const b = win.querySelector(sel); if (b) b.innerHTML = I.span(name); };
      setI('[data-a="view"]', 'more'); setI('[data-a="min"]', 'minimize'); setI('[data-a="close"]', 'close');
    }
    body = win.querySelector('.b');

    launcher = document.createElement('button');
    launcher.className = 'l'; launcher.title = 'Open NullTools (Alt+N)'; launcher.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('planner') : '🧰';
    launcher.addEventListener('click', () => { ui.closed = false; saveUi(); applyVis(); redraw(true); });
    root.appendChild(launcher);

    win.querySelector('[data-a="view"]').addEventListener('click', () => { const m = win.querySelector('.menu'); m.hidden = !m.hidden; if (!m.hidden) renderMenu(); });
    win.querySelector('.menu').addEventListener('click', menuClick);
    win.querySelector('.menu').addEventListener('input', menuClick);
    handleDbl();
    // resize from the bottom-right corner
    let rs = null;
    win.querySelector('.grip').addEventListener('mousedown', (e) => { const r = win.getBoundingClientRect(); rs = { x: e.clientX, y: e.clientY, w: r.width / ui.scale, h: r.height / ui.scale }; e.preventDefault(); e.stopPropagation(); });
    document.addEventListener('mousemove', (e) => { if (!rs) return; ui.w = Math.round(Math.min(720, Math.max(300, rs.w + (e.clientX - rs.x) / ui.scale))); ui.h = Math.round(Math.min(innerHeight / ui.scale - 10, Math.max(220, rs.h + (e.clientY - rs.y) / ui.scale))); applyLook(); });
    document.addEventListener('mouseup', () => { if (rs) { rs = null; saveUi(); } });
    // Alt+N shows / hides the window (not while typing)
    document.addEventListener('keydown', (e) => {
      if (!ui.hotkey || !e.altKey || e.ctrlKey || e.metaKey || (e.key || '').toLowerCase() !== 'n') return;
      if (/input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
      e.preventDefault(); ui.closed = !ui.closed; if (!ui.closed) ui.min = false; saveUi(); applyVis(); redraw(true);
    });
    win.querySelector('[data-a="min"]').addEventListener('click', () => { ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    win.querySelector('[data-a="close"]').addEventListener('click', () => { ui.closed = true; saveUi(); applyVis(); });
    win.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { ui.tab = b.dataset.tab; saveUi(); redraw(true); }));
    // an item picture that fails to load is swapped for a neutral icon instead of a broken image
    win.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList.contains('ic')) { const sp = document.createElement('span'); sp.className = 'ic-x'; sp.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('items') : ''; t.replaceWith(sp); } }, true);
    // the rail is icons only – show the tab's name beside it on hover or keyboard focus
    const fly = document.createElement('div'); fly.className = 'tabfly'; fly.setAttribute('aria-hidden', 'true'); win.appendChild(fly);
    const showFly = (b) => { const l = (TABS.find((t) => t[0] === b.dataset.tab) || [])[2]; if (!l) return; const r = b.getBoundingClientRect(), wr = win.getBoundingClientRect(), z = ui.scale || 1;
      fly.textContent = l; fly.style.top = ((r.top - wr.top + r.height / 2) / z) + 'px'; fly.style.left = ((r.right - wr.left) / z + 6) + 'px'; fly.classList.add('on'); };
    win.querySelectorAll('[data-tab]').forEach((b) => { b.addEventListener('mouseenter', () => showFly(b)); b.addEventListener('focus', () => showFly(b)); b.addEventListener('mouseleave', () => fly.classList.remove('on')); b.addEventListener('blur', () => fly.classList.remove('on')); });

    body.addEventListener('change', (e) => {
      const inp = e.target.closest('[data-trkset]'); if (!inp) return;
      const t = (load(KEYS.tracked, {}) || {})[inp.closest('.trk').dataset.key]; if (t) { trackSet(t, +inp.value || 0); redraw(true); }
    });
    body.addEventListener('input', (e) => { if (e.target.matches?.('[data-trkname]')) e.target.setCustomValidity(''); });
    body.addEventListener('click', (e) => {
      const tl = e.target.closest('a[data-tl]'); if (tl) { e.preventDefault(); msg({ type: 'tierlist', view: tl.dataset.tl }); return; }
      const gt = e.target.closest('[data-gotab]'); if (gt) { e.preventDefault(); ui.tab = gt.dataset.gotab; saveUi(); redraw(true); return; }
      const dr = e.target.closest('a.dl-row');
      if (dr && /^\/deeds/.test(path)) { e.preventDefault(); focusDeed(dr.dataset.deed); return; }
      const fb = e.target.closest('[data-fold]'); if (fb) { const k = fb.dataset.fold, f = new Set(ui.plFold || ['Gathering', 'Upgrades & gold']); if (f.has(k)) f.delete(k); else f.add(k); ui.plFold = [...f]; saveUi(); redraw(true); return; }
      const tk = e.target.closest('[data-trkkit]'); if (tk) { e.preventDefault(); try { trackKit(JSON.parse(tk.dataset.trkkit)); } catch (er) {} saveUi(); redraw(true); return; }
      const tq = e.target.closest('[data-trkq],[data-trkdel]');
      if (tq) { const row = tq.closest('.trk'), t = (load(KEYS.tracked, {}) || {})[row.dataset.key]; if (t) trackSet(t, tq.hasAttribute('data-trkdel') ? 0 : (t.qty || 1) + +tq.dataset.trkq); redraw(true); return; }
      if (e.target.closest('[data-trkclear]')) { const have = {}; for (const it of load(KEYS.inventory)?.items || []) have[it.name] = (have[it.name] || 0) + (it.qty || 0);
        const before = load(KEYS.tracked, {}) || {};
        const t = Object.fromEntries(Object.entries(before).filter(([, v]) => (have[v.name] || 0) < (v.qty || 1)));
        trkUndo = { list: before, n: Object.keys(before).length - Object.keys(t).length, at: Date.now() };
        save(KEYS.tracked, t); self.NT.items.setTracked(t); planCache = null; redraw(true); setTimeout(() => { if (trkUndo && Date.now() - trkUndo.at >= 10000) { trkUndo = null; redraw(true); } }, 10100); return; }
      if (e.target.closest('[data-trkundo]')) { if (trkUndo) { save(KEYS.tracked, trkUndo.list); self.NT.items.setTracked(trkUndo.list); trkUndo = null; planCache = null; redraw(true); } return; }
      if (e.target.closest('[data-trkadd]')) { const box = e.target.closest('.trk-add'), n = box.querySelector('[data-trkname]').value.trim(), q = +box.querySelector('[data-trkn]').value || 1, r = recipeNamed(n);
        if (r) { trackSet(r, self.NT.items.trackedQty(load(KEYS.tracked, {}), r.name) + q); redraw(true); } else box.querySelector('[data-trkname]').setCustomValidity('Pick an item from the list'), box.querySelector('[data-trkname]').reportValidity(); return; }
      const nb = e.target.closest('.nfo-b'); if (nb) { const w = nb.parentElement; const open = !w.classList.contains('open'); body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open')); w.classList.toggle('open', open); nb.setAttribute('aria-expanded', open); return; }
      if (!e.target.closest('.nfo-pop')) body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open'));
      const ps = e.target.closest('[data-plsort]'); if (ps) { plSort = ps.dataset.plsort; redraw(true); return; }
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.act === 'sync') syncFights(false);
      else if (t.dataset.act === 'syncall') syncFights(true);
      else if (t.dataset.act === 'csv') exportCsv();
      else if (t.dataset.act === 'tierlist') msg({ type: 'tierlist' });
      else if (t.dataset.act === 'planner') msg({ type: 'tierlist', view: 'planner' });
      else if (t.dataset.act === 'tracked') msg({ type: 'tierlist', view: 'tracked' });
      else if (t.dataset.bag) bagClick(t);
    });
    body.addEventListener('input', (e) => { if (e.target.dataset.sel) { bagSel[e.target.dataset.sel] = +e.target.value || 0; } });
    body.addEventListener('change', (e) => {
      if (e.target.dataset.cfg === 'lootRange') { cfg.lootRange = e.target.value; save(KEYS.cfg, cfg); redraw(true); }
    });

    const handle = win.querySelector('.t');
    let drag = null;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || ui.dock !== 'free') return;
      drag = { dx: e.clientX - ui.x, dy: e.clientY - ui.y }; e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const r = win.getBoundingClientRect();
      ui.x = Math.min(Math.max(0, e.clientX - drag.dx), Math.max(0, innerWidth - r.width)); ui.y = Math.min(Math.max(0, e.clientY - drag.dy), Math.max(0, innerHeight - 40)); place();
    });
    document.addEventListener('mouseup', () => { if (drag) { drag = null; saveUi(); } });
    window.addEventListener('resize', () => applyLook());
    place(); applyVis();
  }
  function applyLook() {
    if (!win) return;
    const tv = themeVars(); win.style.cssText = win.style.cssText.replace(/--[\w-]+:[^;]+;?/g, '') + ';' + tv; launcher.style.cssText = launcher.style.cssText.replace(/--[\w-]+:[^;]+;?/g, '') + ';' + tv;
    win.classList.toggle('compact', ui.density === 'compact'); win.classList.toggle('sharp', ui.corners === 'sharp');
    win.classList.toggle('light', self.NT.THEME.LIGHT.has(ui.theme));
    self.NT.ICONS?.setPack(ui.icons, win, launcher);
    win.style.width = ui.w + 'px';
    win.style.height = ui.h && !ui.min && ui.dock === 'free' ? ui.h + 'px' : '';
    win.style.maxHeight = ui.dock === 'free' ? (ui.h ? 'none' : '78vh') : '';
    win.style.zoom = ui.scale;
    win.style.opacity = ui.opacity;
    const mob = isMobile();
    win.classList.toggle('mob', mob); launcher.classList.toggle('mob', mob);
    if (mob) { win.style.width = ''; win.style.height = ''; win.style.maxHeight = ''; win.style.opacity = 1; win.style.zoom = Math.min(ui.scale, 1.12); win.classList.remove('dock', 'dockl', 'dockr'); }
    else { win.classList.toggle('dock', ui.dock !== 'free'); win.classList.toggle('dockl', ui.dock === 'left'); win.classList.toggle('dockr', ui.dock === 'right'); }
    place();
  }
  function handleDbl() {
    win.querySelector('.t').addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    win.querySelector('.t').addEventListener('click', (e) => { if (!isMobile() || e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });   // phone: tap the title bar to fold / unfold the sheet
  }
  function place() {
    if (!win) return;
    if (win.classList.contains('mob')) { for (const k of ['top', 'left', 'right', 'bottom', 'height']) win.style[k] = ''; return; }
    if (ui.dock !== 'free') {
      win.style.top = '0px'; win.style.height = (innerHeight / ui.scale) + 'px';
      win.style.left = ui.dock === 'left' ? '0px' : ''; win.style.right = ui.dock === 'right' ? '0px' : '';
      if (ui.dock === 'right') win.style.left = ((innerWidth / ui.scale) - ui.w) + 'px';
      return;
    }
    win.style.right = '';
    // keep it on screen, but only clamp where it is drawn: the saved position survives a briefly small browser window
    const r = win.getBoundingClientRect();
    if (!innerWidth || !innerHeight || !r.width) return;
    const x = Math.min(Math.max(0, ui.x), Math.max(0, innerWidth - r.width));
    const y = Math.min(Math.max(0, ui.y), Math.max(0, innerHeight - 40));
    win.style.left = (x / ui.scale) + 'px'; win.style.top = (y / ui.scale) + 'px';
  }
  /* ⋯ view menu: size, text, opacity, docking, which tabs, hotkey */
  let menuTab = 'look';
  // font buttons show their own typeface
  const fontSeg = (key, list) => `<div class="seg fonts">${list.map((k) => `<button data-set="${key}" data-v="${k}" class="${ui[key] === k ? 'on' : ''}" aria-pressed="${ui[key] === k}" style="font-family:${self.NT.THEME.FONTS[k]}${k === 'cinzel' ? ';font-variant:small-caps' : ''}">${self.NT.THEME.FONT_LABEL[k]}</button>`).join('')}</div>`;
  function renderMenu() {
    const m = win.querySelector('.menu');
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-v="${v}" class="${String(ui[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(ui[key]) === String(v)}">${l}</button>`).join('')}</div>`;
    const look = menuTab !== 'window', mobile = isMobile();
    m.innerHTML = `<div class="mtabs" role="tablist"><button role="tab" data-mtab="look" aria-selected="${look}" class="${look ? 'on' : ''}">Look</button><button role="tab" data-mtab="window" aria-selected="${!look}" class="${look ? '' : 'on'}">Window &amp; tabs</button></div>
      <div class="mpane" ${look ? '' : 'hidden'}><div class="mh">Look</div>
      <label>Theme</label><div class="themes">${Object.entries(THEMES).map(([k, th]) => `<button data-set="theme" data-v="${k}" class="th ${ui.theme === k ? 'on' : ''}"><span class="sw">${th.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${th.label}</button>`).join('')}</div>
      <label>Accent colour</label><div class="accents">${Object.entries(self.NT.THEME.ACCENTS).map(([k, [l, c]]) => `<button data-set="accent" data-v="${k}" class="ac ${(ui.accent || 'theme') === k ? 'on' : ''}" aria-pressed="${(ui.accent || 'theme') === k}" title="${l}"><i style="background:${c || 'conic-gradient(' + THEMES[ui.theme]?.sw.join(',') + ')'}"></i><span>${l}</span></button>`).join('')}</div>
      <label>Icons</label><div class="packs">${Object.entries(self.NT.ICONS?.PACKS || {}).map(([k, pk]) => `<button data-set="icons" data-v="${k}" class="pk ${ui.icons === k ? 'on' : ''}" aria-pressed="${ui.icons === k}"><span class="pv">${['planner', 'hunt', 'gather', 'gold', 'deeds'].map((n) => self.NT.ICONS.span(n, '', k)).join('')}</span>${esc(pk.label)}</button>`).join('')}</div>
      <label>Heading font</label>${fontSeg('hfont', ['cinzel', 'serif', 'inter', 'system'])}
      <label>Body font</label>${fontSeg('bfont', ['inter', 'system', 'readable', 'serif', 'mono'])}
      <label>Density</label>${seg('density', [['comfort', 'Comfortable'], ['compact', 'Compact']])}
      <label>Corners</label>${seg('corners', [['round', 'Rounded'], ['sharp', 'Sharp']])}
      </div><div class="mpane" ${look ? 'hidden' : ''}><div class="mh">Window</div>
      ${mobile ? '' : `<label>Width</label>${seg('w', [[320, 'S'], [360, 'M'], [420, 'L'], [500, 'XL']])}
      <label>Height</label>${seg('h', [[0, 'Auto'], [420, 'Short'], [620, 'Tall']])}`}
      <label>Text size</label>${seg('scale', mobile ? [[0.9, 'A−'], [1, 'A'], [1.12, 'A+']] : [[0.9, 'A−'], [1, 'A'], [1.12, 'A+'], [1.25, 'A++']])}
      ${mobile ? '' : `<label>Opacity</label>${seg('opacity', [[1, '100%'], [0.92, '90%'], [0.8, '80%'], [0.65, '65%']])}
      <label>Position</label>${seg('dock', [['free', 'Floating'], ['left', '⇤ Dock left'], ['right', 'Dock right ⇥']])}`}
      <div class="mh">Tabs</div>
      <div class="tchk">${TABS.map(([k, i, l]) => `<label><input type="checkbox" data-tabshow="${k}" ${ui.hidden.includes(k) ? '' : 'checked'}> ${i} ${l}</label>`).join('')}</div>
      ${mobile ? '' : `<label class="hk"><input type="checkbox" data-hotkey ${ui.hotkey ? 'checked' : ''}> <b>Alt+N</b> shows / hides the window</label>`}</div>
      <div class="mrow"><button data-hubopen class="prim">Open the NullTools hub</button></div>
      <div class="mrow"><button data-reset class="ghost">Reset window</button><button data-opts>All settings…</button><button data-closemenu class="prim">Done</button></div>
      <div class="tip">${mobile ? 'Tip: tap – to shrink the sheet, × to close it. The round button brings it back.' : 'Tip: drag the corner ◢ to resize · double-click the title to minimise.'}</div>
      <div class="tip">NullTools v${esc(chrome.runtime.getManifest().version)} · <a href="https://icons8.com" target="_blank" rel="noopener" class="cr">Icons by Icons8</a></div>`;
    self.NT.ICONS?.iconize(m);
  }
  function menuClick(e) {
    const t = e.target;
    if (e.type === 'input' && !t.matches('input[type=checkbox]')) return;
    const mt = t.closest?.('[data-mtab]'); if (mt) { if (e.type === 'click') { menuTab = mt.dataset.mtab; renderMenu(); } return; }
    const sb = t.closest?.('[data-set]'); if (sb && !t.dataset.set) return menuClick({ type: e.type, target: sb });
    if (t.dataset.set) { const v = t.dataset.v; ui[t.dataset.set] = isNaN(+v) ? v : +v; }
    else if (t.dataset.tabshow) { const k = t.dataset.tabshow; ui.hidden = t.checked ? ui.hidden.filter((x) => x !== k) : [...new Set([...ui.hidden, k])]; }
    else if (t.hasAttribute?.('data-hotkey')) ui.hotkey = t.checked;
    else if (t.hasAttribute?.('data-reset')) Object.assign(ui, { x: 20, y: 120, w: 360, h: 0, scale: 1, opacity: 1, dock: 'free', hidden: [], theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'ios7' });
    else if (t.hasAttribute?.('data-opts')) { msg({ type: 'options' }); return; }
    else if (t.hasAttribute?.('data-hubopen')) { msg({ type: 'tierlist' }); win.querySelector('.menu').hidden = true; return; }
    else if (t.hasAttribute?.('data-closemenu')) { win.querySelector('.menu').hidden = true; return; }
    else return;
    if (e.type === 'click' && t.matches('input')) return;   // checkbox: handled on input
    saveUi(); applyLook(); renderMenu(); redraw(true);
  }
  function applyVis() {
    win.style.display = ui.closed ? 'none' : '';
    launcher.style.display = ui.closed ? '' : 'none';
    win.classList.toggle('min', ui.min);
    applyLook();
    if (!self.NT.ICONS) win.querySelector('[data-a="min"]').textContent = ui.min ? '+' : '–';
  }
  /* title-bar context, tab badges and the one-line status shown when minimised */
  let chromeAt = 0;
  function updateChrome() {
    if (Date.now() - chromeAt < 2000) return; chromeAt = Date.now();
    const s = snap || load(KEYS.snap); if (!s) return;
    const bar = (k) => { const b = s.bars?.[k]; if (!b) return null; const p = projectBar(b); return { cur: p.cur, max: b.max }; };
    const e = bar('energy'), c = bar('courage'), hp = bar('health');
    const g = load(KEYS.gold)?.g;
    const ctx = win.querySelector('.ctx');
    const full = (x) => x && x.cur >= x.max ? ' full' : '';
    ctx.dataset.x = 1; ctx.innerHTML = ui.min
      ? `${e ? `<span class="c e${full(e)}" title="Energy">⚡${e.cur}</span>` : ''}${c ? `<span class="c co${full(c)}" title="Courage">🔥${c.cur}</span>` : ''}${hp ? `<span class="c h" title="Health">❤${hp.cur}</span>` : ''}`
      : `${s.level ? `Lv ${s.level}` : ''}${g != null ? ` · ${fmtNum(g)}g` : ''}`;
    self.NT.ICONS?.iconize(ctx);
    const badge = {};
    try {
      const L = self.NT.missions.live(load(KEYS.guild), fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) badge.missions = L.ready;
      const t = now();
      if (cfg.mods.planner !== false) { const n = plannerNow().recs.filter((r) => r.cat === 'now').length; if (n) badge.planner = n; }
      if (bag && bag.slots) badge.bag = `${bag.used}/${bag.slots}`;
    } catch (x) { /* badges are optional */ }
    win.querySelectorAll('[data-tab]').forEach((b) => { const v = badge[b.dataset.tab]; const el = b.querySelector('.bd'); el.textContent = v ?? ''; el.style.display = v != null ? '' : 'none'; });
  }
  function redraw(force) {
    if (win && ui.min && !ui.closed) { chromeAt = 0; updateChrome(); }
    if (!win || ui.closed || ui.min) return;
    const enabled = { meters: cfg.mods.meters || cfg.mods.focus, planner: cfg.mods.planner !== false, track: cfg.mods.track !== false, bag: cfg.mods.bag !== false, missions: cfg.mods.missions !== false, items: cfg.mods.items !== false, deeds: cfg.mods.deeds !== false, loot: cfg.mods.loot };
    for (const k of ui.hidden || []) enabled[k] = false;
    if (!enabled[ui.tab]) ui.tab = Object.keys(enabled).find((k) => enabled[k]) || 'meters';
    updateChrome();
    const sect = win.querySelector('.sect'); const tdef = TABS.find((x) => x[0] === ui.tab); if (sect && tdef) sect.textContent = tdef[2];
    win.querySelectorAll('[data-tab]').forEach((b) => {
      b.style.display = enabled[b.dataset.tab] ? '' : 'none';
      b.classList.toggle('on', b.dataset.tab === ui.tab);
    });
    if (!force && (ui.tab === 'loot' || ui.tab === 'bag') && root.activeElement) return; // don't interrupt the dropdown / typing
    const html = { planner: renderPlannerTab, track: renderTrackTab, bag: renderBagTab, meters: renderMeters, missions: renderMissionsTab, items: renderItemsTab, deeds: renderDeedsTab, loot: renderLoot }[ui.tab]();
    if (html !== lastHtml || force) {
      const open = $$('details[open] summary a.lnk', body).map((a) => a.textContent);
      body.innerHTML = html; lastHtml = html; self.NT.ICONS?.iconize(body);
      $$('details', body).forEach((d) => { if (open.includes(d.querySelector('summary a.lnk')?.textContent)) d.open = true; });
      const sel = body.querySelector('select[data-cfg="lootRange"]'); if (sel) sel.value = cfg.lootRange;
    }
  }

  /* =====================================================================
   *  Start
   * =================================================================== */
  const safe = (fn) => { if (dead) return; try { fn(); } catch (e) { if (isGone(e)) shutdown(); else console.error('[NullTools]', e); } };
  safe(pushSnapshot);
  if (!snap) return; // not logged in / not a game page
  safe(harvestIcons);
  safe(readMissions);
  if (cfg.mods.loot && /^\/fight-log\/pve/.test(path)) safe(mergeFightsFromPage);
  if (cfg.market) { safe(learnMarket); safe(marketEnhance); }
  if (cfg.mods.deeds !== false) safe(deedsPage);
  if (cfg.mods.missions !== false) safe(guildPage);
  safe(() => {
    const html = document.documentElement.outerHTML;
    const g = self.NT.parseGoldOnHand(html); if (g != null) save(KEYS.gold, { g, at: Date.now() });
    if (/^\/gathering/.test(path)) { const sk = self.NT.parseGathering(html); if (sk) save(KEYS.skills, sk); }
    if (/^\/boons/.test(path)) { const bo = self.NT.parseBoons(html); if (bo) save(KEYS.boons, bo); }
    if (/^\/training-hall/.test(path)) { const tr = self.NT.parseTraining(html); if (tr) { save(KEYS.train, tr); if (tr.focus > 0 && tr.focusMult) save(KEYS.focusPts, { ...load(KEYS.focusPts, {}), [tr.focus]: tr.focusMult }); } }
  });
  if (cfg.mods.items !== false) { safe(shopPage); safe(gatheringPage); }
  if (/^\/(inventory|market)/.test(path)) safe(() => markTracked());
  every(10000, () => msg({ type: 'devcheck' }));   // wakes the worker so a new unpacked version is picked up
  if (cfg.mods.hunt) { safe(huntEnhance); every(3000, () => safe(huntEnhance)); }
  if (cfg.showWindow) { buildUi(); redraw(true); }
  every(1000, () => safe(() => redraw(false)));
  every(30000, () => safe(pushSnapshot));  // the top bar updates live on some pages
})();
