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

  /* Player API (supporters): the game's own numbers for the same range. The key never comes here: the background asks the
   * game and sends back only the answer. Until we've seen real answers, every number field is summed and shown by name. */
  const API_SECTIONS = [['experience', 'Experience'], ['money', 'Gold'], ['hunting', 'Hunting'], ['training', 'Training'], ['gathering', 'Gathering']];
  let apiState = { range: null, res: null, loading: false };
  function apiRange(range) {
    const A = NT.api, days = range === '24h' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 366;
    const r = A.range(days);
    if (r.from < '2026-12-12') r.from = '2026-12-12';   // the API's history starts on 12 Dec 2026
    return r;
  }
  async function loadApi(range, force) {
    if (!NT.api || apiState.loading) return;
    apiState = { range, res: apiState.range === range ? apiState.res : null, loading: true };
    const { from, to } = apiRange(range), res = {};
    for (const [sec] of API_SECTIONS) {
      res[sec] = await msg({ type: 'api', section: sec, from, to, force: !!force }) || { ok: false, error: 'offline' };
      if (!res[sec].ok && ['no_key', 'bad_key', 'supporter_required', 'too_many_calls'].includes(res[sec].error)) break;
    }
    apiState = { range, res, loading: false, at: Date.now() };
    C.redraw(true);
  }
  function apiCard(range) {
    if (!NT.api || ui.apiCard === false) return '';
    if (apiState.range !== range && !apiState.loading) { loadApi(range); return ''; }
    const res = apiState.res;
    if (!res) return '';
    const first = Object.values(res)[0];
    if (first && !first.ok && first.error === 'no_key') return `<div class="sub" style="margin:2px 0 8px">Supporter? Add your Player API key in <a href="#" data-act="api-set">⚙ Settings</a> to see the game's own numbers here. <a href="#" data-act="api-hide" title="Hide this line">Hide</a></div>`;
    if (first && !first.ok) return `<div class="sub" style="margin:2px 0 8px">Player API: ${esc(NT.api.errorText(first.error, first.message))}</div>`;
    let h = `<details class="apic"${ui.apiOpen ? ' open' : ''}><summary><b>From the game (Player API)</b> <span class="sub">${esc(range === 'all' ? 'since 12 Dec' : range)}</span></summary>`;
    let any = false;
    for (const [sec, title] of API_SECTIONS) {
      const r = res[sec]; if (!r) continue;
      if (!r.ok) { h += `<div class="kv"><span>${esc(title)}</span><span class="sub">${esc(NT.api.errorText(r.error, r.message))}</span></div>`; continue; }
      const days = NT.api.daysOf(r.data), sum = NT.api.sumDays(days);
      const rows = Object.entries(sum).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
      if (!rows.length) { h += `<div class="kv"><span>${esc(title)}</span><span class="sub">nothing in this range</span></div>`; continue; }
      any = true;
      h += `<div class="kv"><span><b>${esc(title)}</b></span><span class="sub">${days.length} day${days.length === 1 ? '' : 's'}</span></div>`
        + rows.map(([k, v]) => `<div class="kv"><span class="sub">${esc(NT.api.label(k))}</span><b>${fmtNum(Math.round(v * 100) / 100)}</b></div>`).join('');
    }
    return h + `<div class="sub" style="margin-bottom:8px">Days are UTC, the game's time. History starts 12 Dec 2026. <button type="button" class="kab" data-act="api-reload" title="Ask the game again (at most once a minute)">↻ Refresh</button></div></details>`;
  }

  function renderStatsTab() {
    if (!NT.stats) return '<div class="empty">Stats are not available.</div>';
    const range = ui.statsRange || '7d';
    const S = NT.stats.compute(C.fights, { range, valueOf: valueFn() });
    const t = S.tot;
    let h = `<div class="seg sm" style="margin-bottom:8px">${NT.stats.RANGES.map(([k, l]) => `<button data-srange="${k}" class="${k === range ? 'on' : ''}" aria-pressed="${k === range}">${l}</button>`).join('')}</div>`;
    if (!t.n) return h + `<div class="empty">No fights in this range yet. NullTools reads your Fight log in the background.</div>` + apiCard(range);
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
    return h + apiCard(range) + `<div class="row-btns" style="margin-top:10px"><button data-act="stats">Full stats</button></div>`;
  }
  onBody.click.push((e) => {
    const sm = e.target.closest('details.apic > summary'); if (sm) { ui.apiOpen = !sm.parentElement.open; save(KEYS.ui, ui); return false; }
    const b = e.target.closest('[data-srange]'); if (b) { ui.statsRange = b.dataset.srange; save(KEYS.ui, ui); C.redraw(true); return true; }
    if (e.target.closest('[data-act="stats"]')) { msg({ type: 'tierlist', view: 'stats' }); return true; }
    if (e.target.closest('[data-act="api-set"]')) { e.preventDefault(); msg({ type: 'options' }); return true; }
    if (e.target.closest('[data-act="api-hide"]')) { e.preventDefault(); ui.apiCard = false; save(KEYS.ui, ui); C.redraw(true); return true; }
    if (e.target.closest('[data-act="api-reload"]')) { apiState.range = null; loadApi(ui.statsRange || '7d', true); return true; }
    return false;
  });

  // the key was saved or removed in Settings: ask again next time Stats shows
  const apiReset = () => { apiState = { range: null, res: null, loading: false }; };
  Object.assign(C, { renderStatsTab, apiReset });
})();
