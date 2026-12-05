/* NullTools – 🎯 Goals → My goals: your priority order, what you never do, and the suggestions you ignored.
 * The planner (shared/planner.js steer()) reads the same nt_goals record, so the window, popup and hub all follow it. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc } = NT;
  const { load, save, onBody, ui, redraw } = C;

  const goals = () => Object.assign({ prio: [], skip: {}, ignored: [] }, load(KEYS.goals, {}));
  function setGoals(g) { save(KEYS.goals, g); C.cache[KEYS.goals] = g; C.planCache = null; redraw(true); }
  let editOrder = false, toast = null;

  function renderGoalsTab() {
    const g = goals(), PL = self.NT.planner, order = PL.prioOf(g);
    const lbl = (k) => PL.PRIO.find((x) => x[0] === k)[1];
    let h = `<h6><span>Priorities</span></h6><div class="note" style="margin:0 0 6px">Suggestions for your top priorities come first. The default follows a normal day: spend energy, spend courage, then deal with what you got.</div><div class="gz">`;
    order.forEach((k, i) => {
      h += `<div class="zr"><span><b class="gn">${i + 1}</b>${esc(lbl(k))}${g.skip[k] ? ' <small>(you don\'t do this)</small>' : ''}</span>${editOrder ? `<div class="zb"><button type="button" data-gmv="${k}" data-d="-1" aria-label="Move ${esc(lbl(k))} up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-gmv="${k}" data-d="1" aria-label="Move ${esc(lbl(k))} down" ${i === order.length - 1 ? 'disabled' : ''}>↓</button></div>` : ''}</div>`;
    });
    h += `</div><div class="row-btns" style="margin-top:6px"><button type="button" data-gedit>${editOrder ? 'Done' : 'Change order'}</button></div>`;
    h += `<h6><span>I don't do</span></h6><div class="gz">${PL.SKIP.map(([k, l]) => `<label class="zt"><input type="checkbox" data-gskip="${k}" ${g.skip[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
      <div class="note" style="margin:2px 0 0">NullTools never suggests these.</div>`;
    h += `<h6><span>Ignored suggestions</span></h6>`;
    h += g.ignored.length
      ? g.ignored.map((x) => `<div class="zr"><span>${esc(x.title)}</span><div class="row-btns"><button type="button" data-gon="${esc(x.key)}">Turn on</button></div></div>`).join('')
      : '<div class="empty">Nothing ignored. Press ⋯ on a suggestion to ignore it.</div>';
    h += `<div class="mrow" style="margin-top:10px"><button type="button" class="ghost" data-greset>Reset my goals</button></div>`;
    return `<div class="cz">${h}</div>`;
  }

  // ⋯ on a suggestion: ignore it, or go to My goals
  function ignore(key, title) {
    const g = goals(); if (g.ignored.some((x) => x.key === key)) return;
    g.ignored = [...g.ignored, { key, title: String(title).replace(/<[^>]+>/g, '') }]; setGoals(g);
    showToast(`Ignored: ${title}. Turn it back on in Goals → My goals.`, () => { const h = goals(); h.ignored = h.ignored.filter((x) => x.key !== key); setGoals(h); });
  }
  function showToast(text, undo) {
    toast = { text, undo, at: Date.now() };
    const u = document.createElement('div'); u.className = 'trk-undo'; u.setAttribute('role', 'status');
    u.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
    u.querySelector('button').addEventListener('click', (ev) => { ev.stopPropagation(); toast = null; undo(); });
    C.body.prepend(u); setTimeout(() => { if (toast && Date.now() - toast.at >= 7900) { toast = null; u.remove(); } }, 8000);
  }
  const closeMenus = () => C.body.querySelectorAll('.rxm').forEach((m) => m.remove());

  onBody.click.push((e) => {
    const t = e.target;
    const rx = t.closest('[data-rx]');
    if (rx) {
      e.preventDefault(); e.stopPropagation();
      const had = rx.parentElement.querySelector('.rxm'); closeMenus(); if (had) return true;
      const m = document.createElement('div'); m.className = 'rxm'; m.setAttribute('role', 'menu');
      m.innerHTML = `<button type="button" role="menuitem" data-rxi>Ignore this suggestion</button><button type="button" role="menuitem" data-rxg>Change my goals</button>`;
      m.querySelector('[data-rxi]').addEventListener('click', (ev) => { ev.stopPropagation(); closeMenus(); ignore(rx.dataset.rx, rx.dataset.rt); });
      m.querySelector('[data-rxg]').addEventListener('click', (ev) => { ev.stopPropagation(); closeMenus(); C.goView('mygoals'); });
      rx.parentElement.appendChild(m); m.querySelector('button').focus();
      return true;
    }
    if (!t.closest('.rxm')) closeMenus();
    const g = goals();
    const mv = t.closest('[data-gmv]');
    if (mv) { const o = self.NT.planner.prioOf(g), i = o.indexOf(mv.dataset.gmv), j = i + +mv.dataset.d; if (j < 0 || j >= o.length) return true;
      [o[i], o[j]] = [o[j], o[i]]; g.prio = o; setGoals(g); C.body.querySelector(`[data-gmv="${mv.dataset.gmv}"][data-d="${mv.dataset.d}"]`)?.focus(); return true; }
    if (t.closest('[data-gedit]')) { editOrder = !editOrder; redraw(true); return true; }
    const sk = t.closest('[data-gskip]'); if (sk) { g.skip = { ...g.skip, [sk.dataset.gskip]: sk.checked }; setGoals(g); return true; }
    const on = t.closest('[data-gon]'); if (on) { g.ignored = g.ignored.filter((x) => x.key !== on.dataset.gon); setGoals(g); return true; }
    if (t.closest('[data-greset]')) { const old = JSON.stringify(g); setGoals({ prio: [], skip: {}, ignored: [] }); showToast('Goals reset to the default.', () => setGoals(JSON.parse(old))); return true; }
    return false;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && C.body?.querySelector('.rxm')) closeMenus(); });

  // the ⋯ button that goes next to a suggestion
  const rxBtn = (r) => `<button type="button" class="rx" data-rx="${esc(r.key || self.NT.planner.recKey(r))}" data-rt="${esc(String(r.title).replace(/<[^>]+>/g, ''))}" aria-haspopup="menu" aria-label="More options for this suggestion" title="Ignore or change your goals">⋯</button>`;

  Object.assign(C, { renderGoalsTab, rxBtn });
})();
