/* NullTools – item tooltip.
 * Hover (or keyboard-focus) anything marked data-nt-item="Name" (optional data-nt-id="inventory id")
 * and a small card explains what the item is for, its S–C grade and why, where it comes from and how many to keep.
 * The card lives in its own shadow root so neither the game's CSS nor ours leaks into it.
 */
(function () {
  'use strict';
  const NT = self.NT;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const CSS = `
    :host{all:initial}
    .c{position:fixed;z-index:2147483647;max-width:290px;min-width:200px;box-sizing:border-box;padding:10px 12px;border-radius:10px;
      background:var(--bg1,#2c231b);color:var(--text,#efe3c8);border:1px solid var(--frame,#7a5f36);
      box-shadow:0 10px 28px rgba(0,0,0,.45),0 2px 6px rgba(0,0,0,.3);font:13px/1.45 var(--bfont,system-ui,-apple-system,"Segoe UI",sans-serif);
      pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .12s ease,transform .12s ease}
    .c.on{opacity:1;transform:none}
    .hd{display:flex;align-items:flex-start;gap:8px;margin-bottom:2px}
    .hd b{font-size:14px;color:var(--title,#e3b65c);flex:1}
    .g{min-width:20px;text-align:center;padding:1px 6px;border-radius:6px;font-weight:800;color:#1d1712}
    .gl{font-size:12px;font-weight:600;margin:-2px 0 3px}
    .k{color:var(--muted,#a3927a);font-size:12px}
    .why{margin:2px 0 6px;color:var(--soft,#d8c9a8)}
    .eff{color:var(--good,#8fd16f);font-weight:600}
    h4{margin:7px 0 2px;font:600 11.5px/1.3 inherit;color:var(--head,#d9b26a)}
    ul{margin:0;padding:0;list-style:none}
    li{display:flex;gap:6px;justify-content:space-between;padding:1px 0}
    li span{color:var(--muted,#a3927a);font-size:12px;white-space:nowrap}
    li i{font-style:normal;color:var(--good,#8fd16f);font-size:12px}
    .ln{margin-top:5px;font-size:12px;color:var(--soft,#d8c9a8)}
    .ln em{font-style:normal;color:var(--muted,#a3927a)}
    @media (prefers-reduced-motion:reduce){.c{transition:none;transform:none}}`;

  function cardHtml(e) {
    let h = `<div class="hd"><b>${esc(e.name)}</b>${e.tier ? `<span class="g" style="background:${e.tierColor}" title="Grade">${e.tier}</span>` : ''}</div>` +
      (e.tier ? `<div class="gl" style="color:${e.tierColor}">Grade ${e.tier} · ${esc(e.tierLabel)}</div>` : '');
    if (e.kind) h += `<div class="k">${esc(e.kind)}</div>`;
    if (e.effect) h += `<div><span class="eff">${esc(e.effect)}</span></div>`;
    if (e.gradeWhy) h += `<div class="why">${esc(e.gradeWhy)}</div>`;
    if (e.uses.length) {
      h += `<h4>Used for</h4><ul>` + e.uses.slice(0, 6).map((u) => `<li><div>${esc(u.use)}${u.effect ? ` <i>${esc(u.effect)}</i>` : ''}</div><span>×${u.qty}</span></li>`).join('') +
        (e.uses.length > 6 ? `<li><span>+${e.uses.length - 6} more</span></li>` : '') + `</ul>`;
    } else if (!e.tier && !e.effect && !e.kind) h += `<div class="why">No known use yet.</div>`;
    if (e.src) h += `<div class="ln"><em>From</em> ${esc(e.src)}</div>`;
    if (e.keep) h += `<div class="ln"><em>You</em> ${esc(e.keep)}</div>`;
    if (e.tips?.length) h += `<div class="ln">${esc(e.tips[0])}</div>`;
    return h;
  }

  /* opts: { vars(): css custom properties string, items(): inventory item array, cfg(): the Player context (its catalogue
   * uses, Bank, keep-all and market settings; plain settings still work) } */
  function attach(roots, opts = {}) {
    const host = document.createElement('nt-itemtip');
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style>${CSS}</style><div class="c" role="tooltip"></div>`;
    const card = sr.querySelector('.c');
    (document.body || document.documentElement).appendChild(host);
    let cur = null, timer = 0;

    const find = (el) => {
      const items = opts.items?.() || [];
      const id = el.dataset.ntId;
      return (id && items.find((i) => String(i.id) === String(id))) || items.find((i) => i.name === el.dataset.ntItem) || null;
    };
    const place = (el) => {
      const r = el.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight, vw = innerWidth, vh = innerHeight;
      let top = r.bottom + 8; if (top + ch > vh - 6) top = Math.max(6, r.top - ch - 8);
      let left = Math.min(Math.max(6, r.left), vw - cw - 6);
      card.style.top = top + 'px'; card.style.left = left + 'px';
    };
    const show = (el) => {
      const name = el.dataset.ntItem; if (!name) return;
      const e = NT.items.explain(name, find(el), opts.cfg?.() || {});
      host.style.cssText = opts.vars?.() || '';
      card.innerHTML = cardHtml(e);
      card.classList.add('on'); place(el);
    };
    const hide = () => { clearTimeout(timer); cur = null; card.classList.remove('on'); };
    const over = (ev) => {
      const el = ev.composedPath().find((n) => n.dataset?.ntItem);
      if (el === cur) return;
      clearTimeout(timer);
      if (!el) { if (cur) hide(); return; }
      cur = el; timer = setTimeout(() => cur === el && el.isConnected && show(el), ev.type === 'focusin' ? 0 : 280);
    };
    for (const root of [].concat(roots)) {
      root.addEventListener('mouseover', over, true);
      root.addEventListener('focusin', over, true);
      root.addEventListener('focusout', hide, true);
      root.addEventListener('mousedown', hide, true);
    }
    addEventListener('scroll', hide, true);
    addEventListener('keydown', (ev) => { if (ev.key === 'Escape') hide(); }, true);
    return { hide };
  }

  /* attribute snippet for templates */
  const attr = (name, id) => ` data-nt-item="${esc(name)}"${id != null ? ` data-nt-id="${esc(id)}"` : ''}`;

  NT.itemTip = { attach, attr, cardHtml };
})();
