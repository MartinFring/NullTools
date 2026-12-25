/* NullTools – hunting efficiency on /hunting-grounds: gold and XP per courage on every monster card, best picks and a sort bar. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, num } = NT;
  const { $, $$, load, path, save } = C;

  // the page's own health bar when it loaded: the cards' win chances are for that health
  const LOADED = Date.now(), hpEl = document.querySelector('[data-bar="health"][data-cur]');
  const HP = hpEl && num(hpEl.dataset.max) ? num(hpEl.dataset.cur) / num(hpEl.dataset.max) : null;

  function parseMonsterCard(card) {
    const h3 = card.querySelector('h3');
    const lvl = +(h3?.querySelector('span')?.textContent.match(/\d+/) || [0])[0];
    const name = (h3?.firstChild?.textContent || h3?.textContent || '').trim();
    const tags = $$('.tag', card).map((t) => ({ t: t.textContent.replace(/\s+/g, ' ').trim(), title: t.title || '' }));
    const courage = num(tags.find((x) => /courage/i.test(x.title))?.t || 0) || 1;
    let gMin = 0, gMax = 0, xp = 0;
    for (const x of tags) {
      let m;
      // amounts of 10,000 and up are shortened since 13 Dec 2026 ("12.5k g")
      if ((m = x.t.match(/([\d,.]+\s*[km]?)\s*g\s*[–-]\s*([\d,.]+\s*[km]?)\s*g/i))) { gMin = NT.parseGold(m[1]); gMax = NT.parseGold(m[2]); }
      else if ((m = x.t.match(/^([\d,.]+\s*[km]?)\s*g$/i))) gMin = gMax = NT.parseGold(m[1]);
      else if ((m = x.t.match(/([\d,]+)\s*XP/i))) xp = num(m[1]);
    }
    const pct = (card.querySelector('.threat')?.textContent || '').match(/~?(\d+)%/), win = pct ? +pct[1] / 100 : null;   // null = not readable
    const mission = !!card.querySelector('img[src*="adventurers_guild"], [class*="mission"], [title*="ission"]') || card.classList.contains('is-mission');
    return { name, lvl, courage, gMin, gMax, xp, win, mission };
  }
  function huntEnhance() {
    if (!/^\/hunting-grounds/.test(path)) return;
    const list = $('.monster-list');
    const cards = $$('.monster', list || document);
    if (!cards.length) return;
    const L = self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
    const missions = L && !L.stale
      ? L.missions.filter((m) => m.kind === 'hunt' && !m.handed && !m.ready).map((m) => ({ monster: m.target, done: false, left: m.need - m.liveHave }))
      : load(KEYS.missions, []);
    const mons = load(KEYS.mons, {});
    const parsed = cards.map((card) => { const m = parseMonsterCard(card); mons[m.name] = { ...self.NT.planner.monsterCard(mons[m.name], m, { hp: HP, at: LOADED }), seen: Date.now() }; return m; });
    // the same numbers as Next up: one table (NT.planner.huntTable) for both, so "best gold" never disagrees
    const HT = {}; for (const r of self.NT.planner.huntTable({ ...C.pc(), fights: C.fights, monsters: mons })) HT[r.name] = r;
    const rows = cards.map((card, i) => {
      const m = parsed[i];
      if (!card.dataset.ntIdx) card.dataset.ntIdx = String(i);
      const t = HT[m.name] || { gpc: 0, xpc: 0, win: 0, useHist: false, n: 0 };
      return { card, m, gpc: t.gpc, xpc: t.xpc, win: t.win, useHist: t.useHist, n: t.n, known: !!HT[m.name], hurt: t.hurt,
               isMission: m.mission || missions.some((x) => x.monster === m.name && !x.done) };
    });
    const boss = NT.bosses.parseCard(document.querySelector('.boss-card') ? document.documentElement.outerHTML : '');   // its win chance and courage, for the Bosses card and Next up
    if (boss) mons[boss.name] = { ...self.NT.planner.monsterCard(mons[boss.name], boss, { hp: HP, at: LOADED }), seen: Date.now() };
    save(KEYS.mons, mons);
    const safe = rows.filter((r) => r.win >= 0.6);
    const bestG = safe.reduce((a, r) => (r.gpc > (a?.gpc ?? -1) ? r : a), null);
    const bestX = safe.reduce((a, r) => (r.xpc > (a?.xpc ?? -1) ? r : a), null);
    for (const r of rows) {
      let badge = r.card.querySelector('.nt-eff');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'nt-eff';
        Object.assign(badge.style, { marginTop: '6px', fontSize: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' });
        (r.card.querySelector('.quest-main') || r.card).appendChild(badge);
      }
      const pill = (txt, color, title) =>
        `<span title="${esc(title)}" style="padding:1px 7px;border-radius:10px;border:1px solid ${color};color:${color};background:rgba(0,0,0,.25)">${txt}</span>`;
      const src = r.useHist ? 'your last wins' : 'card estimate';
      const html = (r.known ?
        pill(`≈ ${r.gpc.toFixed(1)} g / courage`, r === bestG ? '#f0c060' : '#c9b894', `Expected gold per courage: gold per win (from ${src}) × ${Math.round(r.win * 100)}% win chance ${r.hurt ? 'while hurt: open this page at full health for the real one' : 'at full health'} ÷ courage`) +
        pill(`≈ ${r.xpc.toFixed(2)} XP / courage`, r === bestX ? '#8fd16f' : '#c9b894', `Expected XP per courage, from ${src}`) : '') +
        (r === bestG ? pill('★ best gold', '#f0c060', 'Best gold/courage with ≥60% win') : '') +
        (r === bestX ? pill('★ best XP', '#8fd16f', 'Best XP/courage with ≥60% win') : '') +
        (r.isMission ? pill(`📜 mission${(missions.find((x) => x.monster === r.m.name) || {}).left ? ' · ' + missions.find((x) => x.monster === r.m.name).left + ' left' : ''}`, '#7fb0ff', "Wanted by today's Adventurers' Guild mission") : '') +
        (r.useHist ? pill(`${r.n} fights`, '#9c8b6c', 'Numbers based on your own fight log') : '');
      if (badge.dataset.h !== html) { badge.innerHTML = html; badge.dataset.h = html; }
      r.card.style.outline = r.isMission ? '2px solid rgba(127,176,255,.55)' : '';
      r.card.dataset.ntG = r.gpc; r.card.dataset.ntX = r.xpc;
    }
    if (list && !$('.nt-sortbar')) {
      const bar = document.createElement('div');
      bar.className = 'nt-sortbar';
      Object.assign(bar.style, { display: 'flex', gap: '6px', alignItems: 'center', margin: '0 0 10px', fontSize: '13px', color: '#c9b894' });
      bar.textContent = 'NullTools sort: ';
      for (const [k, label] of [['default', 'Game order'], ['gold', 'Gold / courage'], ['xp', 'XP / courage']]) {
        const b = document.createElement('button');
        b.className = 'btn btn-small'; b.type = 'button'; b.textContent = label; b.dataset.sort = k;
        b.addEventListener('click', () => { C.cfg.huntSort = k; save(KEYS.cfg, C.cfg); sortHunt(); });
        bar.appendChild(b);
      }
      list.parentElement.insertBefore(bar, list);
    }
    sortHunt();
  }
  function sortHunt() {
    const list = $('.monster-list'); if (!list) return;
    const cards = $$('.monster', list);
    const key = C.cfg.huntSort;
    const val = (c) => (key === 'gold' ? +c.dataset.ntG : key === 'xp' ? +c.dataset.ntX : -(+c.dataset.ntIdx));
    const sorted = [...cards].sort((a, b) => val(b) - val(a));
    if (sorted.some((c, i) => c !== cards[i])) sorted.forEach((c) => list.appendChild(c));
    $$('.nt-sortbar button').forEach((b) => b.classList.toggle('btn-primary', b.dataset.sort === key));
  }

  Object.assign(C, { huntEnhance });
})();
