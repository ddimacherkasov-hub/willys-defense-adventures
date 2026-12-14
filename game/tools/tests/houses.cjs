// houses from a plan of cells (willy.md §13ya) — cd game && node tools/tests/houses.cjs. Uses the lab location (HOUSE_LAB):
// the same plans at 45°, 0°, 135°, 90° and 180°, floors, stairs up to the first floor and the attic.
globalThis.HOUSE_LAB = 1;
const SIM = require(require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const HOUSE = require(require('path').join(__dirname, '..', '..', 'live', 'house.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const V = SIM.LOCS.lab, H = Object.fromEntries(V.HOUSES.map((h) => [h.id, h]));
const kinds = (Hs, f = 1) => Hs.floors[f - 1].rooms.map((r) => r.kind).sort().join();
ok(kinds(H.cottage45) === 'bed,kitchen,living' && kinds(H.cottage0) === kinds(H.cottage45), 'the cottage: kitchen, bedroom, living room (' + kinds(H.cottage45) + ')');
ok(kinds(H.twostorey135) === 'bath,kitchen,living' && kinds(H.twostorey135, 2) === 'bath,bed,bed,living' && H.twostorey135.floors[2].attic, 'two storeys and an attic (' + kinds(H.twostorey135, 2) + ')');
ok(V.CONT.filter((c) => c[4] && c[4].fl === 2).length >= 3, 'searchable furniture upstairs too');
for (const Hs of V.HOUSES) { const [p, q] = Hs.P(...Hs.W(3.3, 7.1)); ok(Math.abs(p - 3.3) < 1e-6 && Math.abs(q - 7.1) < 1e-6, Hs.id + ': plan ↔ world round trip'); }
// every piece of furniture leans its back on a wall or faces into the room
{ const F = H.cottage45.floors[0], bed = F.furn.find((p) => p.ch === 'b'), tv = F.furn.find((p) => p.ch === 'v'), sofa = F.furn.find((p) => p.ch === 's'), ch = F.furn.filter((p) => p.ch === 'x');
  ok(bed.bk === 'q-' && tv.bk === 'q-' && sofa.bk === 'q+', 'bed head and TV to the back wall, the sofa faces the TV');
  ok(ch.every((c) => (c.p0 + c.p1) / 2 < 3 ? c.bk === 'p-' : c.bk === 'p+'), 'chairs turn their backs on the table'); }

const mk = () => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: 'lab', t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); S.z.forEach((z) => { z.deadT = 0; }); return S; };
const put = (S, Hs, p, q, fl = 1) => { [S.x, S.y] = Hs.W(p, q); S.fl = fl; S.lift = (fl - 1) * HOUSE.FH; };
const go = (S, Hs, p, q, sec) => { const [tx, ty] = Hs.W(p, q); for (let i = 0; i < 120 * sec; i++) { const dx = tx - S.x, dy = ty - S.y, m = Math.hypot(dx, dy); if (m < 8) break; SIM.step(S, { jx: dx / m, jy: dy / m }); S.hp = 100; } };
const room = (S, Hs) => { const a = HOUSE.at(V, S.x, S.y, S.fl || 1); return a && V.HOUSES[a.h] === Hs && a.room >= 0 ? Hs.floors[(S.fl || 1) - 1].rooms[a.room].kind : null; };

for (const id of ['cottage45', 'cottage0', 'cottage90']) { const Hs = H[id], S = mk();   // the front door on the bottom wall, column 4
  put(S, Hs, 4.5, 11); go(S, Hs, 4.5, 7.3, 6); ok(room(S, Hs) === 'living', id + ': in through the front door into the living room');
  go(S, Hs, 4.5, 2.5, 3); const [, q] = Hs.P(S.x, S.y); ok(q > 5.3, id + ': the wall to the kitchen holds (q ' + q.toFixed(2) + ')'); }
// up the stairs to the first floor, on up to the attic, and back down
{ const Hs = H.twostorey135, S = mk(); put(S, Hs, 11.5, 2.2); go(S, Hs, 11.6, 1.5, 2); go(S, Hs, 6.4, 1.5, 5);
  ok(S.fl === 2 && Math.abs(S.lift - HOUSE.FH) < 1 && room(S, Hs) === 'living', 'up the stairs to the landing (floor ' + S.fl + ', lift ' + (S.lift | 0) + ')');
  go(S, Hs, 6.5, 3.4, 2); go(S, Hs, 11.5, 3.5, 5); ok(S.fl === 3 && room(S, Hs) === 'attic', 'on up to the attic (floor ' + S.fl + ')');
  go(S, Hs, 11.6, 3.5, 1); go(S, Hs, 6.5, 3.5, 5); ok(S.fl === 2, 'and back down to the first floor');
  go(S, Hs, 6.5, 1.5, 2); go(S, Hs, 11.6, 1.5, 5); ok(S.fl === 1 && S.lift < 1, 'and down to the ground floor (floor ' + S.fl + ')'); }
// upstairs nothing of the ground floor is in the way, and nothing walks through the hole
{ const Hs = H.twostorey135, S = mk(); put(S, Hs, 11.5, 2.5, 2); go(S, Hs, 8, 2.5, 2); const [p] = Hs.P(S.x, S.y); ok(S.fl === 2 && p > 10.8, 'the rail round the stairwell holds (p ' + p.toFixed(2) + ')'); }
// zombies find their way: in through the doors, up the stairs
for (const [name, id, zp, zf, hp, hf] of [['outside → the cottage bedroom', 'cottage45', [4.5, 12], 1, [9.5, 3.5], 1], ['the bedroom → outside', 'cottage0', [10.4, 3.5], 1, [4.5, 13], 1],
  ['outside → upstairs bedroom', 'twostorey135', [9.5, 12.5], 1, [3.5, 8], 2], ['the attic → the kitchen', 'twostorey180', [5, 5], 3, [3, 2.5], 1]]) {
  const Hs = H[id], S = mk(), z = S.z[0]; z.deadT = -1; put(S, Hs, ...hp, hf); [z.x, z.y] = Hs.W(...zp); Object.assign(z, { fl: zf, m: 'chase', t0: S.t, hp: 9999 });
  let best = 1e9; for (let i = 0; i < 120 * 30 && best > 90; i++) { if (z.m === 'idle' || z.m === 'home') z.m = 'chase'; SIM.step(S, {}); S.hp = 100; if (z.fl === S.fl) best = Math.min(best, Math.hypot(z.x - S.x, z.y - S.y)); }
  ok(best <= 90, 'a zombie goes ' + name + ' (' + id + ', closest ' + (best | 0) + ', floor ' + z.fl + ')'); }
// another floor: out of reach both ways
{ const Hs = H.twostorey135, S = mk(), z = S.z[0]; z.deadT = -1; put(S, Hs, 9.5, 7.5, 2); [z.x, z.y] = [S.x + 30, S.y]; Object.assign(z, { fl: 1, m: 'chase', t0: S.t, hp: 9999 });
  const hp0 = S.hp; let zh = 0; for (let i = 0; i < 120 * 2; i++) { SIM.step(S, { fire: 1 }); z.m = 'windup'; z.x = S.x + 30; z.y = S.y; if (z.hp < 9999) zh = 1; }
  ok(S.hp === hp0 && !zh, 'a zombie on the floor below neither hits nor gets shot'); }
// a wall stops bullets
{ const Hs = H.cottage45, S = mk(), z = S.z[0]; z.deadT = -1; put(S, Hs, 10.5, 7.5); const zp = Hs.W(10.5, 3.5); Object.assign(z, { x: zp[0], y: zp[1], fl: 1, m: 'idle', hp: 999 });
  for (let i = 0; i < 120 * 2; i++) { SIM.step(S, { fire: 1 }); z.m = 'idle'; [z.x, z.y] = zp; } ok(z.hp === 999, 'no shot goes through the wall to a zombie in the bedroom'); }

// the dog keeps up in a house: the hero walks in and round the kitchen table, the dog is never left behind for long
for (const id of ['cottage45', 'cottage180x'].filter((k) => H[k])) { const Hs = H[id], S = mk(); put(S, Hs, 4.5, 11); [S.dog.x, S.dog.y] = Hs.W(4.5, 12); S.dog.fl = 1;
  let worst = 0; const path = [[4.5, 7.3, 4], [2.5, 6.5, 3], [1.5, 4.5, 3], [5.5, 4.5, 3], [3.5, 1.6, 3], [1.4, 2, 3], [1.4, 4.6, 3]];
  for (const [p, q, sec] of path) { go(S, Hs, p, q, sec); for (let i = 0; i < 120 * 3; i++) SIM.step(S, {}); worst = Math.max(worst, Math.hypot(S.dog.x - S.x, S.dog.y - S.y)); }
  ok(worst < 200, id + ': the dog keeps up round the kitchen (farthest after a stop ' + (worst | 0) + ')'); }
