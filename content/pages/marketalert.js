/* NullTools – My market notice: a small card on any game page when someone else asks less than one of your listings.
 * The background reads My market now and then (shared/mymarket.js); this only shows what it found. Nothing is changed:
 * the card links to My market, where the ↓ buttons are. Works with the NullTools window off too. */
(function () {
  'use strict';
  const C = self.NT.content, M = self.NT.myMarket, { abs, esc } = self.NT;
  const { load, msg, path } = C;
  const onMine = /^\/market\/mine\/?$/.test(path);
  let host = null, stack = null, box = null, drawn = '', ready = !onMine;

  // on My market itself: hand over what the page shows. The player is looking at it, so it counts as told.
  function readMyMarket() {
    if (!onMine) return;
    const listings = M.parse(document.documentElement.outerHTML);
    const done = () => { ready = true; C.safe(draw); };
    if (listings) msg({ type: 'myMarketRead', listings }).then(done); else done();
  }
  const current = () => (C.cfg.marketAlert === false ? [] : M.alerts(load(M.KEY), C.pc()));

  const CSS = `
  .s{position:fixed;right:16px;bottom:16px;width:330px;max-width:calc(100vw - 32px);display:flex;flex-direction:column;gap:10px} .n{box-sizing:border-box;background:#221a14;color:#e9dcc4;border:1px solid #d9a441;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.6);padding:11px 13px;font:13px/1.4 Inter,system-ui,sans-serif}
  .h{display:flex;align-items:center;gap:8px} .h b{flex:1;color:#e3b65c;font-size:13.5px}
  .r{margin-top:7px} .r b{color:#f3e8d2} .r span{display:block;color:#c9b894;font-size:12.5px} .r.merchant span,.r.low span{color:#e9a08c}
  .f{display:flex;gap:8px;margin-top:10px} .f a,.f button{font:inherit;font-weight:600;border-radius:7px;padding:6px 12px;cursor:pointer;text-decoration:none;border:1px solid #6b5432;background:#3a2c1c;color:#e3c17a}
  .f a{background:#c8963e;color:#1d1712;border-color:#e0b45a} a:focus-visible,button:focus-visible{outline:2px solid #6fb0f0;outline-offset:2px}
  .m{margin-top:6px;color:#9c8b6c;font-size:12px}
  @media (max-width:640px){.s{top:calc(8px + env(safe-area-inset-top));bottom:auto;left:8px;right:8px;width:auto;max-width:none} .f a,.f button{min-height:40px;box-sizing:border-box;display:flex;align-items:center}}
  `;
  // notes in the corner share one stack (this one and content/pages/reminder.js)
  function noteBox() {
    if (!host) {
      host = document.createElement('div'); host.id = 'nulltools-alert';
      Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: '0', height: '0', zIndex: '2147483000' });
      const root = host.attachShadow({ mode: 'open' }), st = document.createElement('style');
      st.textContent = self.NT.THEME.themed(CSS);
      stack = document.createElement('div'); stack.className = 's';
      root.append(st, stack); document.body.appendChild(host);
    }
    const n = document.createElement('div'); n.className = 'n'; n.setAttribute('role', 'status'); stack.appendChild(n);
    return n;
  }
  function draw() {
    if (!ready) return;
    const list = M.unseen(load(M.KEY), current());
    const html = !list.length ? '' : `<div class="h"><b>${esc(M.title(list))}</b></div>
      ${list.slice(0, 3).map((a) => `<div class="r ${a.kind}">${list.length > 1 ? `<b>${esc(a.name)}</b>` : ''}<span>${esc(M.text(a))}</span></div>`).join('')}
      ${list.length > 3 ? `<div class="m">and ${list.length - 3} more</div>` : ''}
      <div class="f"><a href="${esc(abs(M.PATH))}">${onMine ? 'Reload My market' : 'Open My market'}</a><button type="button">Dismiss</button></div>`;
    if (html === drawn) return; drawn = html;
    if (!html) { box?.remove(); box = null; return; }
    if (!box) {
      box = noteBox();
      box.addEventListener('click', (e) => {
        if (!e.target.closest('button')) return;
        msg({ type: 'myMarketSeen', keys: M.unseen(load(M.KEY), current()).map((a) => a.key) });
      });
    }
    box.style.cssText = C.themeVars?.() || '';   // your theme
    box.innerHTML = html;
  }
  Object.assign(C, { noteBox, readMyMarket, drawMarketAlert: draw, myMarketAlerts: current });
})();
