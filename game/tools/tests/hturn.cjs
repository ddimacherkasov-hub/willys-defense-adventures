// tools/tests/hturn.cjs — Willy's home turns in 45° steps (willy.md §13yb): 0 / 45 / 90 / 135 / 315, the door never faces away.
//   cd game && node tools/tests/hturn.cjs
// For every view: the TURN button at the door turns it, the hero ends up outside by the new door, walking in through the door
// works (inside after), the furniture stays inside the footprint, and the door side faces the camera (door below the middle).
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const S = SIM.spawn(0); S.clearT = 0; S.baseLv = 2; S.intro = 0; S.talk = []; S.z = [];
const V = SIM.LOCS.farm, inp = (o = {}) => Object.assign({ mx: 0, my: 0 }, o);
const stepN = (n, o) => { for (let i = 0; i < n; i++) { S.z = []; SIM.step(S, (i === 0 && o) || {}); } };
stepN(2);
const home = () => V.BLDS.find((g) => g.home);
const seen = [];
for (let k = 0; k < 5; k++) {
  const g = home(); ok(!!g, 'home exists'); const rot = SIM.homeRot(S); seen.push(rot);
  const mid = [0, 1].map((i) => (g.L[i] + g.F[i] + g.R[i] + g.B[i]) / 4);
  ok(g.door[1] > mid[1] - 1 || Math.abs(g.door[0] - mid[0]) > 40, `rot ${rot}: the door faces the camera side (door ${g.door.map(Math.round)}, middle ${mid.map(Math.round)})`);
  ok(SIM.inBld(g.out[0], g.out[1]) < 0 && SIM.inBld(g.inn[0], g.inn[1]) >= 0, `rot ${rot}: out/in points either side of the door`);
  for (const f of g.furn) ok(SIM.inBld(f.x, f.y - 5) >= 0, `rot ${rot}: ${f.n} inside the house (${Math.round(f.x)},${Math.round(f.y)})`);
  // walk in through the door: from out to inn
  S.x = g.out[0]; S.y = g.out[1]; let inside = false;
  for (let i = 0; i < 240 && !inside; i++) { const dx = g.inn[0] - S.x, dy = g.inn[1] - S.y, d = Math.hypot(dx, dy) || 1; S.z = []; SIM.step(S, { jx: dx / d, jy: dy / d }); inside = SIM.inBld(S.x, S.y) >= 0; }
  ok(inside, `rot ${rot}: walked in through the door`);
  S.x = g.out[0]; S.y = g.out[1]; stepN(2);
  ok(S.ctx && (S.ctx.turn || S.ctx.k === 'hturn'), `rot ${rot}: TURN offered at the door (ctx ${S.ctx && S.ctx.k})`);
  stepN(1, S.ctx && S.ctx.k === 'hturn' ? { slot: 5 } : { slot: 6 });
  const g2 = home(); { const nx = g2.out[0] - g2.door[0], ny = g2.out[1] - g2.door[1], d = Math.hypot(S.x - g2.door[0], S.y - g2.door[1]), dot = ((S.x - g2.door[0]) * nx + (S.y - g2.door[1]) * ny) / 70 / (d || 1);
    ok(d > 60 && d < 220 && dot > 0.7 && SIM.inBld(S.x, S.y) < 0, `rot ${rot}: hero outside in front of the new door`); }
}
ok(seen.join() === '0,45,90,135,315', 'views in order: ' + seen.join());
ok(SIM.homeRot(S) === 0, 'back to 0 after five turns');
console.log(`${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
