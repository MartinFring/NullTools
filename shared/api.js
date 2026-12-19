/* NullTools – Nullvald Player API (supporters only, wiki: player-api).
 * Safety rules for the key (the add-on is public, so these matter):
 *  - it lives only in chrome.storage.local under KEY (never storage.sync, never in backups, CSV, layout codes or logs);
 *  - only the background script reads it, and only sends it to https://www.nullvald.com/api.php in the Authorization header;
 *  - every other part of NullTools drops it from what it loads (strip()).
 * This file has no fetch in it: the call itself is in background.js. Here: names, error texts and a reader that sums
 * the daily sections without knowing their exact shape yet. */
(function (g) {
  'use strict';
  const KEY = 'nts_apikey';        // not "nt_…": backup restore only takes nt_ keys, so a backup can never carry a key in
  const CACHE = 'nt_api';           // answers only (no key), so it is fine in a backup
  const URL = 'https://www.nullvald.com/api.php';
  const SECTIONS = ['profile', 'training', 'consumables', 'gathering', 'hunting', 'pvp', 'experience', 'money', 'deeds', 'items'];
  const DAILY = ['training', 'consumables', 'gathering', 'hunting', 'pvp', 'experience', 'money'];
  const ERRORS = {
    no_key: 'No key saved yet. Make one in the game under Settings → Player API, then paste it in NullTools Settings.',
    bad_key: 'The game does not know this key (deleted or mistyped). Remove it here and paste a new one.',
    supporter_required: 'The Player API only works while you are a supporter. Your history is still recorded.',
    too_many_calls: 'Too many calls this minute. Try again in a minute.',
    bad_range: 'The date range was not accepted.', range_too_long: 'One call can cover up to 366 days.',
    no_such_section: 'The game has no such section.', offline: 'Could not reach nullvald.com.', bad_answer: 'The answer was not JSON.',
  };
  const errorText = (code, message) => ERRORS[code] || message || 'The Player API answered: ' + code;

  // the key is a password: printable characters, no spaces
  const validKey = (k) => typeof k === 'string' && /^[\x21-\x7e]{8,200}$/.test(k);
  const mask = (k) => (k ? '•'.repeat(8) + String(k).slice(-4) : '');
  // drop the key from anything a page, export or log could see
  function strip(obj) { if (obj && typeof obj === 'object' && KEY in obj) delete obj[KEY]; return obj; }

  const ymd = (d) => new Date(d).toISOString().slice(0, 10);
  function range(days, nowMs = Date.now()) { return { from: ymd(nowMs - (days - 1) * 864e5), to: ymd(nowMs) }; }

  // Days of a daily section, whatever the exact shape: an array of day objects ({date: …}) or an object keyed by date.
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function daysOf(data) {
    const out = [];
    const walk = (v, depth) => {
      if (!v || typeof v !== 'object' || depth > 3 || out.length) return;
      if (Array.isArray(v)) {
        const ds = v.filter((x) => x && typeof x === 'object' && DATE_RE.test(String(x.date || x.day || '').slice(0, 10)));
        if (ds.length) { for (const x of ds) out.push({ date: String(x.date || x.day).slice(0, 10), v: x }); return; }
        for (const x of v) walk(x, depth + 1);
        return;
      }
      const dk = Object.keys(v).filter((k) => DATE_RE.test(k));
      if (dk.length) { for (const k of dk) out.push({ date: k, v: v[k] }); return; }
      for (const k of Object.keys(v)) walk(v[k], depth + 1);
    };
    walk(data, 0);
    return out.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  // Sum every number in the days, by its path (e.g. "earned.hunting"). Fields that look like "stat at day end" or a
  // level are not summed: the last day's value is kept instead.
  // a field is a "snapshot" (keep the last day's value) when its own name says so: level_reached, end_of_day, stat_end, bank…
  const LAST_RE = /(^|\.)[^.]*(level|reached|end|stat$|total|bank|carried|rank)[^.]*$/i;
  function sumDays(days) {
    const sum = {};
    const add = (v, path) => {
      if (typeof v === 'number' && isFinite(v)) { if (LAST_RE.test(path)) sum[path] = v; else sum[path] = (sum[path] || 0) + v; return; }
      if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) { if (k !== 'date' && k !== 'day') add(x, path ? path + '.' + k : k); }
    };
    for (const d of days) add(d.v, '');
    return sum;
  }
  const isLast = (path) => LAST_RE.test(path);
  const label = (path) => path.split('.').map((p) => p.replace(/_/g, ' ')).join(' › ').replace(/^./, (c) => c.toUpperCase());

  g.NT = g.NT || {};
  g.NT.api = { KEY, CACHE, URL, SECTIONS, DAILY, ERRORS, errorText, validKey, mask, strip, range, ymd, daysOf, sumDays, isLast, label };
})(typeof self !== 'undefined' ? self : this);
