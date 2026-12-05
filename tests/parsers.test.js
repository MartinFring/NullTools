/* Parser tests: every parse* function in shared/core.js (and parseDeeds) runs against a saved page in
 * tests/fixtures/, and its output must match tests/expected/<fixture>.json.
 *
 *   node --test tests/                 run the tests
 *   UPDATE=1 node --test tests/        rewrite the expected JSON after a deliberate parser change –
 *                                      then read the diff before committing it
 *
 * To test against a real page: in the game, save it with Ctrl+S ("Webpage, HTML only") into
 * tests/fixtures/ named after the page (e.g. inventory-2.html), run with UPDATE=1 and check the JSON. */
'use strict';
process.env.TZ = 'UTC';   // fight log and market dates are local times like "4 Dec 2026, 02:43"

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, plain } = require('./load');

const g = load();
const NT = g.NT;
const FIX = path.join(__dirname, 'fixtures');
const EXP = path.join(__dirname, 'expected');
const UPDATE = !!process.env.UPDATE;

// fixture file name (without .html, and without a -suffix) → how to parse it
const PARSERS = {
  'home': (h) => NT.parseSnapshot(h),
  'logged-out': (h) => NT.parseSnapshot(h),
  'fight-log': (h) => NT.parseFightLog(h),
  'inventory': (h) => NT.parseInventory(h),
  'market': (h) => ({ list: NT.parseMarketList(h), goldOnHand: NT.parseGoldOnHand(h) }),
  'market-view': (h) => NT.parseMarketView(h),
  'adventurers-guild': (h) => NT.parseGuild(h),
  'shop': (h, name) => {
    const page = NT.SHOP_PAGES.find((p) => name === 'shop-' + p[0] || name.startsWith('shop-' + p[0] + '-')) || NT.SHOP_PAGES[0];
    return { items: NT.parseShop(h, page), goldOnHand: NT.parseGoldOnHand(h) };
  },
  'boons': (h) => NT.parseBoons(h),
  'training-hall': (h) => NT.parseTraining(h),
  'gathering': (h) => NT.parseGathering(h),
  'deeds': (h) => NT.deeds.parseDeeds(h),
};
// longest key first, so "market-view-empty" picks market-view, not market
const KEYS = Object.keys(PARSERS).sort((a, b) => b.length - a.length);
const parserFor = (name) => KEYS.find((k) => name === k || name.startsWith(k + '-'));

const fixtures = fs.readdirSync(FIX).filter((f) => f.endsWith('.html')).sort();

test('every fixture has a parser', () => {
  const orphans = fixtures.filter((f) => !parserFor(f.replace(/\.html$/, '')));
  assert.deepEqual(orphans, [], 'name fixtures after a key in PARSERS');
});

test('every page parser has a fixture', () => {
  const missing = KEYS.filter((k) => !fixtures.some((f) => parserFor(f.replace(/\.html$/, '')) === k));
  assert.deepEqual(missing, []);
});

for (const file of fixtures) {
  const name = file.replace(/\.html$/, '');
  const key = parserFor(name);
  if (!key) continue;
  test(`${key} ← fixtures/${file}`, () => {
    const html = fs.readFileSync(path.join(FIX, file), 'utf8');
    const got = plain(PARSERS[key](html, name));
    const expFile = path.join(EXP, name + '.json');
    if (UPDATE || !fs.existsSync(expFile)) {
      fs.mkdirSync(EXP, { recursive: true });
      fs.writeFileSync(expFile, JSON.stringify(got, null, 2) + '\n');
      if (!UPDATE) assert.fail(`wrote new expected/${name}.json – check it, then run again`);
      return;
    }
    assert.deepEqual(got, JSON.parse(fs.readFileSync(expFile, 'utf8')));
  });
}
