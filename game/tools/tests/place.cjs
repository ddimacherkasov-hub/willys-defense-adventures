// tools/tests/place.cjs — placing a building (willy.md §13uf): it takes the whole input (no hidden UPGRADE / map / fence / fire),
// a level-2 walk-in placed now never lands on the fence, the home's porch or another building.   cd game && node tools/tests/place.cjs
const SIM = require('../../live/sim.js'), F = SIM.LOCS.farm;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const run = (S, n, inp) => { for (let i = 0; i < n; i++) SIM.step(S, inp || {}); return S; };
const fresh = () => { const S = SIM.spawn(0); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99; S.z.forEach((z) => { z.deadT = 0.001; }); for (const k in S.store) S.store[k] = 99; run(S, 2); return S; };
const startPlace = (S, id) => { S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === id); SIM.step(S, { click: 1, cx: row.x, cy: row.y }); return !!S.place; };
const mid = { x: SIM.VIEW.W / 2 + 60, y: SIM.VIEW.H / 2 + 60 };
// at Willy's door: a touch on the ghost does not UPGRADE BASE
{ const S = fresh(), st = SIM.HOME.step; Object.assign(S, { x: st[0], y: st[1], vx: 0, vy: 0 }); run(S, 2); const lv = S.baseLv, pl = S.store.plank;
  ok(startPlace(S, 'workshop'), 'BUILD → workshop starts placing'); SIM.step(S, { click: 1, cx: mid.x, cy: mid.y, press: 1, px: mid.x, py: mid.y });
  ok(S.baseLv === lv && S.store.plank === pl, 'a touch on the ghost by the door does not upgrade the base'); }
// by the truck: the same touch does not open the map
{ const S = fresh(); Object.assign(S, { x: F.TRUCK[0] + 60, y: F.TRUCK[1] + 40, vx: 0, vy: 0 }); run(S, 2); startPlace(S, 'hospital');
  SIM.step(S, { click: 1, cx: mid.x, cy: mid.y, press: 1, px: mid.x, py: mid.y }); ok(!S.mapOpen && S.place, 'a touch on the ghost by the truck does not open the map'); }
// a finger on the FIRE zone while placing does not shoot
{ const S = fresh(); Object.assign(S, { x: 900, y: 1200 }); startPlace(S, 'garden'); const a0 = S.ammo, fx = SIM.VIEW.W - 220, fy = SIM.VIEW.H - 210;
  run(S, 60, { press: 1, px: fx, py: fy, touches: [[fx, fy]] }); ok(S.ammo === a0, 'no shots while placing'); }
// the ghost stays under a dragging finger
{ const S = fresh(); startPlace(S, 'garden'); run(S, 30); const x0 = S.place.x; SIM.step(S, { press: 1, px: 900, py: 500 });
  for (let i = 1; i <= 120; i++) SIM.step(S, { press: 1, px: 900 + i * 3, py: 500 }); ok(Math.abs(S.place.x - x0 - 360) < 2, 'the ghost moved with the finger: ' + Math.round(S.place.x - x0)); }
// every legal workshop / hospital spot keeps its level-2 walk-in off the fence and the home's porch
for (const id of ['workshop', 'hospital']) { const S = fresh(); let n = 0, bad = 0;
  for (let x = 100; x < 2200; x += 60) for (let y = 350; y < 1700; y += 60) { if (!SIM.placeOk(S, id, x, y)) continue; n++;
    const P = SIM.foot2(id, x, y); if (!P) continue; const seg = (f, px, py) => SIM.segDist(f, px, py);
    if (F.FENCE.some((f) => P.some(([px, py]) => seg(f, px, py) < 30)) || Math.hypot(SIM.HOME.step[0] - x, SIM.HOME.step[1] - y) < 250) bad++; }
  ok(n > 20, id + ': there are legal spots (' + n + ')'); ok(bad === 0, id + ': level-2 walk-in off the fence and the porch (' + bad + ' bad)'); }
console.log(`place: ${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
