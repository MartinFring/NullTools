/* NullTools – bestiary (from https://www.nullvald.com/wiki/bestiary): hunting grounds, monster and boss levels */
(function (g) {
  'use strict';
  const REGIONS = [
    { name: 'Nullvald Outskirts', min: 1, max: 10, boss: ['Grimtusk the Boar King', 3],
      monsters: 'Field Rat:1,Orchard Wasp Swarm:2,Stray Dog:3,Turnip Thief:3,Feral Boar:4,Roadside Footpad:5,Hungry Wolf:6,Living Scarecrow:7,Drainage Slime:8,Old Mill Spider:8,Bandit Captain:9,Goblin Raid Leader:10' },
    { name: 'Whispering Wildwood', min: 10, max: 32, boss: ['The Thornmother', 19],
      monsters: 'Razorback Hare:10,Bramble Sprite:11,Grey Wolf:12,Mossback Boar:13,Fey Trickster:14,Webweaver Spider:15,Thornback Bear:16,Wild Huntsman:17,Will-o\'-Wisp:18,Barkskin Troll:19,Owlbear:20,Dryad Warden:21,Moonfang Wolf:21,Hollow Stag:22,Rotroot Treant:23,Fey Knight:24,Glade Wyrmling:25,Elder Treant:26,Shadowcat Matriarch:27,Briar Colossus:28,Fey Duke of Thorns:29,Ancient Greenwyrm:30,The Wild Hunt:31,Avatar of the Deepwood:32' },
    { name: 'The Sunken Coast', min: 21, max: 43, boss: ['Captain Saltbones', 32],
      monsters: 'Giant Shore Crab:21,Storm Gull Flock:22,Thunder Eel:23,Wrecker Bandit:24,Giant Clam:25,Saltmarsh Croc:26,Merrow Raider:27,Drowned Sailor:28,Reef Shark:29,Siren:30,Coral Golem:31,Pirate Captain:32,Giant Octopus:32,Sea Hag:33,Lighthouse Wraith:34,Shellback Behemoth:35,Abyssal Angler:36,Storm Serpent:37,Ghost Ship Crew:38,Leviathan Calf:39,Drowned Priestess:40,Kraken Spawn:41,Dread Admiral:42,The Deep One:43' },
    { name: 'Mirefen Marsh', min: 32, max: 54, boss: ['Grandmother Greymire', 45],
      monsters: 'Giant Bog Leech:32,Bloated Marsh Toad:33,Bloodfly Swarm:34,Fenland Goblin:35,Mire Imp:36,Swamp Adder:37,Bog Zombie:38,Lizardfolk Hunter:39,Fen Wisp:40,Mire Troll:41,Plague Rat King:42,Bog Hag:43,Razorwing Dragonfly:43,Hydra Hatchling:44,Fen Shambler:45,Lizardfolk Shaman:46,Rotting Ogre:47,Marsh Basilisk:48,Plague Bearer:49,Swamp Hydra:50,Hag Coven Mother:51,Mirefen Behemoth:52,Herald of the Drowned God:53,Ancient Black Dragon:54' },
    { name: 'Sunscorch Expanse', min: 43, max: 65, boss: ['The Sand Pharaoh', 58],
      monsters: 'Armoured Dune Beetle:43,Sand Viper:44,Jackal Pack:45,Dust Bandit:46,Giant Scorpion:47,Vulture Flock:48,Sand Wraith:49,Nomad Raider:50,Tomb Guardian:51,Wrapped Mummy:52,Sandworm:53,Djinn Servant:54,Gnoll Warlord:54,Sphinx Sentinel:55,Scarab Swarm:56,Brass Golem:57,Mummy Priest:58,Phoenix Fledgling:59,Desert Roc:60,Efreet:61,Pharaoh\'s Revenant:62,Great Sandwyrm:63,Sun Sphinx:64,The Burning Mirage:65' },
    { name: 'Gravemoor', min: 54, max: 76, boss: ['The Grave King', 72],
      monsters: 'Grave Rat Swarm:54,Skeletal Warrior:55,Carrion Crow Murder:56,Ghoul:57,Moor Hound:58,Grave Robber:59,Wailing Spirit:60,Skeletal Archer:61,Corpse Eater:62,Cairn Chieftain:63,Bone Golem:64,Vampire Thrall:65,Banshee:65,Death Knight:66,Barrow Ghoul:67,Flesh Abomination:68,Vampire Count:69,Spectral Executioner:70,Lich Lord:71,Dracolich:72,Bone Colossus:73,Wraith Queen:74,The Pale Horseman:75,The Unending Dead:76' },
    { name: 'Frostpeak Reaches', min: 65, max: 87, boss: ['Jarl Frostbeard', 85],
      monsters: 'Snowdrift Stalker:65,Ice Mephit Swarm:66,Frost Wolf:67,Mountain Goat:68,Kobold Miner:69,Snow Leopard:70,Yeti:71,Ice Troll:72,Frost Harpy:73,Glacier Bear:74,Rime Wraith:75,Woolly Mammoth:76,Frost Giant Raider:76,Ice Wyvern:77,Avalanche Elemental:78,Frost Wraith:79,Frost Giant Jarl:80,Frostburrow Worm:81,Crystal Golem:82,White Dragon:83,Icebound Titan:84,Winter Queen\'s Knight:85,Ancient White Wyrm:86,The Endless Winter:87' },
    { name: 'Stormcrag Highlands', min: 76, max: 98, boss: ['Skyrend, the Storm Roc', 100],
      monsters: 'Thunderscale Lizard:76,Thunder Sprite Swarm:77,Hill Goblin Warband:78,Rock Eagle:79,Highland Boar:80,Harpy:81,Stone Giant Youth:82,Griffon:83,Hill Ogre:84,Storm Hawk:85,Highland Wyvern:86,Thunderbird:87,Stone Giant:87,Storm Elemental:88,Cyclops:89,Manticore:90,Storm Giant Herald:91,Lightning Drake:92,Chimera:93,Great Roc:94,Storm Giant:95,Blue Dragon:96,Titan of the Crags:97,The Living Tempest:98' },
    { name: 'Emberveil Wastes', min: 87, max: 100, boss: ['Vulcanor, the Ember Wyrm', 100],
      monsters: 'Cinder Beetle Swarm:87,Greater Fire Imp:88,Ash Hound:88,Salamander:89,Lava Toad:89,Ember Bat:90,Magma Slime:90,Fire Giant Thrall:91,Ash Wraith:92,Obsidian Golem:92,Hellhound:93,Flamewing Drake:93,Ash Revenant:94,Magma Elemental:94,Fire Giant Forgemaster:95,Phoenix:95,Pit Fiend:96,Lava Wyrm:97,Ash Titan:97,Infernal Knight:98,Fire Giant King:98,Crimson Elder Dragon:99,The Molten Colossus:99,Heart of the Mountain:100' },
  ];
  // wiki/travel: minutes on foot from the city (horses and the Wayfarer Boon make it shorter)
  const TRAVEL_MIN = { 'Nullvald Outskirts': 0, 'Whispering Wildwood': 8, 'The Sunken Coast': 12, 'Mirefen Marsh': 16, 'Sunscorch Expanse': 20, Gravemoor: 25, 'Frostpeak Reaches': 30, 'Stormcrag Highlands': 38, 'Emberveil Wastes': 45 };
  // the game's own key for each place (data-node / data-open-node on the Hunting Grounds map)
  const NODE = { 'Nullvald Outskirts': 'outskirts', 'Whispering Wildwood': 'wildwood', 'The Sunken Coast': 'coast', 'Mirefen Marsh': 'mirefen', 'Sunscorch Expanse': 'sunscorch', Gravemoor: 'gravemoor', 'Frostpeak Reaches': 'frostpeak', 'Stormcrag Highlands': 'stormcrag', 'Emberveil Wastes': 'emberveil' };
  const norm = (s) => String(s || '').toLowerCase().replace(/^(the|an?)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const MONSTERS = {};   // norm name -> { name, level, region, boss }
  for (const r of REGIONS) {
    for (const pair of r.monsters.split(',')) {
      const i = pair.lastIndexOf(':');
      const name = pair.slice(0, i);
      MONSTERS[norm(name)] = { name, level: +pair.slice(i + 1), region: r.name };
    }
    MONSTERS[norm(r.boss[0])] = { name: r.boss[0], level: r.boss[1], region: r.name, boss: true };
  }
  const regionByName = (name) => REGIONS.find((r) => norm(r.name) === norm(name) || norm(name).includes(norm(r.name)) || norm(r.name).includes(norm(name)));
  // "Field Rats" → Field Rat, "Turnip Thieves" → Turnip Thief, "Giant Bog Leeches" → Giant Bog Leech
  function findMonster(text) {
    const n = norm(text);
    const tries = [n, n.replace(/ves$/, 'f'), n.replace(/ches$/, 'ch').replace(/shes$/, 'sh'), n.replace(/es$/, ''), n.replace(/s$/, '')];
    for (const t of tries) if (MONSTERS[t]) return MONSTERS[t];
    return null;
  }
  // Gathering spots (https://www.nullvald.com/wiki/gathering): spot, region, level, courage per gather,
  // then skill: material [bonus material]
  const SPOTS = [
    ['Millbrook Fields', 'Nullvald Outskirts', 1, 2, 'Foraging:Wheat Sheaf:Wild Honeycomb|Mining:Fieldstone:Flint Nodule|Woodcutting:Ash Log:Ash Burl|Fishing:Pond Perch:Millpond Pearl|Trapping:Rabbit Pelt:Lucky Rabbit\'s Foot'],
    ['Greystone Quarry', 'Nullvald Outskirts', 10, 4, 'Mining:Copper Ore:Tin Ore|Woodcutting:Birch Log:Birch Bark Roll|Foraging:Nettle Bundle:Wild Garlic|Fishing:Quarry Carp:Crayfish|Trapping:Goat Hide:Goat Horn'],
    ['Hollowoak Stand', 'Whispering Wildwood', 20, 7, 'Mining:Potter\'s Clay:Red Ochre|Woodcutting:Oak Log:Oak Gall|Foraging:Forest Mushrooms:Wild Blueberries|Fishing:Brook Trout:Golden Trout|Trapping:Deer Hide:Venison Haunch'],
    ['Saltreach Shallows', 'The Sunken Coast', 30, 9, 'Mining:Limestone Block:Fossil Shell|Woodcutting:Driftwood:Wreck Oak|Foraging:Sea Salt:Samphire|Fishing:Sea Bass:Rock Oyster|Trapping:Seal Pelt:Seal Blubber'],
    ['Fenmire Bogs', 'Mirefen Marsh', 40, 10, 'Mining:Bog Iron:Peat Brick|Woodcutting:Alder Log:Bog Oak|Foraging:Marsh Reeds:Cranberries|Fishing:Mire Eel:Medicinal Leech|Trapping:Heron Feathers:Wild Duck'],
    ['Duneshade Oasis', 'Sunscorch Expanse', 50, 11, 'Mining:Silver Ore:Gold Nugget|Woodcutting:Acacia Log:Acacia Gum|Foraging:Dates:Saffron|Fishing:Oasis Carp:Oasis Clam|Trapping:Lizard Hide:Sinew'],
    ['Ashen Barrows', 'Gravemoor', 60, 12, 'Mining:Iron Ore:Coal|Woodcutting:Yew Log:Yew Stave|Foraging:Heather:Nightcap Mushroom|Fishing:Tarn Pike:Sunken Torque|Trapping:Moor Wolf Pelt:Raven Feathers'],
    ['Glacier\'s Edge', 'Frostpeak Reaches', 70, 13, 'Mining:Cobalt Ore:White Marble|Woodcutting:Pine Log:Pine Pitch|Foraging:Snowberries:Frostcap Lichen|Fishing:Ice Char:Char Roe|Trapping:Snow Fox Pelt:Elk Antler'],
    ['Thunderhead Cliffs', 'Stormcrag Highlands', 80, 13, 'Mining:Gold Ore:Platinum Nugget|Woodcutting:Ironwood Log:Lightning-Struck Wood|Foraging:Highland Tea:Eagle Egg|Fishing:Falls Salmon:Silver Eel|Trapping:Drake Hide:Drake Bone'],
    ['Cinderfall Caldera', 'Emberveil Wastes', 90, 14, 'Mining:Star Iron:Meteorite Core|Woodcutting:Emberbark Log:Ember Resin|Foraging:Firepepper:Ash Lily|Fishing:Steamfin:Caldera Crab|Trapping:Cinder Boar Hide:Cinder Boar Tusk'],
  ];
  const GATHER = {};   // norm material -> { material, spot, region, level, courage, skill, bonus }
  for (const [spot, region, level, courage, list] of SPOTS) {
    for (const entry of list.split('|')) {
      const [skill, mat, bonus] = entry.split(':');
      GATHER[norm(mat)] = { material: mat, spot, region, level, courage, skill, bonus: false };
      GATHER[norm(bonus)] = { material: bonus, spot, region, level, courage, skill, bonus: true };
    }
  }
  const findMaterial = (name) => GATHER[norm(name)] || null;

  /* Your own travel time: a horse (6–70% quicker, by kind and quality, wiki/stables) and the Wayfarer Boon (2% per rank)
   * shorten every journey. NullTools learns the factor from the Hunting Grounds map while you stand in the city (the map
   * shows the real minutes), else uses the Wayfarer rank alone. */
  // "6 min 48s" → 6.8, null without a time
  const minutesIn = (text) => { const m = String(text || '').match(/(\d+)\s*min(?:\s*(\d+)\s*s)?/i); return m ? +m[1] + (+m[2] || 0) / 60 : null; };
  // shown: { node: minutes on the map } read while in the city -> factor (null if nothing usable)
  // guild land in a ground makes journeys there 5% shorter per territory (NT.terr); take it out to get your own speed
  const cutOf = (terr, name) => (g.NT?.terr && terr ? g.NT.terr.journeyCut(terr, name) : 0);
  function travelFactor(shown, terr) {
    let walk = 0, real = 0;
    for (const [name, node] of Object.entries(NODE)) {
      const w = TRAVEL_MIN[name], s = shown?.[node] / (1 - cutOf(terr, name));
      if (w >= 8 && s > 0 && s <= w) { walk += w; real += s; }
    }
    return walk ? Math.round((real / walk) * 1000) / 1000 : null;
  }
  // travel speed from the stored map factor (nt_travel) and the Wayfarer rank (nt_boons) – plain data in, a number out
  function speedOf(travel, boons) {
    const f = travel?.f, wf = boons?.ranks?.wayfarer;
    return f > 0.2 && f <= 1 ? f : wf > 0 ? 1 - 0.02 * Math.min(10, wf) : 1;
  }
  // by: a Player context (its travelSpeed) or a speed (1 = on foot)
  const speedBy = (by, region) => (typeof by === 'number' ? by : by.travelSpeed * (1 - cutOf(by.terr, region)));
  const travelMin = (region, by) => { const w = TRAVEL_MIN[region], sp = speedBy(by, region); return w ? Math.max(1, Math.round(w * sp)) : w; };
  const travelSpeed = (by) => speedBy(by);
  // "6 min 48s" like the game, or "8 min" on foot
  function travelLabel(region, by) {
    const w = TRAVEL_MIN[region]; if (!w) return '';
    const sp = speedBy(by, region), s = Math.round(w * sp * 60), m = Math.floor(s / 60), r = s % 60;
    return r && sp < 1 ? `${m} min ${r}s` : `${Math.round(s / 60)} min`;
  }
  // "Return to Nullvald · 6 min 48s" on a hunting ground: the real time back to the city -> factor
  function factorFromReturn(text, node, terr) {
    const name = Object.keys(NODE).find((k) => NODE[k] === node), w = TRAVEL_MIN[name];
    const m = String(text || '').match(/Return to Nullvald\D{0,6}?(\d+)\s*min(?:\s*(\d+)\s*s)?/i);
    if (!m || !w) return null;
    const f = (+m[1] + (+m[2] || 0) / 60) / (1 - cutOf(terr, name)) / w;
    return f > 0.2 && f <= 1.02 ? Math.round(Math.min(1, f) * 1000) / 1000 : null;
  }
  g.NT_BESTIARY = { REGIONS, TRAVEL_MIN, minutesIn, travelFactor, speedOf, travelMin, travelSpeed, travelLabel, factorFromReturn, NODE, MONSTERS, GATHER, regionByName, findMonster, findMaterial, norm };
})(typeof self !== 'undefined' ? self : this);
