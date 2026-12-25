/* NullTools – Planner: "what's the best next thing to do?"
 * Combines your level, bars, gold, inventory, fight log, monster cards, gathering skills & tools,
 * guild missions, shop recipes and tracked recipes into ranked recommendations. Deeds have their own tab.
 * Wiki facts used: courage is spent by both hunting and gathering; stats only grow by training;
 * newcomer protection and free repairs end at level 10; carried gold can be taken (bank it);
 * tool tiers open zones 1/10 (Worn), 20/30, 40/50, 60/70, 80/90; bonus finds sell for 3× the main material;
 * a boss is outgrown 15 levels above it. */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const norm = B.norm;

  // wiki/gathering: merchant price per zone (main / bonus) – fallback when no market price is known
  const ZONE_MERCHANT = { 1: [6, 18], 10: [32, 96], 20: [134, 420], 30: [260, 800], 40: [380, 1140], 50: [560, 1700], 60: [780, 2400], 70: [1000, 3000], 80: [1240, 3800], 90: [1620, 4800] };
  const TOOL_TIER = { Worn: 0, "Journeyman's": 1, "Artisan's": 2, "Master's": 3, "Grandmaster's": 4 };
  const toolTierOf = (toolName) => { const w = String(toolName || '').split(' ')[0]; return TOOL_TIER[w] ?? 0; };
  // highest zone level a tool tier opens: Worn 10, Journeyman 30, …
  const toolMaxZone = (tier) => (tier === 0 ? 10 : tier * 20 + 10);
  const BOSS_OUTGROWN = 15;

  /* ---------- hunting: expected value per courage for every monster you've seen ---------- */
  // A monster card's win chance is close to the real odds, but it is for your health right now. Keep the last one read at
  // (nearly) full health beside it: that is what you can beat. hp: health share when the card was read, null = unknown.
  // hurt: only ever read while hurt, so the real chance is higher than the card says.
  function monsterCard(old, card, { hp = null, at = Date.now() } = {}) {
    const m = { ...old, ...card, win: card.win ?? old?.win };   // a card we couldn't read the chance from keeps the last one
    if (card.win != null && ((hp != null && hp >= 0.9) || (old?.winFull != null && card.win > old.winFull))) { m.winFull = card.win; m.winFullAt = at; }
    m.hurt = m.winFull == null && (hp != null ? hp < 0.9 : !!old?.hurt);
    return m;
  }
  /* Your win chance now. The card at full health leads, and the fights since it was read adjust it (it counts as 10 fights).
   * Without one: your last 20 fights, then the card, then whatever fights there are. All-time numbers would keep old
   * losses against a monster you have long outgrown. list: fights against it, newest first */
  function winNow(m, list) {
    if (m.winFull != null) {
      const since = list.filter((f) => (f.ts || 0) > (m.winFullAt || 0)), w = since.filter((f) => f.won).length;
      return (10 * m.winFull + w) / (10 + since.length);
    }
    const last = list.slice(0, 20), share = last.length ? last.filter((f) => f.won).length / last.length : null;
    return last.length >= 5 ? share : m.win ?? share;
  }
  const newestFirst = (list) => list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  // the same chance for one monster, for whoever has the stored cards and fight log (missions, deeds). null = nothing known
  const winOf = (name, monsters, fights) => winNow(monsters?.[name] || {}, newestFirst(Object.values(fights || {}).filter((f) => f.monster === name && !f.boss))) ?? null;
  // the caller's price lookup. Own property only: every object inherits a valueOf(), so a default would never apply
  const valueFn = (o) => (Object.prototype.hasOwnProperty.call(o, 'valueOf') ? o.valueOf : () => 0);
  // how many times a full courage bar pays for something that costs `cost`
  const perBar = (input, cost) => Math.max(1, Math.floor((input.snap?.bars?.courage?.max || 50) / Math.max(1, cost)));

  function huntTable(input) {
    const { fights = {}, monsters = {}, level } = input, valueOf = valueFn(input);
    const hist = {};
    for (const f of Object.values(fights)) {
      if (f.boss) continue;
      const h = (hist[f.monster] ||= { n: 0, won: 0, list: [], drops: {} });
      h.n++; h.list.push(f); if (f.won) h.won++;
      for (const it of f.items || []) { h.drops[it.name] = (h.drops[it.name] || 0) + it.n; }
    }
    const rows = [];
    const names = new Set([...Object.keys(monsters), ...Object.keys(hist)]);
    for (const name of names) {
      const m = monsters[name] || {};
      if (m.boss) continue;                           // bosses have their own advice (shared/bosses.js)
      const h = hist[name];
      const bm = B.findMonster(name);
      const courage = m.courage || null;
      if (!courage) continue;                         // need the card (Hunting Grounds) to know the courage cost
      const list = h ? newestFirst(h.list) : [];
      const win = winNow(m, list);
      if (win == null) continue;
      // what a win pays: your last 20 wins, else the middle of the card's range
      const wins = list.filter((f) => f.won).slice(0, 20), useHist = wins.length >= 5, avg = (k) => wins.reduce((a, f) => a + (f[k] || 0), 0) / wins.length;
      const goldFight = win * (useHist ? avg('gold') : ((m.gMin || 0) + (m.gMax || 0)) / 2);
      const xpFight = win * (useHist ? avg('xp') : m.xp || 0);
      // drops per fight: what a win gives times your win chance now. What they sell for: a full courage bar of them at a time
      const bar = perBar(input, courage);
      const drops = h?.won ? Object.entries(h.drops).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: k, n: v, per: win * v / h.won })) : [];
      const lootFight = drops.reduce((a, d) => a + d.per * (valueOf(d.name, Math.max(1, Math.round(d.per * bar))) || 0), 0);
      rows.push({
        name, level: m.lvl || bm?.level || null, region: bm?.region || m.region || '', courage, win, n: h?.n || 0, useHist,
        goldFight, lootFight, xpFight,
        gpc: goldFight / courage, tpc: (goldFight + lootFight) / courage, xpc: xpFight / courage,   // gpc = gold only, like the Hunting Grounds page
        drops,
        hurt: !!m.hurt && list.length < 5,             // the chance is a card read while hurt: at full health it is higher
        risky: win < 0.6, mission: !!m.mission,
        gap: m.lvl && level ? m.lvl - level : null,
      });
    }
    rows.sort((a, b) => b.gpc - a.gpc);
    return rows;
  }

  /* ---------- gathering: value per courage for every spot you can reach ---------- */
  function gatherTable(input) {
    const { skills = {}, tn = {} } = input, valueOf = valueFn(input);
    const bonus0 = bonusChance(input.boons?.ranks);
    const spots = {};
    for (const gi of Object.values(B.GATHER)) {
      const k = gi.spot + '|' + gi.skill;
      const s = (spots[k] ||= { spot: gi.spot, region: gi.region, skill: gi.skill, level: gi.level, courage: gi.courage });
      if (gi.bonus) s.bonus = gi.material; else s.main = gi.material;
    }
    const out = [];
    for (const s of Object.values(spots)) {
      const sk = skills[s.skill];
      const lv = sk?.level ?? null;
      const tier = toolTierOf(sk?.tool);
      const fb = ZONE_MERCHANT[s.level] || [0, 0];
      const bar = perBar(input, s.courage);   // priced for what a full courage bar brings home
      // your guild's land in this ground: +2% bonus material chance per territory (wiki/territories)
      const terrP = NT.terr ? NT.terr.bonusAdd(input.terr, s.region) : 0, bonusP = bonus0 + terrP;
      const mainV = valueOf(s.main, 2 * bar) || fb[0];
      const bonusV = valueOf(s.bonus, Math.max(1, Math.round(bonusP * bar))) || fb[1];
      const skillOk = lv != null && lv >= s.level;
      const toolOk = s.level <= toolMaxZone(tier);
      // wiki (Gathering, 19 Dec 2026): each gather gives 1–3 of the main material (2 on average) and a 25% chance of one
      // bonus material, +0.5% per Luck rank. (Until 0.49 this counted one main material and no bonus: far too low.)
      const perGather = 2 * mainV + bonusP * bonusV;
      out.push({ ...s, skillLevel: lv, mainV: Math.round(mainV), bonusV: Math.round(bonusV), perGather, bonusP, terrP, vpc: perGather / s.courage, open: skillOk && toolOk, skillOk, toolOk,
                 levelsTo: lv != null ? Math.max(0, s.level - lv) : null,
                 tracked: (tn[s.main] || 0) + (tn[s.bonus] || 0) > 0, needFor: [s.main, s.bonus].filter((x) => tn[x]) });
    }
    return out.sort((a, b) => b.vpc - a.vpc);
  }

  /* ---------- training: the "focus jump" ----------
   * Wiki (Training Hall / meters / consumables): a session costs 5 energy and 2–3 focus; focus multiplies the gain
   * (0 ×1.00 · 100 ×1.35 · 250 ×1.63 · 500 ×1.90 · 1,000 ×2.20 · 2,000 ×2.52 · 3,000 ×2.72). Sweets push focus above
   * max but the excess fades at the next quarter hour, so you eat them right before training. Tonics stack energy up
   * to 1,000 and that never fades. Sweets and tonics share the 24 h booster cooldown.
   * Same idea as a happy jump in Torn: save a big pile of energy, push focus high, train it all at once.
   * Gains are counted in "sessions' worth" at ×1.00 – the game doesn't publish the stat formula. */
  const focusMult = NT.focusMult;
  const FOCUS_PER_SESSION = 2.5;
  // the player's own focus per session (NT.focusPerSession: Player API, the Training Hall's estimate, or 2.5). Set by
  // plan(), jumpPlanner() and the Train Planner from the Player context (pc.fps), used by every training sum below.
  // fpsAfter: the Training Hall's estimate showed a session counts its focus after paying for it
  let fpsNow = FOCUS_PER_SESSION, fpsAfter = false, fpsSrc = null;
  const setFps = (x) => { const v = +(x?.per ?? x); fpsNow = v >= 1 && v <= 5 ? v : FOCUS_PER_SESSION; fpsAfter = !!x?.after && fpsNow === v; fpsSrc = fpsNow === v ? x?.src || null : null; return fpsNow; };
  const fpsInfo = () => ({ per: fpsNow, src: fpsSrc });
  // wiki: Training Hall programmes
  const PROGRAMMES = [['Basic Drills', 1, 0], ['Weighted Drills', 1.25, 2500], ['Sparring Bouts', 1.6, 25e3], ['Combat Forms', 2.1, 90e3], ["Veteran's Regimen", 2.8, 200e3],
    ['Battlefield Conditioning', 3.5, 350e3], ['Master-at-Arms Tutelage', 4.3, 600e3], ['Iron Rig Training', 5.2, 900e3], ['Endurance Trials', 6.2, 1.2e6],
    ["Champion's Regimen", 7.3, 1.5e6], ['Legendary Techniques', 8.5, 2e6], ['Mythic Mastery', 10, 2.5e6]];
  /* Training calculator: session by session.
   * in: { energy, focus, perSession (focus used), prog, discipline (rank 0–10), base (stat per session at ×1, optional) }
   * Without `base` the result is in "sessions' worth" (gain of one session at ×1.00 focus, before programme).
   * With `base`, rows hold each session's gain and the total is rounded up once, like the game's own estimate
   * (checked on the live page in 0.57.1; the wiki's 26 Oct update log says per session, the live game disagrees). */
  function calcTraining({ energy = 0, focus = 0, perSession = fpsNow, prog = 1, discipline = 0, base = null }) {
    const n = Math.floor(Math.max(0, energy) / 5), k = prog * (1 + 0.005 * Math.min(10, Math.max(0, discipline)));
    const rows = []; let f = focus, units = 0, stats = 0;
    for (let i = 0; i < n; i++) {
      if (fpsAfter) f = Math.max(0, f - perSession);
      const m = focusMult(f), u = m * k;
      const st = base ? base * u : null;
      units += u; if (st != null) stats += st;
      rows.push({ i: i + 1, focus: f, mult: m, units: u, stats: st });
      if (!fpsAfter) f = Math.max(0, f - perSession);
    }
    return { n, rows, units, stats: base ? Math.ceil(stats - 1e-6) : null, endFocus: f, avgMult: n ? rows.reduce((a, r) => a + r.mult, 0) / n : 0, k };
  }
  /* A Train max, and with a Dawnbreak Elixir a second one straight after: the Elixir fills energy to your natural max
   * but keeps focus above max (seen in game, 5 Dec 2026). The happy jump planner counts that second round when you own
   * an Elixir, so the calculator must too, or the two disagree on which kit trains more (20 Dec 2026). */
  function calcJump(args, { energy, focus, emax, fmax, elixir = false }) {
    const R = calcTraining({ ...args, energy, focus });
    const X = elixir ? calcTraining({ ...args, energy: emax, focus: Math.max(fmax, R.endFocus) }) : null;
    return { R, X, units: R.units + (X ? X.units : 0), stats: R.stats == null ? null : R.stats + (X ? X.stats : 0), n: R.n + (X ? X.n : 0) };
  }
  function trainGain(energy, focus) {   // sum of multipliers over every session, focus draining as you go
    const n = Math.floor(Math.max(0, energy) / 5); let g = 0, f = focus;
    for (let i = 0; i < n; i++) { if (fpsAfter) f = Math.max(0, f - fpsNow); g += focusMult(f); if (!fpsAfter) f = Math.max(0, f - fpsNow); }
    return { n, g };
  }
  // cheapest mix of sweets that adds at least `need` focus within the booster-cooldown room (in 30-min units)
  function cheapestSweets(items, need, units) {
    const STEP = 25, N = Math.ceil(need / STEP), INF = 1e15;
    if (N <= 0) return { cost: 0, picks: [] };
    let dp = Array.from({ length: units + 1 }, () => new Float64Array(N + 1).fill(INF)); dp[0][0] = 0;
    const layers = [];
    for (const it of items) {
      const nd = dp.map((row) => Float64Array.from(row)), pick = dp.map(() => new Int16Array(N + 1));
      const fs = Math.max(1, Math.round(it.focus / STEP));
      for (let u = 0; u <= units; u++) for (let f = 0; f <= N; f++) {
        if (dp[u][f] >= INF) continue;
        for (let k = 1; k <= it.max; k++) {
          const uu = u + k * it.units; if (uu > units) break;
          const ff = Math.min(N, f + k * fs), c = dp[u][f] + k * it.cost;
          if (c < nd[uu][ff] - 1e-9) { nd[uu][ff] = c; pick[uu][ff] = k; }
          if (f + k * fs >= N) break;   // already there – more of the same only costs more
        }
      }
      layers.push({ it, fs, pick, prev: dp, cur: nd }); dp = nd;
    }
    let best = INF, u = -1;
    for (let x = 0; x <= units; x++) if (dp[x][N] < best - 1e-9) { best = dp[x][N]; u = x; }
    if (u < 0) return null;
    const picks = []; let f = N;
    for (let i = layers.length - 1; i >= 0; i--) {
      const L = layers[i], k = L.pick[u][f];
      if (!k || L.cur[u][f] >= L.prev[u][f] - 1e-9 && L.prev[u][f] < INF && L.cur[u][f] === L.prev[u][f]) continue;
      const pu = u - k * L.it.units; let pf = -1;
      for (let x = 0; x <= N; x++) if (L.prev[pu][x] < INF && Math.min(N, x + k * L.fs) === f && Math.abs(L.prev[pu][x] + k * L.it.cost - L.cur[u][f]) < 1e-6) { pf = x; break; }
      if (pf < 0) return null;
      picks.push({ ...L.it, n: k }); u = pu; f = pf;
    }
    return { cost: best, picks: picks.reverse() };
  }

  /* ---------- happy jump planner ----------
   * One full booster cooldown (24 h = 49 half-hour items: the game lets you use one more while it's at 24 h) spent at once: tonics (2 h each) stack energy, sweets
   * (30 min each) push focus, then Train max before the next quarter hour. Taking them back to back means no time
   * above max energy, so no regen is lost. Searches every tonic count × sweet mix for the lowest gold per extra stat
   * against a normal day's training (full energy bar at full focus). Re-runs whenever your bars, programme, prices or
   * the shops change – so it grows with you. */
  const SLOT = 30, SLOTS = 48, OWN_EPS = 0.01;
  // Iron stomach: each booster adds 3% less cooldown per rank, so more fit under the 24 h cap. In half-hour slots of
  // a plain sweet: you can keep using items while the timer is at or under 24 h (seen in game on 5 Dec 2026: 49
  // Honey Cakes from an empty cooldown), and the last one may push past.
  const slotsFor = (iron = 0) => { const f = 1 - 0.03 * Math.min(10, Math.max(0, iron)); return Math.min(100, Math.floor(1440 / (SLOT * f) + 1e-9) + 1); };
  const tolOf = (r) => { const t = (r.stats || []).join(' ').match(/\+\s*([\d,]+)\s*tolerance/i); return t ? +t[1].replace(/,/g, '') : 0; };
  // bounded "knapsack" over cooldown slots: cheapest way to reach ≥ value steps with each slot count
  function mixDP(items, units, N, key, step) {
    const INF = 1e15;
    let dp = Array.from({ length: units + 1 }, () => new Float64Array(N + 1).fill(INF)); dp[0][0] = 0;
    const layers = [];
    for (const it of items) {
      const nd = dp.map((row) => Float64Array.from(row)), pick = dp.map(() => new Int16Array(N + 1)), fs = Math.max(1, Math.round(it[key] / step));
      for (let u = 0; u <= units; u++) for (let f = 0; f <= N; f++) {
        if (dp[u][f] >= INF) continue;
        for (let k = 1; k <= it.max; k++) {
          const uu = u + k * it.units; if (uu > units) break;
          const ff = Math.min(N, f + k * fs), c = dp[u][f] + k * it.cost;
          if (c < nd[uu][ff] - 1e-9) { nd[uu][ff] = c; pick[uu][ff] = k; }
          if (f + k * fs >= N) break;
        }
      }
      layers.push({ it, fs, pick, prev: dp, cur: nd }); dp = nd;
    }
    return { dp, layers, N, INF };
  }
  function mixPicks(M, u, f) {
    const picks = [];
    for (let i = M.layers.length - 1; i >= 0; i--) {
      const L = M.layers[i], k = L.pick[u][f];
      if (!k) continue;
      const pu = u - k * L.it.units; let pf = -1;
      for (let x = 0; x <= M.N; x++) if (L.prev[pu][x] < M.INF && Math.min(M.N, x + k * L.fs) === f && Math.abs(L.prev[pu][x] + k * L.it.cost - L.cur[u][f]) < 1e-6) { pf = x; break; }
      if (pf < 0) return null;
      picks.push({ ...L.it, n: k }); u = pu; f = pf;
    }
    // merge "owned" and "bought" copies of the same item
    return picks.reverse().reduce((a, p) => { const x = a.find((y) => y.name === p.name); if (x) { x.n += p.n; x.ownN += p.owned ? p.n : 0; } else a.push({ ...p, ownN: p.owned ? p.n : 0 }); return a; }, []);
  }

  // a normal day's training: all the energy a day gives back (480 when the refill rate is unknown), a full bar at a time at full focus
  const dayGain = (Emax, Fmax, energyDay) => trainGain(Emax, Fmax).g * ((energyDay || 480) / Emax);
  // boosters stop at this much tolerance: 5,760, +5% per rank of the Constitution Boon (wiki: boons)
  const tolLimit = (ranks) => Math.round(5760 * (1 + 0.05 * Math.min(10, Math.max(0, ranks?.constitution || 0))));

  /* Gold per point of tolerance: the Temple's Rite of Cleansing for a full bar at your level (free below level 10;
   * wiki: Temple, 25 Dec 2026), shared over the bar's 5,760 points (+5% per Constitution rank, same price). */
  const CLEANSE = [[10, 63400], [20, 205700], [30, 368200], [40, 571000], [50, 767100], [60, 1.06e6], [70, 1.24e6], [80, 1.5e6], [90, 1.84e6], [100, 2.1e6]];
  function tolPointGold(level, constitution = 0) {
    if (level == null || level < 10) return 0;
    let full = CLEANSE[CLEANSE.length - 1][1];
    for (let i = 0; i < CLEANSE.length - 1; i++) { const [a, pa] = CLEANSE[i], [b, pb] = CLEANSE[i + 1]; if (level <= b) { full = pa + (pb - pa) * (Math.max(a, level) - a) / (b - a); break; } }
    return full / (5760 * (1 + 0.05 * Math.min(10, Math.max(0, constitution || 0))));
  }

  /* modes for the kit presets (19 Dec 2026: "Starter, Mid and Late gave the same kit"):
   *   sunk     – boosters you already own cost nothing (they're paid for), so the kit uses them first
   *   shopOnly – leave out boosters that need materials, unless you already own some
   *   budget   – only kits whose shopping fits your gold (carried + Bank)
   *   from     – { energy, focus } to start the jump from (25 Dec 2026: the Train Planner's "Bars now"); full bars when left out
   *   elixir   – count a Dawnbreak Elixir even if you don't own one yet (the kits always do: one Guild day gets it) */
  function jumpPlanner(input, { have = {}, gold = null, en, fo, sunk = false, shopOnly = false, budget = false, marketMats = false, from = null, elixir: withElixir = false }) {
    if (!en || !input.recipes?.length) return null;
    if (input.fps) setFps(input.fps);
    const Emax = en.max || 100, Fmax = fo?.max || 100;
    const E0 = Math.max(0, Math.round(from?.energy ?? Emax)), F0 = Math.max(0, Math.round(from?.focus ?? Fmax));
    const boons = input.boons?.ranks || {}, iron = boons.ironstomach || 0, disc = boons.discipline || 0;
    const SL = slotsFor(iron);
    const valueOf = input.valueOf || (() => 0);
    const effOf = (r) => String(r.effect || NT.items.shortEffect(r));
    const mats = (r) => (r.needs || []).filter((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name));
    // materials at their market price when real trades back it, else what merchants pay (25 Dec 2026)
    const matEach = (n) => (input.matPrice ? input.matPrice(n).each : valueOf(n) || 0);
    // tolerance has a price: the Temple's cleanse for your level, per point of your bar (Settings: on by default)
    const tolGold = input.cfg?.tolCost === false ? 0 : tolPointGold(input.snap?.level ?? input.level, boons.constitution);
    const priced = (r) => ({ gold: NT.items.goldOf(r.price), matV: mats(r).reduce((a, n) => a + matEach(n.name) * n.qty, 0) + tolOf(r) * tolGold });
    // Budget only buys materials you can really buy: every one has real market trades
    const buyable = (r) => mats(r).every((n) => input.matPrice?.(n.name)?.real);
    const reach = (r) => NT.items.reachOf(r, { skills: input.skills, level: input.snap?.level ?? null }).ok;
    const sweets = [], tonics = [];
    for (const r of input.recipes) {
      if (r.locked === 'never') continue;
      const e = effOf(r), cd = NT.items.cooldownMin(r.stats), p = priced(r);
      if (p.gold == null || !reach(r)) continue;
      if (shopOnly && mats(r).length && !(have[r.name] > 0)) continue;
      if (marketMats && mats(r).length && !(have[r.name] > 0) && !buyable(r)) continue;
      let m;
      const base = { name: r.name, r, cost: p.gold + p.matV, gold: p.gold, tol: tolOf(r), tolG: tolOf(r) * tolGold, own: have[r.name] || 0 };
      if ((m = e.match(/\+\s*([\d,]+)\s*focus/i))) sweets.push({ ...base, kind: 'sweet', focus: +m[1].replace(/,/g, ''), units: Math.max(1, Math.round((cd || 30) / SLOT)), max: SL });
      else if ((m = e.match(/\+\s*([\d,]+)\s*energy/i))) tonics.push({ ...base, kind: 'tonic', energy: +m[1].replace(/,/g, ''), units: Math.max(1, Math.round((cd || 120) / SLOT)), max: SL });
    }
    if (!sweets.length) return null;
    // owned copies: nothing to buy, but they count at their replacement cost so owning a few doesn't skew the choice
    // (sunk: owned copies are free; shopOnly: a booster that needs materials is only used as far as you own it)
    const withOwned = (list) => list.flatMap((x) => {
      const buy = shopOnly && mats(x.r).length ? [] : [x];
      // a hair cheaper than buying, so the planner takes the ones you own first on a tie (until 0.56 it could pick
      // 4 bought Honey Cakes over 1 owned + 3 bought, and "Kit costs" then counted the one you have)
      // (an owned booster still adds tolerance, so with sunk it costs that and nothing else)
      return x.own ? [{ ...x, gold: 0, cost: sunk ? x.tolG : Math.max(0, x.cost - OWN_EPS), max: x.own, owned: true }, ...buy] : buy;
    });
    // focus you could add (25-steps, up to 5,000 over your max) and energy (25-steps, up to the 1,000 cap)
    /* 25 Dec 2026 (audit against a brute-force search): the focus range covers everything a full cooldown of the
     * strongest sweet can add (it stopped at +5,000, so 49 Starfall Sugarwork scored like 17 and the kit filled up
     * with Honey Cakes); energy reaches the 1,000 cap itself (it stopped up to 24 short); and the steps are the
     * boosters' common divisor, so an amount that isn't a multiple of 25 is counted as it is. */
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const stepOf = (list, key) => { const g = list.reduce((a, x) => gcd(a, Math.round(x[key]) || 0), 0) || 25; return g >= 5 ? g : 25; };
    const SF = stepOf(sweets, 'focus'), SE = tonics.length ? stepOf(tonics, 'energy') : 25, STEP = SF;
    const NS = Math.ceil(Math.max(...sweets.map((x) => x.focus / x.units)) * SL / SF), NE = Math.max(0, Math.ceil((Math.max(1000, E0) - E0) / SE));
    const SD = mixDP(withOwned(sweets), SL, NS, 'focus', SF);
    const TD = tonics.length ? mixDP(withOwned(tonics), SL, NE, 'energy', SE) : null;
    // cheapest sweets for f focus within L slots (and which slot count gives it)
    const spm = [], spu = [];
    for (let L = 0; L <= SL; L++) {
      spm[L] = new Float64Array(NS + 1); spu[L] = new Int16Array(NS + 1);
      for (let f = 0; f <= NS; f++) { const c = SD.dp[L][f], prev = L ? spm[L - 1][f] : SD.INF; if (c < prev) { spm[L][f] = c; spu[L][f] = L; } else { spm[L][f] = prev; spu[L][f] = L ? spu[L - 1][f] : 0; } }
    }
    // Dawnbreak Elixir: refills energy to max but keeps focus that is above max (seen in game, 5 Dec 2026). So if you
    // own one, drink it straight after Train max and train again in the same quarter hour, at whatever focus is left.
    // That makes sweets worth twice as much, and it's part of every kit (and of the normal day it's compared with).
    // (the kit presets always count one, 25 Dec 2026: ansjo wants it in every kit; a full day of Guild missions gives it)
    const elx = withElixir || (have['Dawnbreak Elixir'] || 0) > 0;
    const endF = (E, F) => Math.max(0, F - Math.floor(E / 5) * fpsNow);
    const jg = (E, F) => trainGain(E, F).g + (elx ? trainGain(Emax, Math.max(Fmax, endF(E, F))).g : 0);
    const base = jg(E0, F0);   // what the same start gives without a kit: a full bar at full focus (and the Elixir at full focus)
    const day = dayGain(Emax, Fmax, NT.barPerDay(input.snap?.bars?.energy));   // a normal day: every energy point you get back
    const G = new Map(), gain = (e, f) => { const k = e * 10000 + f; if (!G.has(k)) G.set(k, jg(Math.min(Math.max(1000, E0), E0 + e * SE), F0 + f * SF)); return G.get(k); };
    const cands = [];
    for (let ts = 0; ts <= SL; ts++) for (let e = 0; e <= (TD ? NE : 0); e++) {
      const tc = e ? TD.dp[ts][e] : (ts ? SD.INF : 0);
      if (tc >= SD.INF) continue;
      const left = SL - ts;
      for (let f = 0; f <= NS; f++) {
        const sc = f ? spm[left][f] : 0;
        if (sc >= SD.INF || (!e && !f)) continue;
        const extra = gain(e, f) - base;
        if (extra <= 0.5) continue;
        cands.push({ ts, e, f, left, E: Math.min(Math.max(1000, E0), E0 + e * SE), F: F0 + f * SF, cost: tc + sc, extra, per: (tc + sc) / extra });
      }
    }
    if (!cands.length) return null;
    // best value = the jump that beats spending the same gold on plain energy (cheapest tonic, trained at full
    // natural focus) by the most. A single cake is cheaper per stat, but it's a nibble, not a jump.
    const tb = [...tonics].sort((a, b) => a.cost / a.energy - b.cost / b.energy)[0];
    const bench = tb ? (tb.cost / (tb.energy / 5)) / focusMult(Fmax) : null;
    const pickBest = (list) => {
      if (!list.length) return null;
      if (bench) { const b = [...list].sort((a, c) => (c.extra - c.cost / bench) - (a.extra - a.cost / bench))[0]; if (b.extra - b.cost / bench > 0) return b; }
      const min = Math.min(...list.map((c) => c.per)); return list.filter((c) => c.per <= min * 1.05).sort((a, b) => b.extra - a.extra)[0];
    };
    const cheapest = pickBest(cands);
    const biggest = [...cands].sort((a, b) => b.extra - a.extra || a.cost - b.cost)[0];
    const affordable = gold != null ? pickBest(cands.filter((c) => c.cost <= gold)) : null;
    // spell a candidate out: which tonics and sweets, what to buy, cooldown used, tolerance added
    const spell = (c) => {
      if (!c) return null;
      const tonicsP = c.e ? (mixPicks(TD, c.ts, c.e) || []) : [];
      const picks = c.f ? (mixPicks(SD, spu[c.left][c.f], c.f) || []) : [];
      const all = [...tonicsP, ...picks];
      const E = Math.min(Math.max(1000, E0), E0 + tonicsP.reduce((a, p) => a + p.energy * p.n, 0)), F = F0 + picks.reduce((a, p) => a + p.focus * p.n, 0);
      const toBuyGold = all.reduce((a, p) => a + (p.n - p.ownN) * (NT.items.goldOf(p.r.price) || 0), 0);
      const slotsUsed = all.reduce((a, p) => a + p.n * p.units, 0);
      return { ...c, E, F, tonics: tonicsP, picks, items: all, n: tonicsP.reduce((a, p) => a + p.n, 0), toBuyGold, slotsUsed, tol: all.reduce((a, p) => a + p.tol * p.n, 0),
               sessions: Math.floor(E / 5), endFocus: endF(E, F), elixirFocus: elx ? Math.max(Fmax, endF(E, F)) : null,
               matNeeds: all.flatMap((p) => mats(p.r).map((m) => ({ name: m.name, qty: m.qty * (p.n - p.ownN), have: have[m.name] || 0 }))).filter((m) => m.qty > 0) };
    };
    const chosen = budget && gold != null ? (pickBest(cands.filter((c) => c.cost <= gold)) || cheapest) : cheapest;
    const best = spell(chosen), big = spell(biggest);
    // two kits to choose from: best value and biggest. The one whose every item is on your tracking list is the one
    // the plan follows (steps, shopping, "ready"); best value when neither or both are (20 Dec 2026)
    const onList = (c) => !!c && c.items.every((p) => NT.items.trackedQty(input.tracked || {}, p.name) >= p.n);
    const follow = big && kitKey(big) !== kitKey(best) && onList(big) && !onList(best) ? 'biggest' : 'best';
    const cur = follow === 'biggest' ? big : best;
    // ---- why this kit: the numbers behind the choice, for the (i) guide ----
    const why = { sweets: [], kits: [] };
    for (const x of sweets) why.sweets.push({ name: x.name, focus: x.focus, gold: x.gold, matV: x.cost - x.gold, mats: mats(x.r), perFocus: x.cost / x.focus, slots: x.units, own: x.own });
    why.sweets.sort((a, b) => a.perFocus - b.perFocus);
    const evalKit = (list, label) => {
      const slots = list.reduce((a, p) => a + p.n * p.s.units, 0); if (slots > SL) return null;
      const E = Math.min(Math.max(1000, E0), E0 + list.reduce((a, p) => a + (p.s.energy || 0) * p.n, 0)), F = F0 + list.reduce((a, p) => a + (p.s.focus || 0) * p.n, 0);
      const extra = jg(E, F) - base; if (extra <= 0) return null;
      const cost = list.reduce((a, p) => a + p.n * p.s.cost, 0), goldK = list.reduce((a, p) => a + p.n * p.s.gold, 0);
      return { label, kit: list.filter((p) => p.n).map((p) => `${p.n}× ${p.s.name}`).join(' + ') || '–', E, F, extra, cost, gold: goldK, per: cost / extra, slots };
    };
    const asList = (c) => c.items.map((p) => ({ s: [...sweets, ...tonics].find((x) => x.name === p.name), n: p.n }));
    if (best) {
      why.kits.push({ ...evalKit(asList(best), 'Chosen'), chosen: true });
      const addF = best.F - F0, bestT = best.tonics.map((p) => ({ s: tonics.find((x) => x.name === p.name), n: p.n }));
      const tSlots = best.tonics.reduce((a, p) => a + p.n * p.units, 0);
      for (const sw of sweets) {
        if (best.picks.length === 1 && best.picks[0].name === sw.name) continue;
        const n = Math.ceil(addF / sw.focus); if (!n) continue;
        const k = evalKit([...bestT, { s: sw, n }], `Same focus with ${sw.name}`); if (k) why.kits.push(k);
        // …and if that frees cooldown, spend it on more of the cheapest tonic + more of that sweet
        if (tb && tSlots + n * sw.units < SL) {
          let bestK = null;
          for (let extraT = 0; extraT * tb.units + tSlots <= SL; extraT++) {
            const left = SL - tSlots - extraT * tb.units;
            for (let m = n; m * sw.units <= left; m++) {
              const kk = evalKit([...bestT.map((x) => ({ ...x, n: x.s.name === tb.name ? x.n + extraT : x.n })), ...(bestT.some((x) => x.s.name === tb.name) || !extraT ? [] : [{ s: tb, n: extraT }]), { s: sw, n: m }], `All ${SL} slots with ${sw.name}`);
              if (kk && (!bestK || kk.extra - kk.cost / (bench || Infinity) > bestK.extra - bestK.cost / (bench || Infinity))) bestK = kk;
            }
          }
          if (bestK && bestK.kit !== k?.kit) why.kits.push(bestK);
        }
      }
      const to = pickBest(cands.filter((c) => !c.f)); if (to) { const k = evalKit(asList(spell(to)), 'Tonics only'); if (k) why.kits.push(k); }
      const so = pickBest(cands.filter((c) => !c.e)); if (so) { const k = evalKit(asList(spell(so)), 'Sweets only'); if (k) why.kits.push(k); }
    }
    const chosenK = why.kits[0];
    for (const k of why.kits.slice(1)) { k.dExtra = k.extra - chosenK.extra; k.dCost = k.cost - chosenK.cost; k.marg = k.dExtra > 0 ? k.dCost / k.dExtra : null; }
    const now = Math.floor((input.now || Date.now()) / 1000);
    const cdLeftMin = Math.max(0, ((input.snap?.cds?.booster?.end || 0) - now) / 60);
    // ready? everything in your inventory, booster cooldown has room for it all, bars full (for the kit you follow)
    const ownsAll = cur && cur.items.every((p) => (have[p.name] || 0) >= p.n);
    const roomOk = cur && cdLeftMin + (cur.slotsUsed - 1) * SLOT * (1 - 0.03 * iron) <= 1440;
    const barsFull = en.cur >= Emax && (!fo || fo.cur >= Fmax);
    const statPer = input.cal?.base ? input.cal.base * (input.train?.prog || input.cal.prog || 1) * (1 + 0.005 * disc) : null;
    // Dawnbreak Elixir (Guild reward for a full day of missions): energy back to max, extra focus kept – counted above
    const elixir = { owned: have['Dawnbreak Elixir'] || 0, sessions: Math.floor(Emax / 5) };
    // the best-value kit that gives at least `minExtra` (used to step Mid up when it equals Starter)
    const stepUp = (minExtra) => spell(pickBest(cands.filter((c) => c.extra >= minExtra)));
    // the most training for at most `maxCost` (cheaper on a near tie), and the biggest jump (the cheaper one only on a real
    // tie: ansjo wants the absolute best, 25 Dec 2026)
    const mostFor = (maxCost) => { const l = cands.filter((c) => c.cost <= maxCost + 1e-6); if (!l.length) return null;
      const top = Math.max(...l.map((c) => c.extra)); return spell(l.filter((c) => c.extra >= top - 0.05).sort((a, b) => a.cost - b.cost)[0]); };
    const maxExtra = Math.max(...cands.map((c) => c.extra));
    // most training per gold within `maxCost`, leaving out nibbles below `minExtra` (Budget, 25 Dec 2026)
    const valueBest = (maxCost, minExtra = 0) => { const l = cands.filter((c) => c.cost <= maxCost + 1e-6 && c.extra >= minExtra); if (!l.length) return null;
      return spell(l.sort((a, b) => a.cost / a.extra - b.cost / b.extra || b.extra - a.extra)[0]); };
    // cost/gain curve: for each cost, the most training it buys (cheapest on a tie), cheapest first
    const frontier = () => { const f = []; for (const c of [...cands].sort((a, b) => a.cost - b.cost || b.extra - a.extra)) if (!f.length || c.extra > f[f.length - 1].extra + 1e-9) f.push(c); return f; };
    const spellOf = (c) => spell(c);
    const topGain = (slack = 0) => spell(cands.filter((c) => c.extra >= maxExtra * (1 - slack) - 0.01).sort((a, b) => a.cost - b.cost || b.extra - a.extra)[0]);
    return { why, Emax, Fmax, E0, F0, base, day, bench, best, cur, follow, elixir, stepUp, mostFor, topGain, maxExtra, valueBest, frontier, spellOf, tolGold, fps: fpsInfo(), overBudget: !!(budget && gold != null && chosen.cost > gold), biggest: big, affordable: affordable && affordable !== cheapest ? spell(affordable) : null,
             gold, cdLeftMin, ownsAll, roomOk, barsFull, ready: !!(ownsAll && roomOk && barsFull), statPer, prog: input.train?.prog || null,
             slots: SL, iron, disc, boonsKnown: !!input.boons, tolLimit: tolLimit(boons),
             // jumpHtml shows these: the tracked list it was planned with
             tracked: input.tracked || {} };
  }

  /* ---------- Train Planner: what a kit leaves you with ----------
   * Wiki (meters, consumables, 10 Dec 2026): tonics add energy up to 1,000; ales add courage up to twice your max; sweets add
   * focus with no cap, but focus above max fades at the next quarter hour. A session costs 5 energy and 2–3 focus. The Dawnbreak
   * Elixir fills every bar to its max (no cooldown); extra focus above max stays (seen in game, 5 Dec 2026).
   * in:  items [{ name, qty, energy, courage, focus, tol }] (amounts per item), start { energy, courage, focus }, max { energy,
   *      courage, focus }, prog, discipline, statPer (stat per session at ×1 incl. programme, optional)
   * out: the bars after the kit, what the caps cut off, both Train max rounds, and the gain against a normal day (energyDay: energy your bar gives back in a day). */
  const boosterOf = (effect) => {
    const m = String(effect || '').match(/\+\s*([\d,]+)\s*(energy|courage|focus)/i);
    return m ? { k: m[2].toLowerCase(), n: +m[1].replace(/,/g, '') } : null;
  };
  function kitAfter({ items = [], start = {}, max = {}, energyDay = null, prog = 1, discipline = 0, statPer = null }) {
    const Emax = max.energy || 100, Cmax = max.courage || 50, Fmax = max.focus || 100;
    const E0 = Math.max(0, start.energy ?? Emax), C0 = Math.max(0, start.courage ?? Cmax), F0 = Math.max(0, start.focus ?? Fmax);
    let addE = 0, addC = 0, addF = 0, tol = 0;
    const elixir = items.some((x) => x.name === 'Dawnbreak Elixir' && x.qty > 0);
    for (const x of items) { if (x.name === 'Dawnbreak Elixir') continue; addE += (x.energy || 0) * x.qty; addC += (x.courage || 0) * x.qty; addF += (x.focus || 0) * x.qty; tol += (x.tol || 0) * x.qty; }
    const capE = Math.max(1000, E0), capC = Math.max(2 * Cmax, C0);
    const E = Math.min(capE, E0 + addE), Cr = Math.min(capC, C0 + addC), F = F0 + addF;
    const r1 = calcTraining({ energy: E, focus: F, prog, discipline });
    // the Elixir comes straight after the first Train max: energy back to max, focus kept if it's still above max
    const elF = elixir ? Math.max(Fmax, r1.endFocus) : null;
    const r2 = elixir ? calcTraining({ energy: Emax, focus: elF, prog, discipline }) : null;
    const units = r1.units + (r2 ? r2.units : 0), dayUnits = dayGain(Emax, Fmax, energyDay) * r1.k;
    return {
      start: { energy: E0, courage: C0, focus: F0 }, max: { energy: Emax, courage: Cmax, focus: Fmax },
      add: { energy: addE, courage: addC, focus: addF }, after: { energy: E, courage: Cr, focus: F },
      lost: { energy: E0 + addE - E, courage: C0 + addC - Cr },
      focusMult: focusMult(F), overFocus: Math.max(0, F - Fmax), tol, elixir,
      round1: { sessions: r1.n, endFocus: r1.endFocus, avgMult: r1.avgMult, units: r1.units },
      round2: r2 ? { sessions: r2.n, focus: elF, endFocus: r2.endFocus, avgMult: r2.avgMult, units: r2.units } : null,
      sessions: r1.n + (r2 ? r2.n : 0), units, dayUnits, vsNormal: dayUnits ? units / dayUnits : null,
      stats: statPer ? Math.round(units * statPer / (r1.k || 1)) : null,
      end: { energy: r2 ? Emax - r2.n * 5 : E - r1.n * 5, courage: elixir ? Math.max(Cmax, Cr) : Cr, focus: r2 ? r2.endFocus : r1.endFocus },
    };
  }
  /* When can the jump start? Energy and focus full, and the booster cooldown low enough to take the whole kit (you can keep
   * using items while it's under 24 h; the last one may push past). Times in epoch seconds; start = right after the quarter hour. */
  function jumpReadyAt({ now, energyFullAt = null, focusFullAt = null, cdLeftMin = 0, kitMin = 0, ironRank = 0 }) {
    const f = 1 - 0.03 * Math.min(10, Math.max(0, ironRank));
    // the kit's own cooldown minus the last item (that one may go past 24 h)
    const needRoomMin = Math.max(0, kitMin * f), cdWait = Math.max(0, cdLeftMin + needRoomMin - 1440 - 1e-9);
    const parts = [['energy', energyFullAt || now], ['focus', focusFullAt || now], ['cooldown', now + Math.ceil(cdWait * 60)]];
    const at = Math.max(...parts.map((p) => p[1]));
    const waitFor = parts.filter((p) => p[1] > now).sort((a, b) => b[1] - a[1]).map((p) => p[0]);
    if (needRoomMin > 1440) return { fits: false, ready: false, waitFor: [], at: null, startAt: null };
    return { fits: true, at, ready: at <= now, waitFor, startAt: at <= now ? now : (Math.floor((at - 1) / 900) + 1) * 900 };
  }

  /* Kit presets (10 Dec 2026; reworked 19 Dec 2026 so the three really differ and fit the player):
   *   Starter – from what you have: boosters you own are free, the rest only from shop gold and within your gold (carried + Bank)
   *   Mid     – the best extra training per gold (materials counted at what they'd sell for). If that is the Starter kit,
   *             it steps up to the best-value kit that trains at least a quarter more
   *   Late    – the biggest jump one booster cooldown holds, whatever it costs
   * Gains count your bars, focus, programme, Discipline and Iron stomach (all in jumpPlanner). A later preset that still
   * matches an earlier one is marked `same`. */
  const kitKey = (k) => (k?.items || []).map((p) => `${p.name}:${p.n}`).sort().join('|');
  /* 25 Dec 2026 (ansjo: "a quick custom kit beat Late", then a grilling of the rules):
   *   Budget – the most training per gold, within your gold (carried + Bank). Boosters you own cost nothing but their
   *            tolerance; materials only from the market, and only those with real trades. A nibble (less than half a
   *            plain Train max more) doesn't count. When nothing fits, the old Starter: what you own, then shop gold.
   *   Medium – the knee of the cost/gain curve: the first kit past Budget where the next 1,000 g buys less than half
   *            the training per gold the kit got so far. Never the same as Budget or Best.
   *   Best   – the biggest jump one booster cooldown holds (the cheaper one only on an exact tie)
   * Every cost counts materials at market price (real trades) or merchant price, plus tolerance at the cleanse price.
   * opts.from = the bars to start from (the Train Planner's "Bars now"); a kit that's best from full bars needn't be from 30 energy. */
  function kitPresets(input, opts, full = null) {
    // every kit has a Dawnbreak Elixir (25 Dec 2026): the second Train max is part of the plan, so the kits are chosen with it
    opts = { ...opts, elixir: true };
    const J = full || jumpPlanner(input, opts);
    if (!J?.best) return [];
    // boosters you own are already paid for in all three, so a kit never tells you to buy what's in your bag
    const M = jumpPlanner(input, { ...opts, sunk: true }) || J;
    const B = jumpPlanner(input, { ...opts, sunk: true, shopOnly: true, marketMats: true });
    const gold = opts.gold ?? null, nibble = 0.5 * (M.base || 0);
    let cheap = B?.valueBest ? B.valueBest(gold ?? Infinity, nibble) : null, over = false, budgetWhy = 'The most training per gold within your gold. What you own counts as free; materials are bought on the market.';
    if (!cheap) {   // nothing fits: the old Starter rule
      const S = jumpPlanner(input, { ...opts, sunk: true, shopOnly: true, budget: true });
      cheap = S?.best || null; over = !!S?.overBudget;
      budgetWhy = over ? 'From what you have, but even the smallest kit costs more than your gold.' : 'From what you have: boosters you own first, the rest from shop gold you have.';
    }
    const top = M.topGain ? M.topGain() : M.biggest;
    let mid = null;
    if (M.frontier && top) {
      const F = M.frontier(), from = cheap ? cheap.cost : 0, keys = new Set([kitKey(cheap), kitKey(top)]);
      for (const c of F) {
        if (c.cost <= from + 1e-6 || c.cost <= 0 || c.extra >= top.extra - 1e-9) continue;
        // the next kit at least 1,000 g dearer: what the extra gold buys per gold (kits come in steps, so not just +1,000 g)
        const nx = F.find((x) => x.cost >= c.cost + 1000 - 1e-6);
        if (!nx) break;
        const avg = c.extra / c.cost, marg = (nx.extra - c.extra) / (nx.cost - c.cost);
        if (marg < 0.5 * avg) { const k = M.spellOf(c); if (!keys.has(kitKey(k))) { mid = k; break; } }
      }
      // no knee before Best: half the way from Budget's to Best's price
      // (if even that is Budget or Best, the button says "same as")
      if (!mid) mid = M.mostFor(((cheap?.cost || 0) + top.cost) / 2);
    }
    const midWhy = 'Where more gold stops paying: past this kit, another 1,000 g buys less than half the training per gold so far.';
    const out = [
      { key: 'budget', name: 'Budget kit', why: budgetWhy, kit: cheap, over },
      { key: 'medium', name: 'Medium cost/gain', why: midWhy, kit: mid },
      { key: 'best', name: 'Best gains>cost', why: 'The biggest jump one booster cooldown holds. If two kits train exactly the same, the cheaper one.', kit: top },
    ].filter((p) => p.kit);
    const seen = {};
    for (const p of out) { const k = kitKey(p.kit); if (seen[k]) p.same = seen[k]; else seen[k] = p.name; }
    return out;
  }

  // a section's guide text lives behind an (i) button in its header: hover, focus or click to read
  function infoHtml(inner, label = 'How this works') {
    const ic = NT.ICONS ? NT.ICONS.span('info') : 'i';
    return `<span class="nfo"><button type="button" class="nfo-b" aria-label="${label}" title="${label}">${ic}</button><div class="nfo-pop" role="tooltip">${inner}</div></span>`;
  }

  // gold: 7,400g but "21.8k" (fmtNum shortens to "21.8k"; "21.8kg" or "21.8k g" read as kilograms)
  const fmtG = (fmt, n) => { const t = String(fmt(n)); return /[km]$/.test(t) ? t : t + 'g'; };
  // tolerance fades by 10% of the bar a day (wiki/consumables, 10 Dec 2026): how many daily jumps of `tol` fit before
  // boosters stop at the limit. Infinity when it fades at least as fast as one jump a day adds.
  function jumpsBeforeLimit(tol, limit = 5760, fade = limit * 0.1) {
    if (!(tol > 0)) return Infinity;
    if (tol > limit) return 0;
    if (tol <= fade) return Infinity;
    let t = 0, n = 0;
    while (t + tol <= limit && n < 1000) { t += tol; n++; t = Math.max(0, t - fade); }
    return n;
  }

  // "Track this kit": puts every item of the kit on your tracking list (Tracker tab / Items hub); the tracked kit is the plan
  const kitOnList = (J, c) => c.items.every((p) => NT.items.trackedQty(J.tracked, p.name) >= p.n);
  function trackBtnHtml(J, c, esc) {
    const list = c.items.map((p) => ({ name: p.name, qty: p.n })), done = kitOnList(J, c);
    const star = NT.ICONS ? NT.ICONS.span('xp') : '';
    return `<button type="button" class="hj-trk ${done ? 'on' : ''}" data-trkkit='${esc(JSON.stringify(list))}' aria-pressed="${done}" title="${done ? 'Every item of this kit is on your tracking list' : 'Add every item of this kit to your tracking list'}">${star}${done ? 'On your tracking list' : 'Track this kit'}</button>`;
  }
  // the kits to pick from: best value, the biggest one cooldown holds, and one within your gold when that differs
  function kitOpts(J) {
    const opts = [{ key: 'best', label: 'Best value', sub: 'most training per gold', c: J.best }];
    if (J.biggest && kitKey(J.biggest) !== kitKey(J.best)) opts.push({ key: 'biggest', label: 'Biggest', sub: 'most training one cooldown holds', c: J.biggest });
    if (J.affordable && !opts.some((o) => kitKey(o.c) === kitKey(J.affordable))) opts.push({ key: 'gold', label: 'With your gold now', sub: 'the best you can buy today', c: J.affordable });
    return opts;
  }

  // the window's Plan tab: one kit at a time (a switch between the kits), one list of what you have and what to buy,
  // and the full steps behind "How to do it". The tracked kit shows first. (25 Dec 2026: the old layout showed the same
  // kit four times – two cards, the steps and the shopping list – in small grey text, and ansjo stopped reading it.)
  function jumpCardHtml(J, { esc, fmt, view, buyHref = () => '#' }) {
    const full = jumpHtml(J, { esc, fmt });
    if (!J?.best) return { ...full, kit: null };
    const G = (n) => fmtG(fmt, n), opts = kitOpts(J), cur = J.cur || J.best;
    const pick = opts.find((o) => o.key === view) || opts.find((o) => kitKey(o.c) === kitKey(cur)) || opts[0], c = pick.c;
    const extra = fmt(Math.round(J.statPer ? c.extra * J.statPer : c.extra)), unit = J.statPer ? 'stats' : 'sessions at ×1';
    const afford = !c.toBuyGold || (J.gold != null && J.gold >= c.toBuyGold);
    const seg = opts.length > 1 ? `<div class="seg sm hjc-seg" role="group" aria-label="Kit">${opts.map((o) => `<button type="button" data-hjview="${o.key}" class="${o === pick ? 'on' : ''}" aria-pressed="${o === pick}" title="${esc(o.sub)}">${kitOnList(J, o.c) ? '★ ' : ''}${o.label}</button>`).join('')}</div>` : '';
    let h = `<div class="hjc"><div class="hjc-h"><b>Happy jump</b>${seg}</div>`;
    h += `<div class="hj-gain"><b>+${extra}</b><span>${unit} ${c.toBuyGold ? `for ${G(c.toBuyGold)}` : '· all in your inventory'}</span>${c.toBuyGold && afford ? '<span class="pill ok">you can afford it</span>' : ''}</div>`;
    const row = (name, n, own, extraCell) => { const ok = own >= n;
      return `<li><span class="hjc-n">${esc(name)}</span><span class="hjc-hv ${ok ? 'ok' : ''}">${ok ? `${n}/${n} ✓` : `${own}/${n}`}</span>${ok ? '' : extraCell}</li>`; };
    h += `<ul class="hjc-l">${c.items.map((p) => row(`${p.n}× ${p.name}`, p.n, Math.min(p.n, Math.max(p.own || 0, p.ownN || 0)), `<a class="hjc-buy" href="${esc(buyHref(p.r))}">Buy</a>`)).join('')}`
      + `${c.elixirFocus != null ? row('Dawnbreak Elixir', 1, Math.min(1, J.elixir.owned), '<small>Guild missions</small>') : ''}</ul>`;
    if (c.matNeeds.length) h += `<div class="tp-n">Materials: ${c.matNeeds.map((m) => `${m.qty}× ${esc(m.name)}`).join(', ')}</div>`;
    h += `<div class="hjc-f">Then: <b>Train max</b>${c.elixirFocus != null ? ' → Elixir → <b>Train max</b>' : ''}</div>`;
    if (J.ready && c === cur) h += `<div class="tp-v">Ready. Start right after :00, :15, :30 or :45 and finish before the next one.</div>`;
    else if (!afford && J.gold != null) h += `<div class="hj-gold"><span>You have ${G(J.gold)} of ${G(c.toBuyGold)}</span><span class="nt-pb"><i style="width:${Math.min(100, Math.round((J.gold / c.toBuyGold) * 100))}%"></i></span></div>`;
    const each = J.statPer ? `${G(Math.round(c.per / J.statPer))} per stat` : `${G(Math.round(c.per))} each`;
    h += `<div class="hjc-a">${trackBtnHtml(J, c, esc)}<details class="hjc-how"><summary>How to do it</summary>
      <ol class="hj-steps"><li>Wait for an empty booster cooldown and full bars. Don't train in between.</li>${c.items.map((p) => `<li>Use <b>${p.n}</b>× ${esc(p.name)}</li>`).join('')}<li><b>Train max</b> (${c.sessions} sessions)</li>${c.elixirFocus != null ? `<li>Dawnbreak Elixir, then <b>Train max</b> again (${J.elixir.sessions} more)</li>` : ''}</ol>
      <div class="tp-n hj-warn">Tonics and sweets share one booster cooldown. Type the exact number; <b>Max</b> fills the whole cooldown with one item. Start just after :00, :15, :30 or :45.</div>
      ${J.elixir && !J.elixir.owned && c.elixirFocus != null ? '<div class="tp-n">No Elixir yet: a full day of Guild missions gives you one.</div>' : ''}
      <div class="tp-n">${fmt(c.E)} energy and ${fmt(Math.round(c.F))} focus · ${each}${J.day ? ` · +${Math.round((c.extra / J.day) * 100)}% on a normal day` : ''}${c.tol ? ` · adds ${fmt(c.tol)} tolerance` : ''}</div></details></div></div>`;
    return { html: h, info: full.info, kit: c };
  }

  function jumpHtml(J, { esc, fmt }) {
    if (!J?.best) return { html: '<div class="tp-n">Open the Apothecary and The Honeycomb once so NullTools knows the tonics and sweets.</div>', info: '' };
    const C = J.cur || J.best, G = (n) => fmtG(fmt, n);
    const unit = J.statPer ? 'stats' : 'sessions at ×1';
    const each = (c) => (J.statPer ? `${G(Math.round(c.per / J.statPer))} per stat` : `${G(Math.round(c.per))} each`);
    const kit = (c) => c.items.map((p) => `${p.n}× ${esc(p.name)}`).join(' + ') || '–';
    const have = J.gold != null ? Math.min(100, Math.round((J.gold / Math.max(1, C.toBuyGold)) * 100)) : null;
    const trackBtn = (c) => trackBtnHtml(J, c, esc);
    const opts = kitOpts(J).map((o) => [o.label, o.sub, o.c]);
    const card = ([label, sub, c]) => `<div class="hj-kit${c === C && opts.length > 1 ? ' cur' : ''}"><span class="hj-lbl2"><b>${label}</b> · ${sub}</span><b class="hj-k">${kit(c)}</b>
      <div class="hj-gain"><b>+${fmt(Math.round(J.statPer ? c.extra * J.statPer : c.extra))}</b><span>${unit} · ${each(c)}${J.day ? ` · +${Math.round((c.extra / J.day) * 100)}% on a normal day` : ''}</span></div>
      <small>${c.toBuyGold ? `${G(c.toBuyGold)} to buy` : 'All in your inventory'} · ${fmt(c.E)} energy, ${fmt(Math.round(c.F))} focus</small>${trackBtn(c)}</div>`;
    let h = `<div class="hj-opts">${opts.map(card).join('')}</div>`;
    if (opts.length > 1) h += `<div class="tp-n">Track a kit to make it your plan: the steps and shopping follow it.${J.follow === 'biggest' ? '' : ' Best value gets the most per gold; Biggest trains more, but each extra costs more.'}</div>`;
    const lbl = (opts.find((o) => o[2] === C) || opts[0])[0];
    h += `<div class="hj-plan"><div class="hj-ph">${opts.length > 1 ? `Steps · ${lbl}` : 'Steps'}</div>
      <small>${fmt(C.E)} energy and ${fmt(Math.round(C.F))} focus, then Train max: ${C.sessions} sessions${C.elixirFocus != null ? ` + ${J.elixir.sessions} after the Elixir` : ''}${C.tol ? ` · adds ${fmt(C.tol)} tolerance` : ''}</small>
      <ol class="hj-steps">${C.items.map((p) => `<li>Use <b>${p.n}</b>× ${esc(p.name)}</li>`).join('')}<li><b>Train max</b></li>${C.elixirFocus != null ? `<li>Dawnbreak Elixir, then <b>Train max</b> again</li>` : ''}</ol>
      <div class="tp-n hj-warn">Tonics and sweets share one booster cooldown. Type the exact number; <b>Max</b> fills the whole cooldown with one item.</div>`;
    if (J.ready) h += `<div class="tp-v">Ready. Start right after :00, :15, :30 or :45 and finish before the next one.</div>`;
    else h += `<div class="hj-gold"><span>${C.toBuyGold ? `Kit costs <b>${G(C.toBuyGold)}</b>` : 'Kit is in your inventory'}${C.matNeeds.length ? ` + ${C.matNeeds.map((m) => `${m.qty}× ${esc(m.name)}`).join(', ')}` : ''}</span>${have != null && C.toBuyGold ? `<span class="nt-pb"><i style="width:${have}%"></i></span><span>you have ${G(J.gold)}</span>` : ''}</div>`;
    if (J.elixir && !J.elixir.owned) h += `<div class="tp-n hj-elixir">Hand in a full day of Guild missions first: the Dawnbreak Elixir gives a second <b>Train max</b> at jump focus.</div>`;
    h += '</div>';
    const jumps = jumpsBeforeLimit(C.tol || 0, J.tolLimit);
    const whyHtml = () => {
      const W = J.why; if (!W?.kits?.length) return '';
      const unit = J.statPer ? 'stat' : 'session at ×1', sp = J.statPer || 1;
      const n = (u) => fmt(Math.round(u * sp)), g = (c) => fmt(Math.round(c / sp));
      const sw = W.sweets.slice(0, 4).map((x, i) => `<li><b>${esc(x.name)}</b>: ${G(x.gold)}${x.mats.length ? ` + ${x.mats.map((m) => `${m.qty}× ${esc(m.name)}`).join(', ')}${x.matV ? ` (~${G(Math.round(x.matV))} if sold)` : ''}` : ''} for +${x.focus} focus = <b>${x.perFocus.toFixed(1)}g per focus</b>${i === 0 ? ' – the cheapest' : ''}${x.slots > 1 ? ` · ${x.slots} slots` : ''}</li>`).join('');
      const C = W.kits[0];
      const rows = W.kits.map((k) => `<li class="${k.chosen ? 'chosen' : ''}"><span>${esc(k.label)}</span><b>${esc(k.kit)}</b><small>${fmt(Math.round(k.F))} focus · +${n(k.extra)} · ${G(k.gold)} · ${g(k.per)}g per ${unit}${k.marg ? ` · the extra +${n(k.dExtra)} cost ${g(k.marg)}g each` : k.dExtra != null && k.dExtra <= 0 ? ` · ${k.dCost > 0 ? G(Math.round(k.dCost)) + ' more' : G(Math.round(-k.dCost)) + ' less'} for ${k.dExtra < 0 ? n(-k.dExtra) + ' fewer' : 'the same'}` : ''}</small></li>`).join('');
      const plain = J.bench ? g(J.bench) : null;
      return `<p><b>Why this kit</b></p><ul class="why-s">${sw}</ul>
      <p>Every sweet costs the same cooldown slot whatever its size, so bigger sweets only win when cooldown is the limit. Tonics of different kinds can be mixed to reach the 1,000-energy cap. Each kit below is checked against a plain full bar; "plain energy" (more tonics at your normal focus) costs ${plain ? plain + 'g per ' + unit : '–'}. The chosen kit beats spending its gold on plain energy by the most – anything beyond it costs more per extra ${unit} than plain energy would.</p>
        <ul class="why-k">${rows}</ul>`;
    };
    const info = `<b>A happy jump, Nullvald style</b>
      <ol>
        <li>Buy the kit: ${[C.tonics.length ? 'tonics at Willowmere Apothecary' : '', C.picks.length ? 'sweets at The Honeycomb' : ''].filter(Boolean).join(', ')}. It keeps until you use it.</li>
        <li>Wait for an empty booster cooldown: no ales, tonics or sweets for a day${J.cdLeftMin > 1 ? ` (yours has ${Math.floor(J.cdLeftMin / 60)}h ${Math.round(J.cdLeftMin % 60)}m left)` : ''}. The kit uses ${C.slotsUsed} of the ${J.slots} half-hour slots it has${J.iron ? ` (${J.slots} thanks to Iron stomach rank ${J.iron})` : ''}.</li>
        <li>Let energy reach ${fmt(J.Emax)} and focus ${fmt(J.Fmax)}. Don't train in between.</li>
        <li>Just after :00, :15, :30 or :45, use the kit from your Inventory: ${C.tonics.length ? 'tonics first, then the sweets' : 'the sweets'}, typing the exact number of each. Tonics and sweets share one booster cooldown, and Max would fill all of it with one item. Not in the Temple.</li>
        <li>Train max straight away, before the next quarter hour fades the extra focus.</li>
        <li>Then, still before the quarter hour, drink a Dawnbreak Elixir if you have one (the Guild's reward for a full day of missions). It refills energy to ${fmt(J.Emax)} and keeps your extra focus, so Train max again: ${fmt(J.elixir.sessions)} more boosted sessions. When you have one, the kit is chosen with it counted.</li>
      </ol>
      ${whyHtml()}
      <p><b>Extra</b> is counted in sessions at ×1 (one session at ×1.00 focus), on top of the ${fmt(J.Emax)} energy and ${fmt(J.Fmax)} focus you'd train without a kit. A normal day is all the energy you get back in 24 hours. It's worked out again whenever your bars, programme, prices or the shops change.</p>
      <p><b>Boons:</b> ${J.boonsKnown ? `Iron stomach rank ${J.iron}${J.iron ? ` (${J.slots} slots instead of 49)` : ''}, Discipline rank ${J.disc} (+${(J.disc * 0.5).toFixed(1)}% gains) are counted.` : 'open your Boons page once so Iron stomach and Discipline are counted.'} Tolerance: this kit adds ${fmt(C.tol || 0)}; boosters stop working at ${fmt(J.tolLimit)}${J.tolLimit > 5760 ? ' (with your Constitution)' : ''} until you cleanse at the Temple. Tolerance fades by ${fmt(Math.round(J.tolLimit * 0.1))} a day, so ${jumps === Infinity ? 'a jump every day never reaches the limit' : `you can do this jump every day about ${fmt(jumps)} times in a row from zero`}.</p>
      <p>${J.statPer ? 'Stats come from what your Training Hall says a session gives.' : 'Open the Training Hall with at least 5 energy to see stats instead of extra sessions.'} Cleansing is free below level 10.</p>`;
    return { html: h, info };
  }

  function trainingPlan(input, { have = {}, gold = null, en, fo }) {
    const tr = input.train || null;
    if (!en) return null;
    const E = en.cur, Emax = en.max || 100, F = fo ? fo.cur : 0, Fmax = fo ? fo.max : 100;
    const now = Math.floor((input.now || Date.now()) / 1000);
    const cdLeftMin = Math.max(0, ((input.snap?.cds?.booster?.end || 0) - now) / 60);
    const room = Math.max(0, 1440 - cdLeftMin);
    const ironF = 1 - 0.03 * Math.min(10, input.boons?.ranks?.ironstomach || 0);
    const units = room > 0 ? Math.min(96, Math.floor(room / (30 * ironF) - 1e-9) + 1) : 0;   // the last booster may push past 24 h
    // sweets you have, then sweets you can make (materials in your storage) or buy outright
    const sweets = [];
    for (const r of input.recipes || []) {
      const eff = r.effect || NT.items.shortEffect(r);
      const mm = String(eff).match(/\+\s*([\d,]+)\s*focus/i); if (!mm) continue;
      const focus = +mm[1].replace(/,/g, ''), cd = NT.items.cooldownMin(r.stats) || 30, g = NT.items.goldOf(r.price);
      const u = Math.max(1, Math.round(cd / 30));
      // sweets on your tracking list (e.g. a happy-jump kit) are spoken for – they're not up for grabs today.
      // The rest still count at what it costs to replace them: eating a cake you own isn't free.
      const reserved = NT.items.trackedQty(input.tracked, r.name) + (input.bankReserved[r.name] || 0);   // + pinned / set aside in Items › Bank
      const own = Math.max(0, (have[r.name] || 0) - reserved);
      const needs = (r.needs || []);
      const matV = needs.reduce((a, n) => a + (input.valueOf?.(n.name) || 0) * n.qty, 0);
      if (own && g != null) sweets.push({ name: r.name, r, focus, units: u, cost: Math.max(0, g + matV - OWN_EPS), gold: 0, max: own, own: true });   // yours first on a tie
      if (g == null || r.locked === 'never') continue;
      const byMats = needs.length ? Math.min(...needs.map((n) => Math.floor((have[n.name] || 0) / n.qty))) : 48;
      if (byMats > 0) sweets.push({ name: r.name, r, focus, units: u, cost: g + matV, gold: g, max: Math.min(48, byMats), needs });
    }
    // what one extra session's worth costs the cheap way: a Stamina Tonic is 25 energy = 5 sessions at full natural focus
    const tonic = (input.recipes || []).filter((r) => /\+\s*\d+\s*energy/i.test(r.effect || NT.items.shortEffect(r)) && NT.items.goldOf(r.price) != null && !(r.needs || []).length)
      .map((r) => ({ r, per: NT.items.goldOf(r.price) / (+String(r.effect || NT.items.shortEffect(r)).match(/(\d+)\s*energy/i)[1] / 5) }))
      .sort((a, b) => a.per - b.per)[0];
    const bench = (tonic ? tonic.per : 120) / focusMult(Fmax);
    // energy: the pile you'd train; extraGold: what it cost to get there (tonics); vs: what you'd train without the plan
    // energy: the pile you'd train; extraGold: what it cost to get there (tonics); vs: what you'd train without the plan;
    // lostFor(minutesOfSweets): energy regen lost while you sit above max waiting for booster room (Torn: stacking wastes regen)
    const option = (energy, extraGold = 0, vsEnergy = energy, { roomUnits = units, lostFor = () => 0 } = {}) => {
      const plain = trainGain(energy, F);
      const opts = [];
      for (const T of [250, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500].filter((x) => x > F).concat(F >= 3000 ? [F + 500, F + 1000, F + 2500] : [])) {
        if (T <= F + 25) continue;
        const sol = roomUnits ? cheapestSweets(sweets, T - F, roomUnits) : null;
        if (!sol || !sol.picks) continue;
        const lost = lostFor(sol.picks.reduce((a, p) => a + p.units * p.n * 30, 0));
        const base = trainGain(vsEnergy + lost, F);
        const g = trainGain(energy, T), extra = g.g - base.g;
        if (extra <= 0) continue;
        const gold = sol.picks.reduce((a, p) => a + (p.gold || 0) * p.n, 0) + extraGold;
        opts.push({ T, cost: sol.cost + extraGold, gold, picks: sol.picks, extra, lost, pct: (g.g - plain.g) / plain.g, perExtra: (sol.cost + extraGold) / extra, mult: focusMult(T) });
      }
      const affordable = opts.filter((o) => gold == null || o.gold <= gold);
      const good = affordable.filter((o) => o.perExtra <= bench);
      const best = good.sort((a, b) => b.extra - a.extra)[0] || null;
      return { energy, extraGold, sessions: plain.n, base: trainGain(vsEnergy, F).g, opts, best, cheapest: [...affordable].sort((a, b) => a.perExtra - b.perExtra)[0] || null };
    };
    const nowO = option(E);
    // saving up: a full bar plus a day of tonics (12 × 25 energy) – their price counts against the jump
    const tonicN = tonic ? Math.min(12, Math.floor((1000 - Math.max(Emax, E)) / 25)) : 0;
    const tonicGold = tonic ? tonicN * NT.items.goldOf(tonic.r.price) : 0;
    const saved = Math.min(1000, Math.max(Emax, E) + tonicN * 25);
    // drink the tonics in one go (bulk use stops once the 24 h booster cooldown is full), then wait for room for the
    // sweets – energy above max doesn't refill meanwhile: that refill is lost
    const cdAfter = Math.min(cdLeftMin + tonicN * 120, 1440 + 119);
    const eb = input.snap?.bars?.energy || {};
    const lostFor = (sweetMin) => { const wait = Math.max(0, cdAfter + sweetMin - 1440 - 29); return Math.floor((wait * 60) / (eb.every || 900)) * (eb.per || 5); };
    const saveO = saved > E + 50 ? option(saved, tonicGold, Math.max(E, Emax), { roomUnits: 48, lostFor }) : null;
    // programme upgrade: a permanent multiplier – worth more than any single jump
    let prog = null;
    if (tr?.next && tr.prog) {
      const gain = tr.next.mult / tr.prog - 1;                     // +28% for Weighted → Sparring
      const weekly = ((NT.barPerDay(input.snap?.bars?.energy) || 480) / 5) * 7 * focusMult(Fmax) * gain;   // all your energy, at full natural focus
      prog = { ...tr.next, cur: tr.prog, gain, perExtra: tr.next.price / weekly, canBuy: gold != null && gold >= tr.next.price };
    }
    let verdict;
    if (nowO.best && nowO.sessions >= 20 && E >= Emax) verdict = 'jump';
    else if (saveO?.best) verdict = 'save';
    else if (E >= 5) verdict = 'train';
    else verdict = 'wait';
    return { E, Emax, F, Fmax, mult: focusMult(F), cdLeftMin, units, sweets, bench, tonic, now: nowO, save: saveO, saved, prog, verdict, tonicN, tonicGold, stats: tr?.stats || null, total: tr?.total || null, progMult: tr?.prog || null };
  }

  // compact (the window's Plan tab): no programme chip or row (they live in Goals › My goals) and the sweets list only
  // when eating now pays off
  function trainHtml(T, { esc, fmt, href, calcAttr = 'data-tl="calc"', compact = false }) {
    const G = (n) => fmtG(fmt, n), r2 = (x) => x.toFixed(2), qh = () => { const m = new Date().getMinutes(); return ':' + String((Math.floor(m / 15) + 1) * 15 % 60).padStart(2, '0'); };
    const sw = (o) => o.picks.map((p) => `${p.n}× ${esc(p.name)}${p.own ? ' (yours)' : ''}`).join(', ');
    let h = `<div class="tp-st"><span><b>${fmt(T.E)}</b>/${T.Emax} energy</span><span><b>${Math.round(T.F)}</b>/${T.Fmax} focus ×${r2(T.mult)}</span>${T.progMult && !compact ? `<span>Programme <b>×${T.progMult}</b></span>` : ''}${T.cdLeftMin > 1 ? `<span>Boosters <b>${Math.floor(T.cdLeftMin / 60)}h ${Math.round(T.cdLeftMin % 60)}m</b></span>` : ''}</div>`;
    if (T.verdict === 'jump') {
      const o = T.now.best;
      h += `<div class="tp-v">Eat <b>${sw(o)}</b>, then train all ${T.now.sessions} sessions before ${qh()}: about <b>+${Math.round(o.pct * 100)}% stats</b>${o.gold ? ` for ${G(o.gold)}` : ''}.</div>`;
    } else if (!T.units) {
      h += `<div class="tp-v no">Booster cooldown is full, so no sweets for now. Train at your natural focus.</div>`;
    } else if (compact) {
      h += `<div class="tp-v no">Train now at your natural focus.<small>Sweets don't pay off for ${T.now.sessions} session${T.now.sessions === 1 ? '' : 's'}${T.verdict === 'save' ? '. Save them for the happy jump.' : '.'}</small></div>`;
    } else {
      h += `<div class="tp-v no">Train at your natural focus. Sweets don't pay off for ${T.now.sessions} session${T.now.sessions === 1 ? '' : 's'}${T.verdict === 'save' ? ' – save them for a happy jump' : ''}.</div>`;
    }
    if (compact) return { html: T.verdict === 'jump' ? h + sweetsList() : h, info: infoText() };
    if (T.prog) h += `<div class="tp-p"><span>Next programme</span><b>${esc(T.prog.name)}</b><small>+${Math.round(T.prog.gain * 100)}% on every session · ${G(T.prog.price)}${T.prog.canBuy ? ' · you can afford it' : ''}</small></div>`;
    h += sweetsList();
    return { html: h, info: infoText() };
    function sweetsList() {
      const rows = T.now.opts.slice(0, 6);
      return rows.length ? `<details class="tpd"><summary>Sweets for the energy you have now</summary><ul class="tpl">${rows.map((o) => `<li class="${o === T.now.best ? 'best' : ''}"><b>${fmt(o.T)} focus</b> <span>×${r2(o.mult)}</span><small>${sw(o)} · ${G(o.gold)} · +${Math.round(o.pct * 100)}% · ${G(Math.round(o.perExtra))} per session at ×1</small></li>`).join('')}</ul></details>` : '';
    }
    function infoText() { return `<b>Training with focus</b>
      <p>Each session costs 5 energy and 2–3 focus, and your focus multiplies the gain (wiki: 100 focus ×1.35, 1,000 ×2.20, 3,000 ×2.72). Sweets push focus over your max, but the extra fades at the next quarter hour, so eat them right before you train.</p>
      <p>Sweets are only suggested when the extra stats cost less than plain energy: ${T.tonic ? esc(T.tonic.r.name) + 's work out at' : 'tonics work out at'} about ${G(Math.round(T.bench))} per session at ×1.${T.now.cheapest && T.verdict !== 'jump' ? ` Right now sweets would cost ${G(Math.round(T.now.cheapest.perExtra))}.` : ''}</p>
      <p>${T.prog ? `A new programme multiplies every session for good, so it beats any one jump.` : `Open the <a href="${esc(href)}">Training Hall</a> once so NullTools knows your programme and stats.`} <a href="#" ${calcAttr}>Check the numbers in the training calculator</a>.</p>`; }
  }

  /* ---------- craft targets ----------
   * One pick per consumable family (focus, energy, courage, health, Temple): the recipe with the most effect
   * per gold that you can reach now. For each missing material: the best monster you've seen drop it
   * (drop rate from your own fights) or the gathering spot, with a rough courage cost. Tracked recipes come first. */
  const FAM_ORDER = ['focus', 'energy', 'courage', 'health', 'temple'];
  const FAM_ICON = { focus: '🎯', energy: '⚡', courage: '🔥', health: '❤', temple: '🧪' };
  const FAM_LABEL = { focus: 'Focus', energy: 'Energy', courage: 'Courage', health: 'Health', temple: 'Temple time' };
  // courage to gather `miss` of a material: a gather gives 2 of the main one on average, a bonus find only now and then
  const bonusChance = (ranks) => 0.25 + 0.005 * Math.min(10, ranks?.luck || 0);
  const gatherCourage = (gi, miss, bonusP = 0.25) => Math.ceil(miss / (gi.bonus ? bonusP : 2)) * gi.courage;
  function materialPlan(name, miss, { hunts, gathers, level }) {
    const bonusP = gathers[0]?.bonusP;
    const src = hunts.filter((h) => h.win >= 0.5 && h.drops.some((d) => d.name === name))
      .map((h) => ({ h, per: h.drops.find((d) => d.name === name).per })).sort((a, b) => b.per / b.h.courage - a.per / a.h.courage)[0];
    if (src) return { kind: 'hunt', where: `drops from ${src.h.name} (${Math.round(src.per * 100)}% per fight, ${Math.round(src.h.win * 100)}% win)`,
      courage: Math.ceil(miss / src.per) * src.h.courage, link: 'hunting-grounds', open: true };
    const gi = B.findMaterial(name);
    if (gi) {
      const s = gathers.find((x) => x.spot === gi.spot && x.skill === gi.skill);
      const open = s ? s.open : null;
      return { kind: 'gather', where: `${gi.bonus ? 'bonus find' : 'gather'} at ${gi.spot} (${gi.skill} ${gi.level}${open === false ? (s && !s.skillOk ? ' – skill too low' : ' – needs a better tool') : ''})`,
        courage: gatherCourage(gi, miss, bonusP), link: 'gathering', open };
    }
    const ls = NT.items.sourceOf(name);
    const far = ls.level != null && level != null && ls.level > level + 5;
    return { kind: 'loot', where: (ls.text || 'monster loot') + (far ? ' – too high for now, try the Marketplace' : ''), courage: null, link: far ? 'market' : 'hunting-grounds', open: !far };
  }
  function craftTargets(input, { have, hunts, gathers, level, tp, hj }) {
    const tracked = new Set(NT.items.openTracked(input).map((t) => t.name));
    const out = [];
    const build = (r, { qty = 1, why = '', icon = '🛠', label = null, gold = null, planned = false } = {}) => {
      const needs = (r.needs || []).filter((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name));
      const missing = needs.map((n) => ({ name: n.name, qty: n.qty * qty, have: have[n.name] || 0, miss: Math.max(0, n.qty * qty - (have[n.name] || 0)) }))
        .filter((n) => n.miss > 0).map((n) => ({ ...n, ...materialPlan(n.name, n.miss, { hunts, gathers, level }) }));
      const tot = needs.reduce((a, n) => a + n.qty * qty, 0), got = needs.reduce((a, n) => a + Math.min(n.qty * qty, have[n.name] || 0), 0);
      const g1 = NT.items.goldOf(r.price);
      return { r, qty, why, icon, famLabel: label, effect: r.effect || NT.items.shortEffect(r), gold: gold ?? (g1 != null ? g1 * qty : null),
               missing, pct: tot ? Math.round((got / tot) * 100) : 100, ready: !missing.length, planned,
               courage: missing.every((m) => m.courage != null) ? missing.reduce((a, m) => a + m.courage, 0) : null,
               tracked: tracked.has(r.name), blocked: missing.some((m) => m.open === false) };
    };
    // 1. today's focus jump, if it pays off with the energy you have
    const opt = tp && tp.verdict === 'jump' ? tp.now.best : null;
    for (const p of opt?.picks || []) {
      if (p.own) continue;
      out.push(build(p.r, { qty: p.n, icon: '🎯', label: 'Focus jump', why: `+${p.focus * p.n} focus before you train`, planned: true }));
    }
    // 2. the happy jump kit you're saving for (the one on your tracking list, else best value; minus what you have)
    const B = hj?.cur || hj?.best;
    if (B && !opt) {
      for (const p of B.items) { const need = Math.max(0, p.n - (have[p.name] || 0)); if (need) out.push(build(p.r, { qty: need, icon: p.kind === 'tonic' ? '⚡' : '🎯', label: 'Happy jump', why: `${p.n} for the jump, you have ${have[p.name] || 0}`, planned: true })); }
    }
    // 3. recipes you track
    for (const t of NT.items.openTracked(input)) {
      if (out.some((c) => c.r.name === t.name)) continue;
      const r = (input.recipes || []).find((x) => x.name === t.name) || { ...t };
      out.push(build(r, { qty: NT.items.trackLeft(t, input), icon: '🛠', label: 'Tracked' }));
    }
    return out;
  }

  /* ---------- your goals steer the plan (v0.36) ----------
   * Order of say: what you never do is removed, then what you ignored, then your priority order lifts suggestions,
   * and NullTools' own score only decides between them. Default priorities follow the daily loop:
   * spend energy (train), spend courage (hunt, travel or gather), then deal with what it gave you. */
  const PRIO = [['train', 'Training'], ['hunt', 'Hunting & travel'], ['gather', 'Gathering'], ['gold', 'Gold & selling'], ['craft', 'Crafting & gear'], ['xp', 'XP & level'], ['deeds', 'Deeds & missions']];
  const SKIP = [['hunt', 'Hunting'], ['gather', 'Gathering'], ['craft', 'Crafting & forging'], ['jump', 'Happy jumps'], ['bank', 'Banking']];
  function areaOf(r) {
    const t = r.title || '';
    if (/^Happy jump|^Train\b|^Learn /.test(t)) return 'train';
    if (r.icon === '⭐') return 'xp';
    if (r.cat === 'hunt' || r.icon === '🔥' || r.icon === '❤') return 'hunt';
    if (r.cat === 'gather') return 'gather';
    if (r.cat === 'money') return 'gold';
    if (r.cat === 'craft' || r.cat === 'upgrade' || r.icon === '🔧') return 'craft';
    if (r.cat === 'missions' || r.cat === 'deeds' || r.icon === '📜') return 'deeds';
    return null;
  }
  // a suggestion keeps its key while its numbers change ("Train – energy 80/100" and "… 100/100" are the same suggestion)
  const recKey = (r) => String((r.cat || '') + ':' + (r.title || '')).replace(/\d[\d,.]*/g, '#');
  // your main goal (v0.41) decides what comes first: reach the next ground = training then hunting, a level = XP, gold = selling
  const GOAL_PRIO = { zone: ['train', 'hunt'], level: ['xp', 'hunt'], gold: ['gold', 'hunt'] };
  const prioOf = (goals) => { const ks = PRIO.map(([k]) => k); const o = (GOAL_PRIO[goals?.main?.type] || goals?.prio || []).filter((k) => ks.includes(k)); for (const k of ks) if (!o.includes(k)) o.push(k); return o; };
  function skipped(r, skip) {
    if (!skip) return false;
    if (skip.jump && /^Happy jump/.test(r.title || '')) return true;
    if (skip.bank && r.icon === '🏦') return true;
    if (skip.hunt && (r.cat === 'hunt')) return true;
    if (skip.gather && r.cat === 'gather') return true;
    if (skip.craft && (r.cat === 'craft' || /^(Forge|Prepare|Make) /.test(r.title || ''))) return true;
    return false;
  }
  function steer(recs, goals) {
    const order = prioOf(goals), n = order.length, ign = new Set((goals?.ignored || []).map((x) => x.key)), skip = goals?.skip || {};
    for (let i = recs.length - 1; i >= 0; i--) {
      const r = recs[i]; r.key = recKey(r); r.area = areaOf(r);
      if (ign.has(r.key) || skipped(r, skip)) { recs.splice(i, 1); continue; }
      const idx = r.area && !r.mission ? order.indexOf(r.area) : -1;
      if (idx >= 0) { r.score += (n - 1 - idx) * 4; r.prio = PRIO.find(([k]) => k === r.area)[1]; r.prioRank = idx + 1; }
    }
  }

  /* ---------- the plan ---------- */
  /* in: a Player context (NT.playerContext.build), never changed – what the plan derives (tracked needs, level) goes
   * into its own copy, so one Player context can be reused across renders */
  function plan(pc) {
    setFps(pc.fps);
    const tn = NT.items.trackedNeeds(pc);
    // the planner's input: the Player context plus what plan() derives from it (tracked needs, level)
    const input = { ...pc, tn, level: pc.snap?.level ?? null };
    const recs = [];
    const add = (r) => recs.push(r);
    // where a monster lives: the hunting ground, its walk time, and a link that opens the map with that place marked
    const at = (region, mon) => { const node = B.NODE?.[region]; if (!node) return {}; const m = B.travelLabel ? B.travelLabel(region, input) : B.TRAVEL_MIN?.[region] + ' min';
      const here = input.here?.node === node;
      return { link: 'hunting-grounds#nt-go=' + node + (mon ? '&nt-m=' + encodeURIComponent(mon) : ''), where: region, trip: here ? 0 : B.TRAVEL_MIN?.[region] || 0, walk: here ? 'you’re here' : m ? `${m} from the city` : 'no travel time' }; };
    // gold = what you carry (can be taken); funds = what you can spend, Bank included
    const { snap = {}, gold, funds = gold, inv, now = Date.now() } = input;
    const level = snap.level ?? null;
    const bars = snap.bars || {};
    const bar = (k) => { const b = bars[k]; if (!b) return null; const p = NT.projectBar ? NT.projectBar(b) : { cur: b.cur }; return { cur: p.cur ?? b.cur, max: b.max, pct: b.max ? (p.cur ?? b.cur) / b.max : 0 }; };
    const have = NT.items.haveOf(inv?.items);   // event copies count as the usual item

    const hunts = huntTable(input);
    const gathers = gatherTable(input);
    const safeHunts = hunts.filter((h) => h.win >= 0.6);
    const bestGold = safeHunts[0] || null;
    const bestPay = [...safeHunts].sort((a, b) => b.tpc - a.tpc)[0] || null;   // gold + loot: what gathering has to beat
    const bestXp = [...safeHunts].sort((a, b) => b.xpc - a.xpc)[0] || null;
    const openSpots = gathers.filter((s) => s.open);
    const bestSpot = openSpots[0] || null;

    /* 1. bars – use what's full (wiki: daily routine = train with energy, hunt with courage) */
    const en = bar('energy'), co = bar('courage'), fo = bar('focus'), he = bar('health');
    const tp = trainingPlan(input, { have, gold: funds, en, fo });
    const hj = jumpPlanner(input, { have, gold: funds, en, fo });
    if (hj) {
      hj.presets = kitPresets(input, { have, gold: funds, en, fo }, hj);
      // the Train Planner's "Bars now": the same three kits from the bars you have now, worked out when first asked for
      let now = null;
      hj.presetsNow = () => (now = now || (en.cur >= en.max && (!fo || fo.cur >= fo.max) ? hj.presets
        : kitPresets(input, { have, gold: funds, en, fo, from: { energy: en.cur, focus: fo ? fo.cur : null } })));
    }
    if (tp?.verdict === 'jump') {
      const o = tp.now.best;
      add({ cat: 'now', icon: '🎯', title: `Focus jump: ${o.picks.map((p) => `${p.n}× ${p.name}`).join(' + ')}, then train ${tp.now.sessions} sessions`,
        why: `Focus ${Math.round(tp.F)} → ${o.T} (×${tp.mult.toFixed(2)} → ×${o.mult.toFixed(2)}) ≈ +${Math.round(o.pct * 100)}% stats from your ${tp.E} energy${o.gold ? ` for ${NT.fmtGold(o.gold)}` : ''}. Eat them right before training – extra focus fades at the next quarter hour.`,
        link: 'training-hall', score: 96 });
    } else if (en && en.pct >= 0.8) add({ cat: 'now', icon: '🏋', title: `Train – energy ${en.cur}/${en.max}`, why: `Stats decide every fight and training is the only way to raise them. ${Math.floor(en.cur / 5)} sessions available (5 energy each)${fo && fo.cur > fo.max ? ' – your focus is above max, train before the next quarter hour' : ''}.`, link: 'training-hall', score: 95 - (1 - en.pct) * 30 });
    if (co && co.pct >= 0.8) {
      const sk = input.goals?.skip || {};   // what you don't do is never the target
      const s0 = sk.gather ? null : bestSpot;
      const g0 = sk.hunt ? null : s0 && bestGold && s0.vpc > bestGold.tpc ? bestPay : bestGold;   // gathering beats the best gold hunt: does it beat the best loot too?
      const target = g0 && s0 && s0.vpc > g0.tpc ? `gather at ${s0.spot}` : g0 ? `hunt ${g0.name}` : s0 ? (sk.hunt ? `gather at ${s0.spot}` : `hunt, or gather at ${s0.spot}`) : sk.gather ? 'hunt' : sk.hunt ? 'gather' : 'hunt or gather';
      add({ cat: 'now', icon: '🔥', title: `Spend courage – ${co.cur}/${co.max}: ${target}`, why: 'Courage refills every 5 minutes; a full bar is wasted regen.', link: /gather/.test(target) ? 'gathering' : 'hunting-grounds', score: 90 - (1 - co.pct) * 30, ...(/^hunt /.test(target) && g0 ? at(g0.region) : {}) });
    }
    if (he && he.pct < 0.4 && co && co.cur >= 5) add({ cat: 'now', icon: '❤', title: `Heal before hunting – health ${he.cur}/${he.max}`, why: 'A loss sends you to the Temple to wait. Drink a draught or wait for regen.', link: 'inventory', score: 80 });

    /* 2. guild missions */
    const L = NT.missions && input.guild ? NT.missions.live(input.guild, input.fights, inv) : null;
    if (L && !L.stale) {
      if (L.ready) add({ cat: 'now', icon: '📜', title: `Hand in ${L.ready} guild mission${L.ready > 1 ? 's' : ''}`, why: `Ready now – each pays gold, XP and rank points. Handing in all of today's missions gives a Dawnbreak Elixir.`, link: 'adventurers-guild', score: 92 });
      // the last mission or two of the day come first: all 8 handed in = a Dawnbreak Elixir (a second full Train max)
      const todo = L.missions.filter((x) => !x.handed && !x.ready);
      if (todo.length && todo.length <= 2 && L.total) {
        const m = todo[0], mp = NT.missions.plan(m, { monsters: input.monsters, fights: input.fights, inv, boons: input.boons, terr: input.terr });
        const mon = m.kind === 'hunt' ? B.findMonster(m.target) : null, gi = m.kind === 'gather' ? B.findMaterial(m.target) : null;
        const loc = mon ? at(mon.region, m.target) : gi ? { ...at(gi.region), where: `${gi.spot} (${gi.region})`, link: 'gathering' } : { link: mp.href || 'adventurers-guild' };
        const what = m.kind === 'hunt' ? `slay ${m.need - m.liveHave} more ${m.target}` : m.kind === 'train' ? `${m.need - m.liveHave} more energy of training` : `${m.need - m.liveHave} more ${m.target}`;
        add({ cat: 'now', icon: '📜', title: todo.length === 1 ? `Finish the last Guild mission: ${what}` : `${todo.length} Guild missions left: ${what}${todo[1] ? ' and ' + todo[1].target : ''}`,
          why: `${L.handed}/${L.total} handed in. Finish all of today's missions for a Dawnbreak Elixir (energy, courage, health and focus refilled). ${mp.text}.`,
          score: todo.length === 1 ? 130 : 94, tag: 'Daily', mission: true, ...loc });
      }
      for (const m of L.missions.filter((x) => !x.handed && !x.ready && x.kind === 'hunt')) {
        const h = hunts.find((x) => x.name === m.target); if (h) h.missionLeft = m.need - m.liveHave;
      }
    } else if (L && L.stale) add({ cat: 'missions', icon: '📜', title: "New day – pick up today's guild missions", why: '8 missions a day, reset at midnight UTC.', link: 'adventurers-guild', score: 75 });

    /* 4. hunting */
    if (bestGold) add({ cat: 'hunt', icon: '💰', title: `Best gold: ${bestGold.name}`, why: `≈ ${bestGold.gpc.toFixed(1)}g per courage${bestGold.lootFight ? ` (+ ~${Math.round(bestGold.lootFight)}g loot per fight)` : ''} · ${Math.round(bestGold.win * 100)}% win · ${bestGold.courage} courage${bestGold.useHist ? ` · from your ${bestGold.n} fights` : ' · card estimate'}`, link: 'hunting-grounds', score: 65, data: bestGold, ...at(bestGold.region, bestGold.name) });
    if (bestXp && bestXp !== bestGold) add({ cat: 'hunt', icon: '⭐', title: `Best XP: ${bestXp.name}`, why: `≈ ${bestXp.xpc.toFixed(2)} XP per courage · ${Math.round(bestXp.win * 100)}% win`, link: 'hunting-grounds', score: 58, data: bestXp, ...at(bestXp.region, bestXp.name) });
    const stretch = hunts.filter((h) => h.win >= 0.35 && h.win < 0.6).sort((a, b) => b.gpc - a.gpc)[0];
    if (stretch && (!bestGold || stretch.gpc > bestGold.gpc * 1.3)) add({ cat: 'hunt', icon: '🎯', title: `Train for ${stretch.name}`, why: `Pays ≈ ${stretch.gpc.toFixed(1)}g/courage (vs ${bestGold ? bestGold.gpc.toFixed(1) : '?'}) but only ~${Math.round(stretch.win * 100)}% win. A few more training sessions should make it your best target.`, link: 'training-hall', score: 45 });
    // tracked loot: which monster drops it
    for (const [name, need] of Object.entries(tn)) {
      const missing = need - (have[name] || 0);
      if (missing <= 0 || B.findMaterial(name)) continue;
      const src = hunts.filter((h) => h.drops.some((d) => d.name === name)).sort((a, b) => (b.drops.find((d) => d.name === name).per) - (a.drops.find((d) => d.name === name).per))[0];
      const ls = NT.items.sourceOf(name);
      add({ cat: 'hunt', icon: '💀', title: `Farm ${missing}× ${name} for your tracked recipes`, why: src ? `${src.name} dropped it ${src.drops.find((d) => d.name === name).n}× in ${src.n} fights (${Math.round(src.win * 100)}% win)` : `${ls.text || 'monster loot'}${ls.level && level && ls.level > level + 5 ? ` – Lv ${ls.level}, too high for now: buy it on the Marketplace` : ''}`, link: src ? 'hunting-grounds' : 'market', score: 60, ...(src ? at(src.region, src.name) : {}) });
    }
    // next hunting ground
    const curRegion = B.REGIONS.find((r) => level != null && level >= r.min && level <= r.max) || B.REGIONS[0];
    const nextRegion = B.REGIONS[B.REGIONS.indexOf(curRegion) + 1];
    // only say "move on" when you can actually beat what's left here: every monster of this ground we have numbers for
    // is an easy win (80%+), and we have numbers for most of them. Otherwise it's "Coming up", with what still stands in the way.
    const here = hunts.filter((h) => h.region === curRegion.name && !(h.hurt && h.win < 0.8));   // read while hurt says nothing about too hard
    const regionCount = Object.values(B.MONSTERS).filter((m) => m.region === curRegion.name && !m.boss).length;
    const hard = here.filter((h) => h.win < 0.8).sort((a, b) => a.win - b.win);
    const seenEnough = here.length >= Math.min(3, regionCount) && here.length >= regionCount * 0.6;
    const canMove = nextRegion && seenEnough && !hard.length && (level >= nextRegion.min || here.every((h) => h.win >= 0.9));
    if (nextRegion && level != null) {
      const hardTxt = hard.slice(0, 3).map((h) => `${h.name} (~${Math.round(h.win * 100)}% win)`).join(', ');
      if (canMove) add({ cat: 'hunt', icon: '🧭', title: `Move on to ${nextRegion.name}`, why: `You win 80%+ against every ${curRegion.name} monster we have numbers for (${here.length} of ${regionCount}). Its monsters start at Lv ${nextRegion.min}${nextRegion.boss ? ` and the boss ${nextRegion.boss[0]} is Lv ${nextRegion.boss[1]}` : ''}.`, link: 'travel', score: 62 });
      else if (level >= nextRegion.min - 2) add({ cat: 'hunt', icon: '🧭', tag: 'Coming up', title: `Next hunting ground: ${nextRegion.name}`,
        why: hard.length ? `Not yet: ${hardTxt} ${hard.length > 1 ? 'are' : 'is'} still hard here. Train until you win 80%+ against ${hard.length > 1 ? 'them' : 'it'}, then move on.`
          : !seenEnough ? `Not sure yet: NullTools has win chances for only ${here.length} of ${regionCount} ${curRegion.name} monsters. Open Hunting Grounds so it can read the rest.`
          : `Its monsters start at Lv ${nextRegion.min} – ${nextRegion.min - level} level${nextRegion.min - level > 1 ? 's' : ''} to go.`,
        link: hard.length ? 'training-hall' : 'hunting-grounds', score: 22 });
    }

    /* 5. gathering */
    if (bestSpot) {
      const vsHunt = bestPay ? bestSpot.vpc / bestPay.tpc : null;   // both count what the materials/loot sell for
      add({ cat: 'gather', icon: '⛏', title: `Best gathering: ${bestSpot.main} at ${bestSpot.spot}`, why: `≈ ${bestSpot.vpc.toFixed(1)}g per courage (${bestSpot.skill}, ${bestSpot.courage} courage/gather: about 2× ${bestSpot.main} at ~${NT.fmtGold(bestSpot.mainV)} + a ${Math.round(bestSpot.bonusP * 100)}% chance of ${bestSpot.bonus} at ~${NT.fmtGold(bestSpot.bonusV)})${vsHunt ? ` · ${vsHunt >= 1 ? `beats your best hunt (${bestPay.tpc.toFixed(1)}g/courage with loot)` : `hunting pays more (${bestPay.tpc.toFixed(1)}g/courage with loot) – gather for skill levels and recipes`}` : ''}`, link: 'gathering', score: vsHunt && vsHunt >= 1 ? 64 : 48, data: bestSpot });
    }
    for (const s of openSpots.filter((x) => x.tracked)) {
      const items = s.needFor.map((n) => `${Math.max(0, tn[n] - (have[n] || 0))}× ${n}`).filter((x) => !/^0×/.test(x));
      if (items.length) add({ cat: 'gather', icon: '🎯', title: `Gather ${items.join(', ')} at ${s.spot}`, why: `For your tracked recipes · ${s.skill} ${s.level} · ${s.courage} courage per gather`, link: 'gathering', score: 66 });
    }
    // skill close to the next zone
    const skills = input.skills || {};
    for (const [name, sk] of Object.entries(skills)) {
      const next = gathers.filter((s) => s.skill === name && s.level > (sk.level || 0)).sort((a, b) => a.level - b.level)[0];
      if (!next) continue;
      const gap = next.level - sk.level;
      const uses = [next.main, next.bonus].flatMap((m) => NT.items.usesOf(m, input).map((u) => u.use)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      const needTool = !next.toolOk;
      if (gap <= 5 || uses.length) add({ cat: 'gather', icon: '📈', title: `${name} ${sk.level} → ${next.level} opens ${next.spot}`, why: `${gap} level${gap > 1 ? 's' : ''} to go: ${next.main} / ${next.bonus}${uses.length ? ` – used for ${uses.join(', ')}` : ''}${needTool ? ` · needs a better ${name} tool (see Tools)` : ''}. Merchant value ~${next.mainV}g vs ~${(gathers.find((s) => s.skill === name && s.open) || {}).mainV ?? '?'}g now.`, link: 'gathering', score: gap <= 2 ? 57 : 40 - gap });
      if (sk.condition != null && sk.condition < 25) add({ cat: 'now', icon: '🔧', title: `Repair your ${sk.tool}`, why: `Condition ${sk.condition}% – a broken tool stops ${name} until it's repaired at the Forge${level != null && level < 10 ? ' (free below level 10)' : ''}.`, link: 'shops/blacksmith?forge=tools&skill=' + name.toLowerCase(), score: 78 });
    }

    /* 6. tools */
    if (input.catalog) {
      const plans = NT.items.toolPlan({ catalog: input.catalog, skills, inv, gold: funds, priceOf: input.priceOf });
      for (const p of plans) {
        if (!p.next) continue;
        if (p.ready) add({ cat: 'upgrade', icon: '🛠', title: `Forge ${p.next.name}`, why: `You have every material and ${NT.fmtGold(p.goldNeed)}. Opens ${p.skill} zones ${p.next.zoneMin}–${p.next.zoneMax}${p.zoneGap ? ` (useful from ${p.skill} ${p.next.zoneMin})` : ''}.`, link: `shops/blacksmith?forge=tools&skill=${p.skill.toLowerCase()}`, score: p.zoneGap > 5 ? 45 : 72 });
        else if (p.zoneGap != null && p.zoneGap <= 5) add({ cat: 'upgrade', icon: '🛠', title: `Prepare ${p.next.name} (${p.pct}%)`, why: `${p.skill} ${p.level} – you'll need it at ${p.next.zoneMin}. Missing: ${p.mats.filter((m) => m.miss).map((m) => `${m.miss}× ${m.name}`).join(', ') || 'only gold'}${p.goldMiss ? ` · ${NT.fmtGold(p.goldMiss)} short` : ''}.`, link: 'tool', score: 55 });
      }
    }

    /* 8. money */
    if (inv?.items?.length) {
      let sellG = 0, sellN = 0;
      for (const it of inv.items) {
        if (it.tradable === false || !(/materials|loot/i.test(it.category || '') || it.dropFrom)) continue;
        const a = NT.items.advise(it, input);
        if (a.sell) { sellN += a.sell; sellG += NT.sellPlan(input.priceBy?.[it.name], it, pc, a.sell).total; }
      }
      if (sellG >= 100) add({ cat: 'money', icon: '🪙', title: `Sell ${sellN} spare items for ~${NT.fmtGold(sellG)}`, why: "What merchants and buy orders pay, or a market price backed by real trades. Nothing you track, craft or need for missions – see the Materials tab's “Safe to sell”.", link: 'tierlist', score: 50 + Math.min(20, sellG / 500) });
    }
    if (gold != null && level != null) {
      if (level >= 10 && gold >= 2000) add({ cat: 'money', icon: '🏦', title: `Bank your ${NT.fmtGold(gold)}`, why: 'Gold you carry can be taken by adventurers who beat you; gold in the Bank is safe.', link: 'bank', score: 76 });
      else if (level >= 8 && gold >= 2000) add({ cat: 'money', icon: '🏦', title: 'Newcomer protection ends at level 10', why: `You're Lv ${level} carrying ${NT.fmtGold(gold)} – get used to banking it before then.`, link: 'bank', score: 35 });
    }
    // tracked recipes ready
    for (const t of NT.items.openTracked(input)) {
      if (!t.needs?.length) continue;
      const n = Math.min(...t.needs.map((x) => Math.floor((have[x.name] || 0) / x.qty)));
      const g0 = NT.items.goldOf(t.price) || 0;
      if (n >= 1 && (funds == null || funds >= g0)) add({ cat: 'upgrade', icon: '✅', title: `Make ${t.name} – materials ready`, why: `Tracked · you can make ×${n}${g0 ? ` · ${NT.fmtGold(g0)} each` : ''}`, link: t.path + (t.id ? '#nt-item-' + t.id : ''), score: 68 });
    }

    // armour (25 Dec 2026, ansjo): say so whenever the next armour set is within your gold, materials bought on the Marketplace
    const ns = NT.gear?.nextSet ? NT.gear.nextSet(input) : null;
    if (ns && ns.priced && funds != null && funds >= ns.cost) {
      const buy = ns.mats.filter((m) => m.left), pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`;
      const gain = [ns.dD ? `${pct(ns.dD)} Defense` : '', ns.dE ? `${pct(ns.dE)} Evasion` : ''].filter(Boolean).join(', ');
      add({ cat: 'upgrade', icon: '🛡', title: `Upgrade your armour: tier ${ns.tier} ${ns.weight} set (~${NT.fmtGold(ns.cost)})`,
        why: `${gain} over what you wear now. The set is ${NT.fmtGold(ns.price)} at The Iron Mantle${buy.length ? `; buy ${buy.map((m) => `${m.left}× ${m.name}`).join(', ')} on the Marketplace first (~${NT.fmtGold(buy.reduce((a, m) => a + m.gold, 0))})` : ', and you have the materials'}. Fewer hits land and they hurt less, so you win more and heal less. Pieces can be bought one at a time.`,
        link: `shops/armorer?weight=${ns.weight}`, score: buy.length ? 66 : 72 });
    } else if (!input.arms && level != null && level >= 5) add({ cat: 'upgrade', icon: '🛡', title: 'Open Arms & Armour once', why: 'Then NullTools can tell you when a better armour set is within your gold.', link: 'arms-and-armour', score: 30 });

    /* 9. craft targets – which consumables are worth making, and where their materials come from */
    const crafts = craftTargets(input, { have, hunts, gathers, level, tp, hj });
    for (const c of crafts.filter((x) => x.tracked).slice(0, 2)) {
      if (c.ready) continue;   // "materials ready" is covered by tracked recipes / the craft list itself
      const m = c.missing[0];
      if (m) add({ cat: 'craft', icon: c.icon, title: `${c.r.name}: get ${m.miss}× ${m.name}`, why: `${c.effect} · ${m.where}${c.missing.length > 1 ? ` · +${c.missing.length - 1} more material${c.missing.length > 2 ? 's' : ''}` : ''}`, link: m.link, score: 64 });
    }

    if (tp?.prog && tp.prog.canBuy) add({ cat: 'upgrade', icon: '🏋', title: `Learn ${tp.prog.name} (${NT.fmtGold(tp.prog.price)})`, why: `+${Math.round(tp.prog.gain * 100)}% on every training session from now on – worth more than any one focus jump. Uses gold you carry first, then your bank.`, link: 'training-hall', score: 74 });

    // what comes before all of this: the way to the next jump, a boss, missions about to run out (shared/nextup.js)
    const steps = NT.nextUp.build({ pc: input, recs, now, hj, tp, L, hunts, openSpots, bestGold, funds, have, at });

    // one-line versions for the lists (the full reason stays in the hover text)
    for (const r of recs) {
      if (r.short) continue;
      if (r.icon === '💰' && r.data) r.short = `${r.data.gpc.toFixed(1)}g per courage · ${Math.round(r.data.win * 100)}% win`;
      else if (r.icon === '⭐' && r.data) r.short = `${r.data.xpc.toFixed(2)} XP per courage · ${Math.round(r.data.win * 100)}% win`;
      else if (r.icon === '⛏' && r.data) r.short = `${r.data.vpc.toFixed(1)}g per courage · ${r.data.skill} ${r.data.level}`;
      else if (r.icon === '🏋' && /^Train/.test(r.title)) r.short = `${Math.floor((en?.cur || 0) / 5)} sessions ready`;
      else if (/^Spend courage/.test(r.title)) r.short = 'A full bar wastes regen – it refills every 5 minutes';
      else if (r.icon === '🪙') r.short = 'Spare items nothing you track or craft needs';
    }
    steer(recs, input.goals);
    recs.sort((a, b) => (b.top || 0) - (a.top || 0) || b.score - a.score);
    NT.nextUp.packFirst(recs, input, recKey);
    const route = NT.nextUp.route(recs, steps);
    const nextHunt = recs.find((r) => r.icon === '🧭') || null;
    return { recs, route, hunts, gathers, crafts, train: tp, jump: hj, level, region: curRegion, nextRegion, nextHunt };
  }

  /* ---------- how a suggestion looks: one colour per category ---------- */
  const CAT = { now: 'Now', hunt: 'Hunt', gather: 'Gather', craft: 'Craft', missions: 'Mission', upgrade: 'Upgrade', deeds: 'Deed', money: 'Gold' };
  const CAT_VAR = { now: 'cnow', hunt: 'chunt', gather: 'cgath', craft: 'cdeed', missions: 'cmis', upgrade: 'cupg', deeds: 'cdeed', money: 'cmon' };
  // "Iron Body (54%)" → { t: 'Iron Body', pct: 54 }
  const splitPct = (title) => { const m = String(title).match(/^(.*?)\s*\((\d{1,3})%\)\s*$/); return m ? { t: m[1], pct: Math.min(100, +m[2]) } : { t: String(title), pct: null }; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // gold amounts in the explanation read as numbers, not as prose
  const whyHtml = (why) => esc(why).replace(/(~|≈ ?)?\d[\d,.]*g\b/g, '<b class="nt-gd">$&</b>');
  // icon chip + title (+ progress bar) + "Category · why" – shared by the window, popup and hub
  // first clause of a long reason: up to the first sentence, dash or dot after 20 characters, never past `max`
  function clipWhy(t, max = 90) {
    t = String(t || '');
    let cut = -1;
    for (const sep of ['. ', ' – ', ' · ', '; ']) { const i = t.indexOf(sep, 20); if (i > 0 && (cut < 0 || i < cut)) cut = i; }
    let x = cut > 0 ? t.slice(0, cut).replace(/[.:]$/, '') : t;
    if (x.length > max) x = x.slice(0, x.lastIndexOf(' ', max - 1)) + '…';
    return x;
  }
  function recParts(r, opt = {}) {
    const { t, pct } = splitPct(r.title);
    const why = opt.full ? r.why : (r.short || clipWhy(r.why, opt.max || 90));
    return {
      icon: `<span class="nt-ci">${r.icon}</span>`,
      title: `${r.tag ? `<span class="nt-tag">${esc(r.tag)}</span>` : ''}<b class="nt-tt">${esc(t)}${pct != null ? ` <span class="nt-pc">${pct}%</span>` : ''}</b>` + (pct != null ? `<span class="nt-pb"><i style="width:${pct}%"></i></span>` : '') + (r.where ? `<small class="nt-where">📍 ${esc(r.where)} · ${esc(r.walk || '')}</small>` : ''),
      why: `<small class="nt-why">${opt.noCat ? '' : `<span class="nt-cat">${CAT[r.cat] || ''}</span>`}${whyHtml(why)}</small>`,
    };
  }
  const CAT_CSS = '[data-cat]{--cc:var(--act)}' + Object.entries(CAT_VAR).map(([k, v]) => `[data-cat="${k}"]{--cc:var(--${v})}`).join('') + `
.nt-ci{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;flex:none;color:var(--cc);font-size:15px;line-height:1;
  background:color-mix(in srgb,var(--cc) 15%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--cc) 32%,transparent)}
.nt-ci .ni{width:17px !important;height:17px !important}
.nt-tt{color:var(--text);font-weight:600} .nt-pc{color:var(--cc);font-weight:700;font-variant-numeric:tabular-nums}
.nt-pb{display:block;height:3px;border-radius:2px;background:var(--line2);margin:3px 0 2px;overflow:hidden;max-width:180px} .nt-pb i{display:block;height:100%;background:var(--cc);border-radius:2px}
.nt-why{color:var(--soft2)} .nt-why .nt-gd{color:var(--soft);font-weight:600}
.nt-tag{display:inline-block;align-self:flex-start;margin-right:5px;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:0 5px;border-radius:6px;color:var(--soft2);border:1px solid var(--line2);vertical-align:1px}
.nt-where{display:block;color:var(--soft);font-weight:600;font-size:.92em;margin:1px 0}
.nt-cat{color:var(--cc);font-weight:600} .nt-cat:not(:empty)::after{content:" · ";color:var(--dim);font-weight:400}`;

  NT.planner = { setFps, fpsInfo, tolPointGold, monsterCard, winOf, tolLimit, bonusChance, gatherCourage, kitKey, fmtG, jumpsBeforeLimit, jumpCardHtml, kitPresets, kitAfter, boosterOf, jumpReadyAt, PRIO, SKIP, GOAL_PRIO, prioOf, recKey, areaOf, steer, slotsFor, infoHtml, jumpPlanner, jumpHtml, PROGRAMMES, calcTraining, calcJump, trainHtml, focusMult, trainGain, cheapestSweets, trainingPlan, FAM_LABEL, craftTargets, CAT, CAT_VAR, CAT_CSS, recParts, splitPct, plan, huntTable, gatherTable, toolTierOf, toolMaxZone, ZONE_MERCHANT };
})(typeof self !== 'undefined' ? self : this);
