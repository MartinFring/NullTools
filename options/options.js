/* NullTools – settings page */
const { KEYS, mergeCfg } = NT;
let cfg;
// v0.42: the preview beside the settings (its styles go in before the theme rewrites the page's stylesheets)
document.head.insertAdjacentHTML('beforeend', `<style>${NT.preview.CSS}</style>`);

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

function flash() { const s = document.getElementById('saved'); s.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(() => s.classList.remove('on'), 900); }

async function init() {
  document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  const data = await chrome.storage.local.get(null);
  cfg = mergeCfg(data[KEYS.cfg]);
  NT.THEME.applyLookToDocument(data[KEYS.ui]);
  // look settings live with the window settings (nt_ui) so every surface shares them
  // v0.50: the window's own settings (size, text size, opacity, position, Alt+N) are here too, so there is one Settings
  const WIN0 = { w: 400, h: 0, scale: 1, opacity: 1, dock: 'free', hotkey: true };
  const uiVal = (u, k) => (u[k] ?? WIN0[k] ?? NT.THEME.LOOK_DEFAULT[k]);
  for (const el of document.querySelectorAll('[data-ui]')) {
    const v = uiVal(data[KEYS.ui] || {}, el.dataset.ui);
    if (el.type === 'checkbox') el.checked = v !== false; else el.value = String(v);
    el.addEventListener('change', async () => {
      const ui = (await chrome.storage.local.get(KEYS.ui))[KEYS.ui] || {};
      ui[el.dataset.ui] = el.type === 'checkbox' ? el.checked : el.hasAttribute('data-num') ? +el.value : el.value;
      await chrome.storage.local.set({ [KEYS.ui]: ui });
      NT.THEME.applyLookToDocument(ui); flash();
    });
  }
  document.getElementById('winReset').addEventListener('click', async () => {
    const ui = (await chrome.storage.local.get(KEYS.ui))[KEYS.ui] || {};
    Object.assign(ui, WIN0, { x: 20, y: 120, min: false, closed: false });
    await chrome.storage.local.set({ [KEYS.ui]: ui });
    for (const el of document.querySelectorAll('#win-set [data-ui]')) { const v = uiVal(ui, el.dataset.ui); if (el.type === 'checkbox') el.checked = v !== false; else el.value = String(v); }
    flash();
  });
  document.getElementById('fightCount').textContent = `${Object.keys(data[KEYS.fights] || {}).length} fights`;
  for (const el of document.querySelectorAll('[data-k]')) {
    const v = getPath(cfg, el.dataset.k);
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    el.addEventListener('change', async () => {
      const val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, el.step && el.step !== '1' ? parseFloat(el.value) || 0 : +el.value || 0) : el.value;
      setPath(cfg, el.dataset.k, val);
      await chrome.storage.local.set({ [KEYS.cfg]: cfg });
      markPreset(); flash();
    });
  }
}

/* market presets: one press sets the numbers under Advanced */
const PRESETS = {
  balanced: { priceCap: 3, priceOutlier: 10, dealPct: 20, dealScan: 6, marketDays: 14 },
  quick: { priceCap: 3, priceOutlier: 10, dealPct: 20, dealScan: 6, marketDays: 7 },
  patient: { priceCap: 4, priceOutlier: 10, dealPct: 25, dealScan: 10, marketDays: 30 },
  hunter: { priceCap: 3, priceOutlier: 10, dealPct: 10, dealScan: 12, marketDays: 14 },
};
function markPreset() {
  const on = Object.keys(PRESETS).find((k) => Object.entries(PRESETS[k]).every(([f, v]) => +cfg[f] === v));
  document.querySelectorAll('[data-preset]').forEach((b) => { b.classList.toggle('on', b.dataset.preset === on); b.setAttribute('aria-pressed', b.dataset.preset === on); });
  document.getElementById('presetCustom').textContent = on ? '' : '· your own numbers';
}
document.getElementById('presets').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-preset]'); if (!b) return;
  Object.assign(cfg, PRESETS[b.dataset.preset]);
  for (const el of document.querySelectorAll('[data-k]')) if (el.dataset.k in PRESETS.balanced) el.value = cfg[el.dataset.k];
  await chrome.storage.local.set({ [KEYS.cfg]: cfg }); markPreset(); flash();
});

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
}

