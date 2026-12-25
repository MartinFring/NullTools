/* NullTools – fight model: your win chance against a monster, and how much training gets you to a target.
 * Plays a fight out many times with the wiki's rules (wiki/battles, read 25 Dec 2026):
 *   - hit chance from Accuracy against Evasion, damage from Strength against Defense (the wiki's tables, log-log between
 *     the points), a blow varies 80–120 %, a critical hit is 10 % for ×1.75, at most 50 rounds against a monster;
 *   - you act first each turn, then the monster strikes back;
 *   - battle stats: your trained stats plus weapon, armour, school and Boons (the Training Hall's "In battle").
 * Martial school abilities (wiki/martial-schools) come from the Training Hall's own lines for your rank, so they follow
 * your rank: Polearm opening blow, Greatsword executioner, Maul stun and Defense smash, Bow free shots, Sword & Shield
 * block, Twin Axes two strikes and bleeding, Dagger critical hits, Unarmed Momentum. Checked against the game's own % on
 * the Wildwood monster cards (25 Dec 2026): 0–6 points under the game, i.e. on the careful side.
 * Plain data in, plain data out; a fixed seed makes the same question give the same answer. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});

  const HIT = [[0.1, 0.01], [0.25, 0.07], [0.5, 0.23], [1, 0.55], [2, 0.83], [4, 0.95], [10, 0.99], [100, 0.999], [1000, 0.999]];
  const DMG = [[0.1, 0.04], [0.25, 0.18], [0.5, 0.5], [1, 1], [2, 1.41], [4, 2], [10, 3.16], [100, 10], [1000, 32]];
  const BASE = [[100, 28], [1000, 54], [10000, 103], [1e5, 196], [1e6, 373]];   // a blow against equal Defense
  const STATS = { S: 'Strength', D: 'Defense', A: 'Accuracy', E: 'Evasion' };
  const ROUNDS = 50;

  // log-log through the table's points, carried on past both ends
  function interp(pts, r) {
    const x = Math.log(Math.max(r, 1e-9));
    let i = 0;
    while (i < pts.length - 2 && x > Math.log(pts[i + 1][0])) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const t = (x - Math.log(x0)) / (Math.log(x1) - Math.log(x0));
    return Math.exp(Math.log(y0) + t * (Math.log(y1) - Math.log(y0)));
  }
  const hitChance = (acc, eva) => Math.min(0.999, interp(HIT, acc / Math.max(1, eva)));
  const blow = (str, def) => interp(BASE, Math.max(1, str)) * interp(DMG, Math.max(1, str) / Math.max(1, def));

  /* What your school does in a fight, read from its "Strengths" lines in the Training Hall (your rank's numbers).
   * Stat percentages ("+15% Strength in battle") are already in your battle stats and are skipped here.
   * Returns { name, opening, dmg, exec, stun, smash, shots, block, twin, twinX, bleed, critP, critX, mom, momMax, missed } –
   * missed: abilities the school has that NullTools could not read, so the win chance leaves them out. */
  /* school = parseTraining's school (its lines count only while you hold its weapon); echoes = mastery echoes, which work in
   * every fight. The school you use works in full instead of its own echo. */
  function abilities(school, echoes) {
    const active = !!school && school.active !== false;
    const a = { name: active ? school.name || '' : '', opening: 1, dmg: 1, exec: 0, stun: 0, smash: 0, shots: 0, block: 0, twin: false, twinX: 1, bleed: 0, critP: 0.1, critX: 1.75, mom: 0, momMax: 0, missed: [], echoes: [] };
    const lines = active ? [...(school.traits || [])] : [];
    for (const e of echoes || []) {
      if (active && e.school === school.name) continue;
      a.echoes.push(e.school);
      lines.push(...String(e.text).split(/,\s*(?:and\s+|(?=\+))/));
    }
    if (!lines.length) return a;
    const pct = (t, re) => { const m = t.match(re); return m ? parseFloat(m[1]) / 100 : null; };
    const WORD = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
    for (const raw of lines) {
      const t = raw.toLowerCase().replace(/\u2212/g, '-');
      if (/in battle\s*$/.test(t) && !/damage/.test(t)) continue;            // a stat %: already in the battle stats
      let v, m;
      if (/opening/.test(t)) {
        if ((m = t.match(/[×x]\s*([\d.]+)/))) a.opening = +m[1];
        else if ((v = pct(t, /\+?([\d.]+)%/)) != null) a.opening = 1 + v;
        if ((v = pct(t, /\+?([\d.]+)%\s*damage against bosses/)) != null) a.boss = v;
        continue;
      }
      if (/below half health/.test(t) && (v = pct(t, /\+?([\d.]+)%/)) != null) { a.exec = v; continue; }
      if (/stun/.test(t) || /smash/.test(t)) {
        if ((v = pct(t, /([\d.]+)%[^.%]*stun/)) != null || (v = pct(t, /stun[^.%]*?([\d.]+)%/)) != null) a.stun = v;
        if ((v = pct(t, /smash\w*[^.%]*?([\d.]+)%/)) != null) a.smash = v;
        continue;
      }
      if (/free shot/.test(t)) { m = t.match(/(\d+|an?|one|two|three|four)\s+free shot/); a.shots = m ? (+m[1] || WORD[m[1]] || 1) : 1; continue; }
      if (/block/.test(t) && (v = pct(t, /([\d.]+)%/)) != null) { a.block = v; continue; }
      if (/bleed/.test(t) && (v = pct(t, /([\d.]+)%[^.%]*bleed/)) != null) { a.bleed = v; continue; }
      if (/two strikes|strikes? (?:twice|two)/.test(t)) { a.twin = true; if ((v = pct(t, /([\d.]+)%\s*(?:of a normal blow|damage|each)/)) != null) a.twinX = v; continue; }
      if (/critical/.test(t)) {
        if ((m = t.match(/[×x]\s*([\d.]+)/))) a.critX = +m[1];
        if ((v = pct(t, /\+([\d.]+)%\s*critical hit chance/)) != null) a.critP = 0.1 + v;
        else if ((v = pct(t, /([\d.]+)%\s*(?:of your hits|critical)/)) != null) a.critP = v;
        else if (/a third of your hits/.test(t)) a.critP = 1 / 3;
        continue;
      }
      if (/momentum|in a row/.test(t)) { a.mom = pct(t, /\+?([\d.]+)%[^,]*in a row/) || 0; a.momMax = pct(t, /up to \+?([\d.]+)%/) || 0; continue; }
      if (/damage/.test(t) && !/against|below|boss/.test(t) && (v = pct(t, /\+([\d.]+)%/)) != null) { a.dmg *= 1 + v; continue; }
    }
    // abilities the school has (wiki/martial-schools) that its lines didn't give us
    const want = { Polearm: ['opening', 'first blow'], Greatsword: ['exec', 'executioner'], Maul: ['stun', 'stun'], Bow: ['shots', 'free shots'],
      'Sword & Shield': ['block', 'block'], 'Twin Axes': ['twin', 'two strikes'], Unarmed: ['mom', 'Momentum'] }[a.name];
    if (want && (a[want[0]] === 0 || a[want[0]] === false || (want[0] === 'opening' && a.opening === 1))) a.missed.push(want[1]);
    if (a.name === 'Twin Axes' && a.twin && a.twinX === 1) { a.twinX = 0.6; a.guess = 'Twin Axes strike damage'; }   // not on the page: an estimate
    if (a.name === 'Twin Axes' && !a.twin) { a.twin = true; a.twinX = 0.6; a.guess = 'Twin Axes strike damage'; }
    return a;
  }

  // a small seeded random number generator (mulberry32): the same seed plays the same fights
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* Play n fights. me = { S, D, A, E, hp, ab (abilities) }, mo = { S, D, A, E, hp }.
   * Returns { win, lost: share of your health a won fight costs on average } */
  function simulate(me, mo, n = 1500, seed = 7) {
    const R = rng(seed), ab = me.ab || abilities(null);
    const pHit = hitChance(me.A, mo.E), mHit = hitChance(mo.A, me.E);
    const pBlow = blow(me.S, mo.D * (1 - ab.smash)) * ab.dmg, mBlow = blow(mo.S, me.D);
    const strikes = ab.twin ? 2 : 1, sx = ab.twin ? ab.twinX : 1;
    let wins = 0, lostSum = 0;
    for (let f = 0; f < n; f++) {
      let a = me.hp, b = mo.hp, stunned = false, run = 0;
      const bleed = [];   // damage still to come, one entry per coming turn
      const strike = (first) => {
        if (R() >= pHit) { run = 0; return; }
        let d = pBlow * sx * (0.8 + 0.4 * R());
        if (R() < ab.critP) d *= ab.critX;
        if (first) d *= ab.opening;
        if (ab.exec && b < mo.hp / 2) d *= 1 + ab.exec;
        if (ab.mom) { d *= 1 + Math.min(ab.momMax || Infinity, ab.mom * run); run++; }
        b -= d;
        if (ab.bleed && R() < ab.bleed) for (let k = 0; k < 3; k++) bleed[k] = (bleed[k] || 0) + 0.3 * d;
        if (ab.stun && R() < ab.stun) stunned = true;
      };
      for (let s = 0; s < ab.shots && b > 0; s++) strike(false);   // free bow shots while it closes in
      let first = true;
      for (let r = 0; r < ROUNDS && b > 0 && a > 0; r++) {
        for (let k = 0; k < strikes && b > 0; k++) { strike(first); first = false; }
        if (bleed.length) b -= bleed.shift() || 0;
        if (b <= 0) break;
        if (stunned) { stunned = false; continue; }
        if (R() < mHit) {
          let d = mBlow * (0.8 + 0.4 * R());
          if (R() < 0.1) d *= 1.75;
          if (ab.block && R() < ab.block) d /= 2;
          a -= d;
        }
      }
      if (b <= 0 && a > 0) { wins++; lostSum += (me.hp - a) / me.hp; }
    }
    return { win: wins / n, lost: wins ? lostSum / wins : 1 };
  }

  /* You in a fight, from the Player context: battle stats and school from the Training Hall, health from the top bar.
   * Returns { me, mult, gain } or { missing: [what to open] } */
  function meOf(pc, hpNow) {
    const t = pc.train, missing = [];
    const bt = t?.battle, hp = pc.snap?.bars?.health?.max || hpNow;
    if (!bt || !['Strength', 'Defense', 'Accuracy', 'Evasion'].every((k) => bt[k] > 0)) missing.push('training');
    if (!(hp > 0)) missing.push('health');
    if (missing.length) return { missing };
    const me = { S: bt.Strength, D: bt.Defense, A: bt.Accuracy, E: bt.Evasion, hp, ab: abilities(t.school, t.echoes) };
    // how much one trained point is worth in battle (weapon, armour, school and Boons add a % on top)
    const mult = {};
    for (const [k, name] of Object.entries(STATS)) mult[k] = t.stats?.[name] > 0 ? bt[name] / t.stats[name] : 1;
    return { me, mult, gain: t.gain > 0 ? t.gain : null };
  }

  /* Trained points of one stat to reach the target win chance, or null when no amount gets there (or it's absurd). */
  function addTo(me, mo, stat, mult, target, n = 900) {
    const at = (x) => simulate({ ...me, [stat]: me[stat] + x * mult }, mo, n).win >= target;
    if (at(0)) return 0;
    const cap = Math.max(1e6, me[stat] * 60);
    let lo = 0, hi = Math.max(20, me[stat] * 0.05);
    while (!at(hi)) { lo = hi; hi *= 2; if (hi > cap) return null; }
    for (let i = 0; i < 12 && hi - lo > Math.max(10, hi * 0.01); i++) { const mid = (lo + hi) / 2; if (at(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  // 2,834 → 2,900 (two figures, rounded up so the target is really reached)
  const roundUp = (x) => { if (x < 100) return Math.ceil(x / 10) * 10; const p = 10 ** (Math.floor(Math.log10(x)) - 1); return Math.ceil(x / p) * p; };

  /* Get stronger: which stat gets you to the target fastest against your next-step monsters.
   * opts: { pin (a monster name you chose), target (default 0.95), max (targets shown, default 3), hp, level (max health and level, when
   *   the Player context has no snapshot yet) }
   * Next step: the nearest monsters above the strongest one you already beat at the target (any hunting ground, bosses
   * left out, at most 10 levels above you), or the monster you pinned first.
   * Returns { missing } when the Training Hall or your health hasn't been read, else
   * { safe, targets: [{ mo, today, game, model, lost, best: { stat, add, sessions }, alts: [...] }], note } */
  function stronger(pc, opts = {}) {
    const target = opts.target || 0.95, M = g.NT_MONSTERS;
    if (!M) return { missing: ['monsters'] };
    const you = meOf(pc, opts.hp);
    if (you.missing) return { missing: you.missing };
    const { me, mult, gain } = you, level = pc.snap?.level || opts.level || 1;
    // the game's own % at full health, when NullTools has read the monster card
    const gameWin = (name) => { const c = pc.monsters?.[name]; const w = c?.winFull ?? c?.win; return w != null ? w : null; };
    const pool = M.all().filter((m) => !m.boss && m.level != null).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    const won = (m) => { const gw = gameWin(m.name); return gw != null ? gw >= target : simulate(me, m, 300).win >= target; };
    let safe = null;
    for (const m of pool) if (won(m)) safe = m;
    const pinned = opts.pin ? M.statsOf(opts.pin) : null;
    const picks = pool.filter((m) => (!safe || m.level >= safe.level) && m !== safe && m.level <= level + 10 && m.name !== pinned?.name && !won(m)).slice(0, opts.max || 3);
    if (pinned) picks.unshift(pinned);
    const targets = picks.slice(0, opts.max || 3).map((mo) => {
      const sim = simulate(me, mo, 1500), game = gameWin(mo.name);
      const rows = [];
      for (const k of Object.keys(STATS)) {
        const add = addTo(me, mo, k, mult[k], target);
        if (add == null) continue;
        const a = roundUp(add);
        rows.push({ stat: STATS[k], key: k, add: a, sessions: gain ? Math.ceil(a / gain) : null });
      }
      rows.sort((x, y) => x.add - y.add);
      // what a won fight costs you at the target, with the fastest stat trained
      const b = rows[0], after = b && b.add > 0 ? simulate({ ...me, [b.key]: me[b.key] + b.add * mult[b.key] }, mo, 1500) : sim;
      return { mo, model: sim.win, game, today: game ?? sim.win, lost: after.lost, best: b || null, alts: rows.slice(1), done: !!(b && b.add === 0), pinned: mo === pinned };
    });
    const ab = me.ab, notes = [];
    if (ab.missed.length) notes.push(`Your ${ab.name} ${ab.missed.join(', ')} isn't counted: NullTools couldn't read it in the Training Hall.`);
    if (ab.guess) notes.push(`${ab.guess} is an estimate.`);
    if (pc.train.school && pc.train.school.active === false) notes.push('Your school isn\'t active (no school weapon in hand), so its abilities aren\'t counted.');
    return { safe, targets, target, notes, at: pc.train.at };
  }

  NT.fight = { HIT, DMG, BASE, interp, hitChance, blow, abilities, simulate, meOf, addTo, roundUp, stronger };
})(typeof self !== 'undefined' ? self : this);
