/* NullTools – 🏋 Train Planner view (Items › Train Planner, view key `bank`) and the happy jump helper.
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
  function setBank(b) { save(BANK, b); NT.items.setBank?.(b); C.planCache = null; }
  const haveMap = () => { const h = {}; for (const it of load(KEYS.inventory)?.items || []) h[it.name] = (h[it.name] || 0) + (it.qty || 0); return h; };
  const catalogBy = () => { const o = {}; for (const it of Object.values(load(KEYS.shops)?.items || {})) o[it.name] = it; return o; };
  // half-hour booster slots an item takes (sweets 1, tonics 4 …) – from the shop's "+N min booster cooldown"
  const unitsOf = (cat, name) => { const it = cat[name]; const m = it ? NT.items.cooldownMin(it.stats) : 0; return m ? Math.max(1, Math.round(m / 30)) : 0; };
  const slotsTotal = () => NT.planner.slotsFor(load(KEYS.boons)?.ranks?.ironstomach || 0);
  let msg = '';

  function addTo(shelf, name, qty, note) {
    const b = getBank(), list = b[shelf], e = list.find((x) => x.name === name);
    if (e) e.qty = Math.max(1, (e.qty || 0) + qty); else list.push({ name, qty: Math.max(1, qty), ...(note ? { note } : {}) });
    if (shelf === 'jump') { const i = list.findIndex((x) => x.name === ELIXIR); if (i >= 0 && i !== list.length - 1) list.push(list.splice(i, 1)[0]); }
    setBank(b);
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
    const boons = load(KEYS.boons)?.ranks || {}, tr = load(KEYS.train) || {}, cal = load(KEYS.cal);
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
  function todayStrip(X) {
    if (!X.E) return '<div class="note">Open any game page once so NullTools can read your bars.</div>';
    const n = Math.floor(X.E.cur / 5), m = X.F ? NT.planner.focusMult(X.F.cur) : 1;
    const cell = (icon, lbl, val, sub) => `<div><small>${icon} ${lbl}</small><b>${val}</b><small>${sub}</small></div>`;
    return `<div class="tp-today">${cell('⚡', 'Energy', `${fmtNum(X.E.cur)}<span>/${fmtNum(X.E.max)}</span>`, X.E.cur >= X.E.max ? 'full' : `full ${hhmm(X.E.fullAt)}`)}
      ${X.F ? cell('🕯', 'Focus', `${fmtNum(Math.round(X.F.cur))}<span>/${fmtNum(X.F.max)}</span>`, `×${m.toFixed(2)} gains`) : ''}
      ${cell('🏋', 'Sessions now', fmtNum(n), `${fmtNum(n * 5)} energy`)}
      ${cell('⏳', 'Boosters', X.cdLeftMin > 1 ? `${Math.floor(X.cdLeftMin / 60)}h ${Math.round(X.cdLeftMin % 60)}m` : 'empty', X.cdLeftMin > 1 ? `clear ${hhmm(X.t + X.cdLeftMin * 60)}` : 'room for a full kit')}</div>`;
  }
  /* "After this kit": energy, courage and focus once every item is used, then both Train max rounds */
  function kitPanel(list, cat, title) {
    const X = trainCtx(), items = kitItems(list, cat);
    if (!items.length) return '';
    const full = C.ui.bkFrom === 'full' || !X.E;
    const start = full ? {} : { energy: X.E.cur, courage: X.Cg?.cur, focus: X.F?.cur };
    const max = { energy: X.E?.max || 100, courage: X.Cg?.max || 50, focus: X.F?.max || 100 };
    const R = NT.planner.kitAfter({ items, start, max, prog: X.prog, discipline: X.disc, statPer: X.statPer });
    const fadeAt = NT.nextQuarterHour(X.t); let RA0 = false;
    const bar = (icon, lbl, k, extra) => {
      const a = R.after[k], s = R.start[k], d = R.add[k];
      return `<div class="${d ? 'up' : ''}"><small>${icon} ${lbl}</small><b>${fmtNum(Math.round(a))}</b><small>${d ? `${fmtNum(Math.round(s))} + ${fmtNum(d)}` : `no change`}${extra || ''}</small></div>`;
    };
    let h = `<div class="tp-after"><div class="tp-ah"><b>${title}</b><span class="tp-seg" role="group" aria-label="Start from">
      <button type="button" data-bkfrom="now" class="${full ? '' : 'on'}" aria-pressed="${!full}"${X.E ? '' : ' disabled'}>Bars now</button><button type="button" data-bkfrom="full" class="${full ? 'on' : ''}" aria-pressed="${full}">Full bars</button></span></div>
      <div class="tp-bars">${bar('⚡', 'Energy', 'energy', R.lost.energy ? ` <span class="warn">· ${fmtNum(R.lost.energy)} over the 1,000 cap</span>` : '')}
      ${bar('🔥', 'Courage', 'courage', R.lost.courage ? ` <span class="warn">· ${fmtNum(R.lost.courage)} over the cap (2× max)</span>` : '')}
      ${bar('🕯', `Focus ×${R.focusMult.toFixed(2)}`, 'focus')}</div>`;
    const r1 = R.round1, r2 = R.round2;
    h += `<div class="tp-run"><div><span>🏋 Train max</span><b>${fmtNum(r1.sessions)} sessions</b><small>at ×${r1.avgMult.toFixed(2)} on average · focus ends at ${fmtNum(Math.round(r1.endFocus))}</small></div>`;
    if (r2) h += `<div><span>✨ Elixir, Train max again</span><b>${fmtNum(r2.sessions)} sessions</b><small>at ${fmtNum(Math.round(r2.focus))} focus, ×${r2.avgMult.toFixed(2)} on average</small></div>`;
    h += `<div class="tot"><span>In total</span><b>${R.stats != null ? `≈ +${fmtNum(R.stats)} stats` : `${fmtNum(R.sessions)} sessions`}</b><small>${R.vsNormal ? `${R.vsNormal.toFixed(1)}× a normal day's training (${fmtNum(R.max.energy)} energy at ${fmtNum(R.max.focus)} focus)` : ''}</small></div></div>`;
    // when can it start: bars full and room in the booster cooldown
    const cd = (n) => { const it = cat[n]; return it ? NT.items.cooldownMin(it.stats) || 0 : 0; };
    const mins = items.flatMap((x) => Array(Math.min(x.qty, 200)).fill(cd(x.name))).filter(Boolean);
    const kitMin = mins.reduce((a, b) => a + b, 0) - (mins.length ? Math.min(...mins) : 0);
    const RA = NT.planner.jumpReadyAt({ now: X.t, energyFullAt: X.E && X.E.cur < X.E.max ? X.E.fullAt : null, focusFullAt: X.F && X.F.cur < X.F.max ? X.F.fullAt : null, cdLeftMin: X.cdLeftMin, kitMin, ironRank: X.iron });
    const hv = haveMap(), miss = items.filter((x) => (hv[x.name] || 0) < x.qty);
    if (miss.length) RA.ready = false;
    RA0 = RA.ready;
    const wf = { energy: 'a full energy bar', focus: 'full focus', cooldown: 'room in the booster cooldown' };
    const notes = [];
    if (R.overFocus > 0) notes.push(`Focus above ${fmtNum(R.max.focus)} fades at the next quarter hour${RA0 ? ` (${hhmm(fadeAt)} if you start now)` : ''}: eat the sweets last and train straight away.`);
    if (R.add.courage) notes.push(`Courage doesn't help training. Extra courage stays (it doesn't fade), so it's for hunting afterwards.`);
    if (!full && X.E && X.E.cur < X.E.max && R.add.energy) notes.push(`Your energy isn't full yet (full ${hhmm(X.E.fullAt)}). Energy above max stops the bar refilling, so wait for a full bar before the tonics.`);
    if (R.tol) notes.push(`Adds ${fmtNum(R.tol)} tolerance (boosters stop at 5,760 until you cleanse at the Temple).`);
    h += miss.length && RA.fits && !RA.waitFor.length ? '' : !RA.fits ? '<div class="tp-ready">⚠ <b>Too big for one booster cooldown.</b> <span>The game stops you before the last items. Take something off.</span></div>' : X.E ? `<div class="tp-ready ${RA.ready ? 'ok' : ''}">${RA.ready ? '✅ <b>Ready now.</b> Start just after a quarter hour (:00, :15, :30, :45).' : `⏰ <b>Best start: ${hhmm(RA.startAt)}</b> <span>waiting for ${RA.waitFor.map((k) => wf[k]).join(' and ')}</span>`}</div>` : '';
    if (miss.length) h += `<div class="tp-ready">🛒 <b>Still to get:</b> <span>${miss.map((x) => `${x.qty - (hv[x.name] || 0)}× ${esc(x.name)}`).join(', ')}</span></div>`;
    if (notes.length) h += `<ul class="tp-notes">${notes.map((n) => `<li>${n}</li>`).join('')}</ul>`;
    return h + '</div>';
  }
  function tile(e, have) {
    const own = have[e.name] || 0, miss = own < e.qty;
    return `<span class="bk-t${miss ? ' miss' : ''}" title="${esc(e.name)}: ${own} of ${e.qty} in your inventory"${NT.itemTip.attr(e.name)}>${ic('item', e.name, C.FALLBACK.potion)}<i>${miss ? `${own}/${e.qty}` : '×' + e.qty}</i></span>`;
  }
  function jumpShelf(b, have) {
    const cat = catalogBy(), J = b.jump, run = load(RUN);
    const used = J.reduce((a, e) => a + unitsOf(cat, e.name) * e.qty, 0), total = slotsTotal();
    const missing = J.filter((e) => (have[e.name] || 0) < e.qty);
    let h = `<div class="bk-tray"><div class="bk-hd"><span>🍯</span><b>Next happy jump</b>${J.length ? `<button type="button" class="bk-go" data-bk="start">${run ? 'Resume' : 'Start'}</button>` : ''}</div>`;
    h += J.length ? `<div class="bk-tiles">${J.map((e) => tile(e, have)).join('')}</div>` : '<div class="empty">Nothing pinned yet. Use the planner\'s kit below, press 🍯 Jump on a booster in the Bag, build your own kit, or add one at the bottom.</div>';
    if (J.length) h += `<div class="bk-cd"><span>Cooldown room</span><span class="bk-bar"><i style="width:${Math.min(100, (used / total) * 100)}%${used > total ? ';background:#e07560' : ''}"></i></span><span>${used} / ${total}</span></div>`;
    if (used > total) h += `<div class="note warn">That's more than one booster cooldown holds (${total} half-hour slots). Take something off.</div>`;
    h += presetsHtml(J, have, cat);
    h += `<div class="row-btns" style="margin-top:8px"><button type="button" data-bk="build" class="${C.ui.bkBuild ? 'on' : ''}" aria-pressed="${!!C.ui.bkBuild}">✎ Build my own kit</button></div>`;
    const kits = load('nt_kits', []);
    if (kits.length) h += `<div class="bk-kits">${kits.map((k, i) => `<span class="bk-kit"><button type="button" data-bkkit="${i}" title="${esc(k.items.map((x) => `${x.qty}× ${x.name}`).join(' + '))}">${esc(k.name)}</button><button type="button" class="x" data-bkkitdel="${i}" aria-label="Delete kit ${esc(k.name)}">×</button></span>`).join('')}</div>`;
    h += '</div>';
    if (C.ui.bkBuild) h += builder(J, have, cat, total);
    else if (J.length) h += kitPanel(J, cat, 'After this jump');
    if (J.length) {
      h += `<h6>Order <span class="sub">· tonics first, sweets right before training</span></h6>`;
      h += J.map((e, i) => `<div class="bk-r" data-i="${i}"><span class="bk-n">${i + 1}</span>${ic('item', e.name, C.FALLBACK.potion)}<span class="m"><b${NT.itemTip.attr(e.name)}>${esc(e.name)}</b><small>${(have[e.name] || 0) >= e.qty ? `<span class="good">have ${have[e.name]}</span>` : `<span class="warn">have ${have[e.name] || 0} · to get ${e.qty - (have[e.name] || 0)}</span>`}${unitsOf(cat, e.name) ? ` · ${unitsOf(cat, e.name) * e.qty} slot${unitsOf(cat, e.name) * e.qty === 1 ? '' : 's'}` : ''}</small></span>
        <span class="bk-q"><button type="button" data-bkq="-1" aria-label="One fewer">−</button><b>${e.qty}</b><button type="button" data-bkq="1" aria-label="One more">+</button></span>
        <span class="bk-mv"><button type="button" data-bkmv="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" data-bkmv="1" aria-label="Move down"${i < J.length - 1 ? '' : ' disabled'}>↓</button></span><button type="button" class="x" data-bkdel aria-label="Unpin ${esc(e.name)}">×</button></div>`).join('');
      if (missing.length) h += `<div class="row-btns" style="margin-top:6px"><button type="button" data-bk="trackmiss">⭐ Put the ${missing.length === 1 ? 'missing item' : missing.length + ' missing items'} on the tracking list</button></div>`;
      h += `<div class="sub" style="margin-top:6px">Train max comes after the sweets${J.some((e) => e.name === ELIXIR) ? `, then the ${ELIXIR} and a second round` : ''}. The helper shows each step.</div>`;
    }
    return h;
  }
  /* Kit presets: Starter / Mid / Late game, picked by the jump planner for training gain (shared/planner.js kitPresets) */
  function presetList(have) {
    let ps = []; try { ps = C.plannerNow().jump?.presets || []; } catch (e) { /* planner not ready */ }
    const el = (have[ELIXIR] || 0) > 0;
    return ps.map((p) => ({ ...p, list: [...p.kit.items.map((x) => ({ name: x.name, qty: x.n })), ...(el ? [{ name: ELIXIR, qty: 1 }] : [])] }));
  }
  function presetsHtml(J, have, cat) {
    const ps = presetList(have); if (!ps.length) return '';
    const X = trainCtx(), max = { energy: X.E?.max || 100, courage: X.Cg?.max || 50, focus: X.F?.max || 100 };
    const cur = J.map((e) => `${e.name}:${e.qty}`).sort().join('|');
    const alias = {}; for (const p of ps) if (p.same) (alias[p.same] ||= []).push(p.name);
    const rows = ps.filter((p) => !p.same).map((p) => {
      const R = NT.planner.kitAfter({ items: kitItems(p.list, cat), max, prog: X.prog, discipline: X.disc, statPer: X.statPer });
      const on = p.list.map((e) => `${e.name}:${e.qty}`).sort().join('|') === cur;
      const buy = p.kit.items.reduce((g, x) => g + Math.max(0, x.n - (have[x.name] || 0)) * (NT.items.goldOf(x.r?.price) || 0), 0);
      return `<div class="tp-pre${on ? ' on' : ''}"><div class="m"><b>${esc(p.name)}</b>${alias[p.name] ? `<small class="sub">also the ${esc(alias[p.name].join(' and '))} for you</small>` : ''}<small>${esc(p.kit.items.map((x) => `${x.n}× ${x.name}`).join(' + '))}</small>
        <small class="tp-pn">⚡ ${fmtNum(R.after.energy)} · 🕯 ${fmtNum(Math.round(R.after.focus))} · ${R.stats != null ? `+${fmtNum(R.stats)} stats` : `${fmtNum(R.sessions)} sessions`} · <b>${R.vsNormal ? R.vsNormal.toFixed(1) + '× a normal day' : ''}</b> · ${buy ? `${fmtNum(buy)}${buy >= 10000 ? ' gold' : 'g'} to buy` : 'all in your inventory'}${(p.kit.matNeeds || []).filter((m) => m.qty > m.have).length ? ` + ${esc(p.kit.matNeeds.filter((m) => m.qty > m.have).map((m) => `${m.qty - m.have}× ${m.name}`).join(', '))}` : ''}</small></div>
        <span class="tp-pb row-btns">${on ? '<span class="good">Your next jump</span>' : `<button type="button" data-bkpre="${p.key}" data-act="use">Use</button>`}<button type="button" data-bkpre="${p.key}" data-act="edit">Edit</button></span></div>`;
    }).join('');
    return `<div class="tp-pres"><h6>Kit presets <span class="sub">· picked for training gain from what the shops sell you</span></h6>${rows}<div class="sub" style="margin-top:4px">${'Starter: shop gold only. Mid: the most training per gold. Late game: the biggest jump one cooldown holds.'}${(have[ELIXIR] || 0) > 0 ? ' Your Dawnbreak Elixir is added to each.' : ''}</div></div>`;
  }
  /* ✎ Build my own kit: every booster the shops sell (the ones you own first), with how much cooldown each takes */
  let draft = null;
  function builder(J, have, cat, total) {
    if (!draft) draft = Object.fromEntries(J.map((e) => [e.name, e.qty]));
    const all = Object.keys(cat).filter((n) => unitsOf(cat, n) > 0);
    if ((have[ELIXIR] || 0) > 0 || draft[ELIXIR]) all.push(ELIXIR);
    if (!all.length) return '<div class="note">Open the shops once so NullTools knows which boosters exist and how much cooldown each takes.</div>';
    const used = Object.entries(draft).reduce((a, [n, q]) => a + unitsOf(cat, n) * q, 0);
    const row = (n) => { const u = n === ELIXIR ? 0 : unitsOf(cat, n), q = draft[n] || 0, own = have[n] || 0;
      return `<div class="bk-r bb${q ? ' on' : ''}" data-bbn="${esc(n)}">${ic('item', n, C.FALLBACK.potion)}<span class="m"><b${NT.itemTip.attr(n)}>${esc(n)}</b><small>${esc(NT.items.shortEffect?.(cat[n] || {}) || '')}${u ? ` · ${u} slot${u === 1 ? '' : 's'} each` : n === ELIXIR ? ' · refills energy, keeps focus' : ''} · <span class="${own >= q ? '' : 'warn'}">have ${own}</span></small></span>
        <span class="bk-q"><button type="button" data-bbq="-1" aria-label="One fewer"${q ? '' : ' disabled'}>−</button><b>${q}</b><button type="button" data-bbq="1" aria-label="One more">+</button></span></div>`; };
    const owned = all.filter((n) => have[n] || draft[n]).sort((a, b) => unitsOf(cat, b) - unitsOf(cat, a));
    const rest = all.filter((n) => !owned.includes(n)).sort((a, b) => unitsOf(cat, b) - unitsOf(cat, a));
    return `<div class="bk-build"><div class="bk-hd"><b>Your own kit</b><span class="sub">${used} / ${total} cooldown slots</span></div>
      <div class="bk-cd"><span class="bk-bar"><i style="width:${Math.min(100, (used / total) * 100)}%${used > total ? ';background:#e07560' : ''}"></i></span></div>
      ${kitPanel(Object.entries(draft).map(([name, qty]) => ({ name, qty })), cat, 'After your kit') || '<div class="sub" style="margin:4px 0 6px">Press + on a booster: NullTools shows your energy, courage and focus after the kit, and the training it gives.</div>'}
      ${owned.map(row).join('') || '<div class="empty">You own no boosters yet. Pick from the shop list below.</div>'}
      ${rest.length ? `<details class="bb-more"><summary>Boosters you don't own (${rest.length})</summary>${rest.map(row).join('')}</details>` : ''}
      ${used > total ? `<div class="note warn">More than one booster cooldown holds. Take something off.</div>` : ''}
      <div class="row-btns" style="margin-top:6px"><button type="button" data-bk="builduse" class="prim">Use as my next jump</button><button type="button" data-bk="buildclear">Clear</button></div>
      <div class="lo-save"><input type="text" data-bkkitname maxlength="30" placeholder="Save as, e.g. Cheap kit" aria-label="Kit name"><button type="button" data-bk="buildsave">💾 Save kit</button></div></div>`;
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
        right = `<span class="bk-tag ${pl.route === 'market' || pl.route === 'order' ? 'l' : 'm'}">${where}${g ? ' · ' + fmtNum(Math.round(g)) + 'g' : ''}</span>`;
      }
      return `<div class="bk-r" data-i="${i}">${ic('item', e.name, C.FALLBACK.item)}<span class="m"><b${NT.itemTip.attr(e.name)}>${esc(e.name)} ×${e.qty}</b></span>${right}<button type="button" class="x" data-bkdel aria-label="Remove ${esc(e.name)}">×</button></div>`;
    }).join('');
    return `<h6>For sale${tot ? ` ≈ ${fmtNum(Math.round(tot))}g` : ''} <a class="lnk sub" href="${abs('market')}">· Marketplace ↗</a></h6>` + rows;
  }
  function renderBankTab() {
    ensureCss();
    const b = getBank(), have = haveMap(), cur = C.ui.bkShelf || 'jump';
    let h = shelfTabs(b);
    if (cur === 'jump') h += todayStrip(trainCtx());
    h += cur === 'jump' ? jumpShelf(b, have) : cur === 'later' ? laterShelf(b, have) : saleShelf(b, have);
    h += `<div class="bk-add"><span class="pk-w"><input placeholder="Add an item you own…" data-bkname aria-label="Item" autocomplete="off" role="combobox" aria-expanded="false"></span><input type="number" min="1" value="1" data-bkn aria-label="How many">
      <select data-bkto aria-label="Where">${SHELVES.map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" data-bk="add">Add</button></div>`;
    if (msg) h += `<div class="note">${esc(msg)}</div>`;
    return h + asideRow(b) + `<div class="note">Pinned and "later" items are reserved: sell advice and quick focus jumps leave them alone.</div>`;
  }

  /* ---------- clicks in the window ---------- */
  onBody.click.push((e) => {
    const pr = e.target.closest('[data-bkpre]');
    if (pr) {
      const p = presetList(haveMap()).find((x) => x.key === pr.dataset.bkpre); if (!p) return true;
      const list = kitOrder(p.list.map((x) => ({ ...x })), catalogBy());
      if (pr.dataset.act === 'use') { const b = getBank(); b.jump = list; setBank(b); msg = `${p.name} is now your next jump.`; }
      else { draft = Object.fromEntries(list.map((x) => [x.name, x.qty])); C.ui.bkBuild = true; saveUi(); msg = `${p.name} is in the kit builder. Change it and press Use as my next jump.`; }
      redraw(true); return true;
    }
    const fr = e.target.closest('[data-bkfrom]'); if (fr) { C.ui.bkFrom = fr.dataset.bkfrom; saveUi(); redraw(true); return true; }
    const sh = e.target.closest('[data-bkshelf]'); if (sh) { C.ui.bkShelf = sh.dataset.bkshelf; saveUi(); redraw(true); return true; }
    const pin = e.target.closest('[data-bkpin]');
    if (pin) {
      const name = pin.dataset.bkpin, b = getBank(), on = b.jump.find((x) => x.name === name);
      if (on) b.jump = b.jump.filter((x) => x !== on), setBank(b);
      else { let n = 1; try { n = C.plannerNow().jump?.best?.items?.find((p) => p.name === name)?.n || 1; } catch (er) { /* */ } addTo('jump', name, n); }
      redraw(true); return true;
    }
    const bq = e.target.closest('[data-bbq]');
    if (bq) { const n = bq.closest('[data-bbn]').dataset.bbn; draft = draft || {}; draft[n] = Math.max(0, (draft[n] || 0) + +bq.dataset.bbq); if (!draft[n]) delete draft[n]; redraw(true); return true; }
    const kk = e.target.closest('[data-bkkit]');
    if (kk) { const k = load('nt_kits', [])[+kk.dataset.bkkit]; if (k) { const b = getBank(); b.jump = k.items.map((x) => ({ ...x })); setBank(b); msg = `"${k.name}" is now your next jump.`; } redraw(true); return true; }
    const kd = e.target.closest('[data-bkkitdel]');
    if (kd) { const kits = load('nt_kits', []); const x = kits.splice(+kd.dataset.bkkitdel, 1)[0]; save('nt_kits', kits); msg = x ? `Deleted kit "${x.name}".` : ''; redraw(true); return true; }
    const op = e.target.closest('[data-pkopt]');
    if (op) { const box = op.closest('.bk-add'); const inp = box.querySelector('[data-bkname]'); inp.value = op.dataset.pkopt; box.querySelector('.pk-list')?.remove(); box.querySelector('[data-bkn]')?.focus(); return true; }
    const t = e.target.closest('[data-bk],[data-bkq],[data-bkmv],[data-bkdel],[data-bktojump]'); if (!t) return;
    const cur = C.ui.bkShelf || 'jump', b = getBank(), list = b[cur], i = +(t.closest('.bk-r')?.dataset.i ?? -1);
    msg = '';
    if (t.dataset.bk === 'start') { startRun(); return true; }
    if (t.dataset.bk === 'build') { C.ui.bkBuild = !C.ui.bkBuild; draft = null; saveUi(); redraw(true); return true; }
    if (t.dataset.bk === 'buildclear') { draft = {}; redraw(true); return true; }
    if (t.dataset.bk === 'builduse' || t.dataset.bk === 'buildsave') {
      const items = kitOrder(Object.entries(draft || {}).filter(([, q]) => q > 0).map(([name, qty]) => ({ name, qty })), catalogBy());
      if (!items.length) { msg = 'Add at least one booster with +.'; redraw(true); return true; }
      if (t.dataset.bk === 'builduse') { b.jump = items; setBank(b); C.ui.bkBuild = false; draft = null; saveUi(); msg = 'Your kit is now the next jump.'; }
      else { const name = (C.body.querySelector('[data-bkkitname]')?.value || '').trim().slice(0, 30) || `Kit ${load('nt_kits', []).length + 1}`;
        const kits = load('nt_kits', []), i = kits.findIndex((k) => k.name.toLowerCase() === name.toLowerCase());
        if (i >= 0) kits[i].items = items; else kits.push({ name, items }); save('nt_kits', kits); msg = `Saved kit "${name}". Press it any time to make it your next jump.`; }
      redraw(true); return true;
    }
    if (t.dataset.bk === 'usekit') {
      const kit = C.plannerNow().jump?.best; if (!kit) return true;
      const keep = b.jump.filter((x) => !kit.items.some((p) => p.name === x.name));
      b.jump = [...kit.items.map((p) => ({ name: p.name, qty: p.n })), ...keep];
      const ei = b.jump.findIndex((x) => x.name === ELIXIR); if (ei >= 0) b.jump.push(b.jump.splice(ei, 1)[0]);
      else if ((haveMap()[ELIXIR] || 0) > 0) b.jump.push({ name: ELIXIR, qty: 1 });
      setBank(b); redraw(true); return true;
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
    if (t.dataset.bkq) list[i].qty = Math.max(1, list[i].qty + +t.dataset.bkq);
    else if (t.dataset.bkmv) { const j = i + +t.dataset.bkmv; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; }
    else if (t.hasAttribute('data-bkdel')) list.splice(i, 1);
    else if (t.hasAttribute('data-bktojump')) { const x = list.splice(i, 1)[0]; setBank(b); addTo('jump', x.name, x.qty); redraw(true); return true; }
    setBank(b); redraw(true); return true;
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
    const b = getBank(), i = +n.closest('.bk-r').dataset.i; if (b.later[i]) { b.later[i].note = n.value.trim().slice(0, 60); setBank(b); }
  });

  // 🍯 Jump on boosters in the Bag: marks an item for your next happy jump (Items › Train Planner). Not the game's 📍 pack pin.
  C.bankPinBtn = (name) => {
    ensureCss();
    const on = getBank().jump.find((x) => x.name === name);
    return `<button type="button" data-bkpin="${esc(name)}" class="jp${on ? ' on' : ''}" aria-pressed="${!!on}" title="${on ? `In your next happy jump plan (${on.qty}) – press to take it out` : 'Add to your next happy jump plan (Items › Train Planner)'}">🍯 ${on ? `In jump ×${on.qty}` : 'Jump'}</button>`;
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
        const row = C.bag?.rows.find((r) => r.name === st.name && r.forms.use);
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
  .pk-g{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#9c8b6c;padding:6px 10px 2px}
  .pk-o{display:flex;align-items:center;gap:6px;width:100%;background:none;border:0;color:#e9dcc4;font:inherit;font-size:12.5px;text-align:left;padding:4px 10px;cursor:pointer} .pk-o:hover,.pk-o:focus-visible{background:#3b2f1c;outline:0}
  .bk-add .pk-o{background:none;border:0;border-radius:0;color:#e9dcc4;font-size:12.5px;padding:4px 10px} .bk-add .pk-o:hover{background:#3b2f1c}
  .pk-o .pn{flex:1;min-width:0} .pk-o small{color:#9c8b6c} .pk-o img.ic{width:20px;height:20px}
  .bk-dr{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:9px}
  .bk-dr button{border:1px solid #5e4a2c;border-radius:8px 8px 3px 3px;padding:6px 7px 7px;background:linear-gradient(#2f251b,#211912);color:#e9dcc4;font:inherit;text-align:left;cursor:pointer;position:relative}
  .bk-dr button:after{content:"";position:absolute;left:38%;right:38%;bottom:3px;height:3px;border-radius:2px;background:#5e4a2c}
  .bk-dr button b{display:block;font-size:12px}.bk-dr button small{color:#9c8b6c;font-size:10.5px}
  .bk-dr button.on{border-color:#d9a441;background:linear-gradient(#3e3020,#2a2016);box-shadow:inset 0 2px 0 #d9a441}.bk-dr button.on:after{background:#d9a441}
  .bk-tray{border:1px solid #d9a441;border-radius:10px;padding:8px 9px 9px;margin-bottom:8px;background:linear-gradient(180deg,rgba(217,164,65,.14),rgba(0,0,0,.12))}
  .bk-hd{display:flex;align-items:center;gap:7px}.bk-hd b{flex:1;font-family:Cinzel,Georgia,serif;font-size:14px;color:#f0d08a}
  .bk-go,.jh-big{background:linear-gradient(#e0b45a,#c8963e);color:#1c140c;border:1px solid #e0b45a;border-radius:6px;font:inherit;font-weight:600;cursor:pointer;padding:4px 12px}
  .bk-tiles{display:flex;flex-wrap:wrap;gap:6px;margin:9px 0 7px}
  .bk-t{width:42px;height:42px;border:1px solid #7a5f36;border-radius:7px;background:rgba(0,0,0,.35);display:grid;place-items:center;position:relative}
  .bk-t .ic{width:28px;height:28px;margin:0}.bk-t i{position:absolute;bottom:0;right:2px;font-style:normal;font-size:10px;text-shadow:0 0 2px #000,0 0 2px #000}
  .bk-t.miss{border-style:dashed;border-color:#e0a03a}.bk-t.miss .ic{opacity:.6}
  .bk-cd{display:flex;align-items:center;gap:7px;font-size:11px;color:#9c8b6c}.bk-bar{flex:1;height:5px;background:#1a140f;border-radius:3px;overflow:hidden}.bk-bar i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .bk-sug{display:flex;gap:7px;align-items:center;padding:6px 8px;border:1px dashed #9b7433;border-radius:8px;margin-top:8px}
  .bk-sug .m,.bk-r .m{flex:1;min-width:0}.bk-sug small,.bk-r small{display:block;color:#9c8b6c;font-size:11px}
  .bk-sug button,.bk-r button,.bk-add button,.jh-f button,.jh-sec{background:#3a2c1c;border:1px solid #6b5432;color:#f0d08a;border-radius:6px;font:inherit;font-size:12px;cursor:pointer;padding:3px 8px}
  .bk-r{display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid #3a2e20}
  .bk-r .ic{width:22px;height:22px;margin:0}.bk-r .m b{font-size:12.5px;font-weight:600}
  .bk-n{width:18px;height:18px;border-radius:50%;border:1px solid #9b7433;color:#f0d08a;font-size:10px;display:grid;place-items:center;flex:none}
  .bk-q{display:inline-flex;align-items:center;gap:3px}.bk-q b{min-width:16px;text-align:center}.bk-q button,.bk-mv button{padding:1px 6px}
  .bk-mv{display:inline-flex;gap:2px}.bk-r button.x{border-color:transparent;background:none;color:#9c8b6c}
  .bk-r button:disabled{opacity:.35;cursor:default}
  .bk-note{width:100%;margin-top:3px;background:#120e0a;color:#e9dcc4;border:1px solid #3d3020;border-radius:5px;padding:2px 5px;font:inherit;font-size:11.5px}
  .bk-tag{font-size:11px;padding:1px 8px;border-radius:9px;white-space:nowrap}.bk-tag.m{background:#3b2f1c;color:#e3c17a}.bk-tag.l{background:#1d2f4a;color:#8ab4f0}
  .bk-add{display:flex;gap:5px;margin-top:10px;flex-wrap:wrap}.bk-add input[data-bkname]{flex:1;min-width:120px}.bk-add input[data-bkn]{width:52px}
  .bk-add input,.bk-add select{background:#120e0a;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 5px;font:inherit}
  button[data-bkpin].on{border-color:#d9a441;background:#4a3818}
  .jh{position:fixed;left:16px;top:72px;width:290px;background:linear-gradient(#2c231b,#221a14);border:1px solid #d9a441;border-radius:12px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 0 0 1px rgba(217,164,65,.2),0 12px 34px rgba(0,0,0,.7);z-index:3}
  .jh-t{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid #4a3a25}.jh-t b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:15px}
  .jh .ib{background:none;border:1px solid #5a4629;color:#cdb991;border-radius:5px;width:24px;height:24px;padding:0;cursor:pointer;font-size:14px}
  .jh-b{padding:8px 12px 12px}
  .jh-med{position:relative;width:176px;height:176px;margin:2px auto 6px;display:grid;place-items:center}.jh-med svg{position:absolute;inset:0;width:100%;height:100%}
  .jh-coin{width:124px;height:124px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#4a3a22,#1e1710 70%);border:2px solid #9b7433;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:inset 0 0 18px rgba(0,0,0,.7)}
  .jh-coin .ic.big{width:52px;height:52px;margin:0}.jh-coin small{color:#9c8b6c;font-size:10px;letter-spacing:.06em;text-transform:uppercase}
  .jh-g .ni{width:44px;height:44px;color:#e3b65c}.jh-tl .jh-g .ni,.jh-ring .jh-g .ni{width:18px;height:18px}
  .jh-clock{position:absolute;bottom:-2px;left:50%;transform:translateX(-50%);background:#1d1712;border:1px solid #9b7433;border-radius:10px;padding:1px 9px;font-size:11.5px;color:#f0d08a;white-space:nowrap}
  .jh-clock.red{border-color:#e07560;color:#e07560}
  .jh-ti{text-align:center;margin:6px 0 8px}.jh-ti b{display:block;font-family:Cinzel,Georgia,serif;font-size:17px;color:#f0d08a}.jh-ti small{color:#9c8b6c}
  .jh-big{display:block;width:100%;text-align:center;padding:9px;font-size:14px;border-radius:8px;text-decoration:none;margin-bottom:6px}
  .jh-big:disabled{opacity:.6}
  .jh-sec{display:block;width:100%;padding:6px;margin-bottom:6px}
  .jh-prog{height:6px;background:#1a140f;border-radius:3px;overflow:hidden;margin:4px 0 3px}.jh-prog i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .jh-ph{display:flex;justify-content:space-between;font-size:10.5px;color:#9c8b6c}.jh-ph .d{color:#8fd16f}.jh-ph .c{color:#f0d08a}
  .jh-m{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}.jh-m div{background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px;font-size:11px;color:#9c8b6c}.jh-m b{display:block;font-size:13px;color:#e9dcc4}
  .jh-m .ni{width:11px;height:11px}
  .jh-next{display:flex;gap:5px;align-items:center}.jh-next small{color:#9c8b6c;font-size:11px;margin-right:2px}
  .jh-tl{width:36px;height:36px;border:1px solid #5a4629;border-radius:6px;background:rgba(0,0,0,.3);display:grid;place-items:center;position:relative}.jh-tl .ic{width:24px;height:24px;margin:0}.jh-tl i{position:absolute;bottom:0;right:2px;font-style:normal;font-size:9.5px;text-shadow:0 0 2px #000}
  .jh-f{display:flex;justify-content:space-between;gap:6px;margin-top:9px}.jh-f button{background:none;border-color:transparent;color:#d9a441}.jh-f button:disabled{opacity:.35}
  .jh .note{margin:4px 0;padding:5px 8px;border-radius:6px;background:rgba(0,0,0,.22);font-size:11.5px;color:#b9a888}.jh .note.warn{color:#e0a03a}
  .jh.min{width:auto;border-radius:12px}
  .jh-pill{display:flex;align-items:center;gap:9px;padding:6px 8px}.jh-pill .m{min-width:0}.jh-pill b{display:block;font-size:13px}.jh-pill small{color:#9c8b6c;font-size:11px}
  .jh-ring{width:43px;height:43px;position:relative;display:grid;place-items:center;flex:none}.jh-ring svg{position:absolute;inset:0;width:100%;height:100%}.jh-ring .ic{width:22px;height:22px;margin:0}
  .jh-use{background:linear-gradient(#e0b45a,#c8963e);color:#1c140c;border:1px solid #e0b45a;border-radius:6px;font:inherit;font-weight:600;cursor:pointer;padding:6px 14px}
  .jh.mob{left:0;right:0;top:auto;bottom:0;width:auto;border-radius:16px 16px 0 0;border-bottom:0}
  .jh.mob .jh-med{width:200px;height:200px}.jh.mob .jh-coin{width:140px;height:140px}.jh.mob .jh-big{padding:13px;font-size:15px}
  .jh.mob .ib{width:40px;height:40px;border-radius:9px}.jh.mob .jh-f button{padding:8px 10px;font-size:13px}
  .jh.mob.min{left:10px;right:10px;bottom:12px;border-radius:12px;border-bottom:1px solid #d9a441}
  .jh.mob .jh-use{padding:10px 16px;font-size:14px}

  .tp-today{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:8px}
  .tp-today>div,.tp-bars>div{border:1px solid #4a3a25;border-radius:8px;padding:5px 7px;background:rgba(0,0,0,.18);min-width:0}
  .tp-today small,.tp-bars small{display:block;color:#9c8b6c;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tp-today b,.tp-bars b{display:block;font-size:15px;color:#f0d08a;line-height:1.25}.tp-today b span{font-size:11px;color:#9c8b6c;font-weight:normal}
  .tp-after{border:1px solid #6f5630;border-radius:9px;padding:7px 8px;margin:8px 0;background:rgba(217,164,65,.06)}
  .tp-ah{display:flex;align-items:center;gap:6px;margin-bottom:6px}.tp-ah b{flex:1;font-family:Cinzel,Georgia,serif;color:#f0d08a;font-size:13px}
  .tp-seg{display:inline-flex;border:1px solid #5e4a2c;border-radius:7px;overflow:hidden}
  .tp-seg button{border:0 !important;border-radius:0 !important;padding:2px 8px !important;font-size:11px !important;background:transparent !important;color:#bfae8e !important;min-height:0 !important}
  .tp-seg button.on{background:#4a3818 !important;color:#f0d08a !important}
  .tp-bars{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
  .tp-bars>div.up{border-color:#9b7433}.tp-bars small .warn{color:#e09a60}
  .tp-run{margin-top:6px;display:grid;gap:3px}
  .tp-run>div{display:grid;grid-template-columns:auto 1fr;column-gap:8px;align-items:baseline;font-size:12px}
  .tp-run span{color:#cdbb98}.tp-run b{text-align:right;color:#e9dcc4}.tp-run small{grid-column:1/-1;color:#9c8b6c;font-size:10.5px}
  .tp-run .tot{border-top:1px solid #4a3a25;padding-top:4px}.tp-run .tot b{color:#9fd08a;font-size:14px}
  .tp-ready{margin-top:6px;font-size:12px;padding:5px 7px;border-radius:7px;background:rgba(0,0,0,.2)}.tp-ready.ok{background:rgba(110,170,90,.14)}.tp-ready span{color:#9c8b6c}
  .tp-notes{margin:6px 0 0;padding-left:16px;font-size:11px;color:#a8977a}.tp-notes li{margin:2px 0}
  .tp-aside{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;font-size:12px}
  .tp-aside button i{font-style:normal;background:#4a3a25;border-radius:8px;padding:0 5px;font-size:10.5px}.tp-aside button.on{border-color:#d9a441 !important}
  .tp-back{display:flex;align-items:center;gap:8px;margin-bottom:8px}.tp-back b{color:#f0d08a}
  @media (max-width:520px){.tp-today{grid-template-columns:repeat(2,1fr)}}

  .tp-pres{margin:8px 0 2px}.tp-pres h6{margin:0 0 5px}
  .tp-pre{display:flex;align-items:center;gap:8px;border:1px solid #4a3a25;border-radius:8px;padding:6px 8px;margin-bottom:5px;background:rgba(0,0,0,.16)}
  .tp-pre.on{border-color:#9b7433;background:rgba(217,164,65,.08)}
  .tp-pre .m{flex:1;min-width:0}.tp-pre .m>b{color:#f0d08a;font-size:12.5px;margin-right:6px}.tp-pre small{display:block;color:#9c8b6c;font-size:11px}
  .tp-pre small.tp-pn{color:#cdbb98}.tp-pre small.tp-pn b{color:#9fd08a;font-weight:600}.tp-pre .m>small.sub{display:inline}
  .tp-pb{display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:center;font-size:11px}
  `;
})();
