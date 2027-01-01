/* NullTools – ⏱ Overview tab: bars, status chips, cooldowns and the training line. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, clock, esc, fmtDur, nextQuarterHour, now, projectBar } = NT;
  const { load, onBody, plannerNow, redraw } = C;

  function renderMeters() {
    const s = C.snap || load(KEYS.snap); const t = now();
    if (!s?.bars) return '<div class="empty">Top bar not found.</div>';
    const card = {}; let h = '', topLink = null;
    if (C.cfg.mods.planner !== false) {
      try {
        const P = plannerNow(), recs = P.recs; const r = recs[0]; const no = C.nowOpt ? C.nowOpt('next') : { n: 1, why: true };
        if (r) {
          const tl = r.link === 'tool' || r.link === 'tierlist';
          const href = tl ? '#' : abs(r.link || '');
          const dest = r.dest || r.where || { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[r.link] || (tl ? 'NullTools' : 'it');
          const rp = self.NT.planner.recParts(r, { noCat: true, full: true });
          // ✎ Customise → Now: 1, 3 or 5 suggestions, with or without the why line
          // v0.50: the other suggestions are one line each; press one and it opens up like Next up – why, and a Go button
          const destOf = (x, xl) => x.dest || x.where || { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[x.link] || (xl ? 'NullTools' : 'it');
          const more = recs.slice(1, Math.max(1, no.n || 1)).map((x) => { const xl = x.link === 'tool' || x.link === 'tierlist';
            const key = self.NT.planner.recKey ? self.NT.planner.recKey(x) : x.title, open = C.nxOpen === key;
            const tl = xl ? `data-tl="${x.link === 'tool' ? 'tools' : 'materials'}"` : '';
            const head = `<button type="button" class="nx-h" data-nxo="${esc(key)}" aria-expanded="${open}">${esc(x.title || '')}<small>${esc(self.NT.planner.CAT[x.cat] || '')}</small><span class="nx-c">${open ? '▾' : '▸'}</span></button>`;
            if (!open) return `<div class="nx-it">${head}</div>`;
            const xp = self.NT.planner.recParts(x, { noCat: true, full: true });
            return `<div class="nx-it open">${head}<div class="nextup nx-body" data-cat="${esc(x.cat)}">${xp.icon}<div class="pm">${xp.why}<a class="go" href="${esc(xl ? '#' : abs(x.link || ''))}" ${tl}>Go to ${esc(destOf(x, xl))} →</a>${C.remindBtn(x)}</div>${C.rxBtn ? C.rxBtn(x) : ''}</div></div>`; }).join('');
          card.next = `<div class="nextup" data-cat="${esc(r.cat)}">${rp.icon}<div class="pm"><small class="up">Next up · ${esc(self.NT.planner.CAT[r.cat] || '')}</small>${rp.title}${no.why === false ? '' : rp.why}
            <a class="go" href="${esc(href)}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''}>Go to ${esc(dest)} →</a>${C.remindBtn(r)}</div>${C.rxBtn ? C.rxBtn(r) : ''}</div>${P.route.length ? `<div class="route"><b>Then:</b> ${P.route.map(esc).join(' → ')}</div>` : ''}${more ? `<div class="nx-more"><div class="nx-mh">Also ready</div>${more}</div>` : ''}`;
          topLink = r.link;
        }
      } catch (e) { /* planner optional */ }
    }
    if (C.cfg.mods.boss !== false) try { card.boss = bossHtml(t); } catch (e) { /* bosses optional */ }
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
    card.shortcuts = shortcutsHtml(s);
    // status chips – everything that needs you, at a glance
    const chips = [];
    try {
      const L = self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 Missions <span class="cb">${L.ready} ready</span></a>`);
      else if (L && !L.stale) chips.push(`<a class="chip" href="${abs('adventurers-guild')}">📜 ${L.handed}/${L.total} missions</a>`);
      else if (L?.stale) chips.push(`<a class="chip hot" href="${abs('adventurers-guild')}">📜 New missions</a>`);
    } catch (e) { /* */ }
    try {
      const mk = C.myMarketAlerts().length;
      if (mk) chips.push(`<a class="chip hot" href="${abs(NT.myMarket.PATH)}" title="Someone else asks less than you">⚖ My market <span class="cb">${mk} undercut</span></a>`);
    } catch (e) { /* */ }
    const pk = C.bag?.slots ? C.bag : load('nt_pack');
    chips.push(`<a class="chip" href="#" data-gotab="bag">🎒 Pack ${pk?.slots ? `${pk.used}/${pk.slots}` : '–'}</a>`);
    const bst = s.cds?.booster; const bLeft = bst?.end ? Math.max(0, bst.end - t) : 0;
    if (bLeft) chips.push(`<a class="chip" href="${abs('inventory')}">🍯 Boosters: ${fmtDur(bLeft)}</a>`);
    card.chips = C.nowOpt?.('chips').size === 'line' ? `<div class="chipline">${chips.map((c) => c.replace(/ class="chip[^"]*"/, '')).join(' · ')}</div>` : `<div class="chips">${chips.join('')}</div>`;
    // v0.64: when Next up already sends you to train, the training line would only repeat it – show it only for fading bonus focus
    if (C.cfg.mods.focus && (s.bars.energy || s.bars.focus)) {
      const e = s.bars.energy ? projectBar(s.bars.energy, t) : null, f = s.bars.focus ? projectBar(s.bars.focus, t) : null;
      const q = fmtDur(nextQuarterHour(t) - t);
      if (C.nowOpt?.('train').size === 'card' && !(f && f.over > 0)) card.train = `<a class="traincard" href="${abs('training-hall')}"><b>🏋 Training</b>${e ? `<span>${Math.floor(e.cur / 5)}<small>sessions</small></span>` : ''}${f ? `<span>${f.cur}/${s.bars.focus.max}<small>focus</small></span>` : ''}<span>${q}<small>sweets fade in</small></span></a>`;
      else if (topLink === 'training-hall' && !(f && f.over > 0)) { /* Next up says it */ }
      else card.train = f && f.over > 0
        ? `<div class="trainline warn">🏋 <b>Train now</b> · +${f.over} bonus focus fades in ${q}</div>`
        : `<a class="trainline" href="${abs('training-hall')}"><b>Training</b> · ${e ? Math.floor(e.cur / 5) + ' sessions' : ''}${f ? ` · focus ${f.cur}/${s.bars.focus.max}` : ''} · sweets fade in ${q}</a>`;
    }
    // the player's own order; hidden cards are counted so they are never lost
    const hid = new Set(C.ui.nowHidden || []); let out = '', n = 0;
    for (const k of C.nowOrder()) { if (!card[k]) continue; if (hid.has(k)) { n++; continue; } out += card[k]; }
    if (n) out += `<button type="button" class="hidrow" data-showhidden>${n} hidden · Show</button>`;
    return out || '<div class="empty">Everything on Now is hidden.</div>';
  }

  /* Bosses: awake, likely soon, or waiting until you can claim it again – one line each, nothing when there is nothing to say */
  function bossHtml(t) {
    const pc = C.pc(), B = self.NT_BESTIARY, all = NT.bosses.status(pc, t), row = [];
    const line = (b, cls, what, extra) => `<a class="${cls}" href="${esc(abs('hunting-grounds') + '#nt-go=' + b.node)}" title="${esc(`${b.region} · level ${b.level}${b.win != null ? ` · about ${Math.round(b.win * 100)}% win` : ''} · ${b.courage} courage${b.travel ? ` · ${b.travel} min away` : ''}`)}">💀 <b>${esc(b.name)}</b><span>${esc(extra)}</span><span class="bs">${esc(what)}</span></a>`;
    const wait = (b) => `yours again in ${fmtDur(b.claimAt - t)}`, near = (b) => (b.travel ? `${b.travel} min away` : 'no travel');
    for (const b of all.filter((x) => x.awake)) row.push(line(b, b.claimAt ? '' : 'up', b.awake.end ? `awake, ${fmtDur(b.awake.end - t)} left` : 'awake', b.claimAt ? wait(b) : near(b)));
    for (const b of all.filter((x) => !x.awake && x.window).sort((x, y) => x.window.from - y.window.from)) row.push(line(b, '', `likely ${clock(b.window.from)}–${clock(b.window.to)}`, b.claimAt > b.window.from ? wait(b) : `from ${b.window.n} sightings`));
    for (const b of all.filter((x) => !x.awake && !x.window && x.claimAt)) row.push(line(b, '', wait(b), ''));
    // the wait for a boss, when that step isn't the one on top
    const w = C.cfg.mods.planner === false ? null : plannerNow().recs.slice(1).find((r) => r.remind?.boss);
    if (row.length) return `<div class="bossc">${row.join('')}</div>${w ? `<div class="bossw">${esc(w.title)}${C.remindBtn(w)}</div>` : ''}`;
    const seen = all.reduce((a, b) => a + b.seen, 0);
    return seen ? `<div class="bossc"><div title="NullTools notes when a boss wakes while you play. It shows a time window once a boss turns out to keep a rhythm.">💀 <b>No boss awake</b><span class="bs">${seen} sighting${seen === 1 ? '' : 's'} so far</span></div></div>` : '';
  }

  /* Shortcuts: the game pages you open most (counted on this device), and one-tap travel to the hunting grounds you can use.
   * Travel links open the Hunting Grounds page with that place highlighted – you still press the game's own Travel button. */
  const PAGES = { 'hunting-grounds': ['⚔', 'Hunting'], 'training-hall': ['🏋', 'Training'], gathering: ['⛏', 'Gathering'], inventory: ['🎒', 'Inventory'],
    market: ['⚖', 'Marketplace'], 'adventurers-guild': ['📜', 'Guild'], bank: ['🏦', 'Bank'], deeds: ['🏆', 'Deeds'], boons: ['⭐', 'Boons'], stables: ['🧭', 'Stables'],
    temple: ['❤', 'Temple'], 'fight-log': ['📜', 'Fight log'], shops: ['🏪', 'Shops'], 'shops/apothecary': ['🧪', 'Apothecary'], 'shops/blacksmith': ['🛠', 'Blacksmith'],
    'shops/general': ['🏪', 'General store'], 'shops/confectioner': ['🍯', 'Confectioner'], 'shops/tavern': ['🍯', 'Tavern'] };
  const DEFAULT_SC = ['hunting-grounds', 'training-hall', 'gathering', 'inventory', 'market', 'adventurers-guild'];
  C.PAGES = PAGES;
  function shortcutsHtml(s) {
    const v = load('nt_visits', {});
    const top = Object.entries(v).filter(([k]) => PAGES[k]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    for (const k of DEFAULT_SC) if (!top.includes(k)) top.push(k);
    const o = C.nowOpt ? C.nowOpt('shortcuts') : { n: 6, travel: true, pin: [] };
    // pages the player pinned in ✎ Customise come first, then the most used ones up to the chosen number
    const pins = (o.pin || []).filter((k) => PAGES[k]);
    const list = [...pins, ...top.filter((k) => !pins.includes(k)).slice(0, o.n ?? 6)];
    const B = self.NT_BESTIARY, pc = C.pc(); const lvl = s.level || 1; const here = pc.here;
    const open = B.REGIONS.filter((r) => r.min <= lvl).slice(-3);   // where you're strong enough to go: the newest three
    const reg = open.map((r) => { const node = B.NODE[r.name]; const m = B.travelLabel(r.name, pc), slow = pc.travelSpeed < 1; const short = r.name.replace(/^(The |Nullvald )/, ''); const at = here && here.node === node;
      return `<a class="sc tr${at ? ' at' : ''}" href="${esc(abs('hunting-grounds') + '#nt-go=' + node)}" title="${esc(`${r.name} · monsters Lv ${r.min}–${r.max}${m ? ` · ${m} from the city${slow ? ` (your horse and Boons: ${Math.round((1 - pc.travelSpeed) * 100)}% quicker than on foot)` : ''}` : ' · no travel time'}`)}">🧭 <span class="scn">${esc(short)}</span><small>${at ? 'you’re here' : m ? m.replace(' min ', 'm ') : 'no walk'}</small></a>`; }).join('');
    if (!list.length && !o.travel) return '';
    return `<div class="scs">${list.length ? `<div class="sc-h">${pins.length && !o.n ? 'Shortcuts' : 'Most used'}</div><div class="sc-g">${list.map((k) => `<a class="sc" href="${esc(abs(k))}">${PAGES[k][0]} ${esc(PAGES[k][1])}</a>`).join('')}</div>` : ''}
      ${o.travel ? `<div class="sc-h">Travel <span>opens the map with the place marked</span></div><div class="sc-g sc-t">${reg}</div>` : ''}</div>`;
  }

  onBody.click.push((e) => {
    const b = e.target.closest('[data-nxo]'); if (!b) return false;
    C.nxOpen = C.nxOpen === b.dataset.nxo ? null : b.dataset.nxo; redraw(true); return true;
  });
  Object.assign(C, { renderMeters });
})();
