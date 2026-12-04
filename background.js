/* NullTools – background service worker
 * - keeps the latest game snapshot (sent by open Nullvald tabs, or fetched here when none is open)
 * - fires desktop alerts the game itself doesn't send
 * - shows a number on the toolbar icon
 */
importScripts('shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js');
const { KEYS, mergeCfg, parseSnapshot, projectBar, nextQuarterHour, fmtDur, clock, now, abs, BOSS_CLAIM_CD,
        parseFightLog, parseInventory, parseMarketList, parseMarketView } = self.NT;

const get = (keys) => chrome.storage.local.get(keys);
const set = (obj) => chrome.storage.local.set(obj);

async function getCfg() { return mergeCfg((await get(KEYS.cfg))[KEYS.cfg]); }

/* ---------------- polling ---------------- */
let polling = false;
async function poll(force) {
  if (polling) return;
  const cfg = await getCfg();
  const snap = (await get(KEYS.snap))[KEYS.snap];
  const age = snap ? Date.now() - snap.at : Infinity;
  if (!force && (!cfg.poll || age < cfg.pollMinutes * 60000)) return;
  polling = true;
  try {
    const r = await fetch(abs('home'), { credentials: 'include', cache: 'no-store' });
    const html = await r.text();
    const s = parseSnapshot(html);
    s.source = 'background';
    await set({ [KEYS.snap]: s.loggedIn ? s : { ...(snap || {}), at: Date.now(), loggedIn: false, source: 'background' } });
  } catch (e) {
    console.warn('[NullTools] poll failed', e);
  } finally { polling = false; }
}

