/* NullTools – ⭐ Tracker tab: your tracking / shopping list. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum } = NT;
  const { ic, load, onBody, save, redraw, saveUi } = C;

  /* =====================================================================
   *  ⭐ Tracker – your tracking / shopping list (shared with the Items hub's Tracked view)
   * =================================================================== */
  const catalogItems = () => Object.values(load(KEYS.shops)?.items || {});
  const recipeNamed = (n) => catalogItems().find((x) => x.name === n) || Object.values(load(KEYS.tracked, {}) || {}).find((x) => x.name === n) || null;
  function trackSet(r, qty) {
    const t = self.NT.items.trackSet(load(KEYS.tracked, {}), r, Math.max(0, Math.min(9999, qty | 0)));
    save(KEYS.tracked, t); self.NT.items.setTracked(t); C.planCache = null;
  }
  function trackKit(list) {
    let t = load(KEYS.tracked, {}) || {};
    for (const { name, qty } of list) { const r = recipeNamed(name); if (r) t = self.NT.items.trackSet(t, r, Math.max(qty, self.NT.items.trackedQty(t, name))); }
    save(KEYS.tracked, t); self.NT.items.setTracked(t); C.planCache = null;
  }
  let trkUndo = null;
  function renderTrackTab() {
    const T = load(KEYS.tracked, {}) || {}, list = Object.values(T);
    const have = {}; for (const it of load(KEYS.inventory)?.items || []) have[it.name] = (have[it.name] || 0) + (it.qty || 0);
    const goldOf = self.NT.items.goldOf, gold = load(KEYS.gold)?.g ?? C.snap?.gold ?? null;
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
    const farm = self.NT.items.farmList({ have, skills: load(KEYS.skills)?.skills, level: C.snap?.level }).filter((m) => m.miss > 0);
    self.NT.items.setTracked(T);
    if (farm.length) h += `<h6><span>Materials to get</span></h6><ul class="trk-m">${farm.map((m) => `<li>${ic('item', m.name)}<span><b>${fmtNum(m.miss)}× ${esc(m.name)}</b>${m.have ? ` <span class="sub">(have ${fmtNum(m.have)})</span>` : ''}<small>${esc(m.src?.text || 'Marketplace')}${m.canGather === false ? ' – skill too low for now' : ''}</small></span></li>`).join('')}</ul>`;
    // add anything the shops sell
    const names = catalogItems().map((x) => x.name).sort();
    h += `<div class="trk-add"><input list="nt-trk-names" placeholder="Add an item from the shops…" data-trkname aria-label="Item to track"><input type="number" min="1" value="1" data-trkn aria-label="How many"><button data-trkadd>Add</button>
      <datalist id="nt-trk-names">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>${names.length ? '' : '<div class="sub">Open the shops once so NullTools knows what they sell.</div>'}`;
    return h + `</section><div class="row-btns" style="margin-top:8px"><button data-act="tracked">Open in the Items hub</button></div>`;
  }
  onBody.change.push((e) => {
    const inp = e.target.closest('[data-trkset]'); if (!inp) return;
    const t = (load(KEYS.tracked, {}) || {})[inp.closest('.trk').dataset.key]; if (t) { trackSet(t, +inp.value || 0); redraw(true); }
  });
  onBody.input.push((e) => { if (e.target.matches?.('[data-trkname]')) e.target.setCustomValidity(''); });
  onBody.click.push((e) => {
    const tk = e.target.closest('[data-trkkit]'); if (tk) { e.preventDefault(); try { trackKit(JSON.parse(tk.dataset.trkkit)); } catch (er) {} saveUi(); redraw(true); return true; }
    const tq = e.target.closest('[data-trkq],[data-trkdel]');
    if (tq) { const row = tq.closest('.trk'), t = (load(KEYS.tracked, {}) || {})[row.dataset.key]; if (t) trackSet(t, tq.hasAttribute('data-trkdel') ? 0 : (t.qty || 1) + +tq.dataset.trkq); redraw(true); return true; }
    if (e.target.closest('[data-trkclear]')) { const have = {}; for (const it of load(KEYS.inventory)?.items || []) have[it.name] = (have[it.name] || 0) + (it.qty || 0);
      const before = load(KEYS.tracked, {}) || {};
      const t = Object.fromEntries(Object.entries(before).filter(([, v]) => (have[v.name] || 0) < (v.qty || 1)));
      trkUndo = { list: before, n: Object.keys(before).length - Object.keys(t).length, at: Date.now() };
      save(KEYS.tracked, t); self.NT.items.setTracked(t); C.planCache = null; redraw(true); setTimeout(() => { if (trkUndo && Date.now() - trkUndo.at >= 10000) { trkUndo = null; redraw(true); } }, 10100); return true; }
    if (e.target.closest('[data-trkundo]')) { if (trkUndo) { save(KEYS.tracked, trkUndo.list); self.NT.items.setTracked(trkUndo.list); trkUndo = null; C.planCache = null; redraw(true); } return true; }
    if (e.target.closest('[data-trkadd]')) { const box = e.target.closest('.trk-add'), n = box.querySelector('[data-trkname]').value.trim(), q = +box.querySelector('[data-trkn]').value || 1, r = recipeNamed(n);
      if (r) { trackSet(r, self.NT.items.trackedQty(load(KEYS.tracked, {}), r.name) + q); redraw(true); } else box.querySelector('[data-trkname]').setCustomValidity('Pick an item from the list'), box.querySelector('[data-trkname]').reportValidity(); return true; }
  });

  Object.assign(C, { renderTrackTab, trackSet });
})();
