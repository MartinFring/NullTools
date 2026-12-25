/* Loads the extension's shared scripts into a sandbox, the same way the browser does (plain scripts that
 * attach NT to the global object), with a fixed clock so parser output is the same on every run. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
// 2026-12-05 14:00 UTC – matches data-server-time in the fixtures
const NOW = 1796479200000;

function load(files = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js']) {
  const sandbox = { URL, URLSearchParams, console };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`Date.now = () => ${NOW};`, sandbox);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  return sandbox;
}

// Objects made inside the sandbox have the sandbox's prototypes, so deepStrictEqual would call them
// different from ours. A JSON round-trip also drops undefined and turns Infinity into null – what
// chrome.storage keeps anyway.
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));

// every shared script a Player context (shared/playercontext.js) needs, in the order the browser loads them
const PC_FILES = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/home.js', 'shared/monsters.js', 'shared/fight.js', 'shared/stables.js', 'shared/gear.js', 'shared/territories.js', 'shared/bosses.js', 'shared/depths.js', 'shared/nextup.js', 'shared/planner.js', 'shared/playercontext.js'];

module.exports = { load, plain, NOW, ROOT, PC_FILES };
