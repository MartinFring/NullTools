/* NullTools – deed nudges: deed progress you would otherwise lose or miss (spec: docs/superpowers/specs/2026-12-19-deed-nudges-design.md).
 * Pure rules + "seen" history (grounds hunted, bosses slain, supply kinds used, items sold), fed from the fight log,
 * game pages and, for supporters, the Player API. Shown only in Goals › Deeds and as one-line page hints. */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  NT.KEYS.deedSeen = 'nt_deedseen';

  const emptySeen = () => ({ grounds: {}, bosses: {}, kinds: {}, sold: {}, everDone: {}, ignored: {}, apiAt: 0 });
  const fill = (s) => Object.assign(emptySeen(), s || {});

  // wiki/consumables: the five kinds for Well Supplied. Meals and the Dawnbreak Elixir are none of them.
  const KINDS = {
    draught: ['Minor Healing Draught', 'Greater Healing Draught', 'Superior Healing Draught', 'Elixir of Life'],
    salve: ['Healing Salve', 'Nettle Poultice', "Healer's Balm", 'Ashlily Unguent'],
    ale: ['Liquid Courage', 'Bramble Ale', 'Sunscorch Grog', 'Stormbrew Mead'],
    tonic: ['Stamina Tonic', 'Heartwood Tonic', 'Hydrablood Tonic', 'Phoenixfire Tonic'],
    sweet: ['Honey Cake', 'Sugared Plums', 'Candied Figs', 'Spiced Marzipan', 'Starfall Sugarwork', 'Festival Ticket', "Founders' Feast Invitation"],
  };
  const KIND_OF = {};
  for (const [k, names] of Object.entries(KINDS)) for (const n of names) KIND_OF[n.toLowerCase()] = k;
  const supplyKind = (name) => KIND_OF[String(name || '').replace(/^Yuletide\s+/i, '').trim().toLowerCase()] || null;

  function addMonster(s, name) {
    const m = B.findMonster(name);
    if (!m) return;                                   // event thieves, Depths foes: not a hunting ground
    if (m.boss) s.bosses[m.name] = 1; else s.grounds[m.region] = 1;
  }
  function addFights(seen, fights) {
    const s = fill(seen);
    for (const f of fights || []) if (f && f.won && f.monster) addMonster(s, f.monster);
    return s;
  }
  const days = (ans) => (ans && ans.ok === true && ans.data && typeof ans.data === 'object' ? Object.values(ans.data) : []);
  function addApi(seen, { hunting, consumables } = {}) {
    const s = fill(seen);
    for (const d of days(hunting)) {
      for (const n of Object.keys(d?.slain || {})) addMonster(s, n);
      for (const n of Object.keys(d?.bosses || {})) addMonster(s, n);
    }
    for (const d of days(consumables)) for (const n of Object.keys(d || {})) { const k = supplyKind(n); if (k) s.kinds[k] = 1; }
    return s;
  }
  function addDeeds(seen, deeds) {
    const s = fill(seen);
    for (const d of Object.values(deeds || {})) if (d && d.done && d.id) s.everDone[d.id] = 1;
    return s;
  }

  NT.deedNudges = { emptySeen, supplyKind, KINDS, addFights, addApi, addDeeds };
})(self);
