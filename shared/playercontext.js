/* NullTools – Player context: everything NullTools knows about the player that advice depends on, built from one
 * storage record (what chrome.storage.local.get gives for KEYS). Plain data in, plain data out (plus the lookups the
 * planner needs). Advice reads nothing else – there is no shared state to prime – and never changes it, so one Player
 * context can be built once and reused.
 *
 *   NT.playerContext.KEYS          storage keys it reads – a change to any other key leaves the Player context as it was
 *   NT.playerContext.build(record) the Player context
 *   NT.playerContext.keep(record)  one Player context kept over a record that changes in place (the in-game window's
 *                                  storage cache): get() builds it on first use and then reuses it; changed(keys) says
 *                                  which keys changed, and only a key in KEYS makes the next get() build it again
 *
 * Advice requires it: NT.planner.plan(pc), NT.items.advise(item, pc), NT.sellPlan(p, inv, pc, qty),
 * NT.sellNow / sellUnit (p, inv, pc), NT.dealFor(p, pc), NT.findDeals(prices, pc), NT.taxRate(pc), NT.marketValue(p, pc),
 * NT.undercutFor(ask, mine, p, pc), NT_BESTIARY.travelLabel / travelMin (region, pc).
 *
 * pc.notForSale(name) is the one place that says an item is on keep-all or set aside in the Bank: never suggested for
 * sale or as a flip (a buy deal on it still counts). pc.kept[name] (keep-all) and pc.bankReserved[name] (quantity set aside) are the parts. */
