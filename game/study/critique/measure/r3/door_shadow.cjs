// Build anywhere vs Willy's door: the home's UPGRADE BASE / TURN prompt needs !S.ctx, but the workshop (MAC, 220 px),
// hospital (DOC, 230 px) and garden (UPGRADE, 230 px) prompts are checked first. A building legally placed by the porch
// can hide UPGRADE BASE everywhere around the door: base progress is then locked (only the editor can move it away).
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const probe = (id, x, y) => { const S = rich(clearFarm()); S.built = { [id]: 1 }; S.plotPos = { [id]: [x, y] }; Object.assign(S, { x: 200, y: 1550 }); run(S, 2);
  const st = SIM.HOME.step; let seen = 0, tried = 0;
  for (let a = 0; a < 24; a++) for (const rr of [20, 60, 100, 140, 170]) { const hx = st[0] + Math.cos(a / 24 * 6.283) * rr, hy = st[1] + Math.sin(a / 24 * 6.283) * rr / 1.2;
    Object.assign(S, { x: hx, y: hy, vx: 0, vy: 0 }); SIM.step(S, {}); if (Math.hypot(S.x - st[0], (S.y - st[1]) * 1.2) > 190 || SIM.inBld(S.x, S.y) >= 0) continue; tried++; if (S.ctx && S.ctx.k === 'upgrade') seen++; }
  return { seen, tried }; };
for (const id of ['workshop', 'hospital', 'garden']) { const S = rich(clearFarm()); Object.assign(S, { x: 200, y: 1550 }); run(S, 2); const st = SIM.HOME.step; let legal = 0, dead = 0, ex = null;
  for (let x = st[0] - 450; x <= st[0] + 450; x += 25) for (let y = st[1] - 300; y <= st[1] + 350; y += 25) { if (!SIM.placeOk(S, id, x, y)) continue; legal++;
    const p = probe(id, x, y); if (p.tried && !p.seen) { dead++; if (!ex) ex = [x, y, p.tried]; } }
  console.log(`${id}: ${legal} legal spots within 450 px of the porch; ${dead} of them leave no spot by the door where UPGRADE BASE shows`, ex ? `(e.g. at ${ex[0]},${ex[1]}: 0 of ${ex[2]} door-side positions)` : ''); }
// the play: the garden on the porch
{ const S = rich(clearFarm()); Object.assign(S, { x: 200, y: 1550 }); run(S, 2); const st = SIM.HOME.step; let spot = null;
  for (let d = 0; d < 300 && !spot; d += 5) for (let a = 0; a < 16 && !spot; a++) { const x = st[0] + Math.cos(a / 16 * 6.283) * d, y = st[1] + Math.sin(a / 16 * 6.283) * d; if (SIM.placeOk(S, 'garden', x, y)) spot = [r(x), r(y)]; }
  S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'garden'); SIM.step(S, { click: 1, cx: row.x, cy: row.y }); S.place.x = spot[0]; S.place.y = spot[1]; SIM.step(S, {}); SIM.step(S, { slot: 5 });
  console.log('garden PLACEd at', spot, 'by the porch', st, '-> buildT', S.buildT.map((b) => b.id).join()); run(S, 120 * 11); console.log('built', JSON.stringify(S.built));
  Object.assign(S, { x: st[0], y: st[1], vx: 0, vy: 0 }); run(S, 2); console.log('standing on the door step: ctx =', S.ctx && S.ctx.k, '(UPGRADE BASE wanted)'); }
