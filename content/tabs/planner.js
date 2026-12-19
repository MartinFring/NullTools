/* NullTools – 🧭 Planner tab (same engine as the Items hub's planner). */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, marketValue, taxRate } = NT;
  const { ic, load, onBody, ui, redraw, saveUi, prices, wTrk } = C;

  /* =====================================================================
   *  🧭 Planner tab (same engine as the Items page)
   * =================================================================== */
  C.planCache = null;
  function plannerNow() {
    if (C.planCache && Date.now() - C.planCache.at < 15000) return C.planCache.P;
    self.NT.items.useCatalog(load(KEYS.shops)); self.NT.items.setTracked(load(KEYS.tracked), load(KEYS.inventory)); self.NT.planner.setFocusPoints(load(KEYS.focusPts));
    const byName = {}; for (const p of Object.values(prices())) if (p?.name) byName[p.name] = p;
    const tax = taxRate(C.cfg);
    const invBy = {}; for (const it of load(KEYS.inventory)?.items || []) invBy[it.name] = it;
    const valueOf = (n) => self.NT.sellNow(byName[n], invBy[n], C.cfg);   // what selling really brings – no inflated asks
    const recipes = Object.values(load(KEYS.shops)?.items || {}).map((it) => ({ ...it, effect: self.NT.items.shortEffect(it) }));
    const P = self.NT.planner.plan({ snap: C.snap || load(KEYS.snap) || {}, fights: C.fights, monsters: load(KEYS.mons, {}), inv: load(KEYS.inventory), valueOf,
      priceOf: (n) => marketValue(byName[n]), gold: load(KEYS.gold)?.g ?? null, skills: load(KEYS.skills)?.skills || {}, catalog: load(KEYS.shops),
      deeds: load(self.NT.KEYS.deeds)?.list || null, deedHist: load(self.NT.KEYS.deedHist, {}), guild: load(KEYS.guild), train: load(KEYS.train), cal: load(KEYS.cal), boons: load(KEYS.boons), recipes, cfg: C.cfg, goals: load(KEYS.goals), here: load('nt_here', null) });
    C.planCache = { at: Date.now(), P };
    return P;
  }
  let plSort = 'gold';
  function renderPlannerTab() {
    if (ui.plFoldV !== 2) { ui.plFold = [...new Set([...(ui.plFold || []).filter((k) => k !== 'Happy jump'), 'Gathering', 'Upgrades & gold'])]; ui.plFoldV = 2; saveUi(); }
    const P = plannerNow(), PL = self.NT.planner;
    if (!P.recs.length && !P.hunts.length) return '<div class="empty">Play a little – open Hunting Grounds, Gathering and your Inventory – and the planner fills up.</div>';
    let rp;
    const row = (r) => {
      const tl = r.link === 'tool' || r.link === 'tierlist';
      return `<div class="plw"><a class="pl" href="${esc(tl ? '#' : abs(r.link || ''))}" ${tl ? `data-tl="${r.link === 'tool' ? 'tools' : 'materials'}"` : ''} title="${esc(r.why)}" data-cat="${esc(r.cat)}">${(rp = PL.recParts(r)).icon}<span class="pm">${rp.title}${rp.why}</span></a>${C.rxBtn(r)}</div>`;
    };
    // each section can be hidden to its header (and a one-line summary); remembered per section
    const folded = new Set(ui.plFold || ['Gathering', 'Upgrades & gold']);
    const sec = (cat, title, sub, body, info, summary) => {
      if (!body) return '';
      const key = title.replace(/&amp;/g, '&'), isF = folded.has(key);
      const fold = `<button type="button" class="fold-b" data-fold="${esc(key)}" aria-expanded="${!isF}" title="${isF ? 'Show' : 'Hide'} ${esc(key)}">${isF ? 'Show' : (self.NT.ICONS ? self.NT.ICONS.span('minimize') : '–')}</button>`;
      return `<section class="pls ${isF ? 'folded' : ''}" data-cat="${cat}"><h6><span>${title}${sub ? ` <span class="sub">${sub}</span>` : ''}</span><span class="h6b">${info && !isF ? PL.infoHtml(info) : ''}${fold}</span></h6>${isF ? (summary ? `<div class="pls-sum" data-fold="${esc(key)}">${summary}</div>` : '') : body}</section>`;
    };
    let h = '';

    // 1. do now – full bars, missions to hand in, repairs
    h += sec('now', 'Do now', '', P.recs.filter((r) => r.cat === 'now' || r.cat === 'missions').slice(0, 4).map(row).join(''));

    // 1b. training – when a focus jump pays off (sweets push focus over max, then train a big pile of energy)
    // one Training section: what to do with today's energy, then the happy jump you're working towards
    const T = P.train;
    if (T || P.jump) {
      const tx = T ? PL.trainHtml(T, { esc, fmt: NT.fmtNum, href: abs('training-hall') }) : { html: '', info: '' };
      const jx = P.jump ? PL.jumpHtml(P.jump, { esc, fmt: NT.fmtNum }) : { html: '', info: '' }, B = P.jump?.best;
      const kit = B ? B.items.map((p) => `${p.n}× ${p.name}`).join(' + ') : '';
      const onList = B && B.items.every((p) => self.NT.items.trackedQty(load(KEYS.tracked, {}), p.name) >= p.n);
      // once the kit is on your list it shrinks to one line; open it for the details
      const jump = jx.html ? `<details class="hj-det" ${onList && !P.jump.ready ? '' : 'open'}><summary><span class="hj-lbl">Happy jump</span>${onList ? `<span class="hj-s">${esc(kit)} · on your tracking list</span>` : ''}</summary>${jx.html}</details>` : '';
      h += sec('craft', 'Training', '', tx.html + jump, tx.info + (jx.info ? '<hr>' + jx.info : ''),
        `${T ? `${T.E}/${T.Emax} energy · ${Math.round(T.F)}/${T.Fmax} focus` : ''}${B ? ` · jump: ${esc(kit)}${P.jump.ready ? ' – <b>ready</b>' : ''}` : ''}`);
    }

    // 2. monsters – gold and XP per courage, from your own fights
    const safe = P.hunts.filter((x) => x.win >= 0.6);
    const bestG = safe[0], bestX = [...safe].sort((a, b) => b.xpc - a.xpc)[0];
    const list = [...P.hunts.filter((x) => x.win >= 0.35)].sort(plSort === 'xp' ? (a, b) => (b.win >= 0.6) - (a.win >= 0.6) || b.xpc - a.xpc : (a, b) => (b.win >= 0.6) - (a.win >= 0.6) || b.gpc - a.gpc).slice(0, 6);
    if (list.length) {
      const sortBtn = (k, l) => `<button data-plsort="${k}" class="${plSort === k ? 'on' : ''}" aria-pressed="${plSort === k}">${l}</button>`;
      let t = `<div class="plh"><div class="seg sm">${sortBtn('gold', 'Gold / courage')}${sortBtn('xp', 'XP / courage')}</div></div><table class="mt"><tr><th>Monster</th><th>Win</th><th>Gold</th><th>XP</th></tr>`;
      for (const x of list) {
        const badge = x === bestG ? '<span class="bdg g">best gold</span>' : x === bestX ? '<span class="bdg x">best XP</span>' : '';
        t += `<tr class="${x.win < 0.6 ? 'risky' : ''}"><td><a href="${esc(abs('hunting-grounds'))}">${ic('monster', x.name)}<span><b>${esc(x.name)}</b>${x.level ? ` <span class="sub">Lv ${x.level}</span>` : ''}${badge}${x.missionLeft ? `<span class="bdg m">📜 ${x.missionLeft} left</span>` : ''}</span></a></td>
          <td class="${x.win >= 0.8 ? 'good' : x.win >= 0.6 ? '' : 'bad'}">${Math.round(x.win * 100)}%</td><td class="${plSort === 'gold' ? 'k' : ''}">${x.gpc.toFixed(1)}</td><td class="${plSort === 'xp' ? 'k' : ''}">${x.xpc.toFixed(2)}</td></tr>`;
      }
      t += `</table>`;
      var monInfo = `<b>Best monsters</b><p>Gold and XP per courage, including what the loot sells for (merchants, buy orders or proven market prices). ${list.some((x) => x.useHist) ? 'Numbers come from your own fights' : 'These are estimates from the monster cards – fight a few times for real numbers'}. A monster under 60% win is shown dimmed with its win chance in red.</p><p>The 📜 tag shows how many kills your open guild missions still need.</p>`;
      t += P.recs.filter((r) => r.cat === 'hunt' && (r.icon === '🧭' || r.icon === '🎯' || r.icon === '💀')).slice(0, 2).map(row).join('');
      h += sec('hunt', 'Best monsters', '', t, typeof monInfo !== 'undefined' ? monInfo : '');
    }

    // 3. shopping & crafting – only what the training plan or your tracked recipes call for
    if (P.crafts?.length) {
      let t = '';
      for (const c of P.crafts.slice(0, 6)) {
        const href = abs((c.r.path || 'shops') + (c.r.id ? '#nt-item-' + c.r.id : ''));
        const head = `<a class="ct-h" href="${esc(href)}">${ic('item', c.r.name, c.r.icon) || `<span class="nt-ci">${c.icon}</span>`}<span class="pm"><b class="nt-tt">${c.qty > 1 ? c.qty + '× ' : ''}${esc(c.r.name)}${wTrk(c.r.name)}</b>
          <small class="nt-why"><span class="nt-cat">${esc(c.famLabel || 'Recipe')}</span>${esc(c.why || c.effect)}${c.gold ? ` · ${NT.fmtNum(c.gold)}g` : ''}</small></span>
          <span class="ct-st">${c.ready ? ((c.r.needs || []).length ? '<span class="pill ok">Ready</span>' : '<span class="pill buy">Buy</span>') : `<span class="pill">${c.pct}%</span>`}</span></a>`;
        const bar = c.ready ? '' : `<span class="nt-pb"><i style="width:${c.pct}%"></i></span>`;
        const mats = c.missing.slice(0, 3).map((m) => `<li class="${m.open === false ? 'blk' : ''}"><a href="${esc(abs(m.link))}"><b>${m.miss}× ${esc(m.name)}</b> <span>${esc(m.where)}${m.courage ? ` · ~${m.courage} courage` : ''}</span></a></li>`).join('');
        t += `<div class="ct" data-cat="craft">${head}${bar}${mats ? `<ul>${mats}</ul>` : ''}</div>`;
      }
      h += sec('craft', 'Shopping &amp; crafting', '', t);
    }

    // 4. gathering and 5. upgrades & gold
    const gR = P.recs.filter((r) => r.cat === 'gather').slice(0, 3), uR = P.recs.filter((r) => r.cat === 'upgrade' || r.cat === 'money').slice(0, 3);
    h += sec('gather', 'Gathering', '', gR.map(row).join(''), '', gR.length ? esc(gR[0].title) + (gR.length > 1 ? ` · +${gR.length - 1} more` : '') : '');
    h += sec('upgrade', 'Upgrades &amp; gold', '', uR.map(row).join(''), '', uR.length ? esc(uR[0].title) + (uR.length > 1 ? ` · +${uR.length - 1} more` : '') : '');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="planner">Open the full planner</button></div>`;
  }
  onBody.click.push((e) => {
    const fb = e.target.closest('[data-fold]'); if (fb) { const k = fb.dataset.fold, f = new Set(ui.plFold || ['Gathering', 'Upgrades & gold']); if (f.has(k)) f.delete(k); else f.add(k); ui.plFold = [...f]; saveUi(); redraw(true); return true; }
    const ps = e.target.closest('[data-plsort]'); if (ps) { plSort = ps.dataset.plsort; redraw(true); return true; }
  });

  Object.assign(C, { plannerNow, renderPlannerTab });
})();
