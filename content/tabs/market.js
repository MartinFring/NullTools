/* NullTools – 📈 Market section, "Your items": what is worth listing, buy orders that pay more than merchants, and
 * real deals. It uses the same sell advice as the inventory page (NT.sellPlan): a market price only counts when real
 * sales back it, and everything that barely sells goes to merchants, so it is never suggested here. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum } = NT;
  const { FALLBACK, G, ic, link, load, msg, onBody, priceInfo } = C;

  function renderMarketTab() {
    const inv = load(KEYS.inventory);
    if (!inv?.items?.length) return '<div class="empty">Open your Inventory once so NullTools knows what you carry.</div>';
    let real = 0, mer = 0, missing = 0;
    const worth = [];
    for (const it of inv.items) {
      if (!it.tradable) continue;
      const q = it.qty || 1;
      const pi = priceInfo(it.id, it);
      if (pi.mv == null && !(pi.p && (pi.p.cheapest || pi.p.buyOrder))) { missing++; if (pi.mer) { mer += pi.mer * q; real += pi.mer * q; } continue; }
      mer += (pi.mer || 0) * q; real += pi.plan(q).total;
      if (it.equipped) continue;
      // only the spare part of a material is for sale (the keep-or-sell advice); other items count whole
      const spare = NT.items.keptAll(it.name) ? 0 : C.cfg.mods.items !== false && NT.items.isMaterial(it) ? NT.items.advise(it, C.cfg).sell || 0 : q;
      if (!spare) continue;
      const pl = pi.plan(spare);
      if (pl.listQty || pl.orderQty) worth.push({ it, pl, gain: Math.round(pl.total - (pl.mer || 0) * spare) });
    }
    worth.sort((a, b) => b.gain - a.gain);
    let h = `<div class="mk-sum"><div class="stat" title="What your items realistically bring: merchants for what barely sells, the Marketplace only for what sells at a real pace"><i>Realistic value</i><b>${G(real)}</b></div>
      <div class="stat"><i>All to merchants</i><b>${G(mer)}</b></div></div>`;
    h += `<h6>Worth listing</h6>`;
    h += worth.length ? worth.slice(0, 12).map(({ it, pl, gain }) => {
      const what = [pl.orderQty ? `Buy order ×${pl.orderQty} · ${G(pl.boNet)}` : '', pl.listQty ? `List ${pl.listQty} · ~${pl.eta}d · ${G(pl.net)}` : ''].filter(Boolean).join(' + ');
      return `<div class="kv"><span>${link(abs('market?view=' + it.id), `<span${NT.itemTip.attr(it.name, it.id)}>` + ic('item', it.name, FALLBACK.item) + esc(it.name) + '</span>', 'Open it on the Marketplace')}</span>
        <b title="${esc(pl.why.join('\n'))}">${esc(what)}${gain > 0 ? ` <span class="good">+${fmtNum(gain)}g</span>` : ''}</b></div>`;
    }).join('') : '<div class="empty">Nothing you own sells well enough to list. Merchants are the better deal right now.</div>';
    // deals: cheaper than merchants pay, or well under what the item really sells for (NT.dealFor)
    const deals = NT.findDeals(load(KEYS.prices, {}), C.cfg);
    const dealWhy = (d) => d.kind === 'flip' ? `Merchants pay ${fmtNum(d.ref)}g – buy and sell it to a shop for ${fmtNum(d.profit)}g profit each`
      : d.kind === 'rare' ? `Rare: ${d.a.trades30} trades in 30 days at about ${fmtNum(d.ref)}g, none as low as this offer`
      : `${d.a.sold7} sold in the last 7 days at about ${fmtNum(d.ref)}g${d.profit > 0 ? ` – reselling pays about ${fmtNum(d.profit)}g each after tax` : ''}`;
    const dealTag = (d) => d.kind === 'flip' ? `<span class="good">+${fmtNum(d.profit)}g at merchants</span>` : `<span class="good">−${Math.round(d.off * 100)}%</span>${d.kind === 'rare' ? ' <span class="muted">rare</span>' : ''}`;
    h += `<h6>Deals right now</h6>`;
    h += deals.length ? deals.slice(0, 8).map((d) => `<div class="kv"><span>${link(abs('market?view=' + d.id), ic('item', d.p.name, FALLBACK.item) + esc(d.p.name), 'Open it on the Marketplace')}</span>
        <b title="${esc(dealWhy(d))}">${G(d.ask)} ${dealTag(d)}</b></div>`).join('')
      : '<div class="empty">No offers well under their real price among the items NullTools has seen.</div>';
    const st = load(KEYS.syncStatus, {}).prices?.msg || '';
    return h + `<div class="row-btns" style="margin-top:10px"><button data-mk="full">Full market table</button><button data-mk="sync">Refresh prices</button></div>
      <div class="note">Only items with real sales are suggested for listing; slow sellers go to merchants.${missing ? ` ${missing} item${missing > 1 ? 's' : ''} without market data yet.` : ''}${st ? ' ' + esc(st) : ''}</div>`;
  }
  onBody.click.push((e) => {
    const b = e.target.closest('[data-mk]'); if (!b) return false;
    if (b.dataset.mk === 'full') msg({ type: 'tierlist', view: 'market' });
    else { b.textContent = 'Refreshing…'; b.disabled = true; msg({ type: 'syncPrices' }).then(() => C.redraw(true)); }
    return true;
  });

  Object.assign(C, { renderMarketTab });
})();
