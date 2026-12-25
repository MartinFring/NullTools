/* NullTools – content script start-up (runs on nullvald.com pages, after every other content/ file)
 * - sends the page's game snapshot to the extension (dashboard)
 * - decorates the game pages (hunting efficiency, market values, deeds, missions, shops, gathering)
 * - the optional in-page window: Now · Plan · Items · Market · Log, and Settings
 * Read-only: never clicks game buttons.
 */
(async function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, mergeCfg } = NT;
  const { cache, every, harvestIcons, load, msg, normIcons, path, pushSnapshot, safe, save, ui, applyLook, buildUi,
          isMobile, redraw, themeVars, huntEnhance, learnMarket, marketEnhance, markTracked, refreshTrackUi,
          shopPage, gatheringPage, lodgingsPage, guildPage, readMissions, renderGuildPanel, deedsPage, renderDeedsPanel,
          mergeFightsFromPage } = C;

  /* ---------------- storage (sync cache over chrome.storage.local) ---------------- */
  Object.assign(cache, NT.api.strip(await chrome.storage.local.get(null)));   // never keep the Player API key here
  C.pcChanged(Object.keys(cache));   // the Player context is built from the filled cache on first use
  C.cfg = mergeCfg(cache[KEYS.cfg]);
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || C.dead) return;
    for (const [k, v] of Object.entries(ch)) if (k !== NT.api.KEY) cache[k] = v.newValue;
    if (ch[NT.api.KEY]) { C.apiReset?.(); C.redraw?.(true); }
    // anything advice is built from changed (a map read, a fight, gold, where you are, the Bank, settings…): the next
    // C.pc() builds a new Player context, and the planner plans again for it. Other keys leave it as it was.
    C.pcChanged(Object.keys(ch));
    if (ch[KEYS.cfg]) {
      const before = JSON.stringify({ m: C.cfg.mods, w: C.cfg.showWindow });
      C.cfg = mergeCfg(cache[KEYS.cfg]);
      if (JSON.stringify({ m: C.cfg.mods, w: C.cfg.showWindow }) !== before) location.reload();
    }
    if (ch[KEYS.ui]) safe(() => {   // look changed in the hub / settings / another tab
      const n = ch[KEYS.ui].newValue || {}; let changed = false;
      for (const k of ['theme', 'accent', 'hfont', 'bfont', 'density', 'corners', 'icons']) if (n[k] && n[k] !== ui[k]) { ui[k] = n[k]; changed = true; }
      // window settings changed on the Settings page (v0.50: one Settings)
      for (const k of ['w', 'h', 'scale', 'opacity', 'dock', 'hotkey', 'x', 'y']) if (k in n && n[k] !== ui[k]) { ui[k] = n[k]; changed = true; }
      if (changed && C.win) { applyLook(); redraw(true); }
    });
    if (ch[KEYS.tracked] || ch[KEYS.inventory]) safe(refreshTrackUi);
    if (ch[KEYS.keepAll]) safe(marketEnhance);
    if (ch[NT.reminder.KEY]) { safe(() => C.drawReminders()); safe(() => C.redraw(true)); }
    if (ch[NT.myMarket.KEY] || ch[KEYS.cfg] || ch[KEYS.prices] || ch[KEYS.ui]) safe(() => C.drawMarketAlert());
    if (ch.nt_jumprun) safe(() => C.drawJumpHelper?.());   // the jump helper follows you to other tabs
    if (ch[KEYS.fights]) C.fights = cache[KEYS.fights] || {};
    if (ch[KEYS.icons]) C.icons = normIcons(cache[KEYS.icons]);
    if (ch[KEYS.prices] || ch[KEYS.inventory]) safe(marketEnhance);
    if (ch[KEYS.deeds] || ch[KEYS.deedHist]) safe(renderDeedsPanel);
    if (ch[KEYS.guild] || ch[KEYS.fights] || ch[KEYS.inventory]) safe(renderGuildPanel);
    redraw(false);
  });
  C.icons = normIcons(load(KEYS.icons));
  C.fights = load(KEYS.fights, {});
  if (NT.repairFights?.(C.fights)) save(KEYS.fights, C.fights);   // gold read as loot before 0.49 ("11.7k g")
  Object.assign(ui, { x: 20, y: 120, min: false, closed: false, tab: 'meters', subs: {}, back: '', w: 400, h: 0, scale: 1, opacity: 1, dock: 'free', hidden: [], hotkey: true,
    theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'nullvald' }, load(KEYS.ui, {}));
  if (ui.w < 340) ui.w = 340;
  if (!ui.v39) { ui.v39 = 1; ui.nowHidden = [...new Set([...(ui.nowHidden || []), 'bars'])]; if (Array.isArray(ui.nowOrder) && ui.nowOrder.length && !ui.nowOrder.includes('shortcuts')) ui.nowOrder.splice(ui.nowOrder.indexOf('next') + 1, 0, 'shortcuts'); save(KEYS.ui, ui); }   // 0.39: the four meters duplicate the game's top bar – off by default, Customise brings them back   // the labelled section rail needs a little more room than the old icon rail
  if (!ui.subs || typeof ui.subs !== 'object') ui.subs = {};
  // 0.50: the shortcut buttons go below missions and training, so what to do now comes first
  if (!ui.v50) { ui.v50 = 1; if (Array.isArray(ui.nowOrder) && ui.nowOrder.includes('shortcuts')) { ui.nowOrder = ui.nowOrder.filter((k) => k !== 'shortcuts'); const i = ui.nowOrder.indexOf('bars'); ui.nowOrder.splice(i < 0 ? ui.nowOrder.length : i, 0, 'shortcuts'); } if (load(KEYS.ui)) save(KEYS.ui, ui); }
  // 0.59: Bosses goes right under Next up for players who arranged their own cards
  if (!ui.v59) { ui.v59 = 1; if (Array.isArray(ui.nowOrder) && ui.nowOrder.length && !ui.nowOrder.includes('boss')) ui.nowOrder.splice(ui.nowOrder.indexOf('next') + 1, 0, 'boss'); if (load(KEYS.ui)) save(KEYS.ui, ui); }
  if (isMobile() && !load(KEYS.ui)) ui.closed = true;   // first run on a phone: start with just the round button, don't cover the game
  // item tooltips – on the game's pages and inside the window (the window's shadow root is open, so one listener covers both)
  try { self.NT.itemTip.attach(document, { vars: themeVars, items: () => load(KEYS.inventory)?.items || [], pc: () => C.pc() }); } catch (e) { console.warn('[NullTools] item tooltip', e); }

  /* deed hints on game pages (shared/deednudges.js): a dot on grounds new for Wanderer; count Use presses for Well Supplied */
  function deedHints() {
    const DN = self.NT.deedNudges, B = self.NT_BESTIARY;
    if (/^\/hunting-grounds/.test(path)) {
      const c = DN.wandererCandidates(C.deedState());
      for (const region of c?.sure ? c.left : []) {   // only when the history is complete: never claim a ground is new when it may not be
        for (const el of document.querySelectorAll(`.map-node[data-node="${B.NODE[region]}"]`)) {
          if (el.querySelector('.nt-dn-dot')) continue;
          const dot = document.createElement('span'); dot.className = 'nt-dn-dot'; dot.title = 'New ground for Wanderer';
          dot.style.cssText = 'position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#f0c66e;box-shadow:0 0 6px #f0c66e;pointer-events:none';
          if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
          el.appendChild(dot);
        }
      }
    }
    if (/^\/market/.test(path)) safe(marketDeedHints);
    if (/^\/inventory/.test(path)) {
      // the player's own Use press (NullTools never presses it): <form> with action=use inside .item-row[data-suggest-name]
      document.addEventListener('submit', (e) => {
        const f = e.target; if (!e.isTrusted || !f?.querySelector?.('input[name="action"][value="use"]')) return;
        const k = DN.supplyKind(f.closest('.item-row')?.dataset.suggestName); if (!k) return;
        const s = load(KEYS.deedSeen) || DN.emptySeen(); s.kinds = { ...(s.kinds || {}), [k]: 1 }; save(KEYS.deedSeen, s);
      }, true);
    }
  }

  // Marketplace: a sale or buy only counts for the Marketplace deeds when worth 1,000g or more in all (wiki/marketplace)
  function marketDeedHints() {
    const DN = self.NT.deedNudges, deeds = load(KEYS.deeds)?.list || {};
    const open = (name) => { const d = Object.values(deeds).find((x) => x.name === name); return d && !d.done ? d : null; };
    const hint = (after, cls) => { let h = after.parentElement.querySelector('.' + cls); if (!h) { h = document.createElement('div'); h.className = cls; h.style.cssText = 'font-size:12.5px;color:#e3b65c;margin:4px 0'; after.insertAdjacentElement('afterend', h); } return h; };
    if (/^\/market\/history/.test(path)) {
      const sold = DN.parseSoldHistory(document.documentElement.outerHTML);
      if (sold.length) { const s = load(KEYS.deedSeen) || DN.emptySeen(); s.sold = { ...(s.sold || {}) }; for (const n of sold) s.sold[n] = 1; save(KEYS.deedSeen, s); }
      return;
    }
    // sell form: <select id="sell-item"> + qty + price each
    const sel = document.getElementById('sell-item'), form = sel?.closest('form');
    if (form) {
      const stall = open('Stallkeeper'), jack = open('Jack of All Wares');
      const price = form.querySelector('input[name="price"]'), qtyIn = form.querySelector('input[name="qty"]');
      const show = () => {
        const each = self.NT.parseGold(price?.value || '') || 0, qty = +(qtyIn?.value || 1) || 1, opt = sel.selectedOptions[0];
        const it = (load(KEYS.inventory)?.items || []).find((x) => String(x.id) === String(opt?.value));
        let listAdvised = false; try { listAdvised = !!(it && C.priceInfo(it.id, it).plan(qty).listQty > 0); } catch (e) { /* no price data: no Jack line */ }
        const lines = DN.sellHint({ each, qty, name: opt?.dataset.name || '', listAdvised, stall, jack, sold: (load(KEYS.deedSeen) || {}).sold || {} });
        const h = hint(price?.closest('label') || sel, 'nt-dn-sell'); h.textContent = lines.join(' · '); h.style.display = lines.length ? '' : 'none';
      };
      for (const el of [sel, price, qtyIn]) el?.addEventListener('input', show);
      sel.addEventListener('change', show); show();
    }
    // buy rows: price each in the 3rd cell, qty input in the form
    const bargain = open('Bargain Hunter');
    if (bargain) for (const f of document.querySelectorAll('form')) {
      if (!f.querySelector('input[name="action"][value="buy"]')) continue;
      const tr = f.closest('tr'), each = tr ? self.NT.parseGold((tr.querySelectorAll('td')[2]?.querySelector('b')?.textContent) || '') : null, q = f.querySelector('input[name="qty"]');
      if (!each || !q) continue;
      const show = () => { const n = +q.value || 1, h = hint(q, 'nt-dn-buy'); const c = DN.saleCounts(each, n).counts; h.textContent = c ? '' : `Under 1,000g in all · won't count for Bargain Hunter`; h.style.display = c ? 'none' : ''; };
      q.addEventListener('input', show);   // only once the player changes how many: no line on every row
    }
  }

  /* bosses and Exterminations: read from the page the player opened, nothing is fetched (shared/bosses.js, shared/depths.js) */
  function bossAndGuildPages() {
    const BO = NT.bosses, D = NT.depths, html = () => document.documentElement.outerHTML, q = new URLSearchParams(location.search);
    const kills = (list) => { if (list.length) msg({ type: 'bossKills', kills: list }); };
    if (/^\/hunting-grounds/.test(path)) kills(BO.parseKills(html(), C.snap.id));
    if (/^\/battle/.test(path) && document.querySelector('.result.result-good')) {   // a win on the fight's own page: the claim wait starts now
      const foe = document.querySelector('.fighter-enemy b')?.textContent.trim(); if (foe) kills([{ name: foe, at: NT.now(), mine: true }]);
    }
    if (/^\/events/.test(path)) {
      kills(BO.parseOwnKills(html()).map((k) => ({ ...k, mine: true })));
      const won = D.lastWon(html()), old = load(D.KEY) || {};
      if (won && won.at > (old.won?.at || 0)) save(D.KEY, { ...old, won });
    }
    const guild = (path.match(/^\/guild\/(\d+)/) || [])[1];
    if (guild && q.get('tab') === 'depths') { const d = D.parse(html(), C.snap.id); if (d) save(D.KEY, { ...(load(D.KEY) || {}), ...d, guild, at: NT.now() }); }
    if (guild) {   // the player's own donation: the reminder is done
      document.addEventListener('submit', (e) => {
        if (e.isTrusted && e.target?.querySelector?.('input[name="action"][value="donate"], input[name="action"][value="chest_donate"]')) save(D.KEY, { ...(load(D.KEY) || {}), donatedAt: NT.now() });
      }, true);
    }
  }

  /* ---------------- start ---------------- */
  safe(pushSnapshot);
  if (!C.snap) return; // not logged in / not a game page
  safe(harvestIcons);
  // Now › Shortcuts: count which game pages you open, and learn the Hunting Grounds link of each place
  safe(() => {
    const segs = path.split('/').filter(Boolean); const k = segs[0] === 'shops' && segs[1] ? 'shops/' + segs[1] : segs[0];
    if (k && C.PAGES?.[k]) { const v = load('nt_visits', {}); v[k] = (v[k] || 0) + 1; save('nt_visits', v); }
    const hereNode = document.querySelector('.map-node.here[data-node]')?.dataset.node;   // where you are (map on Hunting Grounds / Gathering)
    if (hereNode) {
      // a journey: the place you stand changed since the last page (Goals › Plan › Save for counts them for horses)
      const was = load('nt_here', null)?.node;
      if (was && was !== hereNode && self.NT.stables) save('nt_trips', self.NT.stables.addTrip(load('nt_trips', []), was, hereNode));
      save('nt_here', { node: hereNode, at: Date.now() });
    }
    // standing in the city, the map shows your real journey times (horse + Wayfarer): learn how much quicker than on foot
    const B_ = () => self.NT_BESTIARY;
    if (hereNode === 'city') {
      const B = self.NT_BESTIARY, shown = {};
      for (const node of Object.values(B.NODE)) {
        for (const el of document.querySelectorAll(`.map-card[data-card="${node}"], [data-open-node="${node}"], .map-node[data-node="${node}"]`)) {
          const min = B.minutesIn(el.textContent); if (min) { shown[node] = min; break; }
        }
      }
      const f = B.travelFactor(shown, load('nt_terr', null));
      if (f) save('nt_travel', { f, at: Date.now() });
    } else if (hereNode) {
      // out on a hunting ground: "Return to Nullvald · 6 min 48s" is the real time back to the city
      const f = B_().factorFromReturn(document.body.innerText, hereNode, load('nt_terr', null));
      if (f) save('nt_travel', { f, at: Date.now() });
    }
  });
  // a Travel shortcut opens Hunting Grounds with #nt-go=<place>: mark that place so it's easy to find (you press Travel yourself)
  const goMark = () => { if (/^\/hunting-grounds/.test(path) && /nt-go=/.test(location.hash)) safe(() => {
    const hp = new URLSearchParams(location.hash.slice(1)); const node = (hp.get('nt-go') || '').replace(/[^a-z]/g, ''), mon = hp.get('nt-m') || '';
    const mark = () => {
      // you're already there: mark the monster's card; otherwise the place on the map and in the list
      const card = mon && [...document.querySelectorAll('.monster')].find((c) => (c.querySelector('h3')?.textContent || '').trim().startsWith(mon));
      const els = card ? [card] : [...document.querySelectorAll(`.map-card[data-card="${node}"], [data-open-node="${node}"], .map-node[data-node="${node}"]`)];
      if (!els.length) return false;
      for (const el of els) { el.style.outline = '3px solid #e3b65c'; el.style.outlineOffset = '3px'; el.style.borderRadius = el.style.borderRadius || '8px'; }
      els[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); return true;
    };
    if (!mark()) setTimeout(mark, 800);
  }); };
  goMark(); addEventListener('hashchange', goMark);
  safe(bossAndGuildPages);
  safe(readMissions);
  if (C.cfg.mods.loot && /^\/fight-log\/pve/.test(path)) safe(mergeFightsFromPage);
  safe(() => { C.readMyMarket(); C.drawMarketAlert(); C.drawReminders(); });   // before the ↓ buttons are added to the page
  if (C.cfg.market) { safe(learnMarket); safe(marketEnhance); }
  if (C.cfg.mods.deeds !== false) safe(deedsPage);
  if (C.cfg.mods.missions !== false) safe(guildPage);
  safe(() => {
    const html = document.documentElement.outerHTML;
    const g = self.NT.parseGoldOnHand(html); if (g != null) save(KEYS.gold, { g, at: Date.now() });
    if (/^\/gathering/.test(path)) { const sk = self.NT.parseGathering(html); if (sk) save(KEYS.skills, sk); }
    if (/^\/bank/.test(path)) { const b = self.NT.deedNudges.parseBank(html); if (b != null) save('nt_bankgold', { g: b, at: Date.now(), src: 'page' }); }
    if (/^\/boons/.test(path)) { const bo = self.NT.parseBoons(html); if (bo) save(KEYS.boons, bo); }
    if (/^\/lodgings\/stables/.test(path) && self.NT.stables) { const st = self.NT.stables.parse(html); if (st) save('nt_stables', st); }
    if (/^\/arms-and-armour/.test(path) && self.NT.gear) { const ar = self.NT.gear.parse(html); if (ar) save('nt_arms', ar); }
    if (/^\/territories\/?$/.test(path) && self.NT.terr) { const te = self.NT.terr.parse(html); if (te) save('nt_terr', te); }
    if (/^\/training-hall/.test(path)) { const tr = self.NT.parseTraining(html); if (tr) { save(KEYS.train, tr); const cal = self.NT.calFromTraining(tr); if (cal) save(KEYS.cal, cal); } }
  });
  if (C.cfg.mods.items !== false) { safe(shopPage); safe(gatheringPage); }
  safe(lodgingsPage);
  safe(() => C.catsPage?.());
  if (C.cfg.mods.deeds !== false) safe(deedHints);
  if (C.cfg.mods.deeds !== false) C.refreshDeedSeen?.().catch?.((e) => console.warn('[NullTools] deed nudges', e));
  if (C.cfg.mods.compare !== false) C.profilePage?.().catch?.((e) => console.warn('[NullTools] profile', e));
  if (/^\/(inventory|market)/.test(path)) safe(() => markTracked());
  every(10000, () => msg({ type: 'devcheck' }));   // wakes the worker so a new unpacked version is picked up
  if (C.cfg.mods.hunt) { safe(huntEnhance); every(3000, () => safe(huntEnhance)); }
  if (/^\/hunting-grounds/.test(path)) { safe(C.travelGuard); every(3000, () => safe(C.travelGuard)); }   // no healing packed: warn at Travel
  if (C.cfg.showWindow) { buildUi(); redraw(true); }
  every(1000, () => safe(() => redraw(false)));
  every(30000, () => safe(pushSnapshot));  // the top bar updates live on some pages
})();
