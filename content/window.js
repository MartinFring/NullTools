/* NullTools – the in-page window: its CSS, building it, the section rail and view tabs, Settings inside the window, the title bar and redraw(). Each view's content comes from content/tabs. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, fmtNum, now, projectBar } = NT;
  const { $$, load, msg, onBody, save, ui } = C;

  /* The sections sit in a side rail and Settings behind the ⚙ button. Each section holds one or more views, picked with the
   * tabs above the content. ui.tab is the view on screen; ui.subs remembers the last view of each section.
   * v0.61: the sections follow the game's own menu (Now · Training · Market · Hunting · Gathering · Items · Goals), so what you
   * know from the game tells you where to look. The map lives in shared/layout.js (NT.layout), shared with the tests. */
  const LAY = NT.layout;
  const SECTIONS0 = [...LAY.SECTIONS.map(([k, i, l, , vs]) => [k, i, l, vs]), ['settings', '⚙', 'Settings', [['s_look', 'Look'], ['s_window', 'Window']]]];
  const SEC0 = LAY.SEC_KEYS;
  const SEC_TITLE = Object.fromEntries(LAY.SECTIONS.map((s) => [s[0], s[3]]));
  // the cards on Now, in their default order (players can move or hide them in ✎ Customise)
  const NOW_CARDS = [['next', 'Next up'], ['boss', 'Bosses'], ['chips', 'Missions, pack and boosters'], ['train', 'Training'], ['shortcuts', 'Shortcuts and travel'], ['bars', 'Energy, courage, health and focus (the game shows these too)']];
  /* v0.42: players can rename sections and views, give a section another icon and reorder the views of a section (✎ Customise).
   * v0.61: a view always stays in its own section, so "For this page" and the game's menu always point to the same place.
   * secs() is the section list with those changes applied; SECTIONS0 is the default. */
  const strMap = (o, max = 24) => { const r = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && v.trim()) r[k] = v.trim().slice(0, max); return r; };
  function secs() {
    const names = ui.secNames || {}, icons = ui.secIcons || {}, vn = ui.viewNames || {}, vo = ui.viewOrder || {};
    const out = SECTIONS0.map(([k, i, l, vs]) => [k, icons[k] || i, names[k] || l, vs.map(([vk, vl]) => [vk, vn[vk] || vl])]);
    for (const sx of out) { const o = vo[sx[0]]; if (Array.isArray(o)) { const at = (k) => { const i = o.indexOf(k); return i < 0 ? 99 : i; }; sx[3] = sx[3].map((v, i) => [v, i]).sort((a, b) => at(a[0][0]) - at(b[0][0]) || a[1] - b[1]).map((x) => x[0]); } }
    return out;
  }
  const VIEWS = () => secs().flatMap(([sec, , , vs]) => vs.map(([k, l]) => ({ k, l, sec })));
  const viewOf = (k) => VIEWS().find((v) => v.k === k);
  const secOf = (k) => secs().find((s) => s[0] === viewOf(k)?.sec);
  // older versions saved one of eight tab names; they all still exist as views
  const CSS = `
  *{box-sizing:border-box}
  :where(a){color:#e3c17a} /* links without a style of their own (else the browser's dark blue); :where = any rule wins over it */
  .w{position:fixed;width:300px;max-height:78vh;display:flex;flex-direction:column;background:linear-gradient(#2c231b,#221a14);
    border:1px solid #7a5f36;border-radius:10px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.6);user-select:none}
  .t{display:flex;align-items:center;gap:6px;padding:8px 10px;cursor:move;border-bottom:1px solid #4a3a25;background:rgba(0,0,0,.18);border-radius:10px 10px 0 0}
  .t b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:15px}
  .ib{background:none;border:1px solid #5a4629;color:#cdb991;border-radius:6px;width:28px;height:28px;padding:0;cursor:pointer;font-size:15px;line-height:26px;display:inline-grid;place-items:center}
  .ib:hover{border-color:#d9a441;color:#f0d08a}
  .tabs{display:flex;border-bottom:1px solid #3d3020}
  .tabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#9c8b6c;padding:6px 0;cursor:pointer;font:inherit;font-size:14px;white-space:nowrap}
  .tabs button .tl{display:none;font-size:12.5px}
  .tabs button.on{color:#f0d08a;border-bottom-color:#d9a441;flex:2.2}
  .tabs button.on .tl{display:inline}
  .b{padding:10px 12px 12px;overflow:auto;user-select:text}
  .w.min .tabs,.w.min .b{display:none}
  h6{margin:14px 0 6px;font-family:Inter,system-ui,sans-serif;font-weight:650;font-size:14px;letter-spacing:0;color:#e9dcc4;border-bottom:1px solid #3d3020;padding:0 0 3px 8px;position:relative}
  h6::before{content:"";position:absolute;left:0;top:2px;bottom:5px;width:3px;border-radius:2px;background:var(--cc,#d6aa55)}
  h6:first-child{margin-top:0}
  .tbl{width:100%;border-collapse:collapse;font-size:12.5px}
  .tbl th{text-align:left;color:#9c8b6c;font-weight:600;font-size:12px;padding:2px 3px}
  .tbl td{padding:4px 3px;border-top:1px dotted #3a2e20;vertical-align:top}
  .tbl tr.salve td{color:#c4b391}
  .sub{font-size:12px;color:#9c8b6c}
  .mini{height:4px;background:#1a140f;border-radius:3px;margin-top:3px;overflow:hidden}
  .mini.big{height:7px;margin:6px 0}
  .mini div{height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .warnrow td{background:rgba(224,160,58,.08)}
  .kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;border-bottom:1px dotted #3a2e20}
  .kv .kvr{display:inline-flex;flex-direction:column;align-items:flex-end;text-align:right;line-height:1.3} .kv .kvr small{font-weight:400;font-size:12px;color:#c9b894;white-space:nowrap} .kv .kvk{font-weight:400;color:#f0b44c} .kv>b:has(.kvr){display:inline-flex;align-items:center;gap:8px} .kvnone{margin-top:8px;font-size:12.5px;color:#9c8b6c}
  [data-nt-item]{cursor:help;text-decoration:underline dotted rgba(227,182,92,.5);text-decoration-skip-ink:none;text-underline-offset:3px}
  .kv span{color:#c9b894}
  .tier-tag{display:inline-block;margin-left:5px;padding:0 5px;border:1px solid currentColor;border-radius:6px;font-size:12px;font-weight:700;line-height:15px;color:#c9b894}
  /* cards and hints (25 Dec 2026) */
  .card{position:relative;margin:0 0 10px;padding:8px 10px 9px;border:1px solid #3d3020;border-left:3px solid var(--ac,#d9a441);border-radius:10px;background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(0,0,0,.14));--cc:var(--ac,#d9a441)}
  .card>h6:first-child{margin:0 0 6px;padding:0;border-bottom:0;color:#f1e4c8} .card>h6:first-child::before{display:none} .card>:last-child{margin-bottom:0}
  .card .kv:last-child{border-bottom:0} .card .note{margin-top:6px}
  .ih{display:inline-grid;place-items:center;width:18px;height:18px;margin-left:6px;vertical-align:1px;border-radius:50%;border:1px solid #8a7a5e;color:#a8977a;font:italic 700 12px/1 Georgia,serif;cursor:help;flex:none}
  .ih-c{position:absolute;top:7px;right:8px;margin:0;z-index:1} .card:has(>.ih-c){padding-right:28px}
  .ih:hover,.ih:focus-visible{color:#f0d08a;border-color:#d9a441;outline:none}
  .hint{position:fixed;left:0;top:0;z-index:2147483647;max-width:250px;padding:7px 9px;border:1px solid #6b5430;border-radius:8px;background:#0f0b08;color:#eadcc2;font-family:Inter,"Segoe UI",Roboto,Ubuntu,Cantarell,"Noto Sans","DejaVu Sans",Arial,sans-serif;font-size:12px;font-weight:400;font-style:normal;line-height:1.4;text-align:left;box-shadow:0 6px 20px rgba(0,0,0,.7);pointer-events:none;opacity:0;visibility:hidden;transition:opacity .12s;white-space:pre-line}
  .hint.on{opacity:1;visibility:visible}
  .note{margin-top:8px;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.25);font-size:12.5px;color:#c4b391}
  .empty{color:#9c8b6c;font-style:italic;padding:4px 0}
  .dn{margin:0 0 10px} .dn-h{font-size:12px;font-weight:600;color:#e3b65c;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px} .dn-tips{margin-top:10px;padding-top:8px;border-top:1px solid #3d3020} .dn-tips .dn-h{color:#c4b391}
  .dn-row{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12.5px} .dn-row.hot .dn-t{color:#f0c66e}
  .dn-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .dn-go{color:#e3c17a;text-decoration:none;border:1px solid #6b5432;border-radius:6px;padding:1px 8px;font-size:12px}
  .dn-x{background:none;border:0;color:#9c8b6c;cursor:pointer;font-size:12px;padding:2px 4px} .dn-x:hover{color:#e9dcc4} .dn-more{background:none;border:0;color:#9c8b6c;cursor:pointer;font-size:12px;padding:4px 0}
  .w.mob .dn-x{min-width:36px;min-height:36px} .w.mob .dn-t{white-space:normal}
  .warn{color:#e0a03a}.bad{color:#e07560}.good{color:#8fd16f}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
  .stat{background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px}
  .stat i{display:block;font-style:normal;font-size:12px;color:#9c8b6c}
  .stat b{font-size:14px;display:inline-flex;align-items:center}
  details.mon{border-bottom:1px dotted #3a2e20;padding:3px 0}
  details.mon summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer}
  details.mon summary span:last-child{color:#e3c17a;font-size:12.5px}
  details.mon .kv{padding-left:10px;font-size:12.5px}
  .row-btns{display:flex;gap:5px;flex-wrap:wrap}
  .kab{background:none;border:1px solid #4f6585;color:#9cc3ff;border-radius:9px;padding:0 7px;margin-left:6px;font:inherit;font-size:12px;line-height:22px;cursor:pointer;white-space:nowrap} .kab:hover{background:#2b3f60} .kab:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  button.x{background:none;border:0;color:#9c8b6c;cursor:pointer}
  .row-btns button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 8px;cursor:pointer;font:inherit;font-size:12.5px}
  .row-btns button:disabled{opacity:.5}
  select{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  img.ic{width:16px;height:16px;flex:none;object-fit:contain;image-rendering:pixelated;margin-right:5px}
  img.ic.mon{width:22px;height:22px}
  a.lnk{display:inline-flex;align-items:center;color:#e9dcc4;text-decoration:none}
  a.lnk:hover{color:#f0d08a;text-decoration:underline;text-underline-offset:2px}
  a.wk{text-decoration:none;font-size:12px;opacity:.6} a.wk:hover{opacity:1}
  .loot{display:flex;flex-wrap:wrap;gap:5px}
  .chip{display:inline-flex;align-items:center;gap:3px;background:rgba(0,0,0,.25);border:1px solid #3d3020;border-radius:12px;padding:2px 8px 2px 5px;font-size:12.5px;color:#e9dcc4;text-decoration:none}
  .chip:hover{border-color:#d9a441} .chip b{color:#e3c17a}
  ${self.NT.deeds.DL_CSS.replace(/\n/g, ' ')}
  ${self.NT.missions.MS_CSS.replace(/\n/g, ' ')}
  .ms-head{gap:4px} .ms-rank{min-width:100%} .ms-row{padding:4px 2px} .ms-stat{padding:3px 2px;min-width:0} .ms-stat b{font-size:12.5px} .ms-stat small{font-size:12px} .ms-tips{font-size:12px}
  .dl-row{padding:4px 2px} .dl-ic{width:20px;height:20px}
  a.pl{display:flex;gap:9px;align-items:flex-start;padding:7px 6px;margin:0 -4px;border-radius:8px;border-bottom:1px solid #3d3020;color:#e9dcc4;text-decoration:none}
  a.pl:last-of-type{border-bottom:0}
  .pls h6{display:flex;align-items:baseline;gap:6px} .pls h6 .sub{font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:12px;color:#9c8b6c}
  .plh{display:flex;justify-content:flex-end;margin:-2px 0 4px} .seg.sm button{font-size:12px;padding:2px 8px;flex:none}
  table.mt{width:100%;border-collapse:collapse;font-size:12.5px} table.mt th{font-weight:500;font-size:12px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.mt th:first-child{text-align:left} table.mt td{padding:4px;border-bottom:1px solid #3d3020;text-align:right;font-variant-numeric:tabular-nums;color:#c9b894;white-space:nowrap}
  table.mt td:first-child{text-align:left;white-space:normal} table.mt td a{display:flex;align-items:center;gap:6px;color:#e9dcc4;text-decoration:none} table.mt td a:hover b{color:#f0d08a}
  table.mt td a img.ic{width:22px;height:22px} table.mt td.k{color:#e9dcc4;font-weight:700} table.mt tr.risky td{opacity:.75}
  td.good{color:#8fd16f} td.bad{color:#e07560}
  .bdg{display:inline-block;margin-left:5px;font-size:12px;font-weight:600;padding:0 5px;border-radius:8px;vertical-align:1px;white-space:nowrap}
  .bdg.g{color:var(--cmon);background:color-mix(in srgb,var(--cmon) 14%,transparent)} .bdg.x{color:var(--cupg);background:color-mix(in srgb,var(--cupg) 14%,transparent)}
  .bdg.m{color:var(--cmis);background:color-mix(in srgb,var(--cmis) 14%,transparent)} .bdg.t{color:var(--cdeed);background:color-mix(in srgb,var(--cdeed) 14%,transparent)}
  .mtn{margin:4px 0 6px}
  .tp-st{display:flex;gap:5px;flex-wrap:wrap;margin:2px 0 6px} .tp-st span{font-size:12px;color:#c4b391;background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:10px;padding:1px 7px}
  .tp-st b{color:#e9dcc4;font-weight:600}
  .tp-v{border-left:3px solid var(--cc);background:color-mix(in srgb,var(--cc) 9%,transparent);border-radius:0 7px 7px 0;padding:6px 8px;font-size:12.5px;line-height:1.4;color:#e9dcc4;margin-bottom:6px}
  .tp-v b{color:var(--cc)} .tp-v.no{--cc:var(--dim)} .tp-v small{display:block;color:#c4b391;font-size:12px;margin-top:2px}
  table.tpo{width:100%;border-collapse:collapse;font-size:12.5px;margin:2px 0 6px} table.tpo th{font-weight:500;font-size:12px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.tpo th:first-child,table.tpo td:first-child,table.tpo th:nth-child(2){text-align:left} table.tpo td{padding:3px 4px;border-bottom:1px solid #3d3020;text-align:right;color:#c9b894;font-variant-numeric:tabular-nums}
  table.tpo tr.best td{color:#e9dcc4;font-weight:600} table.tpo tr.best td:first-child::before{content:"★ ";color:var(--cc)} table.tpo td.sw{font-size:12px;color:#c4b391;font-weight:400;text-align:left;white-space:normal}
  .pls h6{justify-content:space-between;align-items:center} .pls h6>span:first-child{display:flex;align-items:baseline;gap:6px}
  .nfo{position:relative;display:inline-flex;font-family:Inter,system-ui,sans-serif;font-variant:normal}
  .nfo-b{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:transparent;color:#9c8b6c;cursor:pointer}
  .nfo-b .ni{width:16px;height:16px} .nfo-b:hover,.nfo.open .nfo-b{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .nfo-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .nfo-pop{display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:6;width:262px;max-width:calc(100vw - 40px);background:#1e1712;border:1px solid color-mix(in srgb,var(--cc) 45%,#3d3020);border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgba(0,0,0,.55);font-size:12.5px;line-height:1.5;color:#c9b894;text-align:left;font-weight:400;white-space:normal}
  .nfo:hover .nfo-pop,.nfo:focus-within .nfo-pop,.nfo.open .nfo-pop{display:block}
  .nfo-pop{max-height:70vh;overflow:auto} ul.why-s,ul.why-k{list-style:none;margin:4px 0 0;padding:0} ul.why-s li{margin:2px 0} ul.why-s b{color:#e9dcc4}
  ul.why-k li{padding:4px 0;border-top:1px solid #3d3020} ul.why-k li span{display:block;font-size:12px;color:#9c8b6c} ul.why-k li b{color:#e9dcc4;font-weight:600} ul.why-k li small{display:block;font-size:12px;color:#c4b391}
  ul.why-k li.chosen span{color:var(--cc);font-weight:600}
    .nfo-pop>b{display:block;font-size:12.5px;color:#e9dcc4;margin-bottom:4px} .nfo-pop p{margin:6px 0 0} .nfo-pop ol{margin:4px 0 0;padding-left:17px} .nfo-pop li{margin:2px 0} .nfo-pop a{color:#e3c17a}
  .tp-p{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;font-size:12.5px;margin:0 0 6px} .tp-p span{color:#9c8b6c;font-size:12px} .tp-p b{color:#e9dcc4} .tp-p small{flex-basis:100%;color:#c4b391;font-size:12px}
  ul.tpl{list-style:none;margin:4px 0 0;padding:0} ul.tpl li{padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px;color:#e9dcc4} ul.tpl li span{color:#9c8b6c}
  ul.tpl li small{display:block;font-size:12px;color:#c4b391} ul.tpl li.best b::before{content:"★ ";color:var(--cc)}
  details.apic{margin:10px 0 4px;border-top:1px dotted #3a2e20;padding-top:6px} details.apic summary{cursor:pointer;display:flex;gap:8px;align-items:baseline} details.apic .kv{padding-left:8px} details.apic summary::before{content:"▸"} details.apic[open] summary::before{content:"▾"} details.apic summary::-webkit-details-marker{display:none}
  details.tpd{margin:2px 0 4px} details.tpd summary{cursor:pointer;font-size:12.5px;color:#c9b894}
  .h6b{display:inline-flex;align-items:center;gap:2px}
  .fold-b{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border:0;border-radius:11px;background:transparent;color:#9c8b6c;cursor:pointer;font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:12px}
  .fold-b .ni{width:16px;height:16px} .fold-b:hover{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .fold-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .gs-card{background:#221a14;border:1px solid #3d3020;border-radius:8px;padding:8px 10px;margin:0 0 6px} .gs-big{font-size:14px;line-height:1.5} .gs-big a{color:#f0d08a;text-decoration:none} .gs-big a .ic{vertical-align:-3px;margin-right:3px}
  .gs-l{font-size:13px;margin-top:3px;color:#e9dcc4} .gs-l b{color:#f0d08a} .gs-s{font-size:12px;color:#9c8b6c;margin-top:3px;line-height:1.4}
  .gs-big .good,.gs-row .good{color:#8fd16f} .gs-big .bad,.gs-row .bad{color:#e07560}
  .gs-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-top:1px dotted #3a2e20;font-size:13px} .gs-row:first-child{border-top:0} .gs-row a{display:flex;align-items:center;gap:4px;color:#e9dcc4;text-decoration:none;min-width:0} .gs-row .gs-r{color:#c9b894;white-space:nowrap}
  .gs-pin{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#9c8b6c;margin:2px 0 6px} .gs-pin select{flex:1;min-width:0;max-width:260px;font-size:12.5px;padding:2px 6px;height:auto;min-height:0}
  .sf-row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:4px 10px;padding:6px 0;border-top:1px dotted #3a2e20} .pls .sf-row:first-of-type{border-top:0}
  .sf-row .sf-l{flex:1 1 150px;min-width:0;display:flex;flex-direction:column} .sf-row .sf-l b{color:#e9dcc4;font-weight:500} .sf-row small{font-size:12px;color:#9c8b6c;line-height:1.35}
  .mo-h{font-size:12px;color:#9c8b6c;margin-top:4px} .mo-w{display:flex;justify-content:space-between;gap:10px;font-size:13px;line-height:1.6} .mo-w b{flex:0 0 auto} .mo-w .good{color:#8fd16f} .mo-w .bad{color:#e07560}
  .sf-gear .sf-l{flex-basis:90px} .sf-row a.sf-buy{color:inherit;cursor:pointer} .sf-row a.sf-buy:hover{color:#f0d08a} .sf-row .sf-d{flex:1 0 100%} .sf-row .sf-d.warn{color:#e0a03a} .sf-tip{cursor:help;text-decoration:underline dotted rgba(227,182,92,.5);text-underline-offset:3px}
  .sf-row .sf-r{flex:0 0 auto;margin-left:auto;text-align:right;display:flex;flex-direction:column;white-space:nowrap} .sf-row .sf-r b{color:#f0d08a} .sf-row .good{color:#8fd16f} .sf-row .warn{color:#e0a03a}
  .sf-warn{flex-basis:100%;font-size:12px;color:#e0a03a} .sf-gt{display:inline-flex;align-items:center;gap:4px} .sf-gt a{text-decoration:none} .gt-all{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}
  .pls.folded h6{margin-bottom:2px} .pls-sum{font-size:12.5px;color:#c4b391;padding:0 0 6px;cursor:pointer;line-height:1.4} .pls-sum b{color:var(--cc)} .pls-sum:hover{color:#e9dcc4}
  .wtrk{display:inline-flex;align-items:center;gap:2px;margin-left:4px;font-size:12px;font-weight:600;color:#f0d08a;vertical-align:1px} .wtrk .ni{width:12px;height:12px}
  .nfo-pop hr{border:0;border-top:1px solid #3d3020;margin:10px 0}
  .hj-trk{grid-column:1/-1;justify-self:start;display:inline-flex;align-items:center;gap:5px;margin-top:5px;background:#2a2017;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 9px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-trk .ni{width:14px;height:14px} .hj-trk:hover{border-color:var(--cc);color:#f0d08a} .hj-trk.on{border-color:var(--cc);color:var(--cc);background:color-mix(in srgb,var(--cc) 12%,transparent)}
  .hj-trk:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .trk{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #3d3020} .trk-n{flex:1;display:flex;gap:8px;align-items:center;min-width:0;color:#e9dcc4;text-decoration:none}
  .trk-n img.ic{width:26px;height:26px} .trk-n>span{display:flex;flex-direction:column;min-width:0} .trk-n b{font-size:12.5px} .trk-n small{font-size:12px;color:#c4b391} .trk-n small b{color:#e9dcc4;font-size:12px} .trk-n:hover>span>b{color:#f0d08a}
  .trk-q{display:flex;align-items:center;gap:2px} .trk-q button{width:22px;height:22px;padding:0;background:#2a2017;border:1px solid #4a3a25;color:#e3c17a;border-radius:5px;cursor:pointer;font:inherit;font-size:14px;line-height:1}
  .trk-q button:hover{border-color:#d9a441} .trk-q button.x{margin-left:3px;color:#9c8b6c} .trk-q button.x:hover{color:#e07560;border-color:#e07560}
  .trk-q input{width:42px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px;text-align:center}
  ul.trk-m{list-style:none;margin:0;padding:0} ul.trk-m li{display:flex;gap:8px;align-items:flex-start;padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px} ul.trk-m li img.ic{width:20px;height:20px}
  ul.trk-m li>span{display:flex;flex-direction:column} ul.trk-m b{color:#e9dcc4;font-weight:600} ul.trk-m small{font-size:12px;color:#c4b391}
  .trk.done .trk-n{opacity:.8} .trk.done .trk-n small .good{display:inline-flex;align-items:center;gap:3px} .trk.done .ni{width:12px;height:12px}
  h6.trk-dh{justify-content:space-between;align-items:center;--cc:var(--good)} h6.trk-dh .fold-b{font-size:12px}
  .ic-x{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:6px;background:rgba(0,0,0,.25);color:#9c8b6c;vertical-align:middle;margin-right:4px} .ic-x .ni{width:14px;height:14px}
  .w.light .seg button.on,.w.light .packs .pk.on,.w.light .themes .th.on{box-shadow:inset 0 0 0 2px var(--onbd)}
  .trk-undo{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#e9dcc4;background:rgba(0,0,0,.25);border:1px solid #4a3a25;border-radius:7px;padding:5px 8px;margin:6px 0}
  .trk-undo button{background:none;border:1px solid #d9a441;color:#f0d08a;border-radius:5px;padding:2px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .pill{display:inline-block;font-size:12px;font-weight:650;padding:2px 8px;border-radius:9px;border:1px solid color-mix(in srgb,var(--cc) 45%,transparent);color:var(--cc)}
  .pill.ok{color:#8fd16f;border-color:rgba(143,209,111,.5)} .pill.buy{color:#f0d08a;border-color:#8a6a2a;background:#3a2c1c}
  .trk-tot{display:flex;justify-content:space-between;font-size:12.5px;color:#c4b391;padding:6px 0} .trk-tot b{color:#e9dcc4}
  .trk-add{display:flex;gap:4px;margin-top:8px} .trk-add input{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 6px;font:inherit;font-size:12.5px;min-width:0}
  .trk-add input[data-trkname]{flex:1} .trk-add input[data-trkn]{width:46px} .trk-add button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-gain{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;margin:2px 0 8px} .hj-gain b{font-size:26px;line-height:1.1;color:var(--cc);font-variant-numeric:tabular-nums} .hj-gain span{font-size:14px;color:#c9b894} .hj-gain .pill{margin-left:auto}
  .hjc{border:1px solid #5e4a2c;border-radius:10px;padding:10px 12px;margin:10px 0 6px;background:color-mix(in srgb,var(--cc) 6%,transparent)}
  .hjc-h{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px} .hjc-h>b{font-size:14px;color:#e9dcc4}
  ul.hjc-l{list-style:none;margin:0 0 8px;padding:2px 0;border-top:1px solid #3d3020;border-bottom:1px solid #3d3020}
  ul.hjc-l li{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13.5px;color:#e9dcc4} .hjc-n{flex:1;min-width:0}
  .hjc-hv{font-size:12.5px;color:#c9b894;font-variant-numeric:tabular-nums} .hjc-hv.ok{color:#8fd16f} ul.hjc-l small{font-size:12px;color:#9c8b6c}
  a.hjc-buy{font-size:12.5px;color:#f0d08a;border:1px solid #8a6a2a;background:#3a2c1c;border-radius:6px;padding:1px 9px;text-decoration:none} a.hjc-buy:hover{border-color:#d9a441}
  .hjc-f{font-size:13px;color:#c9b894;margin:0 0 8px} .hjc-f b{color:#e9dcc4}
  .hjc-a{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px} .hjc-a .hj-trk{margin-top:0}
  details.hjc-how{margin-left:auto} details.hjc-how>summary{cursor:pointer;font-size:13px;color:#e3c17a;list-style:none} details.hjc-how>summary::-webkit-details-marker{display:none}
  details.hjc-how>summary::before{content:"▸ "} details.hjc-how[open]>summary::before{content:"▾ "} details.hjc-how[open]{flex-basis:100%;margin-left:0} details.hjc-how ol{margin-top:6px}
  .more-b{display:block;margin:6px auto 0;background:none;border:0;color:#e3c17a;font:inherit;font-size:12.5px;cursor:pointer} .more-b:hover{color:#f0d08a}
  .w.mob .hjc-seg{flex-basis:100%} .w.mob .hjc-seg button{flex:1;min-height:34px} .w.mob .hjc-a .hj-trk{flex-basis:100%;justify-content:center;min-height:38px} .w.mob details.hjc-how{margin:0 auto}
  .hj-sub{font-size:12.5px;font-weight:650;color:#e9dcc4;margin:8px 0 2px;text-transform:uppercase;letter-spacing:.04em}
  ol.hj-steps{margin:0 0 4px;padding-left:20px;font-size:12.5px;color:#c4b391;line-height:1.5} ol.hj-steps b{color:#e9dcc4} .hj-warn{color:#e3c17a}
  .hj-gold{display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;font-size:12.5px;color:#c4b391;margin:0 0 6px} .hj-gold b{color:#e9dcc4} .hj-gold .nt-pb{flex:1;min-width:70px;margin:0}
  ul.hj-alt{list-style:none;margin:0;padding:0} ul.hj-alt li{padding:4px 0;border-top:1px solid #3d3020;font-size:12.5px} ul.hj-alt li span{display:block;font-size:12px;color:#9c8b6c} ul.hj-alt li b{color:#e9dcc4;font-weight:600} ul.hj-alt li small{display:block;font-size:12px;color:#c4b391}
  .tp-n{font-size:12px;color:#9c8b6c;margin:2px 0 4px;line-height:1.4} .tp-n a{color:#e3c17a} .tp-n b{color:#e9dcc4}
  .ct{padding:7px 0;border-bottom:1px solid #3d3020} .ct:last-of-type{border-bottom:0}
  .ct-h{display:flex;gap:9px;align-items:flex-start;color:#e9dcc4;text-decoration:none} .ct-h:hover b.nt-tt{color:#f0d08a}
  .ct-h img.ic{width:28px;height:28px;flex:none;border-radius:6px;background:color-mix(in srgb,var(--cc) 12%,transparent)} .ct-h .pm{flex:1;display:flex;flex-direction:column;min-width:0}
  .ct-h b.nt-tt{font-size:14px} .ct-h small{font-size:12.5px} .ct-st{font-size:12.5px;color:var(--cc);white-space:nowrap} .ct-st .good{color:#8fd16f}
  .ct .nt-pb{margin-left:37px;max-width:none}
  .ct ul{list-style:none;margin:3px 0 0 37px;padding:0;font-size:12.5px} .ct li{padding:1px 0} .ct li a{color:#c4b391;text-decoration:none} .ct li a:hover span{color:#e9dcc4}
  .ct li b{color:#e9dcc4;font-weight:600} .ct li.blk b{color:#e0a03a}
  a.pl:hover{background:color-mix(in srgb,var(--cc) 8%,transparent)} a.pl:focus-visible{outline:2px solid var(--cc);outline-offset:-2px}
  a.pl .pm{display:flex;flex-direction:column;gap:1px;min-width:0;padding-top:1px}
  a.pl b.nt-tt{font-size:14px;line-height:1.3} a.pl small{font-size:12.5px;line-height:1.35}
  ${self.NT.planner.CAT_CSS.replace(/\n/g, ' ')}
  .stat .sub{font-size:12px}
  a.pl.top{border:1px solid #8a6a2a;border-radius:8px;background:linear-gradient(90deg,rgba(217,164,65,.14),rgba(0,0,0,.2));padding:7px 8px;margin-bottom:10px}
  a.pl .up{font-size:12px;font-weight:600;color:#d6aa55}
  .kv.bag{align-items:flex-start} .kv.bag > span:first-child{display:flex;align-items:flex-start} .kv .nm{color:#e9dcc4;font-weight:500}
  .w.wide{width:350px} .kv.bag .row-btns{flex-wrap:nowrap}
  .kv.bag{flex-wrap:wrap;row-gap:4px} .kv.bag>span:first-child{flex:1 1 150px;min-width:0} .kv.bag>.row-btns{margin-left:auto}
  .pkg{display:inline-flex;align-items:center;border:1px solid #5e4a2c;border-radius:6px;overflow:hidden;background:#1a140f} .pkg .pkl{font-size:12px;color:#9c8b6c;padding:0 4px 0 6px;white-space:nowrap}
  .pkg input.q{border:0;border-left:1px solid #3d3020;border-radius:0;width:40px;text-align:center} .pkg button{border:0 !important;border-left:1px solid #5e4a2c !important;border-radius:0 !important}
  input.q{width:44px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  .row-btns button{white-space:nowrap}
  /* v0.12 window chrome */
  .w{--line:#3d3020;transition:opacity .15s}
  .w:hover{opacity:1!important}
  .t .ctx{font-size:12px;color:#a8977a;display:flex;gap:6px;white-space:nowrap;overflow:hidden}
  .t .ctx .c{padding:0 5px;border-radius:8px;background:rgba(0,0,0,.3)} .t .ctx .c.full{color:#f0c060;box-shadow:inset 0 0 0 1px #8a6a2a}
  .w.min .t .ctx{font-size:12.5px}
  .tabs{overflow-x:auto;scrollbar-width:none;gap:1px;padding:0 4px} .tabs::-webkit-scrollbar{display:none}
  .tabs button{flex:none;display:flex;align-items:center;gap:4px;padding:7px 7px 6px;position:relative}
  .tabs button .tl{display:inline;font-size:12.5px}
  .tabs button.on{flex:none;color:#f0d08a}
  .w.narrow .tabs button:not(.on) .tl{display:none}
  .tabs .bd{font-size:11px;line-height:16px;min-width:16px;padding:0 4px;border-radius:7px;background:#c0392b;color:#fff;font-weight:700}
  .tabs button[data-tab="bag"] .bd{background:#4a3a25;color:#e3c17a}
  .tabs button[data-tab="planner"] .bd{background:#b8862b}
  .mtabs{display:flex;gap:4px;margin:0 0 6px;border-bottom:1px solid #3d3020} .mtabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#c4b391;padding:6px 0 7px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
  .mtabs button.on{color:#f0d08a;border-bottom-color:#d9a441} .mtabs button:focus-visible{outline:2px solid #d9a441;outline-offset:-2px}
  .seg button,.packs .pk,.themes .th,.mrow button{min-height:28px}
  .seg{display:flex;gap:3px} .seg button{flex:1;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:5px;padding:3px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .seg button.on,.packs .pk.on,.themes .th.on{background:color-mix(in srgb,#d9a441 24%,#2a2017);border-color:#d9a441;color:#f0d08a;font-weight:600;box-shadow:inset 0 0 0 1px #d9a441} .seg button:hover{border-color:#8a6a2a}
  .accents{display:grid;grid-template-columns:repeat(4,1fr);gap:4px} .accents .ac{display:flex;align-items:center;gap:6px;min-height:28px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:3px 7px;cursor:pointer;font:inherit;font-size:12px}
  .accents .ac i{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)} .accents .ac.on{border-color:#d9a441;color:#f0d08a;box-shadow:inset 0 0 0 1px #d9a441;font-weight:600} .accents .ac:hover{border-color:#8a6a2a}
  .seg.fonts{flex-wrap:wrap} .seg.fonts button{flex:1 1 30%}
  .themes{grid-template-columns:1fr 1fr}
  .packs{display:grid;grid-template-columns:1fr 1fr;gap:4px} .packs .pk:last-child:nth-child(odd){grid-column:1/-1} .packs .pk{display:flex;flex-direction:column;align-items:center;gap:4px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:6px 4px 5px;cursor:pointer;font:inherit;font-size:12.5px}
  .packs .pk:hover{border-color:#8a6a2a} .packs .pv{display:flex;gap:7px;color:#e9dcc4} .packs .pk.on .pv{color:#f0d08a} .packs .pv .ni{width:16px;height:16px}
  .packs .pk:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .tchk{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:12.5px} .tchk label{display:flex;align-items:center;gap:5px;cursor:pointer}
  .mrow{display:flex;gap:5px;margin-top:9px} .mrow button{flex:1;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:4px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .grip{position:absolute;right:1px;bottom:1px;width:14px;height:14px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#7a5f36 50%,#7a5f36 58%,transparent 58%,transparent 70%,#7a5f36 70%,#7a5f36 78%,transparent 78%);border-bottom-right-radius:9px}
  .w.min .grip,.w.dock .grip{display:none}
  .ib.pin{opacity:.75} .ib.pin.on{opacity:1;color:#f0d08a;border-color:#d9a441;background:rgba(217,164,65,.14)} .w.mob .ib.pin{display:none}
  .w.dock{border-radius:0;max-height:none} .w.dock .t{border-radius:0;cursor:default} .w.dockl{border-left:0} .w.dockr{border-right:0}
  .w .b{flex:1;min-height:0}
  /* v0.13 – side rail + dashboard (Superdesign: glanceable dashboard + power-user sidebar) */
  .main{display:flex;flex:1;min-height:0}
  .tabs{flex-direction:column;flex:none;width:40px;overflow-y:auto;overflow-x:hidden;border-bottom:0;border-right:1px solid #3d3020;padding:4px 0;gap:2px;background:rgba(0,0,0,.14)}
  .tabs button{flex:none;width:100%;justify-content:center;padding:7px 0;border:0;border-left:3px solid transparent;border-bottom:0;border-radius:0;font-size:15px;position:relative}
  .tabs button:hover{background:rgba(217,164,65,.08)}
  .tabs button.on{border-left-color:#d9a441;background:#4a3818;color:#f0d08a}
  .tabs .bd{position:absolute;top:1px;right:1px;font-size:11px;line-height:16px;min-width:16px;padding:0 3px}
  .col{flex:1;min-width:0;display:flex;flex-direction:column}
  .sect{padding:8px 12px 2px;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#d6aa55;font-size:14px}
  .w.min .main{display:none}
  .nextup{display:flex;gap:10px;align-items:flex-start;border:1px solid color-mix(in srgb,var(--cc) 55%,transparent);border-radius:9px;background:linear-gradient(135deg,color-mix(in srgb,var(--cc) 16%,transparent),rgba(0,0,0,.2));padding:9px 10px;margin-bottom:10px}
  .nextup .nt-ci{width:34px;height:34px;border-radius:9px} .nextup .nt-ci .ni{width:20px !important;height:20px !important} .nextup .pm{display:flex;flex-direction:column;gap:2px;min-width:0}
  .nextup .up{font-size:12px;font-weight:600;color:var(--cc)} .nextup b.nt-tt{font-size:14px}
  .nextup .pm>small.nt-why{font-size:12.5px;line-height:1.35}
  .nextup .go{align-self:flex-start;margin-top:8px;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:8px;padding:7px 14px;font-size:13px;text-decoration:none}
  .nextup .go:hover{border-color:var(--cc);color:#f0d08a}
  .bell{align-self:flex-start;margin-top:6px;background:none;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer;text-align:left} .bell:hover,.bell.on{border-color:#d9a441;color:#f0d08a}
  .bossw{margin:-4px 0 8px;padding:6px 10px;font-size:12.5px;color:#c9b894;display:flex;flex-direction:column}
  .belln{color:#9c8b6c;margin-top:4px} .belln .lnk{background:none;border:0;padding:0;font:inherit;color:#e3c17a;text-decoration:underline;cursor:pointer}
  .nextup{position:relative} .nextup::before{content:'';position:absolute;inset:0 0 auto 0;height:2px;border-radius:9px 9px 0 0;background:linear-gradient(90deg,#e3632c,#f0c66e)}
  .nextup .go{background:linear-gradient(#c8963e,#a77a2c);border-color:#e0b45a;color:#1d1712;font-weight:600} .nextup .go:hover{background:linear-gradient(#e0b45a,#c8963e);color:#1d1712}
  .tiles{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}
  .tile{display:flex;flex-direction:column;gap:3px;padding:8px 9px;border:1px solid #4a3a25;border-radius:9px;background:rgba(0,0,0,.22);text-decoration:none;color:#e9dcc4;transition:border-color .15s}
  .tile:hover{border-color:#d9a441}
  .tile .tl1{font-size:12.5px;font-weight:600;color:#c4b391}
  .tile .big{font-size:21px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1;color:#f0d08a} .tile .big small{font-size:14px;color:#9c8b6c;font-weight:500}
  .tile .tb{height:6px;border-radius:4px;background:rgba(0,0,0,.4);overflow:hidden} .tile .tb i{display:block;height:100%;border-radius:4px;transition:width .4s}
  .tile.energy .tb i{background:linear-gradient(90deg,#3a8f3a,#6fcf5a)} .tile.courage .tb i{background:linear-gradient(90deg,#b25a1c,#f08a2a)}
  .tile.health .tb i{background:linear-gradient(90deg,#8e2a22,#d0473a)} .tile.focus .tb i{background:linear-gradient(90deg,#3d6fb5,#7fb0ff)}
  .tile .tl2{font-size:12px;color:#9c8b6c;font-weight:600;letter-spacing:.03em}
  .tile.full{border-color:#8a6a2a;box-shadow:0 0 0 1px rgba(224,160,58,.25),0 0 12px rgba(224,160,58,.12)} .tile.full .tl2{color:#e0a03a}
  .scs{margin-bottom:9px} .sc-h{font-size:12px;font-weight:650;color:#9c8b6c;text-transform:uppercase;letter-spacing:.05em;margin:2px 0 4px} .sc-h span{text-transform:none;letter-spacing:0;font-weight:400;color:#9c8b6c;margin-left:4px}
  .sc-g{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:7px}
  .sc{display:flex;align-items:center;gap:5px;min-width:0;padding:6px 8px;border:1px solid #4a3a25;border-radius:7px;background:rgba(0,0,0,.22);color:#e9dcc4;text-decoration:none;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sc:hover{border-color:#d9a441;color:#f0d08a} .sc .ni{width:15px;height:15px;flex:none} .sc small{margin-left:auto;font-size:12px;color:#9c8b6c}
  .bnr{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;margin-bottom:8px;font-size:12.5px;line-height:1.35}
  .bnr b{font-size:13.5px} .bnr.out{background:rgba(224,117,96,.16);border:1px solid #e07560;color:#f3c3b8} .bnr.out b{color:#ffb4a3}
  .bnr.warnp{background:rgba(224,160,58,.14);border:1px solid #e0a03a;color:#ecd3a4} .bnr.warnp b{color:#f0c66e}
  h6.bf{padding-left:0} h6.bf::before{display:none} .bf-b{display:flex;align-items:center;gap:6px;width:100%;background:none;border:0;padding:0 0 0 2px;color:inherit;font:inherit;cursor:pointer;text-align:left}
  .bf-b:hover{color:#f0d08a} .bf-c{display:inline-block;width:12px;color:var(--cc,#d6aa55);font-size:12px}
  .kv.dim{opacity:.5} .kv.lo{align-items:flex-start} .kv.lo .row-btns{flex-wrap:nowrap} .kv.lo>span:first-child{display:flex;flex-direction:column;min-width:0}
  .tk{display:inline-flex;align-items:center;gap:3px;font-size:12.5px;color:#c4b391;cursor:pointer;margin-right:2px} .tk input{accent-color:#d9a441}
  .bag-foot{margin-top:8px;padding-top:8px;border-top:1px solid #3d3020}
  .sc-g.sc-t{grid-template-columns:repeat(2,1fr)} .sc .scn{min-width:0;overflow:hidden;text-overflow:ellipsis} .sc.at{border-color:#8a6a2a} .sc.at small{color:#8fd16f}
  .w.mob .sc{min-height:40px}
  .chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:9px}
  .chips .chip{font-size:12.5px;padding:3px 9px} .chips .chip.hot{border-color:#8a6a2a}
  .chip .cb{background:#c0392b;color:#fff;border-radius:7px;padding:0 5px;font-size:12px;font-weight:700;margin-left:2px}
  .route{margin:-2px 0 8px;padding:0 10px;font-size:12.5px;line-height:1.5;color:#c9b894} .route b{color:#e9dcc4;font-weight:600}
  .bossc{margin:8px 0;padding:2px 10px;border-radius:6px;background:rgba(0,0,0,.22)} .bossc a,.bossc div{display:flex;flex-wrap:wrap;gap:0 8px;align-items:baseline;padding:6px 0;font-size:12.5px;color:#c9b894;text-decoration:none} .bossc>*+*{border-top:1px solid #3d3020} .bossc b{color:#e9dcc4;font-weight:600} .bossc .bs{margin-left:auto;font-variant-numeric:tabular-nums} .bossc .up b,.bossc .up .bs{color:#f0c66e}
  .trainline{display:block;padding:7px 10px;border-left:3px solid #d9a441;border-radius:6px;background:rgba(0,0,0,.22);font-size:12.5px;color:#c9b894;text-decoration:none}
  .trainline b{color:#e3b65c;font-weight:600} .trainline.warn{border-left-color:#e0a03a;color:#e0a03a}
  .themes{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .themes .th{display:flex;flex-direction:column;gap:4px;align-items:stretch;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:7px;padding:5px 6px;cursor:pointer;font:inherit;font-size:12.5px}
  .themes .sw{display:flex;height:12px;border-radius:3px;overflow:hidden} .themes .sw i{flex:1}
  .w.compact .b{padding:6px 9px 9px} .w.compact .kv{padding:1px 0} .w.compact h6{margin:8px 0 4px} .w.compact .tile{padding:5px 7px} .w.compact .tile .big{font-size:18px}
  .w.compact .nextup{padding:6px 8px} .w.compact .tabs button{padding:5px 0;font-size:14px} .w.compact .sect{padding:5px 9px 0}
  .w.sharp,.w.sharp *{border-radius:2px!important} .w.sharp .tabs .bd{border-radius:3px!important}
  .w.light{box-shadow:0 8px 28px rgba(0,0,0,.35)} .w.light .tile,.w.light .note,.w.light .stat,.w.light .trainline{background:rgba(255,255,255,.45)}
  .ni{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;flex:none;background:currentColor;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}.ni.nc{background:var(--m) center/contain no-repeat;-webkit-mask:none;mask:none}
  .ib:focus-visible,.tabs button:focus-visible,.seg button:focus-visible,.row-btns button:focus-visible,a:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .ib .ni{width:16px;height:16px;vertical-align:-3px} .tabs button .ni{width:19px;height:19px} .l .ni{width:22px;height:22px;vertical-align:-4px}
  .tile .tl1 .ni{width:14px;height:14px;vertical-align:-2px} .nextup .pi .ni{width:20px;height:20px} .chip .ni{width:14px;height:14px}
  .tile.energy .tl1 .ni:first-child{color:#6fcf5a} .tile.courage .tl1 .ni:first-child{color:#f08a2a} .tile.health .tl1 .ni:first-child{color:#d0473a} .tile.focus .tl1 .ni:first-child{color:#7fb0ff}
  .t .ctx .ni{width:12px;height:12px;vertical-align:-1px}
  .l{position:fixed;left:18px;bottom:18px;width:42px;height:42px;border-radius:50%;background:#2c231b;border:1px solid #d9a441;color:#e3b65c;font-size:19px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)}
  /* phones & tablets: the window becomes a bottom sheet, buttons get finger-sized, nothing needs dragging */
  .w.mob{left:0 !important;right:0 !important;top:auto !important;bottom:0 !important;width:100% !important;max-width:none;border-radius:16px 16px 0 0;border-bottom:0;
    padding-bottom:env(safe-area-inset-bottom);cursor:default;touch-action:pan-y}
  .w.mob:not(.min){height:72vh !important;height:72dvh !important;max-height:none !important}
  .w.mob .t{cursor:default;padding:10px 12px;border-radius:16px 16px 0 0;position:relative}
  .w.mob .t::before{content:'';position:absolute;left:50%;top:4px;width:36px;height:4px;margin-left:-18px;border-radius:2px;background:rgba(255,255,255,.22)}
  .w.mob .ib{width:44px;height:44px;border-radius:10px;font-size:17px}
  .w.mob .tabs{width:52px} .w.mob .tabs button{min-height:46px} .w.mob .grip{display:none}
  .w.mob .b{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
  .w.mob .b button,.w.mob .b a.btn,.w.mob .menu button{min-height:36px} .w.mob .b input,.w.mob .b select{min-height:36px;font-size:16px}
  .l.mob{left:auto;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));width:52px;height:52px;font-size:22px}
  /* v0.34 – one window: labelled section rail, view tabs, settings inside the window */
  .tabs{width:62px;padding:6px 4px;gap:3px}
  .tabs button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 0 6px;border-left:0;border-radius:8px;color:#c4b391;font-size:12px;font-weight:600;line-height:1.2}
  .tabs button .ti{font-size:18px;line-height:1} .tabs button .ti .ni{width:20px;height:20px}
  .tabs button .tl{display:block;font-size:12px}
  .tabs button:hover{color:#f0d08a}
  .tabs button.on{background:#4a3818;color:#f0d08a;box-shadow:inset 3px 0 0 #d9a441}
  .tabs .bd{top:2px;right:4px}
  .sect{font-family:inherit;font-variant:normal;letter-spacing:0;color:inherit;display:flex;align-items:flex-end;gap:2px;padding:6px 10px 0;border-bottom:1px solid #3d3020;min-height:34px;flex-wrap:wrap}
  .sect .sh{padding:0 2px 6px;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#d6aa55;font-size:14px}
  .vt{background:none;border:0;border-bottom:2px solid transparent;color:#c4b391;font:inherit;font-size:12.5px;font-weight:600;padding:5px 8px 6px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
  .vt:hover{color:#f0d08a} .vt.on{color:#f0d08a;border-bottom-color:#d9a441} .vt:focus-visible{outline:2px solid #d9a441;outline-offset:-2px}
  .vt .bd{font-size:12px;line-height:14px;min-width:14px;padding:0 4px;border-radius:7px;background:#c0392b;color:#fff;font-weight:700}
  .vt[data-view="bag"] .bd{background:#4a3a25;color:#e3c17a} .vt[data-view="upgrades"] .bd{background:#b8862b}
  .ib.on{border-color:#d9a441;color:#f0d08a;background:#4a3818}
  .tabs .setb{order:98;margin-top:auto;border-top:1px solid #3d3020;border-radius:0;padding-top:9px} .tabs .lib{order:99;border-radius:0 0 8px 8px} .tabs .lib:hover,.tabs .setb:hover{background:rgba(217,164,65,.08)}
  .w.mob .tabs .lib,.w.mob .tabs .setb{margin-top:0;border-top:0;border-radius:8px;padding-top:7px}
  .w.compact .tabs button{padding:5px 0 4px} .w.compact .sect{padding:4px 8px 0;min-height:30px}
  .set>label{display:block;font-size:12px;font-weight:600;color:#c4b391;margin:10px 0 4px} .set>label:first-child{margin-top:0}
  .set .mh{font-family:Cinzel,Georgia,serif;font-variant:small-caps;color:#e3b65c;font-size:14px;margin:12px 0 4px;border-bottom:1px solid #3d3020}
  .set .mh:first-child{margin-top:0}
  .set .hk{display:flex;align-items:center;gap:6px;font-size:12.5px;margin-top:10px;cursor:pointer}
  .set .tip{font-size:12px;color:#9c8b6c;margin-top:8px} .set .tip a.cr{color:#9c8b6c;text-decoration:underline} .set .tip a.cr:hover{color:#f0d08a}
  .set .mrow button.prim{background:#4a3818;border-color:#d9a441;color:#f0d08a;font-weight:600} .set .mrow button.ghost{background:transparent}
  .secl{display:flex;flex-direction:column;gap:8px} .secl fieldset{border:1px solid #3d3020;border-radius:8px;padding:6px 10px 8px;margin:0}
  .secl legend{font-size:12.5px;font-weight:600;color:#e3b65c;padding:0 4px} .secl label{display:inline-flex;align-items:center;gap:5px;margin:2px 12px 2px 0;font-size:12.5px;cursor:pointer}
  .mk-sum{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
  .lg-bars{display:flex;align-items:flex-end;gap:4px;height:86px;padding:4px 2px 0;border-bottom:1px solid #3d3020;margin:4px 0 2px}
  .lg-bars i{flex:1;min-height:2px;border-radius:3px 3px 0 0;background:#d9a441;opacity:.85}
  .lg-days{display:flex;gap:4px;padding:0 2px;font-size:12px;color:#9c8b6c} .lg-days span{flex:1;text-align:center}
  /* v0.35 – ✎ Customise mode */
  .ib.ed{font-size:13px} .ib.on{border-color:#d9a441;color:#f0d08a;background:rgba(217,164,65,.16)}
  .ebar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:color-mix(in srgb,#d9a441 14%,#221a14);border-bottom:1px solid #9b7433;font-size:12px;color:#f0d08a}
  .ebar button{background:#d9a441;color:#1c140c;border:0;border-radius:6px;padding:4px 12px;font:inherit;font-weight:650;cursor:pointer}
  .cz h6{margin-top:12px} .cz .zr{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #3a2e20}
  .cz .zr.off>span{opacity:.45} .cz .zr>span{flex:1;min-width:0;font-size:13px;color:#e9dcc4} .cz .zr>span small{display:block;font-size:12px;color:#9c8b6c}
  .cz .zr.sub{padding-left:16px} .cz .zr.sub>span{font-size:12.5px;color:#c9b894}
  .cz .zb{display:flex;gap:4px} .cz .zb button{width:28px;height:28px;padding:0;border:1px solid #5a4629;border-radius:6px;background:#2a2017;color:#e3c17a;cursor:pointer;font:inherit;font-size:13px}
  .cz .zb button:hover:not(:disabled){border-color:#d9a441} .cz .zb button:disabled{opacity:.3;cursor:default} .cz .zb button.eye.off{color:#9c8b6c}
  .cz .gpick{display:flex;flex-direction:column;gap:5px} .cz .gpick button{text-align:left;padding:8px 10px;border:1px solid #5a4629;border-radius:8px;background:#2a2017;color:#e9dcc4;font:inherit;font-size:13px;cursor:pointer}
  .cz .gpick button:hover{border-color:#d9a441} .cz .gpick button.on{border-color:#d9a441;background:#3a2a17;color:#f3d48c;font-weight:700} .cz .gpick button.on::before{content:'● ';color:#d9a441}
  .cz .gin{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0;font-size:12.5px;color:#c9b894} .cz .gin label{display:flex;align-items:center;gap:6px} .cz .gin input{width:110px;padding:5px 7px;border:1px solid #5a4629;border-radius:6px;background:#1d1610;color:#e9dcc4;font:inherit;font-size:13px}
  .cz .gin input[type=text]{width:150px}
  .cz .gplan{margin-top:10px;padding:9px 11px;border:1px solid #6b5230;border-left:3px solid #d9a441;border-radius:8px;background:#231a12}
  .cz .gplan .gt{display:block;font-size:14px;color:#f3d48c;margin-bottom:4px} .cz .gplan .gt small{font-weight:400;color:#c9b894;font-size:12px}
  .cz .gf{font-size:12.5px;color:#e9dcc4;margin:3px 0} .cz .gf.dim{color:#9c8b6c;font-size:12.5px}
  .cz .gs{margin:6px 0 2px;padding-left:20px} .cz .gs li{margin:4px 0;font-size:12.5px;color:#e9dcc4} .cz .gs li small{display:block;color:#9c8b6c;font-size:12.5px}
  .cz .gso.best>span{color:#f3d48c} .cz .gbest{display:inline-block;font-size:12px;text-transform:uppercase;letter-spacing:.04em;padding:0 5px;border-radius:6px;background:#4a6b2a;color:#e8f5d0;margin-right:4px;vertical-align:1px}
  .cz .zt{display:flex;align-items:center;gap:8px;padding:6px 0;font-size:12.5px;color:#e9dcc4} .cz .zt input{width:16px;height:16px;accent-color:#d9a441}
  .cz .mrow{margin-top:10px}
  .hidrow{display:block;width:100%;margin-top:8px;padding:7px;border:1px dashed #4a3a25;border-radius:6px;background:none;color:#9c8b6c;font:inherit;font-size:12px;cursor:pointer;text-align:center} .hidrow:hover{color:#f0d08a;border-color:#9b7433}
  .w.mob .cz .zb button{width:36px;height:36px}
  .zpaste{display:flex;gap:5px;margin-top:6px} .zpaste input{flex:1;min-width:0;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:4px 6px;font:inherit;font-size:12px}
  .zpaste button,.cz .mrow button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:4px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .zmsg{font-size:12px;margin-top:4px;min-height:1em} .zmsg.good{color:#8fd16f} .zmsg.bad{color:#e07560}
  /* v0.42 – Customise tabs, presets, rename, icons, per-card options, rail and badge styles */
  .ztabs{display:flex;gap:3px;margin-bottom:10px} .ztabs button{flex:1;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:5px 0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;min-height:28px}
  .ztabs button.on{background:color-mix(in srgb,#d9a441 24%,#2a2017);border-color:#d9a441;color:#f0d08a} .ztabs button:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .zpre{display:grid;grid-template-columns:repeat(4,1fr);gap:4px} .zpre button{background:#2a2017;border:1px solid #4a3a25;border-radius:7px;color:#e9dcc4;font:inherit;font-size:12px;padding:5px 6px;text-align:left;cursor:pointer}
  .zpre button small{display:block;color:#9c8b6c;font-size:12px} .zpre button.on{border-color:#d9a441;box-shadow:inset 0 0 0 1px #d9a441} .zpre button:hover{border-color:#8a6a2a}
  .cz .zb{position:relative} .cz .zb button.on{border-color:#d9a441;color:#f0d08a;background:rgba(217,164,65,.16)}
  .cz .zr>span small{display:inline;margin-left:6px}
  .zren{width:130px;max-width:100%;background:#120e0a;border:1px solid #d9a441;border-radius:5px;color:#e9dcc4;padding:3px 6px;font:inherit;font-size:12.5px}
  .zicons{display:flex;flex-wrap:wrap;gap:4px;padding:6px 0 8px 4px;border-bottom:1px solid #3a2e20} .zicons button{width:30px;height:30px;padding:0;border:1px solid #4a3a25;border-radius:6px;background:#2a2017;color:#e3c17a;cursor:pointer;font-size:14px}
  .zicons button.on{border-color:#d9a441;background:color-mix(in srgb,#d9a441 24%,#2a2017)} .zicons .ni{width:17px;height:17px}
  .cz .zm{top:30px;right:0;min-width:210px} .cz .zm button{width:auto;height:auto;min-height:34px;border:0;border-radius:0;background:none;color:#e9dcc4;text-align:left;padding:8px 12px;font-size:12.5px;white-space:nowrap}
  .cz .zm button:hover,.cz .zm button:focus-visible{background:#3b2f1c;color:#f0d08a;outline:0}
  .cz h6{display:flex;align-items:baseline;gap:6px} .cz h6 small{margin-left:auto;font-weight:400;font-size:12px;color:#9c8b6c}
  .zopt{margin:2px 0 6px 10px;padding:5px 0 5px 10px;border-left:2px solid #4a3a25;font-size:12px;color:#c9b894;display:flex;flex-direction:column;gap:6px}
  .zopt label{display:flex;align-items:center;gap:8px;flex-wrap:wrap} .zopt .seg{display:inline-flex} .zopt .seg button{flex:none;padding:2px 9px;min-height:24px;font-size:12.5px}
  .zopt input[type=checkbox]{width:15px;height:15px;accent-color:#d9a441}
  .zpins{display:flex;flex-wrap:wrap;gap:4px;align-items:center} .zpins span{margin-right:2px} .zpins button{background:#1d1610;border:1px solid #4a3a25;border-radius:12px;color:#cdb991;font:inherit;font-size:12.5px;padding:2px 8px;cursor:pointer}
  .zpins button.on{border-color:#d9a441;color:#f0d08a;background:rgba(217,164,65,.14)}
  .cz .seg{margin-bottom:2px} .cz .tip{font-size:12px;color:#9c8b6c;margin-top:8px}
  .w.mob .ztabs button,.w.mob .zpre button{min-height:40px} .w.mob .zopt .seg button{min-height:34px} .w.mob .zicons button{width:38px;height:38px}
  .w.rail-icons .tabs button .tl{display:none} .w.rail-icons:not(.mob) .tabs{width:46px}
  .w.rail-names .tabs button .ti{display:none} .w.rail-names .tabs button{padding:10px 0}
  .w.bd-dot .tabs .bd,.w.bd-dot .vt .bd{font-size:0!important;min-width:8px!important;width:8px;height:8px;padding:0!important;line-height:8px!important}
  .w.bd-off .tabs .bd,.w.bd-off .vt .bd{display:none!important}
  /* Now card options */
  .nx-more{margin:6px 0 0;display:flex;flex-direction:column;gap:2px} .nx-more a{display:flex;gap:8px;align-items:center;padding:5px 8px;border:1px solid #3d3020;border-radius:6px;background:rgba(0,0,0,.18);color:#e9dcc4;text-decoration:none;font-size:12.5px}
  .nx-more a:hover{border-color:#8a6a2a} .nx-more>a small{color:#9c8b6c;margin-left:auto;white-space:nowrap}
  .nx-h{display:flex;gap:8px;align-items:center;width:100%;text-align:left;padding:5px 8px;border:1px solid #3d3020;border-radius:6px;background:rgba(0,0,0,.18);color:#e9dcc4;font:inherit;font-size:12.5px;cursor:pointer}
  .nx-h:hover{border-color:#8a6a2a} .nx-h small{color:#9c8b6c;margin-left:auto;white-space:nowrap} .nx-c{color:#9c8b6c;width:10px}
  .nx-it.open .nx-h{border-bottom-left-radius:0;border-bottom-right-radius:0;border-color:#8a6a2a} .nx-body{margin:0;border-top-left-radius:0;border-top-right-radius:0}
.nx-mh{font-size:12px;font-weight:600;color:#c9b894;margin:10px 0 4px} .nx-more{margin-bottom:10px}
  .w.mob .nx-h{min-height:40px}
  .chipline{display:block;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.22);font-size:12.5px;color:#c9b894;margin:8px 0} .chipline a{color:#e9dcc4;text-decoration:none} .chipline a:hover{color:#f0d08a}
  .traincard{margin:8px 0;padding:8px 10px;border:1px solid #3d3020;border-left:3px solid #d9a441;border-radius:8px;background:rgba(0,0,0,.18);display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-decoration:none;color:#e9dcc4}
  .traincard b{grid-column:1/-1;color:#e3b65c;font-size:12.5px} .traincard span{font-size:15px;font-weight:650} .traincard span small{display:block;font-size:12px;font-weight:400;color:#9c8b6c}
  /* v0.42 – the settings preview: a panel beside the window (a strip at the top of Settings on phones) */
  .pvw{position:fixed;width:300px;z-index:2;background:linear-gradient(#2c231b,#221a14);border:1px solid #7a5f36;border-radius:10px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.6);overflow:hidden}
  .pvw .pvhd{display:flex;align-items:center;gap:6px;padding:7px 9px;border-bottom:1px solid #4a3a25;background:rgba(0,0,0,.18)}
  .pvw .pvhd b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:14px}
  .pvk{display:flex;gap:3px} .pvk button{background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:5px;padding:2px 8px;font:inherit;font-size:12px;cursor:pointer;min-height:24px}
  .pvk button.on{background:color-mix(in srgb,#d9a441 24%,#2a2017);border-color:#d9a441;color:#f0d08a;font-weight:600}
  .pvw .pvbd{padding:9px 10px 10px} .pvw .tip{font-size:12px;color:#9c8b6c;margin-top:8px}
  .pvw.light{box-shadow:0 8px 28px rgba(0,0,0,.35)}
  .pvtg{display:flex;justify-content:flex-end;margin:-2px 0 4px} .pvtg button{background:none;border:1px solid #4a3a25;border-radius:12px;color:#6fb0f0;font:inherit;font-size:12.5px;padding:2px 10px;cursor:pointer}
  .pvtg button[aria-pressed=false]{color:#9c8b6c}
  .set .pvhov{outline:2px dashed #6fb0f0;outline-offset:3px;border-radius:6px}
  .pvs{margin:0 0 10px;padding:8px;border:1px solid #3d3020;border-radius:8px;background:rgba(0,0,0,.2)} .pvs .pvwhat{margin-bottom:6px}
  .pvs .pvfold{display:block;margin:6px 0 0 auto;background:none;border:0;color:#9c8b6c;font:inherit;font-size:12.5px;cursor:pointer;min-height:32px}
  /* v0.36 – ⋯ on suggestions, My goals */
  .plw{position:relative;display:flex;align-items:flex-start} .plw>a.pl{flex:1;min-width:0}
  .rx{flex:none;width:26px;height:26px;margin:4px 0 0 2px;padding:0;border:0;border-radius:6px;background:none;color:#9c8b6c;cursor:pointer;font:inherit;font-size:16px;line-height:1;opacity:.55}
  .rx:hover,.rx:focus-visible,.plw:hover .rx,.nextup:hover .rx{opacity:1;color:#f0d08a;background:rgba(217,164,65,.12)}
  .nextup{position:relative} .nextup>.rx{position:absolute;top:6px;right:6px}
  .rxm{position:absolute;right:0;top:30px;z-index:8;display:flex;flex-direction:column;min-width:200px;background:#2e251c;border:1px solid #9b7433;border-radius:8px;box-shadow:0 8px 20px rgba(0,0,0,.6);padding:4px 0}
  .rxm button{background:none;border:0;color:#e9dcc4;text-align:left;padding:8px 12px;font:inherit;font-size:12.5px;cursor:pointer} .rxm button:hover,.rxm button:focus-visible{background:#3b2f1c;color:#f0d08a;outline:0}
  .gz .zr>span{display:flex;align-items:center;gap:8px} .gn{display:inline-block;width:16px;color:#d9a441} .gz .zt{padding:4px 0}
  .w.mob .rx{width:36px;height:36px} .w.mob .rxm button{min-height:40px}
  /* phone: the sections sit in a bar along the bottom of the sheet, in thumb reach */
  .w.mob .main{flex-direction:column-reverse} .w.mob .col{min-height:0}
  .w.mob .tabs{flex-direction:row;width:auto;border-right:0;border-top:1px solid #3d3020;padding:4px 4px calc(4px + env(safe-area-inset-bottom));overflow:visible}
  .w.mob .tabs button{flex:1;width:auto;min-height:50px;box-shadow:none} .w.mob .tabs button.on{box-shadow:inset 0 3px 0 #d9a441}
  .w.mob{padding-bottom:0} .w.mob .vt{min-height:40px}
  /* v0.64: at most five buttons along the bottom (UI review: two rows of nine took a quarter of the sheet). The first four
   * sections in the player's order stay; the rest, Library and Settings open from More. */
  .tabs .moreb{display:none} .w.mob .tabs .moreb{display:flex;order:100} .w.mob .tabs .ovf,.w.mob .tabs .setb,.w.mob .tabs .lib{display:none !important}
  .w.mob .tabs button{flex:1 1 0;min-height:56px}
  .moremenu{display:none} .w.mob .moremenu:not([hidden]){display:flex;flex-direction:column;gap:2px;position:absolute;right:8px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:5;min-width:210px;padding:6px;border:1px solid #5e4a2c;border-radius:12px;background:#1d1712;box-shadow:0 10px 30px rgba(0,0,0,.55)}
  .moremenu button{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 12px;border:0;border-radius:8px;background:none;color:#e9dcc4;font:inherit;font-size:14px;text-align:left;cursor:pointer}
  .moremenu button:hover,.moremenu button.on{background:#4a3818;color:#f0d08a} .moremenu button:focus-visible{outline:2px solid #d9a441;outline-offset:-2px}
  .moremenu .ti .ni{width:20px;height:20px} .moremenu .bd{margin-left:auto;font-size:11px;line-height:16px;min-width:16px;padding:0 5px;border-radius:8px;background:#c0392b;color:#fff;font-weight:700;text-align:center}
  /* v0.61, above a view: "For this page", what the view is for (first 3 opens), ⤢ Larger */
  .here{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;padding:5px 8px;border:1px solid #5a4526;border-radius:8px;background:rgba(217,164,65,.08);font-size:12.5px}
  .here span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .here button{flex:none;background:#3a2c18;border:1px solid #6b5430;color:#e8c77a;border-radius:6px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}
  .w.mob .here button{min-height:36px}
  .vwhat{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 0 8px;color:#a8977a;font-size:12px}
  .ib.rf.busy{animation:ntspin 1s linear infinite;pointer-events:none} @keyframes ntspin{to{transform:rotate(360deg)}}
  /* item grades in their own colour (S orange, A purple, B yellow, C white) and the legend under Keep or sell */
  .grd{display:inline-block;min-width:16px;margin-left:5px;padding:0 4px;border:1px solid;border-radius:5px;font-size:12px;font-weight:700;line-height:15px;text-align:center;background:rgba(0,0,0,.25)}
  .grx{margin-top:8px;border:1px solid #3d3020;border-radius:8px;padding:6px 9px} .grx summary{cursor:pointer;font-weight:600;font-size:12.5px;color:#d9a441;list-style:none}
  .grx summary::before{content:'▸ ';color:#a8977a} .grx[open] summary::before{content:'▾ '} .grx summary::-webkit-details-marker{display:none} .grx[open] .grl{margin-top:8px}
  .grl{display:flex;flex-direction:column;gap:6px;margin:2px 0 4px} .grl-r{display:flex;gap:8px;align-items:flex-start} .grl-r .grd{margin:1px 0 0;flex:none}
  .grl-r span{display:flex;flex-direction:column;min-width:0} .grl-r b{font-size:12.5px} .grl-r small{color:#a8977a;font-size:12px;line-height:1.35}
  .grl-f{color:#a8977a;font-size:12px;margin-top:2px} .grl-f a{color:#d9a441}
  .vlg{flex:none;color:#d9a441;text-decoration:none;font-size:12px} .vlg:hover{text-decoration:underline}
  .empty.go{font-style:normal;text-align:center;padding:18px 12px;display:flex;flex-direction:column;align-items:center;gap:10px;color:#c9b894;line-height:1.5}
  .empty.go .eg{background:linear-gradient(#c8963e,#a77a2c);border:1px solid #e0b45a;color:#1d1712;font-weight:600;border-radius:8px;padding:7px 14px;text-decoration:none;font-size:13px} .empty.go .eg:focus-visible{outline:2px solid #f0d08a;outline-offset:2px}
  @media (prefers-reduced-motion: reduce){.w,.w *,.l{transition:none !important;animation:none !important;scroll-behavior:auto !important}}
  `;
  const { THEMES, themed } = self.NT.THEME;
  const themeVars = () => self.NT.THEME.themeVars(ui);
  const saveUi = () => save(KEYS.ui, ui);
  // phone or small tablet (touch screen, or a narrow window): bottom sheet instead of a draggable window
  const isMobile = () => { try { return matchMedia('(max-width: 640px)').matches || (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 820); } catch (e) { return false; } };
  let lastHtml = '';
  function buildUi() {
    const host = document.createElement('div');
    host.id = 'nulltools-host';
    Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: '0', height: '0', zIndex: '2147482999' });
    document.body.appendChild(host);
    C.root = host.attachShadow({ mode: 'open' });
    try { const s = new CSSStyleSheet(); s.replaceSync(themed(CSS + (self.NT.preview?.CSS || ''))); C.root.adoptedStyleSheets = [s]; }
    catch (e) { const st = document.createElement('style'); st.textContent = themed(CSS + (self.NT.preview?.CSS || '')); C.root.appendChild(st); }

    C.win = document.createElement('div');
    C.win.className = 'w';
    C.win.innerHTML = `<div class="t" title="Drag to move · double-click to minimise"><b>NullTools</b><span class="ctx"></span>
        <button class="ib rf" data-a="refresh" title="Refresh: read your inventory, market prices, shops and training again" aria-label="Refresh prices and inventory">⟳</button>
        <button class="ib pin" data-a="pin" aria-pressed="false" aria-label="Pin the window to the side of the page"><svg class="sv" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 4 4H6l4-4zM12 14v6"/></svg></button>
        <button class="ib ed" data-a="edit" title="Customise: move or hide sections and cards" aria-label="Customise" aria-pressed="false"><svg class="sv" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg></button>
        <button class="ib" data-a="min" title="Minimise (Alt+N hides the window)" aria-label="Minimise">–</button><button class="ib" data-a="close" title="Close – reopen with the round NullTools button or Alt+N" aria-label="Close">×</button></div>
      <div class="main"><nav class="tabs" aria-label="Sections">${secs().filter((s) => s[0] !== 'settings').map(([k, i, l]) => `<button data-sec="${k}" aria-label="${l}" title="${esc(SEC_TITLE[k] || l)}"><span class="ti">${i}</span><span class="tl">${l}</span><span class="bd"></span></button>`).join('')}<button type="button" class="setb" data-a="settings" aria-label="Settings" title="Settings: look, window, features, market numbers, backup"><span class="ti">⚙</span><span class="tl">Settings</span></button><button type="button" class="lib" data-a="lib" aria-label="Open the Library" title="Library: items, recipes, tools, market prices"><span class="ti">📚</span><span class="tl">Library</span></button><button type="button" class="moreb" data-a="more" aria-label="More sections" aria-expanded="false" aria-haspopup="true" title="More sections, Library and Settings"><span class="ti">⋯</span><span class="tl">More</span><span class="bd"></span></button></nav><div class="moremenu" role="menu" aria-label="More sections" hidden></div>
        <div class="col"><div class="sect" role="tablist"></div><div class="ebar" style="display:none"><span>Customising. Changes save as you go.</span><button type="button" data-a="done">Done</button></div><div class="b"></div></div></div>
      <div class="grip" title="Drag to resize"></div>`;
    C.root.appendChild(C.win); hints();
    // a layout saved by an older version (sections Now · Goals · Items · Log, the Plan view) moves over once
    if (ui.layoutV !== 2) { LAY.migrate(ui); saveUi(); }
    if (ui.startOn === 'now') ui.tab = 'meters'; else if (ui.startOn && ui.startOn !== 'last' && viewOf(ui.startOn)) ui.tab = ui.startOn;
    // Icons8 icons instead of emoji / text glyphs
    const I = self.NT.ICONS;
    if (I) {
      I.iconize(C.win.querySelector('.tabs'));
      const setI = (sel, name) => { const b = C.win.querySelector(sel); if (b) b.innerHTML = I.span(name); };
      const sbi = C.win.querySelector('[data-a="settings"] .ti'); if (sbi) sbi.innerHTML = I.span('settings'); const lb = C.win.querySelector('[data-a="lib"] .ti'); if (lb) lb.innerHTML = I.span('recipes'); const mbi = C.win.querySelector('[data-a="more"] .ti'); if (mbi) mbi.innerHTML = I.span('more'); setI('[data-a="min"]', 'minimize'); setI('[data-a="close"]', 'close');
    }
    C.body = C.win.querySelector('.b');

    C.launcher = document.createElement('button');
    C.launcher.className = 'l'; C.launcher.title = 'Open NullTools (Alt+N)'; C.launcher.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('planner') : '🧰';
    C.launcher.addEventListener('click', () => { ui.closed = false; saveUi(); applyVis(); redraw(true); });
    C.root.appendChild(C.launcher);

    // v0.50: one Settings, at the bottom of the rail next to the Library. It opens the one settings page
    // (look, window, features, market numbers, backup) over the game, the same page the Library's Settings opens.
    C.win.querySelector('[data-a="settings"]').addEventListener('click', () => msg({ type: 'options' }));
    if (viewOf(ui.tab)?.sec === 'settings') { ui.tab = ui.back && viewOf(ui.back)?.sec !== 'settings' ? ui.back : 'meters'; saveUi(); }
    // ✎ Customise: the move / hide buttons only show while this is on
    const setEdit = (on) => { C.edit = on; const b = C.win.querySelector('[data-a="edit"]'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); redraw(true); };
    C.win.querySelector('[data-a="edit"]').addEventListener('click', () => setEdit(!C.edit));
    C.win.querySelector('[data-a="done"]').addEventListener('click', () => setEdit(false));
    C.setEdit = setEdit;
    handleDbl();
    // resize from the bottom-right corner
    let rs = null;
    C.win.querySelector('.grip').addEventListener('mousedown', (e) => { const r = C.win.getBoundingClientRect(); rs = { x: e.clientX, y: e.clientY, w: r.width / ui.scale, h: r.height / ui.scale }; e.preventDefault(); e.stopPropagation(); });
    document.addEventListener('mousemove', (e) => { if (!rs) return; ui.w = Math.round(Math.min(900, Math.max(340, rs.w + (e.clientX - rs.x) / ui.scale))); ui.h = Math.round(Math.min(innerHeight / ui.scale - 10, Math.max(220, rs.h + (e.clientY - rs.y) / ui.scale))); applyLook(); });
    document.addEventListener('mouseup', () => { if (rs) { rs = null; saveUi(); } });
    // Alt+N shows / hides the window (not while typing)
    document.addEventListener('keydown', (e) => {
      if (!ui.hotkey || !e.altKey || e.ctrlKey || e.metaKey || (e.key || '').toLowerCase() !== 'n') return;
      if (/input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
      e.preventDefault(); ui.closed = !ui.closed; if (!ui.closed) ui.min = false; saveUi(); applyVis(); redraw(true);
    });
    // v0.61: one press reads everything again (the same reads as the Library's Sync now); the window redraws as the data lands
    C.win.querySelector('[data-a="refresh"]').addEventListener('click', async (e) => {
      const b = e.currentTarget; if (b.classList.contains('busy')) return;
      b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); b.title = 'Refreshing…';
      try { await Promise.all([msg({ type: 'refresh' }), msg({ type: 'syncPrices' }), msg({ type: 'syncShops' })]); } finally {
        b.classList.remove('busy'); b.removeAttribute('aria-busy'); b.title = 'Refresh: read your inventory, market prices, shops and training again';
        C.planCache = null; redraw(true); b.textContent = '✓'; setTimeout(() => { b.textContent = '⟳'; }, 2000);
      }
    });
    // 📌 pins the window to the side of the page and moves the game over, so the window never covers it
    C.win.querySelector('[data-a="pin"]').addEventListener('click', () => {
      if (ui.dock === 'free') { ui.dock = ui.dockSide === 'left' ? 'left' : 'right'; ui.min = false; } else { ui.dockSide = ui.dock; ui.dock = 'free'; }
      saveUi(); applyVis(); redraw(true);
    });
    C.win.querySelector('[data-a="min"]').addEventListener('click', () => { ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    C.win.querySelector('[data-a="close"]').addEventListener('click', () => { ui.closed = true; saveUi(); applyVis(); });
    C.win.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => { goView(ui.subs[b.dataset.sec] || firstView(b.dataset.sec)); }));
    C.win.querySelector('[data-a="lib"]').addEventListener('click', () => msg({ type: 'tierlist' }));
    // phone: More opens the sections that don't fit in the bottom bar, then Library and Settings (v0.64)
    const moreB = C.win.querySelector('[data-a="more"]'), moreM = C.win.querySelector('.moremenu');
    const closeMore = () => { moreM.hidden = true; moreB.setAttribute('aria-expanded', 'false'); };
    moreB.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!moreM.hidden) { closeMore(); return; }
      const cur = secOf(ui.tab)[0];
      const items = [...C.win.querySelectorAll('.tabs .ovf[data-sec], .tabs .setb, .tabs .lib')].filter((b) => b.classList.contains('ovf') || !b.dataset.sec);
      moreM.innerHTML = items.map((b) => { const bd = b.querySelector('.bd'); const n = bd && bd.style.display !== 'none' ? bd.textContent : '';
        return `<button type="button" role="menuitem" data-more="${esc(b.dataset.sec || b.dataset.a)}" class="${b.dataset.sec === cur ? 'on' : ''}"><span class="ti">${b.querySelector('.ti').innerHTML}</span><span>${esc(b.querySelector('.tl').textContent)}</span>${n ? `<span class="bd">${esc(n)}</span>` : ''}</button>`; }).join('');
      moreM.hidden = false; moreB.setAttribute('aria-expanded', 'true'); moreM.querySelector('button')?.focus();
    });
    moreM.addEventListener('click', (e) => { const b = e.target.closest('[data-more]'); if (!b) return; closeMore();
      const k = b.dataset.more; C.win.querySelector(k === 'settings' || k === 'lib' ? `.tabs [data-a="${k}"]` : `.tabs [data-sec="${k}"]`)?.click(); });
    moreM.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMore(); moreB.focus(); } });
    C.win.addEventListener('click', (e) => { if (!moreM.hidden && !e.target.closest('.moremenu,[data-a="more"]')) closeMore(); });
    C.win.querySelector('.sect').addEventListener('click', (e) => { const v = e.target.closest('[data-view]'); if (v) goView(v.dataset.view); });
    // arrow keys move between the view tabs
    C.win.querySelector('.sect').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const bs = [...C.win.querySelectorAll('.sect [data-view]')]; const i = bs.indexOf(C.root.activeElement); if (i < 0) return;
      const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; goView(n.dataset.view); C.win.querySelector(`.sect [data-view="${n.dataset.view}"]`)?.focus();
    });
    // an item picture that fails to load is swapped for a neutral icon instead of a broken image
    C.win.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList.contains('ic')) { const sp = document.createElement('span'); sp.className = 'ic-x'; sp.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('items') : ''; t.replaceWith(sp); } }, true);

    C.body.addEventListener('click', (e) => {
      if (C.remindClick(e)) return;
      const tl = e.target.closest('a[data-tl]'); if (tl) { e.preventDefault(); msg({ type: 'tierlist', view: tl.dataset.tl }); return; }
      const gt = e.target.closest('[data-gotab]'); if (gt) { e.preventDefault(); ui.tab = gt.dataset.gotab; saveUi(); redraw(true); return; }
      const nb = e.target.closest('.nfo-b'); if (nb) { const w = nb.parentElement; const open = !w.classList.contains('open'); C.body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open')); w.classList.toggle('open', open); nb.setAttribute('aria-expanded', open); return; }
      if (!e.target.closest('.nfo-pop')) C.body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open'));
      if (C.edit) { editClick(e); return; }
      const sh = e.target.closest('[data-showhidden]'); if (sh) { e.preventDefault(); C.setEdit(true); return; }
      if (C.body.querySelector('.set')) { settingsInput(e); return; }
      for (const fn of onBody.click) if (fn(e)) return;
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.act === 'tierlist') msg({ type: 'tierlist' });
      else if (t.dataset.act === 'planner') msg({ type: 'tierlist', view: 'planner' });
      else if (t.dataset.act === 'tracked') msg({ type: 'tierlist', view: 'tracked' });
    });
    C.body.addEventListener('keydown', (e) => { C.zKey?.(e); });
    C.body.addEventListener('mouseover', pvHover); C.body.addEventListener('focusin', pvHover);
    C.body.addEventListener('change', (e) => { for (const fn of onBody.change) fn(e); });
    C.body.addEventListener('input', (e) => { if (C.body.querySelector('.set')) { settingsInput(e); return; } for (const fn of onBody.input) fn(e); });

    const handle = C.win.querySelector('.t');
    let drag = null;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || ui.dock !== 'free') return;
      drag = { dx: e.clientX - ui.x, dy: e.clientY - ui.y }; e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const r = C.win.getBoundingClientRect();
      ui.x = Math.min(Math.max(0, e.clientX - drag.dx), Math.max(0, innerWidth - r.width)); ui.y = Math.min(Math.max(0, e.clientY - drag.dy), Math.max(0, innerHeight - 40)); place();
    });
    document.addEventListener('mouseup', () => { if (drag) { drag = null; saveUi(); } });
    window.addEventListener('resize', () => applyLook());
    place(); applyVis();
  }
  function applyLook() {
    if (!C.win) return;
    const tv = themeVars(); C.win.style.cssText = C.win.style.cssText.replace(/--[\w-]+:[^;]+;?/g, '') + ';' + tv; C.launcher.style.cssText = C.launcher.style.cssText.replace(/--[\w-]+:[^;]+;?/g, '') + ';' + tv;
    C.win.classList.toggle('compact', ui.density === 'compact'); C.win.classList.toggle('sharp', ui.corners === 'sharp');
    C.win.classList.toggle('light', self.NT.THEME.LIGHT.has(ui.theme));
    self.NT.ICONS?.setPack(ui.icons, C.win, C.launcher);
    C.win.style.width = ui.w + 'px';
    C.win.style.height = ui.h && !ui.min && ui.dock === 'free' ? ui.h + 'px' : '';
    C.win.style.maxHeight = ui.dock === 'free' ? (ui.h ? 'none' : '78vh') : '';
    C.win.style.zoom = ui.scale;
    C.win.style.opacity = ui.opacity;
    const mob = isMobile();
    C.win.classList.toggle('mob', mob); C.launcher.classList.toggle('mob', mob);
    if (mob) { C.win.style.width = ''; C.win.style.height = ''; C.win.style.maxHeight = ''; C.win.style.opacity = 1; C.win.style.zoom = Math.min(ui.scale, 1.12); C.win.classList.remove('dock', 'dockl', 'dockr'); }
    else { C.win.classList.toggle('dock', ui.dock !== 'free'); C.win.classList.toggle('dockl', ui.dock === 'left'); C.win.classList.toggle('dockr', ui.dock === 'right'); }
    const pin = C.win.querySelector('[data-a="pin"]');
    if (pin) { const on = ui.dock !== 'free'; pin.classList.toggle('on', on); pin.setAttribute('aria-pressed', on);
      pin.title = on ? 'Unpin: let the window float over the page again' : 'Pin to the side: the window sits at the edge of the page and the game moves over, so nothing is covered';
      pin.setAttribute('aria-label', on ? 'Unpin the window' : 'Pin the window to the side of the page'); }
    place();
  }
  function handleDbl() {
    C.win.querySelector('.t').addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    C.win.querySelector('.t').addEventListener('click', (e) => { if (!isMobile() || e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });   // phone: tap the title bar to fold / unfold the sheet
  }
  function place() {
    if (!C.win) return;
    if (pvEl) queueMicrotask(drawPreview);
    reserveSide();
    if (C.win.classList.contains('mob')) { for (const k of ['top', 'left', 'right', 'bottom', 'height']) C.win.style[k] = ''; return; }
    if (ui.dock !== 'free') {
      // clientWidth leaves out the page's scrollbar, so a window docked right never covers it
      const vw = document.documentElement.clientWidth || innerWidth;
      C.win.style.top = '0px'; C.win.style.height = ui.min ? '' : (innerHeight / ui.scale) + 'px';
      C.win.style.right = ''; C.win.style.left = ui.dock === 'left' ? '0px' : Math.max(0, (vw / ui.scale) - ui.w) + 'px';
      return;
    }
    C.win.style.right = '';
    // keep it on screen, but only clamp where it is drawn: the saved position survives a briefly small browser window
    const r = C.win.getBoundingClientRect();
    if (!innerWidth || !innerHeight || !r.width) return;
    const x = Math.min(Math.max(0, ui.x), Math.max(0, innerWidth - r.width));
    const y = Math.min(Math.max(0, ui.y), Math.max(0, innerHeight - 40));
    C.win.style.left = (x / ui.scale) + 'px'; C.win.style.top = (y / ui.scale) + 'px';
    // never let the bottom (and the resize corner) run off the screen: a saved height, the Tall preset, a bigger text
    // size or a smaller browser window all shrink the window to what fits below its top instead
    if (ui.min) return;
    const avail = Math.max(160, (innerHeight - y - 8) / ui.scale);
    C.win.style.maxHeight = Math.round(ui.h ? avail : Math.min(avail, innerHeight * 0.78 / ui.scale)) + 'px';
    if (ui.h) C.win.style.height = Math.round(Math.min(ui.h, avail)) + 'px';
  }
  /* Docked (or 📌 pinned): the page gets a margin as wide as the window on that side, so the game lays itself out in the
   * space that is left and the window never covers it. On a wide screen the game only moves over into its empty edge;
   * on a narrow one it gets narrower. Minimised, closed or on a phone, the page gets all its width back. */
  function reserveSide() {
    const on = C.win && !ui.closed && !ui.min && ui.dock !== 'free' && !C.win.classList.contains('mob');
    let st = document.getElementById('nulltools-dock');
    if (!on) { st?.remove(); return; }
    const css = `html{margin-${ui.dock === 'left' ? 'left' : 'right'}:${Math.round(ui.w * ui.scale)}px !important}`;
    if (!st) { st = document.createElement('style'); st.id = 'nulltools-dock'; (document.head || document.documentElement).appendChild(st); }
    if (st.textContent !== css) st.textContent = css;
  }
  /* ⚙ Settings, inside the window: Look, Window and which sections/views are shown. The rest (market numbers,
   * features, backup) stays on the full settings page, one click away. */
  // font buttons show their own typeface
  const fontSeg = (key, list) => `<div class="seg fonts">${list.map((k) => `<button data-set="${key}" data-v="${k}" class="${ui[key] === k ? 'on' : ''}" aria-pressed="${ui[key] === k}" style="font-family:${self.NT.THEME.FONTS[k]}${k === 'cinzel' ? ';font-variant:small-caps' : ''}">${self.NT.THEME.FONT_LABEL[k]}</button>`).join('')}</div>`;
  const LOOK0 = { theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'nullvald' };
  const WIN0 = { x: 20, y: 120, w: 400, h: 0, scale: 1, opacity: 1, dock: 'free' };
  function settingsHtml(view) {
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-v="${v}" class="${String(ui[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(ui[key]) === String(v)}">${l}</button>`).join('')}</div>`;
    const mobile = isMobile();
    let h = '<div class="set">' + previewStrip(mobile);
    if (view === 's_window') {
      h += `${mobile ? '' : `<label>Width</label>${seg('w', [[340, 'S'], [400, 'M'], [460, 'L'], [540, 'XL']])}
      <label>Height</label>${seg('h', [[0, 'Auto'], [420, 'Short'], [620, 'Tall']])}`}
      <label>Text size</label>${seg('scale', mobile ? [[0.9, 'A−'], [1, 'A'], [1.12, 'A+']] : [[0.9, 'A−'], [1, 'A'], [1.12, 'A+'], [1.25, 'A++']])}
      ${mobile ? '' : `<label>Opacity</label>${seg('opacity', [[1, '100%'], [0.92, '90%'], [0.8, '80%'], [0.65, '65%']])}
      <label>Position</label>${seg('dock', [['free', 'Floating'], ['left', '⇤ Dock left'], ['right', 'Dock right ⇥']])}
      <div class="tip">Docked, the window sits beside the game and the game moves over, so nothing is covered. 📌 in the title bar does the same in one press.</div>
      <label class="hk"><input type="checkbox" data-hotkey ${ui.hotkey ? 'checked' : ''}> <b>Alt+N</b> shows / hides the window</label>`}
      <div class="mrow"><button data-reset="window" class="ghost">Reset window</button></div>
      <div class="tip">${mobile ? 'Tip: tap the title bar to fold the sheet, × to close it. The round button brings it back.' : 'Tip: drag the corner ◢ to resize · double-click the title to minimise.'}</div>`;
    } else if (view === 's_sections') {
      const en = enabledViews(true);
      h += `<div class="secl">${secs().filter((s) => s[0] !== 'settings').map(([, i, l, vs]) => `<fieldset><legend>${i} ${l}</legend>${vs.map(([k, vl]) =>
        `<label><input type="checkbox" data-tabshow="${k}" ${ui.hidden.includes(k) ? '' : 'checked'} ${en[k] ? '' : 'disabled title="Turned off under Features in Settings"'}> ${vl}</label>`).join('')}</fieldset>`).join('')}</div>
        <div class="tip">A section with nothing ticked leaves the rail. Features you turned off in All settings stay greyed out.</div>`;
    } else {
      h += `<label>Theme</label><div class="themes">${Object.entries(THEMES).map(([k, th]) => `<button data-set="theme" data-v="${k}" class="th ${ui.theme === k ? 'on' : ''}" aria-pressed="${ui.theme === k}"><span class="sw">${th.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${th.label}</button>`).join('')}</div>
      <label>Accent colour</label><div class="accents">${Object.entries(self.NT.THEME.ACCENTS).map(([k, [l, c]]) => `<button data-set="accent" data-v="${k}" class="ac ${(ui.accent || 'theme') === k ? 'on' : ''}" aria-pressed="${(ui.accent || 'theme') === k}" title="${l}"><i style="background:${c || 'conic-gradient(' + THEMES[ui.theme]?.sw.join(',') + ')'}"></i><span>${l}</span></button>`).join('')}</div>
      <label>Icons</label><div class="packs">${Object.entries(self.NT.ICONS?.PACKS || {}).map(([k, pk]) => `<button data-set="icons" data-v="${k}" class="pk ${ui.icons === k ? 'on' : ''}" aria-pressed="${ui.icons === k}"><span class="pv">${['planner', 'hunt', 'gather', 'gold', 'deeds'].map((n) => self.NT.ICONS.span(n, '', k)).join('')}</span>${esc(pk.label)}</button>`).join('')}</div>
      <label>Heading font</label>${fontSeg('hfont', ['cinzel', 'serif', 'inter', 'system'])}
      <label>Body font</label>${fontSeg('bfont', ['inter', 'system', 'readable', 'serif', 'mono'])}
      <label>Density</label>${seg('density', [['comfort', 'Comfortable'], ['compact', 'Compact']])}
      <label>Corners</label>${seg('corners', [['round', 'Rounded'], ['sharp', 'Sharp']])}
      <div class="mrow"><button data-reset="look" class="ghost">Reset look</button></div>`;
    }
    return h + `<div class="mh" style="margin-top:14px">More</div>
      <div class="mrow"><button data-hubopen>Library</button><button data-opts class="prim">All settings…</button></div>
      <div class="tip">All settings: market numbers, which features run, background sync, backup and restore.</div>
      <div class="tip">NullTools v${esc(chrome.runtime.getManifest().version)} · <a href="https://icons8.com" target="_blank" rel="noopener" class="cr">Icons by Icons8</a></div></div>`;
  }
  /* v0.42 settings preview. Desktop: a panel beside the window, like the happy jump helper. Phone: a strip at the top of Settings. */
  const PVK = [['now', 'Now'], ['items', 'Items'], ['goals', 'Goals']];
  const pvWhat = () => { const w = C.pvHl && self.NT.preview?.LOOK[C.pvHl]; return `<div class="pvwhat" role="status">◎ <span>${w ? esc(w[1]) : 'Point at or tap a setting to see what it changes.'}</span></div>`; };
  function previewStrip(mobile) {
    const P = self.NT.preview; if (!P) return '';
    const on = ui.preview !== false;
    if (!mobile) return `<div class="pvtg"><button type="button" data-pvtoggle aria-pressed="${on}" title="Show a preview beside the window">◧ Preview ${on ? 'on' : 'off'}</button></div>`;
    if (!on) return `<div class="pvtg"><button type="button" data-pvtoggle aria-pressed="false">◧ Preview off</button></div>`;
    const cls = (ui.density === 'compact' ? ' pv-compact' : '') + (ui.corners === 'sharp' ? ' pv-sharp' : '');
    return `<div class="pvs${cls}" ${C.pvHl ? `data-hl="${esc(C.pvHl)}"` : ''}>${pvWhat()}${ui.pvFold ? '' : P.sample(ui.pvKind || 'now')}<button type="button" class="pvfold" data-pvfold aria-expanded="${!ui.pvFold}">Preview ${ui.pvFold ? '▾' : '▴'}</button></div>`;
  }
  let pvEl = null;
  function drawPreview() {
    const P = self.NT.preview;
    const on = P && C.win && !ui.closed && !ui.min && !C.edit && (ui.tab === 's_look' || ui.tab === 's_window') && ui.preview !== false && !isMobile();
    if (!on) { pvEl?.remove(); pvEl = null; return; }
    if (!pvEl) {
      pvEl = document.createElement('div'); pvEl.setAttribute('role', 'complementary'); pvEl.setAttribute('aria-label', 'Settings preview'); C.root.appendChild(pvEl);
      pvEl.addEventListener('click', (e) => { const k = e.target.closest('[data-pvk]'); if (k) { ui.pvKind = k.dataset.pvk; saveUi(); drawPreview(); return; } if (e.target.closest('[data-pvoff]')) { ui.preview = false; saveUi(); redraw(true); } });
    }
    // beside the window, where there is room (never on top of it)
    const r = C.win.getBoundingClientRect(), W = 300;
    const x = r.right + W + 12 < innerWidth ? r.right + 10 : r.left - W - 10 >= 4 ? r.left - W - 10 : Math.max(4, innerWidth - W - 4);
    const css = themeVars() + `;left:${Math.round(x)}px;top:${Math.round(Math.max(8, Math.min(r.top, innerHeight - 380)))}px`;
    if (pvEl.dataset.css !== css) { pvEl.style.cssText = css; pvEl.dataset.css = css; }
    pvEl.className = 'pvw' + (ui.density === 'compact' ? ' pv-compact' : '') + (ui.corners === 'sharp' ? ' pv-sharp' : '') + (self.NT.THEME.LIGHT.has(ui.theme) ? ' light' : '');
    if (C.pvHl) pvEl.dataset.hl = C.pvHl; else delete pvEl.dataset.hl;
    const kind = ui.pvKind || 'now';
    const html = `<div class="pvhd"><b>Preview</b><span class="pvk" role="group" aria-label="Preview of">${PVK.map(([k, l]) => `<button type="button" data-pvk="${k}" class="${k === kind ? 'on' : ''}" aria-pressed="${k === kind}">${l}</button>`).join('')}</span><button type="button" class="ib" data-pvoff aria-label="Hide the preview" title="Hide the preview (◧ in Settings brings it back)">×</button></div>
      <div class="pvbd">${pvWhat()}${P.sample(kind)}<div class="tip">The window changes too, as you pick. Every pick is saved at once; Reset look undoes it.</div></div>`;
    if (pvEl.dataset.h !== html) { pvEl.innerHTML = html; pvEl.dataset.h = html; self.NT.ICONS?.iconize(pvEl); }
  }
  C.drawPreview = drawPreview;
  // pointing at (or focusing) a setting marks it and the parts of the preview it changes
  function pvHover(e) {
    if (!C.body.querySelector('.set')) return;
    const sb = e.target.closest?.('[data-set]'); if (!sb) return;
    const k = sb.dataset.set; const grp = sb.parentElement;
    C.body.querySelectorAll('.pvhov').forEach((x) => x !== grp && x.classList.remove('pvhov')); grp.classList.add('pvhov');
    if (C.pvHl === k) return; C.pvHl = k;
    if (pvEl) drawPreview();
    const st = C.body.querySelector('.pvs'); if (st) { st.dataset.hl = k; st.querySelector('.pvwhat').outerHTML = pvWhat(); }
  }
  function settingsInput(e) {
    const t = e.target;
    if (e.type === 'input' && !t.matches('input[type=checkbox]')) return;
    const sb = t.closest?.('[data-set]'); if (sb && !t.dataset.set) return settingsInput({ type: e.type, target: sb });
    if (t.dataset.set) { const v = t.dataset.v; ui[t.dataset.set] = isNaN(+v) ? v : +v; C.pvHl = t.dataset.set; }
    else if (t.hasAttribute?.('data-pvtoggle')) { ui.preview = ui.preview === false; }
    else if (t.hasAttribute?.('data-pvfold')) { ui.pvFold = !ui.pvFold; }
    else if (t.dataset.tabshow) { if (e.type !== 'input') return; const k = t.dataset.tabshow; ui.hidden = t.checked ? ui.hidden.filter((x) => x !== k) : [...new Set([...ui.hidden, k])]; }
    else if (t.hasAttribute?.('data-hotkey')) { if (e.type !== 'input') return; ui.hotkey = t.checked; }
    else if (t.dataset.reset === 'window') Object.assign(ui, WIN0);
    else if (t.dataset.reset === 'look') Object.assign(ui, LOOK0);
    else if (t.hasAttribute?.('data-opts')) { msg({ type: 'options' }); return; }
    else if (t.hasAttribute?.('data-hubopen')) { msg({ type: 'tierlist' }); return; }
    else return;
    saveUi(); applyLook(); redraw(true);
  }
  /* which views are on: a feature turned off in All settings, or a view unticked under Settings → Sections, is hidden */
  function enabledViews(featuresOnly) {
    const m = C.cfg.mods;
    const pl = m.planner !== false;
    const en = { meters: m.meters || m.focus, kits: pl || m.bag !== false, gains: pl, programme: pl, savefor: pl, gather: pl, upgrades: pl, monsters: pl, mygoals: pl,
      missions: m.missions !== false, deeds: m.deeds !== false, bag: m.bag !== false, items: m.items !== false, track: m.track !== false,
      market: C.cfg.market !== false, prices: C.cfg.market !== false, loot: !!m.loot, stats: !!m.loot, s_look: true, s_window: true, s_sections: true };
    if (!featuresOnly) for (const k of ui.hidden || []) if (!k.startsWith('s_')) en[k] = false;
    if (!featuresOnly) for (const sk of ui.hiddenSec || []) if (sk !== 'now') for (const [k] of secs().find((x) => x[0] === sk)?.[3] || []) en[k] = false;
    return en;
  }
  const firstView = (sec) => { const en = enabledViews(); const s = secs().find((x) => x[0] === sec); return (s[3].find(([k]) => en[k]) || s[3][0] || ['meters'])[0]; };
  function goView(k) { if (C.edit) { C.edit = false; const eb = C.win.querySelector('[data-a="edit"]'); eb.classList.remove('on'); eb.setAttribute('aria-pressed', false); }   // switching views ends ✎ Customise, so the tabs always work
    ui.tab = k; const v = viewOf(k); if (v) ui.subs[v.sec] = k; saveUi(); redraw(true); }
  function applyVis() {
    C.win.style.display = ui.closed ? 'none' : '';
    C.launcher.style.display = ui.closed ? '' : 'none';
    C.win.classList.toggle('min', ui.min);
    applyLook(); reserveSide();
    if (!self.NT.ICONS) C.win.querySelector('[data-a="min"]').textContent = ui.min ? '+' : '–';
  }
  /* title-bar context, tab badges and the one-line status shown when minimised */
  let chromeAt = 0;
  function updateChrome() {
    if (Date.now() - chromeAt < 2000) return; chromeAt = Date.now();
    const s = C.snap || load(KEYS.snap); if (!s) return;
    const bar = (k) => { const b = s.bars?.[k]; if (!b) return null; const p = projectBar(b); return { cur: p.cur, max: b.max }; };
    const e = bar('energy'), c = bar('courage'), hp = bar('health');
    const g = load(KEYS.gold)?.g;
    const ctx = C.win.querySelector('.ctx');
    const full = (x) => x && x.cur >= x.max ? ' full' : '';
    ctx.dataset.x = 1; ctx.innerHTML = ui.min
      ? `${e ? `<span class="c e${full(e)}" title="Energy">⚡${e.cur}</span>` : ''}${c ? `<span class="c co${full(c)}" title="Courage">🔥${c.cur}</span>` : ''}${hp ? `<span class="c h" title="Health">❤${hp.cur}</span>` : ''}`
      : `${s.level ? `Lv ${s.level}` : ''}${g != null ? ` · ${NT.fmtGold(g)}` : ''}`;
    self.NT.ICONS?.iconize(ctx);
    const badge = {};
    try {
      const L = self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) badge.missions = L.ready;
      const t = now();
      if (C.cfg.mods.planner !== false) { const n = C.upgradeCount?.(); if (n) badge.upgrades = n; }
      if (C.bag && C.bag.slots) badge.bag = `${C.bag.used}/${C.bag.slots}`;
    } catch (x) { /* badges are optional */ }
    const setB = (el, v) => { if (!el) return; el.textContent = v ?? ''; el.style.display = v != null && v !== 0 ? '' : 'none'; };
    C.win.querySelectorAll('.sect [data-b]').forEach((el) => setB(el, badge[el.dataset.b]));
    // a section's badge adds up the counts of its views (Goals: missions ready to hand in; Items: upgrades you can afford)
    C.win.querySelectorAll('[data-sec]').forEach((b) => { const s = secs().find((x) => x[0] === b.dataset.sec);
      const n = s[3].reduce((a, [k]) => a + (typeof badge[k] === 'number' ? badge[k] : 0), 0); setB(b.querySelector('.bd'), n || null); });
    let mo = 0; C.win.querySelectorAll('.tabs .ovf[data-sec] .bd').forEach((el) => { if (el.style.display !== 'none') mo += +el.textContent || 0; });
    setB(C.win.querySelector('[data-a="more"] .bd'), mo || null);
  }
  /* ✎ Customise: order and visibility of sections, their views and the cards on Now. Moving uses ↑ ↓ buttons (works with taps and
   * keys, WCAG 2.5.7); nothing reorders itself. */
  function secOrder() { const o = (ui.secOrder || []).filter((k) => SEC0.includes(k)); for (const k of SEC0) if (!o.includes(k)) o.push(k); return o; }
  function nowOrder() { const ks = NOW_CARDS.map(([k]) => k); const o = (ui.nowOrder || []).filter((k) => ks.includes(k)); for (const k of ks) if (!o.includes(k)) o.push(k); return o; }
  /* ✎ Customise (v0.42): four tabs so it never becomes one long list. Layout = sections and views (move, hide, rename, icon,
   * open on a view) and starter layouts; Now = the cards on Now and each card's own options;
   * Window = rail style, badges, where NullTools opens, item tags; Share = the layout code. */
  const NOW_OPT0 = { next: { n: 3, why: true }, shortcuts: { n: 6, travel: true, pin: [] }, chips: { size: 'chips' }, train: { size: 'line' } };
  const nowOpt = (k) => Object.assign({}, NOW_OPT0[k], (ui.nowOpt || {})[k] || {});
  C.nowOpt = nowOpt;
  const SEC_ICONS = ['⏱', '🎯', '🎒', '📜', '⚔', '🏋', '⛏', '⚖', '💰', '📈', '🧭', '🏆', '🧪', '🏦', '⭐', '📦', '🛠'];
  const PRESETS = [
    ['all', 'Everything', 'The default', {}],
    ['min', 'Minimal', 'Now + Items', { hiddenSec: ['market', 'hunt', 'gather', 'goals'], nowHidden: ['bars', 'train'] }],
    ['hunt', 'Hunter', 'Hunting first', { secOrder: ['now', 'hunt', 'train', 'items', 'goals', 'gather', 'market'], hidden: ['deeds', 'prices'], nowHidden: ['bars'], viewOrder: { hunt: ['monsters', 'stats', 'loot'] } }],
    ['trade', 'Trader', 'Market first', { secOrder: ['now', 'market', 'items', 'gather', 'train', 'hunt', 'goals'], hidden: ['deeds', 'stats'], nowHidden: ['bars', 'train'], viewOrder: { items: ['items', 'bag', 'upgrades', 'track'] } }],
  ];
  function customiseHtml() {
    const tab = C.zTab || 'layout';
    const feat = enabledViews(true); const hidS = ui.hiddenSec || [], hidV = ui.hidden || [], hidN = ui.nowHidden || [];
    const so = secOrder(), no = nowOrder(), S = secs();
    const mv = (kind, k, i, n, sec) => `<button type="button" data-mv="${kind}" data-k="${k}" ${sec ? `data-s="${sec}"` : ''} data-d="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-mv="${kind}" data-k="${k}" ${sec ? `data-s="${sec}"` : ''} data-d="1" aria-label="Move down" ${i === n - 1 ? 'disabled' : ''}>↓</button>`;
    const eye = (kind, k, off, dis, lbl) => `<button type="button" class="eye${off ? ' off' : ''}" data-eye="${kind}" data-k="${k}" aria-pressed="${!off}" aria-label="${off ? 'Show' : 'Hide'} ${esc(lbl)}" ${dis ? 'disabled' : ''}>${off ? '◌' : '👁'}</button>`;
    const segz = (key, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-zset="${key}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
    let h = `<div class="cz"><div class="ztabs" role="tablist">${[['layout', 'Layout'], ['now', 'Now'], ['window', 'Window'], ['share', 'Share']].map(([k, l]) => `<button type="button" role="tab" data-ztab="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>`;
    if (tab === 'layout') {
      h += `<h6>Start from <small>replaces your layout, with Undo</small></h6><div class="zpre">${PRESETS.map(([k, l, d]) => `<button type="button" data-zpre="${k}" class="${(ui.preset || 'all') === k ? 'on' : ''}">${l}<small>${d}</small></button>`).join('')}</div>
        <h6>Sections and views</h6>`;
      so.forEach((sk, i) => {
        const [, ic, l, vs] = S.find((x) => x[0] === sk); const off = sk !== 'now' && hidS.includes(sk);
        const ren = C.zRename === 's:' + sk;
        h += `<div class="zr${off ? ' off' : ''}${ren ? ' ren' : ''}"><span>${ren ? `<input type="text" class="zren" data-zren="s:${sk}" value="${esc(C.zRenVal ?? l)}" maxlength="16" aria-label="Section name">` : `${ic} ${esc(l)}${sk === 'now' ? '<small>always shown</small>' : ''}`}</span><div class="zb">${mv('sec', sk, i, so.length)}${eye('sec', sk, off, sk === 'now', l)}<button type="button" data-zedit="s:${sk}" aria-label="${ren ? 'Done renaming' : 'Rename ' + esc(l) + ' and change its icon'}" class="${ren ? 'on' : ''}">${ren ? '✓' : '✎'}</button></div></div>`;
        if (ren) h += `<div class="zicons" role="group" aria-label="Icon">${SEC_ICONS.map((e) => `<button type="button" data-zicon="${e}" data-k="${sk}" class="${e === ic ? 'on' : ''}" aria-pressed="${e === ic}">${e}</button>`).join('')}</div>`;
        if (off || sk === 'now') return;
        vs.forEach(([vk, vl], j) => {
          const voff = hidV.includes(vk) || !feat[vk]; const vren = C.zRename === 'v:' + vk;
          h += `<div class="zr sub${voff ? ' off' : ''}"><span>${vren ? `<input type="text" class="zren" data-zren="v:${vk}" value="${esc(C.zRenVal ?? vl)}" maxlength="18" aria-label="View name">` : esc(vl)}${ui.startOn === vk ? '<small>opens here</small>' : ''}${feat[vk] ? '' : '<small>Turned off in Settings → Features</small>'}</span>
            <div class="zb">${mv('view', vk, j, vs.length, sk)}${eye('view', vk, voff, !feat[vk], vl)}<button type="button" data-zmenu="${vk}" aria-label="More for ${esc(vl)}" aria-expanded="${C.zMenu === vk}" class="${vren ? 'on' : ''}">${vren ? '✓' : '⋯'}</button>
            ${C.zMenu === vk ? `<div class="rxm zm" role="menu"><button type="button" role="menuitem" data-zedit="v:${vk}">Rename…</button><button type="button" role="menuitem" data-zstart="${vk}">${ui.startOn === vk ? '✓ NullTools opens on this view' : 'Open NullTools on this view'}</button></div>` : ''}</div></div>`;
        });
      });
      h += '<div class="mrow"><button type="button" data-zreset class="ghost">Reset layout</button></div>';
    } else if (tab === 'now') {
      h += '<h6>Cards on Now <small>order, size and what\'s in them</small></h6>';
      no.forEach((k, i) => {
        const l = NOW_CARDS.find((x) => x[0] === k)[1]; const off = hidN.includes(k); const o = nowOpt(k);
        h += `<div class="zr${off ? ' off' : ''}"><span>${esc(l)}</span><div class="zb">${mv('now', k, i, no.length)}${eye('now', k, off, false, l)}</div></div>`;
        if (off) return;
        const sg = (key, opts) => `<span class="seg">${opts.map(([v, lb]) => `<button type="button" data-zopt="${k}.${key}" data-v="${v}" class="${String(o[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(o[key]) === String(v)}">${lb}</button>`).join('')}</span>`;
        const ck = (key, lb) => `<label><input type="checkbox" data-zopt="${k}.${key}" ${o[key] ? 'checked' : ''}> ${lb}</label>`;
        if (k === 'next') h += `<div class="zopt"><label>Show ${sg('n', [[1, '1 suggestion'], [3, '3'], [5, '5']])}</label>${ck('why', 'Explain why (one line)')}</div>`;
        if (k === 'shortcuts') h += `<div class="zopt"><label>Most used ${sg('n', [[3, '3'], [6, '6'], [9, '9'], [0, 'Off']])}</label>${ck('travel', 'Travel buttons')}
          <div class="zpins"><span>Always show:</span>${Object.entries(C.PAGES || {}).map(([pk, [pi, pl]]) => `<button type="button" data-zpin="${esc(pk)}" class="${(o.pin || []).includes(pk) ? 'on' : ''}" aria-pressed="${(o.pin || []).includes(pk)}">${pi} ${esc(pl)}</button>`).join('')}</div></div>`;
        if (k === 'chips') h += `<div class="zopt"><label>Size ${sg('size', [['chips', 'Chips'], ['line', 'One line']])}</label></div>`;
        if (k === 'train') h += `<div class="zopt"><label>Size ${sg('size', [['card', 'Card'], ['line', 'One line']])}</label></div>`;
      });
      h += '<div class="mrow"><button type="button" data-zreset class="ghost">Reset layout</button></div>';
    } else if (tab === 'window') {
      const so2 = ui.startOn && ui.startOn !== 'now' && ui.startOn !== 'last' ? viewOf(ui.startOn) : null;
      h += `<h6>Side rail</h6>${segz('rail', [['both', 'Icons + names'], ['icons', 'Icons only'], ['names', 'Names only']], ui.rail || 'both')}
        <h6>Badges on the rail</h6>${segz('badges', [['num', 'Numbers'], ['dot', 'Dot'], ['off', 'Off']], ui.badges || 'num')}
        <h6>Open NullTools on</h6>${segz('startOn', [['now', 'Now'], ['last', 'Where I left off'], ...(so2 ? [[so2.k, esc(so2.l)]] : [])], ui.startOn || 'last')}
        <h6>Item tags <small>Merchant, List, Keep</small></h6>${segz('tags', [['true', 'Everywhere'], ['nt', 'Only in NullTools'], ['false', 'Off']], ui.tags === false ? 'false' : ui.tags === 'nt' ? 'nt' : 'true')}
        <div class="tip">"Only in NullTools" keeps the game's Inventory and Marketplace pages clean; the window and the Library still show the advice. Prices and the S–C grade always stay.</div>`;
    } else {
      h += `<h6>Share</h6><div class="note" style="margin:0 0 6px">One code holds your layout (order, names, icons, card options) and your goals (what you don't do, ignored suggestions). Send it to your guild, or paste someone's code to try their setup. Your own main goal is kept.</div>
      <div class="mrow"><button type="button" data-zcopy>Copy my code</button></div>
      <div class="zpaste"><input type="text" data-zcode placeholder="Paste a NullTools code" aria-label="NullTools code" spellcheck="false"><button type="button" data-zuse>Use code</button></div>`;
    }
    return h + '<div class="zmsg" role="status"></div></div>';
  }
  /* one shareable code: layout + goals, as text so it can go in a guild chat */
  const LAYOUT_KEYS = ['secOrder', 'nowOrder', 'hiddenSec', 'hidden', 'nowHidden', 'tags', 'secNames', 'secIcons', 'viewNames', 'viewOrder', 'startOn', 'rail', 'badges', 'nowOpt', 'preset', 'layoutV'];
  function shareCode() {
    const l = {}; for (const k of LAYOUT_KEYS) if (ui[k] != null) l[k] = ui[k];
    const g = load(KEYS.goals, {});
    return 'NT1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ l, g: { prio: g.prio || [], skip: g.skip || {}, ignored: g.ignored || [] } }))));
  }
  const zmsg = (txt, bad) => { const m = C.body.querySelector('.zmsg'); if (m) { m.textContent = txt; m.className = 'zmsg' + (bad ? ' bad' : ' good'); } };
  async function shareCopy() {
    const code = shareCode(); const inp = C.body.querySelector('[data-zcode]');
    try { await navigator.clipboard.writeText(code); zmsg('Copied. Paste it anywhere to share.'); }
    catch (e) { if (inp) { inp.value = code; inp.select(); } zmsg('Your browser blocked copying. The code is in the box: select it and copy.'); }
  }
  // a layout from a pasted code (or a preset): only known shapes, short strings
  function sanitizeLayout(l) {
    l = LAY.migrate(JSON.parse(JSON.stringify(l || {})));   // a code from before v0.61 is moved over like a saved layout
    const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 60) : []);
    const one = (v, ok, d) => (ok.includes(v) ? v : d);
    const views = SECTIONS0.flatMap((x) => x[3].map((v) => v[0]));
    const vo = {}; for (const [k, v] of Object.entries(l.viewOrder || {})) if (SEC0.includes(k)) vo[k] = strs(v).filter((x) => views.includes(x));
    const icons = {}; for (const [k, v] of Object.entries(l.secIcons || {})) if (SEC0.includes(k) && SEC_ICONS.includes(v)) icons[k] = v;
    const no = {}; const src = l.nowOpt && typeof l.nowOpt === 'object' ? l.nowOpt : {};
    if (src.next) no.next = { n: one(+src.next.n, [1, 3, 5], 1), why: src.next.why !== false };
    if (src.shortcuts) no.shortcuts = { n: one(+src.shortcuts.n, [0, 3, 6, 9], 6), travel: src.shortcuts.travel !== false, pin: strs(src.shortcuts.pin).filter((x) => C.PAGES?.[x]).slice(0, 12) };
    if (src.chips) no.chips = { size: one(src.chips.size, ['chips', 'line'], 'chips') };
    if (src.train) no.train = { size: one(src.train.size, ['card', 'line'], 'line') };
    return { secOrder: strs(l.secOrder), nowOrder: strs(l.nowOrder), hiddenSec: strs(l.hiddenSec), hidden: strs(l.hidden), nowHidden: strs(l.nowHidden),
      tags: l.tags === false ? false : l.tags === 'nt' ? 'nt' : true, secNames: strMap(l.secNames, 16), secIcons: icons, viewNames: strMap(l.viewNames, 18), viewSec: {}, viewOrder: vo,
      startOn: l.startOn === 'now' || views.includes(l.startOn) ? l.startOn : 'last', rail: one(l.rail, ['both', 'icons', 'names'], 'both'), badges: one(l.badges, ['num', 'dot', 'off'], 'num'),
      nowOpt: no, preset: typeof l.preset === 'string' ? l.preset : null };
  }
  function shareUse() {
    const inp = C.body.querySelector('[data-zcode]'); const raw = (inp?.value || '').trim();
    let d; try { if (!raw.startsWith('NT1.')) throw 0; d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4))))); } catch (e) { zmsg("That isn't a NullTools code. It starts with NT1.", true); return; }
    const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 60) : []);
    const before = { l: {}, g: load(KEYS.goals, {}) }; for (const k of LAYOUT_KEYS) before.l[k] = ui[k];
    Object.assign(ui, sanitizeLayout(d.l || {}));
    const g = d.g || {}; const skip = {}; for (const [k] of self.NT.planner.SKIP) if (g.skip && g.skip[k] === true) skip[k] = true;
    const ng = { ...load(KEYS.goals, {}), prio: strs(g.prio), skip, ignored: (Array.isArray(g.ignored) ? g.ignored : []).filter((x) => x && typeof x.key === 'string').slice(0, 100).map((x) => ({ key: x.key.slice(0, 200), title: String(x.title || x.key).slice(0, 200) })) };
    save(KEYS.goals, ng); saveUi(); redraw(true);
    zUndo = JSON.stringify({ ...before.l }); const gUndo = before.g;
    const u = document.createElement('div'); u.className = 'trk-undo'; u.innerHTML = '<span>Code applied: layout and goals updated.</span><button type="button">Undo</button>';
    u.querySelector('button').addEventListener('click', (ev) => { ev.stopPropagation(); Object.assign(ui, JSON.parse(zUndo)); save(KEYS.goals, gUndo); zUndo = null; saveUi(); redraw(true); });
    C.body.querySelector('.cz')?.prepend(u);
  }
  let zUndo = null;
  const layoutSnap = () => JSON.stringify(Object.fromEntries(LAYOUT_KEYS.map((k) => [k, ui[k] ?? null])));
  function undoBar(text) {
    const snap = zUndo; if (!snap) return;
    const u = document.createElement('div'); u.className = 'trk-undo'; u.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
    u.querySelector('button').addEventListener('click', (ev) => { ev.stopPropagation(); Object.assign(ui, JSON.parse(snap)); zUndo = null; saveUi(); lastHtml = ''; redraw(true); });
    C.body.querySelector('.cz')?.prepend(u);
  }
  function editClick(e) {
    const t = e.target.closest('button,input'); if (!t) { if (C.zMenu) { C.zMenu = null; redraw(true); } return; }
    if (t.dataset.zren != null || t.hasAttribute('data-zcode')) return;   // typing a name or a code
    { const ri = C.zRename && C.body.querySelector('[data-zren]'); if (ri) C.zRenVal = ri.value; }   // keep what was typed through a redraw
    const was = C.zMenu; if (!t.dataset.zmenu && !t.closest('.zm')) C.zMenu = null;
    let undo = null; const before = layoutSnap();
    if (t.dataset.ztab) { C.zTab = t.dataset.ztab; C.zRename = null; }
    else if (t.dataset.mv) {
      if (t.dataset.mv === 'view') {
        const vs = secs().find((x) => x[0] === t.dataset.s)[3].map((v) => v[0]); const i = vs.indexOf(t.dataset.k), j = i + +t.dataset.d; if (i < 0 || j < 0 || j >= vs.length) return;
        [vs[i], vs[j]] = [vs[j], vs[i]]; ui.viewOrder = { ...(ui.viewOrder || {}), [t.dataset.s]: vs };
      } else {
        const key = t.dataset.mv === 'sec' ? 'secOrder' : 'nowOrder'; const o = t.dataset.mv === 'sec' ? secOrder() : nowOrder();
        const i = o.indexOf(t.dataset.k), j = i + +t.dataset.d; if (i < 0 || j < 0 || j >= o.length) return;
        [o[i], o[j]] = [o[j], o[i]]; ui[key] = o;
      }
      ui.preset = null;
    } else if (t.dataset.eye) {
      const key = { sec: 'hiddenSec', view: 'hidden', now: 'nowHidden' }[t.dataset.eye]; const k = t.dataset.k; const cur = ui[key] || [];
      ui[key] = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]; ui.preset = null;
    } else if (t.dataset.zedit) {
      const k = t.dataset.zedit;
      if (C.zRename === k) saveRename(); else { if (C.zRename) saveRename(); C.zRename = k; C.zRenVal = null; }
      saveUi(); lastHtml = ''; redraw(true); C.body.querySelector('[data-zren]')?.select(); return;
    } else if (t.dataset.zicon) { ui.secIcons = { ...(ui.secIcons || {}), [t.dataset.k]: t.dataset.zicon }; }
    else if (t.dataset.zmenu) { C.zRename === 'v:' + t.dataset.zmenu ? (saveRename(), C.zMenu = null) : (C.zMenu = was === t.dataset.zmenu ? null : t.dataset.zmenu); }
    else if (t.dataset.zstart) { ui.startOn = ui.startOn === t.dataset.zstart ? 'last' : t.dataset.zstart; }
    else if (t.dataset.zset) { const v = t.dataset.v; ui[t.dataset.zset] = v === 'true' ? true : v === 'false' ? false : v; }
    else if (t.dataset.zopt) {
      const [card, key] = t.dataset.zopt.split('.'); const o = { ...nowOpt(card) };
      o[key] = t.type === 'checkbox' ? t.checked : isNaN(+t.dataset.v) ? t.dataset.v : +t.dataset.v;
      ui.nowOpt = { ...(ui.nowOpt || {}), [card]: o };
    } else if (t.dataset.zpin) {
      const o = { ...nowOpt('shortcuts') }; const pin = o.pin || []; o.pin = pin.includes(t.dataset.zpin) ? pin.filter((x) => x !== t.dataset.zpin) : [...pin, t.dataset.zpin];
      ui.nowOpt = { ...(ui.nowOpt || {}), shortcuts: o };
    } else if (t.dataset.zpre) {
      const p = PRESETS.find((x) => x[0] === t.dataset.zpre); if (!p) return;
      Object.assign(ui, { secOrder: [], nowOrder: [], hiddenSec: [], hidden: [], nowHidden: [], viewOrder: {}, viewSec: {} }, JSON.parse(JSON.stringify(p[3])), { preset: p[0] });
      undo = `Layout set to ${p[1]}.`;
    }
    else if (t.hasAttribute('data-zcopy')) { shareCopy(); return; }
    else if (t.hasAttribute('data-zuse')) { shareUse(); return; }
    else if (t.hasAttribute('data-zreset')) {
      Object.assign(ui, { secOrder: [], nowOrder: [], hiddenSec: [], hidden: [], nowHidden: [], secNames: {}, secIcons: {}, viewNames: {}, viewSec: {}, viewOrder: {}, nowOpt: {}, preset: null });
      undo = 'Layout reset to the default.';
    } else if (!was) return;
    if (undo) zUndo = before;
    saveUi(); lastHtml = ''; redraw(true);
    // focus stays on the same button after a move, so ↑ ↓ can be pressed again
    if (t.dataset.mv || t.dataset.eye) C.body.querySelector(`[data-${t.dataset.mv ? 'mv' : 'eye'}="${t.dataset.mv || t.dataset.eye}"][data-k="${t.dataset.k}"]${t.dataset.d ? `[data-d="${t.dataset.d}"]` : ''}`)?.focus();
    else if (t.dataset.ztab) C.body.querySelector(`[data-ztab="${t.dataset.ztab}"]`)?.focus();
    if (undo) undoBar(undo);
  }
  // a rename is kept when ✓ is pressed, Enter is hit or another row is opened; an empty name goes back to the default
  function saveRename() {
    const k = C.zRename; C.zRename = null; C.zRenVal = null; if (!k) return;
    const inp = C.body.querySelector(`[data-zren="${k}"]`); if (!inp) return;
    const [kind, key] = [k[0], k.slice(2)]; const store = kind === 's' ? 'secNames' : 'viewNames';
    const def = kind === 's' ? SECTIONS0.find((x) => x[0] === key)?.[2] : SECTIONS0.flatMap((x) => x[3]).find((v) => v[0] === key)?.[1];
    const v = inp.value.trim(); const m = { ...(ui[store] || {}) };
    if (!v || v === def) delete m[key]; else m[key] = v.slice(0, kind === 's' ? 16 : 18);
    ui[store] = m;
  }
  C.zKey = (e) => {
    if (!C.edit) return false;
    if (e.key === 'Enter' && e.target.dataset?.zren) { e.preventDefault(); saveRename(); saveUi(); lastHtml = ''; redraw(true); return true; }
    if (e.key === 'Escape' && (C.zRename || C.zMenu)) { C.zRename = null; C.zRenVal = null; C.zMenu = null; lastHtml = ''; redraw(true); return true; }
    return false;
  };
  /* v0.61, above a view: what it is for (the first 3 times you open it), "⤢ Larger" where the Library has a bigger copy of the
   * same view, and "📍 For this page" when the game page you're on has its own view and that view isn't on screen */
  const LARGER = { track: 'tracked', stats: 'stats', prices: 'market', monsters: 'planner', upgrades: 'tools' };
  function countSeen(k) {
    if (C.seenTab === k) return; C.seenTab = k;
    const s = ui.seenV || (ui.seenV = {}); if ((s[k] || 0) < 3) { s[k] = (s[k] || 0) + 1; saveUi(); }
  }
  /* Every block is its own card with a coloured edge that says what kind it is, and plain explanation text moves
   * into an (i) hint on the card's heading (ansjo, 25 Dec 2026: "windows for everything, info on hover").
   * Done on the rendered DOM, so every view gets it without each renderer knowing. */
  const ACCENT = [[/no known|unknown/i, '#9c8b6c'], [/sell|worth listing|rising|merchant|profit/i, '#7fd06a'], [/keep|save for|saving|priorit|upgrade/i, '#f0b44c'],
    [/later|next|soon|dropping|tracked|price/i, '#7fb0ff'], [/gather|skill|mining|forag|fishing|woodcut|trapping/i, '#5fc9a8'],
    [/train|kit|jump|gain|today|programme|energy|focus|stat/i, '#ff8a5c'], [/fight|monster|hunt|loot|boss|win/i, '#e0675a'], [/mission|deed|goal/i, '#b98cff']];
  const accentFor = (t) => (ACCENT.find(([re]) => re.test(t)) || [0, '#d9a441'])[1];
  function cardify(root) {
    let card = null;
    const start = (h) => { card = document.createElement('div'); card.className = 'card'; card.style.setProperty('--ac', accentFor(h?.textContent || '')); return card; };
    for (const el of [...root.children]) {
      if (el.matches('.here,.vwhat,.card')) { card = null; continue; }
      if (el.matches('section.pls')) { card = null; el.classList.add('card'); el.style.setProperty('--ac', accentFor(el.querySelector('h6')?.textContent)); continue; }
      if (el.tagName === 'DIV' && el.querySelector(':scope > h6, :scope > section.pls')) { card = null; cardify(el); continue; }
      if (el.tagName === 'H6' || !card) el.before(start(el.tagName === 'H6' ? el : null));
      card.appendChild(el);
    }
    // explanation notes (and a loose grey .sub line) go into the card's (i): on its heading, or in its top corner
    root.querySelectorAll('.card .note, .card > div.sub').forEach((n) => {
      if (n.querySelector('a,button,input,select,details,[data-nt-item]') || !n.textContent.trim()) return;   // a note you can act on stays
      const c = n.closest('.card'), h = c.querySelector(':scope > h6, :scope > section > h6');
      const i = document.createElement('i'); i.className = 'ih'; i.tabIndex = 0; i.textContent = 'i';
      const old = (h ? h.querySelector('.ih') : c.querySelector(':scope > .ih-c'));
      if (old) { old.dataset.hint += '\n\n' + n.textContent.trim(); n.remove(); return; }
      i.dataset.hint = n.textContent.trim();
      if (h) (h.querySelector(':scope > span:first-child') || h).appendChild(i); else { i.classList.add('ih-c'); c.prepend(i); }
      n.remove();
    });
  }
  /* One small hint box for anything with data-hint or a title: buttons, badges, the (i)s. Item names (data-nt-item) keep
   * their own item tooltip (shared/itemtip.js). On phones a tap on an (i) opens it and the next tap closes it. */
  function hints() {
    const tip = document.createElement('div'); tip.className = 'hint'; tip.setAttribute('role', 'tooltip'); C.root.appendChild(tip);
    let cur = null, t = 0;
    const show = (el) => {
      tip.textContent = el.dataset.hint; tip.classList.add('on');
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      let y = r.bottom + 6; if (y + h > innerHeight - 6) y = r.top - h - 6;
      tip.style.left = Math.round(Math.max(6, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 6))) + 'px'; tip.style.top = Math.round(Math.max(6, y)) + 'px';
    };
    const hide = () => { clearTimeout(t); cur = null; tip.classList.remove('on'); };
    const find = (e) => {
      const el = e.target.closest?.('[data-hint],[title]');
      if (!el || el.closest('[data-nt-item]')) return null;
      if (el.hasAttribute('title')) { if (el.title) el.dataset.hint = el.title; el.removeAttribute('title'); }   // ours instead of the browser's
      return el.dataset.hint ? el : null;
    };
    C.root.addEventListener('mouseover', (e) => { const el = find(e); if (el === cur) return; hide(); if (el) { cur = el; t = setTimeout(() => show(el), 160); } });
    C.root.addEventListener('focusin', (e) => { const el = find(e); hide(); if (el && el.matches(':focus-visible')) { cur = el; show(el); } });
    C.root.addEventListener('focusout', hide);
    C.root.addEventListener('mousedown', hide, true);
    addEventListener('scroll', hide, true);
    C.root.addEventListener('click', (e) => { const i = e.target.closest('.ih'); if (i) { e.stopPropagation(); cur = i; show(i); } });
  }
  function topHtml(en) {
    const k = ui.tab;
    const pv = LAY.viewForPath(location.pathname), pvv = pv && pv !== k && en[pv] ? viewOf(pv) : null;
    const lg = LARGER[k] ? `<a href="#" class="vlg" data-tl="${LARGER[k]}" title="Open this view larger in the Library">⤢ Larger</a>` : '';
    let h = '';
    if (pvv) h += `<div class="here"><span>📍 For this page: <b>${esc(pvv.l)}</b></span><button type="button" data-gotab="${pv}">Open</button></div>`;
    if (lg) h += `<div class="vwhat"><span></span>${lg}</div>`;   // the view's description is the hover hint on its tab now
    return h;
  }
  function redraw(force) {
    queueMicrotask(drawPreview);
    if (C.win && ui.min && !ui.closed) { chromeAt = 0; updateChrome(); }
    if (!C.win || ui.closed || ui.min) return;
    const en = enabledViews();
    if (!viewOf(ui.tab) || !en[ui.tab]) ui.tab = VIEWS().find((v) => en[v.k])?.k || 'meters';
    const sec = secOf(ui.tab); ui.subs[sec[0]] = ui.tab; countSeen(ui.tab);
    const order = secOrder();
    C.win.classList.toggle('rail-icons', ui.rail === 'icons'); C.win.classList.toggle('rail-names', ui.rail === 'names');
    C.win.classList.toggle('bd-dot', ui.badges === 'dot'); C.win.classList.toggle('bd-off', ui.badges === 'off');
    C.win.querySelectorAll('[data-sec]').forEach((b) => {
      const s = secs().find((x) => x[0] === b.dataset.sec);
      // the player's own name and icon for the section (✎ Customise)
      const lk = s[1] + '|' + s[2];
      if (b.dataset.lk !== lk) { b.dataset.lk = lk; b.setAttribute('aria-label', s[2]); b.querySelector('.tl').textContent = s[2]; const ti = b.querySelector('.ti'); ti.textContent = s[1]; self.NT.ICONS?.iconize(ti); }
      b.style.order = order.indexOf(b.dataset.sec);
      b.style.display = s[3].some(([k]) => en[k]) ? '' : 'none';
      b.classList.toggle('on', b.dataset.sec === sec[0]);
      if (b.dataset.sec === sec[0]) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // phone: the first four shown sections stay in the bottom bar, the rest move under More
    const mob = C.win.classList.contains('mob');
    const shown = order.filter((k) => { const b = C.win.querySelector(`.tabs [data-sec="${k}"]`); return b && b.style.display !== 'none'; });
    // default bar: Now, Goals, Training, Items (what a player checks most); a player who reordered sections gets their first four
    const pick = ui.secOrder?.length ? shown : [...['now', 'goals', 'train', 'items'].filter((k) => shown.includes(k)), ...shown];
    const keep = shown.length > 5 ? [...new Set(pick)].slice(0, 4) : shown;
    C.win.querySelectorAll('.tabs [data-sec]').forEach((b) => b.classList.toggle('ovf', mob && !keep.includes(b.dataset.sec)));
    const moreB = C.win.querySelector('[data-a="more"]');
    if (moreB) moreB.classList.toggle('on', mob && !keep.includes(sec[0]));
    // the tabs above the content: the section's views, or just its name when it has one view
    const vs = sec[3].filter(([k]) => en[k]);
    const sectHtml = vs.length > 1
      ? vs.map(([k, l]) => `<button type="button" class="vt${k === ui.tab ? ' on' : ''}" role="tab" aria-selected="${k === ui.tab}" tabindex="${k === ui.tab ? 0 : -1}" data-view="${k}" data-hint="${esc(LAY.WHAT[k] || '')}">${l}<span class="bd" data-b="${k}" style="display:none"></span></button>`).join('')
      : `<span class="sh">${esc((vs[0] || sec[3][0])[1])}</span>`;
    const sect = C.win.querySelector('.sect');
    if (sect.dataset.h !== sectHtml) { sect.innerHTML = sectHtml; sect.dataset.h = sectHtml; sect.setAttribute('aria-label', sec[2]); chromeAt = 0; }
    updateChrome();
    C.win.querySelector('.ebar').style.display = C.edit ? '' : 'none';
    if (C.edit) { const html = customiseHtml(); if (html !== lastHtml) { C.body.innerHTML = html; lastHtml = html; self.NT.ICONS?.iconize(C.body); } return; }
    if (!force && C.body.querySelector('.rxm')) return;   // a ⋯ menu is open: the 1-second redraw would wipe it
    if (!force && (ui.tab === 'loot' || ui.tab === 'bag' || ui.tab === 'kits' || ui.tab === 'mygoals' || ui.tab === 'gains') && C.root.activeElement) return; // don't interrupt the dropdown / typing
    const render = { mygoals: C.renderGoalsTab, kits: C.renderKitsTab, gains: C.renderGainsTab, programme: C.renderProgrammeTab, savefor: C.renderSaveForTab, gather: C.renderGatherTab,
      upgrades: C.renderUpgradesTab, monsters: C.renderMonstersTab, prices: C.renderPricesTab, track: C.renderTrackTab, bag: C.renderBagTab, meters: C.renderMeters,
      missions: C.renderMissionsTab, items: C.renderItemsTab, deeds: C.renderDeedsTab, loot: C.renderLoot, market: C.renderMarketTab, stats: C.renderStatsTab }[ui.tab];
    const html = render ? topHtml(en) + render() : settingsHtml(ui.tab);
    if (html !== lastHtml || force) {
      const open = $$('details[open] summary a.lnk', C.body).map((a) => a.textContent);
      C.body.innerHTML = html; lastHtml = html; self.NT.ICONS?.iconize(C.body); if (render) cardify(C.body);
      $$('details', C.body).forEach((d) => { if (open.includes(d.querySelector('summary a.lnk')?.textContent)) d.open = true; });
      const sel = C.body.querySelector('select[data-cfg="lootRange"]'); if (sel) sel.value = C.cfg.lootRange;
    }
  }

  Object.assign(C, { applyLook, buildUi, goView, isMobile, nowOrder, redraw, saveUi, themeVars });
})();
