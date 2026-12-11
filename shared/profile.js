/* NullTools – adventurer profiles: read the visible stats of a profile page and compare them with your own.
 * readDoc() reads a Document by its labels (not the game's class names), so it works on the live page and on
 * your own profile fetched in the background. compare() is plain maths so the tests can run it in node.
 * Ranks from the wiki: martial school ranks 1–10 (wiki/martial-schools), Adventurers' Guild F → S (wiki/adventurers-guild). */
(function (g) {
  'use strict';
  const NT = g.NT = g.NT || {};

  const SCHOOL_RANKS = ['Novice', 'Initiate', 'Apprentice', 'Journeyman', 'Adept', 'Veteran', 'Expert', 'Champion', 'Paragon', 'Master'];
  const GUILD_RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
  const TILES = ['Duels won', 'Attacks fought off', 'Monsters slain', 'Bosses slain', 'Missions done', 'Days in Nullvald'];
  const SKILLS = ['Mining', 'Woodcutting', 'Foraging', 'Fishing', 'Trapping'];

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  // "1,234", "10.6k", "2.5m" → number; anything else → null
  function toNum(s) {
    const m = clean(s).match(/^([\d][\d,]*(?:\.\d+)?)\s*([km])?$/i);
    if (!m) return null;
    return Math.round(parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[(m[2] || '').toLowerCase()] || 1));
  }
  const ownText = (el) => clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' '));
  const isNum = (el) => el && toNum(el.textContent) != null && !el.querySelector('*:not(b):not(span):not(i):not(strong)');

  /* the number that belongs to a label: a sibling (or a sibling's child) of the label inside the same small box */
  function valueFor(label) {
    let box = label.parentElement;
    for (let up = 0; box && up < 3; up++, box = box.parentElement) {
      if (box.textContent.length > 120) break;
      if (toNum(ownText(box)) != null) return box;   // <div>25 <small>Duels won</small></div>
      const cands = [...box.querySelectorAll('*')].filter((el) => el !== label && !el.contains(label) && !label.contains(el) && isNum(el) && !el.closest('.nt-cmp'));
      const leaf = cands.find((el) => !cands.some((o) => o !== el && el.contains(o)));
      if (leaf) return leaf;
    }
    return null;
  }

  /* Every comparable stat on a profile page: { key: { label, value, el, kind } } plus name/level/school/rank */
  function readDoc(doc) {
    const out = { stats: {}, name: null };
    const root = doc.querySelector('main, .content, #content') || doc.body;
    if (!root) return out;
    const all = [...root.querySelectorAll('*')].filter((el) => !el.closest('.nt-cmp, #nulltools-host, nav, aside, header'));
    const byText = (t) => all.find((el) => ownText(el).toLowerCase() === t.toLowerCase() && !el.querySelector('*:not(br)')) || all.find((el) => ownText(el).toLowerCase() === t.toLowerCase());
    const put = (key, label, value, el, kind, lab) => { if (value != null && el && !out.stats[key]) out.stats[key] = { label, value, el, kind, lab }; };

    for (const t of TILES) { const l = byText(t); const v = l && valueFor(l); if (v) put(t, t, toNum(ownText(v) || v.textContent), v, 'tile', l); }
    for (const t of SKILLS) { const l = byText(t); const v = l && valueFor(l); if (v) put(t, t, toNum(ownText(v) || v.textContent), v, 'skill', l); }

    // Level: "Level 16 · Member of …"
    const walker = doc.createTreeWalker(root, 4);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement?.closest('.nt-cmp, #nulltools-host, nav, aside, header')) continue;
      const m = n.nodeValue.match(/\bLevel\s+(\d+)/);
      if (m) { out.levelNode = n; out.levelEnd = m.index + m[0].length; put('Level', 'Level', +m[1], n.parentElement, 'level'); break; }
    }

    // Standing: martial school "Bow · Novice" and Adventurers' Guild "F-rank adventurer"
    const school = byText('Martial school');
    if (school) {
      const v = school.nextElementSibling || school.parentElement?.querySelector(':scope > :not(:first-child)');
      const txt = clean(v?.textContent);
      const m = txt.match(/^(.+?)\s*·\s*(\w+)/);
      if (m && SCHOOL_RANKS.includes(m[2])) { out.school = { name: m[1], rank: SCHOOL_RANKS.indexOf(m[2]) + 1, title: m[2] }; put('school', 'Martial school', out.school.rank, v, 'school'); }
    }
    const guild = byText("Adventurers' guild") || byText('Adventurers’ guild');
    if (guild) {
      const v = guild.nextElementSibling;
      const m = clean(v?.textContent).match(/^([FEDCBAS])-rank/);
      if (m) { out.rank = m[1]; put('rank', "Adventurers' Guild", GUILD_RANKS.indexOf(m[1]), v, 'rank'); }
    }

    // Deeds: the section headed "Deeds" – one "x/y" per category and "43 of 316 ranks done"
    const head = all.find((el) => /^h\d$/i.test(el.tagName) && /^deeds$/i.test(clean(el.textContent).replace(/^\W+/, '')));
    let sec = head; while (sec && sec.parentElement && sec.parentElement !== root && !/\d+\s*\/\s*\d+/.test(sec.textContent)) sec = sec.parentElement;
    if (sec) {
      for (const el of sec.querySelectorAll('*')) {
        if (el.closest('.nt-cmp') || el.children.length) continue;
        const t = clean(el.textContent);
        let m = t.match(/^(\d+)\s*\/\s*(\d+)$/);
        if (m) {
          let row = el.parentElement, label = '';
          for (let up = 0; row && up < 3 && !label; up++, row = row.parentElement) label = clean(row.textContent.replace(t, '')).replace(/[+\-=−]\d*$/, '').trim();
          if (label && label.length < 60) put('deed:' + label, label, +m[1], el, 'deed');
          continue;
        }
        m = t.match(/^([\d,]+)$/);
        if (m && /ranks done/i.test(el.parentElement?.textContent || '')) put('deeds', 'Deed ranks done', toNum(m[1]), el, 'deeds');
      }
      if (!out.stats.deeds) {   // "43 of 316 ranks done" written as one text
        for (const el of sec.querySelectorAll('*')) { const m = clean(el.textContent).match(/^([\d,]+)\s*of\s*[\d,]+\s*ranks done$/i); if (m && !el.querySelector('*:not(b):not(span):not(small)')) { put('deeds', 'Deed ranks done', toNum(m[1]), el.querySelector('b, span') || el, 'deeds'); break; } }
      }
    }

    const h = all.find((el) => /^h[12]$/i.test(el.tagName));
    out.name = h ? clean(ownText(h) || h.textContent) : null;
    return out;
  }

  /* plain values only (what we keep in storage for your own profile) */
  const values = (r) => ({ at: Date.now(), name: r.name, school: r.school || null, rank: r.rank || null,
    stats: Object.fromEntries(Object.entries(r.stats).map(([k, s]) => [k, s.value])) });

  /* mine − theirs for one stat. Ranks only compare where the order is clear: the same martial school. */
  function compare(key, theirs, mine, ctx = {}) {
    if (key === 'school') {
      const a = ctx.mySchool, b = ctx.theirSchool;
      if (!a || !b) return null;
      if (a.name !== b.name) return { text: `You: ${a.name} · ${a.title}`, cls: 'eq', title: 'Different school, so no comparison' };
    }
    if (mine == null || theirs == null) return null;
    const d = mine - theirs;
    const unit = key === 'school' || key === 'rank' ? (Math.abs(d) === 1 ? ' rank' : ' ranks') : '';
    const you = key === 'rank' ? `${GUILD_RANKS[mine]}-rank` : key === 'school' ? `${ctx.mySchool.name} · ${ctx.mySchool.title}` : fmt(mine);
    if (!d) return { text: '=', cls: 'eq', title: `You: ${you} (the same)` };
    return { text: (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + unit, cls: d > 0 ? 'up' : 'down', title: `You: ${you} (${fmt(Math.abs(d))} ${d > 0 ? 'more' : 'less'})` };
  }
  const fmt = (n) => Number(n).toLocaleString('en-US');

  NT.profile = { SCHOOL_RANKS, GUILD_RANKS, TILES, SKILLS, toNum, readDoc, values, compare };
})(typeof self !== 'undefined' ? self : this);
