// The editor's footprint for a plot is a circle of 120 px around the plot point, also when the building is level 2:
// then it is a walk-in house ~700 px wide. Can the editor drop other things into / onto the level-2 workshop or hospital?
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const inQ = (g, x, y) => { const Q = [g.L, g.F, g.R, g.B]; let pos = 0, neg = 0; for (let i = 0; i < 4; i++) { const a = Q[i], c = Q[(i + 1) % 4], cr = (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } return !pos || !neg; };
const S = rich(clearFarm()); S.baseLv = 2; S.built = { workshop: 1, hospital: 1 }; S.blv = { workshop: 2, hospital: 2 }; Object.assign(S, { x: 200, y: 1550 }); run(S, 2); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2);
for (const id of ['hospital', 'workshop']) { const g = F.BLDS.find((q) => q.plot === id), c = [(g.L[0] + g.F[0] + g.R[0] + g.B[0]) / 4, (g.L[1] + g.F[1] + g.R[1] + g.B[1]) / 4];
  const res = []; for (const [key, mk] of [['add:0', (x, y) => ({ add: [{ t: 'tree', x, y, s: 1, f: 0 }] })], ['add:0', (x, y) => ({ add: [{ t: 'hay_bale', x, y, s: 1, f: 0 }] })], ['store', (x, y) => ({ mv: { store: [x, y] } })], ['tower', (x, y) => ({ mv: { tower: [x, y] } })]]) {
    let hit = null; for (let x = g.L[0] + 40; x < g.R[0] - 40 && !hit; x += 20) for (let y = g.B[1] + 40; y < g.F[1] - 20 && !hit; y += 20) { if (!inQ(g, x, y)) continue;
      SIM.ED.enter(S); S.lay = { farm: mk(x, y) }; SIM.ED.apply(S, F); if (SIM.ED.fits(S, F, key)) hit = [x, y]; S.edit = null; }
    S.lay = {}; SIM.ED.apply(S, F); res.push(`${key === 'add:0' ? 'new ' + mk(0, 0).add[0].t : key}: ${hit ? 'fits INSIDE at ' + hit : 'refused'}`); }
  console.log(`${id}2 (walk-in, ${r(g.R[0] - g.L[0])} px wide):`, res.join(' | ')); }
