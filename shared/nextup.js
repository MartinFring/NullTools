/* NullTools – Next up: the one best step now, planned backwards from the next happy jump, and the steps after it (the route).
 * The planner collects suggestions and scores them; this file decides what comes before them, in this order:
 *   mid-jump › a boss you can beat and reach › missions about to run out › the way to the next jump › a boss that is likely soon
 * The jump route rests on the wiki: a kit needs room under the 24 h booster cooldown (not an empty one); bonus focus fades at the
 * quarter hour; a Dawnbreak Elixir fills all four bars, so energy and courage left over at that moment are wasted; an
 * Extermination costs no courage or energy; gathering can't be lost.
 * Each step is an ordinary suggestion with `top` (sorts before every score) and `then` (how the route line names it). */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const ELIXIR = 'Dawnbreak Elixir', SOON = 120, FAIR = 0.6;
  const HEAL = /healing draught|elixir of life/i;
  /* does the Inventory page's travel pack hold healing? Only what is packed counts: the card also names
   * pinned items that are not packed right now ("Also pinned, none packed right now: …") and a note */
  function packHeal(card) {
    if (!card) return null;
    const c = card.cloneNode(true); c.querySelectorAll('.pack-pinned-out, .pack-note').forEach((x) => x.remove());
    return HEAL.test(c.textContent || '');
  }
  const TOP = { midJump: 100, boss: 90, donate: 82, missions: 80, route: 70, likely: 50 };
  const list = (items) => items.map((p) => `${p.n}× ${p.name}`).join(' + ');
  // what a bar holds after `min` minutes
  const after = (b, min, now) => (b ? NT.projectBar(b, now + Math.max(0, min) * 60).cur : 0);

  /* Is energy worth more held for the jump than trained now? Held energy joins the jump's high focus, but a bar near its max
   * stops filling. Worked out from the player's own bars, so the faster refill of supporters gives a shorter hold. */
  function holdPays({ energy, focus, waitMin, addE = 0, addF = 0 }) {
    const gain = NT.planner.trainGain, Emax = energy.max, Fmax = focus?.max || 100, F = focus?.cur ?? Fmax;
    const back = Math.floor((waitMin * 60) / (energy.every || 900)) * (energy.per || 5);
    const fBack = focus?.every ? Math.floor((waitMin * 60) / focus.every) * (focus.per || 5) : back;
    const cap = (e) => Math.min(1000, Math.min(Emax, e) + addE);
    const held = gain(cap(energy.cur + back), Fmax + addF).g;
    const left = Math.max(0, F - Math.floor(energy.cur / 5) * 2.5);
    const split = gain(energy.cur, F).g + gain(cap(back), Math.min(Fmax, left + fBack) + addF).g;
    return held >= split;
  }

  /* the kit to plan for: what the player pinned in the Train Planner, else the planner's own, else the one that needs only
   * gold they have. null = no jump they can get to with what they have */
  let lastWhy = null;   // why pickKit's last kit didn't work out (for the Train advice)
  function pickKit({ pc, hj, have, funds }) {
    const recipe = (n) => (pc.recipes || []).find((r) => r.name === n);
    const boosters = (pc.bank?.jump || []).filter((e) => e.name !== ELIXIR && e.qty > 0);
    const size = (k) => ({ ...k, addE: k.items.reduce((a, p) => a + (p.energy || 0) * p.n, 0), addF: k.items.reduce((a, p) => a + (p.focus || 0) * p.n, 0) });
    const pinned = boosters.length && hj ? (() => {
      const items = boosters.map((e) => { const r = recipe(e.name), b = NT.planner.boosterOf(r && (r.effect || NT.items.shortEffect(r))); return { name: e.name, n: e.qty, r, units: Math.max(1, Math.round((NT.items.cooldownMin(r?.stats || []) || 30) / 30)), ...(b ? { [b.k]: b.n } : {}) }; });
      const k = size({ items, slotsUsed: items.reduce((a, p) => a + p.n * p.units, 0), pinned: true });
      return { ...k, sessions: Math.floor(Math.min(1000, hj.Emax + k.addE) / 5) };
    })() : null;
    const check = (k) => {
      if (!k?.items?.length) return null;
      const missing = k.items.map((p) => ({ ...p, n: Math.max(0, p.n - (have[p.name] || 0)) })).filter((p) => p.n);
      let cost = missing.reduce((a, p) => a + p.n * (NT.items.goldOf(p.r?.price) || 0), 0), priced = true;
      const mats = {};
      for (const p of missing) for (const m of p.r?.needs || []) mats[m.name] = (mats[m.name] || 0) + m.qty * p.n;
      // 25 Dec 2026 (ansjo): materials you lack can be bought on the Marketplace, so they count at its price instead of
      // ruling the kit out (a kit short of 26 Wild Honeycomb used to fall back to "Train now")
      const buy = Object.entries(mats).map(([name, q]) => ({ name, n: Math.max(0, q - (have[name] || 0)) })).filter((m) => m.n);
      for (const m of buy) { const pr = pc.priceOf ? pc.priceOf(m.name) : null; if (pr > 0) { m.gold = pr * m.n; cost += m.gold; } else priced = false; }
      const ok = missing.every((p) => p.r) && priced && (!cost || (funds != null && funds >= cost));
      lastWhy = ok ? null : { kit: k, missing, buy, cost, priced, short: funds != null && cost > funds };
      return ok ? { ...size(k), missing, buy, cost } : null;
    };
    if (!hj) return null;
    if (pinned) return check(pinned);
    const cur = check(hj.cur); if (cur) return cur;
    const why = lastWhy;
    const starter = check((hj.presets || [])[0]?.kit || (hj.presets || [])[0]);
    if (starter && starter.extra >= 0.5 * hj.base) return starter;   // less than that is a nibble, not a jump
    lastWhy = why || lastWhy;
    return null;
  }

  /* recs: the planner's suggestions so far (changed in place). Returns the route steps, in order: { rec, then } */
  function build(c) {
    const { pc, recs, now, hj, tp, L, hunts, openSpots, bestGold, funds, have, at } = c;
    const t = Math.floor(now / 1000), bars = pc.snap?.bars || {}, skip = pc.goals?.skip || {}, level = pc.snap?.level ?? null;
    const cur = (k) => (bars[k] ? NT.projectBar(bars[k], t).cur : 0), en = cur('energy'), co = cur('courage');
    const health = bars.health?.max ? cur('health') / bars.health.max : 1;
    const away = !!pc.here?.node && pc.here.node !== 'city';
    const add = (r) => { recs.push(r); return r; };
    const drop = (re) => { for (let i = recs.length - 1; i >= 0; i--) if (re.test(recs[i].title)) recs.splice(i, 1); };
    const find = (re) => recs.find((r) => re.test(r.title));
    const lift = (r, top, then) => { if (r) { r.top = top; if (then) r.then = then; } return r; };
    const steps = [];

    /* 1. mid-jump: finish before the quarter hour, nothing interrupts */
    const helper = pc.jumpRun, hs = helper?.steps || [], running = hs.length && helper.i < hs.length && now - (helper.at || 0) < 45 * 60000;
    const label = (s) => (s.k === 'train' ? (s.again ? 'Train max again' : 'Train max') : s.name);
    // bonus focus only counts while the page it was read from is from this same quarter hour
    const over = Math.floor((pc.snap?.at || 0) / 900000) === Math.floor(now / 900000) && bars.focus ? Math.max(0, bars.focus.cur - bars.focus.max) : 0;
    const fades = NT.fmtDur(NT.nextQuarterHour(t) - t);
    if (running) {
      const s = hs[helper.i];
      const rec = add({ cat: 'now', icon: '🎯', title: s.k === 'train' ? `Jump: ${label(s)} now` : `Jump: use ${s.qty}× ${s.name}`, why: `Your happy jump is under way. Bonus focus fades in ${fades}, so finish it before anything else.`,
        link: s.k === 'train' ? 'training-hall' : 'inventory', score: 99, top: TOP.midJump });
      drop(/^(Train – |Focus jump|Happy jump ready)/);
      return [{ rec }, ...hs.slice(helper.i + 1).map((x) => ({ then: label(x) }))];
    }
    if (over > 0 && (en >= 5 || have[ELIXIR])) {
      const rec = en >= 5 ? add({ cat: 'now', icon: '🏋', title: `Train now: +${NT.fmtNum(over)} bonus focus fades in ${fades}`, why: `Use all ${Math.floor(en / 5)} sessions before the quarter hour.`, link: 'training-hall', score: 99, top: TOP.midJump })
        : add({ cat: 'now', icon: '🎯', title: `Drink your ${ELIXIR}, then Train max again`, why: `It fills your energy and keeps the +${NT.fmtNum(over)} bonus focus, which fades in ${fades}.`, link: 'inventory', score: 99, top: TOP.midJump });
      drop(/^(Train – |Focus jump|Happy jump ready)/);
      return [{ rec }, ...(en >= 5 && have[ELIXIR] ? [{ then: `${ELIXIR}, train again` }] : [])];
    }

    /* 2. bosses: awake and yours to claim, or likely soon */
    const bosses = NT.bosses && pc.cfg?.mods?.boss !== false ? NT.bosses.status(pc, t) : [];
    const fair = (b) => (b.win != null ? b.win >= FAIR : level >= b.level);
    const chance = (b) => (b.win != null ? `about ${Math.round(b.win * 100)}% win` : 'check your win chance on its card first');
    const hurt = health < 0.4 ? ' You are hurt: drink a draught before the fight.' : '';
    const there = (b) => t + b.travel * 60;
    const ok = (b, when) => fair(b) && (!b.claimAt || b.claimAt <= when) && after(bars.courage, (when - t) / 60, t) >= b.courage;
    const up = bosses.filter((b) => b.awake && (!b.awake.end || b.awake.end - there(b) > 120) && ok(b, there(b))).sort((x, y) => y.level - x.level)[0];
    if (up) add({ cat: 'hunt', icon: '💀', title: `Boss awake: ${up.name}`, why: `${up.awake.end ? `Leaves in ${NT.fmtDur(up.awake.end - t)}` : 'Awake now'}${up.awake.total ? `, ${up.awake.left} of ${up.awake.total} left` : ''} · ${chance(up)} · ${up.courage} courage.${hurt}`,
      score: 98, top: TOP.boss, then: up.name, ...at(up.region, up.name) });
    // awake, and you will have the courage for it before it leaves: don't spend what you have on something else
    const save = up || !bars.courage ? null : bosses.filter((b) => b.awake?.end && fair(b) && b.courage <= bars.courage.max)
      .map((b) => ({ b, from: Math.max(b.claimAt || 0, there(b), co >= b.courage ? t : NT.projectBar(bars.courage, t).reachAt(b.courage) || Infinity) }))
      .filter(({ b, from }) => from < b.awake.end - 120).sort((x, y) => y.b.level - x.b.level)[0];
    if (save) {
      const { b, from } = save;
      add({ cat: 'now', icon: '💀', title: `Save your courage for ${b.name}: ready at ${NT.clock(from)}`, why: `It costs ${b.courage} and you have ${co}.${b.claimAt ? ' You can claim it again by then.' : ''} The boss leaves at ${NT.clock(b.awake.end)} · ${chance(b)}.${hurt}`, score: 88, ...at(b.region, b.name),
        remind: { key: 'boss|' + b.name, at: from, until: b.awake.end, title: `You can fight ${b.name} now`, text: `You have the ${b.courage} courage it costs. It leaves at ${NT.clock(b.awake.end)}.`, link: at(b.region, b.name).link, boss: b.name, need: b.courage } });
      drop(/^Spend courage/);
    }
    // be there when it wakes: leave so that you arrive at the start of its window, or during it
    const next = up || save ? null : bosses.filter((b) => b.window && t >= b.window.from - b.travel * 60 - 600 && there(b) < b.window.to && ok(b, Math.max(there(b), b.window.from))).sort((x, y) => x.window.from - y.window.from)[0];
    if (next) add({ cat: 'hunt', icon: '💀', title: `${next.travel ? `Head for ${next.region}` : 'Stay here'}: ${next.name} is likely ${NT.clock(next.window.from)}–${NT.clock(next.window.to)}`, why: `Worked out from ${next.window.n} times you saw it wake, so not certain. ${chance(next)[0].toUpperCase() + chance(next).slice(1)}, keep ${next.courage} courage for it. Adventurers already there hear of it 5 minutes before everyone else.${hurt}`,
      score: 97, top: TOP.likely, then: next.name, ...at(next.region, next.name) });

    /* Exterminations: read when the player opens the guild's tab (no courage or energy, fought from the city) */
    const D = pc.depths, tab = D?.guild ? `guild/${D.guild}?tab=` : null;
    const free = D && (D.me === 'ready' || (D.me === 'wait' && D.until <= t)) && health >= 0.2;
    let ext = null;
    if (tab && free && t - D.at < 3 * 3600 && D.join?.length) {
      const j = D.join[0];
      ext = add({ cat: 'now', icon: '⚔', title: `Join the Extermination ${j.name} (${j.joined} of ${j.size})`, why: 'Costs no courage or energy and is fought from the city. Losing a wave means a stay in the Temple, so go in with good health.', link: tab + 'depths', dest: 'your guild', score: 91, then: 'Extermination' });
    } else if (tab && (free || D.me === 'party') && t - D.at > (D.me === 'party' ? 12 : 6) * 3600) add({ cat: 'now', icon: '⚔', title: 'Check for an Extermination', why: `You can join one again. NullTools last saw the guild's board ${NT.fmtDur(t - D.at)} ago.`, link: tab + 'depths', dest: 'your guild', score: 77 });
    const gift = NT.depths ? NT.depths.toDonate(D, pc.cfg, t) : null;
    if (gift) add({ cat: 'money', icon: '🪙', title: `Donate your Extermination pay: ${NT.fmtGold(gift.gold)}`, why: `From ${gift.floor}. You chose to give it to the ${pc.cfg.donateReward === 'chest' ? 'Common Chest' : 'guild treasury'}; the form is on the guild's Treasury tab.`, link: tab ? tab + 'treasury' : 'guild', dest: 'your guild', score: 96, top: TOP.donate });

    /* 3. today's missions, when they end soon and can still be finished */
    const todo = L && !L.stale ? L.missions.filter((m) => !m.handed && !m.ready) : [], open = todo.filter((m) => m.kind !== 'train');
    const planOf = (m) => NT.missions.plan(m, { monsters: pc.monsters, fights: pc.fights, inv: pc.inv, boons: pc.boons, terr: pc.terr });
    const doable = (m) => { const p = planOf(m); return p.courage != null && !p.warn ? p.courage : null; };
    const handin = find(/^Hand in \d+ guild mission/), last = find(/^(Finish the last Guild mission|\d+ Guild missions left)/);
    const wholeDay = L && !L.stale && L.total && L.handed + L.ready + todo.length >= L.total;
    if (L && !L.stale && (todo.length || L.ready)) {
      const left = L.resetAt / 1000 - t, needs = open.map(doable), energy = todo.filter((m) => m.kind === 'train').reduce((a, m) => a + m.need - m.liveHave, 0);
      if (left > 0 && left <= 3 * 3600) {
        if (!todo.length) lift(handin, TOP.missions);
        else if (needs.every((x) => x != null) && needs.reduce((a, x) => a + x, 0) <= after(bars.courage, left / 60 - 10, t) && energy <= after(bars.energy, left / 60 - 10, t)) {
          const m = todo[0], p = planOf(m);
          add({ cat: 'now', icon: '📜', tag: 'Daily', mission: true, title: `Missions end in ${NT.fmtDur(left)}: ${todo.length} left, all within reach`, why: `Start with ${m.kind === 'train' ? 'training' : m.target}. ${p.text}. Hand them all in before midnight UTC for a ${ELIXIR}.`, link: p.href || 'adventurers-guild', score: 98, top: TOP.missions });
        }
      }
    }

    /* 4. the way to the next jump */
    const kit = skip.jump || !bars.energy ? null : pickKit(c);
    const fullAt = (k) => (bars[k] ? NT.projectBar(bars[k], t).fullAt : null);
    const R = kit ? NT.planner.jumpReadyAt({ now: t, energyFullAt: fullAt('energy'), focusFullAt: fullAt('focus'), cdLeftMin: hj.cdLeftMin, kitMin: (kit.slotsUsed - 1) * 30, ironRank: hj.iron }) : null;
    if (kit && R.fits) {
      const wait = Math.max(0, (R.startAt - t) / 60), roomNow = !R.waitFor.includes('cooldown');
      const hold = R.ready || roomNow || holdPays({ energy: { ...bars.energy, cur: en }, focus: bars.focus ? { ...bars.focus, cur: cur('focus') } : null, waitMin: wait, addE: kit.addE, addF: kit.addF });
      const soon = wait <= SOON;
      if (hold) drop(/^(Train – |Focus jump)/);
      else { const tr = find(/^Train – /); if (tr) tr.why += ` Your next jump is ${NT.fmtDur(wait * 60)} away: too long to hold your energy for.`; }
      if (hold && !R.ready) add({ cat: 'now', icon: '⏱', title: `Hold your energy: jump from ${NT.clock(R.startAt)}`, why: `${{ energy: 'Your energy is still filling', focus: 'Your focus is still filling', cooldown: 'The booster cooldown needs a little more room for the kit' }[R.waitFor[0]]}. Energy trained inside a jump gives far more than energy trained now.`, link: 'inventory', score: soon ? 70 : 40,
        remind: { key: 'jump', at: R.startAt, title: 'Your happy jump can start', text: 'Your bars are full and the booster cooldown has room for the kit. Open the game for the steps.', link: 'inventory' } });

      if (soon) {
        const owned = have[ELIXIR] || 0;
        // the Elixir today's missions still give: everything but training done with the courage you have, the jump does the training
        const orders = open.map(doable), trainLeft = todo.find((m) => m.kind === 'train');
        const canEarn = wholeDay && orders.every((x) => x != null) && orders.reduce((a, x) => a + x, 0) <= co && todo.length <= 2;
        const earnAfter = canEarn && !!trainLeft, earnNow = canEarn && !trainLeft, drinks = owned || earnAfter || earnNow;
        const S = {};
        if (kit.missing.length) S.kit = { rec: add({ cat: 'now', icon: '🛠', title: `Get your jump kit: ${list(kit.missing)}`, why: `The booster cooldown has room for a happy jump${R.ready ? ' now' : ` from ${NT.clock(R.startAt)}`}${kit.cost ? `, and the kit costs ${NT.fmtGold(kit.cost)}` : ''}.${kit.buy?.length ? ` Buy ${list(kit.buy)} on the Marketplace first (or gather them): the shop needs them for the kit.` : ''} Keep your energy until then.${tp?.prog?.canBuy && funds < tp.prog.price + kit.cost ? ` You can't afford ${tp.prog.name} as well.` : ''}`, link: kit.missing[0].r?.path || 'shops', dest: kit.missing[0].r?.shopName || 'the Shops', score: 97 }), then: 'get the kit' };
        if (tp?.prog?.canBuy && funds >= tp.prog.price + kit.cost) S.learn = { rec: find(/^Learn /), then: `learn ${tp.prog.name}` };
        if (ext) S.ext = { rec: ext, then: 'Extermination' };
        if (earnNow && open.length) S.courage = { rec: last, then: 'finish your missions' };
        else if (drinks) { const e = emptyCourage(); if (e) S.courage = { rec: e, then: 'empty your courage' }; }
        // handing in the last ones gives the Elixir: do it before the jump, unless the jump finishes the training mission
        if (earnNow) S.hand = { rec: open.length ? null : handin, then: `hand in for the ${ELIXIR}` };
        const home = away ? ' You train in Nullvald, so travel home first.' : '';
        S.jump = { rec: R.ready && !kit.missing.length ? add({ cat: 'now', icon: '🎯', title: `Happy jump ready: ${list(kit.items)}, then Train max`,
          why: `Everything's in your inventory, bars are full and the booster cooldown has room. Right after a quarter hour, use exactly these counts (tonics and sweets share one cooldown, so don't press Max), then Train max – ${kit.sessions} sessions.${owned ? ` Then drink your ${ELIXIR} before the quarter hour (it keeps your extra focus) and Train max again: ${hj.elixir.sessions} more sessions.` : earnAfter ? ` That finishes your training mission: hand in, drink the ${ELIXIR} you get and Train max again, all before the quarter hour.` : ''}${home}`,
          link: 'inventory', score: 97 }) : null, then: R.ready ? 'jump' : `jump from ${NT.clock(R.startAt)}` };
        if (drinks) S.again = { then: earnAfter && !owned ? `hand in, ${ELIXIR}, train again` : `${ELIXIR}, train again` };
        if (drinks && bestGold && !skip.hunt) S.hunt = { then: `hunt ${bestGold.name}` };
        // out on a hunting ground: spend what's left here before you travel home, everything else is in the city
        const here = away && S.courage?.rec?.spot === pc.here.node;
        const order = here ? ['courage', 'kit', 'learn', 'ext', 'hand', 'jump', 'again', 'hunt'] : ['kit', 'learn', 'ext', 'courage', 'hand', 'jump', 'again', 'hunt'];
        for (const k of order) if (S[k]) steps.push(S[k]);
        steps.forEach((s, i) => lift(s.rec, TOP.route - i, s.then));
        if (S.courage) drop(/^(Spend courage|Save your courage)/);   // the Elixir gives a boss its courage sooner
        if (drinks && health >= 0.2) drop(/^Heal before hunting/);   // the Elixir fills health too
        if (earnAfter) drop(/^Finish the last Guild mission/);       // the jump does it
      }
    } else if (!kit && !skip.jump && bars.energy && lastWhy) {
      const w = lastWhy, tr = find(/^Train – /);
      const need = w.buy.filter((m) => !m.gold || w.short);
      if (tr) tr.why += ` No happy jump yet: your kit ${w.short ? `costs ${NT.fmtGold(w.cost)}, more than your gold` : `still needs ${list(need.length ? need : w.buy)}${w.priced ? '' : ' (no Marketplace price NullTools trusts yet: gather them or check the Marketplace)'}`}. The booster cooldown is not what stops it: up to 24 h fits.`;
    } else if (skip.jump && have[ELIXIR] && bars.energy && en < 0.2 * bars.energy.max && bars.courage && co < 0.2 * bars.courage.max) {
      add({ cat: 'now', icon: '🧪', title: `Drink your ${ELIXIR}`, why: 'Your energy and courage are nearly used up, and it fills every bar.', link: 'inventory', score: 93 });
    }

    // a boss worth a little courage, on a day without a jump
    const spend = find(/^Spend courage/);
    if (spend && !up && !next && !steps.length) { const b = bosses.filter((x) => x.win >= FAIR && !x.claimAt).sort((x, y) => y.level - x.level)[0]; if (b) spend.why += ` Keep ${b.courage} back if you want a go at ${b.name} when it wakes.`; }
    return steps;

    /* what to spend the last courage on before a Dawnbreak: mission orders first, then gathering close by, a sure hunt if not */
    function emptyCourage() {
      const base = { cat: 'gather', icon: '🔥', score: 96 }, tell = `Your ${ELIXIR} fills courage back up, so the ${co} you have now would be lost.`;
      const spot = (r) => (pc.here?.node === B.NODE[r] ? 0 : (B.TRAVEL_MIN[r] || 0) + 0.1);
      const m = open.map((x) => ({ x, p: planOf(x) })).filter(({ x, p }) => (x.kind === 'hunt' || x.kind === 'gather') && !p.warn && !(x.kind === 'hunt' ? skip.hunt : skip.gather)
        && ((x.kind === 'hunt' ? pc.monsters?.[x.target]?.courage : openSpots.some((s) => s.main === x.target || s.bonus === x.target) && B.findMaterial(x.target)?.courage) || 99) <= co)[0];
      if (m) {
        const place = m.x.kind === 'hunt' ? at(B.findMonster(m.x.target)?.region, m.x.target) : { link: 'gathering' };
        return add({ ...base, cat: m.x.kind === 'hunt' ? 'hunt' : 'gather', title: `Empty your courage first: ${m.x.kind === 'hunt' ? 'slay' : 'gather'} ${m.x.need - m.x.liveHave} more ${m.x.target}`, why: `${tell} This one counts for today's missions.`, ...place, spot: B.NODE[(m.x.kind === 'hunt' ? B.findMonster(m.x.target) : B.findMaterial(m.x.target))?.region] });
      }
      const s = skip.gather ? null : openSpots.filter((x) => x.courage <= co).sort((a, b) => spot(a.region) - spot(b.region) || (b.tracked - a.tracked) || b.vpc - a.vpc)[0];
      if (s) return add({ ...base, title: `Empty your courage first: gather ${s.main} at ${s.spot}`, why: `${tell} Gathering can't be lost, and the nearest spot trains your skill just as well.`, link: 'gathering', spot: B.NODE[s.region] });
      const h = skip.hunt ? null : hunts.filter((x) => x.win >= 0.8 && x.courage <= co).sort((a, b) => spot(a.region) - spot(b.region) || b.gpc - a.gpc)[0];
      return h ? add({ ...base, cat: 'hunt', title: `Empty your courage first: hunt ${h.name}`, why: `${tell} About ${Math.round(h.win * 100)}% win.`, ...at(h.region, h.name), spot: B.NODE[h.region] }) : null;
    }
  }

  /* after sorting: a trip to a hunting ground with no healing in the pack starts with packing some */
  const isTrip = (r) => !!r && r.trip > 0 && /^hunting-grounds/.test(r.link || '');
  function packFirst(recs, pc, keyOf) {
    const r = { cat: 'now', icon: '🎒', title: 'Pack healing draughts first', why: 'Your travel pack has none, and outside Nullvald you can only use what you packed.', link: 'inventory', score: 99 };
    if (!isTrip(recs[0]) || pc.pack?.heal !== false || !(pc.inv?.items || []).some((i) => HEAL.test(i.name) && i.qty > 0)) return;
    r.key = keyOf(r); r.area = null; r.top = (recs[0].top || 0) + 0.5; r.packs = true;
    if (!(pc.goals?.ignored || []).some((x) => x.key === r.key)) recs.unshift(r);
  }
  /* the steps after the one on top, at most three, as short words */
  function route(recs, steps) {
    const has = new Set(recs), kept = steps.filter((s) => !s.rec || has.has(s.rec)), first = recs[0]?.packs ? recs[1] : recs[0];
    const i = kept.findIndex((s) => s.rec && s.rec === first);
    const out = (i >= 0 ? kept.slice(i + 1) : kept).map((s) => s.then);
    if (recs[0]?.packs && first) out.unshift(first.then || first.title);
    return out.filter(Boolean).slice(0, 3);
  }

  NT.nextUp = { build, packFirst, route, holdPays, HEAL, packHeal };
})(typeof self !== 'undefined' ? self : this);
