document.head.insertAdjacentHTML('beforeend', `<style id="nt-cats">${NT.planner.CAT_CSS}</style>`);
/* NullTools – Items & recipes page: tier list of materials and a recipe overview, everything clickable */
const { KEYS, esc, abs, fmtNum, taxRate, merchantPrice } = NT;
const $ = (s) => document.querySelector(s);
let data = {};
let pc = NT.playerContext.build({});   // the Player context, built from storage on open and on every change
NT.itemTip.attach(document, { vars: () => NT.THEME.themeVars(data[KEYS.ui]), items: () => data[KEYS.inventory]?.items || [], pc: () => pc, catalog: () => data[KEYS.shops] });
let view = (location.hash.match(/view=(\w+)/) || [])[1] || 'materials';
const tierOn = new Set(['S', 'A', 'B', 'C', '?']);
let shopOn = 'all';
const stageOn = new Set(['starter', 'early', 'mid', 'late', 'end']);
let trackedOnly = false;
let sellOnly = false;   // v0.64: Library › Items shows only what has spare to sell (the header's count)
let huntSort = 'gold';
const SORTS = {
  materials: [['tier', 'Tier, most owned first'], ['value', 'Most valuable first'], ['cheap', 'Cheapest first'], ['stage', 'Progression (early → late)'], ['name', 'Name']],
  recipes: [['shop', 'By shop'], ['stage', 'Progression (early → late)'], ['cheap', 'Cheapest first'], ['exp', 'Most expensive first'], ['value', 'Best value (most per gold)'], ['cd', 'Most per cooldown hour'], ['ready', 'Ready to make first']],
};
const sortBy = { materials: 'tier', recipes: 'shop' };
try { Object.assign(sortBy, JSON.parse(localStorage.getItem('nt_sort') || '{}')); } catch (e) {}
$('#sort').addEventListener('change', () => { sortBy[view] = $('#sort').value; try { localStorage.setItem('nt_sort', JSON.stringify(sortBy)); } catch (e) {} render(); });

/* tracking (stored in chrome.storage so the in-game pages see it too) */
const tracked = () => data[KEYS.tracked] || {};
async function setTrack(key, rec, delta) {
  const t = { ...tracked() };
  if (delta === 'toggle') { if (t[key]) delete t[key]; else t[key] = rec; }
  else if (t[key]) { t[key] = { ...t[key], qty: Math.max(0, (t[key].qty || 1) + delta) }; if (!t[key].qty) delete t[key]; }
  await chrome.storage.local.set({ [KEYS.tracked]: t });
}
const trackRec = (r) => NT.items.trackRec(r, 1);
// track a whole kit (happy jump): each item at least at the kit's amount
async function trackKit(list) {
  let t = { ...tracked() };
  for (const { name, qty } of list) { const r = recipeList().find((x) => x.name === name); if (r) t = NT.items.trackSet(t, r, Math.max(qty, NT.items.trackedQty(t, name))); }
  await chrome.storage.local.set({ [KEYS.tracked]: t });
}
const keyOf = (r) => String(r.id || r.name);

