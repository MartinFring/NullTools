/* Profile comparison: mine − theirs, with ranks only where the order is clear (wiki/martial-schools, wiki/adventurers-guild). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');

const { NT } = load(['shared/core.js', 'shared/profile.js']);
const P = NT.profile;

test('numbers as the game writes them', () => {
  assert.strictEqual(P.toNum('1,204'), 1204);
  assert.strictEqual(P.toNum('10.6k'), 10600);
  assert.strictEqual(P.toNum(' 25 '), 25);
  assert.strictEqual(P.toNum('Bow · Novice'), null);
  assert.strictEqual(P.toNum('8/8'), null);
});

test('more is green +N, less is red −N, equal is =', () => {
  assert.deepStrictEqual(plain(P.compare('Monsters slain', 731, 1204)), { text: '+473', cls: 'up', title: 'You: 1,204 (473 more)' });
  assert.deepStrictEqual(plain(P.compare('Duels won', 25, 12)), { text: '−13', cls: 'down', title: 'You: 12 (13 less)' });
  assert.strictEqual(P.compare('Bosses slain', 18, 18).text, '=');
  assert.strictEqual(P.compare('Mining', 4, null), null);
});

test('martial school ranks compare only within the same school', () => {
  const bowN = { name: 'Bow', rank: 1, title: 'Novice' }, bowA = { name: 'Bow', rank: 3, title: 'Apprentice' }, dag = { name: 'Dagger', rank: 5, title: 'Adept' };
  assert.deepStrictEqual(plain(P.compare('school', 1, 3, { mySchool: bowA, theirSchool: bowN })), { text: '+2 ranks', cls: 'up', title: 'You: Bow · Apprentice (2 more)' });
  const other = P.compare('school', 1, 5, { mySchool: dag, theirSchool: bowN });
  assert.strictEqual(other.cls, 'eq'); assert.strictEqual(other.text, 'You: Dagger · Adept');
});

test("Adventurers' Guild ranks F → S", () => {
  assert.deepStrictEqual(plain(P.GUILD_RANKS), ['F', 'E', 'D', 'C', 'B', 'A', 'S']);
  assert.strictEqual(P.compare('rank', 0, 1).text, '+1 rank');
  assert.strictEqual(P.compare('rank', 6, 2).text, '−4 ranks');
});
