/* Fight times: the game writes them in its own time (UTC), wherever the player's computer is */
'use strict';
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');
const NT = load(['shared/core.js']).NT;
const AT = Date.UTC(2026, 11, 5, 11, 42);
const html = '<table class="table fight-table"><tr><td><img src="a.png" title="Hungry Wolf"> Hungry Wolf<div>Whispering Wildwood</div></td><td>Won</td><td>9g</td><td title="5 Dec 2026, 11:42">2h ago</td><td><a href="fight?b=1">Report</a></td></tr></table>';

test('a fight is stored at the time it really happened', () => assert.equal(NT.parseFightLog(html).rows[0].ts, AT));
test('fights stored in local time before are moved once', () => {
  const f = { items: [], ts: Date.parse('5 Dec 2026 11:42') };
  assert.notEqual(f.ts, AT);
  assert.ok(NT.repairFight(f)); assert.equal(f.ts, AT);
  assert.equal(NT.repairFight(f), false); assert.equal(f.ts, AT);
});
test('a freshly read fight is left alone', () => { const f = NT.parseFightLog(html).rows[0]; assert.equal(NT.repairFight(f), false); assert.equal(f.ts, AT); });
