/* Player context: one storage record in, one Player context out, and the advice calculations take it as their input.
 * Tests go in through the two seams only: a storage-record fixture becomes a Player context, which is given to advice. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load, plain } = require('./load');
const FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/bosses.js', 'shared/depths.js', 'shared/nextup.js', 'shared/planner.js', 'shared/api.js', 'shared/playercontext.js'];
const fresh = () => load(FILES);

// a player standing on The Sunken Coast, with a horse (8 min on foot shown as 6 min 48s), whose gold is only in the snapshot
const RECORD = () => ({
  nt_snap: { level: 20, gold: 5000, bars: {} },
  nt_here: { node: 'coast', at: 1 },
  nt_travel: { f: 0.85, at: 1 },
  nt_monsters: {
    'Barkskin Troll': { courage: 6, win: 1, gMin: 1100, gMax: 2300, xp: 10, lvl: 19 },
    'Giant Shore Crab': { courage: 6, win: 1, gMin: 100, gMax: 200, xp: 90, lvl: 21 },
  },
  nt_fights: {},
  nt_inventory: { items: [] },
});

test('here, horse travel and gold only in the snapshot all reach "Next up"', () => {
  const S = fresh();
  const P = S.NT.planner.plan(S.NT.playerContext.build(RECORD()));
  assert.match(P.recs[0].title, /^Bank your 5000g/);
  const gold = P.recs.find((r) => /^Best gold: Barkskin Troll/.test(r.title));
  assert.equal(gold.walk, '6 min 48s from the city');
  const xp = P.recs.find((r) => /^Best XP: Giant Shore Crab/.test(r.title));
  assert.equal(xp.walk, 'you’re here');
});

// Fieldstone is on keep-all, Rabbit Pelt is set aside in the Bank, Oak Log is neither; all three are cheap enough to flip
// (no sales yet, so only a flip could be a deal)
const STOCK = () => {
  const row = (name) => ({ name, qty: 22, category: 'Materials', tradable: true });
  const price = (id, name) => [id, { id, name, shop: 100, cheapest: 5 }];
  return {
    nt_inventory: { items: [row('Fieldstone'), row('Rabbit Pelt'), row('Oak Log')] },
    nt_keepall: ['Fieldstone'],
    nt_bank: { jump: [], later: [{ name: 'Rabbit Pelt', qty: 22 }] },
    nt_prices: Object.fromEntries([price('1', 'Fieldstone'), price('2', 'Rabbit Pelt'), price('3', 'Oak Log')]),
  };
};

test('an item in the Bank or on keep-all gets no sell advice and is never a flip', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build(STOCK());
  const sell = Object.fromEntries(pc.inv.items.map((it) => [it.name, S.NT.items.advise(it, pc).sell]));
  // Oak Log: 10 kept for gathering orders, 10 worth keeping for later Rank 3 weapons (0.60: issue #20), 2 to sell
  assert.deepStrictEqual(plain(sell), { Fieldstone: 0, 'Rabbit Pelt': 0, 'Oak Log': 2 });
  assert.deepStrictEqual(plain(S.NT.findDeals(pc.prices, pc).map((d) => d.p.name)), ['Oak Log']);
});

test('the Player context says which items are not for sale: on keep-all or set aside in the Bank', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build(STOCK());
  const names = ['Fieldstone', 'Rabbit Pelt', 'Oak Log', 'Unknown Item'];
  assert.deepStrictEqual(names.filter((n) => pc.notForSale(n)), ['Fieldstone', 'Rabbit Pelt']);
});

// The View reads the background does for deals: which item pages it reads after a Marketplace read, so a deal it suggests rests on real sales
const SCAN = () => {
  const price = (id, name, extra) => [id, { id, name, shop: 100, cheapest: 50, ...extra }];
  return {
    nt_cfg: { dealScan: 6 },
    nt_inventory: { items: [{ id: '4', name: 'Iron Ore', qty: 3, tradable: true }] },
    nt_keepall: ['Fieldstone', 'Moss'],
    nt_bank: { jump: [{ name: 'Rabbit Pelt', qty: 2 }], later: [] },
    nt_prices: Object.fromEntries([
      price('1', 'Fieldstone'), price('2', 'Rabbit Pelt'), price('3', 'Oak Log'), price('4', 'Iron Ore'),
      price('5', 'Copper Ore', { viewAt: 1, viewCheapest: 60 }),   // a cheaper offer since it was last read
      price('6', 'Ash Log', { cheapest: 10 }),                     // under what merchants pay: certain profit, no need to read
      price('7', 'Moss', { cheapest: 10, viewAt: 1 }),             // the same, but on keep-all: never a flip, so read it
    ]),
  };
};

test('the View reads for deals include items you keep in the Bank or on keep-all (a buy deal still counts), never one you own', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build(SCAN());
  const own = pc.inv.items.map((it) => it.id);
  assert.deepStrictEqual(plain(S.NT.viewReadCandidates(pc.prices, pc, own).map((x) => x.p.name)), ['Copper Ore', 'Fieldstone', 'Rabbit Pelt', 'Oak Log', 'Moss']);
});

test('a key outside the key list leaves the Player context as it was; every key in it changes it', () => {
  const S = fresh(), PC = S.NT.playerContext;
  const record = { ...RECORD(), ...STOCK(), nt_ui: { look: 'dark' }, nt_missions: { a: 1 }, nt_icons: {}, nt_lastsync: 1 };
  const base = plain(PC.build(record));
  for (const k of ['nt_ui', 'nt_missions', 'nt_icons', 'nt_lastsync']) {
    assert.ok(!PC.KEYS.includes(k), k);
    assert.deepStrictEqual(plain(PC.build({ ...record, [k]: { changed: true } })), base, k);
  }
  const changed = {
    nt_cfg: { haggler: 4 }, nt_boons: { ranks: { haggler: 2 } }, nt_prices: {}, nt_inventory: { items: [] },
    nt_shops: { at: 7, items: { 9: { id: 9, name: 'Honey Cake', needs: [], stats: [], price: '50g', desc: '+100 focus' } } },
    nt_bank: null, nt_keepall: [], nt_tracked: { x: { name: 'Honey Cake', qty: 1, needs: [] } },
    nt_snap: { level: 21, bars: {} }, nt_fights: { 1: { id: 1, monster: 'Owlbear', won: true } }, nt_monsters: {}, nt_gold: { g: 9 },
    nt_skills: { skills: { Mining: { level: 3 } } }, nt_guild: { at: 1 }, nt_train: { prog: 1.25 }, nt_cal: { base: 2 },
    nt_goals: { prio: ['gold'] }, nt_travel: { f: 0.5 }, nt_here: { node: 'wildwood' }, nt_bankgold: { g: 500, at: 1796479200000 },
    nt_bosslog: { wakes: {} }, nt_depths: { at: 1 }, nt_home: { name: 'Townhouse' }, nt_pack: { used: 1, slots: 5 }, nt_jumprun: { steps: [], i: 0 },
    nt_api: { 'training||': { at: 1, data: { days: [{ date: '2026-12-24', sessions: 50, focus_spent: 100 }] } } },
    nt_stables: { riding: { kind: 'regular', tier: 1 }, owned: { regular: 1 } }, nt_trips: [{ from: 'city', to: 'wildwood', at: 1 }], nt_arms: { stats: {}, weapon: null, pieces: [] }, nt_terr: { held: { Gravemoor: 1 } },
  };
  assert.deepStrictEqual([...PC.KEYS].sort(), Object.keys(changed).sort());
  for (const k of PC.KEYS) assert.notDeepStrictEqual(plain(PC.build({ ...record, [k]: changed[k] })), base, k);
});

test('the shared scripts keep no advice state: there is nothing to prime, so no setter is left', () => {
  const S = fresh(), I = S.NT.items, B = S.NT_BESTIARY, P = S.NT.planner;
  const gone = { NT: [S.NT, ['setMarketOpts', 'MKT']], items: [I, ['useCatalog', 'USES', 'setBank', 'setKeepAll', 'setTracked', 'setHave', 'TRACKED']],
    NT_BESTIARY: [B, ['setTravel']], planner: [P, ['setFocusPoints']] };
  for (const [where, [mod, names]] of Object.entries(gone)) for (const n of names) assert.ok(!(n in mod), `${where}.${n} is gone`);
});

test('the Haggler rank counts from the setting or the Boons page, whichever is higher, in tax and sell advice', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build({ nt_cfg: { haggler: 2 }, nt_boons: { ranks: { haggler: 4 } } });
  assert.equal(S.NT.taxRate(pc), 0.03);
  assert.equal(S.NT.sellNow({ name: 'Oak Log', shop: 10, buyOrder: 100 }, null, pc), 97);   // a 100g buy order after 3% tax
});

test('one Player context can be reused: "Next up" does not change it', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build({ ...RECORD(), ...STOCK() });
  const before = plain(pc);
  const first = plain(S.NT.planner.plan(pc).recs.map((r) => r.title));
  assert.deepStrictEqual(plain(pc), before);
  assert.deepStrictEqual(plain(S.NT.planner.plan(pc).recs.map((r) => r.title)), first);
});

// the shops sell a sword made from a material the wiki tables don't know
const SHOPS = () => ({ nt_shops: { at: 7, items: { 9: { id: 9, name: 'Moonlit Blade', shop: 'blacksmith', path: 'shops/blacksmith', price: '900g',
  needs: [{ name: 'Moonlit Feather', qty: 4 }], stats: [] } } } });

test('the hub\'s full item list knows the materials the shop catalogue in the Player context uses', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build(SHOPS());
  const row = S.NT.items.allItems(null, pc).find((x) => x.name === 'Moonlit Feather');
  assert.ok(row, 'Moonlit Feather is listed');
  assert.deepStrictEqual(plain(row.uses.map((u) => u.use)), ['Moonlit Blade']);
  assert.ok(!S.NT.items.allItems(null, S.NT.playerContext.build({})).some((x) => x.name === 'Moonlit Feather'));
});

test('the farming list comes from the tracked recipes and owned items in the Player context', () => {
  const S = fresh();
  const pc = S.NT.playerContext.build({
    nt_tracked: { 9: { name: 'Moonlit Blade', qty: 2, needs: [{ name: 'Moonlit Feather', qty: 4 }] } },
    nt_inventory: { items: [{ name: 'Moonlit Feather', qty: 3 }] },
  });
  const farm = S.NT.items.farmList({ have: pc.have, pc });
  assert.deepStrictEqual(plain(farm.map((f) => [f.name, f.qty, f.have, f.miss, f.for])), [['Moonlit Feather', 8, 3, 5, ['Moonlit Blade']]]);
});

// the in-game window keeps one Player context over its storage cache, which changes under it
test('a kept Player context is reused until a key in the key list changes', () => {
  const S = fresh(), cache = RECORD();
  const kept = S.NT.playerContext.keep(cache);
  const first = kept.get();
  assert.strictEqual(kept.get(), first);

  cache.nt_ui = { theme: 'dark' }; kept.changed(['nt_ui']);
  assert.strictEqual(kept.get(), first);

  cache.nt_keepall = ['Fieldstone']; kept.changed(['nt_keepall']);
  const second = kept.get();
  assert.notStrictEqual(second, first);
  assert.deepStrictEqual(plain(second.keepAll), ['Fieldstone']);
  assert.strictEqual(kept.get(), second);
});

test('focus per session: the Player API first, then the Training Hall estimate, else 2.5 (25 Dec 2026)', () => {
  const S = fresh(), PC = S.NT.playerContext, NT = S.NT;
  assert.deepStrictEqual(plain(PC.build(RECORD()).fps), { per: 2.5, src: null });
  const api = { 'training||': { at: 1, data: { days: [{ date: '2026-12-23', sessions: 40, focus_spent: 90 }, { date: '2026-12-24', sessions: 40, focus_spent: 90 }] } } };
  assert.deepStrictEqual(plain(PC.build({ ...RECORD(), nt_api: api }).fps), { per: 2.25, src: 'api' });
  // the game's own estimate for 1…150 sessions at 1,500 focus, a session using 2 focus
  const m = [0]; for (let k = 0; k < 150; k++) m.push(m[k] + 40 * NT.focusMult(1500 - 2 * k));
  const hall = PC.build({ ...RECORD(), nt_train: { prog: 1, focus: 1500, estM: m } }).fps;
  assert.equal(hall.src, 'hall'); assert.equal(hall.per, 2);
});
