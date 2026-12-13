// tools/loot_report.cjs — balance and layout check for the raid locations (willy.md §13j).
//   cd game && node tools/loot_report.cjs
// Prints, per location: container counts, the expected haul of a full sweep (containers + zombies, from loot.js), and
// layout problems (containers overlapping each other, solids, the truck, the start, gas cans or the world edge).
const path = require('path');
const SIM = require(path.join(__dirname, '..', 'live', 'sim.js'));
const { LOOT, LOCS, CT } = SIM;
const ITEMS = ['plank', 'scrap', 'nail', 'cloth', 'food', 'med', 'shells', 'coin'];
let bad = 0;
const pad = (s, n) => String(s).padEnd(n), num = (v) => (v || 0).toFixed(1).padStart(6);
console.log(pad('location', 18) + pad('tier', 5) + pad('zomb', 5) + pad('cont', 5) + ITEMS.map((k) => k.padStart(7)).join(''));
for (const id of ['farm', ...LOOT.ORDER]) {
  const V = LOCS[id]; if (!V) continue;
  const E = LOOT.expected(id, V.tier, V.CONT, V.ZS.length);
  console.log(pad(V.name, 18) + pad(V.tier, 5) + pad(V.ZS.length, 5) + pad(V.CONT.length, 5) + ITEMS.map((k) => ' ' + num(E[k])).join(''));
  const counts = {}; for (const [t] of V.CONT) counts[t] = (counts[t] || 0) + 1;
  if (V.CONT.length) console.log('    containers: ' + Object.entries(counts).map(([k, v]) => k + ' ' + v).join(', '));
  // layout checks
  const P = [], W = V.WORLD;
  V.CONT.forEach(([t, x, y], i) => {
    const r = CT(t).r, tag = `${id} ${t}#${i} @${x},${y}`;
    if (CT(t).furn) return;   // furniture stands inside the partner's walk-in buildings on purpose (willy.md §13p)
    if (!LOOT.C[t]) P.push(`${tag}: unknown container type`);
    if (x - r < W.x0 + 40 || x + r > W.x1 - 40 || y < W.y0 + 200 || y > W.y1 - 40) P.push(`${tag}: outside the playable area`);
    V.CONT.forEach(([t2, x2, y2], j) => { if (j > i && Math.hypot(x - x2, (y - y2) * 1.4) < r + CT(t2).r) P.push(`${tag}: overlaps ${t2}#${j} @${x2},${y2}`); });
    for (const s of V.SOLIDS) if (!s.poly && !s.rect && Math.hypot(x - s.x, (y - s.y) * 1.4) < r + s.r) P.push(`${tag}: inside a solid @${s.x | 0},${s.y | 0}`);
    for (const s of V.SOLIDS) if (s.rect && x + r > s.x0 && x - r < s.x1 && y + r * 0.7 > s.y0 && y - r * 0.7 < s.y1) P.push(`${tag}: inside a building footprint @${s.x0 | 0}..${s.x1 | 0},${s.y0 | 0}..${s.y1 | 0}`);
    if (V.TRUCK && Math.hypot(x - V.TRUCK[0], y - V.TRUCK[1]) < r + 170) P.push(`${tag}: too close to the truck`);
    if (Math.hypot(x - V.START[0], y - V.START[1]) < r + 80) P.push(`${tag}: on the start`);
    for (const [gx, gy] of V.GAS) if (Math.hypot(x - gx, (y - gy) * 1.4) < r + 30) P.push(`${tag}: on a gas can @${gx},${gy}`);
  });
  const inRect = (x, y, m) => V.SOLIDS.some((s) => s.rect && x > s.x0 - m && x < s.x1 + m && y > s.y0 - m && y < s.y1 + m);
  if (inRect(V.START[0], V.START[1], 60)) P.push(`${id}: the start is inside a building footprint`);
  const zr = V.ZS.filter((z) => inRect(z.x, z.y, 24)).length; if (zr) P.push(`${id}: ${zr} zombie spawn(s) inside buildings (pushed out at start)`);
  const inside = V.ZS.filter((z) => V.CONT.some(([t, x, y]) => Math.hypot(z.x - x, (z.y - y) * 1.4) < CT(t).r + 20)).length;
  if (inside) P.push(`${id}: ${inside} zombie spawn(s) inside containers (pushed out at start)`);
  for (const p of P) console.log('    ! ' + p);
  bad += P.filter((p) => !p.includes('pushed out')).length;
}
console.log(bad ? `\n${bad} layout problem(s)` : '\nlayout OK');
process.exitCode = bad ? 1 : 0;
