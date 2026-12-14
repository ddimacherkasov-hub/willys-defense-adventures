// Editor footprints are circles: a FENCE / RAILS prop counts as r 32 (BLOCK has no 'fence'), but its solid is a 132 × 18 rail.
// Can a rail be dropped (editor fits = true) across a walk-in building's door so that Willy cannot get in or out?
const { SIM, run, clearFarm, F, r } = require('./common.cjs');
const S = clearFarm(); S.baseLv = 2; run(S, 2); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2);
const walkOut = (g) => { Object.assign(S, { x: g.inn[0], y: g.inn[1], vx: 0, vy: 0, fl: 1, floor: 1, climb: null }); SIM.step(S, {});
  for (let i = 0; i < 120 * 3; i++) { const P = g.out; const dx = P[0] - S.x, dy = P[1] - S.y, d = Math.hypot(dx, dy) || 1; if (d < 8) break; SIM.step(S, { jx: dx / d, jy: dy / d }); }
  const x0 = S.x, y0 = S.y;   // at the door step (or as near as he got): try every way out — sideways first, then away
  for (const [ax, ay] of [[-1, 0], [1, 0], [0, 1], [-0.7, 0.7], [0.7, 0.7]]) { Object.assign(S, { x: x0, y: y0, vx: 0, vy: 0 });
    for (let i = 0; i < 120 * 1.2; i++) SIM.step(S, { jx: ax, jy: ay }); for (let i = 0; i < 120 * 1.5; i++) SIM.step(S, { jx: 0, jy: 1 });
    if (SIM.inBld(S.x, S.y) < 0 && Math.hypot(S.x - g.out[0], S.y - g.out[1]) > 200) return true; } return false; };
for (const id of F.BLDS.filter((q) => !q.dyn || q.home).map((g) => g.id)) { const g0 = F.BLDS.find((q) => q.id === id);
  S.lay = {}; SIM.ED.apply(S, F); const ctl = walkOut(F.BLDS.find((q) => q.id === id));
  let res = 'no rail spot fits'; for (const dy of [12, 30, 50]) for (const dx of [0, -40, 40]) { SIM.ED.enter(S); S.lay = { farm: { add: [{ t: 'fence2', x: r(g0.out[0] + dx), y: r(g0.out[1] + dy), s: 1, f: 0 }] } }; SIM.ED.apply(S, F);
    const fits = SIM.ED.fits(S, F, 'add:0'); S.edit = null; if (!fits) continue; const out = walkOut(F.BLDS.find((q) => q.id === id)); if (!out) { res = `rail at door +(${dx},${dy}) fits, Willy CANNOT get out`; break; } else res = `rails that fit leave the door usable`; }
  console.log(`${id.padEnd(11)} no rail: walks out ${ctl} | ${res}`); }
S.lay = {}; SIM.ED.apply(S, F);
