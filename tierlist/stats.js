/* NullTools – Stats view of the items hub: gold, XP and loot from the stored fight log (nt_fights).
 * Pure helpers live on NT.stats so they can be tested without the page. */
(function (g) {
  const SESSION_GAP = 20 * 60000;   // GUESS: a pause longer than 20 min starts a new hunting session
  const FALLBACK_FIGHT = 60000;     // GUESS: a lone fight counts as 1 min when there's no gap to measure
  const DAY = 86400000;
  const RANGES = [['24h', 'Last 24h', DAY], ['7d', '7 days', 7 * DAY], ['30d', '30 days', 30 * DAY], ['all', 'All time', 0]];

  const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /* Each fight gets a duration: the time since the fight before it, if that was in the same session;
   * otherwise the median in-session gap (a first fight took about as long as a typical one). */
  function timeFights(list) {
    const s = list.filter((f) => f.ts).sort((a, b) => a.ts - b.ts);
    const gaps = [];
    for (let i = 1; i < s.length; i++) { const d = s[i].ts - s[i - 1].ts; if (d > 0 && d <= SESSION_GAP) gaps.push(d); }
    const typical = median(gaps) || FALLBACK_FIGHT;
    let sessions = 0;
    const out = s.map((f, i) => {
      const d = i ? f.ts - s[i - 1].ts : Infinity;
      const inSession = d <= SESSION_GAP;
      if (!inSession) sessions++;
      return { f, dur: inSession ? d : typical };
    });
    return { timed: out, typical, sessions };
  }

  function compute(fights, opts = {}) {
    const { range = '7d', courageOf = () => null, now = Date.now() } = opts;
    // own property only: every object inherits a valueOf(), so a default in the destructuring would never apply
    const valueFn = Object.prototype.hasOwnProperty.call(opts, 'valueOf') ? opts.valueOf : () => 0;
    const span = (RANGES.find((r) => r[0] === range) || RANGES[1])[2];
    const minTs = span ? now - span : 0;
    const all = Object.values(fights || {});
    const list = all.filter((f) => !minTs || (f.ts && f.ts >= minTs));
    // what a drop is worth: priced for a day's worth of it, so a buyer who wants one piece doesn't price them all
    const got = {}, dayN = new Set(list.filter((f) => f.ts).map((f) => dayKey(f.ts))).size || 1, worth = {};
    for (const f of list) for (const it of f.items || []) got[it.name] = (got[it.name] || 0) + it.n;
    const valueOf = (n) => (worth[n] ??= valueFn(n, Math.max(1, Math.round((got[n] || 0) / dayN))) || 0);
    const { timed, typical, sessions } = timeFights(list);
    const durOf = new Map(timed.map((x) => [x.f, x.dur]));
    const blank = () => ({ n: 0, w: 0, gold: 0, xp: 0, loot: 0, ms: 0 });
    const tot = { ...blank(), noTime: 0 }, mons = {}, days = {}, drops = {};
    for (const f of list) {
      const loot = (f.items || []).reduce((a, it) => a + (valueOf(it.name) || 0) * it.n, 0);
      const ms = durOf.get(f) || 0;
      const add = (o) => { o.n++; if (f.won) o.w++; o.gold += f.gold || 0; o.xp += f.xp || 0; o.loot += loot; o.ms += ms; };
      add(tot); if (!f.ts) tot.noTime++;
      const m = (mons[f.monster] ||= { name: f.monster, region: f.region, boss: !!f.boss, drops: {}, ...blank() }); add(m);
      if (f.ts) add(days[dayKey(f.ts)] ||= blank());
      for (const it of f.items || []) {
        m.drops[it.name] = (m.drops[it.name] || 0) + it.n;
        const d = (drops[it.name] ||= { name: it.name, n: 0, from: {} }); d.n += it.n; d.from[f.monster] = (d.from[f.monster] || 0) + it.n;
      }
    }
    const perH = (o) => { const h = o.ms / 3600000; return { goldH: h ? o.gold / h : null, xpH: h ? o.xp / h : null, lootH: h ? o.loot / h : null }; };
    Object.assign(tot, perH(tot));
    const monList = Object.values(mons).map((m) => {
      const c = courageOf(m.name);
      return Object.assign(m, perH(m), { courage: c, goldC: c ? (m.gold + m.loot) / m.n / c : null, xpC: c ? m.xp / m.n / c : null,
        dropList: Object.entries(m.drops).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n, perWin: m.w ? n / m.w : 0, value: valueOf(name) || 0 })) });
    });
    // every calendar day from the first to the last fight in range (empty days count too), at most the last 60
    const keys = Object.keys(days).sort();
    const dayList = [];
    if (keys.length) {
      const [y, mo, d] = keys[0].split('-').map(Number);
      const end = keys[keys.length - 1];
      for (let t = new Date(y, mo - 1, d).getTime(), k = keys[0]; k <= end; t += DAY, k = dayKey(t + 3 * 3600000)) {   // +3h steps over DST changes
        dayList.push({ key: k, ...(days[k] || blank()) });
        if (dayList.length > 400) break;
      }
    }
    const dropList = Object.values(drops).map((x) => ({ ...x, value: valueOf(x.name) || 0 })).sort((a, b) => b.n * b.value - a.n * a.value || b.n - a.n);
    return { tot, mons: monList, days: dayList.slice(-60), drops: dropList, typical, sessions, stored: all.length };
  }

  g.NT = g.NT || {};
  g.NT.stats = { compute, timeFights, dayKey, RANGES, SESSION_GAP, FALLBACK_FIGHT };
})(typeof self !== 'undefined' ? self : this);