async function showStatus() {
  const st = (await chrome.storage.local.get(KEYS.syncStatus))[KEYS.syncStatus] || {};
  document.getElementById('priceStatus').textContent = st.prices?.msg || 'Not run yet';
  document.getElementById('fightStatus').textContent = st.fights?.msg || 'Not run yet';
}
chrome.storage.onChanged.addListener((ch) => { if (ch[KEYS.syncStatus]) showStatus(); });
showStatus();
document.getElementById('syncPrices').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'syncPrices' }));
document.getElementById('syncFights').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'syncFights', full: false }));
document.getElementById('reimport').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'syncFights', full: true }));
document.getElementById('openTier').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'tierlist' }));
document.getElementById('csv').addEventListener('click', async () => {
  const fights = (await chrome.storage.local.get(KEYS.fights))[KEYS.fights] || {};
  const rows = [['id', 'time', 'monster', 'region', 'result', 'gold', 'xp', 'items']];
  for (const f of Object.values(fights).sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
    rows.push([f.id, f.ts ? new Date(f.ts).toISOString() : '', f.monster, f.region, f.result, f.gold, f.xp, f.items.map((i) => `${i.n}x ${i.name}`).join('; ')]);
  }
  download(`nullvald-fights-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
});
document.getElementById('backup').addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  download(`nulltools-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(all), 'application/json');
});
document.getElementById('restore').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    const keep = Object.fromEntries(Object.entries(obj).filter(([k]) => k.startsWith('nt_')));
    await chrome.storage.local.set(keep);
    location.reload();
  } catch (err) { alert('Could not read that backup: ' + err.message); }
});
document.getElementById('clear').addEventListener('click', async (e) => {
  const b = e.target;
  if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Click again to clear everything'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Clear…'; }, 3000); return; }
  await chrome.storage.local.clear();
  location.reload();
});

init().then(markPreset);

/* v0.42 preview: pointing at a setting shows what it changes; a feature shows a sample of what it adds and where */
const esc = NT.esc;
let pvKey = null;
function drawPreview(row) {
  const P = NT.preview, box = document.getElementById('pva'); if (!box) return;
  const el = row && row.querySelector('[data-ui],[data-k]'), pre = row && (row.dataset.preset ? row : null);
  const uiKey = el?.dataset.ui, k = el?.dataset.k;
  const key = pre ? 'pre:' + pre.dataset.preset : uiKey || k || '';
  if (key === pvKey && box.innerHTML) return; pvKey = key;
  document.querySelectorAll('.pvon').forEach((x) => x.classList.remove('pvon')); if (row && key) row.classList.add('pvon');
  const look = (L) => `<div class="pvwhat">◎ <span>${esc(L ? L[1] : 'Point at a setting to see what it changes. Look settings change this page too, as you pick.')}</span></div>${P.sample('now')}`;
  let where = 'in your current look', body;
  if (uiKey) body = look(P.LOOK[uiKey]);
  else if (pre) { where = 'one item\'s sell advice'; body = `<div class="pvwhat">◎ <span>${esc(P.MARKET[pre.dataset.preset] || '')}</span></div>${P.sample('items')}`; }
  else if (k && P.FEAT[k]) { const f = P.FEAT[k]; where = 'on ' + f[0]; body = `<div class="pvwhat">◎ <span>${esc(f[1])}</span></div><div data-hl="feat">${f[2]}</div>`; }
  else body = look(null);
  box.innerHTML = `<div class="pvhd"><b>Preview</b><small>${esc(where)}</small></div><div class="pvbd" ${uiKey ? `data-hl="${esc(uiKey)}"` : ''}>${body}</div>`;
  NT.ICONS?.iconize(box);
}
const pvRow = (e) => e.target.closest?.('.opt, .pre');
document.addEventListener('mouseover', (e) => { const r = pvRow(e); if (r) drawPreview(r); });
document.addEventListener('focusin', (e) => { const r = pvRow(e); if (r) drawPreview(r); });
drawPreview(null);
