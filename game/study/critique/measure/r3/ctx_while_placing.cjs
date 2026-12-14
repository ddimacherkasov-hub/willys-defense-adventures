// While a building's ghost is being placed, the context buttons (hidden on screen) still act: a tap on the ghost
// near the screen middle = BTN.act1 → UPGRADE BASE / map / fence / Mac's shop / CLEAR fire underneath.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const A1 = (() => { const S = SIM.spawn(0); return null; })();
const act1 = { x: SIM.VIEW ? SIM.VIEW.W / 2 + 60 : 1020, y: SIM.VIEW ? SIM.VIEW.H / 2 + 60 : 600 };
const W = (SIM.VIEW || {}).W, H = (SIM.VIEW || {}).H;
console.log('VIEW', W, H, 'act1 at', act1.x, act1.y);
// 1) at Willy's door: open BUILD, pick the workshop, then touch the ghost near the middle of the screen to drag it
{ const S = rich(clearFarm()); run(S, 2); const st = SIM.HOME.step; Object.assign(S, { x: st[0], y: st[1], vx: 0, vy: 0 }); run(S, 2);
  console.log('[door] ctx before BUILD:', S.ctx && S.ctx.k, 'baseLv', S.baseLv, 'store plank', S.store.plank);
  S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'workshop'); SIM.step(S, { click: 1, cx: row.x, cy: row.y });
  console.log('[door] placing:', !!S.place, 'ghost at', r(S.place.x), r(S.place.y));
  SIM.step(S, { click: 1, cx: act1.x, cy: act1.y, press: 1, px: act1.x, py: act1.y });   // finger lands on the ghost, starts a drag
  console.log('[door] after one touch on the ghost: baseLv', S.baseLv, 'store plank', S.store.plank, '| still placing?', !!S.place, '| hero moved to', r(S.x), r(S.y)); }
// 2) by the truck: the same touch opens the county map in the middle of placing
{ const S = rich(clearFarm()); run(S, 2); Object.assign(S, { x: F.TRUCK[0] + 60, y: F.TRUCK[1] + 40, vx: 0, vy: 0 }); run(S, 2);
  S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'hospital'); SIM.step(S, { click: 1, cx: row.x, cy: row.y });
  SIM.step(S, { click: 1, cx: act1.x, cy: act1.y, press: 1, px: act1.x, py: act1.y });
  console.log('[truck] after one touch on the ghost: mapOpen', S.mapOpen, '| place', !!S.place); }
// 3) keyboard: key 5 is both PLACE and act1 — next to a broken fence section, PLACE also orders the fence
{ const S = rich(clearFarm()); run(S, 2); const f = F.FENCE[3]; S.fence = []; Object.assign(S, { x: (f.a[0] + f.b[0]) / 2 - 90, y: (f.a[1] + f.b[1]) / 2 + 60, vx: 0, vy: 0 }); run(S, 2);
  console.log('[fence] ctx', S.ctx && S.ctx.k);
  const p0 = JSON.stringify(S.store); S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'garden'); SIM.step(S, { click: 1, cx: row.x, cy: row.y });
  S.place.x = 700; S.place.y = 700; SIM.step(S, {}); console.log('[fence] ghost ok?', S.place.ok);
  SIM.step(S, { slot: 5 }); console.log('[fence] key 5: buildT', JSON.stringify(S.buildT.map((b) => b.id))); }
// 4) firing while placing: a finger on the FIRE zone (dragging the ghost across the lower right) shoots
{ const S = rich(clearFarm()); run(S, 2); Object.assign(S, { x: 900, y: 1200 }); S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'garden'); SIM.step(S, { click: 1, cx: row.x, cy: row.y });
  const a0 = S.ammo; const fx = W - 220, fy = H - 210; for (let i = 0; i < 60; i++) SIM.step(S, { press: 1, px: fx, py: fy, touches: [[fx, fy]] });
  console.log('[fire] placing:', !!S.place, 'ammo', a0, '->', S.ammo, 'shots in 0.5 s'); }
