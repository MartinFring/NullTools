/* NullTools – bosses: who is awake, when you can claim each one again, and when the next is likely to wake.
 * Everything comes from pages the player opens anyway and the snapshot NullTools already takes; nothing here loads a page.
 * Wiki (bosses): a boss stays for up to 1 hour, each hunting ground's boss keeps its own schedule, a win means a 4 hour
 * wait for that boss, you see bosses up to 5 levels above you and those more than 15 levels below have been outgrown.
 *
 *   log (nt_bosslog): { wakes: { name: [epoch s, …] }, gone: { name: epoch s }, claims: { name: epoch s } }
 *   note(log, { bosses, kills })  the log with new sightings, or null when there is nothing new to save
 *   predict(wakes, now)           a time window for the next wake, or null when the sightings aren't regular enough
 *   status(pc, now)               every boss within reach: awake, claimAt, window, win, courage, travel */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const KEY = 'nt_bosslog', AWAKE = 3600, CLAIM_WAIT = 4 * 3600, ABOVE = 5, OUTGROWN = 15, KEEP = 60, SAME = 600;
  const LIST = B.REGIONS.map((r) => ({ name: r.boss[0], level: r.boss[1], region: r.name }));
  const known = (name) => LIST.find((b) => B.norm(b.name) === B.norm(name)) || null;
  // what a boss fight costs when its card hasn't been read
  const courageOf = (b, monsters) => monsters?.[b.name]?.courage || (b.region === 'Nullvald Outskirts' ? 6 : 14);

  /* ---------- reading pages ---------- */
  const agoSec = (t) => { let s = 0; for (const m of String(t).matchAll(/(\d+)\s*([dhms])/g)) s += +m[1] * { d: 86400, h: 3600, m: 60, s: 1 }[m[2]]; return s; };
  // Hunting Grounds › Recent boss kills: one line per boss that came, once it is gone
  function parseKills(html, myId, now = NT.now()) {
    const sec = (String(html).match(/Recent boss kills[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/) || [])[1];
    const out = [];
    for (const li of (sec || '').split(/<li\b/).slice(1)) {
      const b = known(NT.stripTags((li.match(/<b>([\s\S]*?)<\/b>/) || [])[1])), age = NT.stripTags((li.match(/<span class="muted small"[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
      if (!b || !/\d+\s*[dhms]/.test(age)) continue;
      out.push({ name: b.name, at: now - agoSec(age), mine: !!myId && new RegExp(`href="[^"]*profile/${String(myId).replace(/\D/g, '')}"`).test(li) });
    }
    return out;
  }
  // Hunting Grounds, while it is awake where you are: its own card, above the list of monsters
  function parseCard(html) {
    const card = (String(html).match(/<div class="[^"]*\bboss-card\b[^"]*">([\s\S]*?)(?:<div class="[^"]*\bmonster-list\b|$)/) || [])[1];
    const h3 = card && (card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1], b = h3 && known(NT.stripTags(h3.split('<span')[0]));
    if (!b) return null;
    const cost = card.match(/<img[^>]*\/courage\.png[^>]*>\s*(\d+)/), win = (card.match(/class="threat[\s\S]*?~?(\d+)%/) || [])[1];
    return { name: b.name, lvl: b.level, ...(cost ? { courage: +cost[1] } : {}), win: win != null ? +win / 100 : null, boss: true };
  }
  // My log: "Slew the boss The Thornmother: +…" with the exact time (UTC) in the title
  function parseOwnKills(html) {
    const out = [];
    for (const li of String(html).split(/<li\b/).slice(1)) {
      const b = known((NT.stripTags(li).match(/Slew the boss (.+?):/) || [])[1] || ''), when = (li.match(/title="(\d{1,2} \w{3} \d{4}, \d{2}:\d{2})"/) || [])[1];
      const at = when ? Date.parse(when.replace(',', '') + ' UTC') / 1000 : NaN;
      if (b && at) out.push({ name: b.name, at });
    }
    return out;
  }

  /* ---------- the log ---------- */
  function note(log, { bosses = [], kills = [] } = {}, now = NT.now()) {
    const n = { wakes: { ...(log?.wakes || {}) }, gone: { ...(log?.gone || {}) }, claims: { ...(log?.claims || {}) } };
    let changed = false;
    for (const s of bosses) {
      const b = known(s.name), wake = (s.end || 0) - AWAKE;
      if (!b || !s.end || s.end < now - 60 || s.end > now + AWAKE + 60) continue;   // the countdown is to the end of its hour
      const list = n.wakes[b.name] || [];
      if (list.some((w) => Math.abs(w - wake) < SAME)) continue;
      n.wakes[b.name] = [...list, wake].sort((x, y) => x - y).slice(-KEEP); changed = true;
    }
    for (const k of kills) {
      const b = known(k.name); if (!b) continue;
      if (k.at > (n.gone[b.name] || 0) + 90) { n.gone[b.name] = k.at; changed = true; }
      // a win sooner than the wait allows is the same claim, read again
      if (k.mine && k.at >= (n.claims[b.name] || 0) + CLAIM_WAIT - SAME) { n.claims[b.name] = k.at; changed = true; }
    }
    return changed ? n : null;
  }

  /* ---------- when is the next one likely? ----------
   * Is there a rhythm? Find the period that the gaps between sightings are multiples of (some appearances are missed), with a
   * spread around it. That alone would find a "rhythm" in anything, so it has to prove itself first: every sighting after the
   * sixth is guessed from the ones before it, and the window only shows when those guesses hit far more often than luck would. */
  const MIN_SEEN = 10, MIN_TESTS = 5, MAX_HALF = 1800, MAX_SKIP = 3, STEP = 300;
  function rhythm(wakes) {
    const gaps = wakes.slice(1).map((w, i) => w - wakes[i]).filter((x) => x > AWAKE / 2);
    if (gaps.length < 5) return null;
    const off = (x, P) => { const k = Math.max(1, Math.round(x / P)); return { k, r: Math.abs(x - k * P) }; };
    const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    let best = null;
    for (let P = 4500; P <= Math.min(86400, Math.max(...gaps) + STEP); P += STEP) {
      const score = gaps.reduce((a, x) => a + Math.min(0.5, off(x, P).r / P), 0) / gaps.length;
      if (!best || score <= best.score + 1e-9) best = { P, score };
    }
    const P = mid(gaps.map((x) => x / off(x, best.P).k));
    const rs = gaps.map((x) => { const o = off(x, P); return o.r / Math.sqrt(o.k); }).sort((a, b) => a - b);
    return { P, half: Math.max(600, 1.3 * rs[Math.floor((rs.length - 1) * 0.85)]) };
  }
  const usable = (r) => !!r && r.half <= MAX_HALF && r.half * 2 <= r.P / 2.5;
  function proven(wakes) {
    let n = 0, hit = 0, luck = 0;
    for (let i = 6; i < wakes.length; i++) {
      const r = rhythm(wakes.slice(0, i)); if (!usable(r)) { continue; }
      const gap = wakes[i] - wakes[i - 1], k = Math.max(1, Math.round(gap / r.P)); if (k > MAX_SKIP) continue;
      const half = r.half * Math.sqrt(k);
      n++; luck += Math.min(1, (2 * half) / r.P); if (Math.abs(gap - k * r.P) <= half) hit++;
    }
    if (n < MIN_TESTS || hit / n < 0.75) return false;
    // the chance of this many hits by luck alone
    const p = luck / n; let tail = 0;
    for (let h = hit; h <= n; h++) { let c = 1; for (let j = 0; j < h; j++) c = c * (n - j) / (j + 1); tail += c * p ** h * (1 - p) ** (n - h); }
    return tail < 0.01;
  }
  function predict(wakes, now = NT.now()) {
    if (!wakes || wakes.length < MIN_SEEN) return null;
    const r = rhythm(wakes); if (!usable(r) || !proven(wakes)) return null;
    const last = wakes[wakes.length - 1];
    for (let k = 1; k <= MAX_SKIP; k++) {
      const half = r.half * Math.sqrt(k), at = last + k * r.P;
      if (at + half > now) return half <= MAX_HALF ? { from: Math.round(at - half), to: Math.round(at + half), n: wakes.length } : null;
    }
    return null;
  }
  // predict() tests itself on every sighting, so keep the answer until there is a new one or the window has passed
  const memo = {};
  function windowFor(name, wakes, now) {
    const id = `${wakes?.length || 0}:${wakes?.[wakes.length - 1] || 0}`, m = memo[name];
    if (m && m.id === id && (!m.p || (m.p.to > now && m.now <= now))) return m.p;
    memo[name] = { id, now, p: predict(wakes, now) };
    return memo[name].p;
  }

  /* ---------- what to show ---------- */
  function travelTo(region, pc) {
    const node = B.NODE[region], here = pc.here?.node;
    if (here === node) return 0;
    const from = here && here !== 'city' ? Object.keys(B.NODE).find((k) => B.NODE[k] === here) : null;
    // between two hunting grounds the map decides; by way of the city is never quicker, so it's the safe guess
    return Math.min(60, (B.travelMin(region, pc) || 0) + (from ? B.travelMin(from, pc) || 0 : 0));
  }
  function status(pc, now = NT.now()) {
    const lvl = pc.snap?.level ?? null, fights = Object.values(pc.fights || {}).filter((f) => f.boss && f.ts);
    if (lvl == null) return [];
    const out = [];
    for (const b of LIST) {
      const seen = (pc.snap.bosses || []).find((x) => B.norm(x.name) === B.norm(b.name) && (!x.end || x.end > now)) || null;
      if (lvl > b.level + OUTGROWN || (b.level > lvl + ABOVE && !seen)) continue;
      const mine = fights.filter((f) => B.norm(f.monster) === B.norm(b.name)).sort((x, y) => y.ts - x.ts), won = mine.find((f) => f.won);
      const a = pc.bossLog?.claims?.[b.name] || 0, f = won ? won.ts / 1000 : 0;
      const claimed = a && f && Math.abs(a - f) < CLAIM_WAIT - SAME ? Math.min(a, f) : Math.max(a, f), claimAt = claimed + CLAIM_WAIT;
      const card = pc.monsters?.[b.name], last = mine.slice(0, 10);
      const win = card?.winFull ?? card?.win ?? (last.length ? last.filter((f) => f.won).length / last.length : null);
      const wakes = pc.bossLog?.wakes?.[b.name] || [];
      out.push({ ...b, awake: seen, claimAt: claimed && claimAt > now ? claimAt : null, win, courage: courageOf(b, pc.monsters), travel: travelTo(b.region, pc),
                 window: seen ? null : windowFor(b.name, wakes, now), seen: wakes.length, node: B.NODE[b.region] });
    }
    return out;
  }

  NT.bosses = { KEY, parseCard, parseKills, parseOwnKills, note, predict, status };
})(typeof self !== 'undefined' ? self : this);
