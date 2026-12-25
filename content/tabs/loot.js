/* NullTools – 📜 Loot tab: the loot & drop log from your Fight log (imported automatically by the background). */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum, parseFightLog } = NT;
  const { FALLBACK, ic, itemHref, link, load, msg, onBody, save, wikiRegion, redraw } = C;

  function mergeFightsFromPage() {
    const { rows } = parseFightLog(document.documentElement.outerHTML);
    let added = 0;
    for (const f of rows) { delete f.icon; if (!C.fights[f.id]) { C.fights[f.id] = f; added++; } }
    if (added) save(KEYS.fights, C.fights);
  }
  let syncing = false;
  async function syncFights(full) {
    syncing = true; redraw(true);
    await msg({ type: 'syncFights', full });
    syncing = false; redraw(true);
  }
  const syncMsgText = () => load(KEYS.syncStatus, {}).fights?.msg || '';
  function lootStats(range = C.cfg.lootRange) {
    const minTs = range === '24h' ? Date.now() - 86400000 : range === '7d' ? Date.now() - 7 * 86400000 : 0;
    const per = {}; const tot = { n: 0, w: 0, gold: 0, xp: 0 };
    for (const f of Object.values(C.fights)) {
      if (minTs && (!f.ts || f.ts < minTs)) continue;
      const m = (per[f.monster] ||= { n: 0, w: 0, gold: 0, xp: 0, drops: {}, region: f.region });
      m.n++; tot.n++;
      if (f.won) { m.w++; tot.w++; }
      m.gold += f.gold; m.xp += f.xp; tot.gold += f.gold; tot.xp += f.xp;
      for (const it of f.items) m.drops[it.name] = (m.drops[it.name] || 0) + it.n;
    }
    return { per, tot };
  }
  function exportCsv() {
    const rows = [['id', 'time', 'monster', 'region', 'result', 'gold', 'xp', 'items']];
    for (const f of Object.values(C.fights).sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
      rows.push([f.id, f.ts ? new Date(f.ts).toISOString() : '', f.monster, f.region, f.result, f.gold, f.xp, f.items.map((i) => `${i.n}x ${i.name}`).join('; ')]);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `nullvald-fights-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function renderLoot() {
    const { per, tot } = lootStats();
    let h = `<div class="row-btns">
        <select data-cfg="lootRange" aria-label="Which fights to show"><option value="all">All time</option><option value="7d">Last 7 days</option><option value="24h">Last 24h</option></select>
        <button data-act="sync" ${syncing ? 'disabled' : ''} title="Check for new fights now">Sync now</button>
        <button data-act="syncall" ${syncing ? 'disabled' : ''} title="Re-read every page of your Fight log">Re-import all</button>
        <button data-act="csv">CSV</button></div>
      <div class="note">${esc(syncMsgText() || `${Object.keys(C.fights).length} fights stored.`)} Imported automatically.</div>`;
    if (!tot.n) return h + '<div class="empty">No fights yet – the first import runs automatically in the background.</div>';
    // the same hunting time as Stats (time in sessions, not the hours between them), so both views show one gold / hour
    const goldH = NT.stats.compute(C.fights, { range: C.cfg.lootRange }).tot.goldH;
    h += `<div class="grid">
      <div class="stat"><i>Fights</i><b>${tot.n}</b></div>
      <div class="stat"><i>Win rate</i><b>${Math.round((tot.w / tot.n) * 100)}%</b></div>
      <div class="stat"><i>Gold</i><b>${ic('item', '', FALLBACK.gold)}${NT.fmtGold(tot.gold)}</b></div>
      <div class="stat"><i>XP</i><b>${fmtNum(tot.xp)}</b></div>
      <div class="stat"><i>Avg gold/fight</i><b>${(tot.gold / tot.n).toFixed(1)}g</b></div>
      <div class="stat"><i>Gold / hour</i><b>${goldH == null ? '–' : fmtNum(Math.round(goldH)) + 'g'}</b></div></div>`;
    const allDrops = {};
    for (const m of Object.values(per)) for (const [d, c] of Object.entries(m.drops)) allDrops[d] = (allDrops[d] || 0) + c;
    const dl = Object.entries(allDrops).sort((a, b) => b[1] - a[1]);
    if (dl.length) h += '<h6>Loot collected</h6><div class="loot">' + dl.map(([d, c]) =>
      `<a class="chip" href="${esc(itemHref(d))}"${self.NT.itemTip.attr(d)}>${ic('item', d, FALLBACK.item)}<b>${c}</b> ${esc(d)}</a>`).join('') + '</div>';
    h += '<h6>Per monster</h6>';
    for (const [name, m] of Object.entries(per).sort((a, b) => b[1].n - a[1].n)) {
      const drops = Object.entries(m.drops).sort((a, b) => b[1] - a[1]);
      h += `<details class="mon"><summary><span>${link(abs('hunting-grounds'), ic('monster', name) + esc(name), 'Go to the Hunting Grounds', wikiRegion(m.region))}</span>
        <span>${m.n} · ${Math.round((m.w / m.n) * 100)}% · ${(m.gold / m.n).toFixed(0)}g</span></summary>
        <div class="kv"><span>Avg XP / fight</span><b>${(m.xp / m.n).toFixed(1)}</b></div>
        ${drops.length ? drops.map(([d, c]) => `<div class="kv"><span>${link(itemHref(d), `<span${self.NT.itemTip.attr(d)}>` + ic('item', d, FALLBACK.item) + esc(d) + '</span>', 'Show in your inventory')}</span><b>${c} · ${((c / m.w || 0) * 100).toFixed(1)}%</b></div>`).join('')
          : '<div class="empty">No drops yet.</div>'}</details>`;
    }
    return h + '<div class="note">Drop rate = drops per won fight.</div>';
  }
  onBody.click.push((e) => {
    const t = e.target.closest('button[data-act]'); if (!t) return;
    if (t.dataset.act === 'sync') { syncFights(false); return true; }
    if (t.dataset.act === 'syncall') { syncFights(true); return true; }
    if (t.dataset.act === 'csv') { exportCsv(); return true; }
  });
  onBody.change.push((e) => {
    if (e.target.dataset.cfg === 'lootRange') { C.cfg.lootRange = e.target.value; save(KEYS.cfg, C.cfg); redraw(true); }
  });

  Object.assign(C, { lootStats, mergeFightsFromPage, renderLoot });
})();
