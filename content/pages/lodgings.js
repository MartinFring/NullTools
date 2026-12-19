/* NullTools – Lodgings page: remember your home (for the training maths) and a "Track as goal" tick box on every home for sale.
 * Ticking a home makes "Save gold for it" your main goal in Goals › My goals. Reads the page only; never buys anything. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS } = NT;
  const { load, save, path } = C;
  const num = (t) => { const m = String(t || '').match(/([\d.,]+)\s*([km])?/i); if (!m) return null; const n = parseFloat(m[1].replace(/,/g, '')); return Math.round(n * ({ k: 1e3, m: 1e6 }[(m[2] || '').toLowerCase()] || 1)); };

  function lodgingsPage() {
    if (!/^\/lodgings\/?$/.test(path)) return;
    const name = document.querySelector('.lodge-head h2')?.textContent.trim();
    let maxFocus = null;
    for (const d of document.querySelectorAll('.lodge-facts > div')) if (/max focus/i.test(d.textContent)) maxFocus = num(d.querySelector('b')?.textContent);
    if (name) save(KEYS.home, { name, maxFocus, at: Date.now(), ...(NT.deedNudges?.parseUpkeep(document.documentElement.outerHTML) || { upkeepShare: 0, dueAt: null }) });
    const goals = () => Object.assign({ prio: [], skip: {}, ignored: [] }, load(KEYS.goals, {}));
    for (const card of document.querySelectorAll('.school-card')) {
      if (card.classList.contains('school-mine')) continue;
      const home = card.querySelector('.school-top b')?.textContent.trim(); if (!home) continue;
      const price = (NT.goals?.homeBy(home)?.price) || num(card.querySelector('.small.muted span[title]')?.textContent || '');
      let lab = card.querySelector('.nt-trk-home');
      if (!lab) {
        lab = document.createElement('label'); lab.className = 'nt-trk-home';
        lab.style.cssText = 'display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;color:#d9b56a;cursor:pointer;border-top:1px dashed rgba(217,164,65,.35);padding-top:5px';
        lab.innerHTML = '<input type="checkbox" style="accent-color:#d9a441;margin:0"> <span>🎯 Track as goal (NullTools)</span>';
        lab.querySelector('input').addEventListener('change', (e) => {
          const g = goals();
          if (e.target.checked) g.main = { type: 'gold', gold: price, label: home, home };
          else if (g.main?.home === home) delete g.main;
          save(KEYS.goals, g); C.planCache = null; refresh();
          if (C.redraw) C.redraw(true);
        });
        card.appendChild(lab);
      }
      lab.title = price ? `Save ${NT.fmtNum ? NT.fmtNum(price) : price}g for ${home}. Shown in NullTools › Goals.` : '';
    }
    refresh();
    function refresh() { const g = goals(); for (const l of document.querySelectorAll('.nt-trk-home')) l.querySelector('input').checked = g.main?.home === l.closest('.school-card').querySelector('.school-top b')?.textContent.trim(); }
  }

  Object.assign(C, { lodgingsPage });
})();