/* ---------------- shared fetch helper (gentle: one request at a time) ---------------- */
let netBusy = Promise.resolve();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function getPage(path) {
  const job = netBusy.then(async () => {
    const r = await fetch(abs(path), { credentials: 'include', cache: 'no-store' });
    const html = await r.text();
    await sleep(600);
    if (!/data-bar="/.test(html)) throw new Error('not logged in');
    const g = NT.parseGoldOnHand(html);
    if (g != null) await set({ [KEYS.gold]: { g, at: Date.now() } });
    return html;
  });
  netBusy = job.catch(() => {});
  return job;
}
async function setStatus(part, msg) {
  const st = (await get(KEYS.syncStatus))[KEYS.syncStatus] || {};
  st[part] = { msg, at: Date.now() };
  await set({ [KEYS.syncStatus]: st });
}

/* ---------------- fight log: automatic import ----------------
 * First time: import every page once. Afterwards: read page 1 (and more only if everything on it is new). */
let fightSyncing = false;
async function syncFights(full) {
  if (fightSyncing) return;
  fightSyncing = true;
  try {
    const data = await get([KEYS.fights, KEYS.icons, KEYS.fullImport]);
    const fights = data[KEYS.fights] || {};
    const icons = Object.assign({ items: {}, monsters: {}, itemIds: {}, invAt: 0 }, data[KEYS.icons] || {});
    full = full || !data[KEYS.fullImport];
    let page = 1, pages = 1, added = 0;
    do {
      await setStatus('fights', full ? `Importing fight log… page ${page}${pages > 1 ? ' of ' + pages : ''}` : 'Checking for new fights…');
      const r = parseFightLog(await getPage(`fight-log/pve${page > 1 ? '?page=' + page : ''}`));
      pages = r.pages;
      let newHere = 0;
      for (const f of r.rows) {
        if (f.icon && !icons.monsters[f.monster]) icons.monsters[f.monster] = abs(f.icon);
        delete f.icon;
        if (!fights[f.id]) { fights[f.id] = f; newHere++; }
      }
      added += newHere;
      if (!full && newHere < r.rows.length) break;
      page++;
    } while (page <= pages);
    await set({ [KEYS.fights]: fights, [KEYS.icons]: icons, [KEYS.lastSync]: Date.now(), ...(full ? { [KEYS.fullImport]: Date.now() } : {}) });
    await setStatus('fights', `${Object.keys(fights).length} fights stored · ${added} new`);
  } catch (e) {
    await setStatus('fights', 'Fight log sync failed: ' + e.message);
  } finally { fightSyncing = false; }
}

/* ---------------- inventory + market prices ---------------- */
async function syncInventory() {
  const html = await getPage('inventory');
  const items = parseInventory(html);
  if (!items.length) return null;
  const icons = Object.assign({ items: {}, monsters: {}, itemIds: {}, invAt: 0 }, (await get(KEYS.icons))[KEYS.icons] || {});
  for (const it of items) { if (it.icon) icons.items[it.name] = abs(it.icon); icons.itemIds[it.name] = it.id; }
  icons.invAt = Date.now();
  const inv = { at: Date.now(), items };
  await set({ [KEYS.inventory]: inv, [KEYS.icons]: icons });
  return inv;
}
let priceSyncing = false;
async function syncPrices(force) {
  const cfg = await getCfg();
  if (priceSyncing || (!force && (!cfg.market || !cfg.priceSync))) return;
  priceSyncing = true;
  NT.setMarketOpts(cfg);
  try {
    const data = await get([KEYS.prices, KEYS.inventory, KEYS.marketAt]);
    const prices = data[KEYS.prices] || {};
    let inv = data[KEYS.inventory];
    // 1) Marketplace list – cheapest ask, shop value and buy orders for every listed item (every 30 min)
    if (force || Date.now() - (data[KEYS.marketAt] || 0) > 30 * 60000) {
      await setStatus('prices', 'Reading the Marketplace…');
      const list = parseMarketList(await getPage('market'));
      for (const p of Object.values(prices)) { p.cheapest = null; p.forSale = 0; p.buyOrder = null; } // items no longer listed
      for (const [id, p] of Object.entries(list)) prices[id] = Object.assign(prices[id] || {}, p, { listAt: Date.now() });
      await set({ [KEYS.prices]: prices, [KEYS.marketAt]: Date.now() });
    }
    // 2) Inventory (every 30 min) so we know what you own
    if (force || !inv || Date.now() - inv.at > 30 * 60000) inv = (await syncInventory()) || inv;
    // 3) 7-day averages for items you own (each refreshed every 6h, at most 10 per run)
    const owned = (inv?.items || []).filter((i) => i.tradable);
    const stale = owned.filter((i) => !prices[i.id]?.viewAt || Date.now() - prices[i.id].viewAt > 6 * 3600000).slice(0, 10);
    let n = 0;
    for (const it of stale) {
      await setStatus('prices', `Checking prices… ${++n}/${stale.length} (${it.name})`);
      try {
        const v = parseMarketView(await getPage(`market?view=${it.id}&range=all`));
        prices[it.id] = Object.assign(NT.mergeMarketView(prices[it.id] || { id: it.id, name: it.name }, v), { viewAt: Date.now() });
      } catch (e) {
        // one bad item shouldn't stop the rest; try it again in an hour instead of every minute
        prices[it.id] = Object.assign(prices[it.id] || { id: it.id, name: it.name }, { viewAt: Date.now() - 5 * 3600000 });
      }
      await set({ [KEYS.prices]: prices });
    }
    await setStatus('prices', `Prices updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
  } catch (e) {
    await setStatus('prices', 'Price sync failed: ' + e.message);
  } finally { priceSyncing = false; }
}

/* ---------------- deeds (hourly) ---------------- */
async function storeDeeds(list) {
  const ts = Date.now();
  const hist = (await get(KEYS.deedHist))[KEYS.deedHist] || {};
  for (const d of Object.values(list)) if (!d.done) hist[d.id] = NT.deeds.pushHist(hist[d.id], d, ts);
  await set({ [KEYS.deeds]: { at: ts, list }, [KEYS.deedHist]: hist });
}
async function syncDeeds(force) {
  const cur = (await get(KEYS.deeds))[KEYS.deeds];
  if (!force && cur && Date.now() - cur.at < 60 * 60000) return;
  try {
    const list = NT.deeds.parseDeeds(await getPage('deeds'));
    if (Object.keys(list).length) await storeDeeds(list);
  } catch (e) { console.warn('[NullTools] deeds sync failed', e); }
}

/* ---------------- Adventurers' Guild missions ---------------- */
async function syncGuild(force) {
  const cur = (await get(KEYS.guild))[KEYS.guild];
  const newDay = cur && cur.at < NT.missions.dayStartUTC() && Date.now() - NT.missions.dayStartUTC() > 5 * 60000;
  if (!force && cur && !newDay && Date.now() - cur.at < 60 * 60000) return;
  try {
    const g = NT.parseGuild(await getPage('adventurers-guild'));
    if (g.missions.length || g.rank) await set({ [KEYS.guild]: g });
  } catch (e) { console.warn('[NullTools] guild sync failed', e); }
}
async function missionAlerts(cfg, fire) {
  if (cfg.mods.missions === false) return;
  const d = await get([KEYS.guild, KEYS.fights, KEYS.inventory]);
  const L = NT.missions.live(d[KEYS.guild], d[KEYS.fights], d[KEYS.inventory]);
  if (!L || L.stale || L.handed >= L.total) return;
  const day = new Date(NT.missions.dayStartUTC()).toISOString().slice(0, 10);
  const open = L.total - L.handed;
  if (cfg.missionReadyAlert && L.ready > 0 && L.left === 0) {
    await fire(`ms-ready:${day}`, 'Missions ready', `All ${open} remaining mission${open > 1 ? 's are' : ' is'} ready – hand in at the Adventurers' Guild in Nullvald${L.handed + L.ready >= L.total ? ' for your Dawnbreak Elixir' : ''}.`, abs('adventurers-guild'));
  }
  const hrs = +cfg.missionReminderHours || 0;
  if (hrs > 0 && L.resetAt - Date.now() <= hrs * 3600000) {
    const weekly = L.handed < 4 ? ` Hand in ${4 - L.handed} more to make today count for the weekly goal.` : '';
    await fire(`ms-expire:${day}`, 'Missions expire soon',
      `${open} mission${open > 1 ? 's' : ''} not handed in (${L.ready} ready) – they expire at ${clock(L.resetAt / 1000)}.${weekly}`, abs('adventurers-guild'));
  }
}

/* ---------------- shop catalog (daily): every recipe with icons, effects and materials ---------------- */
async function syncShops(force) {
  const cur = (await get(KEYS.shops))[KEYS.shops];
  if (!force && cur && Date.now() - cur.at < 24 * 3600000) return;
  const items = {};
  try {
    for (const page of NT.SHOP_PAGES) {
      for (const it of NT.parseShop(await getPage(page[1]), page)) items[it.id] = it;
    }
  } catch (e) { console.warn('[NullTools] shop sync failed', e); if (!Object.keys(items).length) return; }
  const icons = Object.assign({ items: {}, monsters: {}, itemIds: {}, ids: {}, invAt: 0 }, (await get(KEYS.icons))[KEYS.icons] || {});
  icons.ids = icons.ids || {};
  for (const it of Object.values(items)) {
    if (it.icon) icons.items[it.name] = abs(it.icon);
    icons.ids[it.name] = it.id;
    for (const n of it.needs) { if (n.icon && !icons.items[n.name]) icons.items[n.name] = abs(n.icon); icons.ids[n.name] = n.matId; }
  }
  await set({ [KEYS.shops]: { at: Date.now(), items }, [KEYS.icons]: icons });
}

/* ---------------- gathering skills & tools (hourly) ---------------- */
async function syncTraining(force) {
  const cur = (await get(KEYS.train))[KEYS.train];
  if (!force && cur && Date.now() - cur.at < 60 * 60000) return;
  try {
    const t = NT.parseTraining(await getPage('training-hall'));
    if (t) { const pts = (await get(KEYS.focusPts))[KEYS.focusPts] || {}; if (t.focus > 0 && t.focusMult) pts[t.focus] = t.focusMult; await set({ [KEYS.train]: t, [KEYS.focusPts]: pts }); }
  }
  catch (e) { console.warn('[NullTools] training sync failed', e); }
}
async function syncBoons(force) {
  const cur = (await get(KEYS.boons))[KEYS.boons];
  if (!force && cur && Date.now() - cur.at < 6 * 3600e3) return;
  try { const b = NT.parseBoons(await getPage('boons')); if (b) await set({ [KEYS.boons]: b }); }
  catch (e) { console.warn('[NullTools] boons sync failed', e); }
}
async function syncGathering(force) {
  const cur = (await get(KEYS.skills))[KEYS.skills];
  if (!force && cur && Date.now() - cur.at < 60 * 60000) return;
  try { const s = NT.parseGathering(await getPage('gathering')); if (s) await set({ [KEYS.skills]: s }); }
  catch (e) { console.warn('[NullTools] gathering sync failed', e); }
}

/* ---------------- alerts ---------------- */
async function notify(id, title, message, url) {
  const cfg = await getCfg();
  chrome.notifications.create(id, {
    type: 'basic', iconUrl: 'icons/icon128.png', title: 'Nullvald – ' + title, message,
    priority: 1, silent: !cfg.sound,
  });
  if (url) {
    const map = (await get('nt_notify_urls'))['nt_notify_urls'] || {};
    map[id] = url;
    const keys = Object.keys(map); if (keys.length > 50) delete map[keys[0]];
    await set({ nt_notify_urls: map });
  }
}
chrome.notifications.onClicked.addListener(async (id) => {
  const map = (await get('nt_notify_urls'))['nt_notify_urls'] || {};
  openGame(map[id] || abs('home'));
  chrome.notifications.clear(id);
});

async function openGame(url) {
  const tabs = await chrome.tabs.query({ url: ['https://www.nullvald.com/*', 'https://nullvald.com/*'] });
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { url, active: true });
    chrome.windows.update(tabs[0].windowId, { focused: true });
  } else chrome.tabs.create({ url });
}

