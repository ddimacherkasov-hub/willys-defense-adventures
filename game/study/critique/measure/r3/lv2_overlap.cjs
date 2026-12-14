// Build anywhere vs level-2 buildings: placeOk spaces buildings for their level-1 size (R 125 + neighbour 125 + 20, y × 1.3),
// but a level-2 workshop / hospital becomes a walk-in building ~600 px wide on the same plot. Do two legally placed
// neighbours end up inside each other after the upgrade?
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const inQ = (g, x, y) => { const Q = [g.L, g.F, g.R, g.B]; let pos = 0, neg = 0; for (let i = 0; i < 4; i++) { const a = Q[i], c = Q[(i + 1) % 4], cr = (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } return !pos || !neg; };
const S = rich(clearFarm()); run(S, 2); Object.assign(S, { x: 200, y: 1500 });
// the hospital stands at its default plot, built; look for the closest legal workshop spot next to it
S.built = { hospital: 1 }; S.plotPos = {}; run(S, 1);
const hp = F.PLOTS.find((p) => p.id === 'hospital');
let best = null; for (let x = hp.x - 600; x <= hp.x + 600; x += 10) for (let y = hp.y - 500; y <= hp.y + 500; y += 10) if (SIM.placeOk(S, 'workshop', x, y)) { const d = Math.hypot(x - hp.x, y - hp.y); if (!best || d < best.d) best = { x, y, d }; }
console.log('hospital at', hp.x, hp.y, '| closest legal workshop spot', best.x, best.y, 'distance', r(best.d));
// put the workshop there, build it, then upgrade both to level 2
S.plotPos = { workshop: [best.x, best.y] }; S.built = { hospital: 1, workshop: 1 }; S.blv = { workshop: 2, hospital: 2 }; run(S, 2);
const gw = F.BLDS.find((g) => g.plot === 'workshop'), gh = F.BLDS.find((g) => g.plot === 'hospital');
console.log('workshop2 footprint', [gw.L, gw.F, gw.R, gw.B].map((p) => p.map(r).join(',')).join(' '), '| hospital2', [gh.L, gh.F, gh.R, gh.B].map((p) => p.map(r).join(',')).join(' '));
let n = 0; for (const p of [gh.L, gh.F, gh.R, gh.B, gh.door]) if (inQ(gw, p[0], p[1])) n++; for (const p of [gw.L, gw.F, gw.R, gw.B, gw.door]) if (inQ(gh, p[0], p[1])) n++;
let cov = 0, tot = 0; for (let x = Math.min(gw.L[0], gh.L[0]); x < Math.max(gw.R[0], gh.R[0]); x += 8) for (let y = Math.min(gw.B[1], gh.B[1]); y < Math.max(gw.F[1], gh.F[1]); y += 8) { const a = inQ(gw, x, y), b = inQ(gh, x, y); if (a || b) tot++; if (a && b) cov++; }
console.log('corners/doors of one inside the other:', n, '| shared floor area', r(100 * cov / tot) + '% of both footprints');
console.log('hospital door', gh.door.map(r), 'inside the workshop?', inQ(gw, gh.door[0], gh.door[1]), '| workshop door', gw.door.map(r), 'inside the hospital?', inQ(gh, gw.door[0], gw.door[1]));
// also: a level-2 building's walls against the base fence
let fb = 0; const segD = (f, x, y) => SIM.segDist(f, x, y);
for (let x = 200; x < 2000; x += 20) for (let y = 400; y < 1650; y += 20) if (SIM.placeOk(S, 'workshop', x, y)) {} // (just warms)
// try every legal workshop spot on a grid; level 2: how many put a wall corner across the base fence?
S.plotPos = {}; S.built = {}; S.blv = {}; run(S, 1); let legal = 0, bad = 0, ex = null;
for (let x = 250; x < 2050; x += 50) for (let y = 450; y < 1650; y += 50) { S.built = {}; S.blv = {}; S.plotPos = {}; run(S, 1); if (!SIM.placeOk(S, 'workshop', x, y)) continue; legal++;
  S.plotPos = { workshop: [x, y] }; S.built = { workshop: 1 }; S.blv = { workshop: 2 }; run(S, 1); const g = F.BLDS.find((q) => q.plot === 'workshop'); if (!g) continue;
  const Q = [g.L, g.F, g.R, g.B]; const hit = F.FENCE.some((f) => { for (let k = 0; k <= 6; k++) { const fx = f.a[0] + (f.b[0] - f.a[0]) * k / 6, fy = f.a[1] + (f.b[1] - f.a[1]) * k / 6; if (inQ(g, fx, fy)) return true; } return Q.some((p) => segD(f, p[0], p[1]) < 30); });
  const home = F.BLDS.find((q) => q.home) || null; const onHome = SIM.inBld(g.door[0], g.door[1]) >= 0 && SIM.inBld(g.door[0], g.door[1]) !== F.BLDS.indexOf(g);
  if (hit || onHome) { bad++; if (!ex) ex = [x, y, hit ? 'fence' : 'another building over its door']; } }
console.log('legal level-1 workshop spots', legal, '| of them, as level 2 the walk-in crosses the base fence or covers another door:', bad, ex ? 'e.g. ' + ex.join(' ') : '');
// one concrete spot near the north fence
{ const S2 = rich(clearFarm()); Object.assign(S2, { x: 1000, y: 1500 }); run(S2, 2); let spot = null;
  for (let y = 420; y < 700 && !spot; y += 10) for (let x = 900; x < 1300 && !spot; x += 10) if (SIM.placeOk(S2, 'hospital', x, y)) spot = [x, y];
  S2.plotPos = { hospital: spot }; S2.built = { hospital: 1 }; run(S2, 2); console.log('hospital legal at', spot, '(level 1)');
  S2.blv = { hospital: 2 }; run(S2, 2); const g = F.BLDS.find((q) => q.plot === 'hospital');
  console.log('  as level 2: back corner B', g.B.map(r), 'L', g.L.map(r), 'R', g.R.map(r), '| north fence line y ≈ 300–315 → B is', r(310 - g.B[1]), 'px beyond the fence',
    '| fence points inside the building:', F.FENCE.filter((f) => [0, .25, .5, .75, 1].some((k) => inQ(g, f.a[0] + (f.b[0] - f.a[0]) * k, f.a[1] + (f.b[1] - f.a[1]) * k))).map((f) => '#' + f.i).join(' ') || 'none'); }
