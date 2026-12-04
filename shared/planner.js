/* NullTools – Planner: "what's the best next thing to do?"
 * Combines your level, bars, gold, inventory, fight log, monster cards, gathering skills & tools,
 * guild missions, bosses, shop recipes and tracked recipes into ranked recommendations. Deeds have their own tab.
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
  function huntTable(ctx) {
    const { fights = {}, monsters = {}, valueOf = () => 0, level } = ctx;
    const hist = {};
    for (const f of Object.values(fights)) {
      if (f.boss) continue;
      const h = (hist[f.monster] ||= { n: 0, w: 0, gold: 0, xp: 0, loot: 0, drops: {} });
      h.n++; if (f.won) h.w++;
      h.gold += f.gold || 0; h.xp += f.xp || 0;
      for (const it of f.items || []) { h.loot += (valueOf(it.name) || 0) * it.n; h.drops[it.name] = (h.drops[it.name] || 0) + it.n; }
    }
    const rows = [];
    const names = new Set([...Object.keys(monsters), ...Object.keys(hist)]);
    for (const name of names) {
      const m = monsters[name] || {};
      const h = hist[name];
      const bm = B.findMonster(name);
      const courage = m.courage || null;
      if (!courage) continue;                         // need the card (Hunting Grounds) to know the courage cost
      const useHist = h && h.n >= 5;
      const win = useHist ? h.w / h.n : m.win ?? (h ? h.w / h.n : null);
      if (win == null) continue;
      const goldFight = useHist ? h.gold / h.n : win * ((m.gMin || 0) + (m.gMax || 0)) / 2;
      const lootFight = h && h.n ? h.loot / h.n : 0;   // what you'd get selling the drops
      const xpFight = useHist ? h.xp / h.n : win * (m.xp || 0);
      rows.push({
        name, level: m.lvl || bm?.level || null, region: bm?.region || m.region || '', courage, win, n: h?.n || 0, useHist,
        goldFight, lootFight, xpFight,
        gpc: (goldFight + lootFight) / courage, xpc: xpFight / courage,
        drops: h ? Object.entries(h.drops).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: k, n: v, per: v / h.n })) : [],
        risky: win < 0.6, mission: !!m.mission,
        gap: m.lvl && level ? m.lvl - level : null,
      });
    }
    rows.sort((a, b) => b.gpc - a.gpc);
    return rows;
  }

  /* ---------- gathering: value per courage for every spot you can reach ---------- */
  function gatherTable(ctx) {
    const { skills = {}, valueOf = () => 0, tn = {} } = ctx;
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
      const mainV = valueOf(s.main) || fb[0];
      const bonusV = valueOf(s.bonus) || fb[1];
      const skillOk = lv != null && lv >= s.level;
      const toolOk = s.level <= toolMaxZone(tier);
      out.push({ ...s, skillLevel: lv, mainV, bonusV, vpc: mainV / s.courage, open: skillOk && toolOk, skillOk, toolOk,
                 levelsTo: lv != null ? Math.max(0, s.level - lv) : null,
                 tracked: (tn[s.main] || 0) + (tn[s.bonus] || 0) > 0, needFor: [s.main, s.bonus].filter((x) => tn[x]) });
    }
    return out.sort((a, b) => b.vpc - a.vpc);
  }

  /* ---------- craft targets ----------
   * One pick per consumable family (focus, energy, courage, health, Temple): the recipe with the most effect
   * per gold that you can reach now. For each missing material: the best monster you've seen drop it
   * (drop rate from your own fights) or the gathering spot, with a rough courage cost. Tracked recipes come first. */
  const FAM_ORDER = ['focus', 'energy', 'courage', 'health', 'temple'];
  const FAM_ICON = { focus: '🎯', energy: '⚡', courage: '🔥', health: '❤', temple: '🧪' };
  const FAM_LABEL = { focus: 'Focus', energy: 'Energy', courage: 'Courage', health: 'Health', temple: 'Temple time' };
  function materialPlan(name, miss, { hunts, gathers, level }) {
    const src = hunts.filter((h) => h.win >= 0.5 && h.drops.some((d) => d.name === name))
      .map((h) => ({ h, per: h.drops.find((d) => d.name === name).per })).sort((a, b) => b.per / b.h.courage - a.per / a.h.courage)[0];
    if (src) return { kind: 'hunt', where: `drops from ${src.h.name} (${Math.round(src.per * 100)}% per fight, ${Math.round(src.h.win * 100)}% win)`,
      courage: Math.ceil(miss / src.per) * src.h.courage, link: 'hunting-grounds', open: true };
    const gi = B.findMaterial(name);
    if (gi) {
      const s = gathers.find((x) => x.spot === gi.spot && x.skill === gi.skill);
      const open = s ? s.open : null;
      return { kind: 'gather', where: `${gi.bonus ? 'bonus find' : 'gather'} at ${gi.spot} (${gi.skill} ${gi.level}${open === false ? (s && !s.skillOk ? ' – skill too low' : ' – needs a better tool') : ''})`,
        courage: gi.bonus ? null : miss * gi.courage, link: 'gathering', open };
    }
    const ls = NT.items.sourceOf(name);
    const far = ls.level != null && level != null && ls.level > level + 5;
    return { kind: 'loot', where: (ls.text || 'monster loot') + (far ? ' – too high for now, try the Marketplace' : ''), courage: null, link: far ? 'market' : 'hunting-grounds', open: !far };
  }
  function craftTargets(ctx, { have, hunts, gathers, gold, level }) {
    if (!ctx.recipes?.length) return [];
    const fams = NT.items.bestValue(ctx.recipes, { have, gold, valueOf: ctx.valueOf || (() => 0) });
    const tracked = new Set(Object.values(NT.items.TRACKED || {}).map((t) => t.name));
    const out = [];
    const build = (x, fam) => {
      const r = x.r, needs = (r.needs || []).filter((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name));
      const missing = needs.map((n) => ({ name: n.name, qty: n.qty, have: have[n.name] || 0, miss: Math.max(0, n.qty - (have[n.name] || 0)) }))
        .filter((n) => n.miss > 0).map((n) => ({ ...n, ...materialPlan(n.name, n.miss, { hunts, gathers, level }) }));
      const tot = needs.reduce((a, n) => a + n.qty, 0), got = needs.reduce((a, n) => a + Math.min(n.qty, have[n.name] || 0), 0);
      const cour = missing.every((m) => m.courage != null) ? missing.reduce((a, m) => a + m.courage, 0) : null;
      return { r, fam, icon: FAM_ICON[fam] || '🛠', famLabel: FAM_LABEL[fam], effect: r.effect || NT.items.shortEffect(r), gold: x.gold, per1k: x.per1k, cd: x.cd,
               missing, pct: tot ? Math.round((got / tot) * 100) : 100, ready: !missing.length, afford: x.afford, courage: cour,
               tracked: tracked.has(r.name), blocked: missing.some((m) => m.open === false) };
    };
    for (const fam of FAM_ORDER) {
      const f = fams[fam]; if (!f) continue;
      const reach = f.list.filter((x) => NT.items.reachOf(x.r, { skills: ctx.skills, level }).ok);
      // prefer a recipe that needs materials – that's what's worth farming for; gold-only starters are the fallback
      const withMats = (x) => (x.r.needs || []).some((n) => !/^(Worn|Journeyman's|Artisan's|Master's) /.test(n.name));
      const pick = reach.find((x) => tracked.has(x.r.name)) || reach.find(withMats) || reach[0];
      if (pick) out.push(build(pick, fam));
    }
    // tracked recipes that aren't a family pick (gear, other consumables)
    for (const t of Object.values(NT.items.TRACKED || {})) {
      if (out.some((c) => c.r.name === t.name)) continue;
      const r = ctx.recipes.find((x) => x.name === t.name) || { ...t, price: t.price, needs: t.needs };
      out.push(build({ r, gold: NT.items.goldOf(r.price), per1k: null, cd: null, afford: null }, null));
    }
    return out.sort((a, b) => (b.tracked - a.tracked) || (a.blocked - b.blocked) || (b.pct - a.pct));
  }

  /* ---------- the plan ---------- */
  function plan(ctx) {
    const recs = [];
    const add = (r) => recs.push(r);
    const { snap = {}, gold, inv, cfg = {}, now = Date.now() } = ctx;
    const level = snap.level ?? null;
    const bars = snap.bars || {};
    const bar = (k) => { const b = bars[k]; if (!b) return null; const p = NT.projectBar ? NT.projectBar(b) : { cur: b.cur }; return { cur: p.cur ?? b.cur, max: b.max, pct: b.max ? (p.cur ?? b.cur) / b.max : 0 }; };
    const have = {}; for (const it of inv?.items || []) have[it.name] = (have[it.name] || 0) + (it.qty || 0);
    const tn = NT.items.trackedNeeds();
    ctx.tn = tn; ctx.level = level;

    const hunts = huntTable(ctx);
    const gathers = gatherTable(ctx);
    const safeHunts = hunts.filter((h) => h.win >= 0.6);
    const bestGold = safeHunts[0] || null;
    const bestXp = [...safeHunts].sort((a, b) => b.xpc - a.xpc)[0] || null;
    const openSpots = gathers.filter((s) => s.open);
    const bestSpot = openSpots[0] || null;

    /* 1. bars – use what's full (wiki: daily routine = train with energy, hunt with courage) */
    const en = bar('energy'), co = bar('courage'), fo = bar('focus'), he = bar('health');
    if (en && en.pct >= 0.8) add({ cat: 'now', icon: '🏋', title: `Train – energy ${en.cur}/${en.max}`, why: `Stats decide every fight and training is the only way to raise them. ${Math.floor(en.cur / 5)} sessions available (5 energy each)${fo && fo.cur > fo.max ? ' – your focus is above max, train before the next quarter hour' : ''}.`, link: 'training-hall', score: 95 - (1 - en.pct) * 30 });
    if (co && co.pct >= 0.8) {
      const target = bestGold && bestSpot && bestSpot.vpc > bestGold.gpc ? `gather at ${bestSpot.spot}` : bestGold ? `hunt ${bestGold.name}` : bestSpot ? `hunt, or gather at ${bestSpot.spot}` : 'hunt or gather';
      add({ cat: 'now', icon: '🔥', title: `Spend courage – ${co.cur}/${co.max}: ${target}`, why: 'Courage refills every 5 minutes; a full bar is wasted regen.', link: /gather/.test(target) ? 'gathering' : 'hunting-grounds', score: 90 - (1 - co.pct) * 30 });
    }
    if (he && he.pct < 0.4 && co && co.cur >= 5) add({ cat: 'now', icon: '❤', title: `Heal before hunting – health ${he.cur}/${he.max}`, why: 'A loss sends you to the Temple to wait. Drink a draught or wait for regen.', link: 'inventory', score: 80 });

    /* 2. guild missions */
    const L = NT.missions && ctx.guild ? NT.missions.live(ctx.guild, ctx.fights, inv) : null;
    if (L && !L.stale) {
      if (L.ready) add({ cat: 'now', icon: '📜', title: `Hand in ${L.ready} guild mission${L.ready > 1 ? 's' : ''}`, why: `Ready now – each pays gold, XP and rank points. Handing in all of today's missions gives a Dawnbreak Elixir.`, link: 'adventurers-guild', score: 92 });
      for (const m of L.missions.filter((x) => !x.handed && !x.ready && x.kind === 'hunt')) {
        const h = hunts.find((x) => x.name === m.target); if (h) h.missionLeft = m.need - m.liveHave;
      }
    } else if (L && L.stale) add({ cat: 'missions', icon: '📜', title: "New day – pick up today's guild missions", why: '8 missions a day, reset at midnight UTC.', link: 'adventurers-guild', score: 75 });

    /* 3. bosses */
    for (const b of snap.bosses || []) {
      if (b.end && b.end < now) continue;
      const claimed = ctx.bossClaims?.[b.name];
      const cd = claimed ? 4 * 3600e3 - (now - claimed) : 0;
      if (level && b.level && level > b.level + BOSS_OUTGROWN) continue;
      if (cd > 0) continue;
      const gap = b.level && level ? b.level - level : 0;
      add({ cat: 'now', icon: '👑', title: `Boss awake: ${b.name}${b.level ? ' (Lv ' + b.level + ')' : ''}`, why: `${gap > 3 ? `${gap} levels above you – bring friends or draughts. ` : ''}Claimable now${b.left != null ? ` · ${b.left}/${b.total} left` : ''}.`, link: b.href || 'bosses', score: gap > 6 ? 55 : 85 });
    }

    /* 4. hunting */
    if (bestGold) add({ cat: 'hunt', icon: '💰', title: `Best gold: ${bestGold.name}`, why: `≈ ${bestGold.gpc.toFixed(1)}g per courage${bestGold.lootFight ? ` (incl. ~${Math.round(bestGold.lootFight)}g loot/fight)` : ''} · ${Math.round(bestGold.win * 100)}% win · ${bestGold.courage} courage${bestGold.useHist ? ` · from your ${bestGold.n} fights` : ' · card estimate'}`, link: 'hunting-grounds', score: 65, data: bestGold });
    if (bestXp && bestXp !== bestGold) add({ cat: 'hunt', icon: '⭐', title: `Best XP: ${bestXp.name}`, why: `≈ ${bestXp.xpc.toFixed(2)} XP per courage · ${Math.round(bestXp.win * 100)}% win`, link: 'hunting-grounds', score: 58, data: bestXp });
    const stretch = hunts.filter((h) => h.win >= 0.35 && h.win < 0.6).sort((a, b) => b.gpc - a.gpc)[0];
    if (stretch && (!bestGold || stretch.gpc > bestGold.gpc * 1.3)) add({ cat: 'hunt', icon: '🎯', title: `Train for ${stretch.name}`, why: `Pays ≈ ${stretch.gpc.toFixed(1)}g/courage (vs ${bestGold ? bestGold.gpc.toFixed(1) : '?'}) but only ~${Math.round(stretch.win * 100)}% win. A few more training sessions should make it your best target.`, link: 'training-hall', score: 45 });
    // tracked loot: which monster drops it
    for (const [name, need] of Object.entries(tn)) {
      const missing = need - (have[name] || 0);
      if (missing <= 0 || B.findMaterial(name)) continue;
      const src = hunts.filter((h) => h.drops.some((d) => d.name === name)).sort((a, b) => (b.drops.find((d) => d.name === name).per) - (a.drops.find((d) => d.name === name).per))[0];
      const ls = NT.items.sourceOf(name);
      add({ cat: 'hunt', icon: '💀', title: `Farm ${missing}× ${name} for your tracked recipes`, why: src ? `${src.name} dropped it ${src.drops.find((d) => d.name === name).n}× in ${src.n} fights (${Math.round(src.win * 100)}% win)` : `${ls.text || 'monster loot'}${ls.level && level && ls.level > level + 5 ? ` – Lv ${ls.level}, too high for now: buy it on the Marketplace` : ''}`, link: src ? 'hunting-grounds' : 'market', score: 60 });
    }
    // next hunting ground
    const curRegion = B.REGIONS.find((r) => level != null && level >= r.min && level <= r.max) || B.REGIONS[0];
    const nextRegion = B.REGIONS[B.REGIONS.indexOf(curRegion) + 1];
    const easy = hunts.filter((h) => h.region === curRegion.name);
    const allEasy = easy.length >= 3 && easy.every((h) => h.win >= 0.9);
    if (nextRegion && level != null) {
      if (level >= nextRegion.min || allEasy) add({ cat: 'hunt', icon: '🧭', title: `Move on to ${nextRegion.name}`, why: `${allEasy ? `Every ${curRegion.name} monster you've seen is 90%+ win. ` : ''}Its monsters start at Lv ${nextRegion.min}${nextRegion.boss ? ` and the boss ${nextRegion.boss[0]} is Lv ${nextRegion.boss[1]}` : ''}. The wiki: move on to Travel and Bosses once the Outskirts are too easy.`, link: 'travel', score: 62 });
      else add({ cat: 'hunt', icon: '🧭', title: `Next hunting ground: ${nextRegion.name} at Lv ${nextRegion.min}`, why: `You're Lv ${level} – ${nextRegion.min - level} level${nextRegion.min - level > 1 ? 's' : ''} to go. Until then ${curRegion.name} is your ground.`, link: 'travel', score: 30 });
    }

    /* 5. gathering */
    if (bestSpot) {
      const vsHunt = bestGold ? bestSpot.vpc / bestGold.gpc : null;
      add({ cat: 'gather', icon: '⛏', title: `Best gathering: ${bestSpot.main} at ${bestSpot.spot}`, why: `≈ ${bestSpot.vpc.toFixed(1)}g per courage (${bestSpot.skill}, ${bestSpot.courage} courage/gather) + bonus ${bestSpot.bonus} worth ~${NT.fmtNum(bestSpot.bonusV)}g${vsHunt ? ` · ${vsHunt >= 1 ? `beats your best hunt (${bestGold.gpc.toFixed(1)}g/courage)` : `hunting pays more (${bestGold.gpc.toFixed(1)}g/courage) – gather for skill levels and recipes`}` : ''}`, link: 'gathering', score: vsHunt && vsHunt >= 1 ? 64 : 48, data: bestSpot });
    }
    for (const s of openSpots.filter((x) => x.tracked)) {
      const items = s.needFor.map((n) => `${Math.max(0, tn[n] - (have[n] || 0))}× ${n}`).filter((x) => !/^0×/.test(x));
      if (items.length) add({ cat: 'gather', icon: '🎯', title: `Gather ${items.join(', ')} at ${s.spot}`, why: `For your tracked recipes · ${s.skill} ${s.level} · ${s.courage} courage per gather`, link: 'gathering', score: 66 });
    }
    // skill close to the next zone
    const skills = ctx.skills || {};
    for (const [name, sk] of Object.entries(skills)) {
      const next = gathers.filter((s) => s.skill === name && s.level > (sk.level || 0)).sort((a, b) => a.level - b.level)[0];
      if (!next) continue;
      const gap = next.level - sk.level;
      const uses = [next.main, next.bonus].flatMap((m) => NT.items.usesOf(m).map((u) => u.use)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      const needTool = !next.toolOk;
      if (gap <= 5 || uses.length) add({ cat: 'gather', icon: '📈', title: `${name} ${sk.level} → ${next.level} opens ${next.spot}`, why: `${gap} level${gap > 1 ? 's' : ''} to go: ${next.main} / ${next.bonus}${uses.length ? ` – used for ${uses.join(', ')}` : ''}${needTool ? ` · needs a better ${name} tool (see Tools)` : ''}. Merchant value ~${next.mainV}g vs ~${(gathers.find((s) => s.skill === name && s.open) || {}).mainV ?? '?'}g now.`, link: 'gathering', score: gap <= 2 ? 57 : 40 - gap });
      if (sk.condition != null && sk.condition < 25) add({ cat: 'now', icon: '🔧', title: `Repair your ${sk.tool}`, why: `Condition ${sk.condition}% – a broken tool stops ${name} until it's repaired at the Forge${level != null && level < 10 ? ' (free below level 10)' : ''}.`, link: 'shops/blacksmith?forge=tools&skill=' + name.toLowerCase(), score: 78 });
    }

    /* 6. tools */
    if (ctx.catalog) {
      const plans = NT.items.toolPlan({ catalog: ctx.catalog, skills, inv, gold, priceOf: ctx.priceOf });
      for (const p of plans) {
        if (!p.next) continue;
        if (p.ready) add({ cat: 'upgrade', icon: '🛠', title: `Forge ${p.next.name}`, why: `You have every material and ${NT.fmtNum(p.goldNeed)}g. Opens ${p.skill} zones ${p.next.zoneMin}–${p.next.zoneMax}${p.zoneGap ? ` (useful from ${p.skill} ${p.next.zoneMin})` : ''}.`, link: `shops/blacksmith?forge=tools&skill=${p.skill.toLowerCase()}`, score: p.zoneGap > 5 ? 45 : 72 });
        else if (p.zoneGap != null && p.zoneGap <= 5) add({ cat: 'upgrade', icon: '🛠', title: `Prepare ${p.next.name} (${p.pct}%)`, why: `${p.skill} ${p.level} – you'll need it at ${p.next.zoneMin}. Missing: ${p.mats.filter((m) => m.miss).map((m) => `${m.miss}× ${m.name}`).join(', ') || 'only gold'}${p.goldMiss ? ` · ${NT.fmtNum(p.goldMiss)}g short` : ''}.`, link: 'tool', score: 55 });
      }
    }

    /* 8. money */
    if (inv?.items?.length) {
      let sellG = 0, sellN = 0;
      for (const it of inv.items) {
        if (it.tradable === false || !(/materials|loot/i.test(it.category || '') || it.dropFrom)) continue;
        const a = NT.items.advise(it, cfg);
        if (a.sell) { sellN += a.sell; sellG += (ctx.valueOf(it.name) || 0) * a.sell; }
      }
      if (sellG >= 100) add({ cat: 'money', icon: '🪙', title: `Sell ${sellN} spare items for ~${NT.fmtNum(sellG)}g`, why: "Nothing you track, craft or need for missions – see the Materials tab's “Safe to sell”.", link: 'tierlist', score: 50 + Math.min(20, sellG / 500) });
    }
    if (gold != null && level != null) {
      if (level >= 10 && gold >= 2000) add({ cat: 'money', icon: '🏦', title: `Bank your ${NT.fmtNum(gold)}g`, why: 'Gold you carry can be taken by adventurers who beat you; gold in the Bank is safe.', link: 'bank', score: 76 });
      else if (level >= 8 && gold >= 2000) add({ cat: 'money', icon: '🏦', title: 'Newcomer protection ends at level 10', why: `You're Lv ${level} carrying ${NT.fmtNum(gold)}g – get used to banking it before then.`, link: 'bank', score: 35 });
    }
    // tracked recipes ready
    for (const t of Object.values(NT.items.TRACKED || {})) {
      if (!t.needs?.length) continue;
      const n = Math.min(...t.needs.map((x) => Math.floor((have[x.name] || 0) / x.qty)));
      const g0 = NT.items.goldOf(t.price) || 0;
      if (n >= 1 && (gold == null || gold >= g0)) add({ cat: 'upgrade', icon: '✅', title: `Make ${t.name} – materials ready`, why: `Tracked · you can make ×${n}${g0 ? ` · ${NT.fmtNum(g0)}g each` : ''}`, link: t.path + (t.id ? '#nt-item-' + t.id : ''), score: 68 });
    }

    /* 9. craft targets – which consumables are worth making, and where their materials come from */
    const crafts = craftTargets(ctx, { have, hunts, gathers, gold, level });
    for (const c of crafts.slice(0, 2)) {
      if (c.ready) continue;   // "materials ready" is covered by tracked recipes / the craft list itself
      const m = c.missing[0];
      if (m) add({ cat: 'craft', icon: c.icon, title: `${c.r.name}: get ${m.miss}× ${m.name}`, why: `${c.effect} · ${m.where}${c.missing.length > 1 ? ` · +${c.missing.length - 1} more material${c.missing.length > 2 ? 's' : ''}` : ''}`, link: m.link, score: c.tracked ? 64 : 47 });
    }

    recs.sort((a, b) => b.score - a.score);
    const nextHunt = recs.find((r) => r.icon === '🧭') || null;
    return { recs, hunts, gathers, crafts, level, region: curRegion, nextRegion, nextHunt };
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
  function recParts(r, opt = {}) {
    const { t, pct } = splitPct(r.title);
    const why = opt.max && r.why.length > opt.max ? r.why.slice(0, opt.max - 2) + '…' : r.why;
    return {
      icon: `<span class="nt-ci">${r.icon}</span>`,
      title: `<b class="nt-tt">${esc(t)}${pct != null ? ` <span class="nt-pc">${pct}%</span>` : ''}</b>` + (pct != null ? `<span class="nt-pb"><i style="width:${pct}%"></i></span>` : ''),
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
.nt-cat{color:var(--cc);font-weight:600} .nt-cat:not(:empty)::after{content:" · ";color:var(--dim);font-weight:400}`;

  NT.planner = { FAM_LABEL, craftTargets, CAT, CAT_VAR, CAT_CSS, recParts, splitPct, plan, huntTable, gatherTable, toolTierOf, toolMaxZone, ZONE_MERCHANT };
})(typeof self !== 'undefined' ? self : this);
