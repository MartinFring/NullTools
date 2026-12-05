/* NullTools – the big views (Items hub, full planner, settings) open over the game page instead of in a new tab or
 * window. The page inside is the extension's own (tierlist.html / options.html with ?embed=1) in an iframe, so it keeps
 * its storage access; this file only draws the frame around it. Esc, the close button or a click outside closes it. */
(function () {
  'use strict';
  const PAGES = { hub: 'tierlist/tierlist.html', settings: 'options/options.html' };
  const EXT = new URL(chrome.runtime.getURL('')).origin;
  let host = null, frame = null, back = null, keyH = null, prevOverflow = '';

  const CSS = `
  :host{all:initial}
  .ov{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(10,8,6,.62);backdrop-filter:blur(2px)}
  .pn{width:min(1320px,calc(100vw - 48px));height:calc(100vh - 48px);display:flex;flex-direction:column;background:var(--bg,#13100d);
    border:1px solid var(--border-2,#4d3f31);border-radius:12px;overflow:hidden;
    box-shadow:inset 0 1px 0 rgba(240,198,110,.06),0 1px 2px rgba(0,0,0,.45),0 8px 24px rgba(0,0,0,.3)}
  .hd{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 14px;background:var(--bg-2,#1a1612);border-bottom:1px solid var(--border,#3a3027);
    font:600 13px/1.2 Inter,system-ui,sans-serif;color:var(--text,#ece3d4)}
  .tt{font:700 15px/1 Cinzel,Georgia,serif;color:var(--gold-2,#f0c66e);margin-right:8px}
  .sp{flex:1}
  button{font:600 12.5px Inter,system-ui,sans-serif;color:var(--text,#ece3d4);background:var(--panel-2,#29221b);border:1px solid #8a6c37;
    border-radius:8px;padding:6px 12px;cursor:pointer}
  button:hover{border-color:var(--gold,#d9a94e);background:#352c23}
  button:focus-visible{outline:none;border-color:var(--gold,#d9a94e);box-shadow:0 0 0 2px #13100d,0 0 0 4px var(--gold,#d9a94e)}
  button.on{border-color:var(--gold,#d9a94e);color:var(--gold-2,#f0c66e)}
  iframe{flex:1;width:100%;border:0;background:var(--bg,#13100d)}
  button{white-space:nowrap;min-height:36px}
  @media (max-width:760px){.pn{width:100vw;height:100vh;height:100dvh;border-radius:0;border:0}.ov{background:none}
    .tt,.lg{display:none}.hd{gap:6px;padding:6px 8px;padding-top:max(6px,env(safe-area-inset-top))}button{min-height:44px;padding:6px 12px}}`;

  function close() {
    if (!host) return;
    removeEventListener('keydown', keyH, true);
    removeEventListener('message', onMsg);
    document.documentElement.style.overflow = prevOverflow;
    host.remove(); host = frame = null;
    try { back?.focus?.(); } catch (e) { /* the opener may be gone */ }
  }
  function onMsg(e) { if (e.origin === EXT && e.data && e.data.nt === 'close') close(); }

  function show(page, view) {
    const path = PAGES[page] || PAGES.hub;
    const src = chrome.runtime.getURL(path) + '?embed=1&v=' + Date.now() + (view ? '#view=' + encodeURIComponent(view) : '');
    if (!host) {
      back = document.activeElement;
      host = document.createElement('div'); host.id = 'nt-overlay';
      const root = host.attachShadow({ mode: 'open' });
      // Nullvald's CSP (style-src 'self') blocks an inline <style> in Firefox, so the styles go in a constructed
      // sheet, as in window.js
      root.innerHTML = `<div class="ov"><section class="pn" role="dialog" aria-modal="true" aria-label="NullTools">
        <div class="hd"><span class="tt">NullTools</span><button type="button" data-p="hub">Items hub</button><button type="button" data-p="settings">Settings</button>
        <span class="sp"></span><button type="button" data-x>Back<span class="lg"> to the game</span></button></div><iframe title="NullTools"></iframe></section></div>`;
      try { const sh = new CSSStyleSheet(); sh.replaceSync(CSS); root.adoptedStyleSheets = [sh]; }
      catch (e) { const st = document.createElement('style'); st.textContent = CSS; root.prepend(st); }
      frame = root.querySelector('iframe');
      root.querySelector('.ov').addEventListener('click', (e) => {
        if (e.target.classList.contains('ov')) return close();
        const b = e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-x')) close(); else show(b.dataset.p);
      });
      keyH = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      addEventListener('keydown', keyH, true);
      addEventListener('message', onMsg);
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.documentElement.appendChild(host);
      root.querySelector('[data-x]').focus();
    }
    host.shadowRoot.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === (PAGES[page] ? page : 'hub')));
    frame.src = src;
  }

  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m?.type !== 'nt-overlay') return false;
    show(m.page, m.view); reply({ ok: true }); return false;
  });
  self.NT.overlay = { show, close };
})();
