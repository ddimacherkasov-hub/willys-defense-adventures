// tools/tests/landing.cjs — raid loot never lands inside a building or a prop (willy.md §13j, playtest 2026-12-14).
//   cd game && node tools/tests/landing.cjs [path to sim.js]
// Breaks (or searches) every container of every raid location and checks each piece of loot against the location's solids.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const inside = (V, x, y) => { for (const s of V.SOLIDS) {
  if (s.poly) { const P = s.poly; let ins = true; for (let i = 0; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length]; if (((bx - ax) * (y - ay) - (by - ay) * (x - ax)) > 0) ins = false; } if (ins) return true; continue; }
  if (s.rect) { if (x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1) return true; continue; }
  if (s.r != null && Math.hypot(x - s.x, y - s.y) < s.r - 4) return true; } return false; };
for (const id of Object.keys(SIM.LOCS).filter((k) => !SIM.LOCS[k].home)) {
  const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {});
  S.z.forEach((z) => { z.deadT = 0; }); const V = SIM.LOCS[id];
  V.CONT.forEach(([t, x, y], i) => { const c = S.cont[i];
    if (SIM.CT(t).search) { Object.assign(S, { x, y: y + 118, vx: 0, vy: 0 }); for (let k = 0; k < 300 && c.brokeT < 0; k++) SIM.step(S, {}); }
    else { Object.assign(S, { x, y: y + 200, vx: 0, vy: 0 }); for (let k = 0; k < 120 * 12 && c.brokeT < 0; k++) SIM.step(S, { fire: 1 }); } });
  const bad = S.loot.filter((l) => inside(V, l.x1, l.y1)).map((l) => l.k + '@' + Math.round(l.x1) + ',' + Math.round(l.y1));
  ok(!bad.length, id + ': ' + S.loot.length + ' pieces of loot, none inside a solid' + (bad.length ? ' — ' + bad.join(' ') : ''));
}