(function (g) {
  'use strict';
  const NT = g.NT, B = g.NT_BESTIARY;
  const K = NT.KEYS;

  const KEYS = [K.cfg, K.boons, K.prices, K.inventory, K.shops, 'nt_bank', K.keepAll, K.tracked, K.snap, K.fights,
    K.mons, K.gold, K.skills, K.guild, K.train, K.cal, K.goals, 'nt_travel', 'nt_here', 'nt_bankgold',
    'nt_bosslog', 'nt_depths', 'nt_pack', 'nt_jumprun', 'nt_api', K.home, 'nt_stables', 'nt_trips', 'nt_arms', 'nt_terr'];

  function build(record) {
    const r = record || {};
    const cfg = NT.mergeCfg(r[K.cfg]);
    const boons = r[K.boons] || null;
    const snap = r[K.snap] || {};
    const inv = r[K.inventory] || null;
    const catalog = r[K.shops] || null;
    const prices = r[K.prices] || {};

    // market settings, the Haggler rank from the setting or the synced Boons page (whichever is higher), resolved once
    const haggler = Math.min(10, Math.max(0, +cfg.haggler || 0, +(boons?.ranks?.haggler || 0)));
    const market = { cap: cfg.priceCap ?? 3, outlier: cfg.priceOutlier ?? 10, haggler, tax: Math.round(1000 * (0.05 - 0.005 * haggler)) / 1000 };

    // indexes: prices and inventory rows by item name, what you own
    const priceBy = {}; for (const p of Object.values(prices)) if (p?.name) priceBy[p.name] = p;
    const invBy = {}, have = inv?.items ? {} : null;
    for (const it of inv?.items || []) invBy[it.name] = it;
    // event copies ("Yuletide Stormbrew Mead") count as the usual item too (wiki: Realm Events)
    if (have) Object.assign(have, NT.items.haveOf(inv.items));

    // Bank: pinned for the next jump and "later" items are set aside (sale is ignored, as before)
    const bank = r.nt_bank || null, bankReserved = {};
    for (const e of [...(bank?.jump || []), ...(bank?.later || [])]) bankReserved[e.name] = (bankReserved[e.name] || 0) + (e.qty || 0);
    const keepAll = Array.isArray(r[K.keepAll]) ? r[K.keepAll].slice() : [];
    const kept = {}; for (const n of keepAll) kept[n] = true;

    // recipes: the shop catalog, else the wiki recipes (as the hub did)
    const recipes = catalog?.items && Object.keys(catalog.items).length
      ? Object.values(catalog.items).map((it) => ({ ...it, effect: NT.items.shortEffect(it) }))
      : NT.items.wikiRecipes();

    // what you can spend: the game takes the gold you carry first, then your Bank (wiki: shops, lodgings, training hall,
    // marketplace). NullTools only sees the Bank when you open it, so an amount older than a week no longer counts.
    const gold = r[K.gold]?.g ?? snap.gold ?? null, bg = r.nt_bankgold;
    const bankGold = bg?.g != null && Date.now() - (bg.at || 0) < 7 * 86400e3 ? bg.g : null;

    const pc = {
      cfg, market, boons, snap, inv, catalog, prices, recipes,
      gold, bankGold, funds: gold == null && bankGold == null ? null : (gold || 0) + (bankGold || 0),   // gold = carried only
      fights: r[K.fights] || {}, monsters: r[K.mons] || {}, skills: r[K.skills]?.skills || {},
      guild: r[K.guild] || null, train: r[K.train] || null, cal: r[K.cal] ? { ...r[K.cal], base: NT.calBase(r[K.cal], r[K.boons]?.ranks?.discipline) } : null, goals: r[K.goals] || null,
      here: r.nt_here || null, bossLog: r.nt_bosslog || null, depths: r.nt_depths || null, pack: r.nt_pack || null, jumpRun: r.nt_jumprun || null, travelSpeed: B.speedOf(r.nt_travel, boons),
      tracked: r[K.tracked] || {}, have, bank, bankReserved, keepAll, kept,
      home: r[K.home] || null, gear: NT.items.gearOfInv(inv),   // your home (Lodgings page) and the gear you wear (Inventory)
      stables: r.nt_stables || null, trips: Array.isArray(r.nt_trips) ? r.nt_trips : [], arms: r.nt_arms || null, terr: r.nt_terr || null,   // your horses (Stables page) and journeys seen
      uses: NT.items.usesFor(catalog),
      priceBy, invBy,
    };
    // what selling really brings (no inflated asks), and the best market estimate – the planner's two lookups
    // qty: how many you'd sell at once, so one buyer who wants a single piece doesn't set the price of a whole haul
    pc.valueOf = (n, qty = 1) => (qty > 1 ? Math.max(0, NT.sellPlan(priceBy[n], invBy[n], pc, qty).each) : NT.sellNow(priceBy[n], invBy[n], pc));
    pc.priceOf = (n) => NT.marketValue(priceBy[n], pc);
    // focus one training session uses: Player API, else the Training Hall's own estimate, else 2.5 (25 Dec 2026)
    pc.fps = NT.focusPerSession ? NT.focusPerSession(pc.train, r.nt_api) : { per: 2.5, src: null };
    /* a material in a booster kit (25 Dec 2026, ansjo): its market price when real trades back it (at least 3 sold in a
     * week, not an empty ask), else what a merchant pays. `real` says whether you could buy it on the market. */
    pc.matPrice = (n) => {
      const p = priceBy[n], a = p && (p.sales || p.hist || p.shop) ? NT.assessMarket(p, pc) : null;
      const real = !!(a && a.fair != null && a.value != null && a.sold7 >= 3 && !a.phantom);
      return { each: real ? a.value : (NT.merchantPrice(p, invBy[n]) || 0), real };
    };
    // an item on keep-all or set aside in the Bank is never suggested for sale or as a flip (a buy deal still counts)
    pc.notForSale = (n) => !!kept[n] || (bankReserved[n] || 0) > 0;
    return pc;
  }

  const OWN = new Set(KEYS);
  function keep(record) {
    let pc = null;
    return {
      get: () => pc || (pc = build(record)),
      changed(keys) { for (const k of keys) if (OWN.has(k)) { pc = null; return; } },
    };
  }

  NT.playerContext = { KEYS, build, keep };
})(typeof self !== 'undefined' ? self : this);
