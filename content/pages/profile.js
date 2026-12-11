/* NullTools – adventurer profile pages: under every stat, how many more (+, green) or fewer (−, red) you have.
 * Your own numbers come from your own profile page: saved when you open it, and fetched (one read-only page load)
 * when they're missing or older than 10 minutes. Never clicks anything. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { load, save, path } = C;
  const KEY = 'nt_myprofile';
  const FRESH = 10 * 60e3;

  const CSS = `.nt-cmp{display:block;font:600 11px/1.2 Inter,system-ui,sans-serif;margin-top:2px;letter-spacing:0;text-transform:none;font-variant:normal;white-space:nowrap}
    .nt-cmp.inl{display:inline-block;margin:0 0 0 5px;vertical-align:baseline}
    .nt-cmp.up{color:#7fd17f}.nt-cmp.down{color:#e8776b}.nt-cmp.eq{color:#a8987a;font-weight:500}
    .nt-cmp-hint{font:12px/1.4 Inter,system-ui,sans-serif;color:#a8987a;margin:4px 0 8px}.nt-cmp-hint a{color:#d9b56a}`;

  const isProfile = () => /^\/profile\/\d+/.test(path) || (!!document.body && /Days in Nullvald/.test(document.body.textContent) && /Duels won/.test(document.body.textContent));
  const profileId = () => (path.match(/^\/profile\/(\d+)/) || [])[1] || null;

  async function fetchMine() {
    const id = C.snap?.id; if (!id) return null;
    const res = await fetch(`/profile/${id}`, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const r = NT.profile.readDoc(doc);
    if (Object.keys(r.stats).length < 3) return null;
    const v = NT.profile.values(r); v.id = id; save(KEY, v); return v;
  }

  async function profilePage() {
    if (!isProfile()) return;
    for (const el of document.querySelectorAll('.nt-cmp, .nt-cmp-hint')) el.remove();
    const page = NT.profile.readDoc(document);
    if (Object.keys(page.stats).length < 3) return;
    const id = profileId();
    const me = C.snap || {};
    const mine = id ? id === String(me.id) : !!(me.name && page.name && me.name.toLowerCase() === page.name.toLowerCase());
    if (mine) { const v = NT.profile.values(page); v.id = me.id || id; save(KEY, v); return; }   // your own page: remember it, nothing to compare

    if (!document.getElementById('nt-cmp-css')) { const st = document.createElement('style'); st.id = 'nt-cmp-css'; st.textContent = CSS; document.head.appendChild(st); }
    let my = load(KEY);
    if (!my || my.id !== me.id || Date.now() - my.at > FRESH) my = (await fetchMine().catch(() => null)) || (my && my.id === me.id ? my : null);
    if (!my) {
      const first = Object.values(page.stats).find((s) => s.kind === 'tile')?.el;
      const box = first?.closest('section, .card, .panel') || first?.parentElement?.parentElement?.parentElement;
      if (box) {
        const h = document.createElement('div'); h.className = 'nt-cmp-hint';
        h.innerHTML = `NullTools: open <a href="${me.id ? `/profile/${me.id}` : '#'}">your own profile</a> once to compare your stats with this adventurer's.`;
        box.parentElement.insertBefore(h, box);
      }
      return;
    }
    const ctx = { mySchool: my.school, theirSchool: page.school };
    for (const [key, s] of Object.entries(page.stats)) {
      let m = my.stats?.[key];
      if (m == null && s.kind === 'deed') m = 0;   // a deed category you haven't started
      const c = NT.profile.compare(key, s.value, m, ctx); if (!c) continue;
      const tag = document.createElement('span');
      tag.className = `nt-cmp ${c.cls}`; tag.textContent = c.text; tag.title = `${c.title} · NullTools`;
      if (s.kind === 'level') {   // "Level 16 · Member of …": right after the number
        tag.classList.add('inl');
        const n = page.levelNode; const rest = n.splitText(page.levelEnd); rest.parentNode.insertBefore(tag, rest);
      } else if (s.kind === 'deed' || s.kind === 'deeds') {
        tag.classList.add('inl'); s.el.insertAdjacentElement('afterend', tag);
      } else if (s.lab && s.el.contains(s.lab)) {   // <div>25 <small>Duels won</small></div>: between the number and its label
        s.lab.parentNode.insertBefore(tag, s.lab);
      } else s.el.insertAdjacentElement('afterend', tag);
    }
  }

  Object.assign(C, { profilePage });
})();
