// The editor keeps the wake-up spot (730, 1000) and the dog's (640, 1040) free ('spawn', 'dogspot' things), but the BUILD
// ghost (placeOk) does not know them: a building may stand on the wake spot. What happens after a death?
const { SIM, run, clearFarm, rich, go, F, r } = require('./common.cjs');
for (const [id, lv] of [['workshop', 1], ['hospital', 1], ['workshop', 2], ['hospital', 2]]) {
  const S = rich(clearFarm()); Object.assign(S, { x: 200, y: 1550 }); run(S, 2);
  let spot = null; for (let d = 0; d < 200 && !spot; d += 10) for (let a = 0; a < 12 && !spot; a++) { const x = 730 + Math.cos(a / 12 * 6.28) * d, y = 1000 + Math.sin(a / 12 * 6.28) * d * 0.8; if (SIM.placeOk(S, id, x, y)) spot = [r(x), r(y)]; }
  if (!spot) { console.log(id, 'no legal spot near the wake point'); continue; }
  S.built = { [id]: 1 }; S.blv = { [id]: lv }; S.plotPos = { [id]: spot }; run(S, 2);
  go('suburb', S); S.hp = 0; S.downT = S.t; run(S, 300); const N = SIM.respawn(S, 0); run(N, 3);
  const g = F.BLDS.find((q) => q.plot === id); const inB = SIM.inBld(N.x, N.y);
  const x0 = N.x, y0 = N.y; run(N, 120, { jx: 1, jy: 0 }); const moved = Math.hypot(N.x - x0, N.y - y0);
  console.log(`${id} lv${lv} placed at ${spot} (${r(Math.hypot(spot[0] - 730, spot[1] - 1000))} px from the wake spot): woke at ${r(x0)},${r(y0)}${inB >= 0 ? ' INSIDE ' + F.BLDS[inB].id : ''}, walks right 1 s: ${r(moved)} px | dog at ${r(N.dog.x)},${r(N.dog.y)}`); }
