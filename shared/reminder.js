/* NullTools – "Notify me when ready": one reminder for a step that waits for a time (enough courage for a boss, a happy jump).
 * Only the player makes one, with the button. The background keeps it and tells once: a note in the game, and a desktop
 * notification if the browser allows it.
 *   nt_reminders: { key: { key, at, until, title, text, link, boss, need, fired, note: { title, text } } }  (times in epoch s) */
(function (g) {
  'use strict';
  const NT = g.NT, KEY = 'nt_reminders', LATE = 6 * 3600;
  const str = (v, n) => String(v ?? '').slice(0, n);
  function clean(r) {
    if (!r || !r.key || !r.title || !Number.isFinite(r.at)) return null;
    const link = /^[a-z][a-z0-9/-]*([?#][\w=&%#-]*)?$/i.test(r.link || '') ? r.link : 'home';   // a page of the game, nothing else
    return { key: str(r.key, 80), at: r.at, until: Number.isFinite(r.until) ? r.until : null, title: str(r.title, 120), text: str(r.text, 300), link,
             ...(r.boss ? { boss: str(r.boss, 60), need: +r.need || 0 } : {}) };
  }
  /* null = not yet · { drop } = pointless by now · { later } = look again then · { title, text } = tell the player */
  function due(r, snap, t = NT.now()) {
    if (t < r.at) return null;
    if (t > (r.until || r.at + LATE)) return { drop: true };
    if (r.boss && snap?.loggedIn) {
      if (!(snap.bosses || []).some((b) => b.name === r.boss && (!b.end || b.end > t))) return { title: `${r.boss} is gone`, text: 'It was slain or left before your courage was ready.' };
      const bar = snap.bars?.courage, p = bar && NT.projectBar(bar, t);
      if (p && p.cur < r.need) {
        const later = p.reachAt(r.need);
        return later && (!r.until || later < r.until - 120) ? { later } : { title: `${r.boss}: not enough time`, text: `You will not have enough courage before it leaves: it costs ${r.need} and you have ${p.cur}.` };
      }
    }
    return { title: r.title, text: r.text };
  }
  const next = (all) => Object.values(all || {}).filter((r) => !r.fired).reduce((a, r) => (a == null || r.at < a ? r.at : a), null);
  NT.reminder = { KEY, clean, due, next };
})(typeof self !== 'undefined' ? self : this);
