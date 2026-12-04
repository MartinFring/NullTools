/* NullTools – settings page */
const { KEYS, mergeCfg } = NT;
let cfg;

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

function flash() { const s = document.getElementById('saved'); s.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(() => s.classList.remove('on'), 900); }

async function init() {
  document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  const data = await chrome.storage.local.get(null);
  cfg = mergeCfg(data[KEYS.cfg]);
  NT.THEME.applyLookToDocument(data[KEYS.ui]);
  // look settings live with the window settings (nt_ui) so every surface shares them
  for (const el of document.querySelectorAll('[data-ui]')) {
    el.value = (data[KEYS.ui] || {})[el.dataset.ui] || NT.THEME.LOOK_DEFAULT[el.dataset.ui];
    el.addEventListener('change', async () => {
      const ui = (await chrome.storage.local.get(KEYS.ui))[KEYS.ui] || {};
      ui[el.dataset.ui] = el.value;
      await chrome.storage.local.set({ [KEYS.ui]: ui });
      NT.THEME.applyLookToDocument(ui); flash();
    });
  }
  document.getElementById('fightCount').textContent = `${Object.keys(data[KEYS.fights] || {}).length} fights`;
  for (const el of document.querySelectorAll('[data-k]')) {
    const v = getPath(cfg, el.dataset.k);
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    el.addEventListener('change', async () => {
      const val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, el.step && el.step !== '1' ? parseFloat(el.value) || 0 : +el.value || 0) : el.value;
      setPath(cfg, el.dataset.k, val);
      await chrome.storage.local.set({ [KEYS.cfg]: cfg });
      flash();
    });
  }
}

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
document.getElementById('test').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'testNotify' }));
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

init();
