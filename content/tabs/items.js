/* NullTools – 📦 Items tab: keep / sell advice for the materials you carry. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, fmtNum } = NT;
  const { FALLBACK, ic, itemHref, link, load, priceInfo } = C;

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
    const keep = rows.filter((r) => !r.a.sell);
    const total = sell.reduce((s, r) => s + r.each * r.a.sell, 0);
    const line = (r, right) => `<div class="kv"><span>${link(itemHref(r.it.name), `<span${self.NT.itemTip.attr(r.it.name, r.it.id)}>` + ic('item', r.it.name, FALLBACK.item) + esc(r.it.name) + '</span>', '')}
      <span class="sub"> ${r.a.tier}</span></span><b>${right}</b></div>`;
    let h = `<h6>Safe to sell ≈ ${fmtNum(total)}g</h6>` + (sell.length ? sell.map((r) => line(r, `${r.a.sell}× ${r.each ? '~' + fmtNum(r.each * r.a.sell) + 'g' + (C.ui.tags === false ? '' : ' ' + r.where) : ''}`)).join('') : '<div class="empty">Nothing spare right now.</div>');
    h += `<h6>Keep</h6>` + (keep.length ? keep.map((r) => line(r, `${r.it.qty} / ${r.a.reserve}`)).join('') : '<div class="empty">–</div>');
    return h + `<div class="row-btns" style="margin-top:8px"><button data-act="tierlist">Open the full tier list</button></div>
      <div class="note">S always keep · A recipes · B Guild missions · C safe to sell. Change how much to keep in Settings.</div>`;
  }

  Object.assign(C, { renderItemsTab });
})();
