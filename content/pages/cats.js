/* NullTools – Home page: a reminder to pet Archie and Daisy (deeds "Archie's Friend" / "Daisy's Friend", wiki: deeds).
 * Only 14 pets a day count for each cat, and which cat naps on the News changes each time the home page opens.
 * NullTools counts the pets YOU make (it never clicks), shows "Pet Daisy · 3/14 today" beside the cat with a soft glow,
 * and hides both once that cat has had its 14 for the day. Days are UTC, the game's day. */
(function () {
  'use strict';
  const NT = self.NT, C = NT.content;
  const { load, save, path } = C;
  const DAILY = 14, KEY = 'nt_pets';
  const day = () => new Date().toISOString().slice(0, 10);
  // the cat's name from what the game puts on it (picture name, alt text, title or a class)
  const catName = (el) => {
    const t = [el.getAttribute('alt'), el.getAttribute('title'), el.getAttribute('aria-label'), el.getAttribute('src'), el.className, el.id,
      el.querySelector?.('img')?.getAttribute('src'), el.querySelector?.('img')?.getAttribute('alt'), el.dataset?.cat].join(' ').toLowerCase();
    return /archie/.test(t) ? 'archie' : /daisy/.test(t) ? 'daisy' : null;
  };
  function findCat() {
    const sel = 'img[src*="archie" i], img[src*="daisy" i], img[alt*="Archie"], img[alt*="Daisy"], [title*="Archie"], [title*="Daisy"], [aria-label*="Archie"], [aria-label*="Daisy"], [class*="archie" i], [class*="daisy" i], [data-cat]';
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#nulltools-host')) continue;
      const name = catName(el); if (!name) continue;
      // press target: the button/link around the picture if there is one
      return { el: el.closest('button, a, [role="button"]') || el, name };
    }
    return null;
  }
  const counts = () => { const p = load(KEY, {}); return p.day === day() ? p : { day: day(), archie: 0, daisy: 0 }; };

  function catsPage() {
    if (!/^\/(home)?\/?$/.test(path) || C.cfg.mods.pets === false) return;
    const cat = findCat(); if (!cat) return;
    const { el, name } = cat, Name = name[0].toUpperCase() + name.slice(1);
    const tag = document.createElement('div'); tag.className = 'nt-cat-tag';
    tag.style.cssText = 'position:absolute;z-index:5;pointer-events:none;font:600 12px/1.2 system-ui,sans-serif;color:#1d1712;background:#f0c66e;border-radius:10px;padding:3px 8px;box-shadow:0 2px 8px rgba(0,0,0,.45);white-space:nowrap';
    document.body.appendChild(tag);
    const place = () => { const b = el.getBoundingClientRect(); tag.style.left = Math.round(b.left + scrollX + b.width / 2 - tag.offsetWidth / 2) + 'px'; tag.style.top = Math.round(b.top + scrollY - tag.offsetHeight - 6) + 'px'; };
    const show = () => {
      const p = counts();
      if (el.hasAttribute('data-pet-full') && (p[name] || 0) < DAILY) { p[name] = DAILY; save(KEY, p); }   // the game marks a cat that has had all of today's pets, also those from another device
      const n = p[name] || 0, done = n >= DAILY;
      el.style.outline = done ? '' : '2px solid #f0c66e'; el.style.outlineOffset = done ? '' : '4px'; el.style.borderRadius = el.style.borderRadius || '10px';
      el.style.boxShadow = done ? '' : '0 0 14px 2px rgba(240,198,110,.55)';
      tag.style.display = done ? 'none' : '';
      tag.textContent = `🐾 Pet ${Name} · ${n}/${DAILY} today`;
      tag.title = `${Name}'s Friend deed: only ${DAILY} pets a day count. NullTools counts your pets here.`;
      if (!done) place();
    };
    // count the player's own presses on the cat (NullTools never presses it)
    el.addEventListener('click', (e) => { if (!e.isTrusted) return; const p = counts(); p[name] = Math.min(DAILY, (p[name] || 0) + 1); save(KEY, p); show(); }, true);
    addEventListener('resize', () => tag.style.display !== 'none' && place());
    show();
    setTimeout(show, 600);   // after pictures load and the layout settles
  }

  Object.assign(C, { catsPage });
})();
