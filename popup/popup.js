document.head.insertAdjacentHTML('beforeend', `<style id="nt-cats">${NT.planner.CAT_CSS}</style>`);
/* NullTools – popup dashboard */
const { KEYS, mergeCfg, projectBar, fmtDur, clock, esc, fmtNum, abs, now, BOSS_CLAIM_CD, MED_CAP, taxRate, marketValue, merchantPrice } = NT;
const $ = (s) => document.querySelector(s);

let data = {};
let cfg = mergeCfg(null);

async function load() {
  data = await chrome.storage.local.get(null);
  cfg = mergeCfg(data[KEYS.cfg]); NT.setMarketOpts(cfg);
  NT.THEME.applyLookToDocument(data[KEYS.ui]);
  render();
}
chrome.storage.onChanged.addListener(load);

const open = (path) => chrome.runtime.sendMessage({ type: 'open', path }).then(() => window.close());

document.addEventListener('click', (e) => {
  const ext = e.target.closest('a[href^="https://"]'); if (ext) { e.preventDefault(); chrome.tabs.create({ url: ext.href }); return; }
  const hub = e.target.closest('[data-hub]'); if (hub) { e.preventDefault(); chrome.runtime.sendMessage({ type: 'tierlist', view: hub.dataset.hub }).then(() => window.close()); return; }
  if (e.target.closest('[data-planner]')) { e.preventDefault(); chrome.runtime.sendMessage({ type: 'tierlist', view: 'planner' }).then(() => window.close()); return; }
  if (e.target.closest('[data-tier]')) { chrome.runtime.sendMessage({ type: 'tierlist' }).then(() => window.close()); return; }
  const ms = e.target.closest('a.ms-row, .ms-alert a');
  if (ms) { e.preventDefault(); open(ms.getAttribute('href')); return; }
  const dl = e.target.closest('a.dl-row');
  if (dl) { e.preventDefault(); open('deeds#deed-' + dl.dataset.deed); return; }
  const el = e.target.closest('[data-open]');
  if (el) { e.preventDefault(); open(el.dataset.open); }
});
NT.ICONS.iconize($('#quick'));
for (const [id, ic] of [['refresh', 'refresh'], ['bell', 'bell'], ['settings', 'settings']]) $('#' + id).innerHTML = NT.ICONS.span(ic);
{ const st = document.createElement('style'); st.textContent = NT.deeds.DL_CSS + NT.missions.MS_CSS; document.head.appendChild(st); }
$('#settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#refresh').addEventListener('click', async () => {
  $('#refresh').textContent = '…';
  await chrome.runtime.sendMessage({ type: 'refresh' });
  $('#refresh').textContent = '⟳';
});
$('#bell').addEventListener('click', async () => {
  cfg.alerts = !cfg.alerts;
  await chrome.storage.local.set({ [KEYS.cfg]: cfg });
});

const icon = (kind, name, fallback) => {
  const ic = data[KEYS.icons] || {};
  const src = (kind === 'monster' ? ic.monsters : ic.items)?.[name] || (fallback ? abs(fallback) : '');
  return src ? `<img class="ic" src="${esc(src)}" alt="">` : '';
};

/* every <h3> starts a section you can fold; the open/closed state is remembered */
function sections(h) {
  let fold = {}; try { fold = JSON.parse(localStorage.getItem('nt_fold') || '{}'); } catch (e) {}
  const parts = h.split(/(?=<h3>)/);
  return parts.map((p) => {
    if (!p.startsWith('<h3>')) return p;
    const end = p.indexOf('</h3>');
    const title = p.slice(4, end), key = title.replace(/<small>[\s\S]*$/, '').replace(/<[^>]+>/g, '').trim();
    return `<details class="sec" data-key="${esc(key)}" ${fold[key] ? '' : 'open'}><summary>${title}</summary><div class="sb">${p.slice(end + 5)}</div></details>`;
  }).join('');
}
document.addEventListener('toggle', (e) => {
  const d = e.target; if (!d.matches?.('details.sec')) return;
  let fold = {}; try { fold = JSON.parse(localStorage.getItem('nt_fold') || '{}'); } catch (x) {}
  if (d.open) delete fold[d.dataset.key]; else fold[d.dataset.key] = 1;
  try { localStorage.setItem('nt_fold', JSON.stringify(fold)); } catch (x) {}
}, true);

