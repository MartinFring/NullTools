/* NullTools – goals: one main goal (reach the next hunting ground, reach a level, save gold for something) and the maths behind it.
 * Pure functions on NT.goals, so the window, popup and Library share them and tests can run them without a page.
 * Game numbers from the wiki (checked 2026-12-06): lodgings, training-hall, levels, travel. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});

  // wiki/lodgings: home, max focus, price, upkeep a day. Moving trades your home (and improvements) in at 75% of what you paid.
  const HOMES = [['Cot in the Common Hall', 100, 0, 0], ['Room at the Copper Kettle', 150, 100e3, 1000], ['Terrace House', 250, 600e3, 3000], ['Townhouse', 400, 2e6, 8000],
    ["Merchant's House", 600, 5e6, 15e3], ['Grand Townhouse on Lantern Row', 900, 12e6, 30e3], ['Parkside Mansion', 1400, 30e6, 60e3],
    ['Walled Estate in the Old Quarter', 2000, 70e6, 110e3], ['High Hall on Crown Hill', 3000, 150e6, 200e3], ['The Sunspire above Crown Hill', 4500, 350e6, 400e3]]
    .map(([name, focus, price, upkeep]) => ({ name, focus, price, upkeep }));
  const homeBy = (name) => HOMES.find((h) => h.name === name) || null;
  // wiki/levels: XP to the next level at some levels; the rest follows the same curve (log-linear between the points)
  const XP_NEXT = [[1, 90], [2, 177], [5, 495], [10, 1466], [25, 8983], [50, 38481], [75, 86007], [99, 139000]];
  function xpToNext(lv) {
    if (lv >= 100) return Infinity;
    for (let i = 1; i < XP_NEXT.length; i++) {
      const [l1, x1] = XP_NEXT[i], [l0, x0] = XP_NEXT[i - 1];
      if (lv <= l1) return Math.round(Math.exp(Math.log(x0) + ((lv - l0) / (l1 - l0)) * (Math.log(x1) - Math.log(x0))));
    }
    return XP_NEXT[XP_NEXT.length - 1][1];
  }
  // XP still needed from where you are now to the start of level `target`
  function xpTo(target, level, xp) {
    if (!level || target <= level) return 0;
    let need = xp?.max ? Math.max(0, xp.max - (xp.cur || 0)) : xpToNext(level);
    for (let l = level + 1; l < target; l++) need += xpToNext(l);
    return need;
  }
  // what a bar gives back per day (energy 5 per 15 min, courage per the game's own numbers)
  const perDay = (bar) => (bar?.per && bar?.every ? bar.per * (86400 / bar.every) : null);

  /* Where gold buys the most training: the next training programme, a better home, or a happy jump every day.
   * Everything is in "sessions' worth" per day: one training session at ×1 focus and your current programme = 1.
   * in: { maxFocus, home (name), prog (×), energyMax, energyDay, jump (planner's best kit: { extra, cost }), gold,
   *       pts (the Player context's focus points; without it the ones setFocusPoints stored) }
   * Assumes you train all your energy each day at full natural focus. */
  function statOptions(c) {
    const P = NT.planner; if (!P || !c.maxFocus) return null;
    const k = c.prog || 1, Emax = c.energyMax || 100, sessDay = (c.energyDay || 480) / 5;
    const pts = c.pts || undefined, avg = (F) => { const t = P.trainGain(Emax, F, pts); return t.n ? t.g / t.n : P.focusMult(F, pts); };
    const base = sessDay * avg(c.maxFocus) * k;
    const opts = [];
    // the next programme: same focus, bigger multiplier, paid once
    const pi = P.PROGRAMMES.findIndex(([, m]) => Math.abs(m - k) < 0.01);
    const np = pi >= 0 ? P.PROGRAMMES[pi + 1] : null;
    if (np) opts.push({ kind: 'prog', name: np[0], price: np[2], upkeep: 0, extraDay: sessDay * avg(c.maxFocus) * (np[1] - k), note: `${np[1]}× gains instead of ${k}×` });
    // the next homes: more natural focus; you pay the price minus 75% of the home you trade in, and upkeep every day
    const cur = homeBy(c.home);   // unknown until you open Lodgings once
    if (cur) {
      const boon = Math.max(0, c.maxFocus - cur.focus), trade = 0.75 * cur.price;
      for (const h of HOMES.filter((x) => x.focus > cur.focus).slice(0, 2)) {
        const F = boon + h.focus;
        opts.push({ kind: 'home', name: h.name, price: Math.max(0, h.price - trade), upkeep: h.upkeep - cur.upkeep, extraDay: sessDay * (avg(F) - avg(c.maxFocus)) * k, note: `max focus ${c.maxFocus} → ${F}` });
      }
    }
    // a happy jump a day (one booster cooldown a day): the planner's kit
    if (c.jump?.extra > 0) opts.push({ kind: 'jump', name: 'Happy jump every day', price: 0, upkeep: c.jump.cost, extraDay: c.jump.extra * k, note: 'the planner\'s kit, once per booster cooldown' });
    // gold per extra session over 30 days: what you pay up front plus 30 days of daily costs, for 30 days of extra training
    for (const o of opts) {
      o.pct = base ? o.extraDay / base : 0;
      o.per30 = o.extraDay > 0 ? (o.price + 30 * o.upkeep) / (30 * o.extraDay) : Infinity;
      o.afford = c.gold != null && o.price <= c.gold;
    }
    const ranked = opts.filter((o) => o.extraDay > 0).sort((a, b) => a.per30 - b.per30);
    return { base, sessDay, opts: ranked, best: ranked[0] || null, homeKnown: !!cur };
  }

  /* the main goal, spelled out. g = { type: 'zone' | 'level' | 'gold', level, gold, label }
   * ctx = { level, xp, bars, gold (on hand), hunts, region, nextRegion, stat (statOptions result), pc (the Player context: travel) } */
  function plan(g, ctx) {
    const out = { type: g?.type || null, steps: [], facts: [], unknown: [] };
    const cDay = perDay(ctx.bars?.courage);
    const safe = (ctx.hunts || []).filter((h) => h.win >= 0.6);
    const bestG = safe[0] || null, bestX = [...safe].sort((a, b) => b.xpc - a.xpc)[0] || null;
    if (!g?.type) return out;
    if (g.type === 'zone') {
      const reg = ctx.region, nx = ctx.nextRegion;
      out.title = nx ? `Reach ${nx.name}` : 'Reach the next hunting ground';
      const here = (ctx.hunts || []).filter((h) => h.region === reg?.name), hard = here.filter((h) => h.win < 0.8).sort((a, b) => a.win - b.win);
      if (!nx) { out.facts.push('You are in the last hunting ground.'); return out; }
      if (!here.length) out.unknown.push(`NullTools has no win chances for ${reg?.name || 'your hunting ground'} yet. Open Hunting Grounds there once.`);
      else if (hard.length) out.facts.push(`Still hard here: ${hard.slice(0, 4).map((h) => `${h.name} ~${Math.round(h.win * 100)}%`).join(', ')}. Move on when you win 80%+ against all of them.`);
      else out.facts.push(`You win 80%+ against every ${reg.name} monster NullTools has seen. You're ready for ${nx.name} (${NT_B()?.travelMin?.(nx.name, ctx.pc) ?? '?'} min from the city).`);
      out.steps.push({ k: 'train', t: 'Train all your energy every day', s: 'Stats are the only thing that wins fights. Levels don\'t make you stronger.' });
      if (ctx.stat?.best) out.steps.push({ k: 'gold', t: `Best use of gold for stats: ${ctx.stat.best.name}`, s: statLine(ctx.stat.best) });
      if (bestG) out.steps.push({ k: 'hunt', t: `Spend courage on ${bestG.name}`, s: `≈ ${bestG.gpc.toFixed(1)}g per courage to pay for training, ${Math.round(bestG.win * 100)}% win` });
      out.unknown.push('How much training a monster needs can\'t be read from the game. NullTools watches your win chances rise as you train.');
    } else if (g.type === 'level') {
      const target = Math.max((ctx.level || 1) + 1, +g.level || 0);
      out.title = `Reach level ${target}`;
      const need = xpTo(target, ctx.level, ctx.xp);
      out.facts.push(`${fmt(need)} XP to go${ctx.xp?.max ? '' : ' (estimate from the wiki\'s level table)'}.`);
      if (bestX && cDay) {
        const day = bestX.xpc * cDay; out.days = need / day;
        out.facts.push(`All your courage on ${bestX.name}: ≈ ${fmt(day)} XP a day → about ${days(out.days)}.`);
        out.steps.push({ k: 'hunt', t: `Hunt ${bestX.name}`, s: `${bestX.xpc.toFixed(2)} XP per courage, ${Math.round(bestX.win * 100)}% win`, where: bestX.region });
      } else out.unknown.push('No XP numbers yet: open Hunting Grounds so NullTools can read the monster cards.');
      out.steps.push({ k: 'missions', t: 'Hand in your guild missions', s: 'They pay XP on top of the hunting you do anyway.' });
    } else if (g.type === 'gold') {
      const target = +g.gold || 0, have = ctx.gold || 0, left = Math.max(0, target - have);
      out.title = `Save ${gold(target)}${g.label ? ' for ' + g.label : ''}`;
      out.facts.push(left ? `${gold(have)} of ${gold(target)} · ${gold(left)} to go.` : `You have it: ${gold(have)} of ${gold(target)}.`);
      if (left && bestG && cDay) {
        const day = (bestG.tpc ?? bestG.gpc) * cDay; out.days = left / day;
        out.facts.push(`All your courage on ${bestG.name}: ≈ ${gold(day)} a day → about ${days(out.days)}.`);
        out.steps.push({ k: 'hunt', t: `Hunt ${bestG.name}`, s: `${(bestG.tpc ?? bestG.gpc).toFixed(1)}g per courage incl. loot, ${Math.round(bestG.win * 100)}% win`, where: bestG.region });
      } else if (left) out.unknown.push('No gold numbers yet: open Hunting Grounds so NullTools can read the monster cards.');
      if (left) out.steps.push({ k: 'sell', t: 'Sell what you don\'t need', s: 'Items › Sell or keep lists what is safe to sell and where.' });
      if (g.home) { const h = homeBy(g.home); if (h?.upkeep) out.facts.push(`${g.home} costs ${gold(h.upkeep)} upkeep a day after you buy it: keep that much coming in.`); }
    }
    return out;
  }
  const NT_B = () => g.NT_BESTIARY;
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'm' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en'));
  const gold = (n) => fmt(n) + (n >= 1e4 ? '' : 'g');   // the game writes 100k and 1,000g
  const days = (d) => (d < 1 ? 'less than a day' : d < 1.5 ? '1 day' : d < 60 ? `${Math.round(d)} days` : `${Math.round(d / 30)} months`);
  const statLine = (o) => `+${Math.round(o.pct * 100)}% training a day for ${o.price ? gold(o.price) : ''}${o.price && o.upkeep ? ' + ' : ''}${o.upkeep ? gold(o.upkeep) + ' a day' : ''} · ${o.note}`;

  NT.goals = { HOMES, homeBy, xpToNext, xpTo, perDay, statOptions, plan, statLine, fmt, gold, days };
})(typeof self !== 'undefined' ? self : this);
