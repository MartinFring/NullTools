/* NullTools – market values on the Inventory page, the Marketplace list and Marketplace item pages. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, marketValue, merchantPrice, parseInventory, taxRate } = NT;
  const { $, $$, G, load, msg, path, save } = C;

  const prices = () => load(KEYS.prices, {});
  // learn from the page we are on (free – no extra requests)
  function learnMarket() {
    const html = document.documentElement.outerHTML;
    if (/^\/inventory/.test(path)) {
      const pm = (document.querySelector('.pack-head')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)\s*slots/); if (pm) save('nt_pack', { used: +pm[1], slots: +pm[2], heal: NT.nextUp.packHeal(document.querySelector('.pack-card')), at: Date.now() });
      const items = parseInventory(html);
      if (items.length) save(KEYS.inventory, { at: Date.now(), items });
    }
    // the background is the only writer of the Price book: send it what this page shows; the helpers redraw when it lands
    if (/^\/market/.test(path)) {
      const reading = NT.PriceBook.pageReading(location.search, html);
      if (reading) msg({ type: 'priceReading', reading });
    }
  }
  // every price and sell figure here is worked out for the Player context (market settings, Haggler, Bank, keep-all)
  function priceInfo(id, inv) {
    const pc = C.pc(), p = prices()[id];
    const mv = marketValue(p, pc);
    const tax = taxRate(pc);
    const net = mv != null ? Math.floor(mv * (1 - tax)) : null;
    const mer = merchantPrice(p, inv);
    return { p, mv, net, mer, tax, a: self.NT.assessMarket(p, pc), src: 'NullTools fair price', plan: (qty) => self.NT.sellPlan(p, inv, pc, qty) };
  }
  // one line per item: what to do with it and why – the reasons are what makes a suggestion trustworthy
  function routePills(pi, q, equipped) {
    if (equipped) return '';
    const pl = pi.plan(q), a = pl.a, G_ = G;
    const out = [];
    if (pl.orderQty) out.push(pill(`→ Buy order ×${pl.orderQty} · ${G_(pl.boNet)} each`, '#8fd16f', 'A buy order is waiting and pays more than merchants'));
    if (pl.listQty) {
      const gain = Math.round((pl.net - (pl.mer || 0)) * pl.listQty);
      out.push(pill(`→ List ${pl.listQty}${pl.listQty < q ? ` of ${q}` : ''} on Marketplace · ~${pl.eta}d · ${G_(pl.net)} each${gain > 0 ? ` (+${G_(gain)})` : ''}`, '#8fd16f',
        `About ${a.sold7} sold in the last 7 days (${a.perDay.toFixed(1)}/day), so this amount should clear in roughly ${pl.eta} day${pl.eta > 1 ? 's' : ''}`));
    }
    if (pl.merchQty) out.push(pill(`→ Merchants${pl.merchQty < q ? ` ×${pl.merchQty}` : ''} · ${G_(pl.mer)} each`, pl.listQty || pl.orderQty ? '#c9b894' : '#e0a03a',
      'Certain and instant (20% of shop value)'));
    if (pl.why.length && !pl.listQty && !pl.orderQty && !(a && a.phantom)) out.push(pill('ⓘ ' + pl.why[0], '#9c8b6c', pl.why.join('\n')));
    else if (pl.why.length && pl.listQty && a && a.flags.includes('glut')) out.push(pill('ⓘ ' + pl.why[pl.why.length - 1], '#9c8b6c', pl.why.join('\n')));
    return out.join('');
  }
  const pillCss = 'display:inline-block;padding:1px 7px;border-radius:10px;border:1px solid;background:rgba(0,0,0,.25);margin:2px 4px 0 0;font-size:12px';
  const pill = (txt, color, title) => `<span title="${esc(title || '')}" style="${pillCss};border-color:${color};color:${color}">${txt}</span>`;
  function decorateInventory() {
    const pc = C.pc(), inv = pc.inv || { items: [] };
    const byId = Object.fromEntries((inv.items || []).map((i) => [i.id, i]));
    let totReal = 0, totMer = 0, missing = 0, gain = 0;
    for (const row of $$('.item-row[id^="item-"]')) {
      const id = row.id.slice(5);
      const it = byId[id];
      if (!it || !it.tradable) continue;
      if (!row.dataset.ntItemRow && (self.NT.items.isMaterial(it) || /consumable/.test(row.dataset.type || it.type || ''))) { const nm = row.querySelector('.item-info b'); const icn = row.querySelector('.item-icon');
        for (const el of [nm, icn]) if (el) { el.dataset.ntItem = it.name; el.dataset.ntId = id; el.tabIndex = 0; }
        row.dataset.ntItemRow = '1'; }
      const pi = priceInfo(id, it); const { mv, net, mer, tax, src } = pi;
      const q = it.qty || 1;
      let html;
      // keep-or-sell tier (materials & loot only)
      // the gear's tier (armour) or the school rank it needs (weapon), first on the line
      const gt = self.NT.gear?.tierOf(it.name);
      let tierHtml = gt ? `<span title="${esc(gt.tip)}" style="${pillCss};border-color:${gt.colour};color:#1d1712;background:${gt.colour};font-weight:700">${esc(gt.label)}${gt.weight ? ' · ' + esc(gt.weight) : ''}</span>` : '', routeQty = pc.kept[it.name] ? 0 : q;   // "Keep all" chosen in NullTools: never for sale
      if (pc.cfg.mods.items !== false && self.NT.items.isMaterial(it)) {
        const a = self.NT.items.advise(it, pc); routeQty = a.sell || 0;   // only the spare part is for sale
        const [, tl, , tc] = self.NT.items.TIERS.find((t) => t[0] === a.tier);
        const brings = a.sell ? pi.plan(a.sell).total : 0;
        const uses = a.uses.length ? 'Used for: ' + [...new Set(a.uses.map((u) => u.use))].slice(0, 5).join(', ') : tl;
        tierHtml += `<span${self.NT.itemTip.attr(it.name, id)} style="${pillCss};border-color:${tc};color:#1d1712;background:${tc};font-weight:700">${a.tier}</span>` + ((C.ui.tags === false || C.ui.tags === 'nt') ? '' :
          pill(a.label + (brings ? ` (~${G(brings)})` : ''), a.unknown ? '#9c8b6c' : a.sell ? (a.tier === 'C' ? '#e07560' : '#e0a03a') : '#8fd16f', a.unknown ? 'NullTools knows no use for this yet. It may get one later, so no sell or keep advice.' : a.why.length ? 'Keeping for ' + a.why.join('; ') : tl));
      }
      if (mv == null && !(pi.p && (pi.p.cheapest || pi.p.buyOrder))) {
        missing++;
        html = tierHtml + pill('No market data yet', '#9c8b6c', 'NullTools checks prices for your items in the background') +
          (mer ? pill(`→ Merchants · ${G(mer)} each`, '#e0a03a', 'Instant sale to a shop (20% of shop value)') : '') +
          `<a href="${abs('market?view=' + id)}" style="font-size:12px;color:#e3c17a">Market ↗</a>`;
        if (mer) { totMer += mer * q; totReal += mer * q; }
      } else {
        const pl = pi.plan(q), a = pi.a;
        totMer += (mer || 0) * q; totReal += pl.total; if (pl.total > (mer || 0) * q) gain += pl.total - (mer || 0) * q;
        const proven = a && a.fair && !a.flags.includes('slow') && a.conf !== 'low';
        html = tierHtml +
          (proven ? pill(`📈 ${G(a.fair)}`, '#e3c17a', `What it really sells for: ${a.sold7} sold in 7 days at about ${G(a.fair)}`) +
            pill(`${a.sold7}/wk`, a.flags.includes('slow') ? '#e0a03a' : '#9c8b6c', 'Units sold on the Marketplace in the last 7 days') : '') +
          (a && a.phantom ? pill(`⚠ ask ${G(a.ask)} not real`, '#e07560', 'The cheapest listing is far above anything that has actually sold. Treat it as a hopeful or false listing, not a price.') : '') +
          (a && !proven && !a.phantom && a.fair ? pill(`${a.sold7}/wk · rarely sells`, '#e0a03a', `Only ${a.sold7} sold in 7 days, so a listing may sit for a long time`) : '') +
          (routeQty > 0 && C.ui.tags !== false && C.ui.tags !== 'nt' ? routePills(pi, routeQty, it.equipped) : '') +
          (routeQty > 1 && pl.total ? pill(`×${routeQty} ≈ ${G(pi.plan(routeQty).total)}`, '#f0d08a', 'What the whole stack realistically brings') : '') +
          ` <a href="${abs('market?view=' + id)}" style="font-size:12px;color:#e3c17a">Market ↗</a>`;
      }
      let box = row.querySelector('.nt-val');
      if (!box) { box = document.createElement('div'); box.className = 'nt-val'; box.style.marginTop = '4px'; (row.querySelector('.item-info') || row).appendChild(box); }
      if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    }
    // summary card
    const title = $('.page-title');
    if (title && (inv.items || []).length) {
      let card = $('.nt-invsum');
      if (!card) {
        card = document.createElement('div');
        card.className = 'card nt-invsum';
        Object.assign(card.style, { display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', padding: '10px 14px', margin: '0 0 12px', fontSize: '13px' });
        title.after(card);
        card.addEventListener('click', async (e) => {
          if (e.target.closest('[data-nt-tier]')) { msg({ type: 'tierlist' }); return; }
          if (!e.target.closest('[data-nt-refresh]')) return;
          e.target.textContent = 'Refreshing…';
          await msg({ type: 'syncPrices' });
        });
      }
      const st = load(KEYS.syncStatus, {}).prices?.msg || '';
      let sellN = 0, sellG = 0;
      if (pc.cfg.mods.items !== false) for (const it of (inv.items || []).filter((i) => i.tradable && self.NT.items.isMaterial(i))) {
        const a = self.NT.items.advise(it, pc); if (!a.sell) continue;
        const pi = priceInfo(it.id, it); sellN += a.sell; sellG += pi.plan(a.sell).total;
      }
      const html = `<b style="font-family:Cinzel,Georgia,serif;color:#e3b65c">NullTools value</b>
        ${sellN ? `<span>📦 Safe to sell: <b>${sellN}</b> items ≈ <b>${G(sellG)}</b></span>` : ''}
        <span title="What your items realistically bring: merchants for what barely sells, the Marketplace only for what sells at a real pace">Realistic value: <b>${G(totReal)}</b></span>
        <span>All to merchants: <b>${G(totMer)}</b></span>
        ${gain > 0 ? `<span style="color:#8fd16f" title="Only counts items that actually sell">Worth listing: <b>+${G(gain)}</b></span>` : ''}
        ${missing ? `<span class="muted">${missing} item${missing > 1 ? 's' : ''} without market data</span>` : ''}
        <span class="muted small" style="margin-left:auto">${esc(st)}</span>
        <button class="btn btn-small" type="button" data-nt-tier>Tier list</button>
        <button class="btn btn-small" type="button" data-nt-refresh>Refresh prices</button>`;
      if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
    }
  }
  function decorateMarketList() {
    const pc = C.pc(), inv = pc.inv || { items: [] };
    const own = Object.fromEntries((inv.items || []).map((i) => [i.id, i.qty]));
    for (const tr of $$('table.market-browse tbody tr, table.market-browse tr[data-suggest-name]')) {
      const id = (tr.querySelector('a[href*="market?view="]')?.getAttribute('href').match(/view=(\d+)/) || [])[1];
      if (!id) continue;
      const p = prices()[id] || {};
      const bits = [];
      // the game's 7-day average is shown for reference; a deal is judged against the fair price (NT.dealFor)
      if (p.avg7) bits.push(pill(`7d avg ${G(p.avg7)}${p.sold7 ? ` · ${p.sold7} sold` : ''}`, '#c9b894', "The game's average sold price, last 7 days (odd trades included)"));
      const dl = self.NT.dealFor(p, pc);
      const deal = dl && dl.kind !== 'flip';
      if (deal) bits.push(pill(`🔥 ${Math.round(dl.off * 100)}% under fair${dl.kind === 'rare' ? ' · rare' : ''}`, '#8fd16f',
        dl.kind === 'rare' ? `Rare item: cheaper than every real sale in the last 30 days (about ${G(dl.ref)})` : `Cheapest offer is ${Math.round(dl.off * 100)}% under what it really sells for (${G(dl.ref)})${dl.profit > 0 ? `; reselling pays about ${G(dl.profit)} each after tax` : ''}`));
      // false / hopeful listings: the cheapest ask has to be backed by real sales
      {
        const am = p.shop || p.avg7 || p.sales || p.hist ? self.NT.assessMarket(p, pc) : null;
        if (am && am.phantom) bits.push(pill('⚠ ask not backed by sales', '#e07560', `Cheapest ask ${G(am.ask)} is ${am.askGap ? am.askGap.toFixed(1) + '× what it sells for' : 'far above shop value with no sales'} – likely a false or hopeful listing`));
        else if (am && am.flags.includes('slow') && p.sold7 != null) bits.push(pill(`${p.sold7 || 0} sold/wk · slow`, '#e0a03a', 'Very few sales – a listing here may sit for a long time. Merchants are the safer sale.'));
        else if (am && am.flags.includes('glut')) bits.push(pill(`${am.forSale} listed · ${am.sold7}/wk`, '#e0a03a', 'Far more listed than sells in a week'));
      }
      if (dl && dl.kind === 'flip') bits.push(pill(`💰 +${G(dl.profit)} at merchants`, '#f0c060', `Cheaper than merchants pay (${G(dl.ref)}) – buy and sell it to a shop for ${G(dl.profit)} profit each`));
      if (own[id]) bits.push(pill(`you own ${own[id]}`, '#7fb0ff', 'In your inventory'));
      const html = bits.join('');
      let box = tr.querySelector('.nt-mk');
      if (!box) { box = document.createElement('div'); box.className = 'nt-mk'; tr.querySelector('td')?.appendChild(box); }
      if (box && box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
      tr.style.background = dl ? 'rgba(111,207,90,.08)' : '';
    }
  }
  function decorateMarketView() {
    const id = new URLSearchParams(location.search).get('view');
    const tiles = $('.market-stats');
    if (!id || !tiles) return;
    const pc = C.pc(), inv = pc.inv || { items: [] };
    const it = (inv.items || []).find((i) => i.id === id);
    const { p, mv, net, mer, tax, a } = priceInfo(id, it);
    const lines = [];
    if (a) {
      const V = self.NT.VERDICTS[a.verdict];
      const pct = (x) => (x > 0 ? '+' : '') + Math.round(x * 100) + '%';
      lines.push(`<span style="display:inline-block;padding:1px 8px;border-radius:10px;border:1px solid ${V[1]};color:${V[1]};font-weight:600" title="${esc(V[2])}">${V[0]}</span> ` +
        `Fair price <b>${a.fair != null ? G(a.fair) : '?'}</b> <span style="color:#9c8b6c">(median of real trades${a.trades ? `, ${a.trades} trades · ${a.units} sold` : ''} · ${a.conf} confidence)</span>` +
        (a.trend != null ? ` · trend <b style="color:${a.trend < 0 ? '#e0a03a' : '#8fd16f'}">${pct(a.trend)}</b>` : '') +
        (a.ratio != null ? ` · <b>${a.ratio.toFixed(1)}×</b> shop value` : ''));
      const notes = [];
      if (a.flags.includes('wild')) notes.push(`ignored ${a.outliers} odd trade${a.outliers === 1 ? '' : 's'} (below merchant price or over ${pc.market.outlier}× shop value – usually gold moved between players)`);
      if (a.flags.includes('inflated') && a.verdict !== 'inflated') notes.push(self.NT.VERDICTS.inflated[2]);
      if (a.capped) notes.push(`capped at ${pc.market.cap}× shop value (${G(a.value)}) – change it in NullTools settings`);
      if (a.avg7 && a.fair && Math.abs(a.avg7 / a.fair - 1) > 0.25) notes.push(`the game's 7-day average (${G(a.avg7)}) is skewed by those trades`);
      if (notes.length) lines.push(`<span style="color:#9c8b6c">${notes.map(esc).join(' · ')}</span>`);
    }
    const proven = !!(a && a.fair && a.conf !== 'low' && !a.flags.includes('slow'));
    if (mv != null) {
      lines.push(proven ? `Value used by NullTools <b>${G(mv)}</b> → you'd receive <b>${G(net)}</b> each after ${Math.round(tax * 1000) / 10}% tax.`
        : `Reference price <b>${G(mv)}</b> <span style="color:#e0a03a">(not dependable – too few real sales)</span>.`);
      if (p?.cheapest && proven) lines.push(`Undercutting the cheapest offer (${G(p.cheapest)}) by 1g pays <b>${G(Math.floor((p.cheapest - 1) * (1 - tax)))}</b> after tax.`);
    }
    if (mer != null) lines.push(`Merchants pay <b>${G(mer)}</b> each, instantly${net != null && proven ? (net > mer ? ` – the Marketplace pays <b style="color:#8fd16f">${G(net - mer)} more</b> when it sells.` : ' – <b style="color:#e0a03a">better than the market after tax</b>.') : '.'}`);
    if (it && it.tradable) {
      const pl = self.NT.sellPlan(p, it, pc, it.qty);
      const route = pl.listQty ? `list <b>${pl.listQty}</b> on the Marketplace (about ${pl.eta} day${pl.eta > 1 ? 's' : ''} at today's pace)${pl.merchQty ? `, sell the other <b>${pl.merchQty}</b> to merchants` : ''}`
        : pl.orderQty ? `fill the buy order for <b>${pl.orderQty}</b>${pl.merchQty ? `, merchants for the other ${pl.merchQty}` : ''}` : 'sell to <b>merchants</b>';
      lines.push(`You own <b>${it.qty}</b> – best use: ${route} ≈ <b style="color:#8fd16f">${G(pl.total)}</b>.` +
        (pl.why.length ? ` <span style="color:#9c8b6c">${esc(pl.why.join(' · '))}</span>` : ''));
    } else if (it) lines.push(`You own <b>${it.qty}</b> (not tradable).`);
    if (a && a.phantom) lines.unshift(`<b style="color:#e07560">⚠ Possible false listings:</b> the cheapest ask (${G(a.ask)}) is far above anything that has sold, so NullTools does not treat it as a price.`);
    else if (a && a.flags.includes('slow')) lines.push(`<span style="color:#e0a03a">Slow seller: ${a.sold7} sold in the last 7 days (${a.trades} trade${a.trades === 1 ? '' : 's'}).</span>`);

    let box = $('.nt-mkview');
    if (!box) {
      box = document.createElement('div'); box.className = 'card nt-mkview';
      Object.assign(box.style, { padding: '10px 14px', margin: '10px 0', fontSize: '13px', lineHeight: '1.6' });
      tiles.after(box);
    }
    const html = `<b style="font-family:Cinzel,Georgia,serif;color:#e3b65c">NullTools</b><br>${lines.join('<br>') || 'No price data yet.'}`;
    if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    // mark each offer / sale against the fair price, and flag trades the fair price ignores
    const ref = a?.fair || p?.avg7;
    if (ref) {
      for (const table of $$('main table')) {
        const heads = $$('th', table).map((th) => th.textContent.trim().toLowerCase());
        const col = heads.findIndex((h) => /price each/.test(h));
        if (col < 0) continue;
        for (const tr of $$('tbody tr, tr', table)) {
          const td = tr.children[col]; if (!td || td.tagName !== 'TD') continue;
          const price = self.NT.parseGold((td.firstChild?.textContent || td.textContent));
          if (!price) continue;
          const d = (price - ref) / ref;
          let tag = td.querySelector('.nt-d');
          if (!tag) { tag = document.createElement('span'); tag.className = 'nt-d'; tag.style.cssText = 'margin-left:6px;font-size:11.5px'; td.appendChild(tag); }
          const odd = p?.shop && (price < p.shop * 0.2 || price > p.shop * pc.market.outlier);
          const fake = !odd && a?.fair && price >= a.fair * 2.5;
          tag.textContent = odd ? 'ignored' : fake ? `⚠ ${(price / a.fair).toFixed(1)}× – not real` : `${d <= 0 ? '−' : '+'}${Math.abs(Math.round(d * 100))}%`;
          tag.style.color = odd ? '#9c8b6c' : fake ? '#e07560' : d * 100 <= -C.cfg.dealPct ? '#8fd16f' : d > 0.3 ? '#e07560' : '#9c8b6c';
          tag.title = odd ? 'Not a real price (below merchant price or far above shop value) – NullTools ignores it' : fake ? 'Far above anything that has actually sold – a hopeful or false listing' : 'Compared with the NullTools fair price (median of real trades)';
        }
      }
    }
  }
  /* ---------- My market: quick undercut ----------
   * Under a listing the game writes "Someone else asks 2,945g" when another seller is cheaper. NullTools adds a button
   * that only FILLS that listing's price field with their ask minus cfg.undercutStep. Nothing is saved: the player
   * still presses the game's own "Save all changes". Never below what merchants pay after tax. */
  const UC_RX = /Someone else asks\s*([\d,.]+\s*[km]?)\s*g/i;
  function ucRows() {
    const out = [];
    const main = document.querySelector('main') || document.body;
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, { acceptNode: (n) => /Someone else asks/i.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP });
    for (let n; (n = walk.nextNode());) {
      // the price may sit in its own <b>: read it from the smallest element that holds the whole line
      let note = n.parentElement; if (!note || note.closest('#nulltools-host, .nt-uc')) continue;
      if (!UC_RX.test(note.textContent) && note.parentElement && UC_RX.test(note.parentElement.textContent)) note = note.parentElement;
      const m = note.textContent.match(UC_RX); if (!m) continue;
      // the listing row: a table row, or the nearest block that holds the price field
      let row = note.closest('tr');
      if (!row) { row = note.parentElement; while (row && row !== main && !row.querySelector('input')) row = row.parentElement; }
      if (!row || row === main) continue;
      const inputs = [...row.querySelectorAll('input')].filter((i) => !/^(hidden|checkbox|radio|submit|button)$/i.test(i.type));
      const input = inputs.find((i) => /price/i.test([i.name, i.id, i.getAttribute('aria-label'), i.placeholder, i.className].join(' '))) || inputs[inputs.length - 1];
      if (!input) continue;
      out.push({ note, row, input, ask: self.NT.askPrice(m[1], note.querySelector('[title]')?.getAttribute('title')) });
    }
    return out;
  }
  function ucItem(row) {
    const all = prices();
    const id = (row.querySelector('a[href*="view="]')?.getAttribute('href').match(/view=(\d+)/) || [])[1];
    if (id && all[id]) return all[id];
    // no link: match the item by name (longest name that appears in the row, so "Fey Dust" never matches "Fey Dust Pouch")
    const txt = row.textContent || ''; let best = null;
    for (const p of Object.values(all)) if (p && p.name && txt.includes(p.name) && (!best || p.name.length > best.name.length)) best = p;
    return best;
  }
  function ucFill(input, v) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.style.outline = '2px solid #e3b65c'; input.style.outlineOffset = '1px';
  }
  const ucBtn = 'cursor:pointer;font:inherit;font-size:12px;line-height:1.3;padding:2px 8px;border-radius:10px;border:1px solid;background:rgba(0,0,0,.3);margin:3px 0 0;text-align:left';
  function undercutMine() {
    if (C.cfg.undercut === false) return;
    const rows = ucRows();
    let ready = 0;
    for (const r of rows) {
      let box = r.note.nextElementSibling?.classList?.contains('nt-uc') ? r.note.nextElementSibling : null;
      const filled = box && box.dataset.orig != null && r.input.value === box.dataset.to;
      const u = self.NT.undercutFor(r.ask, filled ? box.dataset.orig : r.input.value, ucItem(r.row), C.pc());
      let html = '';
      if (filled) html = `<span style="font-size:11.5px;color:#8fd16f">✓ filled in, press Save all changes</span> <button type="button" data-uc="undo" style="${ucBtn};color:#c9b894;border-color:#6b5c40" title="${esc(`Put your old price back (${G(+box.dataset.orig)})`)}">↺ Undo</button>`;
      else if (!u) html = '';
      // under the merchant price: a red, locked label. One press unlocks a ↓ button (also red) for those who want to undercut anyway
      else if (!u.ok && box?.dataset.unlock !== '1') html = `<button type="button" data-uc="unlock" style="${ucBtn};color:#e07560;border-color:#e07560;background:rgba(224,117,96,.12)" title="${esc(`${G(u.price)} would pay ${G(u.net)} after tax, less than merchants pay (${G(u.merchant)}). Selling to a shop gives more. Press to undercut anyway.`)}">🔒 ✋ merchants pay ${esc(G(u.merchant))}</button>`;
      else if (!u.ok) html = `<button type="button" data-uc="go" data-risk="1" data-p="${u.price}" style="${ucBtn};color:#e07560;border-color:#e07560" title="${esc(`Fill in ${G(u.price)} (${u.step}g under ${G(r.ask)}). You get ${G(u.net)} each after tax, less than merchants pay (${G(u.merchant)}). Nothing is saved until you press Save all changes.`)}">✋ ↓ ${esc(G(u.price))}</button>`;
      else {
        ready += u.low ? 0 : 1;
        const tip = u.low ? `Fill in ${G(u.price)} (${u.step}g under). Careful: that's well under what it really sells for (${G(u.ref)}), so the other seller may be dumping. You still press Save all changes.`
          : `Fill in ${G(u.price)} (${u.step}g under ${G(r.ask)}). You get ${G(u.net)} each after tax. Nothing is saved until you press Save all changes.`;
        html = `<button type="button" data-uc="go" data-p="${u.price}" style="${ucBtn};color:${u.low ? '#e0a03a' : '#8fd16f'};border-color:${u.low ? '#e0a03a' : '#8fd16f'}" title="${esc(tip)}">${u.low ? '⚠ ' : ''}↓ ${esc(G(u.price))}</button>`;
      }
      if (!box) {
        box = document.createElement('div'); box.className = 'nt-uc'; r.note.after(box);
        box.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-uc]'); if (!b) return;
          e.preventDefault(); e.stopPropagation();
          if (b.dataset.uc === 'unlock') box.dataset.unlock = '1';
          else if (b.dataset.uc === 'go') { box.dataset.orig = r.input.value; box.dataset.to = b.dataset.p; ucFill(r.input, b.dataset.p); }
          else { ucFill(r.input, box.dataset.orig); r.input.style.outline = ''; delete box.dataset.orig; delete box.dataset.to; }
          undercutMine();
        });
      }
      if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    }
    // one button for every row that is safe to undercut, next to the game's "Save all changes" (which NullTools never presses)
    const save = [...document.querySelectorAll('main button, main input[type=submit]')].find((b) => /save all changes/i.test(b.textContent || b.value || ''));
    if (!save) return;
    let all = save.parentElement.querySelector('.nt-ucall');
    if (!all) {
      all = document.createElement('button'); all.type = 'button'; all.className = 'nt-ucall';
      all.style.cssText = `${ucBtn};font-size:13px;padding:4px 10px;margin:0 8px;color:#8fd16f;border-color:#8fd16f`;
      all.title = 'Fills in a price just under the cheaper offer on every listing where that still pays more than merchants. Rows marked ⚠ or ✋ are left for you to decide. Nothing is saved until you press Save all changes.';
      save.after(all);
      all.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); for (const b of document.querySelectorAll('.nt-uc button[data-uc="go"]:not([data-risk])')) if (!b.textContent.startsWith('⚠')) b.click(); });
    }
    all.textContent = `↓ Undercut all (${ready})`;
    all.style.display = ready ? '' : 'none';
  }
  function marketEnhance() {
    if (!C.cfg.market) return;
    if (/^\/inventory/.test(path)) decorateInventory();
    else if (/^\/market/.test(path)) {
      if (new URLSearchParams(location.search).get('view')) decorateMarketView();
      else decorateMarketList();
      // My market may be a tab that switches without a page load: look again now and then (cheap, and does nothing when there is nothing to undercut)
      if (C.cfg.undercut !== false) { undercutMine(); C.every(1500, () => C.safe(undercutMine)); }
    }
  }

  Object.assign(C, { learnMarket, marketEnhance, priceInfo, prices });
})();
