/* NullTools – Gathering page: the next tool upgrade under each skill tile. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS } = NT;
  const { load, msg, path } = C;

  /* =====================================================================
   *  Gathering page: next tool upgrade under each skill tile
   * =================================================================== */
  function gatheringPage() {
    if (!/^\/gathering\/?$/.test(path)) return;
    const prices = {}; for (const p of Object.values(load(KEYS.prices, {}))) if (p?.name) prices[p.name] = p;
    const plans = self.NT.items.toolPlan({ catalog: load(KEYS.shops), skills: load(KEYS.skills)?.skills, inv: load(KEYS.inventory),
      gold: load(KEYS.gold)?.g ?? C.snap?.gold ?? null, priceOf: (n) => self.NT.marketValue(prices[n]) });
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

  Object.assign(C, { gatheringPage });
})();