/* quick theme switch – same setting as the in-game window (stored in nt_ui) */
function drawThemes() {
  const cur = (data[KEYS.ui] || {}).theme || 'brass';
  $('#qtheme').innerHTML = Object.entries(NT.THEME.THEMES).map(([k, t]) => `<button data-qt="${k}" class="${cur === k ? 'on' : ''}" title="${t.label}">${t.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</button>`).join('');
}
document.addEventListener('click', async (e) => {
  const q = e.target.closest('[data-qt]'); if (!q) return;
  const ui = (await chrome.storage.local.get(KEYS.ui))[KEYS.ui] || {};
  await chrome.storage.local.set({ [KEYS.ui]: { ...ui, theme: q.dataset.qt } });
});
NT.ICONS.iconize(document.querySelector('.side'));
const open = (path) => chrome.runtime.sendMessage({ type: 'open', path });
document.addEventListener('click', (e) => {
  const tr = e.target.closest('[data-track]');
  if (tr) { e.preventDefault(); e.stopPropagation(); const r = recipeById(tr.dataset.track); if (r || tracked()[tr.dataset.track]) setTrack(tr.dataset.track, r ? trackRec(r) : null, 'toggle'); return; }
  const tq = e.target.closest('[data-tq]'); if (tq) { e.preventDefault(); setTrack(tq.dataset.tq, null, +tq.dataset.d); return; }
  const st = e.target.closest('[data-stage]'); if (st) { const k = st.dataset.stage; stageOn.has(k) ? stageOn.delete(k) : stageOn.add(k); if (!stageOn.size) NT.items.STAGES.forEach((x) => stageOn.add(x[0])); render(); return; }
  if (e.target.closest('[data-tonly]')) { trackedOnly = !trackedOnly; render(); return; }
  if (e.target.closest('[data-sonly]')) { sellOnly = !sellOnly; render(); return; }
  const a = e.target.closest('[data-open]');
  if (a) { e.preventDefault(); const p = a.dataset.open; if (p === 'tool' || p === 'tierlist') { view = p === 'tool' ? 'tools' : 'materials'; location.hash = 'view=' + view; render(); } else open(p); return; }
  const hs = e.target.closest('[data-hsort]'); if (hs) { huntSort = hs.dataset.hsort; render(); return; }
  const v = e.target.closest('[data-view]'); if (v) { view = v.dataset.view; location.hash = 'view=' + view; render(); return; }
  const t = e.target.closest('[data-tier]'); if (t) { tierOn.has(t.dataset.tier) ? tierOn.delete(t.dataset.tier) : tierOn.add(t.dataset.tier); render(); return; }
  const s = e.target.closest('[data-shop]'); if (s) { shopOn = s.dataset.shop; render(); }
});
$('#opts').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.sendMessage({ type: 'options' }); });
// quick updates in the sidebar: the same reads the background does on its own, started now (read-only page fetches)
const SYNC = { prices: ['syncPrices', 'Scanning market and inventory…'], fights: ['syncFights', 'Syncing the fight log…'] };
const syncNote = () => { const st = data[KEYS.syncStatus] || {}, last = ['prices', 'fights'].map((k) => st[k]).filter(Boolean).sort((a, b) => b.at - a.at)[0]; $('#syncst').textContent = last ? last.msg : ''; };
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-sync]'); if (!b) return;
  e.preventDefault(); if (b.getAttribute('aria-busy') === 'true') return;
  const [type, busy] = SYNC[b.dataset.sync], isP = b.dataset.sync === 'prices';
  b.setAttribute('aria-busy', 'true'); $('#syncst').textContent = busy;
  if (isP) { mBusy = true; if (view === 'market') render(); }
  try { await chrome.runtime.sendMessage({ type }); } catch (er) { $('#syncst').textContent = 'Could not reach NullTools – reload the page.'; }
  b.removeAttribute('aria-busy'); syncNote();
  if (isP) { mBusy = false; if (view === 'market') render(); }
});
$('#q').addEventListener('input', () => render());
// training calculator inputs: only the results re-render, so typing keeps focus
document.addEventListener('input', (e) => {
  const t = e.target.closest?.('[data-c]'); if (!t || view !== 'calc') return;
  const C = calcState(), k = t.dataset.c;
  if (k.startsWith('sw:')) C.sweets[k.slice(3)] = Math.max(0, +t.value || 0); else if (t.type === 'checkbox') C[k] = t.checked ? 1 : 0; else C[k] = t.value === '' ? '' : +t.value;
  calcSave(); $('#cout').innerHTML = calcOut();
});
document.addEventListener('click', (e) => {
  const tk = e.target.closest('[data-trkkit]'); if (tk) { e.preventDefault(); try { trackKit(JSON.parse(tk.dataset.trkkit)); } catch (er) {} return; }
  const nb = e.target.closest('.nfo-b'); if (nb) { const w = nb.parentElement, open = !w.classList.contains('open'); document.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open')); w.classList.toggle('open', open); nb.setAttribute('aria-expanded', open); return; }
  if (!e.target.closest('.nfo-pop')) document.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open'));
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open')); });
document.addEventListener('click', (e) => {
  if (view !== 'calc') return;
  const q = e.target.closest('[data-cset]'); if (q) { calcState()[q.dataset.cset] = +q.dataset.v; calcSave(); render(); return; }
  if (e.target.closest('[data-cmine]')) { const sw = calcState().sweets; calc = null; calcState().sweets = sw; calcSave(); render(); return; }
  if (e.target.closest('[data-creset]')) { calcState().sweets = {}; calcSave(); render(); }   // clears tonics and sweets
});
$('#own').addEventListener('change', () => render());
// Items view: pick a line to open its details, fold tier headings, the filter pills
document.addEventListener('click', (e) => {
  if (view !== 'materials') return;
  if (!e.target.closest('details.pop')) { popOpen = null; document.querySelectorAll('details.pop[open]').forEach((d) => d.removeAttribute('open')); }
  if (e.target.closest('[data-ownp]')) { $('#own').checked = !$('#own').checked; render(); return; }
  const ic = e.target.closest('[data-icat]'); if (ic) { iCat = ic.dataset.icat; try { localStorage.setItem('nt_icat', iCat); } catch (er) {} render(); return; }
  const f = e.target.closest('[data-tfold]'); if (f) { const t = f.dataset.tfold; tFold.has(t) ? tFold.delete(t) : tFold.add(t); try { localStorage.setItem('nt_tfold', JSON.stringify([...tFold])); } catch (er) {} render(); return; }
  if (e.target.closest('[data-iclose]')) { selItem = null; render(); return; }
  const r = e.target.closest('[data-isel]'); if (r) { selItem = selItem === r.dataset.isel ? null : r.dataset.isel; render(); document.querySelector(`[data-isel="${CSS.escape(selItem || r.dataset.isel)}"]`)?.focus({ preventScroll: true }); return; }
});
document.addEventListener('toggle', (e) => { const d = e.target; if (d.matches?.('details.pop')) { if (d.open) { popOpen = d.dataset.pop; document.querySelectorAll('details.pop[open]').forEach((o) => o !== d && o.removeAttribute('open')); } else if (popOpen === d.dataset.pop) popOpen = null; } }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && view === 'materials' && selItem) { selItem = null; render(); } });

async function load() {
  data = await chrome.storage.local.get(null); delete data.nts_apikey;   // the Player API key stays out of pages
  pc = NT.playerContext.build(data);
  NT.THEME.applyLookToDocument(data[KEYS.ui]); drawThemes(); syncNote();
  render();
}
chrome.storage.onChanged.addListener(load);

/* ---------- helpers ---------- */
const icons = () => data[KEYS.icons] || {};
const iconUrl = (name, fallback) => icons().items?.[name] || (fallback ? abs(fallback) : '');
const idOf = (name) => icons().ids?.[name] || icons().itemIds?.[name] || null;
function itemLink(name, inv) {
  if (inv?.id) return `inventory#item-${inv.id}`;
  const id = idOf(name);
  return id ? `market?view=${id}` : 'market';
}
const shopLink = (u) => (u.shopPath || 'shops') + (u.productId ? `#nt-item-${u.productId}` : '');
const srcLink = (src) => (src.type === 'gathered' || src.type === 'bonus' ? 'gathering' : src.type === 'loot' ? 'hunting-grounds' : null);
const img = (url, alt = '') => (url ? `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : '');
const playerLevel = () => data[KEYS.snap]?.level ?? null;
const mySkills = () => data[KEYS.skills]?.skills || null;
function recipeById(key) { return recipeList().find((r) => keyOf(r) === key) || null; }
function stageChips() {
  return NT.items.STAGES.map(([k, l, , d, c]) => `<button data-stage="${k}" class="${stageOn.has(k) ? 'on' : ''}" title="${esc(d)}" style="${stageOn.has(k) ? `border-color:${c};color:${c}` : ''}">${esc(l)}</button>`).join('');
}
const stagePill = (st) => `<span class="stg" style="color:${st.color};border-color:${st.color}" title="${esc(st.desc)}${st.level ? ` (needs level ${st.level} sources)` : ''}">${esc(st.label)}</span>`;
const goldNow = () => pc.funds;   // carried + Bank: the game pays from both
const haveMap = () => NT.items.haveOf(data[KEYS.inventory]?.items);   // event copies count as the usual item
// what a material is worth to you if sold (best of market after tax and merchants)
const sellValueFn = () => pc.valueOf;   // merchants, buy orders, or a market price backed by real trades
const priceByName = () => pc.priceBy;

/* ---------- materials view (v0.42: one line per item, details on the side) ---------- */
let selItem = null, popOpen = null;
let iCat = (() => { try { const c = localStorage.getItem('nt_icat'); return NT.items.CATEGORIES.some((x) => x[0] === c) ? c : 'all'; } catch (e) { return 'all'; } })();
const tFold = new Set((() => { try { return JSON.parse(localStorage.getItem('nt_tfold') || '[]'); } catch (e) { return []; } })());
let matRows = [];
function renderMaterials() {
  const inv = data[KEYS.inventory];
  const prices = priceByName();
  const tax = taxRate(pc);
  const q = $('#q').value.trim().toLowerCase();
  const onlyOwn = $('#own').checked;
  // wide: consumables and special items too (0.60). Only materials and loot (core) get keep/sell advice.
  const items = NT.items.allItems(inv, pc, { wide: true }).map((x) => {
    const p = prices[x.name];
    const mv = NT.marketValue(p, pc);
    return { ...x, p, net: mv != null ? Math.floor(mv * (1 - tax)) : null, mer: merchantPrice(p, x.inv), adv: x.inv && x.core ? NT.items.advise(x.inv, pc) : null };
  });
  const seen = data[KEYS.seen] || {};

  let sellCount = 0, sellBest = 0, kinds = 0, keepKinds = 0, listKinds = 0;
  for (const x of items) {
    if (!x.adv) continue;
    if (x.adv.sell && x.inv.tradable !== false) { kinds++; sellCount += x.adv.sell; const pl = NT.sellPlan(x.p, x.inv, pc, x.adv.sell); x.plan = pl; sellBest += pl.total; if (pl.listQty) listKinds++; }
    if (x.adv.keep || x.adv.worth) keepKinds++;   // v0.64: an item you sell part of and keep part of counts as kept too
  }
  $('#sum').className = 'sum slim';
  $('#sum').innerHTML = inv?.items?.length
    ? `<button type="button" class="sumb${sellOnly ? ' on' : ''}" data-sonly aria-pressed="${sellOnly}" title="${sellOnly ? 'Show every item again' : 'Show only the items with some to sell'}"><b>${fmtNum(sellCount)}</b> spare to sell <span class="muted">(${kinds} kinds)</span> <span class="sumgo">${sellOnly ? 'Show all' : 'Show them'}</span></button><span><b class="gd">${NT.fmtGold(sellBest)}</b> realistic value${listKinds ? ` <span class="muted">· ${listKinds} worth listing</span>` : ''}</span><span><b>${keepKinds}</b> kinds kept</span>`
    : `<span><b>Inventory not read yet</b> <span class="muted">– open the game's Inventory once to see what you own here</span></span>`;
  // one filter bar: owned, tier, stage, tracked (tier and stage open a small tick list)
  const allT = tierOn.size === NT.items.TIERS.length, allS = stageOn.size === NT.items.STAGES.length;
  const tierLbl = allT ? 'All' : [...tierOn].join(', ') || 'none';
  const stLbl = allS ? 'All' : NT.items.STAGES.filter((s) => stageOn.has(s[0])).map((s) => s[1]).join(', ');
  const pop = (k, label, body) => `<details class="pop" data-pop="${k}" ${popOpen === k ? 'open' : ''}><summary class="pill${(k === 'tier' && !allT) || (k === 'stage' && !allS) ? ' on' : ''}">${label} ▾</summary><div class="popb">${body}</div></details>`;
  // the category bar (All items / Materials / Consumables / Loot / Special Items)
  const cnt = { all: items.length }; for (const x of items) cnt[x.cat] = (cnt[x.cat] || 0) + 1;
  $('#stages').innerHTML = `<div class="icats" role="tablist" aria-label="Item category">${NT.items.CATEGORIES.map(([k, l]) => `<button type="button" role="tab" data-icat="${k}" aria-selected="${iCat === k}" class="${iCat === k ? 'on' : ''}">${esc(l)}<span class="n">${fmtNum(cnt[k] || 0)}</span></button>`).join('')}</div>`;
  $('#filters').innerHTML = `<button class="pill${onlyOwn ? ' on' : ''}" data-ownp aria-pressed="${onlyOwn}">I own it</button>`
    + pop('tier', `Tier: ${esc(tierLbl)}`, NT.items.TIERS.map(([t, l, , c]) => `<label><input type="checkbox" data-tier="${t}" ${tierOn.has(t) ? 'checked' : ''}><span class="tl" style="background:${c}">${t}</span>${esc(l)}</label>`).join(''))
    + pop('stage', `Stage: ${esc(stLbl)}`, NT.items.STAGES.map(([k, l, , d, c]) => `<label title="${esc(d)}"><input type="checkbox" data-stage="${k}" ${stageOn.has(k) ? 'checked' : ''}><span class="stg" style="color:${c};border-color:${c}">${esc(l)}</span></label>`).join(''))
    + `<button class="pill${sellOnly ? ' on' : ''}" data-sonly aria-pressed="${sellOnly}">Spare to sell</button>`
    + `<button class="pill${trackedOnly ? ' on' : ''}" data-tonly aria-pressed="${trackedOnly}">🎯 Tracked</button>`;
  const tn = NT.items.trackedNeeds(pc);
  const val = (x) => (x.p || x.mer != null) ? NT.sellNow(x.p, x.inv, pc) : 0;
  const srt = sortBy.materials;
  let h = '', rows = [];
  // materials and loot sit under their tiers; consumables and special items (no advice) under groups of their own
  const inCat = (x) => iCat === 'all' || x.cat === iCat;
  // "Spare to sell": one list of everything with some to sell, whatever its tier, biggest value first – the header's count
  const SELLG = ['$', 'Spare to sell', 'What you can sell and still keep what your next steps need. Each row says how many to sell and keep', '#7fd06a', null, true];
  for (const [tier, label, desc, color, grp, sg] of sellOnly ? [SELLG] : [...NT.items.TIERS, ...XGROUPS]) {
    if (!sg && !grp && !tierOn.has(tier)) continue;
    let list = sg ? items.filter((x) => inCat(x) && x.adv?.sell && x.inv?.tradable !== false)
      : items.filter((x) => inCat(x) && (grp ? !x.core && x.cat === grp : x.core && x.tier === tier && stageOn.has(matStage(x).key)));
    if (onlyOwn) list = list.filter((x) => x.inv);
    if (trackedOnly) list = list.filter((x) => tn[x.name]);
    if (q) list = list.filter((x) => (x.name + ' ' + x.src.text + ' ' + (NT.items.EFFECTS[NT.items.baseName(x.name)] || '') + ' ' + x.uses.map((u) => u.use + ' ' + (u.effect || '')).join(' ')).toLowerCase().includes(q));
    if (!list.length) continue;
    if (sg) list.sort((a, b) => (b.plan?.total || 0) - (a.plan?.total || 0)); else list.sort(srt === 'value' ? (a, b) => val(b) - val(a) : srt === 'cheap' ? (a, b) => (val(a) || Infinity) - (val(b) || Infinity)
      : srt === 'stage' ? (a, b) => (a.src.level ?? 999) - (b.src.level ?? 999) || a.name.localeCompare(b.name)
      : srt === 'name' ? (a, b) => a.name.localeCompare(b.name)
      : (a, b) => (!!b.inv - !!a.inv) || (b.inv?.qty || 0) - (a.inv?.qty || 0) || a.name.localeCompare(b.name));
    const folded = tFold.has(tier) && !q && !sg;
    h += `<button type="button" class="tierh" data-tfold="${tier}" aria-expanded="${!folded}"><span class="tl" style="background:${color}">${tier}</span><b>${esc(label)}</b><span class="td">${esc(desc)}</span>${!sg && list.some((x) => x.adv?.sell) ? `<span class="tsell" title="Items in this group with some to sell">${list.filter((x) => x.adv?.sell).length} to sell</span>` : ''}<span class="tn">${list.length}</span><span class="fold">${folded ? '▸' : '▾'}</span></button>`;
    if (folded) continue;
    for (const x of list) { rows.push(x); h += materialRow(x, val(x), tn[x.name], NT.items.isNew(seen[x.name])); }
  }
  matRows = rows;
  if (selItem && !rows.some((x) => x.name === selItem)) selItem = null;
  const sel = rows.find((x) => x.name === selItem);
  return `<div class="ilay${sel ? ' has-sel' : ''}"><div class="ilist" role="list">${h ? `<div class="colh" aria-hidden="true"><span></span><span>Item</span><span>Stage</span><span>You have</span><span>Advice</span><span>Worth</span></div>${h}` : '<div class="empty">Nothing matches.</div>'}</div>
    <aside class="idet" aria-live="polite">${sel ? materialDetail(sel, tn[sel.name]) : '<div class="idet-empty">Pick an item to see what it makes, why NullTools keeps or sells it, and its prices.</div>'}</aside></div>`;
}
function adviceTags(x) {
  const a = x.adv; if (!a) return '';
  if (a.mine) return `<span class="pill2 keep mine" title="You chose to keep all of these">Keep all</span>`;
  return `${a.sell ? `<span class="pill2 sell">Sell ${fmtNum(a.sell)}</span>` : ''}${a.keep ? `<span class="pill2 keep">${a.all ? 'Keep all' : 'Keep ' + fmtNum(a.keep)}</span>` : ''}${a.worth ? `<span class="pill2 keep later" title="${esc(a.why.find((w) => /^Worth keeping/.test(w)) || 'Used later')}">Worth keeping ${fmtNum(a.worth)}</span>` : ''}`;
}
// the small line under a consumable or special item: what it does, else its kind
function subOf(x) {
  const b = NT.items.baseName(x.name), r = x.core ? null : pc.recipes.find((y) => y.name === b);
  return NT.items.EFFECTS[b] || r?.effect || NT.items.MEALS.find((m) => m[0] === b)?.[1] || ({ consumables: 'Consumable', special: 'Special item', other: x.inv?.category || '' }[x.cat] || '');
}
// detail panel for a consumable or special item: what it does, what it's made from, bound or not
function useInfo(x) {
  const b = NT.items.baseName(x.name), r = pc.recipes.find((y) => y.name === b);
  const lines = [b !== x.name ? `Works like ${b} (event item)` : '', isBound(x) ? 'Bound to you – it can’t be sold' : ''].filter(Boolean);
  return `${lines.length ? `<div class="advb dim"><small>${esc(lines.join(' · '))}</small></div>` : ''}${r ? `<h5>Shop</h5><div class="kv"><span>${r.shopName ? `<a href="#" data-open="${esc(r.path + (r.id ? '#nt-item-' + r.id : ''))}">${esc(r.shopName)}</a>` : 'Shop'}</span><b>${esc(r.price || '')}</b></div>${r.needs?.length ? `<div class="kv"><span>Made from</span><b>${esc(r.needs.map((n) => `${n.qty}× ${n.name}`).join(', '))}</b></div>` : ''}` : ''}`;
}
const ROUTE = { merchants: 'merchants', market: 'Marketplace', order: 'buy order', mixed: 'mixed' };
function worthCell(x, each) {
  if (x.plan && x.plan.total) return `${NT.fmtGold(x.plan.total)}<small>${x.plan.listQty ? 'Marketplace' : x.plan.orderQty ? 'buy order' : 'merchants'}</small>`;
  return each ? `${NT.fmtGold(each)}<small>each</small>` : '–';
}
// groups after the tiers for what gets no keep/sell advice: [key, label, description, colour, category]
const XGROUPS = [['U', 'Consumables', 'Boosters, healing and meals. Use them or sell them – no keep/sell advice here', '#c99be0', 'consumables'],
  ['E', 'Special items', 'Event and supporter items. Bound ones can’t be sold', '#e3b65c', 'special'],
  ['…', 'Other', 'NullTools doesn’t know what kind of item this is yet', '#9c8b6c', 'other']];
const fallbackIcon = (x) => (x.cat === 'consumables' ? '🧪' : x.cat === 'special' ? '✨' : x.src.type === 'loot' ? '💀' : '⛏');
const isBound = (x) => x.inv?.tradable === false;
function materialRow(x, each, tq, isNew) {
  const ms = matStage(x); const ic = iconUrl(x.name, x.inv?.icon);
  return `<button type="button" class="irow${x.inv ? ' own' : ''}${selItem === x.name ? ' sel' : ''}" data-isel="${esc(x.name)}" role="listitem" aria-pressed="${selItem === x.name}">
    <span class="ico">${ic ? img(ic, '') : fallbackIcon(x)}</span>
    <span class="nm"><b>${esc(x.name)}${isNew ? ' <span class="newt" title="First seen in your inventory in the last 7 days">New</span>' : ''}${tq ? ' <span class="trk-d" title="On your tracking list">🎯</span>' : ''}</b><small>${esc(x.src.text || subOf(x))}</small></span>
    <span>${ms.label ? stagePill(ms) : ''}</span>
    <span class="q${x.inv ? '' : ' no'}">${x.inv ? fmtNum(x.inv.qty) : '–'}</span>
    <span class="adv2">${adviceTags(x)}</span>
    <span class="v">${isBound(x) ? '<small>bound</small>' : worthCell(x, each)}</span></button>`;
}
function materialDetail(x, tq) {
  const ms = matStage(x); const link = itemLink(x.name, x.inv); const ic = iconUrl(x.name, x.inv?.icon); const sl = srcLink(x.src); const a = x.adv;
  const seen = new Set(); const uses = [];
  for (const u of x.uses) { if (seen.has(u.use)) continue; seen.add(u.use); uses.push(u); }
  const makes = uses.map((u) => {
    const gear = u.kind !== 'consumable';
    const pic = u.icon ? abs(u.icon) : iconUrl(u.use, gear ? 'assets/icons/deeds/slayer.png' : 'assets/icons/ui/potion.png');
    return `<a class="dmk" href="#" data-open="${esc(shopLink(u))}" title="${esc(`${u.desc || ''}${u.shopName ? '\nSold at ' + u.shopName : ''}\nClick to open the shop`)}">${img(pic)}<span class="u">${esc(u.use)}</span>${u.effect ? `<span class="eff">${esc(u.effect)}</span>` : ''}<span class="q">×${u.qty}</span></a>`;
  }).join('');
  const mission = !x.uses.length && x.tier === 'B' ? `<a class="dmk" href="#" data-open="adventurers-guild">${img(abs('assets/icons/adventurers_guild.png'))}<span class="u">${x.src.type === 'loot' ? 'Guild collections' : 'Guild gathering orders'}</span><span class="q">×${x.src.type === 'loot' ? 3 : 10}</span></a>` : '';
  const pa = x.p ? NT.assessMarket(x.p, pc) : null;
  const plan = x.plan;
  return `<button type="button" class="idet-x" data-iclose aria-label="Close">×</button>
    <div class="dh"><a class="ico big" href="#" data-open="${esc(link)}"${NT.itemTip.attr(x.name, x.inv?.id)}>${ic ? img(ic, x.name) : fallbackIcon(x)}</a>
      <div><h2>${esc(x.name)}</h2><div class="dsrc">${sl ? `<a href="#" data-open="${sl}">${esc(x.src.text || '')}</a>` : esc(x.src.text || subOf(x))}${ms.label ? ' · ' + stagePill(ms) : ''}</div></div></div>
    ${a ? `<div class="advb"><div class="l1">${adviceTags(x)}</div>${a.why.length && !a.mine ? `<small>${esc(a.why.join('; '))}</small>` : ''}${plan && plan.why?.length ? `<small>${esc(plan.why.join('; '))}</small>` : ''}${keepAllCtl(x)}</div>`
      : x.core ? `<div class="advb dim"><small>${esc(NT.items.TIERS.find((t) => t[0] === x.tier)?.[2] || '')}</small></div>` : useInfo(x)}
    ${x.inv || tq ? `<h5>You have</h5>${x.inv ? `<div class="kv"><span>In your inventory</span><b>${fmtNum(x.inv.qty)}</b></div>` : ''}${tq ? `<div class="kv"><span>🎯 Tracked recipes need</span><b>${fmtNum(tq)}${(x.inv?.qty || 0) >= tq ? ' ✓' : ''}</b></div>` : ''}` : ''}
    ${makes || mission ? `<h5>${makes ? 'Makes' : 'Used for'}</h5><div class="dmks">${makes}${mission}</div>` : ''}
    ${x.mer != null || pa ? `<h5>Price</h5>${x.mer != null ? `<div class="kv"><span>Merchants</span><b>${NT.fmtGold(x.mer)} each${x.inv ? ` · ${NT.fmtGold(x.mer * x.inv.qty)} all` : ''}</b></div>` : ''}
      ${pa ? `<div class="kv"><span>Marketplace ${verdictChip(x.p)}</span><b>${priceLine(x) || '–'}</b></div>` : ''}${x.p?.buyOrder ? `<div class="kv"><span>Buy order</span><b>${NT.fmtGold(x.p.buyOrder)}${x.p.wants ? ` · wants ${x.p.wants}` : ''}</b></div>` : ''}` : ''}
    <div class="acts"><a class="btn primary" href="#" data-open="${esc(link)}">${x.inv ? 'Open in Inventory' : 'Open on the Marketplace'}</a>${x.inv ? `<a class="btn" href="#" data-open="${esc(idOf(x.name) || x.inv?.id ? `market?view=${x.inv?.id || idOf(x.name)}` : 'market')}">Market ↗</a>` : ''}</div>`;
}

// the player's own "Keep all": switch the sell advice off for one item, and back on
function keepAllCtl(x) {
  const a = x.adv; if (!a || !x.inv) return '';
  if (a.mine) return `<div class="kall"><span>You keep all of these. NullTools won't suggest selling them.</span><button type="button" class="btn sm" data-keepall="${esc(x.name)}" data-on="0">Follow NullTools advice</button></div>`;
  if (a.all) return '';
  return `<div class="kall"><button type="button" class="btn sm" data-keepall="${esc(x.name)}" data-on="1" title="Never suggest selling this item, for example when it is costly to farm again">✋ Keep all, don't sell</button></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-keepall]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  chrome.storage.local.set({ [KEYS.keepAll]: NT.items.toggleKeepAll(data[KEYS.keepAll], b.dataset.keepall, b.dataset.on === '1') });   // storage change redraws
}, true);

// market price only when it is backed by real sales; a lone ask is shown as such, never as a price
function priceLine(x) {
  const a = x.p ? NT.assessMarket(x.p, pc) : null; if (!a) return '';
  if (a.phantom) return `<span class="bad" title="${esc(fairTip(x.p))}">⚠ ask ${NT.fmtGold(a.ask)} not real</span>`;
  if (!a.fair) return a.ask ? `<span class="muted" title="No real trades yet">ask ${NT.fmtGold(a.ask)} · unproven</span>` : '';
  const net = x.net != null ? NT.fmtGold(x.net) + ' after tax' : '';
  return `<span title="${esc(fairTip(x.p))}">Market <b>${net}</b> · ${a.sold7}/wk${a.flags.includes('slow') ? ' <span class="muted">(slow)</span>' : ''}</span>`;
}
function verdictChip(p) {
  const a = p ? NT.assessMarket(p, pc) : null; if (!a) return '';
  const V = NT.VERDICTS[a.verdict];
  return `<span class="vchip" style="color:${V[1]};border-color:${V[1]}" title="${esc(V[2] + '\n' + fairTip(p))}">${V[0]}</span>`;
}
function fairTip(p) {
  const a = p ? NT.assessMarket(p, pc) : null; if (!a) return '';
  return [a.fair != null ? `Fair price ${NT.fmtGold(a.fair)} (median of ${a.trades} real trades, ${a.units} sold)` : 'No reliable trades',
    a.trend != null ? `trend ${a.trend > 0 ? '+' : ''}${Math.round(a.trend * 100)}%` : '', a.ratio != null ? `${a.ratio.toFixed(1)}× shop value` : '',
    a.outliers ? `${a.outliers} odd trades ignored` : '', a.capped ? `capped at ${pc.market.cap}× shop value` : '', a.avg7 ? `game's 7-day avg ${NT.fmtGold(a.avg7)}` : ''].filter(Boolean).join(' · ');
}
function matStage(x) {
  const lv = x.src?.level;
  if (lv == null) return { key: x.src?.type === 'loot' ? 'early' : 'starter' };
  const st = [...NT.items.STAGES].reverse().find((s) => s[2] && lv >= s[2]) || NT.items.STAGES[1];
  return { key: st[0], label: st[1], color: st[4], desc: st[3], level: lv };
}
/* ---------- recipes view ---------- */
// the shop catalogue's recipes, else the wiki recipes (a copy: views sort it)
const recipeList = () => pc.recipes.slice();
function renderRecipes() {
  const have = haveMap();
  const q = $('#q').value.trim().toLowerCase();
  const onlyOwn = $('#own').checked;
  const all = recipeList();
  let list = all;
  const shops = [...new Set(list.map((r) => r.shopName.replace(/ \(.*\)$/, '')))];
  $('#filters').innerHTML = ['all', ...shops].map((s) => `<button data-shop="${esc(s)}" class="${shopOn === s ? 'on' : ''}">${s === 'all' ? 'All shops' : esc(s)}</button>`).join('');
  $('#stages').innerHTML = `<span class="muted small">Stage</span>${stageChips()}<button data-tonly class="${trackedOnly ? 'on' : ''}">🎯 Tracked only</button>`;
  if (shopOn !== 'all') list = list.filter((r) => r.shopName.startsWith(shopOn));
  if (q) list = list.filter((r) => (r.name + ' ' + r.effect + ' ' + r.desc + ' ' + r.needs.map((n) => n.name).join(' ')).toLowerCase().includes(q));
  const withNeeds = (r) => r.needs.length > 0;
  const canMake = (r) => (r.needs.length ? Math.min(...r.needs.map((n) => Math.floor((have[n.name] || 0) / n.qty))) : Infinity);
  if (onlyOwn) list = list.filter((r) => withNeeds(r) && r.needs.some((n) => have[n.name]));
  const T = tracked();
  if (trackedOnly) list = list.filter((r) => T[keyOf(r)]);
  const valueOf = sellValueFn();
  const ctx = { skills: mySkills(), level: playerLevel() };
  list = list.map((r) => {
    const st = NT.items.stageOf(r);
    const g = NT.items.goldOf(r.price) ?? 0;
    const mat = r.needs.reduce((a, n) => a + (valueOf(n.name) || 0) * n.qty, 0);
    const amount = NT.items.amountOf(r.effect), cd = NT.items.cooldownMin(r.stats);
    return { ...r, st, gold: g, cost: g + mat, per1k: amount && g + mat ? amount / (g + mat) * 1000 : null, perHour: amount && cd ? amount / (cd / 60) : null, reach: NT.items.reachOf(r, ctx) };
  }).filter((r) => stageOn.has(r.st.key));
  const ready = list.filter((r) => withNeeds(r) && canMake(r) > 0).length;
  $('#sum').innerHTML = `<div><i>Recipes</i><b>${list.length}</b></div>
    <div><i>Materials ready for</i><b style="color:var(--good)">${ready}</b> <span class="muted">recipes</span></div>
    <div><i>Tracking</i><b style="color:var(--gold2)">${Object.keys(T).length}</b> <span class="muted">recipes</span></div>
    <div><i>Recipe data</i><b class="small">${data[KEYS.shops]?.at ? 'from the shops · ' + new Date(data[KEYS.shops].at).toLocaleDateString() : 'from the wiki (shops not read yet)'}</b></div>`;

  let h = bestValuePanel(all) + guidePanel(all);
  const badge = {};
  for (const f of Object.values(lastFams)) {
    if (f.bestCost) (badge[f.bestCost.r.name] ||= []).push('💰 Best value');
    if (f.bestCd && f.bestCd !== f.bestCost) (badge[f.bestCd.r.name] ||= []).push('⏱ Best per cooldown');
  }
  const srt = sortBy.recipes;
  const num0 = (x, d) => (x == null ? d : x);
  const cmp = {
    stage: (a, b) => a.st.level - b.st.level || a.gold - b.gold,
    cheap: (a, b) => a.cost - b.cost, exp: (a, b) => b.cost - a.cost,
    value: (a, b) => num0(b.per1k, -1) - num0(a.per1k, -1) || a.cost - b.cost,
    cd: (a, b) => num0(b.perHour, -1) - num0(a.perHour, -1) || a.cost - b.cost,
    ready: (a, b) => (canMake(b) > 0 && withNeeds(b)) - (canMake(a) > 0 && withNeeds(a)) || a.st.level - b.st.level,
    shop: (a, b) => (canMake(b) > 0) - (canMake(a) > 0) || (a.needs.length ? 1 : 0) - (b.needs.length ? 1 : 0),
  }[srt] || ((a, b) => 0);
  const groups = {};
  if (srt === 'shop') for (const r of list) (groups[r.shopName] ||= { path: r.path, list: [] }).list.push(r);
  else if (srt === 'stage') for (const st of NT.items.STAGES) { const l = list.filter((r) => r.st.key === st[0]); if (l.length) groups[`${st[1]} – ${st[3]}`] = { list: l }; }
  else if (srt === 'value' || srt === 'cd') {   // points of focus vs health aren't comparable – rank within each effect
    const fam = (r) => (/focus/i.test(r.effect) ? '🎯 Focus' : /courage/i.test(r.effect) ? '🔥 Courage' : /energy/i.test(r.effect) ? '⚡ Energy' : /health/i.test(r.effect) ? '❤ Healing' : /Temple/i.test(r.effect) ? '⛪ Temple time' : '⚔ Gear & tools');
    for (const r of list) (groups[`${fam(r)} – ${srt === 'value' ? 'most per gold first' : 'most per cooldown hour first'}`] ||= { list: [] }).list.push(r);
  }
  else groups[(SORTS.recipes.find((x) => x[0] === srt) || [, 'Sorted'])[1]] = { list };
  const FO = ['🎯', '🔥', '⚡', '❤', '⛪', '⚔'];
  const entries = Object.entries(groups).sort((a, b) => (srt === 'value' || srt === 'cd') ? FO.indexOf(a[0].slice(0, 2).trim()) - FO.indexOf(b[0].slice(0, 2).trim()) : 0);
  for (const [title, g] of entries) {
    g.list.sort(cmp);
    h += `<section class="shop"><h3>${esc(title)} ${g.path ? `<a href="#" data-open="${esc(g.path)}">Open shop ↗</a>` : `<span class="muted small">${g.list.length}</span>`}</h3><div class="rgrid">`;
    for (const r of g.list) {
      const n = canMake(r);
      const isReady = withNeeds(r) && n > 0;
      const key = keyOf(r), on = !!T[key];
      const needs = r.needs.map((x) => {
        const hv = have[x.name] || 0;
        return `<span class="need ${hv >= x.qty ? 'ok' : 'no'}" title="${esc(x.name)}: you have ${hv}, need ${x.qty} each">${img(iconUrl(x.name))}${x.qty}× ${esc(x.name)} <span class="h">(${hv})</span></span>`;
      }).join('');
      const tips = NT.items.tipsOf(r);
      const metric = srt === 'value' && r.per1k != null ? `${fmtNum(Math.round(r.per1k))} / 1k g` : srt === 'cd' && r.perHour != null ? `${fmtNum(Math.round(r.perHour))} / cd h` : '';
      h += `<a class="rec ${isReady ? 'ready' : ''} ${on ? 'tracked' : ''}" href="#" data-open="${esc(r.path + (r.id ? '#nt-item-' + r.id : ''))}" title="Open ${esc(r.shopName)}">
        <span class="ico">${img(r.icon ? abs(r.icon) : iconUrl(r.name)) || '🧪'}</span>
        <span class="m"><b>${esc(r.name)}</b>${(badge[r.name] || []).map((b) => `<span class="bv">${b}</span>`).join('')}${r.effect ? `<span class="eff">${esc(r.effect)}</span>` : ''}
          <span class="meta">${stagePill(r.st)}${r.reach.blocked.length ? `<span class="lock" title="${esc(r.reach.blocked.map((x) => `${x.name}: ${x.why}`).join('\n'))}">🔒 ${esc(r.reach.blocked[0].why)}${r.reach.blocked.length > 1 ? ' +' + (r.reach.blocked.length - 1) : ''}</span>` : (withNeeds(r) ? '<span class="okr">✓ you can farm this now</span>' : '')}${srt !== 'shop' ? `<span class="muted small">${esc(r.shopName)}</span>` : ''}</span>
          ${r.desc ? `<span class="d">${esc(r.desc)}</span>` : ''}
          ${needs ? `<span class="needs">${needs}</span>` : '<span class="d">No materials needed</span>'}
          ${tips.length ? `<span class="tip">💡 ${esc(tips[0])}</span>` : ''}</span>
        <span class="r"><b>${esc(r.price || '')}</b>${r.cost > r.gold ? `<span class="muted small" title="Gold + what your materials would sell for">≈ ${NT.fmtGold(r.cost)} total</span>` : ''}${metric ? `<span class="mt">${metric}</span>` : ''}${isReady ? `<span class="rd">✓ ready ×${n}</span>` : ''}
          ${withNeeds(r) ? `<button class="trkb ${on ? 'on' : ''}" data-track="${esc(key)}" title="${on ? 'Stop tracking' : 'Track – add its materials to your farming list'}">${on ? '★ Tracked' : '☆ Track'}</button>` : ''}</span></a>`;
    }
    h += '</div></section>';
  }
  return h || '<div class="empty">Nothing matches.</div>';
}

/* ---------- recommended order (wiki) ---------- */
function guidePanel(all) {
  if (sortBy.recipes !== 'stage' && $('#q').value) return '';
  const lv = playerLevel(), sk = mySkills();
  const by = {}; for (const r of all) { const st = NT.items.stageOf(r); if (/forge=tools/.test(r.path || '')) continue; (by[st.key] ||= []).push(r); }
  const myStage = (() => { const top = Math.max(lv ?? 0, ...Object.values(sk || {}).map((x) => x.level || 0)); return [...NT.items.STAGES].reverse().find((s) => s[2] && top >= s[2])?.[0] || 'early'; })();
  const row = (st) => {
    const rs = (by[st[0]] || []).filter((r) => r.shop !== 'armorer' && r.shop !== 'blacksmith').sort((a, b) => (NT.items.goldOf(a.price) || 0) - (NT.items.goldOf(b.price) || 0));
    const gear = (by[st[0]] || []).filter((r) => r.shop === 'armorer' || r.shop === 'blacksmith').length;
    return `<div class="gstep ${st[0] === myStage ? 'you' : ''}"><div class="gl" style="color:${st[4]}">${esc(st[1])}${st[0] === myStage ? ' <span class="youtag">you are here</span>' : ''}</div>
      <div class="gd">${esc(st[3])}</div>
      <div class="gc">${rs.map((r) => `<a href="#" data-open="${esc(r.path + (r.id ? '#nt-item-' + r.id : ''))}" class="gchip" title="${esc(r.desc || '')}">${img(r.icon ? abs(r.icon) : iconUrl(r.name))}${esc(r.name)}<span class="eff">${esc(r.effect || '')}</span></a>`).join('')}${gear ? `<span class="muted small">+ ${gear} gear recipes</span>` : ''}</div></div>`;
  };
  return `<details class="guide" ${localStorage.getItem('nt_guide_closed') ? '' : 'open'}>
    <summary>📖 Recommended order <span class="muted small">– the wiki has no official beginner/late-game labels, so stages come from where each recipe's materials are found</span></summary>
    <div class="gsteps">${NT.items.STAGES.map(row).join('')}</div>
    <ul class="gtips">
      <li>New adventurers get one of each starter supply – using one of each of five kinds earns the <b>Well Supplied</b> deed and a Boon.</li>
      <li>Worn tools reach Millbrook Fields (skill 1) and Greystone Quarry (skill 10). Journeyman's tools are needed for Hollowoak Stand at 20 – the Forge builds each tier from the zone below, so gather early zones to fund the next tool.</li>
      <li>Armour tier 1 needs only gold; tier 2 needs Mill Spider Thread (Outskirts, Lv 8) + Goat Hide / Copper / Tin from Greystone Quarry. Light armour usually does best in the hunting grounds.</li>
      <li>Weapons follow your martial school rank: rank 2 needs Greystone Quarry materials (level 10) + Silverleaf (Wildwood Lv 14–17).</li>
      <li>Bonus finds sell for 3× the main material – the Luck Boon raises their chance.</li>
    </ul></details>`;
}
document.addEventListener('toggle', (e) => { if (e.target.matches?.('details.guide')) { try { e.target.open ? localStorage.removeItem('nt_guide_closed') : localStorage.setItem('nt_guide_closed', '1'); } catch (x) {} } }, true);

/* ---------- tracked recipes → farming list ---------- */
function renderTracked() {
  const T = tracked();
  const have = haveMap();
  $('#filters').innerHTML = ''; $('#stages').innerHTML = '';
  const keys = Object.keys(T);
  const farm = NT.items.farmList({ have, skills: mySkills(), level: playerLevel(), priceOf: pc.priceOf, pc });
  const goldNeed = keys.reduce((a, k) => a + (NT.items.goldOf(T[k].price) || 0) * (T[k].qty || 1), 0);
  const gold = goldNow();
  const missing = farm.filter((f) => f.miss);
  const buy = missing.reduce((a, f) => a + f.cost, 0);
  $('#sum').innerHTML = `<div><i>Tracking</i><b>${keys.length}</b> <span class="muted">recipes</span></div>
    <div><i>Materials still to farm</i><b style="color:${missing.length ? 'var(--bad)' : 'var(--good)'}">${missing.reduce((a, f) => a + f.miss, 0)}</b> <span class="muted">${missing.length} kinds</span></div>
    <div><i>Gold for the recipes</i><b style="color:var(--gold2)">${NT.fmtGold(goldNeed)}</b> <span class="muted">${gold != null ? (gold >= goldNeed ? '✓ you have it' : `${NT.fmtGold(goldNeed - gold)} short`) : ''}</span></div>
    ${buy ? `<div><i>Or buy the missing mats</i><b>~${NT.fmtGold(buy)}</b></div>` : ''}`;
  if (!keys.length) return `<div class="empty">Nothing tracked yet. Press <b>☆ Track</b> on a recipe (Recipes tab) and its materials show up here as a farming list. The tier list then keeps enough of them for you.</div>`;
  let h = `<section class="shop"><h3>Tracked recipes</h3><div class="rgrid">`;
  for (const k of keys) {
    const t = T[k];
    const n = t.needs.length ? Math.min(...t.needs.map((x) => Math.floor((have[x.name] || 0) / x.qty))) : 0;
    h += `<div class="rec ${n >= (t.qty || 1) ? 'ready' : ''}"><span class="ico">${img(t.icon ? abs(t.icon) : iconUrl(t.name)) || '🧪'}</span>
      <span class="m"><a href="#" data-open="${esc(t.path + (t.id ? '#nt-item-' + t.id : ''))}"><b>${esc(t.name)}</b></a>
        <span class="needs">${t.needs.map((x) => { const hv = have[x.name] || 0, need = x.qty * (t.qty || 1); return `<span class="need ${hv >= need ? 'ok' : 'no'}">${img(iconUrl(x.name))}${esc(x.name)} <span class="h">${Math.min(hv, need)}/${need}</span></span>`; }).join('')}</span></span>
      <span class="r"><b>${esc(t.price)}</b> <span class="muted small">each</span>
        <span class="qty"><button data-tq="${esc(k)}" data-d="-1">−</button><b>×${t.qty || 1}</b><button data-tq="${esc(k)}" data-d="1">+</button></span>
        ${n ? `<span class="rd">✓ can make ×${n}</span>` : ''}<button class="trkb on" data-track="${esc(k)}">✕ Untrack</button></span></div>`;
  }
  h += `</div></section><section class="shop"><h3>Farming list <span class="muted small">everything the tracked recipes need, combined</span></h3><div class="farm">`;
  for (const f of farm) {
    const where = f.gather ? `<a href="#" data-open="gathering">⛏ ${esc(f.gather.skill)} at ${esc(f.gather.spot)} (lv ${f.gather.level})</a>${f.canGather === false ? `<span class="bad"> – you're ${esc(f.gather.skill)} ${f.skillLevel}</span>` : f.canGather ? '<span class="okr"> ✓ you can gather it</span>' : ''}`
      : f.src?.text ? `<a href="#" data-open="hunting-grounds">💀 ${esc(f.src.text)}</a>${f.canHunt === false ? '<span class="bad"> – above your level</span>' : ''}` : '<span class="muted">market</span>';
    const pct = Math.min(100, Math.round(f.have / f.qty * 100));
    h += `<div class="frow ${f.miss ? '' : 'done'}">${img(iconUrl(f.name))}<a class="fn" href="#" data-open="${esc(itemLink(f.name))}">${esc(f.name)}</a>
      <span class="fbar"><i style="width:${pct}%"></i><span>${Math.min(f.have, f.qty)} / ${f.qty}</span></span>
      <span class="fw">${f.miss ? where : '✓ done'}</span>
      <span class="fc">${f.miss && f.cost ? `~${NT.fmtGold(f.cost)} to buy` : ''}</span>
      <span class="ff muted small" title="${esc(f.for.join(', '))}">for ${esc(f.for.slice(0, 2).join(', '))}${f.for.length > 2 ? ' +' + (f.for.length - 2) : ''}</span></div>`;
  }
  return h + '</div></section>';
}

/* ---------- best value for the buck ---------- */
let lastFams = {};
const FAM_LABEL = { focus: 'Focus', courage: 'Courage', energy: 'Energy', health: 'Healing', temple: 'Temple time' };
function bestValuePanel(all) {
  const gold = goldNow();
  const fams = NT.items.bestValue(all, { have: haveMap(), gold, valueOf: sellValueFn() });
  lastFams = fams;
  const order = ['focus', 'courage', 'energy', 'health', 'temple'].filter((k) => fams[k]);
  if (!order.length) return '';
  const unit = (k) => (k === 'temple' ? 'min' : FAM_LABEL[k].toLowerCase().replace('healing', 'health'));
  const row = (k, x, tag) => !x ? '' : `<a class="bvrow" href="#" data-open="${esc(x.r.path + (x.r.id ? '#nt-item-' + x.r.id : ''))}" title="${esc(`${x.r.name}: ${NT.fmtGold(x.gold)}${x.matCost ? ` + materials worth ${NT.fmtGold(x.matCost)}` : ''} = ${NT.fmtGold(x.cost)} for ${fmtNum(x.amount)} ${unit(k)}${x.cd ? ` · ${x.cd >= 60 ? x.cd / 60 + ' h' : x.cd + ' min'} cooldown` : ''}`)}">
      <span class="t">${tag}</span>${img(x.r.icon ? abs(x.r.icon) : iconUrl(x.r.name))}<b>${esc(x.r.name)}</b>
      <span class="v">${fmtNum(Math.round(x.per1k))} ${unit(k)} / 1k g</span>
      ${x.perHour != null ? `<span class="v2">${fmtNum(Math.round(x.perHour))} / h cooldown</span>` : ''}
      ${x.afford != null ? `<span class="af ${x.afford > 0 ? 'ok' : 'no'}">${x.afford > 0 ? `can make ×${x.afford} now` : x.byMats === 0 ? 'missing materials' : 'not enough gold'}</span>` : ''}</a>`;
  let h = `<section class="bvbox"><h3>💰 Best value for the buck <span class="muted small">cost = shop price + your materials at what they'd sell for${gold != null ? ` · you have <b style="color:var(--gold2)">${NT.fmtGold(gold)}</b>` : ' · open the Marketplace once so I know your gold'}</span></h3><div class="bvgrid">`;
  for (const k of order) {
    const f = fams[k];
    h += `<div class="bvfam"><div class="fh">${f.icon} ${FAM_LABEL[k]}</div>
      ${row(k, f.bestNow, 'Best you can make now')}
      ${f.bestCost !== f.bestNow ? row(k, f.bestCost, 'Cheapest per ' + unit(k)) : ''}
      ${f.bestCd && f.bestCd !== f.bestCost && f.bestCd !== f.bestNow ? row(k, f.bestCd, 'Most per cooldown hour') : ''}
      ${!f.bestNow && !f.bestCost ? '<span class="muted small">No data yet</span>' : ''}</div>`;
  }
  return h + `</div><div class="muted small" style="margin-top:6px">Boosters share one cooldown (24 h cap) and healing shares the medical cooldown (6 h cap) – when cooldown is your limit, pick “most per cooldown hour”; when gold is, pick “cheapest”.</div></section>`;
}

/* ---------- market prices: what your items sell for, how fast, and whether the price is real ----------
 * Grouped by kind (foldable), two clear button rows (Show / Sort), one line per item with the details
 * (shop value, 30 days, buy order, daily chart) behind a click, and a list of items with no known use. */
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
let mSort = lsGet('nt_msort', 'value'), mShow = lsGet('nt_mshow', 'mine'), mOpen = null, mBusy = false;
const mFold = new Set((() => { try { return JSON.parse(localStorage.getItem('nt_mfold') || '[]'); } catch (e) { return []; } })());
const M_SORTS = [['value', 'Most gold for me'], ['volume', 'Most sold'], ['falling', 'Dropping'], ['rising', 'Rising'], ['name', 'A–Z']];
const M_CATS = [['material', 'Materials'], ['consumable', 'Food & potions'], ['gear', 'Gear & tools'], ['trophy', 'Boss trophies'], ['other', 'Other']];
function mCatOf(p) {
  if (NT.items.isTrophy(p.name)) return 'trophy';
  const t = String(p.type || '').toLowerCase();
  if (/material|resource|loot/.test(t)) return 'material';
  if (/consum|food|potion|meal|drink/.test(t)) return 'consumable';
  if (/weapon|armou?r|gear|tool|equip|shield|helm|ring|amulet/.test(t)) return 'gear';
  if (!t && NT.items.sourceOf(p.name).type !== 'unknown') return 'material';
  return 'other';
}
const mG = (n) => (n == null ? '–' : NT.planner.fmtG(fmtNum, n));   // big gold reads "21.8k g", not "21.8kg"
const mTrend = (a) => (a.trend == null ? '<span class="muted">–</span>' : `<span class="${a.trend <= -0.1 ? 'b' : a.trend >= 0.1 ? 'g' : ''}">${a.trend > 0 ? '+' : ''}${Math.round(a.trend * 100)}%</span>`);
// items NullTools knows no use for (the '?' tier of Sell or keep), with what the market says about them
function mUnknown(all, inv) {
  const seen = new Map(), k = (n) => String(n).toLowerCase();
  for (const it of NT.items.allItems(inv, pc)) if (it.unknown) seen.set(k(it.name), it.name);
  for (const r of all) if (r.cat === 'material' && !seen.has(k(r.p.name)) && NT.items.tierOf(r.p.name, null, pc).unknown) seen.set(k(r.p.name), r.p.name);
  const byName = Object.fromEntries(all.map((r) => [k(r.p.name), r]));
  const have = {}; for (const it of inv?.items || []) have[k(it.name)] = (have[k(it.name)] || 0) + it.qty;
  return [...seen.values()].map((name) => ({ name, own: have[k(name)] || 0, r: byName[k(name)] }))
    .sort((a, b) => (b.own > 0) - (a.own > 0) || a.name.localeCompare(b.name));
}
// daily chart for one item: price per day (line) over units sold per day (bars), last 30 days
function mChart(hist) {
  const pts = (hist || []).slice(-30);
  if (pts.length < 2) return '<div class="mch muted small">No daily history yet. Open the item on the Marketplace once.</div>';
  const W = 300, H = 64, bw = W / pts.length;
  const qmax = Math.max(1, ...pts.map((x) => x[4] || 0));
  const s = pts.map((x) => x[1]).sort((a, b) => a - b), pmax = s[Math.floor(s.length * 0.9)] || s[s.length - 1] || 1;
  const bars = pts.map((x, i) => { const h = ((x[4] || 0) / qmax) * H * 0.42; return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${h.toFixed(1)}"><title>${new Date(x[0] * 1000).toLocaleDateString()}: ${fmtNum(x[4] || 0)} sold, ${NT.fmtGold(x[1])} average</title></rect>`; }).join('');
  const line = pts.map((x, i) => `${(i * bw + bw / 2).toFixed(1)},${(2 + (1 - Math.min(1, x[1] / pmax)) * H * 0.5).toFixed(1)}`).join(' ');
  return `<div class="mch"><div class="mcl"><span class="lp">― price per day</span><span class="lq">▮ sold per day</span><span class="muted">last ${pts.length} days</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bars}<polyline points="${line}"/></svg></div>`;
}
function mDetHtml(r, net) {
  const a = r.a, p = r.p, V = NT.VERDICTS[a.verdict || 'thin'];
  const mer = a.shop ? Math.floor(a.shop * 0.2) : null;
  const kv = (k, v) => (v == null || v === '' ? '' : `<div><dt>${k}</dt><dd>${v}</dd></div>`);
  return `<div class="mdet">${mChart(p.hist)}<dl>
    ${kv('Shop value', a.shop ? `${mG(a.shop)}${mer ? ` <span class="muted">· a merchant pays about ${NT.fmtGold(mer)}</span>` : ''}` : null)}
    ${kv('Fair price vs shop', a.ratio != null ? `<span class="${a.ratio >= 2.5 ? 'b' : ''}">${a.ratio.toFixed(1)}×</span>` : null)}
    ${kv('Game\'s 7-day average', a.avg7 ? mG(a.avg7) : null)}
    ${kv('Last 30 days', a.u30 ? `${fmtNum(a.u30)} sold · middle price ${mG(a.fair30)} · lowest ${mG(a.low30)}` : 'no real sales seen')}
    ${kv('For sale now', a.forSale ? `${fmtNum(a.forSale)} from ${a.sellers || '?'} seller${a.sellers === 1 ? '' : 's'} · cheapest ${mG(a.cheapest)}${a.phantom ? ' <span class="b">· far above what it really sells for</span>' : ''}` : 'nothing listed')}
    ${kv('Buy order', p.buyOrder ? `up to ${mG(p.buyOrder)}${p.wants ? ` · wants ${fmtNum(p.wants)}` : ''}` : null)}
    ${kv('Odd trades ignored', a.outliers ? fmtNum(a.outliers) : null)}
    ${kv('Use', NT.items.tierOf(p.name, null, pc).unknown && r.cat === 'material' ? '<span class="muted">No known use yet</span>' : null)}
  </dl><p class="mvx"><b style="color:${V[1]}">${V[0]}:</b> ${esc(V[2])}${a.capped ? ` NullTools counts it at most ${pc.market.cap}× its shop value.` : ''}</p>
  <a class="btn" href="#" data-open="market?view=${esc(r.id)}">Open on the Marketplace</a></div>`;
}
function mRowHtml(r, net) {
  const a = r.a, V = NT.VERDICTS[a.verdict || 'thin'], open = mOpen === r.id;
  return `<div class="mrow ${open ? 'open' : ''}" data-mrow="${esc(r.id)}" tabindex="0" role="button" aria-expanded="${open}">
    <span class="mn"><span class="tw">${open ? '▾' : '▸'}</span>${img(iconUrl(r.p.name))}<b>${esc(r.p.name)}</b>${r.own ? `<span class="mown">×${fmtNum(r.own)}</span>` : ''}</span>
    <span class="mstats">
      <span data-l="Sold 7d">${fmtNum(a.sold7 || 0)}</span>
      <span data-l="30 days">${fmtNum(a.u30 || 0)}</span>
      <span data-l="Trend" class="mtr">${sparkline(r.p.hist)}${mTrend(a)}</span>
      <span data-l="Fair price">${mG(a.fair)}</span>
      <span data-l="For sale">${a.forSale ? `${fmtNum(a.forSale)} <span class="muted">from ${mG(a.cheapest)}</span>` : '<span class="muted">none</span>'}</span>
      <span data-l="Price check"><span class="vchip" style="color:${V[1]};border-color:${V[1]}" title="${esc(V[2])}">${V[0]}</span></span>
    </span>
    <span class="mget">${a.value != null ? `<b>${mG(net(a.value))}</b><small class="muted">each</small>` : '<span class="muted">–</span>'}</span></div>${open ? mDetHtml(r, net) : ''}`;
}
function mUnknownHtml(list, q) {
  if (q) list = list.filter((u) => u.name.toLowerCase().includes(q));
  let h = `<section class="shop munk"><h3><span>❔ Stuff with unknown use <span class="muted small">${list.length}</span></span>${list.length ? '<button class="btn" data-mcopy>Copy list</button>' : ''}</h3>
    <p class="mvx">NullTools knows no use for these yet, so it gives no keep-or-sell advice for them. When the game shows what one is for, NullTools can be updated.</p>`;
  if (!list.length) return h + '<div class="empty">Every item NullTools has seen has a known use.</div></section>';
  h += '<div class="mlist"><div class="mrow urow mhd" aria-hidden="true"><span>Item</span><span class="mstats"><span>Sold 7d</span><span>Fair price</span></span><span>You own</span></div>';
  for (const u of list) {
    const a = u.r?.a || {};
    h += `<div class="mrow urow"><span class="mn">${img(iconUrl(u.name))}<b>${esc(u.name)}</b></span><span class="mstats"><span data-l="Sold 7d">${u.r ? fmtNum(a.sold7 || 0) : '–'}</span><span data-l="Fair price">${mG(a.fair)}</span></span><span class="mget">${u.own ? `<b>×${fmtNum(u.own)}</b>` : '<span class="muted">–</span>'}</span></div>`;
  }
  return h + '</div></section>';
}
const mHowHtml = () => `<details class="cdet mhow"><summary>How prices are checked</summary><div class="cnote">
  <b>Fair price</b> = the middle price of real trades (latest sales plus the daily history), ignoring trades below the merchant price or above ${pc.market.outlier}× the shop value.
  <b>You'd get</b> is per item after the market tax: the lower of the fair price and the cheapest offer${pc.market.cap ? `, never above ${pc.market.cap}× shop value` : ''}. With too few sales it is at most 1.5× shop value.
  <b>Sold 7d</b> and <b>30 days</b> count real sales without the odd trades. <b>Trend</b> compares the newest third of the last 14 days' sales with the rest.
  Prices refresh every 6 h for items you own; open an item on the Marketplace, or press Scan, to refresh now.</div></details>`;
function renderMarket() {
  $('#filters').innerHTML = ''; $('#stages').innerHTML = ''; $('#srcinfo').textContent = '';
  const inv = data[KEYS.inventory]; const own = {}; for (const it of inv?.items || []) own[it.id] = (own[it.id] || 0) + it.qty;
  const tax = taxRate(pc), net = (v) => (v == null ? null : Math.floor(v * (1 - tax)));
  const q = $('#q').value.trim().toLowerCase();
  const all = Object.entries(data[KEYS.prices] || {}).filter(([, p]) => p?.name).map(([id, p]) => ({ id, p, a: NT.assessMarket(p, pc) || {}, own: own[id] || 0, cat: mCatOf(p) }));
  const mine = all.filter((r) => r.own), unknown = mUnknown(all, inv);
  const worth = mine.reduce((s, r) => s + (net(r.a.value) || 0) * r.own, 0);
  const up = mine.filter((r) => r.a.verdict === 'rising').length, down = mine.filter((r) => r.a.verdict === 'falling').length;
  const st = (data[KEYS.syncStatus] || {}).prices;
  $('#sum').innerHTML = `<div><i>Your items are worth</i><b style="color:var(--gold2)">${mG(worth)}</b> <span class="muted">after tax</span></div>
    <div><i>Price rising · dropping</i><b><span class="good">${up}</span> · <span class="bad">${down}</span></b> <span class="muted">of ${mine.length} you own</span></div>
    <div class="mscan"><button class="btn primary" data-sync="prices" ${mBusy ? 'disabled aria-busy="true"' : ''}>${mBusy ? 'Scanning…' : 'Scan market &amp; inventory'}</button><small class="muted">${mBusy ? 'Reading the Marketplace and your Inventory' : esc(st?.msg || 'Runs by itself every 30 minutes')}</small></div>`;
  const seg = (attr, cur, list) => list.map(([k, l]) => `<button data-${attr}="${k}" class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${l}</button>`).join('');
  let h = `<div class="mframe"><div class="mctl"><div class="mgrp"><span class="ml">Show</span><div class="chips">${seg('mshow', mShow, [['mine', `My items <b>${mine.length}</b>`], ['all', `All items <b>${all.length}</b>`], ['unknown', `❔ Unknown use <b>${unknown.length}</b>`]])}</div></div>
    ${mShow !== 'unknown' ? `<div class="mgrp"><span class="ml">Sort</span><div class="chips">${seg('msort', mSort, M_SORTS)}</div></div>` : ''}</div>`;
  if (mShow === 'unknown') return h + mUnknownHtml(unknown, q) + '</div>' + mHowHtml();
  let rows = mShow === 'mine' ? mine : all;
  if (q) rows = rows.filter((r) => r.p.name.toLowerCase().includes(q));
  const key = { value: (r) => -(net(r.a.value) || 0) * Math.max(1, r.own), volume: (r) => -(r.a.sold7 || 0), falling: (r) => r.a.trend ?? 9, rising: (r) => -(r.a.trend ?? -9), name: (r) => r.p.name };
  const kf = key[mSort] || key.value;
  rows.sort((x, y) => { const a = kf(x), b = kf(y); return typeof a === 'string' ? a.localeCompare(b) : a - b || x.p.name.localeCompare(y.p.name); });
  if (!rows.length) h += `<div class="empty">${q ? 'Nothing matches your search.' : mShow === 'mine' ? 'No prices for your items yet. Press Scan market & inventory, or open the Marketplace in the game.' : 'No prices yet. Press Scan market & inventory.'}</div>`;
  for (const [ck, cl] of M_CATS) {
    const list = rows.filter((r) => r.cat === ck); if (!list.length) continue;
    const folded = mFold.has(ck) && !q;
    const tot = list.reduce((s, r) => s + (net(r.a.value) || 0) * r.own, 0);
    h += `<section class="shop mcat"><h3><button class="mfold" data-mfold="${ck}" aria-expanded="${!folded}"><span class="tw">${folded ? '▸' : '▾'}</span>${cl}<span class="muted small">${list.length} item${list.length === 1 ? '' : 's'}${tot ? ` · yours worth ${mG(tot)}` : ''}</span></button></h3>`;
    if (!folded) h += `<div class="mlist"><div class="mrow mhd" aria-hidden="true"><span>Item</span><span class="mstats"><span>Sold 7d</span><span>30 days</span><span>Trend</span><span>Fair price</span><span>For sale</span><span>Price check</span></span><span>You'd get</span></div>${list.map((r) => mRowHtml(r, net)).join('')}</div>`;
    h += '</section>';
  }
  return h + '</div>' + mHowHtml();
}
document.addEventListener('click', (e) => {
  if (view !== 'market') return;
  const s = e.target.closest('[data-msort]'); if (s) { mSort = s.dataset.msort; lsSet('nt_msort', mSort); render(); return; }
  const w = e.target.closest('[data-mshow]'); if (w) { mShow = w.dataset.mshow; lsSet('nt_mshow', mShow); mOpen = null; render(); return; }
  const f = e.target.closest('[data-mfold]'); if (f) { const k = f.dataset.mfold; mFold.has(k) ? mFold.delete(k) : mFold.add(k); lsSet('nt_mfold', JSON.stringify([...mFold])); render(); return; }
  const c = e.target.closest('[data-mcopy]');
  if (c) { const names = [...document.querySelectorAll('.munk .urow:not(.mhd) .mn b')].map((b) => b.textContent); navigator.clipboard?.writeText(names.join('\n')).then(() => { c.textContent = 'Copied ✓'; setTimeout(() => { c.textContent = 'Copy list'; }, 1500); }, () => {}); return; }
  if (e.target.closest('a, button')) return;
  const r = e.target.closest('[data-mrow]'); if (!r) return;
  const id = r.dataset.mrow; mOpen = mOpen === id ? null : id; render();
  document.querySelector(`[data-mrow="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
});
document.addEventListener('keydown', (e) => {
  if (view !== 'market' || (e.key !== 'Enter' && e.key !== ' ')) return;
  const r = e.target.closest?.('[data-mrow]'); if (!r) return;
  e.preventDefault(); r.click();
});
function sparkline(hist) {
  const pts = (hist || []).slice(-30); if (pts.length < 2) return '';
  const v = pts.map((x) => x[1]); const sorted = [...v].sort((a, b) => a - b); const mx = sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1];
  const W = 60, H = 16; const y = (n) => H - 1 - Math.min(1, n / (mx || 1)) * (H - 2);
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${v.map((n, i) => `${(i / (v.length - 1)) * (W - 2) + 1},${y(n).toFixed(1)}`).join(' ')}"/></svg>`;
}

/* ---------- planner ---------- */
const CATS = { now: ['⚡ Do now', 'Things that are ready or would waste regen'], hunt: ['⚔ Hunting', 'Where your courage earns the most'], gather: ['⛏ Gathering', 'Spots you can reach, value per courage'],
  missions: ['📜 Guild missions', "Today's Adventurers' Guild"], upgrade: ['🛠 Upgrades', 'Tools, tracked recipes, best buys'], money: ['🪙 Money', 'Selling and keeping your gold safe'] };
function renderPlanner() {
  $('#filters').innerHTML = ''; $('#stages').innerHTML = '';
  const P = NT.planner.plan(pc);
  const snap = data[KEYS.snap] || {};
  const b = (k) => snap.bars?.[k] ? `${NT.projectBar(snap.bars[k]).cur}/${snap.bars[k].max}` : '?';
  $('#sum').innerHTML = `<div><i>Level</i><b>${P.level ?? '?'}</b> <span class="muted">${esc(P.region?.name || '')}</span></div>
    <div><i>Gold to spend</i><b style="color:var(--gold2)">${goldNow() != null ? NT.fmtGold(goldNow()) : '?'}</b></div>
    <div><i>Energy · Courage</i><b>${b('energy')}</b> <span class="muted">· ${b('courage')}</span></div>
    <div><i>Based on</i><b class="small">${Object.keys(data[KEYS.fights] || {}).length} fights · ${Object.keys(data[KEYS.mons] || {}).length} monsters · ${data[KEYS.inventory]?.items?.length || 0} items</b></div>`;
  const card = (r, big) => { const rp = NT.planner.recParts(r, { noCat: !big }); return `<a class="pr ${big ? 'big' : ''}" href="#" data-open="${esc(r.link || '')}" data-cat="${esc(r.cat)}">${rp.icon}<span class="pm">${rp.title}${rp.why}</span><span class="go">→</span></a>`; };
  // v0.64 (UI review): one thing first – the top step as a large card with its reason – then the rest as short rows
  const CATN = NT.planner.CAT;
  const row = (r) => { const rp = NT.planner.recParts(r, { noCat: true }); return `<a class="pr prow" href="#" data-open="${esc(r.link || '')}" data-cat="${esc(r.cat)}">${rp.icon}<span class="pm">${rp.title}</span><span class="pcat">${esc(CATN[r.cat] || '')}</span><span class="go">→</span></a>`; };
  const lead = P.recs[0], rest = P.recs.slice(1, 6);
  let h = `<section class="pnext"><h3>🧭 Do this next <span class="muted small">ranked from your level, bars, gold, inventory, fights, skills, missions and tracked recipes</span></h3>${lead
    ? `<div class="plead">${card(lead, true)}</div>${rest.length ? `<div class="pmore-h">Also ready</div><div class="prows">${rest.map(row).join('')}</div>` : ''}`
    : '<div class="empty">Play a little (open Hunting Grounds, Gathering, Inventory) and the planner fills up.</div>'}</section>`;
  // training: one section for today's energy, the happy jump and what to buy for them (20 Dec 2026)
  const craftCard = (c) => `<div class="crc" data-cat="craft"><a href="#" data-open="${esc((c.r.path || 'shops') + (c.r.id ? '#nt-item-' + c.r.id : ''))}" class="crh">${img(c.r.icon ? abs(c.r.icon) : iconUrl(c.r.name)) || c.icon}<span><b>${c.qty > 1 ? c.qty + '× ' : ''}${esc(c.r.name)}</b><br><span class="muted small"><b class="fam">${esc(c.famLabel || 'Recipe')}</b> · ${esc(c.why || c.effect)}${c.gold ? ` · ${NT.planner.fmtG(fmtNum, c.gold)}` : ''}</span></span>
        <span class="crs">${c.ready ? `<b class="g">${(c.r.needs || []).length ? 'Ready' : 'Buy'}</b>` : `<b>${c.pct}%</b>`}</span></a>
        ${c.ready ? '' : `<div class="crb"><i style="width:${c.pct}%"></i></div>`}
        ${c.missing.length ? `<ul>${c.missing.map((m) => `<li class="${m.open === false ? 'blk' : ''}"><a href="#" data-open="${esc(m.link)}"><b>${m.miss}× ${esc(m.name)}</b> ${esc(m.where)}${m.courage ? ` · ~${m.courage} courage` : ''}</a></li>`).join('')}</ul>` : ''}</div>`;
  const trainBuys = (P.crafts || []).filter((c) => c.planned), otherBuys = (P.crafts || []).filter((c) => !c.planned);
  if (P.train || P.jump) {
    const tx = P.train ? NT.planner.trainHtml(P.train, { esc, fmt: fmtNum, href: abs('training-hall'), calcAttr: 'data-view="calc"' }) : { html: '', info: '' };
    const jx = P.jump ? NT.planner.jumpHtml(P.jump, { esc, fmt: fmtNum }) : { html: '', info: '' };
    const info = [tx.info, jx.info].filter(Boolean).join('<hr>');
    h += `<section class="shop ptrain" data-cat="now"><h3><span>🏋 Training</span>${info ? NT.planner.infoHtml(info) : ''}</h3><div class="tpw">`;
    if (tx.html) h += `<div class="tsub">With the energy you have now</div>${tx.html}`;
    if (jx.html) h += `<div class="tsub">Happy jump <span class="muted small">one full booster cooldown, used all at once</span></div>${jx.html}`;
    if (trainBuys.length) h += `<div class="tsub">Shopping for training</div><div class="crg">${trainBuys.map(craftCard).join('')}</div>`;
    h += '</div></section>';
  }
  // shopping & crafting: your tracked recipes (everything, when there's no Training section)
  const shopList = P.train || P.jump ? otherBuys : (P.crafts || []);
  if (shopList.length) h += `<section class="shop pcraft" data-cat="craft"><h3>🧪 Shopping &amp; crafting <span class="muted small">for your tracked recipes</span></h3><div class="crg">${shopList.map(craftCard).join('')}</div></section>`;
  h += '<div class="pcols">';
  for (const [k, [title, sub]] of Object.entries(CATS)) {
    const top = new Set(P.recs.slice(0, 6));
    const list = P.recs.filter((r) => r.cat === k && !(k === 'now' && top.has(r)));
    if (!list.length) continue;
    h += `<section class="pcat"><h4>${title} <span class="muted small">${esc(sub)}</span></h4>${list.map((r) => card(r)).join('')}</section>`;
  }
  h += '</div>';
  // hunting table
  const hs = [...P.hunts].sort(huntSort === 'xp' ? (a, b) => b.xpc - a.xpc : huntSort === 'win' ? (a, b) => b.win - a.win : (a, b) => b.gpc - a.gpc);
  h += `<section class="shop"><h3>⚔ Monsters you've seen <span class="muted small">sort: ${[['gold', 'gold / courage'], ['xp', 'XP / courage'], ['win', 'win chance']].map(([k, l]) => `<a href="#" data-hsort="${k}" class="${huntSort === k ? 'on' : ''}">${l}</a>`).join(' · ')}</span></h3>`;
  h += hs.length ? `<table class="pt"><tr><th>Monster</th><th>Lv</th><th>Win</th><th>Courage</th><th>Gold/fight</th><th>Loot/fight</th><th>g / courage</th><th>XP / courage</th><th>Top drops</th><th>Data</th></tr>${hs.map((x, i) => `<tr class="${x.risky ? 'risky' : ''} ${i === 0 ? 'top' : ''}">
      <td><a href="#" data-open="hunting-grounds">${esc(x.name)}</a>${x.mission ? ' <span class="tagm">📜</span>' : ''}</td><td>${x.level ?? ''}</td><td class="${x.win >= 0.8 ? 'g' : x.win >= 0.6 ? '' : 'b'}">${Math.round(x.win * 100)}%</td><td>${x.courage}</td>
      <td>${NT.fmtGold(Math.round(x.goldFight))}</td><td>${x.lootFight ? NT.fmtGold(Math.round(x.lootFight)) : '–'}</td><td><b>${x.gpc.toFixed(1)}</b></td><td>${x.xpc.toFixed(2)}</td>
      <td class="drops">${x.drops.slice(0, 3).map((d) => `${img(iconUrl(d.name))}${esc(d.name)} <span class="muted">${Math.round(d.per * 100)}%</span>`).join(' ')}</td><td class="muted small">${x.useHist ? x.n + ' fights' : 'card'}</td></tr>`).join('')}</table>`
    : '<div class="empty">Open the Hunting Grounds once so NullTools can read the monster cards.</div>';
  h += '</section>';
  // gathering table
  const gs = P.gathers.filter((s) => s.open || (s.levelsTo != null && s.levelsTo <= 20))
    .sort((a, b) => (b.open - a.open) || (a.open ? b.vpc - a.vpc : (a.levelsTo ?? 99) - (b.levelsTo ?? 99) || b.vpc - a.vpc));
  h += `<section class="shop"><h3>⛏ Gathering spots <span class="muted small">value per courage: 2 of the main material on average, plus the chance of a bonus find</span></h3>
    <table class="pt"><tr><th>Spot</th><th>Skill</th><th>Main / bonus</th><th>Courage</th><th>g / courage</th><th>Status</th></tr>${gs.map((s) => `<tr class="${s.open ? '' : 'locked'}">
      <td><a href="#" data-open="gathering">${esc(s.spot)}</a></td><td>${esc(s.skill)} ${s.level}</td><td>${img(iconUrl(s.main))}${esc(s.main)} <span class="muted">/ ${esc(s.bonus)}</span>${s.tracked ? ' <span class="tagm">🎯</span>' : ''}</td>
      <td>${s.courage}</td><td><b>${s.vpc.toFixed(1)}</b></td><td>${s.open ? '<span class="g">open</span>' : !s.skillOk ? `${s.levelsTo} levels to go` : `<a href="#" data-open="tool">needs better tool</a>`}</td></tr>`).join('')}</table></section>`;
  return h;
}

/* ---------- tools view ---------- */
function renderTools() {
  const cat = data[KEYS.shops];
  const sk = data[KEYS.skills];
  const gold = goldNow();
  const plans = NT.items.toolPlan({ catalog: cat, skills: sk?.skills, inv: data[KEYS.inventory], gold, priceOf: pc.priceOf });
  $('#filters').innerHTML = '';
  const ready = plans.filter((p) => p.ready).length;
  $('#sum').innerHTML = `<div><i>Gold to spend</i><b style="color:var(--gold2)">${gold != null ? NT.fmtGold(gold) : '?'}</b></div>
    <div><i>Upgrades ready</i><b style="color:var(--good)">${ready}</b> <span class="muted">of ${plans.filter((p) => p.next).length}</span></div>
    <div><i>Skills read</i><b class="small">${sk?.at ? new Date(sk.at).toLocaleString() : 'open Gathering once'}</b></div>`;
  if (!plans.some((p) => p.ladder.length)) return `<div class="empty">Tool data not read yet – press <b>Sync now</b> under ⚙ → Item tier list, or open <a href="#" data-open="shops/blacksmith?forge=tools&skill=foraging">Brannoc's Forge → Tools</a> once.</div>`;
  const q = $('#q').value.trim().toLowerCase();
  let h = '<div class="tgrid">';
  for (const p of plans) {
    if (q && !(p.skill + ' ' + (p.next?.name || '') + ' ' + p.mats.map((m) => m.name).join(' ')).toLowerCase().includes(q)) continue;
    const tabPath = `shops/blacksmith?forge=tools&skill=${p.skill.toLowerCase()}`;
    const cur = p.current;
    h += `<div class="tool ${p.ready ? 'ready' : ''}">
      <div class="th"><a href="#" data-open="gathering"><b>${esc(p.skill)}</b></a> <span class="lv">Lv ${p.level ?? '?'}</span>
        ${p.xpNext ? `<span class="muted small">${fmtNum(p.xp)} / ${fmtNum(p.xpNext)} xp</span>` : ''}<span class="grow"></span>
        <a class="muted small" href="#" data-open="${tabPath}">Forge ↗</a></div>
      <div class="cur">${img(cur?.icon ? abs(cur.icon) : '')}<span>${esc(p.toolName || 'No tool')}</span>
        ${cur ? `<span class="muted small">zones ${cur.zoneMin}–${cur.zoneMax}</span>` : ''}
        ${p.condition != null ? `<span class="cond ${p.condition < 30 ? 'low' : ''}" title="Condition">${p.condition}%</span>` : ''}</div>`;
    if (!p.ladder.length) { h += `<div class="note">Tool tab not read yet – <a href="#" data-open="${tabPath}">open it once</a> or wait for the daily sync.</div></div>`; continue; }
    if (!p.next) { h += `<div class="done">🏆 Top tier – nothing left to upgrade</div></div>`; continue; }
    const n = p.next;
    const tk = String(n.id), ton = !!tracked()[tk];
    h += `<button class="trkb ${ton ? 'on' : ''}" style="align-self:flex-start" data-track="${tk}">${ton ? '★ Tracked' : '☆ Track this upgrade'}</button>`;
    h += `<a class="nx" href="#" data-open="${tabPath}#nt-item-${n.id}">→ <b>${esc(n.name)}</b> <span class="muted small">zones ${n.zoneMin}–${n.zoneMax}${n.lasts ? ' · lasts ' + fmtNum(n.lasts) : ''}</span></a>
      <div class="pbar"><i style="width:${p.pct}%"></i><span>${p.ready ? '✓ Ready to forge' : p.pct + '%'}</span></div>
      <div class="mats">`;
    for (const m of p.mats) {
      const where = m.isTool ? 'Your current tool'
        : m.src ? `${m.src.spot} (${m.src.skill} ${m.src.level})${m.canGather === false ? ` – you need ${m.src.skill} ${m.src.level}, you're ${m.skillLevel}` : ''}` : 'Monster loot / market';
      h += `<div class="mat ${m.miss ? 'no' : 'ok'}">${img(m.icon ? abs(m.icon) : iconUrl(m.name))}
        <a href="#" data-open="${esc(m.isTool ? 'inventory' : itemLink(m.name))}">${esc(m.name)}</a>
        <span class="hn">${Math.min(m.have, m.qty)} / ${m.qty}</span>
        ${m.miss ? `<a class="wh ${m.canGather === false ? 'bad' : ''}" href="#" data-open="${m.src ? 'gathering' : 'market'}" title="${esc(where)}">${m.src ? '⛏ ' + esc(m.src.spot) : '🛒 market'}${m.unit ? ` · ~${NT.fmtGold(m.unit * m.miss)}` : ''}</a>` : '<span class="ck">✓</span>'}</div>`;
    }
    h += `<div class="mat ${p.goldMiss ? 'no' : 'ok'}">🪙 <span>Gold</span><span class="hn">${p.goldHave != null ? fmtNum(Math.min(p.goldHave, p.goldNeed)) : '?'} / ${fmtNum(p.goldNeed)}</span>${p.goldMiss ? `<span class="wh">${NT.fmtGold(p.goldMiss)} short</span>` : '<span class="ck">✓</span>'}</div></div>`;
    const notes = [];
    if (p.zoneGap) notes.push(`Only pays off once ${p.skill} reaches ${n.zoneMin} (you're ${p.level}) – ${p.zoneGap} levels to go`);
    else if (p.level != null) notes.push(`You're ${p.skill} ${p.level}: this opens the level ${n.zoneMin}–${n.zoneMax} zones right away`);
    if (p.buyRest) notes.push(`Or buy the missing materials on the market for ~${NT.fmtGold(p.buyRest)}${p.buyPartial ? ' (+ items without a known price)' : ''}`);
    const blocked = p.mats.filter((m) => m.canGather === false);
    if (blocked.length) notes.push(`Can't gather yet: ${blocked.map((m) => `${m.name} (${m.src.skill} ${m.src.level}, you're ${m.skillLevel})`).join(', ')} – buy them or level that skill`);
    h += notes.map((x) => `<div class="note">${esc(x)}</div>`).join('') + '</div>';
  }
  return h + '</div>';
}

/* ---------- training calculator ---------- */
let calc = (() => { try { return JSON.parse(localStorage.getItem('nt_calc') || 'null'); } catch (e) { return null; } })();
function calcMine() {
  const snap = data[KEYS.snap] || {}, tr = data[KEYS.train] || {};
  const bar = (k) => { const b = snap.bars?.[k]; if (!b) return null; const p = NT.projectBar(b); return { cur: p.cur ?? b.cur, max: b.max }; };
  return { en: bar('energy'), fo: bar('focus'), prog: tr.prog || 1, disc: data[KEYS.boons]?.ranks?.discipline || 0 };
}
function calcState() {
  if (!calc) { const m = calcMine(); calc = { emax: m.en?.max || 100, focus: m.fo?.cur || 100, per: 2.5, prog: m.prog, disc: m.disc, sweets: {} }; }
  // 0.56: "Energy to train" became your natural max energy; tonics in the booster list add the rest
  if (calc.emax == null) calc.emax = calcMine().en?.max || calc.energy || 100;
  // 0.56.2: a Dawnbreak Elixir after Train max, like the happy jump counts it – on when you own one
  if (calc.elx == null) calc.elx = (haveMap()['Dawnbreak Elixir'] || 0) > 0 ? 1 : 0;
  return calc;
}
const calcSave = () => {
  try { localStorage.setItem('nt_calc', JSON.stringify(calc)); } catch (e) {}
};
// boosters for a training session: tonics (+energy, up to 1,000) and sweets (+focus, no cap), from the shops or the wiki
function boosterList() {
  return recipeList().map((r) => { const b = NT.planner.boosterOf(r.effect || NT.items.shortEffect(r)); return b && (b.k === 'energy' || b.k === 'focus') ? { r, k: b.k, amt: b.n,
    gold: NT.items.goldOf(r.price) || 0, cd: NT.items.cooldownMin(r.stats) || (b.k === 'energy' ? 120 : 30) } : null; })
    .filter(Boolean).sort((a, b) => (a.k === b.k ? a.amt - b.amt : a.k === 'energy' ? -1 : 1));
}
function renderCalc() {
  const C = calcState(), m = calcMine(), bl = boosterList();
  const calcId = (k) => 'calc-' + k;   // <label for> points at these
  const num = (k, v, extra = '') => `<input type="number" id="${esc(calcId(k))}" data-c="${k}" value="${esc(v)}" ${extra}>`;
  const quick = (k, list) => list.filter(([, v]) => v != null).map(([l, v]) => `<button data-cset="${k}" data-v="${v}">${l}</button>`).join('');
  const row = (x) => `<div class="cs"><span><b>${esc(x.r.name)}</b> <small>+${x.amt} ${x.k} · ${NT.planner.fmtG(fmtNum, x.gold)}${(x.r.needs || []).length ? ' + ' + x.r.needs.map((n) => `${n.qty}× ${esc(n.name)}`).join(', ') : ''}</small></span>${num('sw:' + x.r.name, C.sweets[x.r.name] || 0, `min="0" max="100" aria-label="How many ${esc(x.r.name)}"`)}</div>`;
  const grp = (k, label) => { const l = bl.filter((x) => x.k === k); return l.length ? `<div class="csg">${label}</div>${l.map(row).join('')}` : ''; };
  let h = `<div class="calc"><div class="cin">
    <label for="calc-emax">Natural max energy <small>(your energy bar)</small></label><div class="cr">${num('emax', C.emax, 'min="0" step="5"')}<span class="cq">${quick('emax', [['Mine', m.en?.max]])}</span></div>
    <label for="calc-focus">Focus when you start <small>(before sweets)</small></label><div class="cr">${num('focus', C.focus, 'min="0"')}<span class="cq">${quick('focus', [['Now', m.fo?.cur], ['Max', m.fo?.max]])}</span></div>
    <label for="calc-per">Focus used per session <small>(wiki: 2–3)</small></label><div class="cr"><select id="calc-per" data-c="per">${[2, 2.5, 3].map((v) => `<option value="${v}" ${+C.per === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <label for="calc-prog">Programme</label><div class="cr"><select id="calc-prog" data-c="prog">${NT.planner.PROGRAMMES.map(([n, x]) => `<option value="${x}" ${+C.prog === x ? 'selected' : ''}>${esc(n)} · ${x}×${m.prog === x ? ' (yours)' : ''}</option>`).join('')}</select></div>
    <label for="calc-disc">Discipline Boon rank <small>(+0.5% per rank)</small></label><div class="cr">${num('disc', C.disc, 'min="0" max="10"')}</div>
    <label>Boosters right before training <small>(energy to train = max energy + tonics)</small></label><div class="csw">${bl.length ? grp('energy', 'Tonics · energy, up to 1,000') + grp('focus', 'Sweets · focus, fades at the next quarter hour') : '<div class="muted small">Open the Apothecary and The Honeycomb once so NullTools knows the tonics and sweets.</div>'}</div>
    <label class="celx"><input type="checkbox" data-c="elx" ${C.elx ? 'checked' : ''}> Dawnbreak Elixir after Train max <small>(energy back to max, focus above max kept: train again straight away${(haveMap()['Dawnbreak Elixir'] || 0) > 0 ? ' · you have one' : ''})</small></label>
    <div class="muted small">${pc.cal?.gain ? `One session gave about ${pc.cal.gain.toFixed(1)} stats at ${fmtNum(pc.cal.focus)} focus (from your Training Hall).` : 'Open the Training Hall with at least 5 energy to see real stats here.'}</div>
    <div class="cr" style="margin-top:8px"><button data-cmine>Use my numbers</button><button data-creset>Clear boosters</button></div>
  </div><div class="cout" id="cout">${calcOut()}</div></div>`;
  return h;
}
function calcOut() {
  const C = calcState(), bl = boosterList(), P = NT.planner, G = (n) => P.fmtG(fmtNum, n);
  let addF = 0, addE = 0, gold = 0, cd = 0;
  for (const x of bl) { const n = +C.sweets[x.r.name] || 0; if (x.k === 'energy') addE += n * x.amt; else addF += n * x.amt; gold += n * x.gold; cd += n * x.cd; }
  const emax = Math.max(0, +C.emax || 0), energy = Math.max(emax, Math.min(1000, emax + addE)), lostE = emax + addE - energy, add = addF;
  const used = addE || addF;
  const base = pc.cal?.base || null;
  const args = { perSession: +C.per, prog: +C.prog, discipline: +C.disc, base };
  // the Elixir round: energy back to your natural max, focus = max focus or what is left above it
  const fmax = Math.max(+C.focus || 0, calcMine().fo?.max || 0), jx = { emax, fmax, elixir: !!C.elx };
  const AJ = P.calcJump(args, { ...jx, energy: emax, focus: +C.focus }), BJ = P.calcJump(args, { ...jx, energy, focus: +C.focus + add });
  const A = AJ.R, B = BJ.R;
  const val = (R) => (base ? R.stats : R.units), unit = base ? 'stats' : 'sessions at ×1';
  const extra = val(BJ) - val(AJ), pct = val(AJ) ? extra / val(AJ) : 0;
  const r1 = (x) => (Math.round(x * 10) / 10).toLocaleString(), r2 = (x) => x.toFixed(2);
  // do the sweets pay off? Their gold per extra session against what more energy costs. More energy = your tonics
  // (focus drain counted: a long Train max ends at low focus), or the cheapest tonic when you picked none.
  let sweetGold = 0, tonicGold = 0;
  for (const x of bl) { const n = +C.sweets[x.r.name] || 0; if (x.k === 'focus') sweetGold += n * x.gold; else tonicGold += n * x.gold; }
  const S = P.calcJump(args, { ...jx, energy, focus: +C.focus });              // the tonics without the sweets
  const ton = bl.filter((x) => x.k === 'energy' && x.gold && !(x.r.needs || []).length).sort((a, b) => a.gold / a.amt - b.gold / b.amt)[0];
  const bench = addE && S.units > AJ.units ? tonicGold / (S.units - AJ.units)
    : ton ? (() => { const T = P.calcJump(args, { ...jx, energy: Math.min(1000, emax + ton.amt), focus: +C.focus }); return T.units > AJ.units ? ton.gold / (T.units - AJ.units) : null; })() : null;
  const perExtraUnits = addF ? (BJ.units > S.units ? sweetGold / (BJ.units - S.units) : null) : (BJ.units > AJ.units ? gold / (BJ.units - AJ.units) : null);
  const tile = (l, a, b) => `<tr><td>${l}</td><td>${a}</td><td>${b}</td></tr>`;
  let h = `<div class="cres"><div class="cbig"><i>${used ? 'With boosters' : 'Total'}</i><b>${r1(val(BJ))}</b><span>${unit}</span></div>`;
  if (used) h += `<div class="cbig g"><i>Extra from the boosters</i><b>+${r1(extra)}</b><span>+${Math.round(pct * 100)}% · ${G(gold)}</span></div>
    <div class="cbig ${!addF ? '' : bench && perExtraUnits <= bench ? 'g' : 'b'}"><i>${addF ? 'Sweets: gold per extra session at ×1' : 'Tonics: gold per extra session at ×1'}</i><b>${perExtraUnits ? G(Math.round(perExtraUnits)) : '–'}</b><span>${addF && bench ? `more energy: ~${G(Math.round(bench))} · ${perExtraUnits <= bench ? 'sweets worth it' : 'not worth it'}` : ''}</span></div>`;
  h += '</div>';
  h += `<table class="ct2"><tr><th></th><th>Without boosters</th><th>With boosters</th></tr>
    ${tile('Energy to train', fmtNum(emax), `${fmtNum(energy)}${addE ? ` <small class="muted">(+${fmtNum(energy - emax)} from tonics)</small>` : ''}`)}
    ${tile('Sessions', A.n, B.n)}${tile('Focus at start → end', `${fmtNum(Math.round(+C.focus))} → ${fmtNum(Math.round(A.endFocus))}`, `${fmtNum(Math.round(+C.focus + add))} → ${fmtNum(Math.round(B.endFocus))}`)}
    ${tile('Focus multiplier, first → average', `×${r2(A.rows[0]?.mult || 1)} → ×${r2(A.avgMult)}`, `×${r2(B.rows[0]?.mult || 1)} → ×${r2(B.avgMult)}`)}
    ${tile('Programme × Boon', `×${r2(A.k)}`, `×${r2(B.k)}`)}
    ${C.elx ? tile('After the Elixir: sessions · focus', `${AJ.X.n} · ${fmtNum(Math.round(AJ.X.rows[0]?.focus ?? fmax))} → ${fmtNum(Math.round(AJ.X.endFocus))}`, `${BJ.X.n} · ${fmtNum(Math.round(BJ.X.rows[0]?.focus ?? fmax))} → ${fmtNum(Math.round(BJ.X.endFocus))}`) : ''}
    ${tile(base ? 'Stats gained' : 'Sessions at ×1', r1(val(AJ)), r1(val(BJ)))}
    ${base ? tile('Per session at ×1', r2(base), r2(base)) : ''}</table>`;
  if (used) h += `<div class="cnote">Boosters: ${addE ? `+${fmtNum(addE)} energy` : ''}${addE && addF ? ', ' : ''}${addF ? `+${fmtNum(addF)} focus` : ''} · ${G(gold)} · ${Math.floor(cd / 60)}h ${cd % 60}m of booster cooldown (max 24 h; the last one may go over).${cd > 1440 + 30 ? ' <b class="b">That\'s more than the cooldown allows in one go.</b>' : ''}${lostE > 0 ? ` <b class="b">Energy stops at 1,000: ${fmtNum(lostE)} from the tonics is lost.</b>` : ''}${addF ? ' Focus above your max fades at the next quarter hour – eat, then train straight away.' : ''}</div>`;
  // chart: multiplier per session
  const W = 560, H = 150, n = Math.max(1, B.n), maxM = Math.max(2.8, ...B.rows.map((r) => r.mult));
  const pts = (R) => R.rows.map((r, i) => `${(i / Math.max(1, n - 1)) * W},${H - ((r.mult - 1) / (maxM - 1)) * (H - 10)}`).join(' ');
  h += `<div class="cchart"><div class="cl"><span class="la">— with boosters</span><span class="lb">— without</span><span class="muted">focus multiplier per session</span></div>
    <svg viewBox="0 -4 ${W} ${H + 18}" preserveAspectRatio="none">${[1, 1.5, 2, 2.5].filter((v) => v <= maxM).map((v) => `<line x1="0" x2="${W}" y1="${H - ((v - 1) / (maxM - 1)) * (H - 10)}" y2="${H - ((v - 1) / (maxM - 1)) * (H - 10)}" class="gl"/><text x="2" y="${H - ((v - 1) / (maxM - 1)) * (H - 10) - 3}" class="gt">×${v}</text>`).join('')}
    ${A.rows.length ? `<polyline points="${pts(A)}" class="pb"/>` : ''}${used && B.rows.length ? `<polyline points="${pts(B)}" class="pa"/>` : ''}<text x="${W - 2}" y="${H + 14}" class="gt" text-anchor="end">session ${B.n}</text></svg></div>`;
  // per-session table
  const pick = B.rows.filter((r, i) => i < 3 || r.i % Math.max(1, Math.ceil(B.n / 12)) === 0 || i === B.n - 1);
  h += `<details class="cdet"><summary>Session by session</summary><table class="ct2"><tr><th>Session</th><th>Focus</th><th>Multiplier</th><th>${base ? 'Stats' : 'Worth'}</th>${used ? '<th>Without boosters</th>' : ''}</tr>${pick.map((r) => { const a = A.rows[r.i - 1]; return `<tr><td>${r.i}</td><td>${fmtNum(Math.round(r.focus))}</td><td>×${r2(r.mult)}</td><td>${base ? r1(r.stats) : r2(r.units)}</td>${used ? `<td>${a ? `×${r2(a.mult)} · ${base ? r1(a.stats) : r2(a.units)}` : '–'}</td>` : ''}</tr>`; }).join('')}</table></details>`;
  h += `<details class="cdet"><summary>How it's calculated</summary><div class="cnote">
    Energy to train is your natural max energy plus the tonics (energy stops at 1,000). Each session costs 5 energy and uses ${C.per} focus (the wiki says 2–3). Its gain is multiplied by your focus at that moment – wiki table:
    ${[0, 100, 250, 500, 1000, 2000, 3000].map((f) => `${fmtNum(f)} → ×${NT.focusMult(f).toFixed(2)}`).join(' · ')}. In between, the calculator follows the curve through all of them, which also gives the ×1.80 the Training Hall shows at 395 focus.
    With the Dawnbreak Elixir ticked, a second Train max follows: the Elixir fills energy to your natural max and keeps the focus that is above max, so leftover focus from sweets trains again – the happy jump planner counts it the same way.
    Programme and Discipline Boon (0.5% per rank) multiply on top. What one session is worth comes from the Training Hall's own estimate under the Train buttons, your level included. Until NullTools has read it (it needs at least 5 energy), results are in “sessions at ×1” (one session at ×1.00 focus). Real gains swing up to 15% either way per session.</div></details>`;
  return h;
}

function render() {
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $('#vtitle').textContent = ({ planner: 'Plan', calc: 'Training calculator', materials: 'Items', recipes: 'Recipes', tools: 'Tools', market: 'Market prices', tracked: 'Tracked', stats: 'Hunting stats' }[view] || 'NullTools');
  $('#vdesc').textContent = { planner: 'What to do next', calc: 'Check a focus jump session by session', materials: 'Every item: what to keep, what to sell', recipes: 'Everything the shops can make', tools: 'Gathering tool upgrades', market: 'What your items sell for, how fast, and if the price is real', tracked: 'Your farming list', stats: 'Gold, XP and loot from your Fight log' }[view] || '';
  document.title = 'NullTools Library · ' + ({ planner: 'Plan', calc: 'Training calculator', materials: 'Items', recipes: 'Recipes', tools: 'Tools', market: 'Market', tracked: 'Tracked', stats: 'Hunting stats' }[view] || '');
  $('#sum').className = 'sum'; $('#own').closest('label').style.display = view === 'materials' || view === 'market' ? 'none' : '';
  document.body.dataset.v = view;
  const opts = SORTS[view];
  $('.sortl').style.display = opts ? '' : 'none';
  if (opts) $('#sort').innerHTML = opts.map(([k, l]) => `<option value="${k}" ${sortBy[view] === k ? 'selected' : ''}>${l}</option>`).join('');
  const nn = NT.items.newCount(data[KEYS.seen]); $('#ncount').textContent = nn ? `${nn} new` : ''; $('#ncount').hidden = !nn;
  $('#tcount').textContent = Object.keys(tracked()).length ? `(${Object.keys(tracked()).length})` : '';
  if (view === 'tools' || view === 'tracked' || view === 'planner' || view === 'market' || view === 'calc' || view === 'stats') $('#stages').innerHTML = '';
  $('.bar').style.display = view === 'planner' || view === 'calc' || view === 'stats' ? 'none' : '';
  $('#q').placeholder = view === 'recipes' ? 'Search recipes, effects, materials…' : view === 'tools' ? 'Search skills, tools, materials…' : 'Search items, effects, places…';
  const cat = data[KEYS.shops];
  $('#srcinfo').textContent = cat?.at ? `Shop data ${new Date(cat.at).toLocaleDateString()}` : 'Using wiki recipes until the shops are read (once a day)';
  $('#list').innerHTML = view === 'recipes' ? renderRecipes() : view === 'tools' ? renderTools() : view === 'tracked' ? renderTracked() : view === 'planner' ? renderPlanner() : view === 'calc' ? renderCalc() : view === 'market' ? renderMarket() : view === 'stats' ? renderStats() : renderMaterials();
  for (const id of ['#list', '#sum', '#filters', '#stages']) NT.ICONS.iconize($(id));
}
load();

/* ---------- stats view: loot & fight statistics from the stored fight log ---------- */
let sRange = (() => { try { return localStorage.getItem('nt_stats_range') || '7d'; } catch (e) { return '7d'; } })();
let sSort = 'n';
const sOpen = new Set();
document.addEventListener('click', (e) => {
  if (view !== 'stats') return;
  const r = e.target.closest('[data-srange]'); if (r) { sRange = r.dataset.srange; try { localStorage.setItem('nt_stats_range', sRange); } catch (er) {} render(); return; }
  const s = e.target.closest('[data-ssort]'); if (s) { e.preventDefault(); sSort = s.dataset.ssort; render(); return; }
  const m = e.target.closest('[data-smon]'); if (m && !e.target.closest('a')) { const k = m.dataset.smon; sOpen.has(k) ? sOpen.delete(k) : sOpen.add(k); render(); }
});
// one shared hover tooltip for chart bars
const sTip = document.createElement('div'); sTip.className = 'stip'; sTip.hidden = true; document.body.appendChild(sTip);
document.addEventListener('mouseover', (e) => {
  const b = e.target.closest?.('[data-stip]'); if (!b) { sTip.hidden = true; return; }
  sTip.innerHTML = b.dataset.stip; sTip.hidden = false;
  const r = b.getBoundingClientRect(), w = sTip.offsetWidth;
  sTip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
  sTip.style.top = Math.max(6, r.top - sTip.offsetHeight - 8) + scrollY + 'px';
});
function barChart(days, key, title, fmt) {
  const W = 360, H = 110, n = days.length, max = Math.max(1, ...days.map((d) => d[key]));
  const bw = W / n, gap = n > 40 ? 1 : 2;
  const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p) * p; };
  const top = nice(max), y = (v) => H - (v / top) * H;
  const short = (k) => { const [, m, d] = k.split('-'); return `${+d}/${+m}`; };
  const bars = days.map((d, i) => {
    const h = H - y(d[key]), x = i * bw;
    const tip = `<b>${short(d.key)}</b> · ${fmt(d[key])}<br>${d.n} fights${d.n ? ` · ${Math.round((d.w / d.n) * 100)}% won` : ''}`;
    return `<g data-stip="${esc(tip)}"><rect class="hit" x="${x}" y="0" width="${bw}" height="${H}"/>${d[key] ? `<rect class="bar" x="${x + gap / 2}" y="${y(d[key])}" width="${Math.max(1, bw - gap)}" height="${Math.max(1, h)}" rx="${Math.min(3, (bw - gap) / 3)}"/>` : ''}</g>`;
  }).join('');
  return `<div class="schart"><div class="sct">${title}</div><svg viewBox="0 -8 ${W} ${H + 24}">
    <line class="gl" x1="0" x2="${W}" y1="${y(top / 2)}" y2="${y(top / 2)}"/><text class="gt" x="0" y="${y(top / 2) - 3}">${fmt(top / 2)}</text>
    <line class="gl" x1="0" x2="${W}" y1="0" y2="0"/><text class="gt" x="0" y="-2">${fmt(top)}</text>
    ${bars}<line class="base" x1="0" x2="${W}" y1="${H}" y2="${H}"/>
    <text class="gt" x="0" y="${H + 14}">${short(days[0].key)}</text><text class="gt" x="${W}" y="${H + 14}" text-anchor="end">${short(days[n - 1].key)}</text></svg></div>`;
}
const invItem = (n) => (data[KEYS.inventory]?.items || []).find((i) => i.name === n);
function renderStats() {
  $('#filters').innerHTML = ''; $('#stages').innerHTML = '';
  const mons = data[KEYS.mons] || {};
  const S = NT.stats.compute(data[KEYS.fights], { range: sRange, valueOf: sellValueFn(), courageOf: (n) => mons[n]?.courage || null });
  const T = S.tot, g = (v) => (v == null ? '–' : NT.fmtGold(Math.round(v))), x = (v) => (v == null ? '–' : fmtNum(Math.round(v)));
  const hrs = T.ms / 3600000;
  const ranges = NT.stats.RANGES.map(([k, l]) => `<button data-srange="${k}" class="${sRange === k ? 'on' : ''}">${l}</button>`).join('');
  $('#sum').innerHTML = !T.n ? '' : `<div><i>Fights</i><b>${fmtNum(T.n)}</b> <span class="muted">${Math.round((T.w / T.n) * 100)}% won</span></div>
    <div><i>Gold</i><b style="color:var(--gold2)">${g(T.gold)}</b> <span class="muted" title="What the drops would sell for now (estimate)">+ ${g(T.loot)} loot*</span></div>
    <div><i>XP</i><b>${x(T.xp)}</b></div>
    <div><i>Gold / hour*</i><b style="color:var(--gold2)">${g(T.goldH)}</b> <span class="muted">${T.lootH ? '+ ' + g(T.lootH) + ' loot' : ''}</span></div>
    <div><i>XP / hour*</i><b>${x(T.xpH)}</b></div>
    <div><i>Hunting time*</i><b>${hrs >= 1 ? hrs.toFixed(1) + ' h' : Math.round(hrs * 60) + ' min'}</b> <span class="muted">${S.sessions} session${S.sessions === 1 ? '' : 's'}</span></div>`;
  let h = `<div class="chips srange">${ranges}<span class="muted small">${fmtNum(S.stored)} fights stored · imported from your Fight log automatically</span></div>`;
  if (!T.n) return h + `<div class="empty">${S.stored ? 'No fights in this time range.' : 'No fights stored yet. Open the game once with NullTools on and your Fight log is imported in the background.'}</div>`;

  // trends over days
  if (S.days.length >= 2) {
    h += `<section class="shop"><h3><span>📅 Day by day</span><span class="muted small">days follow your computer's clock${sRange === 'all' && S.days.length >= 60 ? ' · last 60 days' : ''}</span></h3><div class="scharts">
      ${barChart(S.days, 'gold', 'Gold per day', g)}${barChart(S.days, 'xp', 'XP per day', x)}${barChart(S.days, 'n', 'Fights per day', x)}</div>
      <details class="cdet sdays"><summary>As a table</summary><table class="pt"><tr><th>Day</th><th>Fights</th><th>Won</th><th>Gold</th><th>Loot*</th><th>XP</th><th>Hunting time*</th><th>Gold / h*</th></tr>
      ${[...S.days].reverse().map((d) => `<tr><td>${d.key}</td><td>${d.n || ''}</td><td>${d.n ? Math.round((d.w / d.n) * 100) + '%' : ''}</td><td>${d.n ? g(d.gold) : ''}</td><td>${d.n ? g(d.loot) : ''}</td><td>${d.n ? x(d.xp) : ''}</td><td>${d.n ? Math.round(d.ms / 60000) + ' min' : ''}</td><td>${d.ms ? g(d.gold / (d.ms / 3600000)) : ''}</td></tr>`).join('')}</table></details></section>`;
  }

  // per monster
  const key = { n: (m) => -m.n, goldH: (m) => -((m.goldH || 0) + (m.lootH || 0)), xpH: (m) => -(m.xpH || 0), goldC: (m) => -(m.goldC ?? -1), name: (m) => m.name };
  const list = [...S.mons].sort((a, b) => { const p = key[sSort](a), q = key[sSort](b); return typeof p === 'string' ? p.localeCompare(q) : p - q; });
  const sp = (k, l) => `<a href="#" data-ssort="${k}" class="${sSort === k ? 'on' : ''}">${l}</a>`;
  const monIcon = (n) => img(icons().monsters?.[n]);
  h += `<section class="shop"><h3><span>⚔ Per monster <span class="muted small">click a row for its drops</span></span><span class="muted small">sort: ${sp('n', 'most fought')} · ${sp('goldH', 'gold / h')} · ${sp('xpH', 'XP / h')} · ${sp('goldC', 'gold / courage')} · ${sp('name', 'name')}</span></h3>
    <div class="sscroll"><table class="pt smon"><tr><th>Monster</th><th>Fights</th><th>Won</th><th>Gold / fight</th><th>Loot / fight*</th><th>XP / fight</th><th>Gold / h*</th><th>XP / h*</th><th title="Gold + loot value per courage spent. Needs the monster card from the Hunting Grounds.">Gold / courage</th></tr>`;
  for (const m of list) {
    const few = m.n < 5, open = sOpen.has(m.name);
    h += `<tr class="sm ${few ? 'few' : ''} ${open ? 'open' : ''}" data-smon="${esc(m.name)}" title="${few ? 'Fewer than 5 fights – numbers are rough' : ''}"><td><span class="tw">${open ? '▾' : '▸'}</span>${monIcon(m.name)}<a href="#" data-open="hunting-grounds">${esc(m.name)}</a>${m.boss ? ' <span class="bosst">Boss</span>' : ''} <span class="muted small">${esc(m.region || '')}</span></td>
      <td>${m.n}</td><td class="${m.w / m.n < 0.6 ? 'b' : ''}">${Math.round((m.w / m.n) * 100)}%</td><td>${g(m.gold / m.n)}</td><td>${m.loot ? g(m.loot / m.n) : '–'}</td><td>${x(m.xp / m.n)}</td>
      <td>${m.boss ? '<span class="muted" title="Boss fights are limited by a claim cooldown, so per hour means little">–</span>' : g(m.goldH)}</td><td>${m.boss ? '–' : x(m.xpH)}</td><td>${m.goldC != null ? (m.goldC < 10 ? m.goldC.toFixed(1) + 'g' : NT.fmtGold(Math.round(m.goldC))) : '–'}</td></tr>`;
    if (open) h += `<tr class="sdrops"><td colspan="9">${m.dropList.length ? `<table class="pt"><tr><th>Drop</th><th>Total</th><th>Per won fight</th><th>Worth each*</th></tr>${m.dropList.map((d) => `<tr><td>${img(iconUrl(d.name))}<a href="#" data-open="${esc(itemLink(d.name, invItem(d.name)))}">${esc(d.name)}</a></td><td>${fmtNum(d.n)}</td><td>${d.perWin >= 1 ? d.perWin.toFixed(2) : (d.perWin * 100).toFixed(1) + '%'}</td><td>${d.value ? g(d.value) : '–'}</td></tr>`).join('')}</table>` : '<div class="empty">No drops in this range.</div>'}</td></tr>`;
  }
  h += '</table></div></section>';

  // most valuable drops
  if (S.drops.length) {
    h += `<section class="shop"><h3><span>🎒 Loot collected</span><span class="muted small">most valuable first</span></h3><div class="sscroll"><table class="pt"><tr><th>Item</th><th>Got</th><th>Worth each*</th><th>Total*</th><th>From</th></tr>
      ${S.drops.slice(0, 40).map((d) => `<tr><td>${img(iconUrl(d.name))}<a href="#" data-open="${esc(itemLink(d.name, invItem(d.name)))}">${esc(d.name)}</a></td><td>${fmtNum(d.n)}</td><td>${d.value ? g(d.value) : '–'}</td><td>${d.value ? `<b style="color:var(--gold2)">${g(d.value * d.n)}</b>` : '–'}</td>
      <td class="muted small">${Object.entries(d.from).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</td></tr>`).join('')}</table></div>${S.drops.length > 40 ? `<div class="note">${S.drops.length - 40} more items not shown.</div>` : ''}</section>`;
  }
  h += `<div class="note">* Estimates. <b>Hunting time</b>: the game doesn't log how long a fight takes, so each fight counts as the time since the fight before it. A pause over ${NT.stats.SESSION_GAP / 60000} min starts a new session, and the first fight of a session counts as your typical gap (${Math.max(1, Math.round(S.typical / 1000))} s). Per-hour numbers are per hour of hunting, not per hour of the day.
    <b>Loot</b> is what the drops would sell for now (merchants, buy orders or proven market prices, after tax), not what you sold them for. Fights without a time are counted but left out of the day charts.${T.noTime ? ` (${T.noTime} here.)` : ''}</div>`;
  return h;
}
