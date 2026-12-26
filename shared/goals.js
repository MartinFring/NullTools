/* NullTools – goals: one main goal (reach the next hunting ground, reach a level, save gold for something) and the maths behind it.
 * Pure functions on NT.goals, so the window, popup and Library share them and tests can run them without a page.
 * Game numbers from the wiki (checked 2026-12-06): lodgings, training-hall, levels, travel. */
(function (g) {
  'use strict';
  const NT = (g.NT = g.NT || {});

  // homes and improvements live in shared/home.js (loaded first)
  const HOMES = NT.home.HOMES, homeBy = NT.home.homeBy;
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
  const perDay = NT.barPerDay;

  /* Where gold buys the most training: the next training programme, an improvement to your home, a better home, or a
   * happy jump every day. Everything is in "sessions' worth" per day: one training session at ×1 focus and your current
   * programme = 1.
   * in: { maxFocus, home (the stored nt_home record, or a home's name), prog (×), energyMax, energyDay, jump (planner's best
   *   kit: { extra, cost }), gold }
   * Assumes you train all your energy each day at full natural focus. What an option costs over 30 days is the part of its
   * price you don't get back (a programme: all of it; a home or improvement: the 25% lost when you move or sell) plus 30
   * days of daily costs (ansjo, 25 Dec 2026). price = what you pay now, for "Save for it" and "you can afford it". */
  function statOptions(c) {
    const P = NT.planner; if (!P || !c.maxFocus) return null;
    const k = c.prog || 1, Emax = c.energyMax || 100, sessDay = (c.energyDay || 480) / 5;
    const avg = (F) => { const t = P.trainGain(Emax, F); return t.n ? t.g / t.n : P.focusMult(F); };
    const base = sessDay * avg(c.maxFocus) * k;
    const opts = [];
    // the next programme: same focus, bigger multiplier, paid once
    const pi = P.PROGRAMMES.findIndex(([, m]) => Math.abs(m - k) < 0.01);
    const np = pi >= 0 ? P.PROGRAMMES[pi + 1] : null;
    if (np) opts.push({ kind: 'prog', name: np[0], price: np[2], lost: np[2], upkeep: 0, extraDay: sessDay * avg(c.maxFocus) * (np[1] - k), note: `${np[1]}× gains instead of ${k}×` });
    // improvements left and the next two homes (shared/home.js): known once you open Lodgings
    const rec = typeof c.home === 'string' ? { name: c.home } : c.home || null;
    const cur = homeBy(rec?.name), noGain = [];
    for (const o of NT.home.options(rec, c.maxFocus)) {
      const extraDay = sessDay * (avg(o.focus) - avg(c.maxFocus)) * k;
      if (o.kind === 'home' && o.add <= 0) { noGain.push(o.name); continue; }
      opts.push({ ...o, price: o.cash, extraDay, note: `max focus ${fmt(c.maxFocus)} → ${fmt(o.focus)}` });
    }
    // a happy jump a day (one booster cooldown a day): the planner's kit
    if (c.jump?.extra > 0) opts.push({ kind: 'jump', name: 'Happy jump every day', price: 0, lost: 0, upkeep: c.jump.cost, extraDay: c.jump.extra * k, note: 'the planner\'s kit, once per booster cooldown' });
    // gold per extra session over 30 days: what you don't get back plus 30 days of daily costs, for 30 days of extra training
    for (const o of opts) {
      o.pct = base ? o.extraDay / base : 0;
      o.per30 = o.extraDay > 0 ? (o.lost + 30 * o.upkeep) / (30 * o.extraDay) : Infinity;
      o.afford = c.gold != null && o.price <= c.gold;
    }
    const ranked = opts.filter((o) => o.extraDay > 0).sort((a, b) => a.per30 - b.per30);
    return { base, sessDay, opts: ranked, best: ranked[0] || null, homeKnown: !!cur, improvementsKnown: !!rec?.built, noGain };
  }

  /* the main goal, spelled out. g = { type: 'zone' | 'level' | 'gold', level, gold, label }
   * ctx = { level, xp, bars, gold (carried + Bank), hunts, region, nextRegion, stat (statOptions result), pc (the Player context: travel) } */
  function plan(g, ctx) {
    const out = { type: g?.type || null, steps: [], facts: [], unknown: [] };
    const cDay = perDay(ctx.bars?.courage);
    const safe = (ctx.hunts || []).filter((h) => h.win >= 0.6);
    const bestG = safe[0] || null, bestPay = [...safe].sort((a, b) => (b.tpc ?? b.gpc) - (a.tpc ?? a.gpc))[0] || null, bestX = [...safe].sort((a, b) => b.xpc - a.xpc)[0] || null;
    if (!g?.type) return out;
    if (g.type === 'zone') {
      const reg = ctx.region, nx = ctx.nextRegion;
      out.title = nx ? `Reach ${nx.name}` : 'Reach the next hunting ground';
      const here = (ctx.hunts || []).filter((h) => h.region === reg?.name && !(h.hurt && h.win < 0.8)), hard = here.filter((h) => h.win < 0.8).sort((a, b) => a.win - b.win);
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
      if (left && bestPay && cDay) {
        const day = (bestPay.tpc ?? bestPay.gpc) * cDay; out.days = left / day;
        out.facts.push(`All your courage on ${bestPay.name}: ≈ ${gold(day)} a day → about ${days(out.days)}.`);
        out.steps.push({ k: 'hunt', t: `Hunt ${bestPay.name}`, s: `${(bestPay.tpc ?? bestPay.gpc).toFixed(1)}g per courage incl. loot, ${Math.round(bestPay.win * 100)}% win`, where: bestPay.region });
      } else if (left) out.unknown.push('No gold numbers yet: open Hunting Grounds so NullTools can read the monster cards.');
      if (left) out.steps.push({ k: 'sell', t: 'Sell what you don\'t need', s: 'Items › Keep or sell lists what is safe to sell and where.' });
      if (g.home) { const h = homeBy(g.home); if (h?.upkeep) out.facts.push(`${g.home} costs ${gold(h.upkeep)} upkeep a day after you buy it: keep that much coming in.`); }
    }
    return out;
  }
  const NT_B = () => g.NT_BESTIARY;
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'm' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en'));
  const gold = (n) => fmt(n) + (n >= 1e4 ? '' : 'g');   // the game writes 100k and 1,000g
  const days = (d) => (d < 1 ? 'less than a day' : d < 1.5 ? '1 day' : d < 60 ? `${Math.round(d)} days` : `${Math.round(d / 30)} months`);
  const statLine = (o) => {
    const cost = [o.price ? gold(o.price) : '', o.logs ? `${o.logs.need} ${o.logs.wood}${o.logs.have != null ? ` (you have ${o.logs.have})` : ''}` : ''].filter(Boolean).join(' + ');
    const back = o.price && o.lost < o.price ? ` (${gold(o.price - o.lost)} back if you move or sell)` : '';
    return `+${Math.max(1, Math.round(o.pct * 100))}% training a day${cost ? ' for ' + cost : ''}${back}${o.upkeep ? `${cost ? ' + ' : ' for '}${gold(o.upkeep)} a day` : ''} · ${o.note}`;
  };

  /* Goals › Plan › Save for (ansjo, 25 Dec 2026): one list, each thing with its own gain, only the next step of each kind.
   *   the next training programme, the best step for your home (an improvement or the next home), and horses: one quality
   *   up on yours and the other kinds at Common (NT.stables.options).
   * stat: statOptions' result; pc: the Player context; earnDay: gold a day from your courage (best hunt), for "~N days" and
   * the feed warning. Each row: { kind, title, gain, sub, price, afford, days, warn } */
  function saveFor(stat, pc, earnDay, gear, cDay = perDay(pc.snap?.bars?.courage)) {
    const funds = pc.funds, rows = [];
    const row = (o) => {
      const left = funds == null ? null : Math.max(0, o.price - funds);
      const r = { ...o, afford: left === 0, days: left && earnDay > 0 ? left / earnDay : null };
      // a weapon your school rank can't use yet (ansjo 26 Dec 2026): never "affordable"; the wait is the longer of the
      // gold and the school XP (a won fight gives school XP equal to its courage, wiki/martial-schools)
      if (o.needRank) {
        const rd = o.rankXp != null && cDay > 0 ? o.rankXp / cDay : null;
        r.afford = false;
        if (rd != null && rd >= (r.days || 0)) { r.days = rd; r.dayTxt = `rank ${o.needRank} in ~${days(rd)}`; }
        else if (rd == null) r.dayTxt = `rank ${o.needRank} first`;
      }
      rows.push(r);
    };
    const pct = (o) => `+${Math.max(1, Math.round(o.pct * 100))}% training a day`;
    const prog = stat?.opts.find((o) => o.kind === 'prog');
    if (prog) row({ kind: 'prog', title: `Next programme: ${prog.name}`, gain: pct(prog), sub: prog.note, price: prog.price });
    // weapons and armour (0.60): the win chance against your next-step monster before → after, both NullTools' estimate
    // (ansjo 26 Dec 2026: a bare "Fey Knight ~93% → ~94%" was confusing: the monster gets its own line above the rows in
    // Items › Upgrades, and each row says win chance)
    const w = (x) => `~${Math.round(x * 100)}%`;
    // what you can use now first; a weapon that waits for a school rank last
    for (const o of [...(gear?.opts || [])].sort((a, b) => !!a.needRank - !!b.needRank)) {
      // what the shop wants besides the gold, with what you have (null: the Inventory hasn't been read)
      const mats = o.mats.map((m) => ({ ...m, have: pc.have ? pc.have[m.name] || 0 : null }));
      const rankTxt = !o.needRank ? '' : `needs ${o.school} rank ${o.needRank}${o.rankXp != null ? ` (${fmt(o.rankXp)} school XP to go)` : ''}`;
      row({ kind: o.kind, title: o.name, gain: `Win chance ${w(o.before)} → ${w(o.after)}`, up: o.after - o.before,
        before: o.before, after: o.after, mats, matsOk: mats.every((m) => m.have != null && m.have >= m.qty), sub: rankTxt, fewer: !!o.needRank, needRank: o.needRank, rankXp: o.rankXp, price: o.price });
    }
    const home = stat?.opts.find((o) => o.kind === 'improve' || o.kind === 'home');
    if (home) {
      const logs = home.logs ? `${fmt(home.logs.need)} ${home.logs.wood}${home.logs.have != null ? ` (you have ${fmt(home.logs.have)})` : ''}` : '';
      row({ kind: home.kind, title: home.kind === 'home' ? `Move to ${home.name}` : `${home.name} in your home`, gain: pct(home),
        sub: [logs, home.upkeep ? `+${gold(home.upkeep)} upkeep a day` : ''].filter(Boolean).join(' · '), price: home.price });
    }
    const S = NT.stables, H = S ? S.options(pc, { earnDay }) : null;
    for (const h of (H?.opts || []).slice(0, 2)) {
      const t = (m) => (m < 1 ? `${Math.round(m * 60)}s` : `${Math.round(m)} min`);
      const saved = h.savedPerDay != null ? `saves ~${t(h.savedPerDay)}/day` : `~${t(h.savedPerTrip)} quicker a trip`;
      const slots = h.dSlots < 0 ? `${-h.dSlots} fewer pack slots` : h.dSlots > 0 ? `${h.dSlots} more pack slots` : `${h.slots} pack slots`;
      row({ kind: 'horse', title: h.name, gain: `${Math.round(h.quick * 100)}% quicker journeys · ${saved}`, sub: slots, fewer: h.dSlots < 0,
        price: h.price, feed: h.feed, warn: h.feedWarn ? `feed ${gold(h.feed)}/day is more than your courage earns a day` : '' });
    }
    return { rows, funds, horse: H?.cur || null, trips: H?.trips || null };
  }

  /* Goals › Plan › Gathering: the gathered materials of the next armour set (NT.gear.options' armour row) that you still
   * lack, each with where to gather it, the courage that takes and what buying them on the Marketplace would cost.
   * Returns { set, rows: [{ name, left, skill, spot, level, skillOk, courage, buy }] } or null */
  function armourMaterials(pc, gear, P) {
    const o = (gear?.opts || []).find((x) => x.kind === 'armour'), Bs = g.NT_BESTIARY, PL = NT.planner;
    if (!o || !Bs) return null;
    const rows = [];
    for (const m of o.mats) {
      const gi = Bs.findMaterial(m.name);
      if (!gi) continue;   // monster loot, not gathered
      const left = Math.max(0, m.qty - (pc.have?.[m.name] || 0));
      if (!left) continue;
      const spot = (P?.gathers || []).find((x) => x.spot === gi.spot && x.skill === gi.skill);
      const lv = pc.skills?.[gi.skill]?.level ?? null, mp = pc.priceOf ? pc.priceOf(m.name) : null;
      rows.push({ name: m.name, left, skill: gi.skill, spot: gi.spot, level: gi.level, skillOk: spot ? spot.open : lv != null && lv >= gi.level,
        courage: PL ? PL.gatherCourage(gi, left, spot?.bonusP ?? PL.bonusChance(pc.boons?.ranks)) : null, buy: mp > 0 ? mp * left : null });
    }
    return rows.length ? { set: o, rows } : null;
  }

  /* Goals › Plan › Gathering (ansjo, 25 Dec 2026): a skill is suggested only when it pays off.
   *   short run: gold per courage at the skill's best open spot, a material you need for your next step valued at its
   *   Marketplace price (otherwise what it sells for), against your best hunt (gold + loot per courage);
   *   long run: a new spot opens within 1 level. What the skill unlocks is said in words (tip), not as an invented number.
   * P: the planner's plan (gathers, hunts). Returns { rows: [{ skill, level, spot, vpc, hunt, pays, reasons, tip }], tips }
   *   rows: the skills that pay off, best first; tips: what every skill gives, for the (!) next to each skill */
  function gatherAdvice(pc, P) {
    const I = NT.items, Bs = g.NT_BESTIARY, H = NT.home;
    const safe = (P?.hunts || []).filter((h) => h.win >= 0.6);
    const hunt = safe.length ? Math.max(...safe.map((h) => h.tpc ?? h.gpc)) : null;
    const skills = I?.TOOL_SKILLS || ['Mining', 'Woodcutting', 'Foraging', 'Fishing', 'Trapping'];
    const usesTxt = (m) => {
      const u = [...new Set((I ? I.usesOf(m, pc) : []).map((x) => x.use))];
      const homes = (H?.HOMES || []).filter((h) => h.wood === m).map((h) => `${h.name} improvements`);
      const hall = (I?.GUILD_HALL || []).findIndex(([w]) => w === m);
      const all = [...homes, ...u, ...(hall >= 0 ? [`guild hall level ${hall + 1}`] : [])];
      return all.length ? `${m} (${all.slice(0, 3).join(', ')}${all.length > 3 ? ` +${all.length - 3} more` : ''})` : m;
    };
    const rows = [], tips = {}, about = {};   // about: every skill, for the Gathering tab's list of all five
    for (const skill of skills) {
      const spots = (P?.gathers || []).filter((x) => x.skill === skill).sort((a, b) => a.level - b.level);
      if (!spots.length) continue;
      const lv = pc.skills?.[skill]?.level ?? null;
      const open = spots.filter((x) => x.open), best = open[open.length - 1] || null;
      const next = spots.find((x) => lv == null ? !x.open : x.level > lv) || null;
      const parts = [];
      if (best) parts.push(`Now (${best.spot}): ${usesTxt(best.main)}, bonus ${usesTxt(best.bonus)}.`);
      if (next) parts.push(`Next spot (${skill} ${next.level}${next.toolOk ? '' : ', needs a better tool'}: ${next.spot}): ${usesTxt(next.main)}, bonus ${usesTxt(next.bonus)}.`);
      tips[skill] = `<b>${skill}</b>${lv != null ? ` · level ${lv}` : ''}<p>${parts.join(' ') || 'Open Gathering once so NullTools knows your level.'}</p>`;
      const first = spots[0], top = spots[spots.length - 1];
      about[skill] = { level: lv, now: best ? `${best.spot}: ${usesTxt(best.main)}` : null,
        next: next && lv != null ? { level: next.level, spot: next.spot, main: usesTxt(next.main), toolOk: next.toolOk } : null,
        first: first ? `${usesTxt(first.main)} at ${first.spot}` : null, top: top && top !== first ? `${usesTxt(top.main)} at level ${top.level}` : null };
      if (!best || lv == null) continue;
      // what you still need of the spot's materials for your next step (Keep or sell's needs)
      const needs = [];
      let main = best.mainV, bonus = best.bonusV;
      for (const [m, k] of [[best.main, 'main'], [best.bonus, 'bonus']]) {
        if (!I) break;
        const n = I.needsOf(m, pc.invBy?.[m], pc), want = n.next.filter((e) => !/gathering orders/i.test(e.use)).reduce((a, e) => a + e.qty, 0);
        const left = Math.max(0, want - (pc.have?.[m] || 0));
        if (!left) continue;
        needs.push(`You need ${fmt(left)} ${m} for ${n.next.filter((e) => !/gathering orders/i.test(e.use)).map((e) => e.use).slice(0, 2).join(' and ')}`);
        const mp = pc.priceOf ? pc.priceOf(m) : null;
        if (mp > 0) { if (k === 'main') main = Math.max(main, mp); else bonus = Math.max(bonus, mp); }
      }
      const vpc = (2 * main + best.bonusP * bonus) / best.courage;
      const gap = next && lv != null ? next.level - lv : null;
      const reasons = [...needs];
      if (gap != null && gap <= 1 && next.toolOk) reasons.push(`a new spot (${next.spot}) opens at level ${next.level}`);
      else if (gap != null && gap <= 1) reasons.push(`${next.spot} opens at level ${next.level} with a better tool`);
      const pays = (hunt != null && vpc >= hunt) || (gap != null && gap <= 1);
      if (pays) rows.push({ skill, level: lv, spot: best.spot, main: best.main, vpc, hunt, beats: hunt != null && vpc >= hunt, reasons });
    }
    rows.sort((a, b) => b.vpc - a.vpc);
    return { rows, tips, about, hunt };
  }

  NT.goals = { HOMES, homeBy, xpToNext, xpTo, perDay, statOptions, saveFor, armourMaterials, gatherAdvice, plan, statLine, fmt, gold, days };
})(typeof self !== 'undefined' ? self : this);
