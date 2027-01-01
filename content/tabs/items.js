/* NullTools – 📦 Items tab: keep / sell advice for the materials you carry. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, fmtNum } = NT;
  const { FALLBACK, ic, itemHref, link, load, priceInfo, onBody, save, redraw } = C;

  // the S–C grade as a small coloured badge, in the grade's own colour (NT.items.TIERS)
  const tierOf = (t) => self.NT.items.TIERS.find((x) => x[0] === t);
  const grade = (t) => { const T = tierOf(t); return T ? ` <span class="grd" style="color:${T[3]};border-color:${T[3]}" title="Grade ${esc(t)}: ${esc(T[1])}">${esc(t)}</span>` : ''; };
  // what each grade means, as a small legend instead of one line of text
  const legend = () => `<div class="grl" role="list">${self.NT.items.TIERS.map(([t, l, d]) => `<div class="grl-r" role="listitem">${grade(t)}<span><b>${esc(l)}</b><small>${esc(d)}</small></span></div>`).join('')}
    <div class="grl-f">Change how much to keep in <a href="#" data-opts>Settings</a>.</div></div>`;
  function renderItemsTab() {
    const pc = C.pc(), inv = pc.inv;
    if (!inv?.items?.length) return C.emptyGo('Open your Inventory once so NullTools knows what you carry.', 'inventory', 'Open Inventory');
    const rows = inv.items.filter((i) => self.NT.items.isMaterial(i)).map((it) => {
      const a = self.NT.items.advise(it, pc); const pi = priceInfo(it.id, it);
      const pl = pi.plan(Math.max(1, a.sell || 1)); const each = pl.each;
      const where = pl.route === 'market' ? `list ~${pl.eta}d` : pl.route === 'order' ? 'buy order' : 'merchants';
      return { it, a, each, where };
    });
    const sell = rows.filter((r) => r.a.sell).sort((x, y) => y.each * y.a.sell - x.each * x.a.sell);
    // worth keeping: spare stock a later use needs (next home, gear further up) – never offered for sale
    const later = rows.filter((r) => r.a.worth);
    const keep = rows.filter((r) => !r.a.sell && !r.a.unknown && !(r.a.worth && !r.a.keep));
    const unknown = rows.filter((r) => r.a.unknown);
    const total = sell.reduce((s, r) => s + r.each * r.a.sell, 0);
    const line = (r, right) => `<div class="kv"><span>${link(itemHref(r.it.name), `<span${self.NT.itemTip.attr(r.it.name, r.it.id)}>` + ic('item', r.it.name, FALLBACK.item) + esc(r.it.name) + '</span>', '')}
      ${grade(r.a.tier)}</span><b>${right}</b></div>`;
    const kBtn = (r, on) => ` <button type="button" class="kab" data-keepall="${esc(r.it.name)}" data-on="${on ? 1 : 0}" title="${on ? 'Keep all of these: NullTools stops suggesting to sell them' : 'You keep all of these. Press to follow NullTools advice again'}">${on ? 'Keep all' : 'Follow advice'}</button>`;
    // v0.64 (UI review): one answer per item – "Sell 1,228 · keep 1" – instead of the same item under Sell and Worth keeping
    const fmtQ = (n) => Math.round(n).toLocaleString('en');
    const WHERE = { merchants: 'at merchants', 'buy order': 'to a buy order' };
    const sellRow = (r) => { const keepN = r.a.worth || 0;
      const q = `Sell ${fmtQ(r.a.sell)}${keepN ? ` <span class="kvk" title="${esc(r.a.why.find((w) => /^Worth keeping/.test(w)) || 'Used later')}">· keep ${fmtQ(keepN)}</span>` : ''}`;
      const p = r.each ? `≈ ${NT.fmtGold(r.each * r.a.sell)}${C.ui.tags === false ? '' : ' ' + (WHERE[r.where] || r.where.replace(/^list ~(\d+)d$/, 'on the Marketplace, ~$1 days'))}` : '';
      return line(r, `<span class="kvr"><span>${q}</span>${p ? `<small>${p}</small>` : ''}</span>${kBtn(r, true)}`); };
    let h = `<h6>Sell${total ? ` ≈ ${NT.fmtGold(total)}` : ''}</h6>` + (sell.length ? sell.map(sellRow).join('') : '<div class="empty">Nothing spare right now.</div>');
    if (keep.length) h += `<h6>Keep</h6>` + keep.map((r) => line(r, r.a.mine ? `${r.it.qty} · yours${kBtn(r, false)}` : `${r.it.qty} / ${r.a.reserve}`)).join('');
    const laterOnly = later.filter((r) => !r.a.sell);   // items you also sell show their "keep N" on the Sell row
    if (laterOnly.length) h += `<h6 title="Not needed for your next step, but used later. Not counted in what you can sell for.">Worth keeping</h6>`
      + laterOnly.map((r) => line(r, `<span title="${esc(r.a.why.find((w) => /^Worth keeping/.test(w)) || '')}">${fmtQ(r.a.worth)} for later</span>`)).join('');
    if (!keep.length && !laterOnly.length && sell.length) h += '<div class="kvnone">Nothing else to keep right now.</div>';
    if (unknown.length) h += `<h6 title="NullTools knows no use for these yet. The game may give them one later, so there is no sell or keep advice.">No known use – your call</h6>`
      + unknown.map((r) => line(r, `${r.it.qty}${r.each ? ' · worth ~' + NT.fmtGold(r.each) + ' each' : ''}${kBtn(r, true)}`)).join('');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="tierlist">Open the full tier list</button></div>
      <details class="grx"${C.grxOpen ? ' open' : ''}><summary data-grx>Item rankings <span class="sub">– what S, A, B and C mean</span></summary>${legend()}</details>`;
  }

  // ✋ Keep all: the player's own "don't sell this" (nt_keepall), with Undo
  // (saving is enough: the Player context is rebuilt with the new list)
  function chooseKeepAll(name, on) {
    const before = load(KEYS.keepAll, []), list = self.NT.items.toggleKeepAll(before, name, on);
    save(KEYS.keepAll, list); redraw(true);
    C.showToast?.(on ? `Keeping all ${name}. NullTools won't suggest selling it.` : `${name}: following NullTools advice again.`,
      () => { save(KEYS.keepAll, before); redraw(true); });
  }
  onBody.click.push((e) => {
    if (e.target.closest('[data-grx]')) { C.grxOpen = !C.grxOpen; return false; }   // stays open when the view redraws
    if (e.target.closest('[data-opts]')) { e.preventDefault(); C.msg({ type: 'options' }); return true; }
    const b = e.target.closest('[data-keepall]'); if (!b) return false;
    chooseKeepAll(b.dataset.keepall, b.dataset.on === '1'); return true;
  });

  Object.assign(C, { renderItemsTab, chooseKeepAll });
})();
