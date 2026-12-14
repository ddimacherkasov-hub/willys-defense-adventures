// UPGRADE BASE puts Willy at the new door (+30 px) without asking whether that spot is free: a building the player
// placed by the porch (legal for placeOk) stands there; Willy is shoved by collide to wherever it pushes him.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
for (const [lv, wx, wy, id] of [[2, 650, 800, 'workshop'], [2, 640, 820, 'hospital'], [1, 1100, 850, 'workshop']]) {
  const S = rich(clearFarm()); S.baseLv = lv; Object.assign(S, { x: 200, y: 1550 }); run(S, 2);
  const legal = SIM.placeOk(S, id, wx, wy); S.built = { [id]: 1 }; S.plotPos = { [id]: [wx, wy] }; run(S, 2);
  const g0 = F.BLDS.find((q) => q.home), st = g0 ? g0.out : SIM.HOME.step; let got = null;
  for (let a = 0; a < 36 && !got; a++) for (const rr of [0, 40, 80, 120, 160]) { Object.assign(S, { x: st[0] + Math.cos(a / 36 * 6.28) * rr, y: st[1] + Math.sin(a / 36 * 6.28) * rr / 1.2, vx: 0, vy: 0 }); SIM.step(S, {}); if (S.ctx && S.ctx.k === 'upgrade') { got = [r(S.x), r(S.y)]; break; } }
  if (!got) { console.log(`base ${lv}, ${id} at ${wx},${wy} (placeOk ${legal}): no UPGRADE prompt anywhere at the door`); continue; }
  SIM.step(S, { slot: 5 }); const g = F.BLDS.find((q) => q.home), want = [g.out[0], g.out[1] + 30]; run(S, 2);
  const p = F.PLOTS.find((q) => q.id === id), dB = Math.hypot(want[0] - p.x, want[1] - (p.y - 10));
  console.log(`base ${lv}→${S.baseLv}, ${id} at ${wx},${wy} (placeOk ${legal}): Willy set at ${want.map(r)} = ${r(dB)} px from the ${id}'s middle (solid r 85) → ends at ${r(S.x)},${r(S.y)}, ${r(Math.hypot(S.x - want[0], S.y - want[1]))} px off the door step`); }
