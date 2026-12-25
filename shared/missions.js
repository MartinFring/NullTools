/* NullTools – Adventurers' Guild mission tracker
 * - live progress between guild visits (hunts from your fight log, items from your inventory)
 * - what each mission needs (where to hunt/gather, courage, energy)
 * - shared renderer for the guild page, in-page window and popup */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const { esc, fmtDur, fmtNum } = NT;

  const dayStartUTC = (ms = Date.now()) => Math.floor(ms / 86400000) * 86400000;
  const nextResetUTC = (ms = Date.now()) => dayStartUTC(ms) + 86400000;
  const RANK_ORDER = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

  /* guild: parsed page (KEYS.guild) · fights: KEYS.fights · inv: KEYS.inventory */
  function live(guild, fights, inv) {
    if (!guild) return null;
    const stale = guild.at < dayStartUTC();   // missions from a previous day have expired
    const invByName = {};
    for (const it of inv?.items || []) invByName[it.name] = (invByName[it.name] || 0) + (it.qty || 0);
    const invFresh = inv && inv.at > guild.at;
    const out = guild.missions.map((m) => {
      const x = { ...m, liveHave: m.have, src: 'guild' };
      if (m.handed || stale) return x;
      if (m.kind === 'hunt') {
        const since = Math.max(guild.at, m.haveAt || 0);
        const wins = Object.values(fights || {}).filter((f) => f.won && f.monster === m.target && f.ts && f.ts > since).length;
        if (wins) { x.liveHave = Math.min(m.need, m.have + wins); x.src = 'fights'; }
      } else if ((m.kind === 'collect' || m.kind === 'gather') && invFresh && invByName[m.target] != null) {
        x.liveHave = Math.min(m.need, invByName[m.target]); x.src = 'inventory';
      }
      x.ready = m.ready || x.liveHave >= m.need;
      return x;
    });
    const open = out.filter((m) => !m.handed);
    const handed = guild.today?.handed ?? out.filter((m) => m.handed).length;
    const total = guild.today?.total ?? out.length;
    return {
      guild, stale, missions: out, handed, total,
      ready: open.filter((m) => m.ready).length,
      left: open.filter((m) => !m.ready).length,
      goldLeft: open.reduce((s, m) => s + (m.gold || 0), 0),
      xpLeft: open.reduce((s, m) => s + (m.xp || 0), 0),
      ptsLeft: open.reduce((s, m) => s + (m.pts || 0), 0),
      resetAt: nextResetUTC(),
    };
  }

  /* what a mission needs. ctx: { monsters (nt_monsters), fights, inv, boons } */
  function plan(m, ctx) {
    const left = Math.max(0, m.need - m.liveHave);
    if (m.handed) return { text: 'Handed in', courage: 0 };
    if (m.ready) return { text: 'Ready – hand in at the guild in Nullvald', courage: 0 };
    if (m.kind === 'hunt') {
      const card = ctx.monsters?.[m.target];
      const mon = B.findMonster(m.target);
      const win = NT.planner.winOf(m.target, ctx.monsters, ctx.fights);   // at full health, and your fights since
      const cost = card?.courage || null;
      const fights = win ? left / Math.max(win, 0.01) : left;
      const courage = cost ? Math.ceil(fights * cost) : null;
      const bits = [`${left} more`];
      if (mon) bits.push(`Lv ${mon.level} · ${mon.region}`);
      if (win != null) bits.push(`~${Math.round(win * 100)}% win`);
      if (courage != null) bits.push(`≈ ${courage} courage`);
      return { text: bits.join(' · '), courage, warn: win != null && win < 0.5, href: 'hunting-grounds' };
    }
    if (m.kind === 'gather') {
      const gi = B.findMaterial(m.target), P = NT.planner;
      if (!gi) return { text: `${left} more to gather`, courage: null, href: 'gathering' };
      return { text: `${left} more · ${gi.skill} at ${gi.spot}${gi.bonus ? ' (bonus find)' : ''} · ${gi.courage} courage/gather`,
               courage: P ? P.gatherCourage(gi, left, P.bonusChance(ctx?.boons?.ranks) + (NT.terr ? NT.terr.bonusAdd(ctx?.terr, gi.region) : 0)) : null, href: 'gathering', note: gi.bonus ? 'Bonus materials are random extra finds' : '' };
    }
    if (m.kind === 'collect') {
      const it = (ctx.inv?.items || []).find((i) => i.name === m.target);
      const src = it?.dropFrom ? it.dropFrom.split('|') : null;
      const text = src ? `${left} more · ${src[0]}% drop from ${src[1]} (${src[2].trim()})` : `${left} more · monster loot`;
      return { text, courage: null, href: src ? 'hunting-grounds' : 'market', alt: 'Or buy them on the Marketplace' };
    }
    if (m.kind === 'train') return { text: `${left} more energy at the Training Hall (5 per session)`, courage: null, href: 'training-hall' };
    return { text: `${left} more`, courage: null };
  }

  const KIND_ICON = { hunt: '⚔', collect: '💰', gather: '⛏', train: '🏋', other: '📜' };

  /* HTML. opts: { icon(path)→url, link(path)→href, compact, ctx } */
  function render(L, opts = {}) {
    if (!L) return '<div class="empty">Open the Adventurers\' Guild once so NullTools can read your missions.</div>';
    const g = L.guild;
    const link = opts.link || ((p) => p);
    const t = Date.now();
    let h = '';
    if (L.stale) {
      h += `<div class="ms-alert">New missions are waiting – <a href="${esc(link('adventurers-guild'))}">open the Adventurers' Guild</a> to see today's.</div>`;
    }
    // header
    const rk = g.rank || 'F';
    const pct = g.nextPoints ? Math.min(100, (g.points / g.nextPoints) * 100) : 100;
    h += `<div class="ms-head">
      <div class="ms-rank" title="${esc(`${g.points ?? '?'} / ${g.nextPoints ?? '?'} rank points to ${g.nextRank || 'next'}-rank`)}"><b>${esc(rk)}</b><span class="ms-bar"><span style="width:${pct}%"></span></span>
        <small>${fmtNum(g.points || 0)} / ${fmtNum(g.nextPoints || 0)} to ${esc(g.nextRank || '–')}</small></div>
      <div class="ms-stat"><b>${L.handed}/${L.total}</b><small>handed in</small></div>
      <div class="ms-stat ${L.ready ? 'ok' : ''}"><b>${L.ready}</b><small>ready</small></div>
      <div class="ms-stat"><b>${g.week ? `${g.week.days}/${g.week.of}` : '–'}</b><small>week (5 needed)</small></div>
      <div class="ms-stat"><b>${fmtDur((L.resetAt - t) / 1000)}</b><small>until reset</small></div></div>`;
    if (!L.stale) {
      const todayCounts = dayCounts(L), left = leftToday(L);
      const elixir = L.handed + L.ready >= L.total;
      h += `<div class="ms-tips">` +
        (L.ready ? `<span class="ok">✓ ${L.ready} ready to hand in at the guild in Nullvald</span>` : '') +
        (!todayCounts ? `<span>${left} more hand-in${left > 1 ? 's' : ''} make today count for the weekly goal</span>` : '<span class="ok">Today counts for the weekly goal</span>') +
        (elixir ? '<span class="ok">🧪 Everything done – Dawnbreak Elixir on hand-in</span>' : `<span>All 8 → Dawnbreak Elixir</span>`) +
        `</div>`;
    }
    // missions
    let courage = 0; const risky = [];
    for (const m of L.missions) {
      const p = plan(m, opts.ctx || {});
      if (p.courage && !p.warn) courage += p.courage;
      if (p.warn && !m.ready && !m.handed) risky.push(m.target);
      const pc = m.need ? Math.min(100, (m.liveHave / m.need) * 100) : 0;
      const status = m.handed ? '<span class="ok">✓ handed in</span>' : m.ready ? '<span class="ok">✓ ready</span>' : `${m.liveHave}/${m.need}`;
      const icon = m.targetIcon && opts.icon ? `<img class="ms-ic" src="${esc(opts.icon(m.targetIcon))}" alt="">` : `<span class="ms-ic">${KIND_ICON[m.kind]}</span>`;
      h += `<a class="ms-row ${m.handed ? 'handed' : m.ready ? 'ready' : ''}" href="${esc(link(p.href || 'adventurers-guild'))}" title="${esc(m.title + (p.alt ? ' – ' + p.alt : '') + (m.src !== 'guild' ? ` (live from your ${m.src})` : ''))}">
        ${icon}<span class="ms-main"><b>${esc(m.title.replace(/\s*\(dropped by monsters\)/i, ''))}</b>
        ${opts.compact ? '' : `<small class="${p.warn ? 'warn' : ''}">${esc(p.text)}</small>`}
        <span class="ms-bar"><span style="width:${Math.max(2, pc)}%"></span></span></span>
        <span class="ms-r">${status}${opts.compact ? '' : `<small>${NT.fmtGold(m.gold)} · ${m.xp} XP</small>`}</span></a>`;
    }
    if (!opts.compact && !L.stale) {
      h += `<div class="ms-foot">Left today: <b>${NT.fmtGold(L.goldLeft)}</b> · ${L.xpLeft} XP · ${L.ptsLeft} rank points${courage ? ` · hunts &amp; gathering need ≈ <b>${courage} courage</b>` : ''}</div>`;
      if (risky.length) h += `<div class="ms-foot warn">Risky for you right now (under 50% win): ${risky.map(esc).join(', ')} – not counted above.</div>`;
      if (g.nextPoints && g.points != null) {
        const perDay = 8 * 6;
        h += `<div class="ms-foot">${g.nextRank}-rank in about <b>${Math.ceil((g.nextPoints - g.points) / perDay)} days</b> if you hand in all 8 every day.</div>`;
      }
    }
    return h;
  }

  const MS_CSS = `
  .ms-alert{padding:7px 10px;border-radius:6px;border:1px solid #8a6a2a;background:rgba(224,160,58,.12);color:#f0d08a;margin-bottom:8px;font-size:12.5px}
  .ms-alert a{color:#f0d08a}
  .ms-head{display:flex;gap:8px;align-items:stretch;margin-bottom:6px;flex-wrap:wrap}
  .ms-rank{flex:1.6;min-width:120px;background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 8px}
  .ms-rank b{font-family:Cinzel,Georgia,serif;color:#e3b65c;font-size:16px;margin-right:6px}
  .ms-rank small,.ms-stat small{display:block;color:#9c8b6c;font-size:10.5px}
  .ms-stat{flex:1;min-width:56px;background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px;text-align:center}
  .ms-stat b{font-size:14px} .ms-stat.ok b{color:#8fd16f}
  .ms-tips{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:#b9a888;margin:2px 0 6px}
  .ok{color:#8fd16f} .warn{color:#e0a03a!important}
  .ms-row{display:flex;gap:8px;align-items:center;padding:5px 4px;border-bottom:1px dotted #3a2e20;color:#e9dcc4;text-decoration:none;border-radius:5px}
  .ms-row:hover{background:rgba(217,164,65,.08)}
  .ms-row.handed{opacity:.5}
  .ms-row.ready .ms-bar span{background:linear-gradient(90deg,#3a8f3a,#8fd16f)}
  .ms-ic{width:24px;height:24px;flex:none;image-rendering:pixelated;object-fit:contain;text-align:center;font-size:15px;line-height:24px}
  .ms-main{flex:1;min-width:0}
  .ms-main b{font-weight:600;font-size:12.5px}
  .ms-main small{display:block;color:#b9a888;font-size:11.5px}
  .ms-bar{display:block;height:4px;background:#120e0a;border-radius:3px;overflow:hidden;margin-top:3px}
  .ms-bar span{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .ms-rank .ms-bar span{background:linear-gradient(90deg,#6b4fd1,#9c84ff)}
  .ms-r{font-size:12px;color:#e3c17a;white-space:nowrap;text-align:right}
  .ms-r small{display:block;color:#9c8b6c;font-size:10.5px}
  .ms-foot{font-size:11.5px;color:#b9a888;margin-top:6px}
  `;

  // weekly goal (wiki adventurers-guild, from 14 Dec 2026): a day counts only when ALL of its missions are handed in
  const dayCounts = (L) => !!L && L.total > 0 && L.handed >= L.total;
  const leftToday = (L) => Math.max(0, (L?.total || 0) - (L?.handed || 0));
  NT.missions = { todayCounts: dayCounts, leftToday, live, plan, render, MS_CSS, dayStartUTC, nextResetUTC, RANK_ORDER };
})(typeof self !== 'undefined' ? self : this);
