document.head.insertAdjacentHTML('beforeend', `<style id="nt-cats">${NT.planner.CAT_CSS}</style>`);
/* NullTools – popup dashboard */
const { KEYS, mergeCfg, projectBar, fmtDur, clock, esc, fmtNum, abs, now, taxRate, marketValue, merchantPrice } = NT;
const $ = (s) => document.querySelector(s);

let data = {};
let cfg = mergeCfg(null);

async function load() {
  data = await chrome.storage.local.get(null); delete data.nts_apikey;   // the Player API key stays out of pages
  cfg = mergeCfg(data[KEYS.cfg]); NT.setMarketOpts(cfg, data[KEYS.boons] || null);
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
for (const [id, ic] of [['refresh', 'refresh'], ['settings', 'settings']]) $('#' + id).innerHTML = NT.ICONS.span(ic);
{ const st = document.createElement('style'); st.textContent = NT.deeds.DL_CSS + NT.missions.MS_CSS; document.head.appendChild(st); }
$('#settings').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'options' }).then(() => window.close()));
$('#refresh').addEventListener('click', async () => {
  $('#refresh').textContent = '…';
  await chrome.runtime.sendMessage({ type: 'refresh' });
  $('#refresh').textContent = '⟳';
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
    const title = p.slice(4, end), key = NT.textOf(title.replace(/<small>[\s\S]*$/, ''));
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
      NT.items.useCatalog(data[KEYS.shops]); NT.items.setTracked(data[KEYS.tracked], data[KEYS.inventory]); NT.items.setBank(data.nt_bank); NT.items.setKeepAll(data[KEYS.keepAll]); NT.planner.setFocusPoints(data[KEYS.focusPts]);
      const byName = {}; for (const p of Object.values(data[KEYS.prices] || {})) if (p?.name) byName[p.name] = p;
      const taxR = taxRate(cfg);
      const invBy = {}; for (const it of data[KEYS.inventory]?.items || []) invBy[it.name] = it;
      const valueOf = (n) => NT.sellNow(byName[n], invBy[n], cfg);
      const recipes = Object.values(data[KEYS.shops]?.items || {}).map((it) => ({ ...it, effect: NT.items.shortEffect(it) }));
      const P = NT.planner.plan({ snap, fights: data[KEYS.fights] || {}, monsters: data[KEYS.mons] || {}, inv: data[KEYS.inventory], valueOf,
        priceOf: (n) => marketValue(byName[n]), gold: data[KEYS.gold]?.g ?? null, skills: data[KEYS.skills]?.skills || {}, catalog: data[KEYS.shops],
        deeds: data[NT.KEYS.deeds]?.list || null, deedHist: data[NT.KEYS.deedHist] || {}, guild: data[KEYS.guild], train: data[KEYS.train], cal: data[KEYS.cal], boons: data[KEYS.boons], recipes, cfg, goals: data[KEYS.goals] });
      if (P.recs.length) {
        const r = P.recs[0];
        const link = r.link === 'tool' || r.link === 'tierlist' ? null : r.link;
        const dest = r.where || { 'training-hall': 'Training Hall', 'hunting-grounds': 'Hunting Grounds', gathering: 'Gathering', 'adventurers-guild': 'the Guild', inventory: 'Inventory', bank: 'the Bank', travel: 'Travel', deeds: 'Deeds' }[r.link] || 'it';
        const rp = NT.planner.recParts(r, { noCat: true, max: 140 });
        top += `<div class="nextup" data-cat="${esc(r.cat)}">${rp.icon}<div class="pm"><small class="up">Next up · ${esc(NT.planner.CAT[r.cat] || '')}</small>${rp.title}${rp.why}
          ${link ? `<a href="#" class="go" data-open="${esc(link)}">Go to ${esc(dest)} →</a>` : `<a href="#" class="go" data-hub="${r.link === 'tool' ? 'tools' : 'materials'}">Open in NullTools →</a>`}</div></div>`;
        const more = P.recs.slice(1, 3);
        if (more.length) top += `<div class="also">${more.map((x) => `<a href="#" ${x.link === 'tool' || x.link === 'tierlist' ? `data-hub="${x.link === 'tool' ? 'tools' : 'materials'}"` : `data-open="${esc(x.link)}"`} title="${esc(x.why)}" data-cat="${esc(x.cat)}"><span class="nt-ci sm">${x.icon}</span><span class="t">${esc(NT.planner.splitPct(x.title).t)}</span>${NT.planner.splitPct(x.title).pct != null ? `<span class="nt-pc">${NT.planner.splitPct(x.title).pct}%</span>` : ''}</a>`).join('')}<a href="#" class="more" data-planner="1">All suggestions →</a></div>`;
      }
    } catch (e) { console.warn('[NullTools] planner', e); }
  }

  // v0.37: the popup is a launcher – Next up, what needs you, and the way into NullTools. The full dashboard lives in the in-game window (Now).
  {
    const chips = [];
    const L = cfg.mods.missions !== false ? NT.missions.live(data[KEYS.guild], data[KEYS.fights], data[KEYS.inventory]) : null;
    if (L && !L.stale && L.ready) chips.push(`<a href="#" class="chip hot" data-open="adventurers-guild">📜 Missions <span class="cb">${L.ready} ready</span></a>`);
    else if (L && !L.stale) chips.push(`<a href="#" class="chip" data-open="adventurers-guild">📜 ${L.handed}/${L.total} missions</a>`);
    else if (L?.stale) chips.push(`<a href="#" class="chip hot" data-open="adventurers-guild">📜 New missions</a>`);
    const pk = data.nt_pack; if (pk?.slots) chips.push(`<a href="#" class="chip" data-open="inventory">🎒 Pack ${pk.used}/${pk.slots}</a>`);
    const bs = snap.cds?.booster; const bl = bs?.end ? Math.max(0, bs.end - t) : 0;
    if (bl) chips.push(`<a href="#" class="chip" data-open="inventory">🍯 Boosters: ${fmtDur(bl)}</a>`);
    top += `<div class="chips">${chips.join('')}</div>`;
    if (snap.bars.energy) { const e = projectBar(snap.bars.energy, t); top += `<a href="#" class="trainline" data-open="training-hall"><b>Training</b> · ${Math.floor(e.cur / 5)} sessions available${snap.location ? ' · 📍 ' + esc(snap.location) : ''}</a>`; }
  }
  h = `<div class="dash">${top}</div>` + h;

  $('#main').innerHTML = h; NT.ICONS.iconize($('#main'));
  $('#updated').textContent = `Updated ${ago(snap.at)}${snap.source === 'background' ? ' (background)' : ''}`;
}

function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 10 ? 'just now' : fmtDur(s) + ' ago';
}

load();
setInterval(render, 1000);
