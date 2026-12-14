// TURN at Willy's door changes the home's footprint (5 views) with no check against buildings placed next to it.
// Spots legal for placeOk with the home in one view; how deep does the home cut into them in the other views?
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const inQ = (g, x, y) => { const Q = [g.L, g.F, g.R, g.B]; let pos = 0, neg = 0; for (let i = 0; i < 4; i++) { const a = Q[i], c = Q[(i + 1) % 4], cr = (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } return !pos || !neg; };
const qd = (g, x, y) => { const Q = [g.L, g.F, g.R, g.B]; let d = 1e9; for (let i = 0; i < 4; i++) d = Math.min(d, SIM.segDist({ a: Q[i], b: Q[(i + 1) % 4] }, x, y)); return inQ(g, x, y) ? -d : d; };
for (const id of ['workshop', 'hospital']) for (const from of SIM.VIEWS) {
  const S = rich(clearFarm()); S.baseLv = 2; S.rot = { home: from }; Object.assign(S, { x: 200, y: 1550 }); run(S, 2);
  const legal = []; for (let x = 300; x < 1500; x += 20) for (let y = 450; y < 1300; y += 20) if (SIM.placeOk(S, id, x, y)) legal.push([x, y]);
  let worst = null; for (const to of SIM.VIEWS) { if (to === from) continue; S.rot = { home: to }; run(S, 1); const g = F.BLDS.find((q) => q.home);
    for (const [x, y] of legal) { const d = qd(g, x, y - 10); if (!worst || d < worst.d) worst = { d, x, y, to }; } }
  if (worst && worst.d < 85) console.log(`${id} placed with the home at ${from}°, home turned to ${worst.to}°: spot ${worst.x},${worst.y} — the home's wall ${worst.d < 0 ? 'passes over the building\'s middle' : 'is ' + r(worst.d) + ' px from its middle (solid r 85)'}`); }
