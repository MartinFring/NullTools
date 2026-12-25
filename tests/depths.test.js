/* Exterminations: which party you can join, when your wait is over, and what the last one paid */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, NOW } = require('./load');
const S = load(['shared/core.js', 'shared/bestiary.js', 'shared/depths.js']), D = S.NT.depths;
const T = NOW / 1000;
const party = (name, n, note, { form = true, me = false } = {}) => `<div class="depths-job"><div class="depths-job-head"><b>${name}</b> · Floor 2 <span class="tag">Standard</span> <span class="muted small">${n} / 5 joined · ${note}</span>${form ? '<form method="post"><input type="hidden" name="action" value="ext_join"><button>Join</button></form>' : ''}</div><ul class="depths-party"><li><span class="depths-who"><a class="plink" href="profile/${me ? 7 : 12}">Aldo</a></span></li></ul></div>`;
const roster = (last) => `<table class="table depths-roster"><tr><td><a href="profile/12">Aldo</a></td><td><span class="good">Ready</span></td></tr><tr><td><a href="profile/7">Bryn</a></td><td>${last}</td></tr></table>`;
const page = (parties, last) => `<section class="card"><h2>Parties</h2>${parties}</section><h2>Who's ready</h2>${roster(last)}`;

test('a party with a Join button and room is one you can join', () => {
  const d = plain(D.parse(page(party('The Sump', 2, 'not started') + party('Rat Halls', 5, '9h left', { form: false }), '<span class="good">Ready</span>'), '7'));
  assert.deepStrictEqual(d.join, [{ name: 'The Sump', joined: 2, size: 5, started: false }]);
  assert.equal(d.me, 'ready'); assert.equal(d.until, null);
});
test('while you wait, the time you are free again', () => {
  const d = D.parse(page('', `<span class="muted">Ready in <b data-countdown="${T + 6000}">1h 40m</b></span>`), '7');
  assert.equal(d.me, 'wait'); assert.equal(d.until, T + 6000);
});
test('already in a party', () => assert.equal(D.parse(page(party('The Sump', 2, 'not started', { me: true, form: false }), '<a href="guild/8?tab=depths&job=344">In a party</a> <span class="muted small">· The Sump (not started)</span>'), '7').me, 'party'));
test('not that page: nothing', () => assert.equal(D.parse('<main>Guild</main>', '7'), null));

const ev = (when, text) => `<li><span class="muted small" title="${when}">x</span><div>${text}</div></li>`;
test('Events: the last won Extermination and what it paid', () => {
  const html = '<ul>' + ev('5 Dec 2026, 12:01', 'Extermination won in The Sump: 4 of 5 cleared their waves. Your guild earned <b>20 Renown</b>. You were paid <span title="15,412g">15.4k g</span> and 59 XP. You can join another Extermination in 8 hours.')
    + ev('4 Dec 2026, 12:01', 'Extermination <b>fully cleared</b> in The Sump: 5 of 5 cleared their waves. You were paid 971g and 59 XP.') + '</ul>';
  assert.deepStrictEqual(plain(D.lastWon(html)), { at: Date.UTC(2026, 11, 5, 12, 1) / 1000, gold: 15412, floor: 'The Sump' });
  assert.equal(D.lastWon('<ul>' + ev('5 Dec 2026, 12:01', 'You found a coin.') + '</ul>'), null);
});

test('the donation reminder: only when chosen, for a day, until you have donated', () => {
  const won = { at: T - 3600, gold: 971, floor: 'The Sump' }, cfg = { donateReward: 'treasury' };
  assert.equal(D.toDonate({ won }, cfg, T).gold, 971);
  assert.equal(D.toDonate({ won }, { donateReward: 'off' }, T), null);
  assert.equal(D.toDonate({ won, donatedAt: T - 60 }, cfg, T), null);
  assert.equal(D.toDonate({ won, donatedAt: T - 7200 }, cfg, T).gold, 971);
  assert.equal(D.toDonate({ won }, cfg, T + 86400), null);
});
test('off by default', () => assert.equal(S.NT.mergeCfg(null).donateReward, 'off'));