async function checkAlerts() {
  const cfg = await getCfg();
  const data = await get([KEYS.snap, KEYS.alerted, KEYS.bossClaims, KEYS.bossSeen]);
  const snap = data[KEYS.snap];
  if (!snap || !snap.loggedIn) return;
  const alerted = data[KEYS.alerted] || {};
  const claims = data[KEYS.bossClaims] || {};
  const seen = data[KEYS.bossSeen] || {};
  const t = now();
  const fire = async (key, title, msg, url) => {
    if (alerted[key]) return;
    alerted[key] = Date.now();
    if (cfg.alerts) await notify(key, title, msg, url);
  };

  // Bars: "almost full" and custom thresholds
  for (const [key, b] of Object.entries(snap.bars || {})) {
    const p = projectBar(b, t);
    const url = abs(b.href);
    if (cfg.alertBars[key] && p.fullAt && p.fullAt - t <= cfg.alertMinutes * 60) {
      await fire(`full:${key}:${p.fullAt}`, `${b.label} almost full`,
        `${b.label} is full in ${fmtDur(p.fullAt - t)} (${clock(p.fullAt)}). Spend some so it keeps refilling.`, url);
    }
    const th = +cfg.thresholds[key] || 0;
    if (th > 0 && p.cur >= th) {
      // one alert per climb above the threshold (reset when it drops below)
      const k = `th:${key}:${th}`;
      if (!alerted[k]) await fire(k, `${b.label} ${p.cur}/${b.max}`, `${b.label} has reached your alert level (${th}).`, url);
    } else if (th > 0 && alerted[`th:${key}:${th}`]) delete alerted[`th:${key}:${th}`];
  }

  // Bonus focus (sweets) fading at the quarter hour
  if (cfg.focusAlert && snap.bars.focus) {
    const p = projectBar(snap.bars.focus, t);
    const fade = nextQuarterHour(t);
    if (p.over > 0 && fade - t <= 180) {
      await fire(`focusfade:${fade}`, 'Bonus focus fading', `${p.over} focus above your max fades at ${clock(fade)}. Train now!`, abs('training-hall'));
    }
  }

  // Cooldowns clearing
  for (const [label, on] of [['medical', cfg.medicalClearAlert], ['booster', cfg.boosterClearAlert]]) {
    const cd = snap.cds && snap.cds[label];
    if (on && cd && cd.end && cd.end <= t && t - cd.end < 3600) {
      await fire(`cdclear:${label}:${cd.end}`, `${label[0].toUpperCase() + label.slice(1)} cooldown clear`,
        `Your ${label} cooldown has run out.`, abs('inventory'));
    }
  }

  // Bosses
  if (cfg.bossAlerts) {
    for (const b of snap.bosses || []) {
      if (b.end && b.end < t) continue;
      const key = `${b.name}|${b.end}`;
      if (seen[key]) continue;
      seen[key] = { ...b, firstSeen: t };
      const onCd = claims[b.name] && t - claims[b.name] < BOSS_CLAIM_CD;
      const outgrown = snap.level && b.level && snap.level > b.level + 15;
      if (!onCd && !outgrown) {
        await fire(`boss:${key}`, 'Boss awake!',
          `${b.name}${b.region ? ' in ' + b.region : ''}${b.level ? ' (Lv ' + b.level + ')' : ''}` +
          `${b.left != null ? ` – ${b.left} of ${b.total} left` : ''}${b.end ? ', leaves at ' + clock(b.end) : ''}.`, abs(b.href));
      }
    }
    for (const k of Object.keys(seen)) if (seen[k].end && seen[k].end < t - 86400) delete seen[k];
  }

  await missionAlerts(cfg, fire);

  // prune
  const cutoff = Date.now() - 3 * 86400000;
  for (const k of Object.keys(alerted)) if (alerted[k] < cutoff) delete alerted[k];
  await set({ [KEYS.alerted]: alerted, [KEYS.bossSeen]: seen });
}

