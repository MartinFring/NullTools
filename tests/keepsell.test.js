/* Keep or sell per item (Plan part 1, issue #20): what you need now and in your next step is added up and kept; what a
 * later use needs is "Worth keeping", never offered for sale and never in the sell totals. Tested at one seam: a Player
 * context built from a storage record, then the item advice and the summary every screen shares. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, PC_FILES } = require('./load');
const S = load(PC_FILES);
const I = S.NT.items;

const row = (name, qty, extra = {}) => ({ name, qty, category: 'Materials', tradable: true, ...extra });
const bow = (rank) => ({ name: 'Some Bow', qty: 1, type: 'weapon', category: 'Weapon', equipped: true, gear: { type: 'Bow', rank } });
const sword = (rank) => ({ name: 'Some Sword', qty: 1, type: 'weapon', category: 'Weapon', equipped: true, gear: { type: 'Sword & Shield', rank } });
// a Player context from a storage record: what you carry, your home, your gathering levels, your tracked recipes
function pcWith({ items = [], home, skills, tracked, keepAll } = {}) {
  const r = { nt_inventory: { items } };
  if (home) r.nt_home = home;
  if (skills) r.nt_skills = { skills };
  if (tracked) r.nt_tracked = tracked;
  if (keepAll) r.nt_keepall = keepAll;
  return S.NT.playerContext.build(r);
}
const advise = (it, opts) => I.advise(it, pcWith({ ...opts, items: [it, ...(opts.items || [])] }));
const townhouse = (built = {}) => ({ v: 2, name: 'Townhouse', built: { study: false, garden: false, bathhouse: false, staff: false, ...built } });
const WOOD_PAST_OAK = { Woodcutting: { level: 35 } };   // best open spot: Driftwood, so no gathering order for Oak Log

test('next-step needs are added up: Rank 3 bow 8 + Townhouse improvements 180 = keep 188', () => {
  const a = advise(row('Oak Log', 300), { items: [bow(2)], home: townhouse(), skills: WOOD_PAST_OAK });
  assert.equal(a.keep, 188); assert.equal(a.reserve, 188);
  assert.ok(a.why.some((w) => /Townhouse improvements/.test(w) && /180/.test(w)));
  assert.ok(a.why.some((w) => /Rank 3 bow/.test(w)));
});

test('only improvements not yet built count', () => {
  const a = advise(row('Oak Log', 300), { items: [bow(2)], home: townhouse({ study: true, garden: true }), skills: WOOD_PAST_OAK });
  assert.equal(a.keep, 8 + 45 + 75);
});

test('every improvement built: the home no longer holds its wood', () => {
  const a = advise(row('Oak Log', 300), { items: [bow(2)], home: townhouse({ study: true, garden: true, bathhouse: true, staff: true }), skills: WOOD_PAST_OAK });
  assert.equal(a.keep, 8);
});

test("the next home's improvement wood is worth keeping, not sold and not kept", () => {
  const a = advise(row('Driftwood', 300), { home: townhouse(), skills: { Woodcutting: { level: 25 } } });
  assert.equal(a.keep, 0); assert.equal(a.worth, 211); assert.equal(a.sell, 89);
  assert.ok(a.why.some((w) => /Worth keeping/i.test(w) && /Merchant's House/.test(w)));
});

test('only later uses: never "Safe to sell", the label says what it is worth keeping for', () => {
  const a = advise(row('Driftwood', 100), { home: townhouse(), skills: { Woodcutting: { level: 25 } } });
  assert.equal(a.sell, 0); assert.equal(a.worth, 100);
  assert.match(a.label, /^Worth keeping: used later for Merchant's House improvements/);
  assert.doesNotMatch(a.label, /Safe to sell/);
});

test('no home read yet: the Cot, with the Room improvements as a later use', () => {
  const a = advise(row('Ash Log', 50), { skills: { Woodcutting: { level: 15 } } });
  assert.equal(a.keep, 0); assert.equal(a.worth, 50);
  assert.match(a.label, /Room at the Copper Kettle/);
});

test('guild hall use is shown on logs and changes no numbers', () => {
  const a = advise(row('Birch Log', 500), { items: [sword(3)], home: townhouse({ study: true, garden: true, bathhouse: true, staff: true }), skills: { Woodcutting: { level: 25 } } });
  assert.ok(a.why.some((w) => /guild hall \(level 2: 240 per upgrade\)/.test(w)));
  assert.equal(a.keep, 0); assert.equal(a.worth, 6); assert.equal(a.sell, 494);   // 6: a Rank 2 bow, later for a melee user
});

test('gathering orders only ask for the material of each skill\'s best open spot', () => {
  const mining15 = { Mining: { level: 15 } };
  assert.equal(advise(row('Fieldstone', 30), { skills: mining15 }).sell, 30);
  const cu = advise(row('Copper Ore', 100), { items: [sword(2)], skills: mining15 });
  assert.ok(cu.why.some((w) => /Guild gathering orders/.test(w)));
});

test('gathering level not known yet: every gathered material keeps 10 for orders, as before', () => {
  assert.equal(advise(row('Fieldstone', 30), {}).keep, 10);
});

test('a melee user keeps no bow materials: they are worth keeping for later', () => {
  const a = advise(row('Goat Horn', 20), { items: [sword(1)] });
  assert.equal(a.keep, 0); assert.equal(a.worth, 12); assert.equal(a.sell, 8);
});

test('a bow user keeps the next bow rank only; the ranks after it are later', () => {
  const a = advise(row('Goat Horn', 20), { items: [bow(1)] });
  assert.equal(a.keep, 2); assert.equal(a.worth, 10); assert.equal(a.sell, 8);
});

test('gear not seen yet: the next rank of every weapon type counts as the next step', () => {
  const a = advise(row('Goat Horn', 20), {});
  assert.equal(a.keep, 2); assert.equal(a.worth, 10);   // Rank 2 bow now; Rank 3 and 5 bows later
  const cu = advise(row('Copper Ore', 100), { skills: { Mining: { level: 25 } } });
  assert.equal(cu.keep, 8 + 12 + 24);                    // Rank 2 weapon, Tier 2 medium and heavy armour sets
});

test('a tracked recipe that is also a next-step need is counted once', () => {
  const tracked = { 'Rank 3 bow': { name: 'Rank 3 bow', qty: 1, needs: [{ name: 'Oak Log', qty: 8 }] } };
  const a = advise(row('Oak Log', 300), { items: [bow(2)], home: townhouse(), skills: WOOD_PAST_OAK, tracked });
  assert.equal(a.keep, 188);
});

test('keep all, boss trophies and items with no known use are unchanged', () => {
  assert.equal(advise(row('Driftwood', 100), { home: townhouse(), keepAll: ['Driftwood'] }).label, 'Keep all (your choice)');
  assert.match(advise(row("Grimtusk's Tusk", 1, { category: 'Loot' }), {}).label, /Safe to sell/);
  assert.match(advise(row('Mystery Pebble', 3), {}).label, /No known use/);
});

test('summary: worth-keeping stock is not in what you can sell for', () => {
  const pc = pcWith({ items: [row('Driftwood', 300), row('Fieldstone', 30), bow(2)], home: townhouse(), skills: { Woodcutting: { level: 25 }, Mining: { level: 15 } } });
  const s = I.summary(pc);
  assert.equal(s.sellN, 2);                       // Fieldstone and the 89 spare Driftwood
  assert.equal(s.worthN, 1);                      // Driftwood
  assert.equal(typeof s.sellGold, 'number');
  const keepFor = I.summary(pcWith({ items: [row('Oak Log', 300), bow(2)], home: townhouse(), skills: WOOD_PAST_OAK }));
  assert.equal(keepFor.needN, 1);
});

// the gear you wear, read from Inventory rows (markup as seen live on 25 Dec 2026, trimmed)
test('the Inventory reader picks up the weapon type and rank, and the armour weight', () => {
  const html = `<div class="item-row equipped" id="item-12" data-type="weapon" data-suggest-name="Steel Greatsword" data-suggest-meta="×1 · Weapon">
    <div class="item-info"><b>Steel Greatsword</b> <span class="tag tag-good">Equipped</span>
    <div class="muted small">Balanced, sharp and dependable, swung with both hands. · Greatsword rank 1 · +20% Strength</div></div>
    <div class="item-actions"></div></div>
    <div class="item-row equipped" id="item-166" data-type="armor" data-suggest-name="Quilted Cap" data-suggest-meta="×1 · Armour">
    <div class="item-info"><b>Quilted Cap</b> <span class="tag tag-good">Equipped</span>
    <div class="muted small">Head armour of quilted cloth. · <img alt="🪖"> Head · <img alt="🧥"> Light  · <img alt="💨"> +3% Evasion</div></div>
    <div class="item-actions"></div></div>
    <div class="item-row" id="item-13" data-type="weapon" data-suggest-name="Watch Blade" data-suggest-meta="×1 · Weapon">
    <div class="item-info"><b>Watch Blade</b><div class="muted small">· Sword &amp; Shield rank 3 ·</div></div><div class="item-actions"></div></div>`;
  const items = S.NT.parseInventory(html);
  const by = Object.fromEntries(items.map((i) => [i.name, i]));
  assert.deepStrictEqual({ ...by['Steel Greatsword'].gear }, { type: 'Greatsword', rank: 1 });
  assert.deepStrictEqual({ ...by['Quilted Cap'].gear }, { weight: 'light' });
  assert.deepStrictEqual({ ...by['Watch Blade'].gear }, { type: 'Sword & Shield', rank: 3 });
  const g = I.gearOfInv({ items });
  assert.equal(g.weapon.group, 'greatsword'); assert.equal(g.weight, 'light');
});

test('a rank you already have is no longer a use: a Rank 2 bow user keeps Rank 3, Rank 5 is later, Rank 2 is gone', () => {
  const a = advise(row('Goat Horn', 20), { items: [bow(2)] });
  assert.equal(a.keep, 4); assert.equal(a.worth, 6); assert.equal(a.sell, 10);
});
