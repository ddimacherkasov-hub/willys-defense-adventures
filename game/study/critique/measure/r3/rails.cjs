// Decorative fence props (fence, fence2) are solid rails since §13ue (132 × 18 px rects). Where do they stand, and do they
// block anything that must stay reachable: the start / wake spot, the truck, containers, doors, the hero's paths?
const { SIM, run, clearFarm, go, F, r } = require('./common.cjs');
const ids = Object.keys(SIM.LOCS);
for (const id of ids) { const V = SIM.LOCS[id]; if (id === 'farm') { const S = clearFarm(); run(S, 2); } else go(id);
  const rails = V.SOLIDS.filter((q) => q.rect && q.y1 - q.y0 === 18 && q.x1 - q.x0 === 132);
  const fp = V.DECOR.filter((d) => d[0] === 'fence' || d[0] === 'fence2');
  const near = (x, y, rr) => rails.filter((q) => x > q.x0 - rr && x < q.x1 + rr && y > q.y0 - rr && y < q.y1 + rr);
  const probs = [];
  const start = V.START; if (start && near(start[0], start[1], 40).length) probs.push('START ' + start);
  if (id === 'farm') { if (near(730, 1000, 40).length) probs.push('wake spot'); if (near(640, 1040, 30).length) probs.push('dog wake spot'); }
  if (V.TRUCK && near(V.TRUCK[0], V.TRUCK[1], 150).length) probs.push('truck ' + V.TRUCK);
  (V.CONT || []).forEach(([ty, x, y], i) => { if (near(x, y, 30).length) probs.push(`container ${ty}#${i} at ${r(x)},${r(y)}`); });
  (V.BLDS || []).forEach((g) => { if (g.out && near(g.out[0], g.out[1], 30).length) probs.push('door of ' + g.id); });
  (V.PATHS || []).forEach((P, pi) => { for (let j = 1; j < P.length; j++) for (let k = 0; k <= 10; k++) { const x = P[j - 1][0] + (P[j][0] - P[j - 1][0]) * k / 10, y = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * k / 10; if (near(x, y, 0).length) { probs.push(`path ${pi} crossed at ${r(x)},${r(y)}`); return; } } });
  console.log(`${id.padEnd(12)} fence props ${fp.length} (${fp.filter((d) => d[5]).length} flat), solid rails ${rails.length}` + (probs.length ? ' | ' + probs.join('; ') : ''));
}
