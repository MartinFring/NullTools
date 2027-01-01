/* NullTools – 🏋 Train Planner view (Training › Kits, view key `bank`) and the happy jump helper.
 * The bank holds items you've set aside: pinned for your next happy jump (in the order you'll use them), kept for later,
 * or marked for sale. Pinned and "later" items are reserved: sell advice and quick focus jumps leave them alone.
 * The helper walks you through a jump one step at a time. Every Use is your own click (read-only otherwise). */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum, projectBar } = NT;   // projectBar: bars as they are right now
  const { ic, load, onBody, save, redraw, saveUi } = C;

  const BANK = 'nt_bank', RUN = 'nt_jumprun';
  const ELIXIR = 'Dawnbreak Elixir';
  const SHELVES = [['jump', 'Next jump'], ['later', 'Later'], ['sale', 'For sale']];
  const getBank = () => { const b = load(BANK, {}) || {}; return { jump: b.jump || [], later: b.later || [], sale: b.sale || [] }; };
  const saveBank = (b) => save(BANK, b);   // the Player context is rebuilt with it, so sell advice leaves these items alone
  const haveMap = () => NT.items.haveOf(load(KEYS.inventory)?.items);   // event copies count as the usual item
  const catalogBy = () => { const o = {}; for (const it of Object.values(load(KEYS.shops)?.items || {})) o[it.name] = it; return o; };
  // half-hour booster slots an item takes (sweets 1, tonics 4 …) – from the shop's "+N min booster cooldown"
  const unitsOf = (cat, name) => { const it = cat[name]; const m = it ? NT.items.cooldownMin(it.stats) : 0; return m ? Math.max(1, Math.round(m / 30)) : 0; };
  const slotsTotal = () => NT.planner.slotsFor(load(KEYS.boons)?.ranks?.ironstomach || 0);
  let msg = '';

  function addTo(shelf, name, qty, note) {
    const b = getBank(), list = b[shelf], e = list.find((x) => x.name === name);
    if (e) e.qty = Math.max(1, (e.qty || 0) + qty); else list.push({ name, qty: Math.max(1, qty), ...(note ? { note } : {}) });
    if (shelf === 'jump') { const i = list.findIndex((x) => x.name === ELIXIR); if (i >= 0 && i !== list.length - 1) list.push(list.splice(i, 1)[0]); }
    saveBank(b);
  }

  /* ---------- the Bank view ---------- */
  /* v0.44: the view is the Train Planner. Training comes first; "Later" and "For sale" are a small row at the bottom. */
  function shelfTabs(b) {
    const cur = C.ui.bkShelf || 'jump';
    if (cur === 'jump') return '';
    return `<div class="row-btns tp-back"><button type="button" data-bkshelf="jump">← Back to the Train Planner</button><b>${cur === 'later' ? 'Set aside for later' : 'Marked for sale'}</b></div>`;
  }
  function asideRow(b) {
    const cur = C.ui.bkShelf || 'jump';
    return `<div class="tp-aside row-btns"><span class="sub">Set aside:</span>${SHELVES.slice(1).map(([k, l]) => `<button type="button" data-bkshelf="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${k === 'later' ? '📦' : '💰'} ${l}${b[k].length ? ` <i>${b[k].length}</i>` : ''}</button>`).join('')}</div>`;
  }

  /* ---------- training tools: today's bars, what a kit leaves you with, when to start ---------- */
  const qty0 = (x) => x.qty ?? x.n ?? 0;
  function trainCtx() {
    const t = NT.now(), snap = C.snap || load(KEYS.snap) || {}, bars = snap.bars || {};
    const pb = (k) => (bars[k] ? { ...projectBar(bars[k], t), max: bars[k].max } : null);
    const boons = load(KEYS.boons)?.ranks || {}, tr = load(KEYS.train) || {}, cal = C.pc().cal;
    const prog = tr.prog || 1, disc = boons.discipline || 0;
    return { t, bars, E: pb('energy'), Cg: pb('courage'), F: pb('focus'), prog, disc, iron: boons.ironstomach || 0,
      statPer: cal?.base ? cal.base * prog * (1 + 0.005 * disc) : null,
      cdLeftMin: Math.max(0, ((snap.cds?.booster?.end || 0) - t) / 60) };
  }
  const tolOf = (it) => { const m = (it?.stats || []).join(' ').match(/\+\s*([\d,]+)\s*tolerance/i); return m ? +m[1].replace(/,/g, '') : 0; };
  function kitItems(list, cat) {
    return list.filter((x) => qty0(x) > 0).map((x) => {
      const it = cat[x.name], b = NT.planner.boosterOf(it ? NT.items.shortEffect(it) : NT.items.EFFECTS[x.name]) || {};
      return { name: x.name, qty: qty0(x), [b.k || 'none']: b.n || 0, tol: tolOf(it) };
    });
  }
  const hhmm = (s) => { const d = new Date(s * 1000), today = new Date().toDateString() === d.toDateString();
    return (today ? '' : d.toLocaleDateString([], { weekday: 'short' }) + ' ') + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const info = (html, label) => NT.planner.infoHtml(html, label);
  /* v0.46: one flow. 1 Pick a kit (presets / saved / custom) → 2 Your kit (the one list you edit) →
   * 3 What you get (bars after the kit, sessions, one status line) → Start jump. The order is automatic. */
  function todayStrip(X) {
    if (!X.E) return '<div class="note">Open any game page once so NullTools can read your bars.</div>';
    const n = Math.floor(X.E.cur / 5), m = X.F ? NT.focusMult(X.F.cur) : 1;
    const chip = (t, title) => `<span class="tp-chip" title="${esc(title)}">${t}</span>`;
    const lean = C.todayAbove;   // the Today card right above already shows energy and focus
    return `<div class="tp-today">${lean ? '' : chip(`⚡ <b>${fmtNum(X.E.cur)}</b>/${fmtNum(X.E.max)}`, X.E.cur >= X.E.max ? 'Energy is full' : `Energy full at ${hhmm(X.E.fullAt)}`)}
      ${X.F && !lean ? chip(`🕯 <b>${fmtNum(Math.round(X.F.cur))}</b>/${fmtNum(X.F.max)} ×${m.toFixed(2)}`, 'Focus and its bonus to training gains') : ''}
      ${chip(`🏋 <b>${fmtNum(n)}</b> sessions now`, 'Training sessions your energy covers right now (5 energy each)')}
      ${chip(`boosters <b>${X.cdLeftMin > 1 ? `${Math.floor(X.cdLeftMin / 60)}h ${Math.round(X.cdLeftMin % 60)}m` : 'empty'}</b>`, X.cdLeftMin > 1 ? `Booster cooldown clear at ${hhmm(X.t + X.cdLeftMin * 60)}` : 'Booster cooldown is empty: room for a full kit')}</div>`;
  }
  const stepHd = (n, title, extra = '') => `<div class="tp-sh"><span class="tp-n">${n}</span><b>${title}</b>${extra}</div>`;
  const sameKit = (a, b) => a.map((e) => `${e.name}:${e.qty}`).sort().join('|') === b.map((e) => `${e.name}:${e.qty}`).sort().join('|');

  /* step 1: presets as a switch, saved kits under it */
  function pickStep(J, have) {
    const ps = presetList(have), kits = load('nt_kits', []);
    // under each button: what it costs you (so the three are easy to tell apart), or that it's the same as another
    const g = (n) => (n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : NT.fmtGold(n));
    const sub = (p) => (p.same ? `same as ${esc(p.same.replace(/ kit$/, ''))}` : p.kit.toBuyGold ? `buy ${g(p.kit.toBuyGold)}${p.over ? ' ⚠' : ''}` : 'you have it all');
    const match = ps.filter((p) => sameKit(p.list, J)), onP = match.find((p) => p.key === C.ui.bkPre) || match[0], onK = kits.findIndex((k) => sameKit(k.items, J));
    const custom = !onP && onK < 0;
    const seg = ps.map((p) => `<button type="button" data-bkpre="${p.key}" class="${onP === p ? 'on' : ''}" aria-pressed="${onP === p}" title="${esc(p.why + ' ' + p.kit.items.map((x) => `${x.n}× ${x.name}`).join(' + '))}"><b>${esc(p.name.replace(/ kit$/, ''))}</b><small>${sub(p)}</small></button>`).join('')
      + `<button type="button" data-bk="custom" class="${custom ? 'on' : ''}" aria-pressed="${custom}"><b>Custom</b><small>your own</small></button>`;
    const JJ = (() => { try { return C.plannerNow().jump; } catch (e) { return null; } })(), tg = JJ?.tolGold || 0;
    const ih = `<b>Kits</b><p><b>Budget</b>: the most training per gold, within your gold (carried and Bank). Boosters you own count as free; materials are only bought on the market, and only those that really sell there. If nothing fits, it takes what you own first and the rest from shop gold. <b>Medium cost/gain</b>: where more gold stops paying: past it, another 1,000 g buys less than half the training per gold so far. <b>Best gains>cost</b>: the biggest jump one booster cooldown holds. Only if two kits train exactly the same does it take the cheaper one.</p><p>Prices: materials at market price when they really sell, else what a merchant pays.${tg ? ` Tolerance counts too, at what cleansing it at the Temple costs at your level (${fmtNum(Math.round(tg * 10) / 10)} g a point). Turn that off in Settings → Item tier list.` : C.cfg?.tolCost === false ? ' Tolerance is not counted (Settings).' : ' Tolerance is free to cleanse below level 10, so it costs nothing.'}</p><p>They're worked out from the bars you start from: <b>${C.ui.bkFrom === 'full' ? 'full bars' : 'your bars right now'}</b> (switch in step 3), and from your focus, programme, Discipline, Iron stomach, gold and what you own, so they change as you grow. Under each button: the gold still to spend. Pick one, then change any number below: it becomes <b>Custom</b>.</p><p>Every kit ends with a Dawnbreak Elixir and a second Train max, and is picked with that counted.${(have[ELIXIR] || 0) > 0 ? '' : ' You don\'t have one yet: hand in a full day of Guild missions first.'}</p>`;
    let h = `<div class="tp-step">${stepHd(1, 'Pick a kit', info(ih, 'About the kits'))}<div class="tp-pick" role="group" aria-label="Kit" style="grid-template-columns:repeat(${ps.length + 1},1fr)">${seg}</div>`;
    if (kits.length) h += `<div class="tp-saved"><span class="sub">Saved:</span>${kits.map((k, i) => `<span class="bk-kit${i === onK ? ' on' : ''}"><button type="button" data-bkkit="${i}" title="${esc(k.items.map((x) => `${x.qty}× ${x.name}`).join(' + '))}">${esc(k.name)}</button><button type="button" class="x" data-bkkitdel="${i}" aria-label="Delete kit ${esc(k.name)}">×</button></span>`).join('')}</div>`;
    return h + '</div>';
  }
  /* step 2: the kit itself – the one list you edit */
  function kitStep(J, have, cat) {
    const used = J.reduce((a, e) => a + unitsOf(cat, e.name) * e.qty, 0), total = slotsTotal();
    const eff = (n) => n === ELIXIR ? 'after the first Train max' : esc(NT.items.shortEffect?.(cat[n] || {}) || NT.items.EFFECTS[n] || '');
    const rows = J.map((e, i) => { const own = have[e.name] || 0;
      return `<div class="bk-r tp-k" data-i="${i}">${ic('item', e.name, C.FALLBACK.potion)}<span class="m"><b${NT.itemTip.attr(e.name)}>${esc(e.name)}</b><small class="${own >= e.qty ? '' : 'warn'}">${eff(e.name)} · have ${own}${own < e.qty ? ` · get ${e.qty - own} more` : ''}</small></span>
        <span class="bk-q"><button type="button" data-bkq="-1" aria-label="One fewer ${esc(e.name)}">−</button><b>${e.qty}</b><button type="button" data-bkq="1" aria-label="One more ${esc(e.name)}">+</button></span></div>`; }).join('');
    // boosters you could add: the shops' list (owned first) + the Elixir
    const all = Object.keys(cat).filter((n) => unitsOf(cat, n) > 0 && /energy|focus|courage/i.test(NT.items.shortEffect?.(cat[n]) || ''));
    all.push(ELIXIR);
    const left = all.filter((n) => !J.some((e) => e.name === n)).sort((a, b) => ((have[b] ? 1 : 0) - (have[a] ? 1 : 0)) || unitsOf(cat, b) - unitsOf(cat, a));
    const open = !!C.ui.bkAdd;
    let h = `<div class="tp-step">${stepHd(2, 'Your kit', info('<b>Your kit</b><p>Change a number with − and +. Down to 0 takes it out. NullTools puts them in the right order for you: tonics first, sweets last (their extra focus fades at the next quarter hour), then Train max, then the Dawnbreak Elixir and Train max again.</p><p>Tonics and sweets share one booster cooldown: the bar shows how much of it the kit fills. Kit items are reserved, so sell advice leaves them alone.</p>', 'About your kit'))}<div class="tp-kit">`;
    h += rows || '<div class="empty" style="padding:8px 10px">Pick a kit above, or add boosters.</div>';
    h += `<button type="button" class="tp-addb" data-bk="addopen" aria-expanded="${open}">${open ? '− Close' : '＋ Add a booster'}<span class="sub">${left.length} more</span></button>`;
    if (open) h += `<div class="tp-addl">${left.map((n) => `<button type="button" class="bk-r tp-ao" data-bkaddb="${esc(n)}">${ic('item', n, C.FALLBACK.potion)}<span class="m"><b>${esc(n)}</b><small>${eff(n)} · have ${have[n] || 0}</small></span><span class="tp-plus">＋</span></button>`).join('') || '<div class="empty">Every booster is in the kit. Open the shops once if some are missing.</div>'}</div>`;
    if (J.length) h += `<div class="bk-cd tp-cdl"><span>Cooldown</span><span class="bk-bar"><i style="width:${Math.min(100, (used / total) * 100)}%${used > total ? ';background:#e07560' : ''}"></i></span><span class="${used > total ? 'warn' : ''}">${used} / ${total}</span></div>`;
    return h + '</div></div>';
  }
  /* step 3: what you get – bars after the kit, the training it gives, one status line */
  function resultStep(J, cat) {
    const X = trainCtx(), items = kitItems(J, cat);
    if (!items.length) return '';
    const full = C.ui.bkFrom === 'full' || !X.E;
    const start = full ? {} : { energy: X.E.cur, courage: X.Cg?.cur, focus: X.F?.cur };
    const max = { energy: X.E?.max || 100, courage: X.Cg?.max || 50, focus: X.F?.max || 100 };
    const R = NT.planner.kitAfter({ items, start, max, prog: X.prog, discipline: X.disc, statPer: X.statPer, energyDay: NT.barPerDay(X.bars.energy) });
    const cd = (n) => { const it = cat[n]; return it ? NT.items.cooldownMin(it.stats) || 0 : 0; };
    const mins = items.flatMap((x) => Array(Math.min(x.qty, 200)).fill(cd(x.name))).filter(Boolean);
    const kitMin = mins.reduce((a, b) => a + b, 0) - (mins.length ? Math.min(...mins) : 0);
    const RA = NT.planner.jumpReadyAt({ now: X.t, energyFullAt: X.E && X.E.cur < X.E.max ? X.E.fullAt : null, focusFullAt: X.F && X.F.cur < X.F.max ? X.F.fullAt : null, cdLeftMin: X.cdLeftMin, kitMin, ironRank: X.iron });
    const hv = haveMap(), miss = items.filter((x) => (hv[x.name] || 0) < x.qty);
    const bar = (icon, lbl, k, warn) => `<div><small>${icon} ${lbl}</small><b>${fmtNum(Math.round(R.after[k]))}</b>${R.add[k] ? `<em>+${fmtNum(R.add[k])}</em>` : ''}${warn ? `<small class="warn">${warn}</small>` : ''}</div>`;
    const seg = `<span class="tp-seg" role="group" aria-label="Start from"><button type="button" data-bkfrom="now" class="${full ? '' : 'on'}" aria-pressed="${!full}"${X.E ? '' : ' disabled'}>Bars now</button><button type="button" data-bkfrom="full" class="${full ? 'on' : ''}" aria-pressed="${full}">Full bars</button></span>`;
    const r1 = R.round1, r2 = R.round2;
    const ih = `<b>What you get</b><p>Your bars once every item is used, starting from <b>${full ? 'full bars' : 'your bars right now'}</b>. Tonics stop at 1,000 energy, ale at twice your max courage; sweets have no cap.</p>
      <p>Train max: ${fmtNum(r1.sessions)} sessions at ×${r1.avgMult.toFixed(2)} on average (focus ends at ${fmtNum(Math.round(r1.endFocus))})${r2 ? `. Then the Dawnbreak Elixir refills energy and keeps your extra focus: ${fmtNum(r2.sessions)} more at ×${r2.avgMult.toFixed(2)}` : ''}. "A normal day" is all the energy you get back in 24 hours (${fmtNum(NT.barPerDay(X.bars.energy) || 480)}), trained at ${fmtNum(R.max.focus)} focus.${R.stats == null ? ' Open the Training Hall with at least 5 energy to see stats instead of sessions.' : ''}</p>
      <p>${(() => { const f = NT.planner.fpsInfo(); return f.src === 'api' ? `A session uses ${f.per} focus (from your Player API).` : f.src === 'hall' ? `A session uses ${f.per} focus (read from the Training Hall).` : 'A session uses about 2.5 focus (the wiki says 2–3). With a Player API key NullTools reads your exact number; without one, open the Training Hall with focus and energy and NullTools reads it from there.'; })()}</p>
      ${R.overFocus > 0 ? `<p>Focus above ${fmtNum(R.max.focus)} fades at the next quarter hour: eat the sweets last and train straight away.</p>` : ''}
      ${R.add.courage ? '<p>Courage doesn\'t help training. Extra courage stays, so it\'s for hunting afterwards.</p>' : ''}
      ${R.tol ? `<p>Adds ${fmtNum(R.tol)} tolerance. Boosters stop working at ${fmtNum(NT.planner.tolLimit(load(KEYS.boons)?.ranks))} until you cleanse at the Temple.</p>` : ''}`;
    let h = `<div class="tp-step">${stepHd(3, 'What you get', seg + info(ih, 'How this is worked out'))}<div class="tp-res">
      <div class="tp-bars">${bar('⚡', 'Energy', 'energy', R.lost.energy ? `${fmtNum(R.lost.energy)} over 1,000` : '')}${bar('🔥', 'Courage', 'courage', R.lost.courage ? `${fmtNum(R.lost.courage)} over the cap` : '')}${bar('🕯', `Focus ×${R.focusMult.toFixed(2)}`, 'focus')}</div>
      <div class="tp-gain"><b>${R.stats != null ? `+${fmtNum(R.stats)} stats` : `${fmtNum(R.sessions)} sessions`}</b><span>${R.vsNormal ? `${R.vsNormal.toFixed(1)}× a normal day` : ''}<small>${r2 ? `${fmtNum(r1.sessions)} + ${fmtNum(r2.sessions)} after the Elixir` : `at ×${r1.avgMult.toFixed(2)} on average`}</small></span></div>`;
    const cat2 = catalogBy(), buyG = miss.reduce((g, x) => g + (x.qty - (hv[x.name] || 0)) * (NT.items.goldOf(cat2[x.name]?.price) || 0), 0);
    if (miss.length) h += `<div class="row-btns tp-st">🛒 <div class="tx">Get ${esc(miss.map((x) => `${x.qty - (hv[x.name] || 0)}× ${x.name}`).join(', '))}${buyG ? ` (${NT.fmtGold(buyG)})` : ''}</div><button type="button" data-bk="trackmiss">⭐ Track</button></div>`;
    const wf = { energy: 'a full energy bar', focus: 'full focus', cooldown: 'room in the booster cooldown' };
    if (!RA.fits) h += '<div class="row-btns tp-st bad">⚠ <div class="tx"><b>Too big for one booster cooldown.</b> Take something off.</div></div>';
    else if (X.E) {
      if (RA.ready && !miss.length) h += '<div class="row-btns tp-st ok">✅ <div class="tx"><b>Ready.</b> Start just after :00, :15, :30 or :45.</div></div>';
      else if (RA.ready) h += '<div class="row-btns tp-st">⏳ <div class="tx">Bars and cooldown are ready. Start as soon as you have the items.</div></div>';
      else h += `<div class="row-btns tp-st">⏰ <div class="tx"><b>Start at ${hhmm(RA.startAt)}</b>, waiting for ${RA.waitFor.map((k) => wf[k]).join(' and ')}.</div></div>`;
    }
    return h + '</div></div>';
  }
  function jumpShelf(b, have) {
    const cat = catalogBy(), J = b.jump, run = load(RUN);
    let h = pickStep(J, have) + kitStep(J, have, cat) + resultStep(J, cat);
    h += `<div class="tp-act row-btns"><button type="button" class="tp-go" data-bk="start"${J.length ? '' : ' disabled'}>▶ ${run ? 'Resume jump' : 'Start jump'}</button><button type="button" class="tp-sv" data-bk="saveopen" aria-expanded="${!!C.ui.bkSave}">💾 Save kit</button></div>`;
    if (C.ui.bkSave) h += `<div class="lo-save tp-save"><input type="text" data-bkkitname maxlength="30" placeholder="Name, e.g. Cheap kit" aria-label="Kit name"><button type="button" data-bk="buildsave">Save</button></div>`;
    return h;
  }
  /* Kit presets: Budget / Medium cost/gain / Best gains>cost, picked by the jump planner for training gain (shared/planner.js kitPresets) */
  function presetList(have) {
    // "Bars now" in step 3: the kits from the bars you have now, so the one called Best gains is best for what you see
    let ps = []; try { const J = C.plannerNow().jump, now = C.ui.bkFrom !== 'full' && trainCtx().E; ps = (now && J?.presetsNow ? J.presetsNow() : J?.presets) || []; } catch (e) { /* planner not ready */ }
    // every kit ends with a Dawnbreak Elixir and a second Train max (25 Dec 2026), owned or not
    return ps.map((p) => ({ ...p, list: [...p.kit.items.map((x) => ({ name: x.name, qty: x.n })), { name: ELIXIR, qty: 1 }] }));
  }
  const kitOrder = (items, cat) => { const el = items.filter((x) => x.name === ELIXIR); return [...items.filter((x) => x.name !== ELIXIR).sort((a, b) => unitsOf(cat, b.name) - unitsOf(cat, a.name)), ...el]; };
  function laterShelf(b, have) {
    if (!b.later.length) return '<div class="empty">Nothing set aside. Add items below that you plan to use later – sell advice will leave them alone.</div>';
    return b.later.map((e, i) => `<div class="bk-r" data-i="${i}">${ic('item', e.name, C.FALLBACK.item)}<span class="m"><b${NT.itemTip.attr(e.name)}>${esc(e.name)} ×${e.qty}</b><input class="bk-note" data-bknote placeholder="Why? (e.g. boss week)" value="${esc(e.note || '')}" aria-label="Note for ${esc(e.name)}"><small>${(have[e.name] || 0) >= e.qty ? '' : `<span class="warn">have ${have[e.name] || 0}</span>`}</small></span>
      <span class="bk-q"><button type="button" data-bkq="-1" aria-label="One fewer">−</button><b>${e.qty}</b><button type="button" data-bkq="1" aria-label="One more">+</button></span><button type="button" data-bktojump title="Move to the next happy jump">🍯</button><button type="button" class="x" data-bkdel aria-label="Remove ${esc(e.name)}">×</button></div>`).join('');
  }
  function saleShelf(b, have) {
    if (!b.sale.length) return '<div class="empty">Nothing marked for sale. Add items below and NullTools says where each one sells best.</div>';
    const inv = {}; for (const it of load(KEYS.inventory)?.items || []) inv[it.name] = it;
    let tot = 0;
    const rows = b.sale.map((e, i) => {
      const it = inv[e.name]; let right = '<span class="sub">not in your inventory</span>';
      if (it) {
        const q = Math.min(e.qty, it.qty || 0), pl = C.priceInfo(it.id, it).plan(Math.max(1, q)), g = (pl.each || 0) * q; tot += g;
        const where = pl.route === 'market' ? `List ~${pl.eta}d` : pl.route === 'order' ? 'Buy order' : 'Merchant';
        right = `<span class="bk-tag ${pl.route === 'market' || pl.route === 'order' ? 'l' : 'm'}">${where}${g ? ' · ' + NT.fmtGold(Math.round(g)) : ''}</span>`;
      }
      return `<div class="bk-r" data-i="${i}">${ic('item', e.name, C.FALLBACK.item)}<span class="m"><b${NT.itemTip.attr(e.name)}>${esc(e.name)} ×${e.qty}</b></span>${right}<button type="button" class="x" data-bkdel aria-label="Remove ${esc(e.name)}">×</button></div>`;
    }).join('');
    return `<h6>For sale${tot ? ` ≈ ${NT.fmtGold(Math.round(tot))}` : ''} <a class="lnk sub" href="${abs('market')}">· Marketplace ↗</a></h6>` + rows;
  }
  function renderBankTab() {
    ensureCss();
    const b = getBank(), have = haveMap(), cur = C.ui.bkShelf || 'jump';
    let h = shelfTabs(b);
    if (msg) h += `<div class="note tp-msg">${esc(msg)}</div>`;
    if (cur === 'jump') h += todayStrip(trainCtx());
    h += cur === 'jump' ? jumpShelf(b, have) : cur === 'later' ? laterShelf(b, have) : saleShelf(b, have);
    if (cur !== 'jump') h += `<div class="bk-add"><span class="pk-w"><input placeholder="Add an item you own…" data-bkname aria-label="Item" autocomplete="off" role="combobox" aria-expanded="false"></span><input type="number" min="1" value="1" data-bkn aria-label="How many">
      <select data-bkto aria-label="Where">${SHELVES.map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" data-bk="add">Add</button></div>`;
    return h + asideRow(b);
  }

  /* ---------- clicks in the window ---------- */
  onBody.click.push((e) => {
    const pr = e.target.closest('[data-bkpre]');
    if (pr) {
      const p = presetList(haveMap()).find((x) => x.key === pr.dataset.bkpre); if (!p) return true;
      const b = getBank(); b.jump = kitOrder(p.list.map((x) => ({ ...x })), catalogBy()); saveBank(b); C.ui.bkPre = p.key; saveUi();
      msg = p.same ? `For you the ${p.name} is the same as the ${p.same}: that's the best value right now.` : '';
      redraw(true); return true;
    }
    const fr = e.target.closest('[data-bkfrom]'); if (fr) { C.ui.bkFrom = fr.dataset.bkfrom; saveUi(); redraw(true); return true; }
    const sh = e.target.closest('[data-bkshelf]'); if (sh) { C.ui.bkShelf = sh.dataset.bkshelf; saveUi(); redraw(true); return true; }
    const pin = e.target.closest('[data-bkpin]');
    if (pin) {
      const name = pin.dataset.bkpin, b = getBank(), on = b.jump.find((x) => x.name === name);
      if (on) b.jump = b.jump.filter((x) => x !== on), saveBank(b);
      else { let n = 1; try { n = (C.plannerNow().jump?.cur || C.plannerNow().jump?.best)?.items?.find((p) => p.name === name)?.n || 1; } catch (er) { /* */ } addTo('jump', name, n); }
      redraw(true); return true;
    }
    const ab = e.target.closest('[data-bkaddb]');
    if (ab) { const b = getBank(); if (!b.jump.some((x) => x.name === ab.dataset.bkaddb)) b.jump.push({ name: ab.dataset.bkaddb, qty: 1 }); b.jump = kitOrder(b.jump, catalogBy()); saveBank(b); msg = ''; redraw(true); return true; }
    const kk = e.target.closest('[data-bkkit]');
    if (kk) { const k = load('nt_kits', [])[+kk.dataset.bkkit]; if (k) { const b = getBank(); b.jump = kitOrder(k.items.map((x) => ({ ...x })), catalogBy()); saveBank(b); msg = ''; } redraw(true); return true; }
    const kd = e.target.closest('[data-bkkitdel]');
    if (kd) { const kits = load('nt_kits', []); const x = kits.splice(+kd.dataset.bkkitdel, 1)[0]; save('nt_kits', kits); msg = x ? `Deleted kit "${x.name}".` : ''; redraw(true); return true; }
    const op = e.target.closest('[data-pkopt]');
    if (op) { const box = op.closest('.bk-add'); const inp = box.querySelector('[data-bkname]'); inp.value = op.dataset.pkopt; box.querySelector('.pk-list')?.remove(); box.querySelector('[data-bkn]')?.focus(); return true; }
    const t = e.target.closest('[data-bk],[data-bkq],[data-bkmv],[data-bkdel],[data-bktojump]'); if (!t) return;
    const cur = C.ui.bkShelf || 'jump', b = getBank(), list = b[cur], i = +(t.closest('.bk-r')?.dataset.i ?? -1);
    msg = '';
    if (t.dataset.bk === 'start') { startRun(); return true; }
    if (t.dataset.bk === 'custom') { C.ui.bkAdd = true; saveUi(); redraw(true); return true; }
    if (t.dataset.bk === 'addopen') { C.ui.bkAdd = !C.ui.bkAdd; saveUi(); redraw(true); return true; }
    if (t.dataset.bk === 'saveopen') { C.ui.bkSave = !C.ui.bkSave; saveUi(); redraw(true); setTimeout(() => C.body?.querySelector('[data-bkkitname]')?.focus(), 0); return true; }
    if (t.dataset.bk === 'buildsave') {
      const items = b.jump.map((x) => ({ name: x.name, qty: x.qty }));
      if (!items.length) { msg = 'Add at least one booster first.'; redraw(true); return true; }
      const name = (C.body.querySelector('[data-bkkitname]')?.value || '').trim().slice(0, 30) || `Kit ${load('nt_kits', []).length + 1}`;
      const kits = load('nt_kits', []), k = kits.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
      if (k >= 0) kits[k].items = items; else kits.push({ name, items }); save('nt_kits', kits);
      C.ui.bkSave = false; saveUi(); msg = `Saved "${name}". It's under Pick a kit.`; redraw(true); return true;
    }
    if (t.dataset.bk === 'trackmiss') {
      const have = haveMap(), cat = catalogBy(); let n = 0;
      for (const x of b.jump) { const need = x.qty - (have[x.name] || 0); const r = cat[x.name]; if (need > 0 && r) { C.trackSet(r, Math.max(need + (have[x.name] || 0), NT.items.trackedQty(load(KEYS.tracked, {}), x.name))); n++; } }
      msg = n ? `Added ${n} to your tracking list.` : 'Open the shops once so NullTools knows where they are sold.'; redraw(true); return true;
    }
    if (t.dataset.bk === 'add') {
      const box = t.closest('.bk-add'), name = box.querySelector('[data-bkname]').value.trim(), q = +box.querySelector('[data-bkn]').value || 1, to = box.querySelector('[data-bkto]').value;
      if (!name) { msg = 'Type or pick an item first.'; redraw(true); return true; }
      addTo(to, name, q); C.ui.bkShelf = to; saveUi(); redraw(true); return true;
    }
    if (i < 0 || !list[i]) return true;
    if (t.dataset.bkq) { list[i].qty += +t.dataset.bkq; if (cur === 'jump' && list[i].qty < 1) list.splice(i, 1); else list[i].qty = Math.max(1, list[i].qty); }
    else if (t.dataset.bkmv) { const j = i + +t.dataset.bkmv; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; }
    else if (t.hasAttribute('data-bkdel')) list.splice(i, 1);
    else if (t.hasAttribute('data-bktojump')) { const x = list.splice(i, 1)[0]; saveBank(b); addTo('jump', x.name, x.qty); redraw(true); return true; }
    saveBank(b); redraw(true); return true;
  });
  /* the item picker: icons, how many you own, grouped like the game's Inventory tabs */
  const GROUPS = [['consumable', 'Consumables'], ['resource', 'Materials'], ['material', 'Loot'], ['tool', 'Tools'], ['weapon', 'Weapons'], ['armor', 'Armour'], ['special', 'Special'], ['', 'Other']];
  function pickerHtml(q) {
    const inv = load(KEYS.inventory)?.items || [], seen = {}, by = {};
    for (const it of inv) { if (seen[it.name]) { seen[it.name].qty += it.qty || 0; continue; } seen[it.name] = { ...it, qty: it.qty || 0 }; }
    const ql = q.trim().toLowerCase();
    for (const it of Object.values(seen)) { if (ql && !it.name.toLowerCase().includes(ql)) continue; const g = GROUPS.some(([k]) => k === it.type) ? it.type : ''; (by[g] ||= []).push(it); }
    const html = GROUPS.filter(([k]) => by[k]).map(([k, l]) => `<div class="pk-g">${l}</div>` + by[k].sort((a, b) => a.name.localeCompare(b.name)).map((it) =>
      `<button type="button" class="pk-o" role="option" data-pkopt="${esc(it.name)}">${ic('item', it.name, it.icon || C.FALLBACK.item)}<span class="pn">${esc(it.name)}</span><small>×${fmtNum(it.qty)}</small></button>`).join('')).join('');
    return `<div class="pk-list" role="listbox">${html || '<div class="empty">Nothing you own matches.</div>'}</div>`;
  }
  function showPicker(inp) {
    const w = inp.closest('.pk-w'); w.querySelector('.pk-list')?.remove();
    w.insertAdjacentHTML('beforeend', pickerHtml(inp.value)); inp.setAttribute('aria-expanded', 'true'); NT.ICONS?.iconize(w);
  }
  onBody.input.push((e) => { if (e.target.matches?.('[data-bkname]')) showPicker(e.target); });
  document.addEventListener('focusin', (e) => {
    const t = e.composedPath?.()[0]; if (!t?.matches?.('[data-bkname]')) { C.body?.querySelectorAll('.pk-list').forEach((x) => { if (!x.contains(t)) { x.remove(); } }); return; }
    showPicker(t);
  });
  onBody.change.push((e) => {
    const n = e.target.closest('[data-bknote]'); if (!n) return;
    const b = getBank(), i = +n.closest('.bk-r').dataset.i; if (b.later[i]) { b.later[i].note = n.value.trim().slice(0, 60); saveBank(b); }
  });

  // 🍯 Jump on boosters in the Bag: marks an item for your next happy jump (Training › Kits). Not the game's 📍 pack pin.
  C.bankPinBtn = (name) => {
    ensureCss();
    const on = getBank().jump.find((x) => x.name === name);
    return `<button type="button" data-bkpin="${esc(name)}" class="jp${on ? ' on' : ''}" aria-pressed="${!!on}" title="${on ? `In your next happy jump plan (${on.qty}) – press to take it out` : 'Add to your next happy jump plan (Training › Kits)'}">🍯 ${on ? `In jump ×${on.qty}` : 'Jump'}</button>`;
  };

  /* =====================================================================
   *  The happy jump helper – its own small window (a sheet on phones)
   * =================================================================== */
  function stepsFrom(J) {
    const items = J.filter((e) => e.name !== ELIXIR), el = J.find((e) => e.name === ELIXIR);
    const s = items.map((e) => ({ k: 'item', name: e.name, qty: e.qty }));
    s.push({ k: 'train' });
    if (el) s.push({ k: 'item', name: ELIXIR, qty: 1 }, { k: 'train', again: true });
    return s;
  }
  function startRun() {
    const J = getBank().jump; if (!J.length) return;
    if (!load(RUN)) save(RUN, { steps: stepsFrom(J), i: 0, at: Date.now() });
    C.ui.jhMin = false; saveUi();
    if (!C.bag) C.loadBag?.(true);
    drawHelper();
  }
  let jh = null, busy = false, hmsg = '', cssDone = false;
  function ensureCss() {
    if (cssDone || !C.root) return; cssDone = true;
    const css = NT.THEME.themed(JH_CSS);
    try { const s = new CSSStyleSheet(); s.replaceSync(css); C.root.adoptedStyleSheets = [...C.root.adoptedStyleSheets, s]; }
    catch (e) { const st = document.createElement('style'); st.textContent = css; C.root.appendChild(st); }
  }
  C.ensureBankCss = ensureCss;
  const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const ring = (r, frac, w, red) => { const L = 2 * Math.PI * r; return `<svg viewBox="0 0 ${2 * r + w * 2} ${2 * r + w * 2}" aria-hidden="true"><circle cx="${r + w}" cy="${r + w}" r="${r}" fill="none" stroke="#2f251b" stroke-width="${w}"/><circle cx="${r + w}" cy="${r + w}" r="${r}" fill="none" stroke="${red ? '#e07560' : '#e3b65c'}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - frac)).toFixed(1)}" transform="rotate(-90 ${r + w} ${r + w})"/></svg>`; };
  function drawHelper() {
    if (!C.root) return;
    const run = load(RUN);
    if (!run) { jh?.remove(); jh = null; return; }
    ensureCss();
    if (!jh) { jh = document.createElement('div'); jh.className = 'jh'; jh.setAttribute('role', 'dialog'); jh.setAttribute('aria-label', 'Happy jump helper'); C.root.appendChild(jh); jh.addEventListener('click', helperClick); }
    const mob = C.isMobile(); jh.classList.toggle('mob', mob); jh.classList.toggle('min', !!C.ui.jhMin);
    // the theme's colours, and a spot beside the NullTools window (never on top of it)
    let pos = '';
    if (!mob) {
      const r = C.win && !C.ui.closed ? C.win.getBoundingClientRect() : null, W = 302;
      const x = !r || !r.width ? 16 : r.right + W + 8 < innerWidth ? r.right + 12 : r.left - W >= 8 ? r.left - W : Math.max(8, innerWidth - W - 8);
      pos = `;left:${Math.round(x)}px;top:${Math.round(Math.max(8, Math.min(r?.top ?? 72, innerHeight - 200)))}px`;
    }
    const css = C.themeVars() + pos; if (jh.dataset.css !== css) { jh.style.cssText = css; jh.dataset.css = css; }
    const t = NT.now(), left = NT.nextQuarterHour(t) - t, frac = left / 900, red = left < 120;
    const S = run.steps, st = S[run.i], done = run.i >= S.length;
    const have = haveMap();
    const label = (s) => !s ? 'Done' : s.k === 'train' ? (s.again ? 'Train max again' : 'Train max') : s.name;
    const glyph = (s, cls = '') => !s ? '✅' : s.k === 'train' ? '<span class="jh-g">🏋</span>' : ic('item', s.name, C.FALLBACK.potion).replace('class="ic"', `class="ic ${cls}"`);
    const snap = C.snap || load(KEYS.snap); const bars = snap?.bars || {};
    const e = bars.energy ? projectBar(bars.energy, t) : null, f = bars.focus ? projectBar(bars.focus, t) : null;
    let act;
    if (done) act = `<button type="button" class="jh-big" data-jh="end">Finish</button>`;
    else if (st.k === 'train') act = `<a class="jh-big" href="${abs('training-hall')}">Open the Training hall</a><button type="button" class="jh-sec" data-jh="next">I've trained – next</button>`;
    else {
      const own = have[st.name] || 0;
      act = own ? `<button type="button" class="jh-big" data-jh="use"${busy ? ' disabled' : ''}>${busy ? 'Using…' : `Use ${st.qty > 1 ? st.qty + '× ' : ''}${esc(st.name)}`}</button>`
        : `<div class="note warn">You have no ${esc(st.name)}. Skip it or buy more.</div>`;
    }
    if (C.ui.jhMin) {
      jh.innerHTML = `<div class="jh-pill"><span class="jh-ring">${ring(18, frac, 3.5, red)}${glyph(st)}</span><span class="m"><b>${esc(label(st))}${done ? '' : ` · ${run.i + 1}/${S.length}`}</b><small>Focus fades in ${fmtClock(left)}</small></span>${!done && st.k === 'item' && (have[st.name] || 0) ? `<button type="button" class="jh-use" data-jh="use"${busy ? ' disabled' : ''}>Use</button>` : ''}<button type="button" class="ib" data-jh="max" aria-label="Open the helper">▴</button></div>`;
    } else {
      const ph = ['Boosters', 'Train', ...(S.some((s) => s.name === ELIXIR) ? ['Elixir'] : [])];
      const firstTrain = S.findIndex((s) => s.k === 'train'), elI = S.findIndex((s) => s.name === ELIXIR);
      const phaseOf = (i) => i < firstTrain ? 0 : i === firstTrain ? 1 : 2;
      const cur = done ? ph.length : phaseOf(run.i);
      jh.innerHTML = `<div class="jh-t"><b>Happy jump</b><button type="button" class="ib" data-jh="min" title="Fold to a small bar" aria-label="Minimise">–</button><button type="button" class="ib" data-jh="end" title="End the jump" aria-label="End the jump">×</button></div>
        <div class="jh-b"><div class="jh-med">${ring(86, frac, 7, red)}<div class="jh-coin">${glyph(st, 'big')}<small>${done ? 'All done' : `Step ${run.i + 1} of ${S.length}`}</small></div><span class="jh-clock${red ? ' red' : ''}">Focus fades in ${fmtClock(left)}</span></div>
        <div class="jh-ti"><b>${esc(label(st))}</b><small>${done ? 'Nice jump. Your pinned list stays for next time.' : st.k === 'item' ? `You have ${have[st.name] || 0}${S[run.i + 1] ? ' · next: ' + esc(label(S[run.i + 1])) : ''}` : red ? 'Hurry – bonus focus fades at the quarter hour' : 'Use all your energy before the quarter hour'}</small></div>
        ${act}${hmsg ? `<div class="note">${esc(hmsg)}</div>` : ''}
        <div class="jh-prog"><i style="width:${(Math.min(run.i, S.length) / S.length) * 100}%"></i></div>
        <div class="jh-ph">${ph.map((p, i) => `<span class="${i < cur ? 'd' : i === cur ? 'c' : ''}">${i < cur ? '✓' : i === cur ? '●' : '○'} ${p}</span>`).join('')}</div>
        <div class="jh-m"><div>⚡ Energy<b>${e ? `${fmtNum(e.cur)} / ${fmtNum(bars.energy.max)}` : '–'}</b></div><div>🎯 Focus<b>${f ? fmtNum(f.cur) : '–'}${f && f.over > 0 ? ` <span class="good">+${fmtNum(f.over)}</span>` : ''}</b></div></div>
        ${S.slice(run.i + 1).length ? `<div class="jh-next"><small>Up next</small>${S.slice(run.i + 1, run.i + 5).map((s) => `<span class="jh-tl" title="${esc(label(s))}">${glyph(s)}${s.k === 'item' && s.qty > 1 ? `<i>×${s.qty}</i>` : ''}</span>`).join('')}</div>` : ''}
        <div class="jh-f"><button type="button" data-jh="back"${run.i ? '' : ' disabled'}>Back a step</button><button type="button" data-jh="skip"${done ? ' disabled' : ''}>Skip</button><button type="button" data-jh="end">End jump</button></div></div>`;
      void elI;
    }
    NT.ICONS?.iconize(jh);
  }
  async function helperClick(e) {
    const b = e.target.closest('[data-jh]'); if (!b) return;
    const run = load(RUN); if (!run) return drawHelper();
    const a = b.dataset.jh; hmsg = '';
    if (a === 'min' || a === 'max') { C.ui.jhMin = a === 'min'; saveUi(); return drawHelper(); }
    if (a === 'end') { save(RUN, null); hmsg = ''; return drawHelper(); }
    if (a === 'back') run.i = Math.max(0, run.i - 1);
    if (a === 'skip' || a === 'next') run.i = Math.min(run.steps.length, run.i + 1);
    if (a === 'use') {
      const st = run.steps[run.i]; if (!st || st.k !== 'item' || busy) return;
      busy = true; drawHelper();
      try {
        if (!C.bag || Date.now() - C.bag.at > 20000) await C.loadBag(true);
        // the item itself or its event copy; bound copies first, they can't be sold anyway
        const row = NT.items.pickUseRow(C.bag?.rows || [], st.name);
        if (!row) hmsg = `Couldn't find ${st.name} to use in your Inventory.`;
        else {
          const before = row.qty, max = row.forms.use.max || st.qty, q = Math.min(st.qty, max);
          const out = await C.bagAction([{ id: row.id, action: 'use', qty: q, name: st.name }], { stay: true });
          const after = C.bag?.rows.find((r) => r.id === row.id)?.qty ?? 0, used = Math.max(0, before - after);
          if (used >= st.qty) run.i++;
          else if (used > 0) { st.qty -= used; hmsg = `Used ${used}. ${st.qty} to go.`; }
          else hmsg = (out || []).join(' · ') || 'The game did not use it.';
        }
      } catch (er) { hmsg = 'Failed: ' + er.message; }
      busy = false;
    }
    save(RUN, run); drawHelper();
  }
  C.every(1000, () => { if (load(RUN) || jh) C.safe(drawHelper); });

  Object.assign(C, { renderBankTab, drawJumpHelper: drawHelper });

  const JH_CSS = `
  button.jp{border-style:dashed !important;color:#c9a6e8 !important;border-color:#7d5aa0 !important;background:transparent !important} button.jp.on{border-style:solid !important;background:rgba(150,100,200,.16) !important;color:#e2ccf5 !important}
  .bk-kits{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px} .bk-kit{display:inline-flex;border:1px solid #6b5432;border-radius:6px;overflow:hidden} .bk-kit button{border:0 !important;border-radius:0 !important;background:#2a2017;color:#f0d08a;font:inherit;font-size:12px;padding:3px 8px;cursor:pointer} .bk-kit button.x{color:#9c8b6c;padding:3px 6px;border-left:1px solid #4a3a25 !important}
  .bk-build{border:1px dashed #9b7433;border-radius:10px;padding:8px 9px;margin-bottom:8px} .bk-build .bk-hd{display:flex;justify-content:space-between;align-items:baseline}
  .bk-r.bb{opacity:.75} .bk-r.bb.on{opacity:1} details.bb-more summary{cursor:pointer;font-size:12px;color:#9c8b6c;padding:6px 0}
  .bk-build .prim{background:#4a3818 !important;border-color:#d9a441 !important}
  .lo-save{display:flex;gap:5px;margin-top:6px} .lo-save input{flex:1;min-width:0;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 6px;font:inherit;font-size:12.5px}
  .lo-save button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .pk-w{position:relative;flex:1;min-width:0;display:flex} .pk-w input{flex:1;min-width:0}
  .pk-list{position:absolute;left:0;right:-120px;top:calc(100% + 3px);z-index:9;max-height:260px;overflow:auto;background:#1e1712;border:1px solid #9b7433;border-radius:8px;box-shadow:0 10px 24px rgba(0,0,0,.6);padding:4px 0}
  .w.mob .pk-list{top:auto;bottom:calc(100% + 3px);right:auto;width:calc(100vw - 40px);max-height:45vh}
  .pk-g{font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#9c8b6c;padding:6px 10px 2px}
  .pk-o{display:flex;align-items:center;gap:6px;width:100%;background:none;border:0;color:#e9dcc4;font:inherit;font-size:12.5px;text-align:left;padding:4px 10px;cursor:pointer} .pk-o:hover,.pk-o:focus-visible{background:#3b2f1c;outline:0}
  .bk-add .pk-o{background:none;border:0;border-radius:0;color:#e9dcc4;font-size:12.5px;padding:4px 10px} .bk-add .pk-o:hover{background:#3b2f1c}
  .pk-o .pn{flex:1;min-width:0} .pk-o small{color:#9c8b6c} .pk-o img.ic{width:20px;height:20px}
  .bk-dr{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:9px}
  .bk-dr button{border:1px solid #5e4a2c;border-radius:8px 8px 3px 3px;padding:6px 7px 7px;background:linear-gradient(#2f251b,#211912);color:#e9dcc4;font:inherit;text-align:left;cursor:pointer;position:relative}
  .bk-dr button:after{content:"";position:absolute;left:38%;right:38%;bottom:3px;height:3px;border-radius:2px;background:#5e4a2c}
  .bk-dr button b{display:block;font-size:12px}.bk-dr button small{color:#9c8b6c;font-size:12px}
  .bk-dr button.on{border-color:#d9a441;background:linear-gradient(#3e3020,#2a2016);box-shadow:inset 0 2px 0 #d9a441}.bk-dr button.on:after{background:#d9a441}
  .bk-tray{border:1px solid #d9a441;border-radius:10px;padding:8px 9px 9px;margin-bottom:8px;background:linear-gradient(180deg,rgba(217,164,65,.14),rgba(0,0,0,.12))}
  .bk-hd{display:flex;align-items:center;gap:7px}.bk-hd b{flex:1;font-family:Cinzel,Georgia,serif;font-size:14px;color:#f0d08a}
  .bk-go,.jh-big{background:linear-gradient(#e0b45a,#c8963e);color:#1c140c;border:1px solid #e0b45a;border-radius:6px;font:inherit;font-weight:600;cursor:pointer;padding:4px 12px}
  .bk-tiles{display:flex;flex-wrap:wrap;gap:6px;margin:9px 0 7px}
  .bk-t{width:42px;height:42px;border:1px solid #7a5f36;border-radius:7px;background:rgba(0,0,0,.35);display:grid;place-items:center;position:relative}
  .bk-t .ic{width:28px;height:28px;margin:0}.bk-t i{position:absolute;bottom:0;right:2px;font-style:normal;font-size:12px;text-shadow:0 0 2px #000,0 0 2px #000}
  .bk-t.miss{border-style:dashed;border-color:#e0a03a}.bk-t.miss .ic{opacity:.6}
  .bk-cd{display:flex;align-items:center;gap:7px;font-size:12px;color:#9c8b6c}.bk-bar{flex:1;height:5px;background:#1a140f;border-radius:3px;overflow:hidden}.bk-bar i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .bk-sug{display:flex;gap:7px;align-items:center;padding:6px 8px;border:1px dashed #9b7433;border-radius:8px;margin-top:8px}
  .bk-sug .m,.bk-r .m{flex:1;min-width:0}.bk-sug small,.bk-r small{display:block;color:#9c8b6c;font-size:12px}
  .bk-sug button,.bk-r button,.bk-add button,.jh-f button,.jh-sec{background:#3a2c1c;border:1px solid #6b5432;color:#f0d08a;border-radius:6px;font:inherit;font-size:12px;cursor:pointer;padding:3px 8px}
  .bk-r{display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid #3a2e20}
  .bk-r .ic{width:22px;height:22px;margin:0}.bk-r .m b{font-size:12.5px;font-weight:600}
  .bk-n{width:18px;height:18px;border-radius:50%;border:1px solid #9b7433;color:#f0d08a;font-size:12px;display:grid;place-items:center;flex:none}
  .bk-q{display:inline-flex;align-items:center;gap:3px}.bk-q b{min-width:16px;text-align:center}.bk-q button,.bk-mv button{padding:1px 6px}
  .bk-mv{display:inline-flex;gap:2px}.bk-r button.x{border-color:transparent;background:none;color:#9c8b6c}
  .bk-r button:disabled{opacity:.35;cursor:default}
  .bk-note{width:100%;margin-top:3px;background:#120e0a;color:#e9dcc4;border:1px solid #3d3020;border-radius:5px;padding:2px 5px;font:inherit;font-size:12px}
  .bk-tag{font-size:12px;padding:1px 8px;border-radius:9px;white-space:nowrap}.bk-tag.m{background:#3b2f1c;color:#e3c17a}.bk-tag.l{background:#1d2f4a;color:#8ab4f0}
  .bk-add{display:flex;gap:5px;margin-top:10px;flex-wrap:wrap}.bk-add input[data-bkname]{flex:1;min-width:120px}.bk-add input[data-bkn]{width:52px}
  .bk-add input,.bk-add select{background:#120e0a;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 5px;font:inherit}
  button[data-bkpin].on{border-color:#d9a441;background:#4a3818}
  .jh{position:fixed;left:16px;top:72px;width:290px;background:linear-gradient(#2c231b,#221a14);border:1px solid #d9a441;border-radius:12px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 0 0 1px rgba(217,164,65,.2),0 12px 34px rgba(0,0,0,.7);z-index:3}
  .jh-t{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid #4a3a25}.jh-t b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:15px}
  .jh .ib{background:none;border:1px solid #5a4629;color:#cdb991;border-radius:5px;width:24px;height:24px;padding:0;cursor:pointer;font-size:14px}
  .jh-b{padding:8px 12px 12px}
  .jh-med{position:relative;width:176px;height:176px;margin:2px auto 6px;display:grid;place-items:center}.jh-med svg{position:absolute;inset:0;width:100%;height:100%}
  .jh-coin{width:124px;height:124px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#4a3a22,#1e1710 70%);border:2px solid #9b7433;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:inset 0 0 18px rgba(0,0,0,.7)}
  .jh-coin .ic.big{width:52px;height:52px;margin:0}.jh-coin small{color:#9c8b6c;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
  .jh-g .ni{width:44px;height:44px;color:#e3b65c}.jh-tl .jh-g .ni,.jh-ring .jh-g .ni{width:18px;height:18px}
  .jh-clock{position:absolute;bottom:-2px;left:50%;transform:translateX(-50%);background:#1d1712;border:1px solid #9b7433;border-radius:10px;padding:1px 9px;font-size:12px;color:#f0d08a;white-space:nowrap}
  .jh-clock.red{border-color:#e07560;color:#e07560}
  .jh-ti{text-align:center;margin:6px 0 8px}.jh-ti b{display:block;font-family:Cinzel,Georgia,serif;font-size:17px;color:#f0d08a}.jh-ti small{color:#9c8b6c}
  .jh-big{display:block;width:100%;text-align:center;padding:9px;font-size:14px;border-radius:8px;text-decoration:none;margin-bottom:6px}
  .jh-big:disabled{opacity:.6}
  .jh-sec{display:block;width:100%;padding:6px;margin-bottom:6px}
  .jh-prog{height:6px;background:#1a140f;border-radius:3px;overflow:hidden;margin:4px 0 3px}.jh-prog i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .jh-ph{display:flex;justify-content:space-between;font-size:12px;color:#9c8b6c}.jh-ph .d{color:#8fd16f}.jh-ph .c{color:#f0d08a}
  .jh-m{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}.jh-m div{background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px;font-size:12px;color:#9c8b6c}.jh-m b{display:block;font-size:13px;color:#e9dcc4}
  .jh-m .ni{width:11px;height:11px}
  .jh-next{display:flex;gap:5px;align-items:center}.jh-next small{color:#9c8b6c;font-size:12px;margin-right:2px}
  .jh-tl{width:36px;height:36px;border:1px solid #5a4629;border-radius:6px;background:rgba(0,0,0,.3);display:grid;place-items:center;position:relative}.jh-tl .ic{width:24px;height:24px;margin:0}.jh-tl i{position:absolute;bottom:0;right:2px;font-style:normal;font-size:12px;text-shadow:0 0 2px #000}
  .jh-f{display:flex;justify-content:space-between;gap:6px;margin-top:9px}.jh-f button{background:none;border-color:transparent;color:#d9a441}.jh-f button:disabled{opacity:.35}
  .jh .note{margin:4px 0;padding:5px 8px;border-radius:6px;background:rgba(0,0,0,.22);font-size:12px;color:#b9a888}.jh .note.warn{color:#e0a03a}
  .jh.min{width:auto;border-radius:12px}
  .jh-pill{display:flex;align-items:center;gap:9px;padding:6px 8px}.jh-pill .m{min-width:0}.jh-pill b{display:block;font-size:13px}.jh-pill small{color:#9c8b6c;font-size:12px}
  .jh-ring{width:43px;height:43px;position:relative;display:grid;place-items:center;flex:none}.jh-ring svg{position:absolute;inset:0;width:100%;height:100%}.jh-ring .ic{width:22px;height:22px;margin:0}
  .jh-use{background:linear-gradient(#e0b45a,#c8963e);color:#1c140c;border:1px solid #e0b45a;border-radius:6px;font:inherit;font-weight:600;cursor:pointer;padding:6px 14px}
  .jh.mob{left:0;right:0;top:auto;bottom:0;width:auto;border-radius:16px 16px 0 0;border-bottom:0}
  .jh.mob .jh-med{width:200px;height:200px}.jh.mob .jh-coin{width:140px;height:140px}.jh.mob .jh-big{padding:13px;font-size:15px}
  .jh.mob .ib{width:40px;height:40px;border-radius:9px}.jh.mob .jh-f button{padding:8px 10px;font-size:13px}
  .jh.mob.min{left:10px;right:10px;bottom:12px;border-radius:12px;border-bottom:1px solid #d9a441}
  .jh.mob .jh-use{padding:10px 16px;font-size:14px}

  .tp-bars>div{border:1px solid #4a3a25;border-radius:8px;padding:5px 7px;background:rgba(0,0,0,.18);min-width:0}
.tp-bars small{display:block;color:#9c8b6c;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tp-bars b{font-size:17px;color:#f0d08a;line-height:1.25}.tp-bars em{font-style:normal;color:#8fd16f;font-size:12px;margin-left:4px}
  .tp-after{border:1px solid #6f5630;border-radius:9px;padding:7px 8px;margin:8px 0;background:rgba(217,164,65,.06)}
  .tp-ah{display:flex;align-items:center;gap:6px;margin-bottom:6px}.tp-ah b{flex:1;font-family:Cinzel,Georgia,serif;color:#f0d08a;font-size:13px}
  .tp-seg{display:inline-flex;border:1px solid #5e4a2c;border-radius:7px;overflow:hidden}
  .tp-seg button{border:0 !important;border-radius:0 !important;padding:2px 8px !important;font-size:12px !important;background:transparent !important;color:#bfae8e !important;min-height:0 !important}
  .tp-seg button.on{background:#4a3818 !important;color:#f0d08a !important}
  .tp-bars{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
  .tp-bars>div.up{border-color:#9b7433}.tp-bars small .warn{color:#e09a60}
  .tp-run{margin-top:6px;display:grid;gap:3px}
  .tp-run>div{display:grid;grid-template-columns:auto 1fr;column-gap:8px;align-items:baseline;font-size:12px}
  .tp-run span{color:#cdbb98}.tp-run b{text-align:right;color:#e9dcc4}.tp-run small{grid-column:1/-1;color:#9c8b6c;font-size:12px}
  .tp-run .tot{border-top:1px solid #4a3a25;padding-top:4px}.tp-run .tot b{color:#9fd08a;font-size:14px}
  .tp-ready{margin-top:6px;font-size:12px;padding:5px 7px;border-radius:7px;background:rgba(0,0,0,.2)}.tp-ready.ok{background:rgba(110,170,90,.14)}.tp-ready span{color:#9c8b6c}
  .tp-notes{margin:6px 0 0;padding-left:16px;font-size:12px;color:#a8977a}.tp-notes li{margin:2px 0}
  .tp-aside{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;font-size:12px}
  .tp-aside button i{font-style:normal;background:#4a3a25;border-radius:8px;padding:0 5px;font-size:12px}.tp-aside button.on{border-color:#d9a441 !important}
  .tp-back{display:flex;align-items:center;gap:8px;margin-bottom:8px}.tp-back b{color:#f0d08a}

  .tp-pres{margin:8px 0 2px}.tp-pres h6{margin:0 0 5px}
  .tp-pre{display:flex;align-items:center;gap:8px;border:1px solid #4a3a25;border-radius:8px;padding:6px 8px;margin-bottom:5px;background:rgba(0,0,0,.16)}
  .tp-pre.on{border-color:#9b7433;background:rgba(217,164,65,.08)}
  .tp-pre .m{flex:1;min-width:0}.tp-pre .m>b{color:#f0d08a;font-size:12.5px;margin-right:6px}.tp-pre small{display:block;color:#9c8b6c;font-size:12px}
  .tp-pre small.tp-pn{color:#cdbb98}.tp-pre small.tp-pn b{color:#9fd08a;font-weight:600}.tp-pre .m>small.sub{display:inline}
  .tp-pb{display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:center;font-size:12px}

  .tp-today{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}
  .tp-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid #3d3020;border-radius:20px;padding:2px 9px;font-size:12px;color:#c9b894;background:rgba(0,0,0,.22)}.tp-chip b{color:#f0d08a}
  .tp-step{margin-bottom:12px}
  .tp-sh{display:flex;align-items:center;gap:7px;margin-bottom:6px}.tp-sh>b{flex:1;font-family:Cinzel,Georgia,serif;font-size:13.5px;color:#f0d08a}
  .tp-n{width:20px;height:20px;border-radius:50%;border:1px solid #e3b65c;color:#f0d08a;display:inline-grid;place-items:center;font-size:12px;font-weight:700;flex:none}
  .tp-pick{display:grid;border:1px solid #5e4a2c;border-radius:9px;overflow:hidden}
  .tp-pick button{all:unset;box-sizing:border-box;cursor:pointer;padding:6px 3px 5px;text-align:center;border-right:1px solid #5e4a2c;background:#211912}.tp-pick button:last-child{border-right:0}
  .tp-pick button b{display:block;font-size:12.5px;color:#e9dcc4}.tp-pick button small{display:block;color:#9c8b6c;font-size:12px}
  .tp-pick button.on{background:linear-gradient(#4a3818,#3a2c16);box-shadow:inset 0 -2px 0 #e3b65c}.tp-pick button.on b{color:#f0d08a}
  .tp-pick button:focus-visible{outline:2px solid #e3b65c;outline-offset:-2px}
  .tp-saved{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:6px}.bk-kit.on button{border-color:#e3b65c !important;color:#f0d08a !important}
  .tp-kit{border:1px solid #6f5630;border-radius:10px;overflow:hidden}
  .tp-kit .bk-r{padding:6px 9px;margin:0;border-bottom:1px solid #3d3020}
  .tp-addb{all:unset;box-sizing:border-box;cursor:pointer;display:flex;width:100%;gap:8px;padding:7px 10px;color:#f0d08a;font-size:12px;background:rgba(217,164,65,.05);border-bottom:1px dashed #5e4a2c}.tp-addb .sub{margin-left:auto}
  .tp-addl{max-height:260px;overflow:auto;border-bottom:1px solid #3d3020;background:rgba(0,0,0,.15)}
  .tp-ao{all:unset;box-sizing:border-box;cursor:pointer;display:flex !important;align-items:center;gap:8px;width:100%;padding:5px 10px !important}.tp-ao:hover{background:rgba(217,164,65,.08)}.tp-plus{color:#f0d08a;font-size:15px}
  .tp-cdl{padding:7px 10px}
  .tp-res{border:1px solid #5e4a2c;border-radius:10px;padding:9px;background:rgba(217,164,65,.06)}
  .tp-gain{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:9px 2px 2px}.tp-gain>b{font-size:20px;color:#8fd16f}.tp-gain span{color:#c9b894;font-size:12px;text-align:right}.tp-gain small{display:block;color:#9c8b6c;font-size:12px}
  .tp-st{display:flex;align-items:center;gap:7px;margin-top:7px;font-size:12px;padding:6px 8px;border-radius:7px;background:rgba(0,0,0,.25)}.tp-st .tx{flex:1}.tp-st.ok{background:rgba(110,170,90,.15)}.tp-st.bad{background:rgba(224,117,96,.15)}
  .tp-st button{padding:2px 8px !important;font-size:12px !important}
  .tp-act{position:sticky;bottom:0;z-index:2;display:flex;gap:8px;padding:9px 0;margin-top:4px;background:var(--bg,#1d1712);border-top:1px solid #3d3020}
  .tp-go{flex:1;padding:9px !important;border-radius:8px !important;border:1px solid #e0b45a !important;background:linear-gradient(#c8963e,#a77a2c) !important;color:#1d1712 !important;font-weight:700;font-size:14px !important}
  .tp-go:disabled{opacity:.45}.tp-sv{padding:9px 12px !important;border-radius:8px !important}
  .tp-save{margin-bottom:8px}.tp-msg{margin:0 0 8px}
  `;
})();
