// tools/tests/furn.cjs — furniture never sits on furniture (willy.md §13yb): in every building of the farm, and in Willy's home
// at every level (1-3) and every view (0 / 45 / 90 / 135 / 315), no two pieces overlap and none sticks out of the walls.
// Rugs, tables and chairs may touch each other (chairs are tucked under the table).
//   cd game && node tools/tests/furn.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const SOFT = /rug|chair|table/, F = SIM.LOCS.farm;
const check = (tag, list) => { for (let i = 0; i < list.length; i++) { const a = list[i]; if (!a.r) continue;
  ok(SIM.inBld(a.x, a.y - a.r * 0.5) >= 0, `${tag}: ${a.n} inside the walls`);
  for (let j = i + 1; j < list.length; j++) { const b = list[j]; if (!b.r || (SOFT.test(a.n) && SOFT.test(b.n))) continue;
    const d = Math.hypot(a.x - b.x, (a.y - a.r * 0.5) - (b.y - b.r * 0.5));
    ok(d >= (a.r + b.r) * 0.85, `${tag}: ${a.n} clear of ${b.n} (d ${Math.round(d)} ≥ ${Math.round((a.r + b.r) * 0.85)})`); } } };
for (const g of F.BLDS) check(g.id, g.furn || []);
for (const lv of [2, 3, 4]) for (const rot of SIM.VIEWS) { const S = SIM.spawn(0); S.clearT = 0; S.baseLv = lv; S.rot = { home: rot }; SIM.step(S, {});
  const g = F.BLDS.find((q) => q.home); check(`home lv${lv - 1}@${rot}`, g.furn);
  for (const f of [2, 3]) if (g.furnF[f] && g.furnF[f].length) check(`home lv${lv - 1}@${rot} floor${f}`, g.furnF[f]); }
console.log(`furn: ${pass} pass, ${fail} fail`); if (fail) process.exit(1);
