/* NullTools – 🎒 Inventory tab: what you carry and your travel pack, using the Inventory page's own forms. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, abs, esc, parseInventory } = NT;
  const { FALLBACK, ic, load, onBody, path, save, redraw, wTrk } = C;

  /* =====================================================================
   *  🎒 Inventory & travel pack tab – uses the Inventory page's own forms
   * =================================================================== */
  const PACK_PER_SLOT = { consumable: 10, weapon: 1, armor: 1, armour: 1 };   // wiki: 10 consumables, 25 others, 1 gear per slot
  C.bag = null; let bagBusy = false, bagMsg = '', bagSel = {};
  function parseBag(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const formOf = (f) => {
      const fields = {}; f.querySelectorAll('input[type=hidden]').forEach((i) => (fields[i.name] = i.value));
      const q = f.querySelector('input[name=qty],input[name=times]');
      return { fields, qtyName: q?.name || null, max: q ? +q.max || null : null, def: q ? +q.value || 1 : null };
    };
    const rows = [...d.querySelectorAll('main .item-row')].map((r) => {
      const forms = {}; r.querySelectorAll('form').forEach((f) => { const a = f.querySelector('input[name=action]')?.value; if (a && !forms[a]) forms[a] = formOf(f); });
      const qty = +(r.querySelector('.item-info > .muted')?.textContent.match(/[\d,]+/)?.[0] || '1').replace(/,/g, '');
      return { id: (r.id || '').replace('item-', ''), type: r.dataset.type || '', name: r.querySelector('b')?.textContent.trim() || '', qty,
               icon: r.dataset.suggestIcon || null, desc: (r.querySelector('.item-info .small')?.textContent || '').trim().split('\n')[0],
               equipped: r.classList.contains('equipped'), tags: [...r.querySelectorAll('.tag')].map((t) => t.textContent.trim()), forms };
    }).filter((r) => r.id);
    const card = d.querySelector('.pack-card');
    const headTxt = card?.querySelector('.pack-head')?.textContent.replace(/\s+/g, ' ') || '';
    const sl = headTxt.match(/(\d+)\s*\/\s*(\d+)\s*slots/);
    const packed = [];
    card?.querySelectorAll('form').forEach((f) => {
      const a = f.querySelector('input[name=action]')?.value, id = f.querySelector('input[name=item]')?.value;
      if (!a || !id) return;
      let p = packed.find((x) => x.id === id);
      if (!p) {
        const box = f.closest('li,tr,.pack-item,.nowrap,div') || f.parentElement;
        const c = box.cloneNode(true); c.querySelectorAll('form,button').forEach((x) => x.remove());
        const name = (c.textContent || '').replace(/\s+/g, ' ').trim();
        p = { id, name: rows.find((r) => r.id === id)?.name || name, text: name, forms: {}, pinnedOnly: !!f.closest('.pack-pinned-out') };
        packed.push(p);
      }
      p.forms[a] = formOf(f);
    });
    const flash = [...d.querySelectorAll('.flash, .alert, .notice, [role=alert], .toast')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
    if (sl) save('nt_pack', { used: +sl[1], slots: +sl[2], heal: NT.nextUp.packHeal(card), at: Date.now() });
    return { at: Date.now(), csrf: d.querySelector('input[name=_csrf]')?.value || '', used: sl ? +sl[1] : null, slots: sl ? +sl[2] : null,
             mode: (headTxt.match(/slots\s*(.*?)(?:·|$)/) || [])[1]?.trim() || '', rows, packed, flash, empty: /Empty\./.test(card?.textContent || '') };
  }
  async function loadBag(force) {
    if (bagBusy || (!force && C.bag && Date.now() - C.bag.at < 30000)) return;
    bagBusy = true;
    try {
      const html = await fetch('/inventory', { credentials: 'same-origin' }).then((r) => r.text());
      if (/data-bar="/.test(html)) { C.bag = parseBag(html); const items = parseInventory(html); if (items.length) save(KEYS.inventory, { at: Date.now(), items }); }
    } catch (e) { bagMsg = 'Could not read your inventory: ' + e.message; }
    bagBusy = false; redraw(true);
  }
  async function bagPost(form, qty) {
    const body = new URLSearchParams(form.fields);
    if (!body.get('_csrf') && C.bag?.csrf) body.set('_csrf', C.bag.csrf);
    if (form.qtyName && qty != null) body.set(form.qtyName, String(qty));
    const r = await fetch('/inventory', { method: 'POST', body, credentials: 'same-origin' });
    const html = await r.text();
    if (/data-bar="/.test(html) && /pack-card|item-row/.test(html)) { C.bag = parseBag(html); const items = parseInventory(html); if (items.length) save(KEYS.inventory, { at: Date.now(), items }); }
    return C.bag?.flash || (r.ok ? 'Done' : 'HTTP ' + r.status);
  }
  async function bagAction(list, opt = {}) {   // list: [{ id, action, qty }] · opt.stay: don't reload the Inventory page
    if (bagBusy) return ['Busy – try again'];
    bagBusy = true; bagMsg = '…'; redraw(true);
    const out = [];
    try {
      for (const a of list) {
        const src = a.action === 'unpack' || a.action === 'unpin' || a.action === 'pin' ? (C.bag.packed.find((p) => p.id === a.id)?.forms[a.action] || C.bag.rows.find((r) => r.id === a.id)?.forms[a.action]) : C.bag.rows.find((r) => r.id === a.id)?.forms[a.action];
        if (!src) { out.push(`${a.action} not available for ${a.name || a.id}`); continue; }
        const res = await bagPost(src, a.qty);
        out.push(res);
      }
    } catch (e) { out.push('Failed: ' + e.message); }
    bagMsg = [...new Set(out)].join(' · ').slice(0, 300); bagBusy = false; bagSel = {};
    redraw(true);
    if (/^\/inventory/.test(path) && !opt.stay) setTimeout(() => location.reload(), 600);
    return out;
  }
  // sweets, tonics and the Dawnbreak Elixir can be pinned to the next happy jump (Training › Kits)
  const isBooster = (r) => /\+\s*[\d,]+\s*(focus|energy)\b/i.test(r.desc) || /tonic|dawnbreak elixir/i.test(r.name);
  function slotsFor(type, qty) { const per = PACK_PER_SLOT[type] || 25; return Math.ceil(qty / per); }
  /* saved loadouts: [{ name, items: [{ name, qty }] }] – by item name, so they survive the game renumbering rows.
   * 0.38 kept one unnamed loadout in nt_loadout ({ rowId: qty }); it becomes "My loadout" the first time the Bag opens. */
  function loadouts() {
    let L = load('nt_loadouts', null);
    if (!L) {
      L = []; const old = load('nt_loadout', {});
      const items = Object.entries(old || {}).map(([id, q]) => ({ name: C.bag?.rows.find((r) => r.id === id)?.name, qty: q })).filter((x) => x.name && x.qty > 0);
      if (items.length) L.push({ name: 'My loadout', items });
      if (C.bag) save('nt_loadouts', L);
    }
    return L;
  }
  const inCity = () => { const loc = (C.snap || load(KEYS.snap))?.location; return loc == null ? null : /^\s*Nullvald\s*$/i.test(loc); };
  const fold = (k) => !!(C.ui.bagFold || {})[k];
  const head = (k, title, extra) => `<h6 class="bf"><button type="button" class="bf-b" data-bagfold="${k}" aria-expanded="${!fold(k)}"><span class="bf-c">${fold(k) ? '▸' : '▾'}</span>${title}</button>${extra || ''}</h6>`;
  function renderBagTab() {
    if (!C.bag) { loadBag(false); return '<div class="empty">Reading your inventory…</div>'; }
    if (Date.now() - C.bag.at > 60000) loadBag(false);
    const cons = C.bag.rows.filter((r) => r.type === 'consumable');
    const tools = C.bag.rows.filter((r) => r.type === 'tool');
    const gear = C.bag.rows.filter((r) => r.type === 'weapon' || r.type === 'armor' || r.type === 'armour');
    const btn = (id, action, label, extra = '') => `<button data-bag="${esc(action)}" data-id="${esc(id)}" ${extra}${bagBusy ? ' disabled' : ''}>${label}</button>`;
    const pct = C.bag.slots ? Math.min(100, (C.bag.used / C.bag.slots) * 100) : 0;
    const city = inCity(), out = city === false, loc = (C.snap || load(KEYS.snap))?.location || '';
    const inPack = C.bag.packed.filter((p) => !p.pinnedOnly);
    // where you are decides what you can use: the pack is all you have outside the city
    let h = '';
    if (out) h += `<div class="bnr out"><b>🧭 You're outside Nullvald${loc ? ` (${esc(loc)})` : ''}</b><span>Only your travel pack is with you. Storage below can't be used until you're back in the city.</span></div>`;
    else if (!inPack.length) h += `<div class="bnr warnp"><b>🎒 Your travel pack is empty</b><span>Outside Nullvald you only have what's packed. Pack before you leave town.</span></div>`;
    else if (!inPack.some((p) => NT.nextUp.HEAL.test(p.name))) h += `<div class="bnr warnp"><b>❤ No health potions packed</b><span>Outside Nullvald you can only heal with what's packed. Pack a Healing Draught before you leave town.</span></div>`;
    h += `<h6>Travel pack <span class="sub">${C.bag.used ?? '?'} / ${C.bag.slots ?? '?'} slots${C.bag.mode ? ' · ' + esc(C.bag.mode) : ''}</span></h6><div class="mini big"><div style="width:${pct}%"></div></div>`;
    h += inPack.map((p) => `<div class="kv"><span${self.NT.itemTip.attr(p.name, p.id)}>${ic('item', p.name, FALLBACK.item)}${esc(p.text || p.name)}</span><span class="row-btns">${p.forms.unpack ? btn(p.id, 'unpack', 'Unpack', p.forms.unpack.max ? `data-max="${p.forms.unpack.max}"` : '') : ''}${p.forms.pin ? btn(p.id, 'pin', '📍 Keep packed', 'title="The game\'s pin: stays in your pack when you get back to Nullvald"') : ''}${p.forms.unpin ? btn(p.id, 'unpin', 'Unpin') : ''}</span></div>`).join('');
    const pinnedOut = C.bag.packed.filter((p) => p.pinnedOnly);
    if (pinnedOut.length) h += `<div class="sub" style="margin-top:4px">📍 Kept packed for your next trip: ${pinnedOut.map((p) => `${esc(p.name)} ${p.forms.unpin ? `<span class="row-btns" style="display:inline-flex">${btn(p.id, 'unpin', 'Unpin')}</span>` : ''}`).join(' ')}</div>`;
    if (bagMsg) h += `<div class="note">${esc(bagMsg)}</div>`;

    // saved loadouts: load one (fills the boxes below) or pack it in one press
    const L = loadouts();
    h += head('loads', `Loadouts <span class="sub">${L.length || 'none yet'}</span>`);
    if (!fold('loads')) {
      h += L.length ? L.map((l, i) => { const miss = l.items.filter((x) => !C.bag.rows.some((r) => r.name === x.name)).length;
        return `<div class="kv lo"><span><b>${esc(l.name)}</b><span class="sub">${esc(l.items.map((x) => `${x.qty > 1 ? x.qty + '× ' : ''}${x.name}`).join(', '))}${miss ? ` · <span class="warn">${miss} not in storage</span>` : ''}</span></span>
          <span class="row-btns"><button data-bag="lofill" data-i="${i}" title="Fill the boxes below with this loadout">Load</button><button data-bag="lopack" data-i="${i}"${bagBusy || out ? ' disabled' : ''} title="Pack everything in this loadout now">🎒 Pack it</button><button class="x" data-bag="lodel" data-i="${i}" aria-label="Delete ${esc(l.name)}">×</button></span></div>`; }).join('')
        : '<div class="empty">Pick what you take below, then save it with a name, e.g. Foraging or Fighting.</div>';
    }

    // what's in storage: consumables with an amount, tools and gear with a tick
    let selSlots = 0; const sel = (r) => bagSel[r.id] ?? 0;
    for (const r of cons) if (sel(r) > 0) selSlots += slotsFor(r.type, sel(r));
    for (const r of [...tools, ...gear]) if (sel(r)) selSlots += 1;
    const st = out ? ' dim' : '';
    h += head('cons', `Consumables <span class="sub">${cons.length}</span>`);
    if (!fold('cons')) h += cons.length ? cons.map((r) => {
      const want = sel(r);
      const max = r.forms.pack?.max || r.qty;
      return `<div class="kv bag${st}"><span>${ic('item', r.name, r.icon || FALLBACK.potion)}<span><b class="nm"${self.NT.itemTip.attr(r.name, r.id)} tabindex="0">${esc(r.name)}</b> <span class="sub">×${r.qty}</span>${wTrk(r.name)}${C.bankJumpTag ? C.bankJumpTag(r.name) : ''} <span class="sub">${esc(self.NT.items.shortEffect({ desc: r.desc }) || '')}</span></span></span>
        <span class="row-btns">${r.forms.use ? btn(r.id, 'use', 'Use') : ''}${isBooster(r) && C.bankPinBtn ? C.bankPinBtn(r.name) : ''}${r.forms.pack ? `<span class="pkg" title="How many to take (10 per pack slot)"><input type="number" class="q" min="0" max="${max}" value="${want || ''}" placeholder="0" data-sel="${esc(r.id)}" aria-label="How many ${esc(r.name)} to pack">${btn(r.id, 'pack', 'Pack')}</span>` : ''}</span></div>`;
    }).join('') : '<div class="empty">No consumables.</div>';
    const take = (r) => r.forms.pack ? `<label class="tk" title="Take it on the next Pack selected"><input type="checkbox" data-selt="${esc(r.id)}" ${sel(r) ? 'checked' : ''}> take</label>` : '';
    h += head('tools', `Tools <span class="sub">${tools.length}</span>`);
    if (!fold('tools')) h += tools.length ? tools.map((r) => `<div class="kv${st}"><span${self.NT.itemTip.attr(r.name, r.id)}>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${wTrk(r.name)}</span><span class="row-btns">${take(r)}${r.forms.pack ? btn(r.id, 'pack', 'Pack') : `<span class="sub">${esc(r.tags.join(' · '))}</span>`}</span></div>`).join('') : '<div class="empty">No tools.</div>';
    // which tier an armour piece is, which school rank a weapon needs (ansjo 25 Dec 2026: "hard to see which is tier 1 or 2")
    const tierTag = (n) => { const t = self.NT.gear?.tierOf(n); return t ? ` <span class="tier-tag" style="color:${t.colour}" title="${esc(t.tip)}">${esc(t.label)}</span>` : ''; };
    h += head('gear', `Weapons &amp; armour <span class="sub">${gear.length}</span>`);
    if (!fold('gear')) h += gear.length ? gear.map((r) => `<div class="kv${st}"><span${self.NT.itemTip.attr(r.name, r.id)}>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${tierTag(r.name)}${wTrk(r.name)}${r.equipped ? ' <span class="good sub">equipped</span>' : ''}</span><span class="row-btns">${take(r)}${r.forms.equip ? btn(r.id, 'equip', 'Equip') : ''}${r.forms.unequip ? btn(r.id, 'unequip', 'Unequip', 'data-confirm="1"') : ''}${r.forms.pack ? btn(r.id, 'pack', 'Pack') : ''}</span></div>`).join('') : '<div class="empty">No weapons or armour.</div>';
    const any = Object.values(bagSel).some((v) => v > 0);
    const free = C.bag.slots != null ? C.bag.slots - (C.bag.used || 0) : null;
    h += `<div class="bag-foot"><div class="row-btns">${btn('', 'packsel', `🎒 Pack selected (${selSlots} slot${selSlots === 1 ? '' : 's'})`, out || !any ? 'disabled' : '')}</div>
      ${any ? `<div class="lo-save"><input type="text" data-loname maxlength="30" placeholder="Name, e.g. Foraging" aria-label="Loadout name"><button data-bag="saveload">💾 Save as loadout</button></div>` : ''}
      ${free != null && selSlots > free ? `<div class="note warn">That needs ${selSlots} slots but only ${free} are free.</div>` : ''}</div>`;
    return h + `<div class="row-btns" style="margin-top:8px"><button data-bag="refresh">↻ Refresh</button><span class="nfo"><button type="button" class="nfo-b" aria-label="How the travel pack works" aria-expanded="false">ⓘ</button><span class="nfo-pop">A slot holds 10 consumables, 25 other items or 1 weapon or armour piece; worn gear takes no slot. Back in Nullvald everything is unpacked except what you keep packed with 📍. 🍯 Jump marks items for your next happy jump (Training › Kits); it has nothing to do with the pack.</span></span><a class="lnk sub" href="${abs('inventory')}" style="margin-left:auto">Open Inventory ↗</a></div>`;
  }
  function bagClick(t) {
    const act = t.dataset.bag, id = t.dataset.id;
    const row = C.bag?.rows.find((r) => r.id === id);
    if (act === 'refresh') return loadBag(true);
    const L = loadouts(), li = +t.dataset.i;
    if (act === 'saveload') {
      Object.assign(bagSel, currentSel());
      const items = Object.entries(bagSel).filter(([, v]) => v > 0).map(([k, v]) => ({ name: C.bag.rows.find((r) => r.id === k)?.name, qty: v })).filter((x) => x.name);
      if (!items.length) { bagMsg = 'Pick what to take first.'; return redraw(true); }
      const name = (C.body.querySelector('[data-loname]')?.value || '').trim().slice(0, 30) || `Loadout ${L.length + 1}`;
      const i = L.findIndex((l) => l.name.toLowerCase() === name.toLowerCase());
      if (i >= 0) L[i].items = items; else L.push({ name, items });
      save('nt_loadouts', L); C.ui.bagFold = { ...(C.ui.bagFold || {}), loads: false }; C.saveUi();
      bagMsg = `Saved "${name}". Find it under Loadouts.`; return redraw(true);
    }
    if (act === 'lodel') { const x = L.splice(li, 1)[0]; save('nt_loadouts', L); bagMsg = x ? `Deleted "${x.name}".` : ''; return redraw(true); }
    if (act === 'lofill' || act === 'lopack') {
      const l = L[li]; if (!l) return; bagSel = {}; const miss = [];
      for (const x of l.items) { const r = C.bag.rows.find((rr) => rr.name === x.name && rr.forms.pack); if (r) bagSel[r.id] = Math.min(x.qty, r.forms.pack.max || r.qty); else miss.push(x.name); }
      bagMsg = miss.length ? `Not in storage: ${miss.join(', ')}.` : act === 'lofill' ? `"${l.name}" loaded – check the amounts, then Pack selected.` : '';
      if (act === 'lofill') return redraw(true);
      const list = Object.entries(bagSel).map(([k, v]) => ({ id: k, action: 'pack', qty: v, name: C.bag.rows.find((r) => r.id === k)?.name }));
      return list.length ? bagAction(list) : redraw(true);
    }
    if (act === 'packsel') {
      Object.assign(bagSel, currentSel());
      const list = Object.entries(bagSel).filter(([, v]) => v > 0).map(([k, v]) => ({ id: k, action: 'pack', qty: v, name: C.bag.rows.find((r) => r.id === k)?.name }));
      if (!list.length) { bagMsg = 'Pick how many of each to pack first.'; return redraw(true); }
      return bagAction(list);
    }
    if (act === 'unequip' && !confirm(`Unequip ${row?.name}? You'll fight without it until you equip it again.`)) return;
    if (act === 'pack') { const q = +(C.body.querySelector(`input[data-sel="${id}"]`)?.value || 0) || row?.forms.pack?.def || 1; return bagAction([{ id, action: 'pack', qty: q, name: row?.name }]); }
    if (act === 'use') return bagAction([{ id, action: 'use', qty: 1, name: row?.name }]);
    const p = C.bag?.packed.find((x) => x.id === id);
    return bagAction([{ id, action: act, qty: act === 'unpack' ? (p?.forms.unpack?.max || null) : null, name: p?.name || row?.name }]);
  }
  function currentSel() {
    const out = {};
    C.body.querySelectorAll('input[data-sel]').forEach((i) => (out[i.dataset.sel] = Math.max(0, Math.min(+i.max || 9999, +i.value || 0))));
    return out;
  }
  onBody.input.push((e) => { if (e.target.dataset.sel) { bagSel[e.target.dataset.sel] = +e.target.value || 0; } });
  onBody.change.push((e) => { const t = e.target; if (t.dataset?.selt) { bagSel[t.dataset.selt] = t.checked ? 1 : 0; redraw(true); } else if (t.dataset?.sel) redraw(true); });
  onBody.click.push((e) => {
    const f = e.target.closest('[data-bagfold]'); if (f) { const k = f.dataset.bagfold; C.ui.bagFold = { ...(C.ui.bagFold || {}), [k]: !fold(k) }; C.saveUi(); redraw(true); return true; }
    if (e.target.closest('[data-selt]')) return true;
    const t = e.target.closest('button[data-bag]'); if (t) { bagClick(t); return true; }
  });

  Object.assign(C, { renderBagTab, loadBag, bagAction });
})();
