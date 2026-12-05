/* NullTools – ⏱ Overview tab: bars, status chips, cooldowns and the training line. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, clock, esc, fmtDur, nextQuarterHour, now, projectBar } = NT;
  const { load, plannerNow } = C;

  function renderMeters() {
    const s = C.snap || load(KEYS.snap); const t = now();
    if (!s?.bars) return '<div class="empty">Top bar not found.</div>';
    const card = {}; let h = '';
    if (C.cfg.mods.planner !== false) {
      try {
        const r = plannerNow().recs[0];
        if (r) {
          const tl = r.link === 'tool' || r.link === 'tierlist';
          const href = tl ? '#' : abs(r.link || '');
          const dest = { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[r.link] || (tl ? 'NullTools' : 'it');
          const rp = self.NT.planner.recParts(r, { noCat: true, full: true });
          card.next = `<div class="nextup" data-cat="${esc(r.cat)}">${rp.icon}<div class="pm"><small class="up">Next up · ${esc(self.NT.planner.CAT[r.cat] || '')}</small>${rp.title}${rp.why}
            <a class="go" href="${esc(href)}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''}>Go to ${esc(dest)} →</a></div>${C.rxBtn ? C.rxBtn(r) : ''}</div>`;
        }
      } catch (e) { /* planner optional */ }
    }
    const META = { energy: ['⚡', 'Energy'], courage: ['🔥', 'Courage'], health: ['❤️', 'Health'], focus: ['🎯', 'Focus'] };
    h = '<div class="tiles">';
    for (const key of ['energy', 'courage', 'health', 'focus']) {
      const b = s.bars[key]; if (!b) continue;
      const p = projectBar(b, t); const full = p.cur >= b.max;
      h += `<a class="tile ${key} ${full ? 'full' : ''}" href="${esc(abs(b.href))}" title="${esc(`${b.label}: ${p.cur}/${b.max}${p.fullAt ? ' · full at ' + clock(p.fullAt) : ''} – click to open where you spend it`)}">
        <span class="tl1">${META[key][0]} ${esc(META[key][1])}</span>
        <span class="big">${p.cur}<small>/${b.max}</small></span>
        <span class="tb"><i style="width:${Math.min(100, (p.cur / b.max) * 100)}%"></i></span>
        <span class="tl2">${full ? (p.over ? `FULL +${p.over}` : 'FULL') : 'full in ' + fmtDur(p.fullAt - t)}</span></a>`;
    }
    card.bars = h + '</div>';
    // status chips – everything that needs you, at a glance
    const chips = [];
    try {
      const L = self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 Missions <span class="cb">${L.ready} ready</span></a>`);
      else if (L && !L.stale) chips.push(`<a class="chip" href="${abs('adventurers-guild')}">📜 ${L.handed}/${L.total} missions</a>`);
      else if (L?.stale) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 New missions</a>`);
    } catch (e) { /* */ }
    const pk = C.bag?.slots ? C.bag : load('nt_pack');
    chips.push(`<a class="chip" href="#" data-gotab="bag">🎒 Pack ${pk?.slots ? `${pk.used}/${pk.slots}` : '–'}</a>`);
    const bst = s.cds?.booster; const bLeft = bst?.end ? Math.max(0, bst.end - t) : 0;
    if (bLeft) chips.push(`<a class="chip" href="${abs('inventory')}">🍯 Boosters: ${fmtDur(bLeft)}</a>`);
    card.chips = `<div class="chips">${chips.join('')}</div>`;
    if (C.cfg.mods.focus && (s.bars.energy || s.bars.focus)) {
      const e = s.bars.energy ? projectBar(s.bars.energy, t) : null, f = s.bars.focus ? projectBar(s.bars.focus, t) : null;
      const q = fmtDur(nextQuarterHour(t) - t);
      card.train = f && f.over > 0
        ? `<div class="trainline warn">🏋 <b>Train now</b> · +${f.over} bonus focus fades in ${q}</div>`
        : `<a class="trainline" href="${abs('training-hall')}"><b>Training</b> · ${e ? Math.floor(e.cur / 5) + ' sessions' : ''}${f ? ` · focus ${f.cur}/${s.bars.focus.max}` : ''} · sweets fade in ${q}</a>`;
    }
    // the player's own order; hidden cards are counted so they are never lost
    const hid = new Set(C.ui.nowHidden || []); let out = '', n = 0;
    for (const k of C.nowOrder()) { if (!card[k]) continue; if (hid.has(k)) { n++; continue; } out += card[k]; }
    if (n) out += `<button type="button" class="hidrow" data-showhidden>${n} hidden · Show</button>`;
    return out || '<div class="empty">Everything on Now is hidden.</div>';
  }

  Object.assign(C, { renderMeters });
})();
