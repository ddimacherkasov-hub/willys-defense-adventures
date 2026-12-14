// houses from a plan of cells (willy.md §13y) — cd game && node tools/tests/houses.cjs. Uses the lab location (HOUSE_LAB).
globalThis.HOUSE_LAB = 1;
const SIM = require(require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const HOUSE = require(require('path').join(__dirname, '..', '..', 'live', 'house.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const V = SIM.LOCS.lab, Hs = V.HOUSES[0];
ok(Hs.rooms.length === 6 && Hs.rooms.map((r) => r.kind).sort().join() === 'bath,bed,bed,garage,kitchen,living', 'the ranch: 6 rooms (' + Hs.rooms.map((r) => r.kind) + ')');
ok(Hs.doors.length === 6 && V.CONT.filter((c) => c[4] && c[4].house === 0).length >= 6, 'doors and searchable furniture (' + Hs.doors.length + ' doors)');
const mk = () => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: 'lab', t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); S.z.forEach((z) => { z.deadT = 0; }); return S; };
const go = (S, tx, ty, sec) => { for (let i = 0; i < 120 * sec; i++) { const dx = tx - S.x, dy = ty - S.y, m = Math.hypot(dx, dy); if (m < 10) break; SIM.step(S, { jx: dx / m, jy: dy / m }); } };
{ const S = mk(), d = Hs.doors.find((q) => q.j === Hs.NJ - 1); go(S, d.x, d.y + 120, 5); go(S, d.x, d.y - 150, 3);
  const a = HOUSE.at(V, S.x, S.y); ok(a && Hs.rooms[a.room].kind === 'living', 'in through the front door: the living room');
  go(S, S.x, 300, 3); ok(S.y > Hs.cy(5), 'the wall north of the living room holds (' + (S.y | 0) + ')'); }
{ const S = mk(); const blk = HOUSE.blocked(V, Hs.cx(3), Hs.cy(2), Hs.cx(9), Hs.cy(2)); ok(blk, 'a wall between the two bedrooms blocks sight and bullets'); }
// a zombie finds its way through the doors
for (const [name, zp, hp] of [['outside → bath', [2600, 1700], [1400, 1100]], ['bedroom → outside', [1150, 600], [2400, 1800]], ['bath → kitchen', [1300, 1080], [2100, 700]]]) {
  const S = mk(), z = S.z[0]; z.deadT = -1; Object.assign(S, { x: hp[0], y: hp[1] }); Object.assign(z, { x: zp[0], y: zp[1], m: 'chase', t0: S.t });
  let best = 1e9; for (let i = 0; i < 120 * 25 && best > 90; i++) { if (z.m === 'idle' || z.m === 'home') z.m = 'chase'; SIM.step(S, {}); S.hp = 100; best = Math.min(best, Math.hypot(z.x - S.x, z.y - S.y)); }
  ok(best <= 90, 'a zombie goes ' + name + ' through the doors (closest ' + (best | 0) + ')'); }
// a bullet fired at a wall stops there
{ const S = mk(); Object.assign(S, { x: Hs.cx(11), y: Hs.cy(8), faceX: 1 }); const z = S.z[0]; z.deadT = -1; Object.assign(z, { x: Hs.cx(11), y: Hs.cy(3), m: 'idle', hp: 999 });
  const hp0 = z.hp; for (let i = 0; i < 120 * 2; i++) { SIM.step(S, { fire: 1 }); z.m = 'idle'; z.x = Hs.cx(11); z.y = Hs.cy(3); } ok(z.hp === hp0, 'no shot goes through the wall to a zombie in the bedroom'); }