function render() {
  const snap = data[KEYS.snap];
  $('#bell').classList.toggle('off', !cfg.alerts);
  $('#bell').title = cfg.alerts ? 'Alerts on – click to mute' : 'Alerts muted – click to turn on';
  if (!snap) {
    $('#main').innerHTML = `<div class="note">No data yet. Open Nullvald once (logged in) and NullTools will start tracking.</div>`;
    return;
  }
  if (!snap.loggedIn) {
    $('#main').innerHTML = `<div class="alert" data-open="login">Not logged in to Nullvald – click to open the game and log in.</div>`;
    $('#updated').textContent = 'Checked ' + ago(snap.at);
    return;
  }
  const t = now();
  $('#name').textContent = snap.name || 'Adventurer';
  $('#lvl').textContent = snap.level ? `Lv ${snap.level}` : '';
  if (snap.xp) $('#xpbar').style.width = Math.min(100, (snap.xp.cur / snap.xp.max) * 100) + '%';
  $('#name').parentElement.title = snap.xp ? `Experience ${snap.xp.cur} / ${snap.xp.max}` : '';

  let h = '';
  if (snap.inFight) h += `<div class="alert" data-open="battle">⚔ You're in a fight – click to continue it.</div>`;

  let top = '';   // dashboard block above the foldable sections
  // ---- planner: best next things ----
  if (cfg.mods.planner !== false) {
    try {
      NT.items.useCatalog(data[KEYS.shops]); NT.items.setTracked(data[KEYS.tracked]); NT.planner.setFocusPoints(data[KEYS.focusPts]);
      const byName = {}; for (const p of Object.values(data[KEYS.prices] || {})) if (p?.name) byName[p.name] = p;
      const taxR = taxRate(cfg);
      const invBy = {}; for (const it of data[KEYS.inventory]?.items || []) invBy[it.name] = it;
      const valueOf = (n) => NT.sellNow(byName[n], invBy[n], cfg);
      const recipes = Object.values(data[KEYS.shops]?.items || {}).map((it) => ({ ...it, effect: NT.items.shortEffect(it) }));
      const P = NT.planner.plan({ snap, fights: data[KEYS.fights] || {}, monsters: data[KEYS.mons] || {}, inv: data[KEYS.inventory], valueOf,
        priceOf: (n) => marketValue(byName[n]), gold: data[KEYS.gold]?.g ?? null, skills: data[KEYS.skills]?.skills || {}, catalog: data[KEYS.shops],
        deeds: data[NT.KEYS.deeds]?.list || null, deedHist: data[NT.KEYS.deedHist] || {}, guild: data[KEYS.guild], bossClaims: data[KEYS.bossClaims] || {}, train: data[KEYS.train], cal: data[KEYS.cal], boons: data[KEYS.boons], recipes, cfg });
      if (P.recs.length) {
        const r = P.recs[0];
        const link = r.link === 'tool' || r.link === 'tierlist' ? null : r.link;
        const dest = { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[r.link] || 'it';
        const rp = NT.planner.recParts(r, { noCat: true, max: 140 });
        top += `<div class="nextup" data-cat="${esc(r.cat)}">${rp.icon}<div class="pm"><small class="up">Next up · ${esc(NT.planner.CAT[r.cat] || '')}</small>${rp.title}${rp.why}
          ${link ? `<a href="#" class="go" data-open="${esc(link)}">Go to ${esc(dest)} →</a>` : `<a href="#" class="go" data-hub="${r.link === 'tool' ? 'tools' : 'materials'}">Open in NullTools →</a>`}</div></div>`;
        const more = P.recs.slice(1, 3);
        if (more.length) top += `<div class="also">${more.map((x) => `<a href="#" ${x.link === 'tool' || x.link === 'tierlist' ? `data-hub="${x.link === 'tool' ? 'tools' : 'materials'}"` : `data-open="${esc(x.link)}"`} title="${esc(x.why)}" data-cat="${esc(x.cat)}"><span class="nt-ci sm">${x.icon}</span><span class="t">${esc(NT.planner.splitPct(x.title).t)}</span>${NT.planner.splitPct(x.title).pct != null ? `<span class="nt-pc">${NT.planner.splitPct(x.title).pct}%</span>` : ''}</a>`).join('')}<a href="#" class="more" data-planner="1">All suggestions →</a></div>`;
      }
    } catch (e) { console.warn('[NullTools] planner', e); }
  }

  // ---- bars as tiles + status chips (same layout as the in-game window) ----
  const META = { energy: ['⚡', 'Energy'], courage: ['🔥', 'Courage'], health: ['❤️', 'Health'], focus: ['🎯', 'Focus'] };
  top += '<div class="tiles">';
  for (const key of ['energy', 'courage', 'health', 'focus']) {
    const b = snap.bars[key]; if (!b) continue;
    const p = projectBar(b, t); const full = p.cur >= b.max;
    const th = +cfg.thresholds[key] || 0;
    top += `<a href="#" class="tile ${key} ${full ? 'full' : ''}" data-open="${esc(b.href)}" title="${esc(`${b.label} ${p.cur}/${b.max}${full ? '' : ' · full at ' + clock(p.fullAt)}${th ? ' · alert at ' + th : ''}`)}">
      <span class="tl1">${META[key][0]} ${META[key][1]}${cfg.alertBars?.[key] ? ' <span class="bell">🔔</span>' : ''}</span>
      <span class="big">${p.cur}<small>/${b.max}</small></span><span class="tb"><i style="width:${Math.min(100, (p.cur / b.max) * 100)}%"></i></span>
      <span class="tl2">${full ? (p.over ? 'FULL +' + p.over : 'FULL') : 'full in ' + fmtDur(p.fullAt - t)}</span></a>`;
  }
  top += '</div>';
  {
    const chips = [];
    const L = cfg.mods.missions !== false ? NT.missions.live(data[KEYS.guild], data[KEYS.fights], data[KEYS.inventory]) : null;
    if (L && !L.stale && L.ready) chips.push(`<a href="#" class="chip hot" data-open="adventurers-guild">📜 Missions <span class="cb">${L.ready} ready</span></a>`);
    else if (L && !L.stale) chips.push(`<a href="#" class="chip" data-open="adventurers-guild">📜 ${L.handed}/${L.total} missions</a>`);
    else if (L?.stale) chips.push(`<a href="#" class="chip hot" data-open="adventurers-guild">📜 New missions</a>`);
    const claims0 = data[KEYS.bossClaims] || {};
    const bz = (snap.bosses || []).find((x) => (!x.end || x.end > t) && !(claims0[x.name] && t - claims0[x.name] < BOSS_CLAIM_CD) && !(snap.level && x.level && snap.level > x.level + 15));
    if (bz) chips.push(`<a href="#" class="chip hot" data-open="${esc(bz.href)}">👑 ${esc(bz.name)} awake</a>`);
    const pk = data.nt_pack; if (pk?.slots) chips.push(`<a href="#" class="chip" data-open="inventory">🎒 Pack ${pk.used}/${pk.slots}</a>`);
    const md = snap.cds?.medical; const ml = md?.end ? Math.max(0, md.end - t) : 0;
    chips.push(`<a href="#" class="chip" data-open="inventory">🩹 Medical: ${ml ? fmtDur(ml) : 'none'}</a>`);
    const bs = snap.cds?.booster; const bl = bs?.end ? Math.max(0, bs.end - t) : 0;
    if (bl) chips.push(`<a href="#" class="chip" data-open="inventory">🍯 Boosters: ${fmtDur(bl)}</a>`);
    top += `<div class="chips">${chips.join('')}</div>`;
    if (snap.bars.energy) { const e = projectBar(snap.bars.energy, t); top += `<a href="#" class="trainline" data-open="training-hall"><b>Training</b> · ${Math.floor(e.cur / 5)} sessions available${snap.location ? ' · 📍 ' + esc(snap.location) : ''}</a>`; }
  }
  h = `<div class="dash">${top}</div>` + h;

  // ---- cooldowns ----
  const cds = snap.cds || {};
  const cdBox = (label, key, capH, link) => {
    const c = cds[key]; if (!c) return '';
    let val, pct;
    if (key === 'tolerance') { val = c.pct != null ? c.pct + '%' : '—'; pct = c.pct || 0; }
    else {
      const left = c.end ? Math.max(0, c.end - t) : 0;
      val = left ? fmtDur(left) : 'none'; pct = (left / ((capH || c.capH || 6) * 3600)) * 100;
    }
    return `<div class="cd" data-open="${link}" title="${label}"><i>${label}</i><b>${val}</b><div class="mini"><div style="width:${Math.min(100, pct)}%"></div></div></div>`;
  };
  h += `<h3>Cooldowns</h3><div class="cds">${cdBox('Medical', 'medical', 6, 'inventory')}${cdBox('Booster', 'booster', 24, 'inventory')}${cdBox('Tolerance', 'tolerance', 0, 'temple#cleansing')}</div>`;
  const med = cds.medical;
  if (med) {
    const left = med.end ? Math.max(0, med.end - t) : 0;
    const mult = 1 - 0.03 * Math.min(10, cfg.ironStomach || 0);
    const minor = left >= MED_CAP ? 0 : Math.ceil((MED_CAP - left) / (15 * 60 * mult));
    h += `<div class="row"><span class="muted">Minor draughts you can still drink in a row</span><b>${minor}</b></div>`;
  }

  // ---- bosses ----
  const claims = data[KEYS.bossClaims] || {};
  const bosses = (snap.bosses || []).filter((b) => !b.end || b.end > t);
  h += `<h3>Bosses <small>${bosses.length ? bosses.length + ' awake' : ''}</small></h3>`;
  if (!bosses.length) h += '<div class="empty">No bosses awake in your range.</div>';
  for (const b of bosses) {
    const cd = claims[b.name] ? BOSS_CLAIM_CD - (t - claims[b.name]) : 0;
    const outgrown = snap.level && b.level && snap.level > b.level + 15;
    const tag = outgrown ? '<span class="bad">outgrown</span>' : cd > 0 ? `<span class="warn">claim in ${fmtDur(cd)}</span>` : '<span class="good">claimable</span>';
    h += `<div class="row click" data-open="${esc(b.href)}"><span class="nm">${icon('monster', b.name)}<span>${esc(b.name)}
      <small>${esc(b.region)}${b.level ? ' · Lv ' + b.level : ''} · ${tag}</small></span></span>
      <span class="r">${b.left != null ? `${b.left}/${b.total} left` : ''}<br><span class="muted">${b.end ? 'leaves ' + fmtDur(b.end - t) : ''}</span></span></div>`;
  }

  // ---- Adventurers' Guild missions ----
  if (cfg.mods.missions !== false) {
    const L = NT.missions.live(data[KEYS.guild], data[KEYS.fights], data[KEYS.inventory]);
    if (L) {
      h += `<h3>Guild missions <small>${L.stale ? 'new day – open the guild' : `${L.handed}/${L.total} handed in · ${L.ready} ready`}</small></h3>
        <div class="missions">${NT.missions.render(L, { compact: true, icon: abs, link: (p) => p, ctx: { monsters: data[KEYS.mons], inv: data[KEYS.inventory] } })}</div>`;
    }
  }

  // ---- today ----
  const fights = Object.values(data[KEYS.fights] || {});
  const dayStart = Math.floor(Date.now() / 86400000) * 86400000; // midnight UTC = game day reset
  const today = fights.filter((f) => f.ts && f.ts >= dayStart);
  if (today.length) {
    const w = today.filter((f) => f.won).length;
    const gold = today.reduce((s, f) => s + f.gold, 0), xp = today.reduce((s, f) => s + f.xp, 0);
    const drops = {};
    today.forEach((f) => f.items.forEach((i) => (drops[i.name] = (drops[i.name] || 0) + i.n)));
    h += `<h3>Today <small>game day resets in ${fmtDur((dayStart + 86400000 - Date.now()) / 1000)}</small></h3>
      <div class="grid2"><div class="stat"><i>Fights</i><b>${today.length}</b> <span class="muted">${Math.round((w / today.length) * 100)}% won</span></div>
      <div class="stat"><i>Gold · XP</i><b>${fmtNum(gold)}g</b> <span class="muted">${fmtNum(xp)} XP</span></div></div>`;
    const dl = Object.entries(drops).sort((a, b) => b[1] - a[1]);
    if (dl.length) h += `<div class="pills" style="margin-top:6px">${dl.map(([n, c]) => `<span class="pill" data-open="inventory">${icon('item', n, 'assets/icons/ui/crate.png')}<b>${c}</b> ${esc(n)}</span>`).join('')}</div>`;
  }

  // ---- deeds ----
  const dd = data[NT.KEYS.deeds];
  if (cfg.mods.deeds !== false && dd?.list) {
    const mons = {};
    for (const [n, m] of Object.entries(data[KEYS.mons] || {})) if (m?.win != null) mons[n] = { win: m.win };
    const groups = NT.deeds.assessAll(dd.list, data[NT.KEYS.deedHist] || {}, { level: snap.level, monsters: mons, fights: NT.deeds.fightRecord(data[KEYS.fights]) });
    const cnt = (k) => (groups[k] || []).length;
    h += `<h3>Deeds <small>${cnt('close')} almost done · ${cnt('quick')} quick wins</small></h3>
      <div class="deeds">${NT.deeds.renderGroups(groups, { only: ['close', 'quick', 'suited'], limit: { close: 3, quick: 3, suited: 2 }, compact: true, link: (id) => 'deeds#deed-' + id, icon: abs })}</div>`;
  }

  // ---- inventory value ----
  const inv = data[KEYS.inventory];
  if (cfg.market && inv?.items?.length) {
    const prices = data[KEYS.prices] || {};
    const tax = taxRate(cfg);
    let mkt = 0, mer = 0, missing = 0; const vals = [];
    for (const it of inv.items.filter((i) => i.tradable)) {
      const mv = marketValue(prices[it.id]);
      const m = merchantPrice(prices[it.id], it);
      if (m) mer += m * it.qty;
      if (mv == null) { missing++; continue; }
      const net = Math.floor(mv * (1 - tax)) * it.qty;
      mkt += net; vals.push([it, net]);
    }
    vals.sort((a, b) => b[1] - a[1]);
    const st = (data[KEYS.syncStatus] || {}).prices?.msg || '';
    h += `<h3>Inventory value <small>${esc(st)}</small></h3>
      <div class="grid2"><div class="stat"><i>Marketplace (after tax)</i><b>${fmtNum(mkt)}g</b></div>
      <div class="stat"><i>Merchants</i><b>${fmtNum(mer)}g</b>${missing ? ` <span class="muted">${missing} unpriced</span>` : ''}</div></div>`;
    if (cfg.mods.items !== false) {
      NT.items.useCatalog(data[KEYS.shops]); NT.items.setTracked(data[KEYS.tracked]);
      let sellN = 0, sellG = 0;
      for (const it of inv.items.filter((i) => i.tradable && NT.items.isMaterial(i))) {
        const a = NT.items.advise(it, cfg); if (!a.sell) continue;
        sellN += a.sell;
        const mv = marketValue(prices[it.id]); const m = merchantPrice(prices[it.id], it);
        sellG += Math.max(mv != null ? Math.floor(mv * (1 - tax)) : 0, m || 0) * a.sell;
      }
      h += `<div class="row click" data-tier="1"><span class="nm">📦 <span>Safe to sell: <b>${sellN}</b> materials &amp; loot<small>Tier list – what to keep and what to sell</small></span></span><span class="r"><b>~${fmtNum(sellG)}g</b></span></div>`;
    }
    for (const [it, v] of vals.slice(0, 4)) {
      h += `<div class="row click" data-open="market?view=${esc(it.id)}"><span class="nm">${icon('item', it.name, 'assets/icons/ui/crate.png')}<span>${esc(it.name)} <span class="muted">×${it.qty}</span></span></span><span class="r"><b>${fmtNum(v)}g</b></span></div>`;
    }
  }

  // ---- badges ----
  const bd = snap.badges || {};
  const pills = [['messages', '✉ Messages', 'messages'], ['events', '📣 Events', 'events'], ['boons', '✨ Boons', 'boons']]
    .filter(([k]) => bd[k] > 0)
    .map(([k, label, path]) => `<span class="pill hot" data-open="${path}">${label} <b>${bd[k]}</b></span>`).join('');
  if (pills) h += `<h3>Waiting for you</h3><div class="pills">${pills}</div>`;

  $('#main').innerHTML = sections(h); NT.ICONS.iconize($('#main'));
  $('#updated').textContent = `Updated ${ago(snap.at)}${snap.source === 'background' ? ' (background)' : ''}`;
}

function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 10 ? 'just now' : fmtDur(s) + ' ago';
}

load();
setInterval(render, 1000);
