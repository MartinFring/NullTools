/* NullTools – deeds: parse the Deeds page, judge which deeds suit you, estimate time to finish */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const { decode, stripTags, parseGold } = NT;

  /* ---------- /deeds page ----------
   * <summary class="deeds-cat"><img …> The hunt <span class="muted small">0 of 14 done</span></summary>
   * <article class="deed " id="deed-slayer" data-done="0"> … <h3>Monster Slayer</h3>
   *   <p class="muted small">2 of 5 ranks · <span class="gold-text">Monster Hunter</span></p>
   *   <p class="small">Next: Slay 1,000 monsters <span class="tag tag-gold">+1 Boon</span></p>
   *   <div class="bar-fill" style="width:12%"></div> <p class="bar-foot">120 / 1,000 · 12%</p>
   *   <ol class="deed-ranks"><li class="done" title="Slay 10 monsters · done 2 Dec 2026">… */
  function parseDeeds(html) {
    const cats = [...html.matchAll(/<summary class="deeds-cat">([\s\S]*?)<\/summary>/g)]
      .map((m) => ({ at: m.index, name: stripTags(m[1].replace(/<span[\s\S]*?<\/span>/, '')) }));
    const out = {};
    const re = /<article class="deed[^"]*"([^>]*)>([\s\S]*?)<\/article>/g;
    let m;
    while ((m = re.exec(html))) {
      const id = ((m[1].match(/id="deed-([^"]+)"/) || [])[1]);
      if (!id || out[id]) continue;          // pinned deeds appear twice
      const body = m[2];
      const cat = cats.filter((c) => c.at < m.index).pop()?.name || '';
      const head = body.match(/<p class="muted small">([\s\S]*?)<\/p>/);
      const ranks = head ? stripTags(head[1]).match(/(\d+) of (\d+) ranks?/) : null;
      const nextRaw = (body.match(/<p class="small">\s*Next:\s*([\s\S]*?)<\/p>/) || [])[1];
      const foot = stripTags((body.match(/<p class="bar-foot">([\s\S]*?)<\/p>/) || [])[1] || '');
      const fill = body.match(/class="bar-fill" style="width:\s*([\d.]+)%/);
      const [curS, goalS] = foot.split('·')[0].split(' / ').map((x) => (x || '').trim());
      const cur = /\d/.test(curS || '') ? parseGold(curS) : null;
      const goal = /\d/.test(goalS || '') ? parseGold(goalS) : null;
      const done = /data-done="1"/.test(m[1]) || (ranks && +ranks[1] === +ranks[2]);
      let pct = fill ? +fill[1] : (cur != null && goal ? (cur / goal) * 100 : 0);
      if (done) pct = 100;
      out[id] = {
        id, cat, name: stripTags((body.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1] || id),
        icon: (body.match(/<span class="deed-icon">\s*<img[^>]*src="([^"]+)"/) || [])[1] || null,
        title: stripTags((body.match(/<span class="gold-text">([\s\S]*?)<\/span>/) || [])[1] || ''),
        ranksDone: ranks ? +ranks[1] : 0, ranks: ranks ? +ranks[2] : 1, done,
        next: nextRaw ? stripTags(nextRaw.replace(/<span class="tag[\s\S]*?<\/span>/g, '')) : '',
        boons: nextRaw ? +((stripTags(nextRaw).match(/\+(\d+) Boons?/) || [0, 1])[1]) : 0,
        foot, cur, goal, curText: curS || '', goalText: goalS || '', pct: Math.min(100, pct),
      };
    }
    return out;
  }

  /* ---------- what kind of deed is it, and does it suit you? ---------- */
  const SETUP = /two-factor|2fa|authenticat|discord|notification|install|link your|buy a horse|horse|travel pack|supplies|pin a deed|profile|avatar/i;
  const PVP = /other adventurers|attackers|plunder|guild war|without being seen|defeat aneeq|adventurer/i;

  function kindOf(d) {
    const t = d.next || '';
    let m;
    if ((m = t.match(/Slay [\d,]+ monsters (?:in|on) (?:the )?(.+)$/i))) {
      const r = B.regionByName(m[1]);
      return { kind: 'region', region: r?.name || m[1], level: r?.min ?? null, levelMax: r?.max ?? null };
    }
    if (/^Slay [\d,]+ monsters$/i.test(t)) return { kind: 'grind' };
    if ((m = t.match(/^Slay (?:an? |the )?(.+?) once$/i)) || (m = t.match(/^(?:Slay|Defeat) (?:an? |the )?(.+?) (?:\d+ times|twice|[\d,]+ times)$/i))) {
      const mon = B.findMonster(m[1]);
      return { kind: mon?.boss ? 'boss' : 'apex', monster: mon?.name || m[1], level: mon?.level ?? null, region: mon?.region };
    }
    if ((m = t.match(/^(?:Slay|Catch|Kill|Defeat) ([\d,]+) (.+)$/i))) {
      const mon = B.findMonster(m[2]);
      if (mon) return { kind: mon.boss ? 'boss' : 'beast', monster: mon.name, level: mon.level, region: mon.region };
    }
    if (/^Reach level \d+/i.test(t)) return { kind: 'level' };
    if (/battle stats|Strength|Defense|Accuracy|Evasion/i.test(t) && /^Reach/i.test(t)) return { kind: 'stat' };
    if (/school|Adept|Master/i.test(t)) return { kind: 'school' };
    if (/Fishing|Trapping|Mining|Woodcutting|Foraging|gather|materials/i.test(t)) return { kind: 'gather' };
    if (PVP.test(t)) return { kind: 'pvp' };
    if (SETUP.test(t) || SETUP.test(d.name)) return { kind: 'setup' };
    if (/Marketplace|trade|bank|invest|gold|\dk\b|\dm\b|home|upgrade|Temple care/i.test(t)) return { kind: 'economy' };
    return { kind: 'other' };
  }

  /* ctx: { level, monsters: { name: { win } } (Hunting Grounds cards), fights: { name: { n, w } } (your fight log) } */
  function assess(d, ctx, hist) {
    const k = kindOf(d);
    const lvl = ctx.level || 1;
    const rate = rateOf(hist, d);
    const remaining = d.cur != null && d.goal != null ? Math.max(0, d.goal - d.cur) : null;
    const etaDays = rate && remaining != null ? remaining / rate : rate && d.pct < 100 ? (100 - d.pct) / rate : null; // rate is per day
    const a = { ...k, rate, etaDays, remaining, group: 'suited', why: '' };
    if (d.done) { a.group = 'done'; return a; }

    // combat deeds: judge by your real win chance if known, else by the monster's level
    if (['beast', 'apex', 'boss', 'region'].includes(k.kind)) {
      const win = k.monster ? ctx.monsters?.[k.monster]?.win : null;
      const fs = k.monster ? ctx.fights?.[k.monster] : null;   // your own record vs this monster
      if (k.kind === 'boss' && k.level && lvl > k.level + 15) { a.group = 'outgrown'; a.why = `You've outgrown it (boss Lv ${k.level}, max Lv ${k.level + 15})`; return a; }
      if (win == null && fs && (fs.n >= 3 || (k.kind !== 'beast' && fs.n >= 1))) {
        const wr = fs.w / fs.n;
        a.win = wr;
        a.group = wr >= 0.6 ? 'suited' : wr >= 0.2 || fs.n < 3 ? 'stretch' : 'later';
        a.why = `You won ${fs.w} of ${fs.n} fight${fs.n > 1 ? 's' : ''} against ${k.monster}`;
      } else if (win != null) {
        a.win = win;
        a.group = win >= 0.6 ? 'suited' : win >= 0.2 ? 'stretch' : 'later';
        a.why = `~${Math.round(win * 100)}% win chance now`;
      } else if (k.level != null) {
        const gap = k.level - lvl;
        a.group = gap <= 1 ? 'suited' : gap <= 6 ? 'stretch' : 'later';
        a.why = k.kind === 'region' ? `${k.region}: monsters Lv ${k.level}–${k.levelMax}` : `${k.monster} is Lv ${k.level}${k.region ? ' · ' + k.region : ''}`;
      }
    } else if (k.kind === 'setup') {
      a.group = 'quick'; a.why = 'One-off action – do it whenever';
    } else if (k.kind === 'pvp') {
      a.group = lvl < 10 ? 'later' : 'stretch';
      a.why = lvl < 10 ? 'PvP – below level 10 you can only fight other newcomers' : 'PvP – depends on who you can beat';
    } else if (k.kind === 'economy' && remaining != null && d.goal <= 10 && remaining <= 5) {
      a.group = 'quick'; a.why = 'A few actions away';
    }
    // close to done beats everything except "later"/"outgrown"
    if (a.group !== 'later' && a.group !== 'outgrown') {
      if (d.pct >= 75 || (etaDays != null && etaDays <= 2)) a.group = 'close';
    }
    if (!a.why) a.why = rate ? 'Progressing at your current pace' : d.pct > 0 ? 'Started' : 'Not started yet';
    return a;
  }

  /* history: [[ts, value]] where value is cur (or pct when cur is unknown) → units per day */
  function rateOf(hist, d) {
    if (!hist || hist.length < 2) return null;
    const nowTs = hist[hist.length - 1][0];
    const old = hist.find((h) => nowTs - h[0] <= 7 * 86400000) || hist[0];
    const last = hist[hist.length - 1];
    const days = (last[0] - old[0]) / 86400000;
    if (days < 1 / 24) return null;  // need at least an hour of history
    const r = (last[1] - old[1]) / days;
    return r > 0 ? r : null;
  }
  function pushHist(hist, d, ts) {
    const v = d.cur != null ? d.cur : d.pct;
    hist = hist || [];
    const last = hist[hist.length - 1];
    if (!last || last[1] !== v) hist.push([ts, v]);
    else if (hist.length >= 2 && hist[hist.length - 2][1] === v) last[0] = ts; // extend flat stretch
    else hist.push([ts, v]);
    const cutoff = ts - 30 * 86400000;
    while (hist.length > 2 && hist[0][0] < cutoff) hist.shift();
    if (hist.length > 80) hist.splice(1, hist.length - 80);
    return hist;
  }
  const fmtEta = (days) => {
    if (days == null) return '';
    if (days < 1 / 24) return '< 1h';
    if (days < 1) return `~${Math.round(days * 24)}h`;
    if (days < 60) return `~${Math.round(days)}d`;
    if (days < 365) return `~${Math.round(days / 30)}mo`;
    return '> 1y';
  };

  const GROUPS = [
    ['close', '⭐ Almost done', 'At least 75% done, or under 2 days at your pace'],
    ['quick', '⚡ Quick wins', 'One-off actions or only a few steps away'],
    ['suited', '🎯 Suited for you now', 'Monsters you beat, stats/levels you are working on'],
    ['stretch', '🧗 A stretch', 'Possible soon – tougher monsters or PvP'],
    ['later', '🔒 Later', 'Content well above your level for now'],
    ['outgrown', '⛔ Outgrown', 'Bosses you are too high-level to fight'],
  ];

  function fightRecord(fights) {
    const r = {};
    for (const f of Object.values(fights || {})) { const x = (r[f.monster] ||= { n: 0, w: 0 }); x.n++; if (f.won) x.w++; }
    return r;
  }

  /* ---------- assess every deed and sort into groups ---------- */
  function assessAll(deeds, histAll, ctx) {
    const rows = Object.values(deeds || {}).map((d) => ({ d, a: assess(d, ctx, histAll?.[d.id]) }));
    const groups = {};
    for (const r of rows) (groups[r.a.group] ||= []).push(r);
    const by = {
      close: (x, y) => y.d.pct - x.d.pct,
      quick: (x, y) => y.d.boons - x.d.boons || y.d.pct - x.d.pct,
      suited: (x, y) => (x.a.etaDays ?? 1e9) - (y.a.etaDays ?? 1e9) || y.d.pct - x.d.pct,
      stretch: (x, y) => (x.a.level ?? 999) - (y.a.level ?? 999) || y.d.pct - x.d.pct,
      later: (x, y) => (x.a.level ?? 999) - (y.a.level ?? 999),
      outgrown: (x, y) => 0, done: (x, y) => 0,
    };
    for (const [k, list] of Object.entries(groups)) list.sort(by[k] || by.suited);
    return groups;
  }

  /* HTML list used by the Deeds page panel, the in-page window and the popup.
   * opts: { limit, link(id) → href, icon(path) → url, compact } */
  function renderGroups(groups, opts = {}) {
    const esc = NT.esc;
    let h = '';
    for (const [key, label, tip] of GROUPS) {
      if (key === 'done') continue;
      const list = groups[key] || [];
      if (!list.length || (opts.only && !opts.only.includes(key))) continue;
      const lim = opts.limit?.[key] ?? opts.limitAll ?? 999;
      h += `<div class="dl-grp dl-${key}"><div class="dl-h" title="${esc(tip)}">${label} <span>${list.length}</span></div>`;
      for (const { d, a } of list.slice(0, lim)) {
        const eta = a.etaDays != null ? fmtEta(a.etaDays) : '';
        const right = key === 'later' || key === 'outgrown'
          ? (a.level != null ? `Lv ${a.level}` : '')
          : `${Math.round(d.pct)}%${eta ? ` · ${eta}` : ''}`;
        h += `<a class="dl-row" href="${esc(opts.link ? opts.link(d.id) : '#')}" data-deed="${esc(d.id)}" title="${esc(d.name + ' – ' + a.why)}">
          ${d.icon && opts.icon ? `<img class="dl-ic" src="${esc(opts.icon(d.icon))}" alt="">` : ''}
          <span class="dl-main"><b>${esc(d.name)}</b> <span class="dl-boon">+${d.boons}</span>
            <small>${esc(d.next || '')}${d.foot && !opts.compact ? ` · ${esc(d.foot.split('·')[0].trim())}` : ''}</small>
            ${opts.compact ? '' : `<small class="dl-why">${esc(a.why)}</small>`}
            <span class="dl-bar"><span style="width:${Math.max(2, d.pct)}%"></span></span></span>
          <span class="dl-r">${right}</span></a>`;
      }
      if (list.length > lim) h += `<div class="dl-more">+ ${list.length - lim} more</div>`;
      h += '</div>';
    }
    return h || '<div class="empty">Open the Deeds page once so NullTools can read your deeds.</div>';
  }
  const DL_CSS = `
  .dl-grp{margin:0 0 10px}
  .dl-h{font-family:Cinzel,Georgia,serif;font-variant:small-caps;color:#d6aa55;font-size:13.5px;border-bottom:1px solid #3d3020;padding:2px 0 3px;margin-bottom:3px;display:flex;justify-content:space-between}
  .dl-h span{font-family:Inter,system-ui,sans-serif;font-variant:normal;color:#9c8b6c;font-size:11px}
  .dl-row{display:flex;gap:8px;align-items:center;padding:5px 4px;border-bottom:1px dotted #3a2e20;color:#e9dcc4;text-decoration:none;border-radius:5px}
  .dl-row:hover{background:rgba(217,164,65,.08)}
  .dl-ic{width:24px;height:24px;flex:none;image-rendering:pixelated;object-fit:contain}
  .dl-main{flex:1;min-width:0}
  .dl-main b{font-weight:600}
  .dl-main small{display:block;color:#b9a888;font-size:11.5px;line-height:1.35}
  .dl-main small.dl-why{color:#8f7f63;font-style:italic}
  .dl-boon{font-size:10.5px;color:#f0d08a;border:1px solid #6b5432;border-radius:8px;padding:0 5px;margin-left:2px}
  .dl-bar{display:block;height:4px;background:#120e0a;border-radius:3px;overflow:hidden;margin-top:3px}
  .dl-bar span{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .dl-close .dl-bar span{background:linear-gradient(90deg,#3a8f3a,#8fd16f)}
  .dl-r{font-size:12px;color:#e3c17a;white-space:nowrap;text-align:right}
  .dl-later .dl-row,.dl-outgrown .dl-row{opacity:.6}
  .dl-more{color:#9c8b6c;font-size:11.5px;padding:3px 4px}
  `;

  NT.deeds = { fightRecord, parseDeeds, kindOf, assess, assessAll, renderGroups, rateOf, pushHist, fmtEta, GROUPS, DL_CSS };
  NT.KEYS.deeds = 'nt_deeds';
  NT.KEYS.deedHist = 'nt_deed_hist';
})(typeof self !== 'undefined' ? self : this);
