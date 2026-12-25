/* NullTools – Exterminations (guild › The Depths): which party you can join, when your 8 hour wait is over, and the pay of
 * the last one you won. Read from pages the player opens: /guild/N?tab=depths and /events. Nothing here loads a page.
 *   nt_depths: { at, guild, join: [{ name, joined, size, started }], me: 'ready'|'wait'|'party'|null, until, won: { at, gold, floor }, donatedAt } (times in epoch s) */
(function (g) {
  'use strict';
  const NT = g.NT, KEY = 'nt_depths';
  function parse(html, myId) {
    html = String(html);
    if (!/depths-(job|roster|board)/.test(html)) return null;
    const join = [];
    for (const job of html.split(/<div class="depths-job">/).slice(1)) {
      const head = job.split(/<ul class="depths-party"/)[0], n = NT.stripTags(head).match(/(\d+)\s*\/\s*(\d+) joined/);
      // the game only shows the Join button to someone who can join: not Recruits, not while waiting, not in a full party
      if (!n || +n[1] >= +n[2] || !/value="ext_join"/.test(head)) continue;
      join.push({ name: NT.stripTags((head.match(/<b>([\s\S]*?)<\/b>/) || [])[1]), joined: +n[1], size: +n[2], started: !/not started/i.test(NT.stripTags(head)) });
    }
    const id = String(myId || '').replace(/\D/g, ''), table = (html.match(/<table[^>]*depths-roster[\s\S]*?<\/table>/) || [''])[0];
    const row = id ? table.split(/<tr\b/).find((r) => new RegExp(`href="[^"]*profile/${id}"`).test(r)) : null;
    const until = row ? +(row.match(/Ready in[\s\S]*?data-countdown="(\d+)"/) || [])[1] || null : null;
    return { join, me: !row ? null : /In a party/.test(row) ? 'party' : until ? 'wait' : />\s*Ready\s*</.test(row) ? 'ready' : null, until };
  }
  function lastWon(html) {
    let best = null;
    for (const li of NT.exactGold(String(html)).split(/<li\b/).slice(1)) {
      const t = NT.stripTags(li), m = t.match(/Extermination (?:won|fully cleared) in (.+?):/), pay = t.match(/You were paid ([\d,.]+\s*[km]?)\s*g\b/i);
      const when = (li.match(/title="(\d{1,2} \w{3} \d{4}, \d{2}:\d{2})"/) || [])[1];
      const at = when ? Date.parse(when.replace(',', '') + ' UTC') / 1000 : NaN;
      if (m && pay && at && (!best || at > best.at)) best = { at, gold: NT.parseGold(pay[1]), floor: m[1] };
    }
    return best;
  }
  // the reward you still have to donate: only when the player turned it on, for a day after the win
  const toDonate = (d, cfg, now = NT.now()) => (d?.won?.gold > 0 && ['treasury', 'chest'].includes(cfg?.donateReward) && now - d.won.at < 86400 && !((d.donatedAt || 0) > d.won.at) ? d.won : null);
  NT.depths = { KEY, parse, lastWon, toDonate };
})(typeof self !== 'undefined' ? self : this);
