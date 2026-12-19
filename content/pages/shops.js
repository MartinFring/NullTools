/* NullTools – shop pages (learn recipes, highlight a linked item) and "In tracking list" badges on shop, Inventory and Marketplace pages. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum } = NT;
  const { load, path, save } = C;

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
    const t = Object.values(T).find((x) => x.name === name) || { name, qty: q }; const pc = C.pc(); return { q, done: self.NT.items.isObtained(t, pc), have: self.NT.items.ownedOf(name, pc) }; };
  const trkTabLabel = () => { const n = self.NT.items.openTracked(C.pc()).length; return `${STAR()}Tracking list${n ? ` (${n})` : ''}`; };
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
    const pc = C.pc(), T = all.filter((t) => !self.NT.items.isObtained(t, pc)), got = all.filter((t) => self.NT.items.isObtained(t, pc));
    const gotHtml = got.length ? `<div class="nt-trk-done"><span class="muted small">Obtained:</span>${got.map((t) => `<span class="nt-trk-badge nt-trk-chip ok" style="margin:0">${self.NT.ICONS ? self.NT.ICONS.span('done') : '✓'}${esc(t.name)} ${fmtNum(self.NT.items.ownedOf(t.name, pc))}/${fmtNum(t.qty || 1)}</span>`).join('')}<span class="muted small">– clear them in the NullTools Tracker tab.</span></div>` : '';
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
          const qty = f.querySelector('input[name="qty"]'); if (qty) qty.value = Math.max(1, self.NT.items.trackLeft(t, C.pc()) || t.qty || 1);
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
          C.trackSet(r, cur ? 0 : Math.max(1, +form.querySelector('input[name="qty"]')?.value || 1));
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
  // small "in tracking list" mark for the window's own lists
  const wTrk = (name) => { const q = self.NT.items.trackedQty(load(KEYS.tracked, {}), name); return q ? ` <span class="wtrk" title="On your tracking list${q > 1 ? ' (×' + q + ')' : ''}">${self.NT.ICONS ? self.NT.ICONS.span('xp') : '★'}${q > 1 ? '×' + q : ''}</span>` : ''; };

  Object.assign(C, { markTracked, refreshTrackUi, shopPage, wTrk });
})();
