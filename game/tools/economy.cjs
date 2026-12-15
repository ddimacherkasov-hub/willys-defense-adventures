// tools/economy.cjs — the economy model for E6 (willy.md §14.6а): how fast the base grows on real numbers from the game.
//   cd game && node tools/economy.cjs [sessions/day] [raids/session]
// A model, not the game: the hauls come from loot.js (LOOT.expected), the prices and the output from sim.js (K, baseCost,
// upCost). The assumptions below are guesses, change them after playtests.
const path = require('path');
const SIM = require(path.join(__dirname, '..', 'live', 'sim.js'));
const { K, LOOT, LOCS } = SIM;
const A = {
  sessions: +process.argv[2] || 2.5,   // play sessions a real day (3–6 min each)
  raids: +process.argv[3] || 1.5,      // raids a session
  daysPerSession: 0.35,                // farm days a session (time runs only at Home)
  sweep: 0.7,                          // the share of a full sweep a player really takes on a first visit
  unlockEvery: 4,                      // raids until the next location opens
  upkeep: { scrap: 2, nail: 0.7, cloth: 0.6, plank: 0.6 },   // ammo, repairs, bandages, fence fixes per raid
  fence: { plank: 2 * 20, nail: 20 },  // the whole fence, built once early
  saveBase: 1,                         // building upgrades only from what is left above the next base level
  realDays: 21 };
const MATS = ['plank', 'scrap', 'nail', 'cloth'], order = ['farm', ...LOOT.ORDER].filter((id) => LOCS[id]);
const haul = (id, first) => { const V = LOCS[id], E = LOOT.expected(id, V.tier, V.CONT, V.ZS.length), k = A.sweep * (first ? 1 : (SIM.RAID ? SIM.RAID.RETURN : 0.35)), o = {};
  for (const m of [...MATS, 'food', 'water']) o[m] = (E[m] || 0) * k; return o; };
const st = { plank: 0, scrap: 0, nail: 0, cloth: 0, food: 8, water: 8 }, seen = {}, pay = (c) => { for (const k in c) st[k] -= c[k]; }, can = (c) => Object.keys(c).every((k) => st[k] >= c[k]);
let baseLv = 1, raids = 0, fence = 0, days = 0; const blv = { workshop: 1, hospital: 1, garden: 1, house: 1, post: 1 };
const log = [];
for (let real = 1; real <= A.realDays; real++) {
  const n = Math.round(real * A.sessions * A.raids) - Math.round((real - 1) * A.sessions * A.raids);
  for (let r = 0; r < n; r++) { const open = order.slice(1, 1 + Math.min(order.length - 1, 1 + Math.floor(raids / A.unlockEvery))), id = open[raids % open.length];
    const h = haul(id, !seen[id]); seen[id] = 1; raids++; for (const k in h) st[k] += h[k]; for (const k in A.upkeep) st[k] -= A.upkeep[k];
    if (!fence && can(A.fence)) { pay(A.fence); fence = 1; }
    for (let guard = 0; guard < 20; guard++) {   // spend: the base first, then the cheapest building upgrade allowed
      if (baseLv < K.BASE.maxLv && can(SIM.baseCost(baseLv))) { pay(SIM.baseCost(baseLv)); baseLv++; continue; }
      const cap = Math.min(K.UPG.maxLv, Math.max(2, baseLv)), up = Object.keys(blv).filter((b) => blv[b] < cap).map((b) => [b, SIM.upCost(b, blv[b])]).filter(([, c]) => c && can(A.saveBase && baseLv < K.BASE.maxLv ? Object.fromEntries(MATS.map((k) => [k, (c[k] || 0) + (SIM.baseCost(baseLv)[k] || 0)])) : c))
        .sort((a, b) => a[1].plank - b[1].plank)[0];
      if (!up) break; pay(up[1]); blv[up[0]]++; } }
  days += A.sessions * A.daysPerSession;
  const beds = K.RADIO.beds0 + K.RADIO.bedsPer * blv.house, people = Math.min(beds, 2 + Math.floor(days / 3)) ;
  log.push([real, raids, Math.round(days), baseLv, Object.values(blv).join('/'), people + '/' + beds, MATS.map((k) => Math.round(st[k])).join('/')]); }
console.log('assumptions: ' + JSON.stringify(A));
console.log('day  raids  farm-days  base  bld(ws/hosp/gar/house/post)  people/beds  left plank/scrap/nail/cloth');
for (const r of log) console.log(String(r[0]).padStart(3) + String(r[1]).padStart(7) + String(r[2]).padStart(10) + String(r[3]).padStart(6) + '  ' + r[4].padEnd(28) + r[5].padEnd(13) + r[6]);
const d10 = log.find((r) => r[3] >= 10); console.log(d10 ? `base 10 on real day ${d10[0]} (${d10[1]} raids)` : 'base 10 not reached in ' + A.realDays + ' days');
