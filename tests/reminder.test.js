/* "Notify me when ready": what a reminder says when its time comes, checked against the game's latest top bar */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain, NOW } = require('./load');
const NT = load(['shared/core.js', 'shared/reminder.js']).NT, R = NT.reminder;
const T = NOW / 1000;
const THORN = 'The Thornmother';
const snap = (cur, bosses = [{ name: THORN, end: T + 1200 }]) => ({ loggedIn: true, bars: { courage: { cur, max: 50, per: 1, every: 300, next: T + 300 } }, bosses });
const boss = { key: 'boss|' + THORN, at: T, until: T + 1200, title: 'Fight now', text: 'You have the courage.', link: 'hunting-grounds', boss: THORN, need: 14 };

test('before its time: nothing', () => assert.equal(R.due({ ...boss, at: T + 60 }, snap(14), T), null));
test('its time has come: the words it was made with', () => assert.deepStrictEqual(plain(R.due(boss, snap(14), T)), { title: 'Fight now', text: 'You have the courage.' }));
test('you spent some courage since: wait until you have enough, if the boss is still there then', () => {
  assert.deepStrictEqual(plain(R.due(boss, snap(12), T)), { later: T + 600 });
  assert.match(R.due(boss, snap(5), T).text, /not have enough courage/);
});
test('the boss was slain or left early: say so instead of sending you there', () => {
  assert.match(R.due(boss, snap(14, []), T).title, /The Thornmother is gone/);
});
test('nothing known about the game right now (logged out): the reminder still comes', () => assert.equal(R.due(boss, { loggedIn: false }, T).title, 'Fight now'));
test('hours too late (browser was closed): no reminder at all', () => {
  assert.deepStrictEqual(plain(R.due(boss, snap(14), T + 1300)), { drop: true });
  assert.deepStrictEqual(plain(R.due({ key: 'jump', at: T, title: 'Jump', text: '' }, null, T + 7 * 3600)), { drop: true });
});
test('only well-formed reminders are kept', () => {
  assert.equal(R.clean({ key: 'x', at: 'soon', title: 'a' }), null);
  assert.equal(R.clean({ key: 'x', at: T + 60, title: 'a', text: 'b', link: 'https://elsewhere.example/' }).link, 'home');
  assert.equal(R.clean({ ...boss, extra: 1 }).extra, undefined);
});
test('when to look next', () => {
  assert.equal(R.next({ a: { at: 30 }, b: { at: 20, fired: 1 }, c: { at: 25 } }), 25);
  assert.equal(R.next({}), null);
});
