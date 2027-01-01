/* NullTools – content script, part 1 of the in-game toolkit: shared state and helpers.
 * The content script is split into one file per window tab (content/tabs), one per game page it decorates (content/pages),
 * the window itself (window.js) and the start-up (main.js). They share NT.content (C below): helpers every file can use,
 * and the state that changes while the page is open (C.cfg, C.snap, C.icons, C.fights, C.planCache, C.bag, C.win …).
 * C.pc() is the Player context, kept over the storage cache: built once, rebuilt only when one of its keys changes.
 * main.js runs last: it loads storage, then starts everything. Read-only: never clicks game buttons.
 */
(function () {
  'use strict';
  const NT = self.NT, C = (NT.content = {});
  const { KEYS, abs, esc, fmtNum, parseSnapshot, slug } = NT;

  /* ---------------- storage (sync cache over chrome.storage.local) ---------------- */
  const cache = {};   // a copy of chrome.storage.local, filled by main.js before anything runs
  const load = (k, d) => (cache[k] == null ? d : cache[k]);
  // the Player context: everything advice depends on, built from the cache on first use and reused across renders.
  // A save here or a storage change (main.js) to one of its keys makes the next C.pc() build it again.
  const kept = NT.playerContext.keep(cache);
  C.pc = () => kept.get();
  C.pcChanged = (keys) => kept.changed(keys);
  /* When NullTools is updated/reloaded, Chrome cuts this (old) script off from the extension:
   * every chrome.* call then throws "Extension context invalidated". Detect it and shut down quietly. */
  C.dead = false;
  const timers = [];
  const alive = () => { try { return !C.dead && !!chrome.runtime?.id; } catch (e) { return false; } };
  function shutdown() {
    if (C.dead) return;
    C.dead = true;
    timers.forEach(clearInterval);
    document.getElementById('nulltools-host')?.remove(); document.getElementById('nulltools-alert')?.remove();
    console.info('[NullTools] Extension was updated – reload this tab to use the new version.');
  }
  const isGone = (e) => /context invalidated|Extension context/i.test(String(e?.message || e));
  const every = (ms, fn) => timers.push(setInterval(() => { if (!alive()) return shutdown(); fn(); }, ms));
  const msg = (m) => { if (!alive()) { shutdown(); return Promise.resolve(); } try { return chrome.runtime.sendMessage(m).catch(() => {}); } catch (e) { if (isGone(e)) shutdown(); return Promise.resolve(); } };
  const save = (k, v) => {
    cache[k] = v; kept.changed([k]);   // this tab sees its own change at once, not only when onChanged comes back
    if (!alive()) return shutdown();
    try { chrome.storage.local.set({ [k]: v }).catch((e) => { if (isGone(e)) shutdown(); }); } catch (e) { if (isGone(e)) shutdown(); else throw e; }
  };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const path = location.pathname;
  // each tab adds its own listeners for clicks, changes and typing inside the window body (a click handler returns true when it handled it)
  const onBody = { click: [], change: [], input: [] };
  const ui = {};   // window position, size, tab and look (main.js fills it from storage)
  /* ---------------- snapshot → extension ---------------- */
  C.snap = null;
  function pushSnapshot() {
    const s = parseSnapshot(document.documentElement.outerHTML);
    if (!s.loggedIn) return;
    s.source = 'page';
    C.snap = s;
    save(KEYS.snap, s);
  }
  /* ---------------- icon library ---------------- */
  const FALLBACK = { item: 'assets/icons/ui/crate.png', potion: 'assets/icons/ui/potion.png', gold: 'assets/icons/gold.png' };
  const normIcons = (o) => Object.assign({ items: {}, monsters: {}, itemIds: {}, invAt: 0 }, o || {});
  function harvestIcons(doc = document) {
    let n = 0;
    const setI = (map, name, src, overwrite) => {
      name = (name || '').replace(/\s+/g, ' ').trim(); if (!name || !src) return;
      src = abs(src);
      if (map[name] !== src && (overwrite || !map[name])) { map[name] = src; n++; }
    };
    for (const r of $$('.item-row[data-suggest-name][data-suggest-icon]', doc)) {
      const name = r.dataset.suggestName.trim();
      setI(C.icons.items, name, r.dataset.suggestIcon, true);
      const id = (r.id || '').match(/^item-(\d+)$/);
      if (id && C.icons.itemIds[name] !== id[1]) { C.icons.itemIds[name] = id[1]; n++; }
    }
    for (const card of $$('.monster', doc)) {
      const name = (card.querySelector('h3')?.firstChild?.textContent || '').trim();
      setI(C.icons.monsters, name, card.querySelector('.monster-icon img, img.monster-pic')?.getAttribute('src'), true);
      for (const tag of $$('.tag', card)) {
        const img = tag.querySelector('img'); const m = tag.textContent.trim().match(/^(.+?)\s+[\d.]+%$/);
        if (img && m) setI(C.icons.items, m[1], img.getAttribute('src'), false);
      }
    }
    for (const img of $$('img.monster-pic[title]', doc)) setI(C.icons.monsters, img.title, img.getAttribute('src'), false);
    if (n) save(KEYS.icons, C.icons);
  }
  function ic(kind, name, fallback) {
    const src = (kind === 'monster' ? C.icons.monsters : C.icons.items)[name] || (fallback ? abs(fallback) : '');
    return src ? `<img class="ic${kind === 'monster' ? ' mon' : ''}" src="${esc(src)}" alt="">` : '';
  }
  const itemHref = (name) => abs(C.icons.itemIds[name] ? `inventory#item-${C.icons.itemIds[name]}` : 'inventory');
  const wikiRegion = (region) => (region ? abs('wiki/' + slug(region)) : '');
  const link = (href, inner, title, wiki) =>
    `<a class="lnk" href="${esc(href)}" title="${esc(title || '')}">${inner}</a>` +
    (wiki ? ` <a class="wk" href="${esc(wiki)}" target="_blank" title="Open the wiki page">📖</a>` : '');
  const G = (n) => (n == null ? '—' : n >= 100000 ? NT.fmtGold(n) : Math.round(n).toLocaleString('en') + 'g');
  // an empty view: what to do, and the button that takes you there (v0.64)
  const emptyGo = (msg, path, label) => `<div class="empty go"><span>${msg}</span><a class="eg" href="${esc(abs(path))}">${esc(label)}</a></div>`;
  // run fn, and shut down quietly if the extension was updated under us
  const safe = (fn) => { if (C.dead) return; try { fn(); } catch (e) { if (isGone(e)) shutdown(); else console.error('[NullTools]', e); } };

  Object.assign(C, { $, $$, FALLBACK, G, cache, emptyGo, every, harvestIcons, ic, itemHref, link, load, msg, normIcons, onBody, path,
          pushSnapshot, safe, save, ui, wikiRegion });
})();