/* ---------------- toolbar badge ---------------- */
async function updateBadge() {
  const cfg = await getCfg();
  const snap = (await get(KEYS.snap))[KEYS.snap];
  if (!snap || !snap.loggedIn) {
    chrome.action.setBadgeText({ text: snap ? '?' : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#6d6252' });
    chrome.action.setTitle({ title: snap ? 'NullTools – not logged in to Nullvald' : 'NullTools' });
    return;
  }
  const b = snap.bars[cfg.badge];
  if (!b || cfg.badge === 'none') { chrome.action.setBadgeText({ text: '' }); }
  else {
    const p = projectBar(b);
    const full = p.cur >= b.max;
    chrome.action.setBadgeText({ text: String(p.cur > 999 ? Math.floor(p.cur / 1000) + 'k' : p.cur) });
    chrome.action.setBadgeBackgroundColor({ color: full ? '#c0392b' : '#8a6a2a' });
  }
  const lines = Object.values(snap.bars).map((bar) => {
    const p = projectBar(bar);
    return `${bar.label}: ${p.cur}/${bar.max}${p.fullAt ? ` (full ${clock(p.fullAt)})` : ' FULL'}`;
  });
  chrome.action.setTitle({ title: `NullTools – ${snap.name || ''} Lv ${snap.level || '?'}\n${lines.join('\n')}` });
}

/* ---------------- wiring ---------------- */
async function tick() {
  await poll(false);
  await checkAlerts();
  await updateBadge();
  const cfg = await getCfg();
  const d = await get([KEYS.snap, KEYS.lastSync, KEYS.fullImport]);
  if (!d[KEYS.snap]?.loggedIn) return;
  // fight log: full import once, then check for new fights every few minutes
  if (cfg.mods.loot && (!d[KEYS.fullImport] || Date.now() - (d[KEYS.lastSync] || 0) > cfg.pollMinutes * 60000)) await syncFights(false);
  if (cfg.market && cfg.priceSync) await syncPrices(false);
  if (cfg.mods.deeds !== false) await syncDeeds(false);
  if (cfg.mods.missions !== false) await syncGuild(false);
  if (cfg.mods.items !== false) { await syncShops(false); await syncGathering(false); }
  if (cfg.mods.planner !== false) { await syncTraining(false); await syncBoons(false); }
}

/* ---------------- auto-update for the unpacked install ----------------
 * "Load unpacked" serves files straight from disk, so when new files are copied into the folder
 * the manifest on disk shows a new version: reload the extension, then refresh the open game tabs. */
const RUNNING_VERSION = chrome.runtime.getManifest().version;
let lastDevCheck = 0;
async function devCheck() {
  if (chrome.runtime.getManifest().update_url) return;          // packed / store install: Chrome updates it
  if (Date.now() - lastDevCheck < 3000) return;
  lastDevCheck = Date.now();
  try {
    const m = await fetch(chrome.runtime.getURL('manifest.json') + '?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json());
    if (m.version && m.version !== RUNNING_VERSION) {
      await set({ nt_selfupdate: { from: RUNNING_VERSION, to: m.version, at: Date.now() } });
      chrome.runtime.reload();
    }
  } catch (e) { /* mid-copy (half-written manifest) – try again next time */ }
}
setInterval(devCheck, 5000);   // while the service worker is awake
afterSelfUpdate();
async function afterSelfUpdate() {
  const u = (await get('nt_selfupdate')).nt_selfupdate;
  if (!u || u.to !== RUNNING_VERSION || u.done || Date.now() - u.at > 120000) return;
  await set({ nt_selfupdate: { ...u, done: true } });
  const tabs = await chrome.tabs.query({ url: ['https://www.nullvald.com/*', 'https://nullvald.com/*'] }).catch(() => []);
  for (const t of tabs) chrome.tabs.reload(t.id).catch(() => {});
  const pages = await chrome.tabs.query({ url: chrome.runtime.getURL('*') }).catch(() => []);
  for (const t of pages) chrome.tabs.reload(t.id).catch(() => {});
  chrome.notifications?.create('nt-updated', { type: 'basic', iconUrl: 'icons/icon128.png', title: 'NullTools updated', message: `v${u.from} → v${u.to} – game tabs refreshed.`, silent: true });
}

chrome.runtime.onInstalled.addListener(async () => {
  afterSelfUpdate();
  const cfg = (await get(KEYS.cfg))[KEYS.cfg];
  if (!cfg) await set({ [KEYS.cfg]: mergeCfg(null) });
  chrome.alarms.create('tick', { periodInMinutes: 1 });
  poll(true).then(tick);
});
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create('tick', { periodInMinutes: 1 }); tick(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tick') { devCheck(); tick(); } });

chrome.storage.onChanged.addListener((changes) => {
  if (changes[KEYS.snap] || changes[KEYS.cfg]) { updateBadge(); if (changes[KEYS.snap]) checkAlerts(); }
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === 'devcheck') { devCheck(); reply({ ok: true }); return false; }
  (async () => {
    if (msg.type === 'refresh') { await poll(true); await tick(); reply({ ok: true }); }
    else if (msg.type === 'open') { await openGame(abs(msg.path)); reply({ ok: true }); }
    else if (msg.type === 'tierlist') { chrome.tabs.create({ url: chrome.runtime.getURL('tierlist/tierlist.html' + (msg.view ? '#view=' + msg.view : '')) }); reply({ ok: true }); }
    else if (msg.type === 'options') { chrome.runtime.openOptionsPage(); reply({ ok: true }); }
    else if (msg.type === 'syncFights') { await syncFights(!!msg.full); reply({ ok: true }); }
    else if (msg.type === 'syncShops') { await syncShops(true); await syncGathering(true); await syncTraining(true); await syncBoons(true); reply({ ok: true }); }
    else if (msg.type === 'syncGuild') { await syncGuild(true); reply({ ok: true }); }
    else if (msg.type === 'syncDeeds') { await syncDeeds(true); reply({ ok: true }); }
    else if (msg.type === 'storeDeeds') { await storeDeeds(msg.list); reply({ ok: true }); }
    else if (msg.type === 'syncPrices') { await syncPrices(true); reply({ ok: true }); }
    else if (msg.type === 'testNotify') { await notify('test:' + Date.now(), 'Test', 'Notifications from NullTools are working.'); reply({ ok: true }); }
    else reply({ ok: false });
  })();
  return true;
});
