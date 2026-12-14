// tools/tests/baseup.cjs — upgrading Willy's home (UPGRADE at the door) leaves Willy outside, in front of the new door, every level and view.
//   cd game && node tools/tests/baseup.cjs
const front = (g, S) => { const nx = g.out[0] - g.door[0], ny = g.out[1] - g.door[1], d = Math.hypot(S.x - g.door[0], S.y - g.door[1]), dot = ((S.x - g.door[0]) * nx + (S.y - g.door[1]) * ny) / 70 / (d || 1);
  return d > 60 && d < 220 && dot > 0.7; };   // out along the door's normal, past the porch (willy.md §13uf)
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
for (const rot of SIM.VIEWS) for (const lv of [1, 2, 3]) { const S = SIM.spawn(0); S.clearT = 0; S.baseLv = lv; S.intro = 99; S.talk = []; S.z = []; S.rot = { home: rot };
  for (const k in S.store) S.store[k] = 99; SIM.step(S, {}); const F = SIM.LOCS.farm, g = F.BLDS.find((q) => q.home), st = g ? g.out : SIM.HOME.step;
  S.x = st[0]; S.y = st[1]; S.z = []; SIM.step(S, {}); if (!S.ctx || S.ctx.k !== 'upgrade') { ok(lv === 3, `lv${lv}@${rot}: UPGRADE offered at the door (${S.ctx && S.ctx.k})`); continue; }
  S.z = []; SIM.step(S, { slot: 5 }); ok(S.baseLv === lv + 1, `lv${lv}@${rot}: upgraded`);
  for (let i = 0; i < 5; i++) { S.z = []; SIM.step(S, {}); }
  const ng = F.BLDS.find((q) => q.home); ok(ng && SIM.inBld(S.x, S.y) < 0, `lv${lv}@${rot}: Willy is outside the new house`);
  ok(ng && front(ng, S), `lv${lv}@${rot}: in front of its new door, past the porch`);
  ok(!S.ctx || S.ctx.k !== 'upgrade', `lv${lv}@${rot}: the next UPGRADE does not pop up at once`); }
console.log(`baseup: ${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
