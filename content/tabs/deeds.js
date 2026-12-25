/* NullTools – 🏅 Deeds tab, plus the deed planner panel on the Deeds page. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc } = NT;
  const { $, cache, load, msg, onBody, path, save } = C;

  /* =====================================================================
   *  Deed tracker
   * =================================================================== */
  const DEED_GROUP_LABEL = Object.fromEntries(self.NT.deeds.GROUPS.map(([k, l]) => [k, l]));
  function deedCtx() {
    const mons = {};
    const cards = load(KEYS.mons, {}), mine = {};
    for (const f of Object.values(C.fights || {})) (mine[f.monster] ||= []).push(f);
    for (const name of Object.keys(cards)) { const win = self.NT.planner.winOf(name, cards, mine[name]); if (win != null) mons[name] = { win }; }
    return { level: (C.snap || load(KEYS.snap))?.level || 1, monsters: mons, fights: self.NT.deeds.fightRecord(C.fights) };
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
  onBody.click.push((e) => {
    const dr = e.target.closest('a.dl-row');
    if (dr && /^\/deeds/.test(path)) { e.preventDefault(); focusDeed(dr.dataset.deed); return true; }
  });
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
        if (e.target.closest('[data-hide]')) { C.cfg.deedPanelMin = !C.cfg.deedPanelMin; save(KEYS.cfg, C.cfg); renderDeedsPanel(); }
      });
    }
    const R = self.NT.deeds.renderGroups;
    const opts = { link: (id) => '#deed-' + id, icon: abs };
    const count = (k) => (groups[k] || []).length;
    const html = `<div class="top"><b>NullTools deed planner</b>
        <small>Lv ${deedCtx().level} · ${count('close')} almost done · ${count('quick')} quick wins · ${count('suited')} suited now</small>
        <button data-hide>${C.cfg.deedPanelMin ? 'Show' : 'Hide'}</button></div>
      ${C.cfg.deedPanelMin ? '' : `<div class="cols">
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
   *  Don't miss: deed progress you would otherwise lose or miss (shared/deednudges.js)
   * =================================================================== */
  const DN = self.NT.deedNudges;
  const seenNow = () => DN.addFights(DN.addDeeds(load(KEYS.deedSeen), load(KEYS.deeds)?.list), Object.values(C.fights || {}));
  function deedState() {
    const snap = C.snap || load(KEYS.snap) || {}, home = load(KEYS.home), pc = C.pc();
    return { deeds: load(KEYS.deeds)?.list || null, seen: load(KEYS.deedSeen), level: snap.level || 1, pets: load('nt_pets'), home,
      guildLive: self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory)),
      gold: pc.bankGold != null ? { bank: pc.bankGold, carried: pc.gold ?? 0 } : null };   // a Bank read more than a week ago is not trusted
  }
  // on every page: fold the fight log and deeds into the history; supporters: Player API at most once an hour
  async function refreshDeedSeen() {
    let seen = seenNow(); save(KEYS.deedSeen, seen);
    if (Date.now() - (seen.apiAt || 0) < 3600e3) return;
    const to = new Date().toISOString().slice(0, 10), from = '2026-12-05';
    const [hunting, consumables, profile] = await Promise.all(['hunting', 'consumables', 'profile'].map((section) => msg({ type: 'api', section, from, to }).catch(() => null)));
    if (![hunting, consumables, profile].some((a) => a && a.ok)) return;        // no key or offline: page data only, no message
    seen = DN.addApi(seenNow(), { hunting: hunting?.data, consumables: consumables?.data });
    seen.apiAt = Date.now(); save(KEYS.deedSeen, seen);
    const b = profile?.ok ? DN.bankFromProfile(profile.data) : null; if (b != null) save('nt_bankgold', { g: b, at: Date.now(), src: 'api' });
  }
  const dnRow = (n) => `<div class="dn-row${n.urgency >= 3 ? ' hot' : ''}"><span class="dn-t">${esc(n.text)}</span>` +
    (n.link ? `<a class="dn-go" href="${esc(abs(n.link))}">${esc(n.action)}</a>` : '') +
    `<button type="button" class="dn-x" data-dn-ignore="${esc(n.id)}" title="Ignore" aria-label="Ignore">✕</button></div>`;
  // Don't miss: only what has a deadline or would be lost (tips go below the deeds)
  function renderDontMiss(all) {
    if (C.cfg.mods.deeds === false) return '';
    all = (all || DN.list(deedState())).filter((n) => !n.tip);
    if (!all.length) return '';
    const open = C.dnOpen, shown = open ? all : all.slice(0, 3);
    return `<div class="dn"><div class="dn-h">Don't miss</div>${shown.map(dnRow).join('')}` +
      (all.length > 3 ? `<button type="button" class="dn-more" data-dn-more>${open ? 'Less' : `${all.length - 3} more`}</button>` : '') + '</div>';
  }
  // tips: deed progress with no hurry (a new ground for Wanderer, a boss for Every Crown, a supply kind to try)
  function renderDeedTips(all) {
    if (C.cfg.mods.deeds === false) return '';
    const tips = all.filter((n) => n.tip);
    return tips.length ? `<div class="dn dn-tips"><div class="dn-h">Tips for open deeds</div>${tips.map(dnRow).join('')}</div>` : '';
  }
  onBody.click.push((e) => {
    const x = e.target.closest('[data-dn-ignore]');
    if (x) { const s = load(KEYS.deedSeen) || DN.emptySeen(); s.ignored = { ...(s.ignored || {}), [x.dataset.dnIgnore]: 1 }; save(KEYS.deedSeen, s); C.redraw?.(true); return true; }
    if (e.target.closest('[data-dn-more]')) { C.dnOpen = !C.dnOpen; C.redraw?.(true); return true; }
  });

  function renderDeedsTab() {
    const groups = deedGroups(), all = C.cfg.mods.deeds === false ? [] : DN.list(deedState());
    if (!groups) return renderDontMiss(all) || '<div class="empty">Open the Deeds page once (or wait for the hourly check) so NullTools can read your deeds.</div>';
    return renderDontMiss(all) + self.NT.deeds.renderGroups(groups, { only: ['close', 'quick', 'suited', 'stretch'], limit: { close: 6, quick: 5, suited: 6, stretch: 3 },
      link: (id) => abs('deeds#deed-' + id), icon: abs, compact: true }) + renderDeedTips(all) +
      `<div class="note">Full planner with every deed on the <a class="lnk" href="${abs('deeds')}">Deeds page</a>.</div>`;
  }

  Object.assign(C, { deedsPage, renderDeedsPanel, renderDeedsTab, deedState, refreshDeedSeen });
})();
