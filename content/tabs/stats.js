/* NullTools – 📜 Log section, "Stats": a short version of the Items hub's hunting stats (gold, XP and loot per hour,
 * gold per day, best monsters), from the fight log NullTools already imports. Hunting time is an estimate (NT.stats). */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum } = NT;
  const { G, ic, link, load, msg, onBody, save, ui } = C;

  function valueFn() {
    const byName = {}, invBy = {};
    for (const p of Object.values(load(KEYS.prices, {}))) if (p?.name) byName[p.name] = p;
    for (const it of load(KEYS.inventory)?.items || []) invBy[it.name] = it;
    return (name) => NT.sellNow(byName[name], invBy[name], C.cfg);
  }
  function renderStatsTab() {
    if (!NT.stats) return '<div class="empty">Stats are not available.</div>';
    const range = ui.statsRange || '7d';
    const S = NT.stats.compute(C.fights, { range, valueOf: valueFn() });
    const t = S.tot;
    let h = `<div class="seg sm" style="margin-bottom:8px">${NT.stats.RANGES.map(([k, l]) => `<button data-srange="${k}" class="${k === range ? 'on' : ''}" aria-pressed="${k === range}">${l}</button>`).join('')}</div>`;
    if (!t.n) return h + `<div class="empty">No fights in this range yet. NullTools reads your Fight log in the background.</div>`;
    const ph = (v) => (v == null ? '—' : fmtNum(Math.round(v)));
    h += `<div class="grid">
      <div class="stat"><i>Fights</i><b>${fmtNum(t.n)}</b> <span class="sub">${Math.round((t.w / t.n) * 100)}% won</span></div>
      <div class="stat"><i>Gold / hour</i><b>${ph(t.goldH)}g</b></div>
      <div class="stat"><i>XP / hour</i><b>${ph(t.xpH)}</b></div>
      <div class="stat"><i>Loot value / hour</i><b>${ph(t.lootH)}g</b></div></div>
      <div class="sub">Hunting time ≈ ${(t.ms / 3600000).toFixed(1)} h in ${S.sessions} session${S.sessions === 1 ? '' : 's'} (an estimate: a pause over 20 minutes starts a new one).</div>`;
    const days = S.days.slice(-7);
    if (days.length > 1) {
      const mx = Math.max(1, ...days.map((d) => d.gold));
      h += `<h6>Gold per day</h6><div class="lg-bars" role="img" aria-label="Gold per day: ${esc(days.map((d) => `${d.key.slice(5)} ${d.gold}g`).join(', '))}">${days.map((d) =>
        `<i style="height:${Math.max(2, Math.round((d.gold / mx) * 100))}%" title="${esc(`${d.key}: ${fmtNum(d.gold)}g, ${d.n} fights`)}"></i>`).join('')}</div>
        <div class="lg-days">${days.map((d) => `<span>${esc(new Date(d.key + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' }))}</span>`).join('')}</div>`;
    }
    const best = S.mons.filter((m) => m.ms > 0 && m.n >= 3).sort((a, b) => (b.goldH || 0) + (b.lootH || 0) - (a.goldH || 0) - (a.lootH || 0)).slice(0, 4);
    if (best.length) h += `<h6>Best monsters (gold + loot per hour)</h6>` + best.map((m) => `<div class="kv"><span>${link(abs('hunting-grounds'), ic('monster', m.name) + esc(m.name), 'Hunting Grounds')}</span>
      <b>${G((m.goldH || 0) + (m.lootH || 0))}/h <span class="sub">${m.n} fights</span></b></div>`).join('');
    return h + `<div class="row-btns" style="margin-top:10px"><button data-act="stats">Full stats</button></div>`;
  }
  onBody.click.push((e) => {
    const b = e.target.closest('[data-srange]'); if (b) { ui.statsRange = b.dataset.srange; save(KEYS.ui, ui); C.redraw(true); return true; }
    if (e.target.closest('[data-act="stats"]')) { msg({ type: 'tierlist', view: 'stats' }); return true; }
    return false;
  });

  Object.assign(C, { renderStatsTab });
})();
