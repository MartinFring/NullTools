/* NullTools – 📈 Market section, "Your items": what is worth listing, buy orders that pay more than merchants, and
 * real deals. It uses the same sell advice as the inventory page (NT.sellPlan): a market price only counts when real
 * sales back it, and everything that barely sells goes to merchants, so it is never suggested here. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, fmtNum } = NT;
  const { FALLBACK, G, ic, link, load, msg, onBody, priceInfo } = C;

  function renderMarketTab() {
    const pc = C.pc(), inv = pc.inv;
    if (!inv?.items?.length) return C.emptyGo('Open your Inventory once so NullTools knows what you carry.', 'inventory', 'Open Inventory');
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
      const spare = pc.kept[it.name] ? 0 : pc.cfg.mods.items !== false && NT.items.isMaterial(it) ? NT.items.advise(it, pc).sell || 0 : q;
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
        <b title="${esc(pl.why.join('\n'))}">${esc(what)}${gain > 0 ? ` <span class="good">+${NT.fmtGold(gain)}</span>` : ''}</b></div>`;
    }).join('') : '<div class="empty">Nothing you own sells well enough to list. Merchants are the better deal right now.</div>';
    // deals: cheaper than merchants pay, or well under what the item really sells for (NT.dealFor)
    const deals = NT.findDeals(pc.prices, pc);
    const dealWhy = (d) => d.kind === 'flip' ? `Merchants pay ${NT.fmtGold(d.ref)} – buy and sell it to a shop for ${NT.fmtGold(d.profit)} profit each`
      : d.kind === 'rare' ? `Rare: ${d.a.trades30} trades in 30 days at about ${NT.fmtGold(d.ref)}, none as low as this offer`
      : `${d.a.sold7} sold in the last 7 days at about ${NT.fmtGold(d.ref)}${d.profit > 0 ? ` – reselling pays about ${NT.fmtGold(d.profit)} each after tax` : ''}`;
    const dealTag = (d) => d.kind === 'flip' ? `<span class="good">+${NT.fmtGold(d.profit)} at merchants</span>` : `<span class="good">−${Math.round(d.off * 100)}%</span>${d.kind === 'rare' ? ' <span class="muted">rare</span>' : ''}`;
    h += `<h6>Deals right now</h6>`;
    h += deals.length ? deals.slice(0, 8).map((d) => `<div class="kv"><span>${link(abs('market?view=' + d.id), `<span${self.NT.itemTip.attr(d.p.name, d.id)}>` + ic('item', d.p.name, FALLBACK.item) + esc(d.p.name) + '</span>', 'Open it on the Marketplace')}</span>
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

  /* Market › Prices (v0.61): the items you own whose price is moving, with real sales behind it. The full price list is the
   * Library's Market prices page (⤢ Larger). */
  function renderPricesTab() {
    const pc = C.pc(), inv = pc.inv, P = pc.prices || {};
    if (!Object.keys(P).length) return C.emptyGo('No prices yet. Open the Marketplace once, or press Scan market &amp; inventory in the Library.', 'market', 'Open Marketplace');
    const own = {}; for (const it of inv?.items || []) if (it.tradable !== false) own[it.id] = (own[it.id] || 0) + (it.qty || 1);
    const rows = Object.entries(P).filter(([id, p]) => own[id] && p?.name).map(([id, p]) => ({ id, p, a: NT.assessMarket(p, pc) || {}, n: own[id] }))
      .filter((r) => r.a.trend != null && (r.a.sold7 || 0) > 0);
    const pct = (t) => `${t > 0 ? '+' : ''}${Math.round(t * 100)}%`;
    const row = (r) => `<div class="sf-row"><span class="sf-l"><span${self.NT.itemTip.attr(r.p.name)}>${ic('item', r.p.name) || ''}<b>${esc(r.p.name)}</b></span><small>you have ${fmtNum(r.n)} · ${fmtNum(r.a.sold7)} sold this week</small></span><span class="sf-r"><b class="${r.a.trend > 0 ? 'good' : 'bad'}">${pct(r.a.trend)}</b><small>${r.a.value != null ? G(r.a.value) + ' each' : ''}</small></span></div>`;
    const up = rows.filter((r) => r.a.trend >= 0.1).sort((a, b) => b.a.trend - a.a.trend).slice(0, 6);
    const down = rows.filter((r) => r.a.trend <= -0.1).sort((a, b) => a.a.trend - b.a.trend).slice(0, 6);
    if (!up.length && !down.length) return '<div class="empty">No big price moves on what you own this week.</div>';
    const info = '<b>Prices</b><p>What you own whose price moved 10% or more: the newest sales against the ones before them, over the last 14 days. Only items that really sold this week count.</p>';
    return (up.length ? `<h6><span>Rising</span><span class="h6b">${self.NT.planner.infoHtml(info)}</span></h6>${up.map(row).join('')}` : '')
      + (down.length ? `<h6><span>Dropping</span></h6>${down.map(row).join('')}` : '');
  }
  Object.assign(C, { renderMarketTab, renderPricesTab });
})();
