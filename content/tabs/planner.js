/* NullTools – the planner's views in the window (same engine as the Library's planner): Kits, Gains, Save for, Gathering,
 * Upgrades and Monsters. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc } = NT;
  const { ic, load, onBody, ui, redraw, saveUi, wTrk } = C;

  /* =====================================================================
   *  🧭 Planner tab (same engine as the Items page)
   * =================================================================== */
  // the plan for the current Player context, reused for 15 s (timers move on); a new Player context plans again
  C.planCache = null;
  function plannerNow() {
    const pc = C.pc();
    if (C.planCache && C.planCache.pc === pc && Date.now() - C.planCache.at < 15000) return C.planCache.P;
    const P = self.NT.planner.plan(pc);
    C.planCache = { at: Date.now(), pc, P };
    return P;
  }
  /* v0.61: the old Plan view is split over the sections that match the game's menu: Training › Kits and Gains, Goals › Save for,
   * Gathering, Items › Upgrades and Hunting › Monsters. Each view shows its part at full size: no folding. */
  let rp;
  const recRow = (r) => {
    const PL = self.NT.planner, tl = r.link === 'tool' || r.link === 'tierlist';
    return `<div class="plw"><a class="pl" href="${esc(tl ? '#' : abs(r.link || ''))}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''} title="${esc(r.why)}" data-cat="${esc(r.cat)}">${(rp = PL.recParts(r)).icon}<span class="pm">${rp.title}${rp.why}</span></a>${C.rxBtn(r)}</div>`;
  };
  // a block with its heading and the (i) that explains it; summary/fold are gone with the long Plan page
  const sec = (cat, title, sub, body, info) => {
    if (!body) return '';
    return `<section class="pls" data-cat="${cat}"><h6><span>${title}${sub ? ` <span class="sub">${sub}</span>` : ''}</span><span class="h6b">${info ? self.NT.planner.infoHtml(info) : ''}</span></h6>${body}</section>`;
  };
  const EMPTY = C.emptyGo('Play a little – open Hunting Grounds, Gathering and your Inventory – and NullTools fills this in.', 'hunting-grounds', 'Open Hunting Grounds');
  /* Training › Kits (v0.61, ansjo: kits and the Train Planner are one job): today's energy on top, then the Train Planner –
   * pick a kit, see what's missing, set things aside and run the jump step by step (content/tabs/bank.js) */
  function renderKitsTab() {
    const P = C.cfg.mods.planner !== false ? plannerNow() : null, T = P?.train;
    const tx = T ? self.NT.planner.trainHtml(T, { esc, fmt: NT.fmtNum, href: abs('training-hall'), compact: true }) : null;
    const top = tx ? sec('craft', 'Today', '', tx.html, tx.info) : '';
    C.todayAbove = !!top;   // v0.64: the kit card then leaves out energy and focus, the Today card shows them
    let bank = '';
    try { bank = C.cfg.mods.bag !== false && C.renderBankTab ? C.renderBankTab() : ''; } finally { C.todayAbove = false; }
    return top + bank || C.emptyGo('Open the Training Hall once so NullTools knows your energy, focus and programme.', 'training-hall', 'Open Training Hall');
  }

  /* Training › Gains: the stat that gets you to 95% against your next monsters */
  function renderGainsTab() {
    const P = plannerNow();
    return strongerHtml(C.pc(), P, sec, recRow) || EMPTY;
  }

  /* Goals › Save for: your home and horses (programmes are in Training › Programme, weapons and armour in Items › Upgrades) */
  function renderSaveForTab() {
    return saveForHtml(C.pc(), plannerNow(), sec, (r) => !['prog', 'weapon', 'armour'].includes(r.kind))
      || C.emptyGo('Nothing to save for yet. Open Lodgings and the Stables once so NullTools knows your home and horses.', 'lodgings', 'Open Lodgings');
  }

  /* Gathering: when it pays off, and the armour you can gather for */
  function renderGatherTab() {
    return gatherHtml(C.pc(), plannerNow(), sec)
      || `<div class="empty">Gathering doesn't pay more than hunting for you right now. NullTools shows it here when it does, or when you can gather for your next armour. <a href="${esc(abs('gathering'))}">Open Gathering</a> once so NullTools knows your skills.</div>`;
  }

  /* Items › Upgrades: weapon and armour against your next monster, tools to forge, and the armour you can afford */
  const isUpRec = (r) => r.cat === 'upgrade' && (r.icon === '🛡' || r.icon === '🛠');
  function renderUpgradesTab() {
    const pc = C.pc(), P = plannerNow();
    let h = saveForHtml(pc, P, sec, (r) => r.kind === 'weapon' || r.kind === 'armour', { title: 'Weapons and armour', gearOnly: true });
    const hasArmour = h.includes('data-kind="armour"');
    const recs = (P.recs || []).filter(isUpRec).filter((r) => !(hasArmour && r.icon === '🛡' && /^Upgrade your armour/.test(r.title)));
    if (recs.length) h += sec('upgrade', 'To do', '', recs.map(recRow).join(''));
    return h || `<div class="empty">No upgrade in sight. <a href="${esc(abs('arms-and-armour'))}">Open Arms &amp; Armour</a> and Gathering once so NullTools knows what you wear and your skills.</div>`;
  }
  // the Items section's badge: upgrades you can do now (an armour set within your gold, a tool with every material)
  function upgradeCount() {
    try { return (plannerNow().recs || []).filter((r) => isUpRec(r) && (/^Upgrade your armour/.test(r.title) || /^Forge /.test(r.title))).length; } catch (e) { return 0; }
  }

  /* Hunting › Monsters: where to hunt, best gold per courage first */
  function renderMonstersTab() {
    const P = plannerNow(), hs = [...(P.hunts || [])];
    if (!hs.length) return C.emptyGo('No monsters yet. Fight once in the Hunting Grounds and NullTools lists your win chance and the gold and XP each monster gives per courage.', 'hunting-grounds', 'Open Hunting Grounds');
    const key = { gold: (x) => x.tpc ?? x.gpc, xp: (x) => x.xpc, win: (x) => x.win }[ui.monSort || 'gold'] || ((x) => x.gpc);
    hs.sort((a, b) => (key(b) || 0) - (key(a) || 0));
    const g = (n) => (n == null ? '–' : n >= 100 ? NT.fmtNum(Math.round(n)) : n.toFixed(1));
    const seg = [['gold', 'Gold'], ['xp', 'XP'], ['win', 'Win']].map(([k, l]) => `<button type="button" data-monsort="${k}" class="${(ui.monSort || 'gold') === k ? 'on' : ''}" aria-pressed="${(ui.monSort || 'gold') === k}">${l}</button>`).join('');
    const rows = hs.slice(0, 12).map((x) => `<div class="sf-row"><span class="sf-l"><a href="${esc(monHref(x))}"><b>${esc(x.name)}</b></a>${x.mission ? ' <span title="A guild mission wants this monster">📜</span>' : ''}<small>Lv ${x.level ?? '?'} · <span class="${pctCls(x.win)}">${Math.round((x.win || 0) * 100)}% win</span></small></span><span class="sf-r"><b title="Gold and loot per courage">${g(x.tpc ?? x.gpc)}g / courage</b><small>${g(x.xpc)} XP / courage</small></span></div>`).join('');
    const info = '<b>Monsters</b><p>The monsters you have seen, with your win chance and what a fight brings per courage: gold and loot at what they really sell for, and XP. Sort by what you want more of. ⤢ Larger shows every monster with its drops.</p>';
    return sec('hunt', 'Where to hunt', `<span class="seg sm">${seg}</span>`, rows, info);
  }

  /* ---------- 1 · Get stronger (replaces Best monsters, 0.60): the stat that gets you to 95% against your next step ---------- */
  // the fight model takes a moment, so its answer is kept per Player context and pin
  let gsCache = null;
  function strongerNow(pc) {
    const pin = ui.pinMon || '';
    if (gsCache && gsCache.pc === pc && gsCache.pin === pin) return gsCache.R;
    let R;
    try { R = self.NT.fight ? self.NT.fight.stronger(pc, { pin, hp: C.snap?.bars?.health?.max, level: C.snap?.level }) : { missing: ['monsters'] }; } catch (e) { console.warn('[NullTools] fight model', e); R = { missing: ['error'] }; }
    gsCache = { pc, pin, R };
    return R;
  }
  // weapons and armour against your next-step monster (NT.gear), kept with the Get stronger answer
  let gearCache = null;
  function gearNow(pc) {
    if (gearCache && gearCache.pc === pc && gearCache.pin === (ui.pinMon || '')) return gearCache.R;
    let R = null;
    const t = strongerNow(pc).targets?.find((x) => !x.done);
    try { if (t && self.NT.gear) R = self.NT.gear.options(pc, t.mo, { hp: C.snap?.bars?.health?.max }); } catch (e) { console.warn('[NullTools] gear', e); }
    gearCache = { pc, pin: ui.pinMon || '', R };
    return R;
  }
  const pctCls = (w) => (w >= 0.8 ? 'good' : w >= 0.6 ? '' : 'bad');
  function monHref(mo) {
    const node = self.NT_BESTIARY?.NODE?.[mo.region];
    return abs('hunting-grounds') + (node ? `#nt-go=${node}&nt-m=${encodeURIComponent(mo.name)}` : '');
  }
  function strongerHtml(pc, P, sec, row) {
    const R = strongerNow(pc), fmt = (n) => Math.round(n).toLocaleString('en');
    const moves = (P.recs || []).filter((r) => r.cat === 'hunt' && (r.icon === '🧭' || r.icon === '🎯' || r.icon === '💀')).slice(0, 2).map(row).join('');
    const info = `<b>Get stronger</b><p>Your next step is the nearest monsters above the strongest one you already beat 95% of the time, in any hunting ground, at most 10 levels above you. Bosses are left out. Pin one to put it first.</p><p>A % with ~ in front is NullTools' estimate: the game's own % from the monster card is used once NullTools has read it at full health.</p><p>NullTools plays each fight out many times with the wiki's fight rules: your battle stats from the Training Hall (weapon, armour, school and Boons counted), your school's abilities at your rank, and the monster's stats from the wiki. It was checked against the game's own % on the monster cards and comes out 0 to 6 points lower, so it errs on the careful side.</p><p>"Train Defense +2,500" next to a monster means: train <b>your own</b> Defense by 2,500 points to win 95% against it. It is the stat that needs the fewest training points. Hover a row for the details. Sessions use what one session gives you now (the Training Hall's own estimate). </p>`;
    if (R.missing) {
      const why = R.missing.includes('training') ? 'Open the Training Hall once so NullTools sees your battle stats and martial school.' : R.missing.includes('health') ? 'NullTools hasn\'t read your health yet: open any game page.' : 'The fight model could not run.';
      return sec('hunt', 'Get stronger', 'at full health', `<div class="note">${esc(why)}</div>${moves}`, info);
    }
    // ~: NullTools' estimate (the monster card hasn't been read at full health)
    const T = R.targets, pct = (w, est) => `${est ? '~' : ''}${Math.round(w * 100)}%`;
    const pinSel = () => {
      const lv = pc.snap?.level || 1;
      const list = (self.NT_MONSTERS?.all() || []).filter((m) => !m.boss && m.level != null && m.level <= lv + 20).sort((a, b) => a.level - b.level);
      return `<label class="gs-pin">📌 <select data-pinmon aria-label="Pin your own monster"><option value="">${ui.pinMon ? 'Unpin' : 'Pin your own monster'}</option>${list.map((m) => `<option value="${esc(m.name)}" ${m.name === ui.pinMon ? 'selected' : ''}>${esc(m.name)} (Lv ${m.level})</option>`).join('')}</select></label>`;
    };
    // hover text: this is training advice for you, not the monster's own stat
    const tipOf = (x) => x.done ? `You already win 95% or more against ${x.mo.name}.`
      : x.best ? `Train your own ${x.best.stat} by ${fmt(x.best.add)} points to win 95% of fights against ${x.mo.name}. Of your four stats, it needs the fewest points.${x.best.sessions ? ` About ${fmt(x.best.sessions)} training session${x.best.sessions > 1 ? 's' : ''}.` : ''}`
      : `No single stat gets you to 95% against ${x.mo.name}: train more than one.`;
    let body = '';
    if (!T.length) body = `<div class="note">You win 95% or more against every monster up to 10 levels above you. Move on, or pin a monster to aim at.</div>`;
    else {
      const t = T[0], mo = t.mo;
      const est = t.game == null ? ' <span class="sub">(estimate)</span>' : '';
      let lines = `<div class="gs-big">${t.pinned ? '📌 ' : ''}Next step: <a href="${esc(monHref(mo))}">${C.ic('monster', mo.name)}<b>${esc(mo.name)}</b></a> <span class="sub">Lv ${mo.level}</span> <b class="${pctCls(t.today)}">${pct(t.today, t.game == null)}</b> today${est}</div>`;
      if (t.done) lines += `<div class="gs-l">You already win 95% or more.</div>`;
      else if (t.best) {
        lines += `<div class="gs-l" title="${esc(tipOf(t))}">Fastest to 95%: <b>🏋 Train your ${esc(t.best.stat)} +${fmt(t.best.add)}</b>${t.best.sessions ? ` <span class="sub">(~${fmt(t.best.sessions)} session${t.best.sessions > 1 ? 's' : ''})</span>` : ''}</div>`;
        if (t.alts.length) lines += `<div class="gs-s">Alternatives: ${t.alts.map((a) => `${esc(a.stat)} +${fmt(a.add)}`).join(' · ')}</div>`;
        lines += `<div class="gs-s">At 95% a won fight costs about ${Math.round(t.lost * 100)}% of your health${t.lost >= 0.5 ? ': expect about one healing potion per fight' : ''}.</div>`;
      } else lines += `<div class="gs-l">No single stat gets you to 95%. Train more than one.</div>`;
      body += `<div class="gs-card">${lines}</div>`;
      const rest = T.slice(1);
      if (rest.length) body += `<div class="gs-card gs-list">${rest.map((x) => `<div class="gs-row"><a href="${esc(monHref(x.mo))}">${C.ic('monster', x.mo.name)}<span><b>${esc(x.mo.name)}</b> <span class="sub">Lv ${x.mo.level}</span> <b class="${pctCls(x.today)}">${pct(x.today, x.game == null)}</b></span></a><span class="gs-r" title="${esc(tipOf(x))}">${x.done ? 'won 95%+' : x.best ? `🏋 Train ${esc(x.best.stat)} +${fmt(x.best.add)}` : 'train several stats'}</span></div>`).join('')}</div>`;
    }
    body += pinSel();
    if (R.notes?.length) body += `<div class="gs-s">${R.notes.map(esc).join(' ')}</div>`;
    body += moves;
    return sec('hunt', 'Get stronger', 'at full health', body, info);
  }

  /* ---------- 2 · Save for: the next programme, the next step for your home, and horses ---------- */
  function saveForHtml(pc, P, sec, keep = () => true, opt = {}) {
    const G = self.NT.goals, snap = pc.snap || {}, bars = snap.bars || {}, fmt = NT.fmtNum;
    const jb = P.jump?.cur || P.jump?.best;
    const stat = G.statOptions({ maxFocus: bars.focus?.max || pc.home?.maxFocus, home: pc.home, prog: pc.train?.prog || 1, energyMax: bars.energy?.max,
      energyDay: G.perDay(bars.energy), jump: jb ? { extra: jb.extra, cost: jb.cost } : null, gold: pc.funds });
    const safe = (P.hunts || []).filter((x) => x.win >= 0.6), cDay = G.perDay(bars.courage);
    const earnDay = safe.length && cDay ? Math.max(...safe.map((x) => x.tpc ?? x.gpc)) * cDay : null;
    const gear = gearNow(pc), S = G.saveFor(stat, pc, earnDay, gear?.opts?.length ? gear : null, cDay);
    S.rows = S.rows.filter(keep);
    if (!S.rows.length) return '';
    const g = (n) => G.gold(n);
    // weapons and armour: only what each costs and needs. The win chances are all in the monster's own box above (ansjo
    // 26 Dec 2026: next to the price and materials they looked like part of the armour)
    const gearRow = (r) => {
      // a material's name opens its own Marketplace page (ansjo 26 Dec 2026); the Marketplace itself while its id isn't known yet
      const buy = (n) => { const id = pc.priceBy?.[n]?.id ?? pc.invBy?.[n]?.id ?? C.icons.itemIds?.[n]; return abs(id != null ? `market?view=${id}` : 'market'); };
      const mats = r.mats.map((x) => `<span class="${x.have == null ? '' : x.have >= x.qty ? 'good' : 'warn'}"><a class="sf-buy" href="${esc(buy(x.name))}"${self.NT.itemTip.attr(x.name)}>${esc(x.name)}</a> ${x.have == null ? `×${fmt(x.qty)}` : `${fmt(x.have)}/${fmt(x.qty)}`}</span>`).join(', ');
      const right = r.afford ? `<span class="good">✓ ${r.matsOk ? 'ready to buy' : 'enough gold'}</span>` : r.dayTxt ? esc(r.dayTxt) : r.days ? `~${esc(G.days(r.days))}` : '';
      return `<div class="sf-row sf-gear" data-kind="${esc(r.kind)}"><span class="sf-l"><b>${esc(r.title)}</b></span><span class="sf-r"><b>${g(r.price)}</b><small>${right}</small></span>
        ${r.sub ? `<small class="sf-d warn">${esc(r.sub[0].toUpperCase() + r.sub.slice(1))}</small>` : ''}${mats ? `<small class="sf-d"><span class="sf-tip" tabindex="0" title="The shop wants these materials as well as the gold.${r.mats[0].have == null ? '' : ' Shown as what you have / what it takes.'}">Materials to buy it:</span> ${mats}</small>` : ''}</div>`;
    };
    const body = S.rows.map((r) => r.mats ? gearRow(r) : `<div class="sf-row" data-kind="${esc(r.kind || '')}"><span class="sf-l"><b>${esc(r.title)}</b><small>${esc(r.gain)}${r.sub ? ` · <span class="${r.fewer ? 'warn' : ''}">${esc(r.sub)}</span>` : ''}</small></span><span class="sf-r"><b>${g(r.price)}</b><small>${r.afford ? '<span class="good">✓ affordable</span>' : r.dayTxt ? esc(r.dayTxt) : r.days ? `~${esc(G.days(r.days))}` : ''}</small>${r.feed ? `<small>feed ${g(r.feed)}/day</small>` : ''}</span>${r.warn ? `<div class="sf-warn">${esc(r.warn)}</div>` : ''}</div>`).join('');
    // Items › Upgrades: the monster's own box, with your win chance today and with each upgrade below it
    const mo = gear?.mo, gearRows = S.rows.filter((r) => r.mats), pc100 = (x) => `~${Math.round(x * 100)}%`;
    const wcRow = (label, x, tip) => `<div class="mo-w"><span>${esc(label)}</span><b class="sf-tip ${pctCls(x)}" tabindex="0" title="${esc(tip)}">${pc100(x)}</b></div>`;
    const moLine = opt.gearOnly && mo && gearRows.length ? `<div class="gs-card"><div class="gs-big">Your next monster: <a href="${esc(monHref(mo))}">${C.ic('monster', mo.name)}<b>${esc(mo.name)}</b></a> <span class="sub">Lv ${mo.level ?? '?'}</span></div><div class="mo-h">Your chance to win the fight</div>${
      wcRow('With what you wear now', gear.before, `Your chance to win a fight against ${mo.name} at full health with what you wear now. It is the monster Training › Gains aims at next. ~ means it is NullTools' own estimate.`)}${
      gearRows.map((r) => wcRow(`With ${r.title}`, r.after, `Your chance to win a fight against ${mo.name} at full health if you swap to this ${r.kind === 'weapon' ? 'weapon' : 'armour set'} and change nothing else. ~ means it is NullTools' own estimate.`)).join('')}</div>` : '';
    const tr = S.trips, cur = S.horse;
    const info = `<b>Save for</b><p>One list, each thing with its own gain. Training gains are in training a day, with all your energy at full natural focus. Only the next step of each is shown: the next programme, the best step for your home (an improvement, or the next home), one quality up on your horse and the other kinds of horse at Common.</p><p>Horses: ${cur?.kind ? `you ride a ${esc(cur.name)} (${esc(self.NT.stables.QUALITY[cur.tier - 1])})${cur.src === 'map' ? ', worked out from your journey times; open the Stables once to be sure' : ''}` : cur?.src ? 'you travel on foot' : 'open the Stables once so NullTools knows your horses'}. ${tr ? `Time saved counts your own ${tr.trips} journeys over the last ${Math.round(tr.days)} day${tr.days >= 1.5 ? 's' : ''}.` : 'NullTools hasn\'t seen you travel yet, so it shows the time saved on one journey to where you hunt.'} Feed is paid every day, ridden or not; NullTools warns when it's more than your courage earns a day.</p><p>Weapons and armour: the next weapon at the Forge that beats yours, and the next full set of the armour weight you wear most, with your win chance against your next step in Get stronger before and after (NullTools' estimate). ${pc.arms ? '' : 'Open Arms &amp; Armour once so NullTools knows what you wear. '}A weapon needs its school rank to work: without it you fight with your fists. Such a weapon comes last, with the school XP you still need from the Training Hall.</p><p>The box at the top is your chance to win against your next monster: with what you wear now, and with each upgrade in the list.</p><p>"~N days" is the gold still to go at what your best hunt earns a day. Gold counts what you carry and your Bank. "Rank 3 in ~N days" is the school XP still to go, when that takes longer: a won fight gives as much school XP as the courage it costs, so it counts all your courage a day on won fights.</p>`;
    const gearInfo = `<b>Weapons and armour</b><p>The next weapon at the Forge that beats yours, and the next full set of the armour weight you wear most, with your win chance against your next step in Training › Gains before and after (NullTools' estimate). ${pc.arms ? '' : 'Open Arms &amp; Armour once so NullTools knows what you wear. '}A weapon needs its school rank to work: without it you fight with your fists.</p><p>"~N days" is the gold still to go at what your best hunt earns a day. Gold counts what you carry and your Bank.</p>`;
    return sec('upgrade', opt.title || 'Save for', pc.funds != null ? `you have ${g(pc.funds)}` : '', moLine + body, opt.gearOnly ? gearInfo : info);
  }

  /* ---------- 4 · Gathering: only when it pays off, with what each skill gives behind its (!) ---------- */
  function gatherHtml(pc, P, sec) {
    const A = self.NT.goals.gatherAdvice(pc, P), PL = self.NT.planner;
    // armour you can gather for yourself, when armour is your better gear step (part 6)
    const gear = gearNow(pc), ar = gear?.opts?.find((o) => o.kind === 'armour'), wp = gear?.opts?.find((o) => o.kind === 'weapon');
    const AM = ar && (!wp || ar.after - ar.before >= wp.after - wp.before) ? self.NT.goals.armourMaterials(pc, gear, P) : null;
    const allHtml = skillsHtml(A, sec);
    if (!A.rows.length && !AM) return `<div class="note">Gathering doesn't pay more than your best hunt right now. NullTools shows it here when it does, or when you can gather for your next armour.</div>` + allHtml;
    const tip = (sk) => (A.tips[sk] ? PL.infoHtml(A.tips[sk], `What ${sk} gives`) : '');
    const g = (n) => `${n >= 100 ? NT.fmtNum(Math.round(n)) : n.toFixed(1)}g`;
    let body = A.rows.slice(0, 3).map((r) => `<div class="sf-row"><span class="sf-l"><span class="sf-gt"><a href="${esc(abs('gathering'))}"><b>${esc(r.skill)}</b></a> ${tip(r.skill)}</span><small>${esc(r.reasons.slice(0, 2).join(' · ') || `${r.main} at ${r.spot}`)}</small></span><span class="sf-r"><b>${g(r.vpc)}/courage</b><small>${r.hunt != null ? `hunting: ${g(r.hunt)}` : ''}</small></span></div>`).join('');
    if (AM) {
      const G = self.NT.goals, s = AM.set;
      body = `<div class="sf-row"><span class="sf-l"><b>${esc(s.name)}</b><small>${esc(gear.mo.name)} ~${Math.round(s.before * 100)}% → ~${Math.round(s.after * 100)}%</small></span><span class="sf-r"><b>${G.gold(s.price)}</b><small>+ materials</small></span></div>`
        + AM.rows.map((m) => `<div class="sf-row"><span class="sf-l"><span class="sf-gt"><a href="${esc(abs('gathering'))}"><b>${esc(m.left)} ${esc(m.name)}</b></a></span><small>${esc(m.skill)} ${m.level} at ${esc(m.spot)}${m.skillOk ? '' : ` <span class="warn">(your ${esc(m.skill)} is too low)</span>`}</small></span><span class="sf-r"><b>${m.courage != null ? `${NT.fmtNum(m.courage)} courage` : ''}</b><small>${m.buy ? `or ~${G.gold(m.buy)} to buy` : 'no market price yet'}</small></span></div>`).join('') + body;
    }
    const info = '<b>Gathering</b><p>Shown only when it pays off. Short run: gold per courage at the skill\'s best spot you can use, where a material you need for your next step counts at its Marketplace price, against your best hunt (gold and loot per courage). Long run: a new spot opens within one level. The (!) next to a skill says what its materials are used for, now and at the next spot.</p>';
    return sec('gather', 'Worth gathering now', 'when it pays more than hunting', body, info.replace('</p>', ' Armour: when the next armour set is your best gear step, the materials you still lack for it, with the courage it takes to gather them yourself and what they cost on the Marketplace.</p>')) + allHtml;
  }
  /* Gathering always lists the five skills (ansjo, 25 Dec 2026): your level, what the spot you can use gives and what the next
   * spot opens, from the game's gathering spots (NT_BESTIARY) and what each material is used for */
  function skillsHtml(A, sec) {
    const rows = Object.entries(A.about || {}).map(([sk, a]) => {
      const now = a.now ? `Now: ${esc(a.now)}` : a.first ? `Starts with ${esc(a.first)}` : '';
      const nx = a.next ? `Next at ${a.next.level}: ${esc(a.next.spot)}, ${esc(a.next.main)}${a.next.toolOk === false ? ' <span class="warn">(needs a better tool)</span>' : ''}` : '';
      const later = a.top && !(a.next && a.next.level >= a.top.match(/\d+$/)?.[0]) ? `Later: ${esc(a.top)}` : '';
      return `<div class="sf-row"><span class="sf-l"><a href="${esc(abs('gathering'))}"><b>${esc(sk)}</b></a><small>${now}</small>${nx ? `<small>${nx}</small>` : ''}${later ? `<small>${later}</small>` : ''}</span><span class="sf-r"><b>${a.level != null ? `Lv ${a.level}` : '–'}</b></span></div>`;
    }).join('');
    const info = '<b>Your gathering skills</b><p>Each skill has one spot in every gathering zone; a spot opens when the skill reaches the zone\'s level. Every point of courage spent gathering gives 10 experience in that skill. In brackets: what the material is used for (gear, home improvements, the guild hall).</p>';
    return sec('gather', 'Your gathering skills', '', rows + (Object.values(A.about || {}).some((a) => a.level == null) ? `<div class="note"><a href="${esc(abs('gathering'))}">Open Gathering</a> once so NullTools knows your levels.</div>` : ''), info);
  }
  onBody.change.push((e) => {
    const s = e.target.closest?.('[data-pinmon]'); if (!s) return false;
    ui.pinMon = s.value || ''; saveUi(); redraw(true); return true;
  });
  onBody.click.push((e) => {
    const ms = e.target.closest('[data-monsort]'); if (ms) { ui.monSort = ms.dataset.monsort; saveUi(); redraw(true); return true; }
    const hv = e.target.closest('[data-hjview]'); if (hv) { ui.hjView = hv.dataset.hjview; saveUi(); redraw(true); return true; }
  });

  Object.assign(C, { plannerNow, upgradeCount, renderKitsTab, renderGainsTab, renderSaveForTab, renderGatherTab, renderUpgradesTab, renderMonstersTab });
})();
