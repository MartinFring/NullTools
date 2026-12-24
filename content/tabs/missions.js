/* NullTools – 📋 Missions tab, plus mission progress from the battle page and the panel on the Adventurers' Guild page. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs } = NT;
  const { $, $$, load, path, save } = C;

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
  /* =====================================================================
   *  Adventurers' Guild missions
   * =================================================================== */
  const MSN = self.NT.missions;
  const missionLive = () => MSN.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
  const missionOpts = (compact) => ({ compact, icon: abs, link: abs, ctx: { monsters: load(KEYS.mons, {}), inv: load(KEYS.inventory), boons: load(KEYS.boons) } });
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
      sr.addEventListener('click', (e) => { if (e.target.closest('[data-hide]')) { C.cfg.missionPanelMin = !C.cfg.missionPanelMin; save(KEYS.cfg, C.cfg); renderGuildPanel(); } });
    }
    const html = `<div class="top"><b>NullTools mission planner</b><button data-hide>${C.cfg.missionPanelMin ? 'Show' : 'Hide'}</button></div>` +
      (C.cfg.missionPanelMin ? '' : MSN.render(missionLive(), missionOpts(false)));
    const card = host.shadowRoot.querySelector('.card');
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  const renderMissionsTab = () => MSN.render(missionLive(), missionOpts(false));

  Object.assign(C, { guildPage, readMissions, renderGuildPanel, renderMissionsTab });
})();
