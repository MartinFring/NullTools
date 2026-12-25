/* NullTools – background service worker
 * - keeps the latest game snapshot (sent by open Nullvald tabs, or fetched here when none is open)
 * - shows a number on the toolbar icon
 */
// Chrome runs this as a service worker (importScripts); Firefox runs it as an event page with the same files listed in its manifest
if (typeof importScripts === 'function') importScripts('shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/home.js', 'shared/api.js', 'shared/pricebook.js', 'shared/playercontext.js', 'shared/mymarket.js', 'shared/bosses.js', 'shared/reminder.js');
// toolbar badge / title and window focus are desktop-only extras: never let a missing API (Android) break the rest
const ACTION = chrome.action || chrome.browserAction;
const act = (fn, arg) => { try { const r = ACTION?.[fn]?.(arg); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not available here */ } };
const IS_FIREFOX = !!chrome.runtime.getManifest().browser_specific_settings;
const { KEYS, mergeCfg, parseSnapshot, projectBar, nextQuarterHour, fmtDur, clock, now, abs,
        parseFightLog, parseInventory, parseMarketList, parseMarketView } = self.NT;

const get = (keys) => chrome.storage.local.get(keys);
const set = (obj) => chrome.storage.local.set(obj);

async function getCfg() { return mergeCfg((await get(KEYS.cfg))[KEYS.cfg]); }
// the only writer of the Price book (nt_prices): every List read and View read goes through it
const priceBook = NT.PriceBook(chrome.storage.local);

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
    NT.repairFights(fights);   // gold read as loot before 0.49 ("11.7k g")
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
// one item's market page as a Price Book reading; a page that can't be read is a viewFailed reading (one bad item
// shouldn't stop the rest)
async function readView(id, name) {
  try { return { type: 'view', id, name, view: parseMarketView(await getPage(`market?view=${id}&range=all`)) }; }
  catch (e) { return { type: 'viewFailed', id, name }; }
}
let priceSyncing = false;
async function syncPrices(force) {
  const cfg = await getCfg();
  if (priceSyncing || (!force && (!cfg.market || !cfg.priceSync))) return;
  priceSyncing = true;
  try {
    // the Player context from storage: market settings, Haggler tax, Bank and keep-all for the View reads for deals below
    const data = await get([...NT.playerContext.KEYS, KEYS.marketAt]);
    const pc = NT.playerContext.build(data);
    let prices = pc.prices;
    let inv = pc.inv;
    // 1) Marketplace list – cheapest ask, shop value and buy orders for every listed item (every 30 min)
    let listRead = false;
    if (force || Date.now() - (data[KEYS.marketAt] || 0) > 30 * 60000) {
      listRead = true;
      await setStatus('prices', 'Reading the Marketplace…');
      prices = await priceBook.apply({ type: 'list', full: true, list: parseMarketList(await getPage('market')) });
    }
    // 2) Inventory (every 30 min) so we know what you own
    if (force || !inv || Date.now() - inv.at > 30 * 60000) inv = (await syncInventory()) || inv;
    // 3) 7-day averages for items you own (each refreshed every 6h, at most 10 per run)
    const owned = (inv?.items || []).filter((i) => i.tradable);
    const stale = owned.filter((i) => !NT.viewBackedOff(prices[i.id]) && (!prices[i.id]?.viewAt || Date.now() - prices[i.id].viewAt > 6 * 3600000)).slice(0, 10);
    let n = 0;
    for (const it of stale) {
      await setStatus('prices', `Checking prices… ${++n}/${stale.length} (${it.name})`);
      prices = await priceBook.apply(await readView(it.id, it.name));
    }
    // 4) deals on items you don't own: right after each Marketplace read, check a few item pages so the fair price
    //    behind a deal is real (items in the Bank or on keep-all too: never a flip,
    //    but a cheap offer on them is still a buy deal)
    if (listRead) {
      const cand = NT.viewReadCandidates(prices, pc, owned.map((i) => i.id));
      let k = 0;
      for (const { id, p } of cand) {
        await setStatus('prices', `Looking for deals… ${++k}/${cand.length} (${p.name})`);
        prices = await priceBook.apply(await readView(id, p.name));
      }
    }
    await setStatus('prices', `Prices updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
  } catch (e) {
    await setStatus('prices', 'Price sync failed: ' + e.message);
  } finally { priceSyncing = false; }
}

/* ---------------- My market: tell the player when someone else asks less ----------------
 * One page every 10 minutes at most, reading only. The game's page shows the notice (content/pages/marketalert.js);
 * a desktop notification only when the player turned that on and the browser allowed it. */
const MM = NT.myMarket;
let mmWrites = Promise.resolve();
// one write at a time: the sync, a page the player opened and Dismiss may all come at once
function editMyMarket(fn) {
  const job = mmWrites.then(async () => { const rec = { ...((await get(MM.KEY))[MM.KEY] || {}) }; await set({ [MM.KEY]: { ...rec, ...(await fn(rec)) } }); });
  mmWrites = job.catch(() => {});
  return job;
}
const myMarketPc = async () => NT.playerContext.build(await get(NT.playerContext.KEYS));
// remember only what is still true, so the same offer coming back later is told again
const keepKeys = (old, list) => (old || []).filter((k) => list.some((a) => a.key === k));
let mmSyncing = false;
async function syncMyMarket() {
  const rec = (await get(MM.KEY))[MM.KEY];
  if (mmSyncing || (rec && Date.now() - Math.max(rec.at || 0, rec.tried || 0) < MM.EVERY)) return;
  mmSyncing = true;
  try {
    const listings = MM.parse(await getPage(MM.PATH));
    if (!listings) throw new Error('could not read My market');
    const pc = await myMarketPc();
    let news = [];
    await editMyMarket((r) => {
      const now = { at: Date.now(), listings }, list = MM.alerts(now, pc);
      const seen = keepKeys(r.seen, list), pushed = keepKeys(r.pushed, list);
      if (pc.cfg.marketAlertDesktop && chrome.notifications?.create) {
        news = list.filter((a) => !seen.includes(a.key) && !pushed.includes(a.key));
        pushed.push(...news.map((a) => a.key));
      }
      return { ...now, seen, pushed };
    });
    if (news.length) desktopNotice(news);
  } catch (e) {
    console.warn('[NullTools] My market check failed', e);
    await editMyMarket(() => ({ tried: Date.now() }));   // try again in 10 minutes, not every minute
  } finally { mmSyncing = false; }
}
// the player opened My market: they have seen what it says
async function myMarketRead(listings) {
  const pc = await myMarketPc();
  await editMyMarket(() => { const now = { at: Date.now(), listings }, keys = MM.alerts(now, pc).map((a) => a.key); return { ...now, seen: keys, pushed: keys }; });
  clearDesktopNotice();
}
async function myMarketSeen(keys) {
  await editMyMarket((r) => ({ seen: [...new Set([...(r.seen || []), ...keys])] }));
  clearDesktopNotice();
}
const NOTICE = 'nt-mymarket';
function desktopNotice(list) {
  try {
    const r = chrome.notifications.create(NOTICE, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: MM.title(list),
      message: list.slice(0, 3).map((a) => (list.length > 1 ? a.name + ': ' : '') + MM.text(a)).join('\n') + (list.length > 3 ? `\nand ${list.length - 3} more` : '') });
    r?.catch?.((e) => console.warn('[NullTools] desktop notification', e));
  } catch (e) { console.warn('[NullTools] desktop notification', e); }
}
function clearDesktopNotice() { try { chrome.notifications?.clear?.(NOTICE)?.catch?.(() => {}); } catch (e) { /* not available here */ } }
// the permission is optional, so chrome.notifications may only appear once the player allows it
let noticeWired = false;
function wireNotice() {
  if (noticeWired || !chrome.notifications?.onClicked) return; noticeWired = true;
  chrome.notifications.onClicked.addListener(async (id) => {
    if (id === NOTICE) { clearDesktopNotice(); openGame(abs(MM.PATH)); }
    else if (id.startsWith(REMIND)) { const key = id.slice(REMIND.length), r = (await get(RM.KEY))[RM.KEY]?.[key]; await dropReminder(key); openGame(abs(r?.link || 'home')); }
  });
}
wireNotice();
chrome.permissions?.onAdded?.addListener(wireNotice);

/* ---------------- "Notify me when ready" ----------------
 * A reminder the player asked for with the button (shared/reminder.js). When its time comes the top bar is read once, so it
 * doesn't send anyone to a boss that is already gone. The note in the game is content/pages/reminder.js. */
var RM = NT.reminder, REMIND = 'nt-remind:';
let rmWrites = Promise.resolve();
function editReminders(fn) {
  const job = rmWrites.then(async () => {
    const all = { ...((await get(RM.KEY))[RM.KEY] || {}) }; await fn(all); await set({ [RM.KEY]: all });
    const at = RM.next(all); if (at) chrome.alarms.create('remind', { when: Math.max(Date.now() + 1000, at * 1000) }); else chrome.alarms.clear('remind');
  });
  rmWrites = job.catch((e) => console.warn('[NullTools] reminder', e));
  return job;
}
const canNotify = async () => !!(await chrome.permissions?.contains?.({ permissions: ['notifications'] }).catch(() => false));
function dropReminder(key) {
  try { chrome.notifications?.clear?.(REMIND + key)?.catch?.(() => {}); } catch (e) { /* not available here */ }
  return editReminders((all) => { delete all[key]; });
}
let reminding = false;
async function runReminders() {
  const at = RM.next((await get(RM.KEY))[RM.KEY]);
  if (reminding || !at || at > now()) return;
  reminding = true;
  try {
    if (Date.now() - ((await get(KEYS.snap))[KEYS.snap]?.at || 0) > 30000) await poll(true);
    const snap = (await get(KEYS.snap))[KEYS.snap], tell = [];
    await editReminders((all) => {
      for (const r of Object.values(all)) {
        const d = r.fired ? null : RM.due(r, snap, now());
        if (!d) continue;
        if (d.drop) delete all[r.key];
        else if (d.later) all[r.key] = { ...r, at: d.later };
        else { all[r.key] = { ...r, fired: now(), note: d }; tell.push(all[r.key]); }
      }
    });
    if (tell.length && await canNotify()) for (const r of tell) {
      try { chrome.notifications.create(REMIND + r.key, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: r.note.title, message: r.note.text })?.catch?.((e) => console.warn('[NullTools] desktop notification', e)); }
      catch (e) { console.warn('[NullTools] desktop notification', e); }
    }
  } finally { reminding = false; }
}
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'remind' || a.name === 'tick') runReminders(); });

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
    if (t) { const cal = NT.calFromTraining(t); await set({ [KEYS.train]: t, ...(cal ? { [KEYS.cal]: cal } : {}) }); }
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

async function openGame(url) {
  const tabs = await chrome.tabs.query({ url: ['https://www.nullvald.com/*', 'https://nullvald.com/*'] });
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { url, active: true });
    try { chrome.windows?.update?.(tabs[0].windowId, { focused: true })?.catch?.(() => {}); } catch (e) { /* Android has no window API */ }
  } else chrome.tabs.create({ url });
}

/* ---------------- toolbar badge ---------------- */
async function updateBadge() {
  const cfg = await getCfg();
  const snap = (await get(KEYS.snap))[KEYS.snap];
  if (!snap || !snap.loggedIn) {
    act('setBadgeText', { text: snap ? '?' : '' });
    act('setBadgeBackgroundColor', { color: '#6d6252' });
    act('setTitle', { title: snap ? 'NullTools – not logged in to Nullvald' : 'NullTools' });
    return;
  }
  const b = snap.bars[cfg.badge];
  if (!b || cfg.badge === 'none') { act('setBadgeText', { text: '' }); }
  else {
    const p = projectBar(b);
    const full = p.cur >= b.max;
    act('setBadgeText', { text: String(p.cur > 999 ? Math.floor(p.cur / 1000) + 'k' : p.cur) });
    act('setBadgeBackgroundColor', { color: full ? '#c0392b' : '#8a6a2a' });
  }
  const lines = Object.values(snap.bars).map((bar) => {
    const p = projectBar(bar);
    return `${bar.label}: ${p.cur}/${bar.max}${p.fullAt ? ` (full ${clock(p.fullAt)})` : ' FULL'}`;
  });
  act('setTitle', { title: `NullTools – ${snap.name || ''} Lv ${snap.level || '?'}\n${lines.join('\n')}` });
}

/* ---------------- wiring ---------------- */
async function tick() {
  await poll(false);
  await updateBadge();
  const cfg = await getCfg();
  const d = await get([KEYS.snap, KEYS.lastSync, KEYS.fullImport]);
  if (!d[KEYS.snap]?.loggedIn) return;
  // fight log: full import once, then check for new fights every few minutes
  if (cfg.mods.loot && (!d[KEYS.fullImport] || Date.now() - (d[KEYS.lastSync] || 0) > cfg.pollMinutes * 60000)) await syncFights(false);
  if (cfg.market && cfg.priceSync) await syncPrices(false);
  if (cfg.marketAlert !== false) await syncMyMarket();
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
  if (chrome.runtime.getManifest().update_url || IS_FIREFOX) return;   // packed / store / Firefox install: the browser updates it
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
  // (the window shows the new version in its menu – no desktop notification)
}

chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove(['nt_alerted', 'nt_notify_urls', 'nt_boss_seen', 'nt_boss_claims']));
chrome.runtime.onInstalled.addListener(async () => {
  afterSelfUpdate();
  const cfg = (await get(KEYS.cfg))[KEYS.cfg];
  if (!cfg) await set({ [KEYS.cfg]: mergeCfg(null) });
  chrome.alarms.create('tick', { periodInMinutes: 1 });
  poll(true).then(tick);
});
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create('tick', { periodInMinutes: 1 }); tick(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tick') { devCheck(); tick(); } });

/* Boss sightings (nt_bosslog): the one writer. The snapshot that open game pages and the regular background check already
 * save names the bosses awake above the menu; the content script adds kills from pages the player opened. No extra requests. */
let bossQueue = Promise.resolve();
const noteBosses = (seen) => (bossQueue = bossQueue.then(async () => {
  const k = NT.bosses.KEY, log = NT.bosses.note((await get(k))[k] || null, seen);
  if (log) await set({ [k]: log });
}).catch((e) => console.warn('[NullTools] boss log', e)));

// items seen in the inventory (Library's "New" marks): whoever saved the inventory (this worker, the Bag tab, the
// Inventory page), the list is kept here, one write at a time
let seenQueue = Promise.resolve();
const noteSeenItems = (items) => (seenQueue = seenQueue.then(async () => {
  const r = await get([KEYS.seen, KEYS.shops]);
  const extra = new Set(Object.values(r[KEYS.shops]?.items || {}).map((it) => NT_BESTIARY.norm(it.name)));
  const seen = NT.items.noteSeen(r[KEYS.seen] || null, items, Date.now(), extra);
  if (seen) await set({ [KEYS.seen]: seen });
}).catch((e) => console.warn('[NullTools] seen items', e)));

chrome.storage.onChanged.addListener((changes) => {
  const bosses = changes[KEYS.snap]?.newValue?.bosses; if (bosses?.length) noteBosses({ bosses });
  const invItems = changes[KEYS.inventory]?.newValue?.items; if (invItems?.length) noteSeenItems(invItems);
  if (changes[KEYS.snap] || changes[KEYS.cfg]) updateBadge();
});

// The Items hub and settings open over the game page (content/overlay.js) instead of in a new tab or window: from the
// in-game window, from the popup while a Nullvald tab is in front, or from inside the overlay itself. Anywhere else, or if
// the game tab doesn't answer, they open in a tab as before.
const GAME_RE = /^https:\/\/(www\.)?nullvald\.com\/(?!wiki)/;
async function showBig(page, view, sender) {
  let tabId = sender?.tab && GAME_RE.test(sender.tab.url || '') ? sender.tab.id : null;
  if (tabId == null && !sender?.tab) {
    const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (t && GAME_RE.test(t.url || '')) tabId = t.id;
  }
  if (tabId != null) {
    try { const r = await chrome.tabs.sendMessage(tabId, { type: 'nt-overlay', page, view }); if (r?.ok) return; } catch (e) { /* no content script there */ }
  }
  if (page === 'settings') chrome.runtime.openOptionsPage();
  else chrome.tabs.create({ url: chrome.runtime.getURL('tierlist/tierlist.html' + (view ? '#view=' + view : '')) });
}

/* ---------------- Player API (supporters, wiki: player-api) ----------------
 * The key is read here and nowhere else, and goes only to https://www.nullvald.com/api.php in the Authorization header
 * (never in the address, no cookies, no redirects). Answers are cached (the game rebuilds them once a minute), and
 * NullTools keeps itself well under the game's 20 calls a minute. The key is never logged or sent back to a page. */
let apiCalls = [];
async function apiCall({ section, from, to, force }) {
  const A = self.NT.api;
  if (!A.SECTIONS.includes(section)) return { ok: false, error: 'no_such_section' };
  const D = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !D.test(from)) || (to && !D.test(to))) return { ok: false, error: 'bad_range' };
  const key = (await get(A.KEY))[A.KEY];
  if (!A.validKey(key)) return { ok: false, error: 'no_key' };
  const ck = [section, from || '', to || ''].join('|');
  const cache = (await get(A.CACHE))[A.CACHE] || {};
  const hit = cache[ck];
  if (hit && Date.now() - hit.at < (force ? 60e3 : 15 * 60e3)) return { ok: true, data: hit.data, at: hit.at, cached: true };
  apiCalls = apiCalls.filter((t) => Date.now() - t < 60e3);
  if (apiCalls.length >= 10) return hit ? { ok: true, data: hit.data, at: hit.at, cached: true } : { ok: false, error: 'too_many_calls' };
  apiCalls.push(Date.now());
  const q = new URLSearchParams({ section });
  if (from) q.set('from', from);
  if (to) q.set('to', to);
  let r, data;
  try {
    r = await fetch(A.URL + '?' + q, { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' });
  } catch (e) { return { ok: false, error: 'offline' }; }
  try { data = await r.json(); } catch (e) { return { ok: false, error: r.ok ? 'bad_answer' : 'http_' + r.status }; }
  const err = data && typeof data === 'object' && typeof data.error === 'string' ? data.error : (!r.ok ? 'http_' + r.status : null);
  if (err) return { ok: false, error: err, message: typeof data?.message === 'string' ? data.message.slice(0, 300) : '' };
  const at = Date.now();
  cache[ck] = { at, data };
  const keys = Object.keys(cache).sort((a, b) => cache[b].at - cache[a].at);
  for (const k of keys.slice(24)) delete cache[k];   // a small cache: the last 24 answers
  await set({ [A.CACHE]: cache });
  return { ok: true, data, at };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // asked for right away: only then does the browser still count it as the player's click
  if (msg?.type === 'remind' && msg.ask && sender.id === chrome.runtime.id) { try { chrome.permissions?.request?.({ permissions: ['notifications'] })?.catch?.(() => {}); } catch (e) { /* asked in Settings instead */ } }
  if (msg?.type === 'devcheck') { devCheck(); reply({ ok: true }); return false; }
  (async () => {
    if (msg.type === 'refresh') { await poll(true); await tick(); reply({ ok: true }); }
    else if (msg.type === 'open') { await openGame(abs(msg.path)); reply({ ok: true }); }
    else if (msg.type === 'tierlist') { await showBig('hub', msg.view, sender); reply({ ok: true }); }
    else if (msg.type === 'options') { await showBig('settings', null, sender); reply({ ok: true }); }
    else if (msg.type === 'syncFights') { await syncFights(!!msg.full); reply({ ok: true }); }
    else if (msg.type === 'syncShops') { await syncShops(true); await syncGathering(true); await syncTraining(true); await syncBoons(true); reply({ ok: true }); }
    else if (msg.type === 'syncGuild') { await syncGuild(true); reply({ ok: true }); }
    else if (msg.type === 'syncDeeds') { await syncDeeds(true); reply({ ok: true }); }
    else if (msg.type === 'storeDeeds') { await storeDeeds(msg.list); reply({ ok: true }); }
    else if (msg.type === 'syncPrices') { await syncPrices(true); reply({ ok: true }); }
    // what the Marketplace page the player is on shows (PriceBook.pageReading): a List read or a View read, queued with the sync's own
    else if (msg.type === 'priceReading') { const t = msg.reading?.type; if (sender.id === chrome.runtime.id && (t === 'list' || t === 'view')) await priceBook.apply(msg.reading); reply({ ok: true }); }
    else if (msg.type === 'myMarketRead') { if (sender.id === chrome.runtime.id && Array.isArray(msg.listings)) await myMarketRead(msg.listings); reply({ ok: true }); }
    else if (msg.type === 'myMarketSeen') { if (sender.id === chrome.runtime.id && Array.isArray(msg.keys)) await myMarketSeen(msg.keys); reply({ ok: true }); }
    else if (msg.type === 'bossKills') { if (sender.id === chrome.runtime.id && Array.isArray(msg.kills)) await noteBosses({ kills: msg.kills }); reply({ ok: true }); }
    else if (msg.type === 'remind') { const r = sender.id === chrome.runtime.id ? RM.clean(msg.reminder) : null; if (r) await editReminders((all) => { all[r.key] = r; }); reply({ ok: !!r }); }
    else if (msg.type === 'remindOff') { if (sender.id === chrome.runtime.id) await dropReminder(String(msg.key)); reply({ ok: true }); }
    else if (msg.type === 'canNotify') reply({ ok: await canNotify() });
    else if (msg.type === 'api') { reply(sender.id === chrome.runtime.id ? await apiCall(msg) : { ok: false }); }
    else if (msg.type === 'apiForget') { await set({ [self.NT.api.CACHE]: {} }); reply({ ok: true }); }
    else reply({ ok: false });
  })();
  return true;
});
