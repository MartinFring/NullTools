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
    if (sl) save('nt_pack', { used: +sl[1], slots: +sl[2], at: Date.now() });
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
  // sweets, tonics and the Dawnbreak Elixir can be pinned to the next happy jump (Items › Bank)
  const isBooster = (r) => /\+\s*[\d,]+\s*(focus|energy)\b/i.test(r.desc) || /tonic|dawnbreak elixir/i.test(r.name);
  function slotsFor(type, qty) { const per = PACK_PER_SLOT[type] || 25; return Math.ceil(qty / per); }
  function renderBagTab() {
    if (!C.bag) { loadBag(false); return '<div class="empty">Reading your inventory…</div>'; }
    if (Date.now() - C.bag.at > 60000) loadBag(false);
    const loadout = load('nt_loadout', {});
    const cons = C.bag.rows.filter((r) => r.type === 'consumable');
    const tools = C.bag.rows.filter((r) => r.type === 'tool');
    const gear = C.bag.rows.filter((r) => r.type === 'weapon' || r.type === 'armor' || r.type === 'armour');
    const btn = (id, action, label, extra = '') => `<button data-bag="${esc(action)}" data-id="${esc(id)}" ${extra}${bagBusy ? ' disabled' : ''}>${label}</button>`;
    const pct = C.bag.slots ? Math.min(100, (C.bag.used / C.bag.slots) * 100) : 0;
    let h = `<h6>Travel pack <span class="sub">${C.bag.used ?? '?'} / ${C.bag.slots ?? '?'} slots${C.bag.mode ? ' · ' + esc(C.bag.mode) : ''}</span></h6><div class="mini big"><div style="width:${pct}%"></div></div>`;
    const inPack = C.bag.packed.filter((p) => !p.pinnedOnly);
    h += inPack.length ? inPack.map((p) => `<div class="kv"><span${self.NT.itemTip.attr(p.name, p.id)}>${ic('item', p.name, FALLBACK.item)}${esc(p.text || p.name)}</span><span class="row-btns">${p.forms.unpack ? btn(p.id, 'unpack', 'Unpack', p.forms.unpack.max ? `data-max="${p.forms.unpack.max}"` : '') : ''}${p.forms.pin ? btn(p.id, 'pin', '📍 Pin') : ''}${p.forms.unpin ? btn(p.id, 'unpin', 'Unpin') : ''}</span></div>`).join('')
      : '<div class="empty">Empty – outside Nullvald you only have what\'s in here.</div>';
    const pinnedOut = C.bag.packed.filter((p) => p.pinnedOnly);
    if (pinnedOut.length) h += `<div class="sub" style="margin-top:4px">📍 Pinned (packed again on your next trip): ${pinnedOut.map((p) => `${esc(p.name)} ${p.forms.unpin ? `<span class="row-btns" style="display:inline-flex">${btn(p.id, 'unpin', 'Unpin')}</span>` : ''}`).join(' ')}</div>`;
    if (bagMsg) h += `<div class="note">${esc(bagMsg)}</div>`;

    // consumables with a quantity picker → pack selected / loadout
    let selSlots = 0;
    h += `<h6>Consumables</h6>`;
    h += cons.length ? cons.map((r) => {
      const want = bagSel[r.id] ?? loadout[r.id] ?? 0;
      if (want > 0) selSlots += slotsFor(r.type, want);
      const max = r.forms.pack?.max || r.qty;
      return `<div class="kv bag"><span>${ic('item', r.name, r.icon || FALLBACK.potion)}<span><b class="nm"${self.NT.itemTip.attr(r.name, r.id)} tabindex="0">${esc(r.name)}</b> <span class="sub">×${r.qty}</span>${wTrk(r.name)}<br><span class="sub">${esc(self.NT.items.shortEffect({ desc: r.desc }) || r.desc.slice(0, 40))}</span></span></span>
        <span class="row-btns">${r.forms.use ? btn(r.id, 'use', 'Use') : ''}${isBooster(r) && C.bankPinBtn ? C.bankPinBtn(r.name) : ''}${r.forms.pack ? `<span class="pkg" title="How many to put in your travel pack (10 per slot)"><span class="pkl">to pack</span><input type="number" class="q" min="0" max="${max}" value="${want}" data-sel="${esc(r.id)}" aria-label="How many ${esc(r.name)} to pack">${btn(r.id, 'pack', 'Pack')}</span>` : ''}</span></div>`;
    }).join('') : '<div class="empty">No consumables.</div>';
    if (cons.some((r) => r.forms.pack)) {
      const free = C.bag.slots != null ? C.bag.slots - (C.bag.used || 0) : null;
      h += `<div class="row-btns" style="margin-top:6px">${btn('', 'packsel', `🎒 Pack selected (${selSlots} slot${selSlots === 1 ? '' : 's'})`)}<button data-bag="saveload" ${bagBusy ? 'disabled' : ''}>💾 Save as loadout</button>${Object.keys(loadout).length ? `<button data-bag="clearload">Clear loadout</button>` : ''}</div>
        ${free != null && selSlots > free ? `<div class="note warn">That needs ${selSlots} slots but only ${free} are free.</div>` : ''}`;
    }
    h += `<h6>Tools</h6>` + (tools.length ? tools.map((r) => `<div class="kv"><span>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${wTrk(r.name)}</span><span class="row-btns">${r.forms.pack ? btn(r.id, 'pack', 'Pack') : `<span class="sub">${esc(r.tags.join(' · '))}</span>`}</span></div>`).join('') : '<div class="empty">No tools.</div>');
    h += `<h6>Weapons &amp; armour</h6>` + (gear.length ? gear.map((r) => `<div class="kv"><span>${ic('item', r.name, r.icon || FALLBACK.item)}${esc(r.name)}${wTrk(r.name)}${r.equipped ? ' <span class="good sub">equipped</span>' : ''}</span><span class="row-btns">${r.forms.equip ? btn(r.id, 'equip', 'Equip') : ''}${r.forms.unequip ? btn(r.id, 'unequip', 'Unequip', 'data-confirm="1"') : ''}${r.forms.pack ? btn(r.id, 'pack', 'Pack') : ''}</span></div>`).join('') : '<div class="empty">No weapons or armour.</div>');
    return h + `<div class="note">Pack before you leave town – you can't reach storage from the road. A slot holds 10 consumables, 25 other items or 1 weapon/armour piece; worn gear takes no slot. Back in Nullvald everything is unpacked except what you pin.</div>
      <div class="row-btns" style="margin-top:6px"><button data-bag="refresh">↻ Refresh</button><a class="lnk sub" href="${abs('inventory')}" style="margin-left:auto">Open Inventory ↗</a></div>`;
  }
  function bagClick(t) {
    const act = t.dataset.bag, id = t.dataset.id;
    const row = C.bag?.rows.find((r) => r.id === id);
    if (act === 'refresh') return loadBag(true);
    if (act === 'saveload') { const l = {}; for (const [k, v] of Object.entries(currentSel())) if (v > 0) l[k] = v; save('nt_loadout', l); bagMsg = Object.keys(l).length ? 'Loadout saved – it is pre-filled next time.' : 'Loadout cleared.'; return redraw(true); }
    if (act === 'clearload') { save('nt_loadout', {}); bagSel = {}; bagMsg = 'Loadout cleared.'; return redraw(true); }
    if (act === 'packsel') {
      const list = Object.entries(currentSel()).filter(([, v]) => v > 0).map(([k, v]) => ({ id: k, action: 'pack', qty: v, name: C.bag.rows.find((r) => r.id === k)?.name }));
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
  onBody.click.push((e) => { const t = e.target.closest('button[data-bag]'); if (t) { bagClick(t); return true; } });

  Object.assign(C, { renderBagTab, loadBag, bagAction });
})();
