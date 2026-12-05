/* NullTools – the in-page window: its CSS, building it, the ⋯ view menu, the title bar and redraw(). Each tab's content comes from content/tabs. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { KEYS, esc, fmtNum, now, projectBar } = NT;
  const { $$, load, msg, onBody, save, ui } = C;

  const TABS = [['meters', '⏱', 'Overview'], ['planner', '🧭', 'Planner'], ['bag', '🎒', 'Inventory'], ['track', '⭐', 'Tracker'], ['missions', '📋', 'Missions'], ['items', '📦', 'Items'], ['deeds', '🏅', 'Deeds'], ['loot', '📜', 'Loot']];
  const CSS = `
  *{box-sizing:border-box}
  .w{position:fixed;width:300px;max-height:78vh;display:flex;flex-direction:column;background:linear-gradient(#2c231b,#221a14);
    border:1px solid #7a5f36;border-radius:10px;color:#e9dcc4;font:12.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.6);user-select:none}
  .t{display:flex;align-items:center;gap:6px;padding:8px 10px;cursor:move;border-bottom:1px solid #4a3a25;background:rgba(0,0,0,.18);border-radius:10px 10px 0 0}
  .t b{flex:1;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#e3b65c;font-size:15px}
  .ib{background:none;border:1px solid #5a4629;color:#cdb991;border-radius:5px;width:22px;height:22px;padding:0;cursor:pointer;font-size:14px;line-height:18px}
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
  .tbl th{text-align:left;color:#9c8b6c;font-weight:600;font-size:11px;padding:2px 3px}
  .tbl td{padding:4px 3px;border-top:1px dotted #3a2e20;vertical-align:top}
  .tbl tr.salve td{color:#b9a888}
  .sub{font-size:11px;color:#9c8b6c}
  .mini{height:4px;background:#1a140f;border-radius:3px;margin-top:3px;overflow:hidden}
  .mini.big{height:7px;margin:6px 0}
  .mini div{height:100%;background:linear-gradient(90deg,#8a6a2a,#e0b45a)}
  .warnrow td{background:rgba(224,160,58,.08)}
  .kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;border-bottom:1px dotted #3a2e20}
  .kv span{color:#c9b894}
  .note{margin-top:8px;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.25);font-size:12.5px;color:#b9a888}
  .empty{color:#7d6f58;font-style:italic;padding:4px 0}
  .warn{color:#e0a03a}.bad{color:#e07560}.good{color:#8fd16f}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
  .stat{background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:6px;padding:4px 7px}
  .stat i{display:block;font-style:normal;font-size:11px;color:#9c8b6c}
  .stat b{font-size:14px;display:inline-flex;align-items:center}
  details.mon{border-bottom:1px dotted #3a2e20;padding:3px 0}
  details.mon summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer}
  details.mon summary span:last-child{color:#e3c17a;font-size:12.5px}
  details.mon .kv{padding-left:10px;font-size:12.5px}
  .row-btns{display:flex;gap:5px;flex-wrap:wrap}
  button.x{background:none;border:0;color:#9c8b6c;cursor:pointer}
  .row-btns button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 8px;cursor:pointer;font:inherit;font-size:12.5px}
  .row-btns button:disabled{opacity:.5}
  select{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  img.ic{width:16px;height:16px;flex:none;object-fit:contain;image-rendering:pixelated;margin-right:5px}
  img.ic.mon{width:22px;height:22px}
  a.lnk{display:inline-flex;align-items:center;color:#e9dcc4;text-decoration:none}
  a.lnk:hover{color:#f0d08a;text-decoration:underline;text-underline-offset:2px}
  a.wk{text-decoration:none;font-size:11px;opacity:.6} a.wk:hover{opacity:1}
  .loot{display:flex;flex-wrap:wrap;gap:5px}
  .chip{display:inline-flex;align-items:center;gap:3px;background:rgba(0,0,0,.25);border:1px solid #3d3020;border-radius:12px;padding:2px 8px 2px 5px;font-size:12.5px;color:#e9dcc4;text-decoration:none}
  .chip:hover{border-color:#d9a441} .chip b{color:#e3c17a}
  ${self.NT.deeds.DL_CSS.replace(/\n/g, ' ')}
  ${self.NT.missions.MS_CSS.replace(/\n/g, ' ')}
  .ms-head{gap:4px} .ms-rank{min-width:100%} .ms-row{padding:4px 2px} .ms-stat{padding:3px 2px;min-width:0} .ms-stat b{font-size:12.5px} .ms-stat small{font-size:11px} .ms-tips{font-size:11px}
  .dl-row{padding:4px 2px} .dl-ic{width:20px;height:20px}
  a.pl{display:flex;gap:9px;align-items:flex-start;padding:7px 6px;margin:0 -4px;border-radius:8px;border-bottom:1px solid #3d3020;color:#e9dcc4;text-decoration:none}
  a.pl:last-of-type{border-bottom:0}
  .pls h6{display:flex;align-items:baseline;gap:6px} .pls h6 .sub{font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:11px;color:#9c8b6c}
  .plh{display:flex;justify-content:flex-end;margin:-2px 0 4px} .seg.sm button{font-size:11px;padding:2px 8px;flex:none}
  table.mt{width:100%;border-collapse:collapse;font-size:12.5px} table.mt th{font-weight:500;font-size:11px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.mt th:first-child{text-align:left} table.mt td{padding:4px;border-bottom:1px solid #3d3020;text-align:right;font-variant-numeric:tabular-nums;color:#c9b894;white-space:nowrap}
  table.mt td:first-child{text-align:left;white-space:normal} table.mt td a{display:flex;align-items:center;gap:6px;color:#e9dcc4;text-decoration:none} table.mt td a:hover b{color:#f0d08a}
  table.mt td a img.ic{width:22px;height:22px} table.mt td.k{color:#e9dcc4;font-weight:700} table.mt tr.risky td{opacity:.75}
  td.good{color:#8fd16f} td.bad{color:#e07560}
  .bdg{display:inline-block;margin-left:5px;font-size:11px;font-weight:600;padding:0 5px;border-radius:8px;vertical-align:1px;white-space:nowrap}
  .bdg.g{color:var(--cmon);background:color-mix(in srgb,var(--cmon) 14%,transparent)} .bdg.x{color:var(--cupg);background:color-mix(in srgb,var(--cupg) 14%,transparent)}
  .bdg.m{color:var(--cmis);background:color-mix(in srgb,var(--cmis) 14%,transparent)} .bdg.t{color:var(--cdeed);background:color-mix(in srgb,var(--cdeed) 14%,transparent)}
  .mtn{margin:4px 0 6px}
  .tp-st{display:flex;gap:5px;flex-wrap:wrap;margin:2px 0 6px} .tp-st span{font-size:11px;color:#b9a888;background:rgba(0,0,0,.22);border:1px solid #3d3020;border-radius:10px;padding:1px 7px}
  .tp-st b{color:#e9dcc4;font-weight:600}
  .tp-v{border-left:3px solid var(--cc);background:color-mix(in srgb,var(--cc) 9%,transparent);border-radius:0 7px 7px 0;padding:6px 8px;font-size:12.5px;line-height:1.4;color:#e9dcc4;margin-bottom:6px}
  .tp-v b{color:var(--cc)} .tp-v.no{--cc:var(--dim)} .tp-v small{display:block;color:#b9a888;font-size:11px;margin-top:2px}
  table.tpo{width:100%;border-collapse:collapse;font-size:12.5px;margin:2px 0 6px} table.tpo th{font-weight:500;font-size:11px;color:#9c8b6c;text-align:right;padding:2px 4px;border-bottom:1px solid #3d3020}
  table.tpo th:first-child,table.tpo td:first-child,table.tpo th:nth-child(2){text-align:left} table.tpo td{padding:3px 4px;border-bottom:1px solid #3d3020;text-align:right;color:#c9b894;font-variant-numeric:tabular-nums}
  table.tpo tr.best td{color:#e9dcc4;font-weight:600} table.tpo tr.best td:first-child::before{content:"★ ";color:var(--cc)} table.tpo td.sw{font-size:11px;color:#b9a888;font-weight:400;text-align:left;white-space:normal}
  .pls h6{justify-content:space-between;align-items:center} .pls h6>span:first-child{display:flex;align-items:baseline;gap:6px}
  .nfo{position:relative;display:inline-flex;font-family:Inter,system-ui,sans-serif;font-variant:normal}
  .nfo-b{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:transparent;color:#9c8b6c;cursor:pointer}
  .nfo-b .ni{width:16px;height:16px} .nfo-b:hover,.nfo.open .nfo-b{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .nfo-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .nfo-pop{display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:6;width:262px;max-width:calc(100vw - 40px);background:#1e1712;border:1px solid color-mix(in srgb,var(--cc) 45%,#3d3020);border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgba(0,0,0,.55);font-size:12.5px;line-height:1.5;color:#c9b894;text-align:left;font-weight:400;white-space:normal}
  .nfo:hover .nfo-pop,.nfo:focus-within .nfo-pop,.nfo.open .nfo-pop{display:block}
  .nfo-pop{max-height:70vh;overflow:auto} ul.why-s,ul.why-k{list-style:none;margin:4px 0 0;padding:0} ul.why-s li{margin:2px 0} ul.why-s b{color:#e9dcc4}
  ul.why-k li{padding:4px 0;border-top:1px solid #3d3020} ul.why-k li span{display:block;font-size:11px;color:#9c8b6c} ul.why-k li b{color:#e9dcc4;font-weight:600} ul.why-k li small{display:block;font-size:11px;color:#b9a888}
  ul.why-k li.chosen span{color:var(--cc);font-weight:600}
    .nfo-pop>b{display:block;font-size:12.5px;color:#e9dcc4;margin-bottom:4px} .nfo-pop p{margin:6px 0 0} .nfo-pop ol{margin:4px 0 0;padding-left:17px} .nfo-pop li{margin:2px 0} .nfo-pop a{color:#e3c17a}
  .tp-p{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;font-size:12.5px;margin:0 0 6px} .tp-p span{color:#9c8b6c;font-size:11px} .tp-p b{color:#e9dcc4} .tp-p small{flex-basis:100%;color:#b9a888;font-size:11px}
  ul.tpl{list-style:none;margin:4px 0 0;padding:0} ul.tpl li{padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px;color:#e9dcc4} ul.tpl li span{color:#9c8b6c}
  ul.tpl li small{display:block;font-size:11px;color:#b9a888} ul.tpl li.best b::before{content:"★ ";color:var(--cc)}
  details.tpd{margin:2px 0 4px} details.tpd summary{cursor:pointer;font-size:12.5px;color:#c9b894}
  .h6b{display:inline-flex;align-items:center;gap:2px}
  .fold-b{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border:0;border-radius:11px;background:transparent;color:#9c8b6c;cursor:pointer;font-family:Inter,system-ui,sans-serif;font-variant:normal;font-size:11px}
  .fold-b .ni{width:16px;height:16px} .fold-b:hover{color:var(--cc);background:color-mix(in srgb,var(--cc) 14%,transparent)} .fold-b:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .pls.folded h6{margin-bottom:2px} .pls-sum{font-size:12.5px;color:#b9a888;padding:0 0 6px;cursor:pointer;line-height:1.4} .pls-sum b{color:var(--cc)} .pls-sum:hover{color:#e9dcc4}
  .wtrk{display:inline-flex;align-items:center;gap:2px;margin-left:4px;font-size:11px;font-weight:600;color:#f0d08a;vertical-align:1px} .wtrk .ni{width:12px;height:12px}
  details.hj-det{margin:8px 0 2px;border-top:1px solid #3d3020;padding-top:6px} details.hj-det>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;margin-bottom:6px}
  details.hj-det>summary::-webkit-details-marker{display:none} details.hj-det>summary::before{content:"▸";color:var(--cc);font-size:11px} details.hj-det[open]>summary::before{content:"▾"}
  .hj-lbl{font-weight:650;color:#e9dcc4} .hj-s{font-size:11px;color:#b9a888;flex-basis:100%;padding-left:14px} details.hj-det[open] .hj-s{display:none}
  .nfo-pop hr{border:0;border-top:1px solid #3d3020;margin:10px 0}
  .hj-trk{grid-column:1/-1;justify-self:start;display:inline-flex;align-items:center;gap:5px;margin-top:5px;background:#2a2017;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 9px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-trk .ni{width:14px;height:14px} .hj-trk:hover{border-color:var(--cc);color:#f0d08a} .hj-trk.on{border-color:var(--cc);color:var(--cc);background:color-mix(in srgb,var(--cc) 12%,transparent)}
  .hj-trk:focus-visible{outline:2px solid var(--cc);outline-offset:1px}
  .trk{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #3d3020} .trk-n{flex:1;display:flex;gap:8px;align-items:center;min-width:0;color:#e9dcc4;text-decoration:none}
  .trk-n img.ic{width:26px;height:26px} .trk-n>span{display:flex;flex-direction:column;min-width:0} .trk-n b{font-size:12.5px} .trk-n small{font-size:11px;color:#b9a888} .trk-n small b{color:#e9dcc4;font-size:11px} .trk-n:hover>span>b{color:#f0d08a}
  .trk-q{display:flex;align-items:center;gap:2px} .trk-q button{width:22px;height:22px;padding:0;background:#2a2017;border:1px solid #4a3a25;color:#e3c17a;border-radius:5px;cursor:pointer;font:inherit;font-size:14px;line-height:1}
  .trk-q button:hover{border-color:#d9a441} .trk-q button.x{margin-left:3px;color:#9c8b6c} .trk-q button.x:hover{color:#e07560;border-color:#e07560}
  .trk-q input{width:42px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px;text-align:center}
  ul.trk-m{list-style:none;margin:0;padding:0} ul.trk-m li{display:flex;gap:8px;align-items:flex-start;padding:4px 0;border-bottom:1px solid #3d3020;font-size:12.5px} ul.trk-m li img.ic{width:20px;height:20px}
  ul.trk-m li>span{display:flex;flex-direction:column} ul.trk-m b{color:#e9dcc4;font-weight:600} ul.trk-m small{font-size:11px;color:#b9a888}
  .trk.done .trk-n{opacity:.8} .trk.done .trk-n small .good{display:inline-flex;align-items:center;gap:3px} .trk.done .ni{width:12px;height:12px}
  h6.trk-dh{justify-content:space-between;align-items:center;--cc:var(--good)} h6.trk-dh .fold-b{font-size:11px}
  .ic-x{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:6px;background:rgba(0,0,0,.25);color:#9c8b6c;vertical-align:middle;margin-right:4px} .ic-x .ni{width:14px;height:14px}
  .w.light .seg button.on,.w.light .packs .pk.on,.w.light .themes .th.on{box-shadow:inset 0 0 0 2px var(--onbd)}
  .trk-undo{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#e9dcc4;background:rgba(0,0,0,.25);border:1px solid #4a3a25;border-radius:7px;padding:5px 8px;margin:6px 0}
  .trk-undo button{background:none;border:1px solid #d9a441;color:#f0d08a;border-radius:5px;padding:2px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .pill{display:inline-block;font-size:11px;font-weight:650;padding:2px 8px;border-radius:9px;border:1px solid color-mix(in srgb,var(--cc) 45%,transparent);color:var(--cc)}
  .pill.ok{color:#8fd16f;border-color:rgba(143,209,111,.5)} .pill.buy{color:#f0d08a;border-color:#8a6a2a;background:#3a2c1c}
  .trk-tot{display:flex;justify-content:space-between;font-size:12.5px;color:#b9a888;padding:6px 0} .trk-tot b{color:#e9dcc4}
  .trk-add{display:flex;gap:4px;margin-top:8px} .trk-add input{background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:3px 6px;font:inherit;font-size:12.5px;min-width:0}
  .trk-add input[data-trkname]{flex:1} .trk-add input[data-trkn]{width:46px} .trk-add button{background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .hj-kit{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:baseline;border-left:3px solid var(--cc);background:color-mix(in srgb,var(--cc) 9%,transparent);border-radius:0 8px 8px 0;padding:7px 9px;margin-bottom:6px}
  .hj-k{font-size:12.5px;color:#e9dcc4;line-height:1.35;grid-column:1/-1} .hj-gain{display:flex;align-items:baseline;gap:6px;grid-column:1/-1} .hj-gain b{font-size:18px;color:var(--cc);font-variant-numeric:tabular-nums} .hj-gain span{font-size:11px;color:#b9a888}
  .hj-kit small{grid-column:1/-1;font-size:11px;color:#b9a888}
  .hj-gold{display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;font-size:12.5px;color:#b9a888;margin:0 0 6px} .hj-gold b{color:#e9dcc4} .hj-gold .nt-pb{flex:1;min-width:70px;margin:0}
  ul.hj-alt{list-style:none;margin:0;padding:0} ul.hj-alt li{padding:4px 0;border-top:1px solid #3d3020;font-size:12.5px} ul.hj-alt li span{display:block;font-size:11px;color:#9c8b6c} ul.hj-alt li b{color:#e9dcc4;font-weight:600} ul.hj-alt li small{display:block;font-size:11px;color:#b9a888}
  .tp-n{font-size:11px;color:#9c8b6c;margin:2px 0 4px;line-height:1.4} .tp-n a{color:#e3c17a} .tp-n b{color:#e9dcc4}
  .ct{padding:7px 0;border-bottom:1px solid #3d3020} .ct:last-of-type{border-bottom:0}
  .ct-h{display:flex;gap:9px;align-items:flex-start;color:#e9dcc4;text-decoration:none} .ct-h:hover b.nt-tt{color:#f0d08a}
  .ct-h img.ic{width:28px;height:28px;flex:none;border-radius:6px;background:color-mix(in srgb,var(--cc) 12%,transparent)} .ct-h .pm{flex:1;display:flex;flex-direction:column;min-width:0}
  .ct-h b.nt-tt{font-size:14px} .ct-h small{font-size:12.5px} .ct-st{font-size:12.5px;color:var(--cc);white-space:nowrap} .ct-st .good{color:#8fd16f}
  .ct .nt-pb{margin-left:37px;max-width:none}
  .ct ul{list-style:none;margin:3px 0 0 37px;padding:0;font-size:12.5px} .ct li{padding:1px 0} .ct li a{color:#b9a888;text-decoration:none} .ct li a:hover span{color:#e9dcc4}
  .ct li b{color:#e9dcc4;font-weight:600} .ct li.blk b{color:#e0a03a}
  a.pl:hover{background:color-mix(in srgb,var(--cc) 8%,transparent)} a.pl:focus-visible{outline:2px solid var(--cc);outline-offset:-2px}
  a.pl .pm{display:flex;flex-direction:column;gap:1px;min-width:0;padding-top:1px}
  a.pl b.nt-tt{font-size:14px;line-height:1.3} a.pl small{font-size:12.5px;line-height:1.35}
  ${self.NT.planner.CAT_CSS.replace(/\n/g, ' ')}
  .stat .sub{font-size:11px}
  a.pl.top{border:1px solid #8a6a2a;border-radius:8px;background:linear-gradient(90deg,rgba(217,164,65,.14),rgba(0,0,0,.2));padding:7px 8px;margin-bottom:10px}
  a.pl .up{font-size:11px;font-weight:600;color:#d6aa55}
  .kv.bag{align-items:flex-start} .kv.bag > span:first-child{display:flex;align-items:flex-start} .kv .nm{color:#e9dcc4;font-weight:500}
  .w.wide{width:350px} .kv.bag .row-btns{flex-wrap:nowrap}
  .kv.bag{flex-wrap:wrap;row-gap:4px} .kv.bag>span:first-child{flex:1 1 100%} .kv.bag>.row-btns{margin-left:auto}
  .pkg{display:inline-flex;align-items:center;border:1px solid #5e4a2c;border-radius:6px;overflow:hidden;background:#1a140f} .pkg .pkl{font-size:11px;color:#9c8b6c;padding:0 4px 0 6px;white-space:nowrap}
  .pkg input.q{border:0;border-left:1px solid #3d3020;border-radius:0;width:40px;text-align:center} .pkg button{border:0 !important;border-left:1px solid #5e4a2c !important;border-radius:0 !important}
  input.q{width:44px;background:#1a140f;color:#e9dcc4;border:1px solid #5e4a2c;border-radius:5px;padding:2px 4px;font:inherit;font-size:12.5px}
  .row-btns button{white-space:nowrap}
  /* v0.12 window chrome */
  .w{--line:#3d3020;transition:opacity .15s}
  .w:hover{opacity:1!important}
  .t .ctx{font-size:11px;color:#a8977a;display:flex;gap:6px;white-space:nowrap;overflow:hidden}
  .t .ctx .c{padding:0 5px;border-radius:8px;background:rgba(0,0,0,.3)} .t .ctx .c.full{color:#f0c060;box-shadow:inset 0 0 0 1px #8a6a2a}
  .w.min .t .ctx{font-size:12.5px}
  .tabs{overflow-x:auto;scrollbar-width:none;gap:1px;padding:0 4px} .tabs::-webkit-scrollbar{display:none}
  .tabs button{flex:none;display:flex;align-items:center;gap:4px;padding:7px 7px 6px;position:relative}
  .tabs button .tl{display:inline;font-size:12.5px}
  .tabs button.on{flex:none;color:#f0d08a}
  .w.narrow .tabs button:not(.on) .tl{display:none}
  .tabs .bd{font-size:9.5px;line-height:14px;min-width:14px;padding:0 4px;border-radius:7px;background:#c0392b;color:#fff;font-weight:700}
  .tabs button[data-tab="bag"] .bd{background:#4a3a25;color:#e3c17a}
  .tabs button[data-tab="planner"] .bd{background:#b8862b}
  .menu{position:absolute;top:38px;right:8px;left:8px;z-index:5;background:#1e1712;border:1px solid #7a5f36;border-radius:9px;padding:8px 10px 10px;box-shadow:0 10px 30px rgba(0,0,0,.6);max-height:calc(100% - 50px);overflow:auto;user-select:none}
  .menu .mh{font-family:Cinzel,Georgia,serif;font-variant:small-caps;color:#e3b65c;font-size:14px;margin:4px 0 4px;border-bottom:1px solid #3d3020}
  .menu .mpane>label{display:block;font-size:12px;font-weight:600;color:#b9a888;margin:8px 0 4px}
  .mtabs{display:flex;gap:4px;margin:0 0 6px;border-bottom:1px solid #3d3020} .mtabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:#b9a888;padding:6px 0 7px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
  .mtabs button.on{color:#f0d08a;border-bottom-color:#d9a441} .mtabs button:focus-visible{outline:2px solid #d9a441;outline-offset:-2px}
  .seg button,.packs .pk,.themes .th,.mrow button{min-height:28px}
  .seg{display:flex;gap:3px} .seg button{flex:1;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:5px;padding:3px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .seg button.on,.packs .pk.on,.themes .th.on{background:color-mix(in srgb,#d9a441 24%,#2a2017);border-color:#d9a441;color:#f0d08a;font-weight:600;box-shadow:inset 0 0 0 1px #d9a441} .seg button:hover{border-color:#8a6a2a}
  .accents{display:grid;grid-template-columns:repeat(4,1fr);gap:4px} .accents .ac{display:flex;align-items:center;gap:6px;min-height:28px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:3px 7px;cursor:pointer;font:inherit;font-size:11px}
  .accents .ac i{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)} .accents .ac.on{border-color:#d9a441;color:#f0d08a;box-shadow:inset 0 0 0 1px #d9a441;font-weight:600} .accents .ac:hover{border-color:#8a6a2a}
  .seg.fonts{flex-wrap:wrap} .seg.fonts button{flex:1 1 30%}
  .themes{grid-template-columns:1fr 1fr}
  .packs{display:grid;grid-template-columns:1fr 1fr;gap:4px} .packs .pk:last-child:nth-child(odd){grid-column:1/-1} .packs .pk{display:flex;flex-direction:column;align-items:center;gap:4px;background:#2a2017;border:1px solid #4a3a25;color:#cdb991;border-radius:6px;padding:6px 4px 5px;cursor:pointer;font:inherit;font-size:12.5px}
  .packs .pk:hover{border-color:#8a6a2a} .packs .pv{display:flex;gap:7px;color:#e9dcc4} .packs .pk.on .pv{color:#f0d08a} .packs .pv .ni{width:16px;height:16px}
  .packs .pk:focus-visible{outline:2px solid #d9a441;outline-offset:1px}
  .menu .mpane>label.hk{text-transform:none;letter-spacing:0;font-size:12.5px;color:#e9dcc4;display:flex}
  .menu .mrow button.prim{background:#4a3818;border-color:#d9a441;color:#f0d08a;font-weight:600} .menu .mrow button.ghost{background:transparent}
  .tchk{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:12.5px} .tchk label{display:flex;align-items:center;gap:5px;cursor:pointer}
  .menu .hk{display:flex;align-items:center;gap:6px;font-size:12.5px;margin-top:8px;cursor:pointer}
  .mrow{display:flex;gap:5px;margin-top:9px} .mrow button{flex:1;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:5px;padding:4px 0;cursor:pointer;font:inherit;font-size:12.5px}
  .menu .tip{font-size:11px;color:#7d6f58;margin-top:7px} .menu .tip a.cr{color:#9c8b6c;text-decoration:underline} .menu .tip a.cr:hover{color:#f0d08a}
  .grip{position:absolute;right:1px;bottom:1px;width:14px;height:14px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#7a5f36 50%,#7a5f36 58%,transparent 58%,transparent 70%,#7a5f36 70%,#7a5f36 78%,transparent 78%);border-bottom-right-radius:9px}
  .w.min .grip,.w.dock .grip{display:none}
  .w.dock{border-radius:0;max-height:none} .w.dock .t{border-radius:0;cursor:default} .w.dockl{border-left:0} .w.dockr{border-right:0}
  .w .b{flex:1;min-height:0}
  /* v0.13 – side rail + dashboard (Superdesign: glanceable dashboard + power-user sidebar) */
  .main{display:flex;flex:1;min-height:0}
  .tabs{flex-direction:column;flex:none;width:40px;overflow-y:auto;overflow-x:hidden;border-bottom:0;border-right:1px solid #3d3020;padding:4px 0;gap:2px;background:rgba(0,0,0,.14)}
  .tabs button{flex:none;width:100%;justify-content:center;padding:7px 0;border:0;border-left:3px solid transparent;border-bottom:0;border-radius:0;font-size:15px;position:relative}
  .tabs button:hover{background:rgba(217,164,65,.08)}
  .tabfly{position:absolute;z-index:8;transform:translateY(-50%);pointer-events:none;opacity:0;background:#1e1712;border:1px solid #7a5f36;color:#f0d08a;font-size:12.5px;font-weight:600;padding:3px 9px;border-radius:6px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.5);transition:opacity .12s}
  .tabfly.on{opacity:1} @media (prefers-reduced-motion:reduce){.tabfly{transition:none}}
  .tabs button.on{border-left-color:#d9a441;background:#4a3818;color:#f0d08a}
  .tabs .bd{position:absolute;top:1px;right:1px;font-size:8.5px;line-height:12px;min-width:12px;padding:0 3px}
  .col{flex:1;min-width:0;display:flex;flex-direction:column}
  .sect{padding:8px 12px 2px;font-family:Cinzel,Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#d6aa55;font-size:14px}
  .w.min .main{display:none}
  .nextup{display:flex;gap:10px;align-items:flex-start;border:1px solid color-mix(in srgb,var(--cc) 55%,transparent);border-radius:9px;background:linear-gradient(135deg,color-mix(in srgb,var(--cc) 16%,transparent),rgba(0,0,0,.2));padding:9px 10px;margin-bottom:10px}
  .nextup .nt-ci{width:34px;height:34px;border-radius:9px} .nextup .nt-ci .ni{width:20px !important;height:20px !important} .nextup .pm{display:flex;flex-direction:column;gap:2px;min-width:0}
  .nextup .up{font-size:11px;font-weight:600;color:var(--cc)} .nextup b.nt-tt{font-size:14px}
  .nextup .pm>small.nt-why{font-size:12.5px;line-height:1.35}
  .nextup .go{align-self:flex-start;margin-top:6px;background:#3a2c1c;border:1px solid #6b5432;color:#e3c17a;border-radius:6px;padding:3px 10px;font-size:12.5px;text-decoration:none}
  .nextup .go:hover{border-color:var(--cc);color:#f0d08a}
  .nextup{position:relative;overflow:hidden} .nextup::before{content:'';position:absolute;inset:0 0 auto 0;height:2px;background:linear-gradient(90deg,#e3632c,#f0c66e)}
  .nextup .go{background:linear-gradient(#c8963e,#a77a2c);border-color:#e0b45a;color:#1d1712;font-weight:600} .nextup .go:hover{background:linear-gradient(#e0b45a,#c8963e);color:#1d1712}
  .tiles{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}
  .tile{display:flex;flex-direction:column;gap:3px;padding:8px 9px;border:1px solid #4a3a25;border-radius:9px;background:rgba(0,0,0,.22);text-decoration:none;color:#e9dcc4;transition:border-color .15s}
  .tile:hover{border-color:#d9a441}
  .tile .tl1{font-size:12.5px;font-weight:600;color:#b9a888}
  .tile .big{font-size:21px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1;color:#f0d08a} .tile .big small{font-size:14px;color:#9c8b6c;font-weight:500}
  .tile .tb{height:6px;border-radius:4px;background:rgba(0,0,0,.4);overflow:hidden} .tile .tb i{display:block;height:100%;border-radius:4px;transition:width .4s}
  .tile.energy .tb i{background:linear-gradient(90deg,#3a8f3a,#6fcf5a)} .tile.courage .tb i{background:linear-gradient(90deg,#b25a1c,#f08a2a)}
  .tile.health .tb i{background:linear-gradient(90deg,#8e2a22,#d0473a)} .tile.focus .tb i{background:linear-gradient(90deg,#3d6fb5,#7fb0ff)}
  .tile .tl2{font-size:11px;color:#9c8b6c;font-weight:600;letter-spacing:.03em}
  .tile.full{border-color:#8a6a2a;box-shadow:0 0 0 1px rgba(224,160,58,.25),0 0 12px rgba(224,160,58,.12)} .tile.full .tl2{color:#e0a03a}
  .chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:9px}
  .chips .chip{font-size:12.5px;padding:3px 9px} .chips .chip.hot{border-color:#8a6a2a}
  .chip .cb{background:#c0392b;color:#fff;border-radius:7px;padding:0 5px;font-size:10px;font-weight:700;margin-left:2px}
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
  .ib .ni{width:14px;height:14px;vertical-align:-2px} .tabs button .ni{width:19px;height:19px} .l .ni{width:22px;height:22px;vertical-align:-4px}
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
  .w.mob .ib{width:40px;height:40px;border-radius:9px;font-size:16px}
  .w.mob .tabs{width:52px} .w.mob .tabs button{min-height:46px} .w.mob .grip{display:none}
  .w.mob .b{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
  .w.mob .b button,.w.mob .b a.btn,.w.mob .menu button{min-height:36px} .w.mob .b input,.w.mob .b select{min-height:36px;font-size:16px}
  .l.mob{left:auto;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));width:52px;height:52px;font-size:22px}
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
    try { const s = new CSSStyleSheet(); s.replaceSync(themed(CSS)); C.root.adoptedStyleSheets = [s]; }
    catch (e) { const st = document.createElement('style'); st.textContent = themed(CSS); C.root.appendChild(st); }

    C.win = document.createElement('div');
    C.win.className = 'w';
    C.win.innerHTML = `<div class="t" title="Drag to move · double-click to minimise"><b>NullTools</b><span class="ctx"></span>
        <button class="ib" data-a="view" title="Window size, text size, tabs…">⋯</button>
        <button class="ib" data-a="min" title="Minimise (Alt+N hides the window)">–</button><button class="ib" data-a="close" title="Close – reopen with the 🧰 button or Alt+N">×</button></div>
      <div class="main"><nav class="tabs">${TABS.map(([k, i, l]) => `<button data-tab="${k}" title="${l}"><span class="ti">${i}</span><span class="bd"></span></button>`).join('')}</nav>
        <div class="col"><div class="sect"></div><div class="b"></div></div></div>
      <div class="menu" hidden></div>
      <div class="grip" title="Drag to resize"></div>`;
    C.root.appendChild(C.win);
    // Icons8 icons instead of emoji / text glyphs
    const I = self.NT.ICONS;
    if (I) {
      I.iconize(C.win.querySelector('.tabs'));
      const setI = (sel, name) => { const b = C.win.querySelector(sel); if (b) b.innerHTML = I.span(name); };
      setI('[data-a="view"]', 'more'); setI('[data-a="min"]', 'minimize'); setI('[data-a="close"]', 'close');
    }
    C.body = C.win.querySelector('.b');

    C.launcher = document.createElement('button');
    C.launcher.className = 'l'; C.launcher.title = 'Open NullTools (Alt+N)'; C.launcher.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('planner') : '🧰';
    C.launcher.addEventListener('click', () => { ui.closed = false; saveUi(); applyVis(); redraw(true); });
    C.root.appendChild(C.launcher);

    C.win.querySelector('[data-a="view"]').addEventListener('click', () => { const m = C.win.querySelector('.menu'); m.hidden = !m.hidden; if (!m.hidden) renderMenu(); });
    C.win.querySelector('.menu').addEventListener('click', menuClick);
    C.win.querySelector('.menu').addEventListener('input', menuClick);
    handleDbl();
    // resize from the bottom-right corner
    let rs = null;
    C.win.querySelector('.grip').addEventListener('mousedown', (e) => { const r = C.win.getBoundingClientRect(); rs = { x: e.clientX, y: e.clientY, w: r.width / ui.scale, h: r.height / ui.scale }; e.preventDefault(); e.stopPropagation(); });
    document.addEventListener('mousemove', (e) => { if (!rs) return; ui.w = Math.round(Math.min(720, Math.max(300, rs.w + (e.clientX - rs.x) / ui.scale))); ui.h = Math.round(Math.min(innerHeight / ui.scale - 10, Math.max(220, rs.h + (e.clientY - rs.y) / ui.scale))); applyLook(); });
    document.addEventListener('mouseup', () => { if (rs) { rs = null; saveUi(); } });
    // Alt+N shows / hides the window (not while typing)
    document.addEventListener('keydown', (e) => {
      if (!ui.hotkey || !e.altKey || e.ctrlKey || e.metaKey || (e.key || '').toLowerCase() !== 'n') return;
      if (/input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
      e.preventDefault(); ui.closed = !ui.closed; if (!ui.closed) ui.min = false; saveUi(); applyVis(); redraw(true);
    });
    C.win.querySelector('[data-a="min"]').addEventListener('click', () => { ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    C.win.querySelector('[data-a="close"]').addEventListener('click', () => { ui.closed = true; saveUi(); applyVis(); });
    C.win.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { ui.tab = b.dataset.tab; saveUi(); redraw(true); }));
    // an item picture that fails to load is swapped for a neutral icon instead of a broken image
    C.win.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList.contains('ic')) { const sp = document.createElement('span'); sp.className = 'ic-x'; sp.innerHTML = self.NT.ICONS ? self.NT.ICONS.span('items') : ''; t.replaceWith(sp); } }, true);
    // the rail is icons only – show the tab's name beside it on hover or keyboard focus
    const fly = document.createElement('div'); fly.className = 'tabfly'; fly.setAttribute('aria-hidden', 'true'); C.win.appendChild(fly);
    const showFly = (b) => { const l = (TABS.find((t) => t[0] === b.dataset.tab) || [])[2]; if (!l) return; const r = b.getBoundingClientRect(), wr = C.win.getBoundingClientRect(), z = ui.scale || 1;
      fly.textContent = l; fly.style.top = ((r.top - wr.top + r.height / 2) / z) + 'px'; fly.style.left = ((r.right - wr.left) / z + 6) + 'px'; fly.classList.add('on'); };
    C.win.querySelectorAll('[data-tab]').forEach((b) => { b.addEventListener('mouseenter', () => showFly(b)); b.addEventListener('focus', () => showFly(b)); b.addEventListener('mouseleave', () => fly.classList.remove('on')); b.addEventListener('blur', () => fly.classList.remove('on')); });

    C.body.addEventListener('click', (e) => {
      const tl = e.target.closest('a[data-tl]'); if (tl) { e.preventDefault(); msg({ type: 'tierlist', view: tl.dataset.tl }); return; }
      const gt = e.target.closest('[data-gotab]'); if (gt) { e.preventDefault(); ui.tab = gt.dataset.gotab; saveUi(); redraw(true); return; }
      const nb = e.target.closest('.nfo-b'); if (nb) { const w = nb.parentElement; const open = !w.classList.contains('open'); C.body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open')); w.classList.toggle('open', open); nb.setAttribute('aria-expanded', open); return; }
      if (!e.target.closest('.nfo-pop')) C.body.querySelectorAll('.nfo.open').forEach((x) => x.classList.remove('open'));
      for (const fn of onBody.click) if (fn(e)) return;
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.act === 'tierlist') msg({ type: 'tierlist' });
      else if (t.dataset.act === 'planner') msg({ type: 'tierlist', view: 'planner' });
      else if (t.dataset.act === 'tracked') msg({ type: 'tierlist', view: 'tracked' });
    });
    C.body.addEventListener('change', (e) => { for (const fn of onBody.change) fn(e); });
    C.body.addEventListener('input', (e) => { for (const fn of onBody.input) fn(e); });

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
    place();
  }
  function handleDbl() {
    C.win.querySelector('.t').addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });
    C.win.querySelector('.t').addEventListener('click', (e) => { if (!isMobile() || e.target.closest('button')) return; ui.min = !ui.min; saveUi(); applyVis(); redraw(true); });   // phone: tap the title bar to fold / unfold the sheet
  }
  function place() {
    if (!C.win) return;
    if (C.win.classList.contains('mob')) { for (const k of ['top', 'left', 'right', 'bottom', 'height']) C.win.style[k] = ''; return; }
    if (ui.dock !== 'free') {
      C.win.style.top = '0px'; C.win.style.height = (innerHeight / ui.scale) + 'px';
      C.win.style.left = ui.dock === 'left' ? '0px' : ''; C.win.style.right = ui.dock === 'right' ? '0px' : '';
      if (ui.dock === 'right') C.win.style.left = ((innerWidth / ui.scale) - ui.w) + 'px';
      return;
    }
    C.win.style.right = '';
    // keep it on screen, but only clamp where it is drawn: the saved position survives a briefly small browser window
    const r = C.win.getBoundingClientRect();
    if (!innerWidth || !innerHeight || !r.width) return;
    const x = Math.min(Math.max(0, ui.x), Math.max(0, innerWidth - r.width));
    const y = Math.min(Math.max(0, ui.y), Math.max(0, innerHeight - 40));
    C.win.style.left = (x / ui.scale) + 'px'; C.win.style.top = (y / ui.scale) + 'px';
  }
  /* ⋯ view menu: size, text, opacity, docking, which tabs, hotkey */
  let menuTab = 'look';
  // font buttons show their own typeface
  const fontSeg = (key, list) => `<div class="seg fonts">${list.map((k) => `<button data-set="${key}" data-v="${k}" class="${ui[key] === k ? 'on' : ''}" aria-pressed="${ui[key] === k}" style="font-family:${self.NT.THEME.FONTS[k]}${k === 'cinzel' ? ';font-variant:small-caps' : ''}">${self.NT.THEME.FONT_LABEL[k]}</button>`).join('')}</div>`;
  function renderMenu() {
    const m = C.win.querySelector('.menu');
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-v="${v}" class="${String(ui[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(ui[key]) === String(v)}">${l}</button>`).join('')}</div>`;
    const look = menuTab !== 'window', mobile = isMobile();
    m.innerHTML = `<div class="mtabs" role="tablist"><button role="tab" data-mtab="look" aria-selected="${look}" class="${look ? 'on' : ''}">Look</button><button role="tab" data-mtab="window" aria-selected="${!look}" class="${look ? '' : 'on'}">Window &amp; tabs</button></div>
      <div class="mpane" ${look ? '' : 'hidden'}><div class="mh">Look</div>
      <label>Theme</label><div class="themes">${Object.entries(THEMES).map(([k, th]) => `<button data-set="theme" data-v="${k}" class="th ${ui.theme === k ? 'on' : ''}"><span class="sw">${th.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${th.label}</button>`).join('')}</div>
      <label>Accent colour</label><div class="accents">${Object.entries(self.NT.THEME.ACCENTS).map(([k, [l, c]]) => `<button data-set="accent" data-v="${k}" class="ac ${(ui.accent || 'theme') === k ? 'on' : ''}" aria-pressed="${(ui.accent || 'theme') === k}" title="${l}"><i style="background:${c || 'conic-gradient(' + THEMES[ui.theme]?.sw.join(',') + ')'}"></i><span>${l}</span></button>`).join('')}</div>
      <label>Icons</label><div class="packs">${Object.entries(self.NT.ICONS?.PACKS || {}).map(([k, pk]) => `<button data-set="icons" data-v="${k}" class="pk ${ui.icons === k ? 'on' : ''}" aria-pressed="${ui.icons === k}"><span class="pv">${['planner', 'hunt', 'gather', 'gold', 'deeds'].map((n) => self.NT.ICONS.span(n, '', k)).join('')}</span>${esc(pk.label)}</button>`).join('')}</div>
      <label>Heading font</label>${fontSeg('hfont', ['cinzel', 'serif', 'inter', 'system'])}
      <label>Body font</label>${fontSeg('bfont', ['inter', 'system', 'readable', 'serif', 'mono'])}
      <label>Density</label>${seg('density', [['comfort', 'Comfortable'], ['compact', 'Compact']])}
      <label>Corners</label>${seg('corners', [['round', 'Rounded'], ['sharp', 'Sharp']])}
      </div><div class="mpane" ${look ? 'hidden' : ''}><div class="mh">Window</div>
      ${mobile ? '' : `<label>Width</label>${seg('w', [[320, 'S'], [360, 'M'], [420, 'L'], [500, 'XL']])}
      <label>Height</label>${seg('h', [[0, 'Auto'], [420, 'Short'], [620, 'Tall']])}`}
      <label>Text size</label>${seg('scale', mobile ? [[0.9, 'A−'], [1, 'A'], [1.12, 'A+']] : [[0.9, 'A−'], [1, 'A'], [1.12, 'A+'], [1.25, 'A++']])}
      ${mobile ? '' : `<label>Opacity</label>${seg('opacity', [[1, '100%'], [0.92, '90%'], [0.8, '80%'], [0.65, '65%']])}
      <label>Position</label>${seg('dock', [['free', 'Floating'], ['left', '⇤ Dock left'], ['right', 'Dock right ⇥']])}`}
      <div class="mh">Tabs</div>
      <div class="tchk">${TABS.map(([k, i, l]) => `<label><input type="checkbox" data-tabshow="${k}" ${ui.hidden.includes(k) ? '' : 'checked'}> ${i} ${l}</label>`).join('')}</div>
      ${mobile ? '' : `<label class="hk"><input type="checkbox" data-hotkey ${ui.hotkey ? 'checked' : ''}> <b>Alt+N</b> shows / hides the window</label>`}</div>
      <div class="mrow"><button data-hubopen class="prim">Open the NullTools hub</button></div>
      <div class="mrow"><button data-reset class="ghost">Reset window</button><button data-opts>All settings…</button><button data-closemenu class="prim">Done</button></div>
      <div class="tip">${mobile ? 'Tip: tap – to shrink the sheet, × to close it. The round button brings it back.' : 'Tip: drag the corner ◢ to resize · double-click the title to minimise.'}</div>
      <div class="tip">NullTools v${esc(chrome.runtime.getManifest().version)} · <a href="https://icons8.com" target="_blank" rel="noopener" class="cr">Icons by Icons8</a></div>`;
    self.NT.ICONS?.iconize(m);
  }
  function menuClick(e) {
    const t = e.target;
    if (e.type === 'input' && !t.matches('input[type=checkbox]')) return;
    const mt = t.closest?.('[data-mtab]'); if (mt) { if (e.type === 'click') { menuTab = mt.dataset.mtab; renderMenu(); } return; }
    const sb = t.closest?.('[data-set]'); if (sb && !t.dataset.set) return menuClick({ type: e.type, target: sb });
    if (t.dataset.set) { const v = t.dataset.v; ui[t.dataset.set] = isNaN(+v) ? v : +v; }
    else if (t.dataset.tabshow) { const k = t.dataset.tabshow; ui.hidden = t.checked ? ui.hidden.filter((x) => x !== k) : [...new Set([...ui.hidden, k])]; }
    else if (t.hasAttribute?.('data-hotkey')) ui.hotkey = t.checked;
    else if (t.hasAttribute?.('data-reset')) Object.assign(ui, { x: 20, y: 120, w: 360, h: 0, scale: 1, opacity: 1, dock: 'free', hidden: [], theme: 'brass', accent: 'theme', hfont: 'cinzel', bfont: 'inter', density: 'comfort', corners: 'round', icons: 'nullvald' });
    else if (t.hasAttribute?.('data-opts')) { msg({ type: 'options' }); return; }
    else if (t.hasAttribute?.('data-hubopen')) { msg({ type: 'tierlist' }); C.win.querySelector('.menu').hidden = true; return; }
    else if (t.hasAttribute?.('data-closemenu')) { C.win.querySelector('.menu').hidden = true; return; }
    else return;
    if (e.type === 'click' && t.matches('input')) return;   // checkbox: handled on input
    saveUi(); applyLook(); renderMenu(); redraw(true);
  }
  function applyVis() {
    C.win.style.display = ui.closed ? 'none' : '';
    C.launcher.style.display = ui.closed ? '' : 'none';
    C.win.classList.toggle('min', ui.min);
    applyLook();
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
      : `${s.level ? `Lv ${s.level}` : ''}${g != null ? ` · ${fmtNum(g)}g` : ''}`;
    self.NT.ICONS?.iconize(ctx);
    const badge = {};
    try {
      const L = self.NT.missions.live(load(KEYS.guild), C.fights, load(KEYS.inventory));
      if (L && !L.stale && L.ready) badge.missions = L.ready;
      const t = now();
      if (C.cfg.mods.planner !== false) { const n = C.plannerNow().recs.filter((r) => r.cat === 'now').length; if (n) badge.planner = n; }
      if (C.bag && C.bag.slots) badge.bag = `${C.bag.used}/${C.bag.slots}`;
    } catch (x) { /* badges are optional */ }
    C.win.querySelectorAll('[data-tab]').forEach((b) => { const v = badge[b.dataset.tab]; const el = b.querySelector('.bd'); el.textContent = v ?? ''; el.style.display = v != null ? '' : 'none'; });
  }
  function redraw(force) {
    if (C.win && ui.min && !ui.closed) { chromeAt = 0; updateChrome(); }
    if (!C.win || ui.closed || ui.min) return;
    const enabled = { meters: C.cfg.mods.meters || C.cfg.mods.focus, planner: C.cfg.mods.planner !== false, track: C.cfg.mods.track !== false, bag: C.cfg.mods.bag !== false, missions: C.cfg.mods.missions !== false, items: C.cfg.mods.items !== false, deeds: C.cfg.mods.deeds !== false, loot: C.cfg.mods.loot };
    for (const k of ui.hidden || []) enabled[k] = false;
    if (!enabled[ui.tab]) ui.tab = Object.keys(enabled).find((k) => enabled[k]) || 'meters';
    updateChrome();
    const sect = C.win.querySelector('.sect'); const tdef = TABS.find((x) => x[0] === ui.tab); if (sect && tdef) sect.textContent = tdef[2];
    C.win.querySelectorAll('[data-tab]').forEach((b) => {
      b.style.display = enabled[b.dataset.tab] ? '' : 'none';
      b.classList.toggle('on', b.dataset.tab === ui.tab);
    });
    if (!force && (ui.tab === 'loot' || ui.tab === 'bag') && C.root.activeElement) return; // don't interrupt the dropdown / typing
    const html = { planner: C.renderPlannerTab, track: C.renderTrackTab, bag: C.renderBagTab, meters: C.renderMeters, missions: C.renderMissionsTab, items: C.renderItemsTab, deeds: C.renderDeedsTab, loot: C.renderLoot }[ui.tab]();
    if (html !== lastHtml || force) {
      const open = $$('details[open] summary a.lnk', C.body).map((a) => a.textContent);
      C.body.innerHTML = html; lastHtml = html; self.NT.ICONS?.iconize(C.body);
      $$('details', C.body).forEach((d) => { if (open.includes(d.querySelector('summary a.lnk')?.textContent)) d.open = true; });
      const sel = C.body.querySelector('select[data-cfg="lootRange"]'); if (sel) sel.value = C.cfg.lootRange;
    }
  }

  Object.assign(C, { applyLook, buildUi, isMobile, redraw, renderMenu, saveUi, themeVars });
})();
