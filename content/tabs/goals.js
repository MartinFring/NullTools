/* NullTools – 🎯 Goals → My goals: your priority order, what you never do, and the suggestions you ignored.
 * The planner (shared/planner.js steer()) reads the same nt_goals record, so the window, popup and hub all follow it. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc } = NT;
  const { load, save, onBody, ui, redraw } = C;

  const goals = () => Object.assign({ prio: [], skip: {}, ignored: [] }, load(KEYS.goals, {}));
  function setGoals(g) { save(KEYS.goals, g); redraw(true); }   // saving rebuilds the Player context, so the planner follows
  let toast = null;
  const GOAL_TYPES = [['zone', 'Reach the next hunting ground'], ['level', 'Reach a level'], ['gold', 'Save gold for something']];

  // everything the goal maths needs, from what NullTools has already read
  function goalCtx() {
    const pc = C.pc(), P = C.plannerNow(), snap = C.snap || load(KEYS.snap) || {}, bars = snap.bars || {}, G = self.NT.goals;
    const home = load(KEYS.home), train = load(KEYS.train), jb = P.jump?.cur || P.jump?.best;
    const stat = G.statOptions({ maxFocus: bars.focus?.max || home?.maxFocus, home, prog: train?.prog || 1, energyMax: bars.energy?.max,
      energyDay: G.perDay(bars.energy), jump: jb ? { extra: jb.extra, cost: jb.cost } : null, gold: pc.funds });
    return { level: snap.level, xp: snap.xp, bars, gold: pc.funds, hunts: P.hunts, region: P.region, nextRegion: P.nextRegion, stat, home, train, pc };
  }

  function goalHtml(g) {
    const G = self.NT.goals, m = g.main || {}, ctx = goalCtx(), out = G.plan(m, ctx);
    let h = `<h6><span>My main goal</span></h6><div class="gpick" role="radiogroup" aria-label="Main goal">`;
    h += GOAL_TYPES.map(([k, l]) => `<button type="button" role="radio" aria-checked="${m.type === k}" class="${m.type === k ? 'on' : ''}" data-gtype="${k}">${esc(l)}</button>`).join('');
    h += `</div>`;
    if (m.type === 'level') h += `<label class="gin">Level <input type="number" min="${(ctx.level || 1) + 1}" max="100" value="${esc(m.level || (ctx.level || 1) + 1)}" data-gnum="level"></label>`;
    if (m.type === 'gold') h += `<div class="gin"><label>Gold <input type="number" min="0" step="1000" value="${esc(m.gold || '')}" data-gnum="gold" placeholder="100000"></label><label>for <input type="text" value="${esc(m.label || '')}" data-gtxt="label" placeholder="a new home"></label></div>`;
    if (!m.type) return h + `<div class="note">Pick one. NullTools then puts what gets you there first in Now and the advice in each section.</div>`;
    h += `<div class="gplan"><b class="gt">🎯 ${esc(out.title || '')}${out.days ? ` <small>≈ ${esc(G.days(out.days))}</small>` : ''}</b>`;
    for (const f of out.facts) h += `<div class="gf">${esc(f)}</div>`;
    if (out.steps.length) h += `<ol class="gs">${out.steps.map((s) => `<li><b>${esc(s.t)}</b><small>${esc(s.s || '')}${s.where ? ` · 📍 ${esc(s.where)}` : ''}</small></li>`).join('')}</ol>`;
    for (const u of out.unknown) h += `<div class="gf dim">ⓘ ${esc(u)}</div>`;
    return h + `</div>`;
  }

  // happy jump vs next programme vs a better home: what a day of training gains per gold
  function statHtml(g) {
    const G = self.NT.goals, ctx = goalCtx(), S = ctx.stat;
    let h = `<h6><span>Where gold buys the most training</span></h6>`;
    if (!S) return h + C.emptyGo('Open the Training Hall once so NullTools knows your focus and programme.', 'training-hall', 'Open Training Hall');
    if (!S.opts.length) h += `<div class="empty">Nothing to compare yet.</div>`;
    h += S.opts.map((o, i) => `<div class="zr gso${i === 0 ? ' best' : ''}"><span>${i === 0 ? '<b class="gbest">Best value</b> ' : ''}${esc(o.name)}<small>${esc(G.statLine(o))} · ${Number.isFinite(o.per30) ? esc(G.gold(o.per30)) + ' per extra session over 30 days' : '–'}${o.price ? (o.afford ? ' · you can afford it' : '') : ''}</small></span>${o.price ? `<div class="row-btns"><button type="button" data-gsave="${i}" ${g.main?.type === 'gold' && g.main.label === o.name ? 'disabled' : ''}>${g.main?.type === 'gold' && g.main.label === o.name ? 'Your goal' : 'Save for it'}</button></div>` : ''}</div>`).join('');
    const notes = [];
    if (!S.homeKnown) notes.push(`<a href="${esc(NT.abs('lodgings'))}">Open Lodgings once</a> to compare homes too.`);
    else if (!S.improvementsKnown) notes.push(`<a href="${esc(NT.abs('lodgings'))}">Open Lodgings once more</a> so NullTools sees your improvements.`);
    if (S.noGain?.length) notes.push(`${esc(S.noGain.join(' and '))} would give you no more focus than you have now: your improvements stay behind when you move.`);
    if (!ctx.train?.prog) notes.push('Open the Training Hall once so your programme counts.');
    notes.push('Counted as if you train all your energy every day. A programme is paid once and lasts. A home or improvement costs the quarter you lose when you move or sell, plus upkeep every day.');
    return h + `<div class="note">${notes.join(' ')}</div>`;
  }

  function renderGoalsTab() {
    const g = goals(), PL = self.NT.planner;
    let h = goalHtml(g);   // where gold buys the most training: Training › Programme (v0.61)
    h += `<h6><span>I don't do</span></h6><div class="gz">${PL.SKIP.map(([k, l]) => `<label class="zt"><input type="checkbox" data-gskip="${k}" ${g.skip[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
      <div class="note" style="margin:2px 0 0">NullTools never suggests these.</div>`;
    h += `<h6><span>Ignored suggestions</span></h6>`;
    h += g.ignored.length
      ? g.ignored.map((x) => `<div class="zr"><span>${esc(x.title)}</span><div class="row-btns"><button type="button" data-gon="${esc(x.key)}">Turn on</button></div></div>`).join('')
      : '<div class="empty">Nothing ignored. Press ⋯ on a suggestion to ignore it.</div>';
    const kept = load(KEYS.keepAll, []);
    h += `<h6><span>Items I keep all of</span></h6>`;
    h += kept.length
      ? kept.map((n) => `<div class="zr"><span>${esc(n)}</span><div class="row-btns"><button type="button" data-keepall="${esc(n)}" data-on="0">Follow advice</button></div></div>`).join('')
      : '<div class="empty">None. Press Keep all on an item (Items › Keep or sell, or the Library) and NullTools stops suggesting to sell it.</div>';
    h += `<div class="mrow" style="margin-top:10px"><button type="button" class="ghost" data-greset>Reset my goals</button></div>`;
    return `<div class="cz">${h}</div>`;
  }

  // ⋯ on a suggestion: ignore it, or go to My goals
  function ignore(key, title) {
    const g = goals(); if (g.ignored.some((x) => x.key === key)) return;
    const plain = NT.textOf(title);
    g.ignored = [...g.ignored, { key, title: plain }]; setGoals(g);
    showToast(`Ignored: ${plain}. Turn it back on in Goals → My goals.`, () => { const h = goals(); h.ignored = h.ignored.filter((x) => x.key !== key); setGoals(h); });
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
    const ty = t.closest('[data-gtype]');
    if (ty) { const k = ty.dataset.gtype; g.main = g.main?.type === k ? g.main : { type: k }; if (k === 'level') g.main.level = g.main.level || ((C.snap?.level || 1) + 1); setGoals(g); return true; }
    const sv = t.closest('[data-gsave]');
    if (sv) { const o = goalCtx().stat?.opts[+sv.dataset.gsave]; if (!o) return true; const old = JSON.stringify(g);
      g.main = { type: 'gold', gold: Math.round(o.price), label: o.name, ...(o.kind === 'home' ? { home: o.name } : {}) }; setGoals(g);
      showToast(`Goal: save ${self.NT.goals.gold(o.price)} for ${o.name}.`, () => setGoals(JSON.parse(old))); return true; }
    const sk = t.closest('[data-gskip]'); if (sk) { g.skip = { ...g.skip, [sk.dataset.gskip]: sk.checked }; setGoals(g); return true; }
    const on = t.closest('[data-gon]'); if (on) { g.ignored = g.ignored.filter((x) => x.key !== on.dataset.gon); setGoals(g); return true; }
    if (t.closest('[data-greset]')) { const old = JSON.stringify(g); setGoals({ prio: [], skip: {}, ignored: [] }); showToast('Goals reset to the default.', () => setGoals(JSON.parse(old))); return true; }
    return false;
  });
  onBody.change.push((e) => {
    const t = e.target, g = goals();
    if (t.matches?.('[data-gnum]')) { const v = Math.max(0, Math.round(+t.value || 0)); g.main = { ...(g.main || {}), [t.dataset.gnum]: v }; setGoals(g); return true; }
    if (t.matches?.('[data-gtxt]')) { g.main = { ...(g.main || {}), [t.dataset.gtxt]: t.value.trim().slice(0, 60) }; delete g.main.home; setGoals(g); return true; }
    return false;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && C.body?.querySelector('.rxm')) closeMenus(); });

  // the ⋯ button that goes next to a suggestion
  const rxBtn = (r) => `<button type="button" class="rx" data-rx="${esc(r.key || self.NT.planner.recKey(r))}" data-rt="${esc(NT.textOf(r.title))}" aria-haspopup="menu" aria-label="More options for this suggestion" title="Ignore or change your goals">⋯</button>`;

  // Training › Programme: where gold buys the most training
  const renderProgrammeTab = () => statHtml(goals());
  Object.assign(C, { renderGoalsTab, renderProgrammeTab, rxBtn, showToast });
})();
