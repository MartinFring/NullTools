/* NullTools – 📦 Items tab: keep / sell advice for the materials you carry. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, fmtNum } = NT;
  const { FALLBACK, ic, itemHref, link, load, priceInfo, onBody, save, redraw } = C;

  function renderItemsTab() {
    self.NT.items.useCatalog(load(KEYS.shops)); self.NT.items.setTracked(load(KEYS.tracked), load(KEYS.inventory));
    const inv = load(KEYS.inventory);
    if (!inv?.items?.length) return '<div class="empty">Open your Inventory once so NullTools knows what you carry.</div>';
    const rows = inv.items.filter((i) => self.NT.items.isMaterial(i)).map((it) => {
      const a = self.NT.items.advise(it, C.cfg); const pi = priceInfo(it.id, it);
      const pl = pi.plan(Math.max(1, a.sell || 1)); const each = pl.each;
      const where = pl.route === 'market' ? `list ~${pl.eta}d` : pl.route === 'order' ? 'buy order' : 'merchants';
      return { it, a, each, where };
    });
    const sell = rows.filter((r) => r.a.sell).sort((x, y) => y.each * y.a.sell - x.each * x.a.sell);
    const keep = rows.filter((r) => !r.a.sell && !r.a.unknown);
    const unknown = rows.filter((r) => r.a.unknown);
    const total = sell.reduce((s, r) => s + r.each * r.a.sell, 0);
    const line = (r, right) => `<div class="kv"><span>${link(itemHref(r.it.name), `<span${self.NT.itemTip.attr(r.it.name, r.it.id)}>` + ic('item', r.it.name, FALLBACK.item) + esc(r.it.name) + '</span>', '')}
      <span class="sub"> ${r.a.tier}</span></span><b>${right}</b></div>`;
    const kBtn = (r, on) => ` <button type="button" class="kab" data-keepall="${esc(r.it.name)}" data-on="${on ? 1 : 0}" title="${on ? 'Keep all of these: NullTools stops suggesting to sell them' : 'You keep all of these. Press to follow NullTools advice again'}">${on ? '✋ Keep all' : '✋ Follow advice'}</button>`;
    let h = `<h6>Safe to sell ≈ ${fmtNum(total)}g</h6>` + (sell.length ? sell.map((r) => line(r, `${r.a.sell}× ${r.each ? '~' + fmtNum(r.each * r.a.sell) + 'g' + (C.ui.tags === false ? '' : ' ' + r.where) : ''}${kBtn(r, true)}`)).join('') : '<div class="empty">Nothing spare right now.</div>');
    h += `<h6>Keep</h6>` + (keep.length ? keep.map((r) => line(r, r.a.mine ? `${r.it.qty} · yours${kBtn(r, false)}` : `${r.it.qty} / ${r.a.reserve}`)).join('') : '<div class="empty">–</div>');
    if (unknown.length) h += `<h6 title="NullTools knows no use for these yet. The game may give them one later, so there is no sell or keep advice.">No known use – your call</h6>`
      + unknown.map((r) => line(r, `${r.it.qty}${r.each ? ' · worth ~' + fmtNum(r.each) + 'g each' : ''}${kBtn(r, true)}`)).join('');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="tierlist">Open the full tier list</button></div>
      <div class="note">S always keep · A recipes and meals · B Guild missions · C boss trophies, sell · ? no known use yet, no advice. Change how much to keep in Settings.</div>`;
  }

  // ✋ Keep all: the player's own "don't sell this" (nt_keepall), with Undo
  function setKeepAll(name, on) {
    const before = load(KEYS.keepAll, []), list = self.NT.items.toggleKeepAll(before, name, on);
    save(KEYS.keepAll, list); C.cache[KEYS.keepAll] = list; self.NT.items.setKeepAll(list); C.planCache = null; redraw(true);
    C.showToast?.(on ? `Keeping all ${name}. NullTools won't suggest selling it.` : `${name}: following NullTools advice again.`,
      () => { save(KEYS.keepAll, before); C.cache[KEYS.keepAll] = before; self.NT.items.setKeepAll(before); C.planCache = null; redraw(true); });
  }
  onBody.click.push((e) => {
    const b = e.target.closest('[data-keepall]'); if (!b) return false;
    setKeepAll(b.dataset.keepall, b.dataset.on === '1'); return true;
  });

  Object.assign(C, { renderItemsTab, setKeepAll });
})();
