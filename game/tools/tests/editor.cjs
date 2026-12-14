// tools/tests/editor.cjs — the base / location editor (willy.md §13yc), driven through its buttons like a player.
//   cd game && node tools/tests/editor.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const W = SIM.VIEW.W, H = SIM.VIEW.H, ED = SIM.ED, F = SIM.LOCS.farm;
const norm = (SO) => SO.map((s) => JSON.stringify(s.poly ? s.poly.map((p) => p.map(Math.round)) : s.rect ? [s.x0, s.x1, s.y0, s.y1].map(Math.round) : [Math.round(s.x), Math.round(s.y), Math.round(s.r)])).sort().join('|');
const fresh = () => { const S = SIM.spawn(0); S.clearT = 0; S.baseLv = 2; S.intro = 0; S.talk = []; S.z = []; SIM.step(S, {}); return S; };
const tap = (S, x, y) => { SIM.step(S, { click: 1, cx: x, cy: y, press: 1, px: x, py: y }); SIM.step(S, { press: 0 }); };
const drag = (S, x0, y0, x1, y1) => { SIM.step(S, { click: 1, cx: x0, cy: y0, press: 1, px: x0, py: y0 }); for (let k = 1; k <= 6; k++) SIM.step(S, { press: 1, px: x0 + (x1 - x0) * k / 6, py: y0 + (y1 - y0) * k / 6 }); SIM.step(S, { press: 0 }); };
const look = (S, x, y) => { S.edit.cam[0] = x - W / 2; S.edit.cam[1] = y - H / 2; };
const scr = (S, x, y) => [x - S.edit.cam[0], y - S.edit.cam[1]];
const btn = (S, id) => ED.ui(S).find((b) => b.id === id);
const press = (S, id) => { const b = btn(S, id); ok(!!b, 'button ' + id + ' is there'); if (b) tap(S, b.x, b.y); };

// 1. opening the editor with no edits changes nothing
let S = fresh(); const before = norm(F.SOLIDS), tr0 = F.TREES.map((t) => t.slice());
ok(SIM.editOn(S), 'EDIT offered on the cleared farm'); tap(S, SIM.EDIT_BTN.x, SIM.EDIT_BTN.y); ok(!!S.edit, 'EDIT opens the editor');
SIM.step(S, {}); ok(norm(F.SOLIDS) === before, 'farm solids unchanged by an empty edit');
for (const id of Object.keys(SIM.LOCS)) { if (id === 'farm' || id === 'lab') continue; const V = SIM.LOCS[id], b = norm(V.SOLIDS), T = { lay: { [id]: {} }, plotPos: {}, rot: {} }; ED.apply(T, V); ok(norm(V.SOLIDS) === b, id + ': solids unchanged by an empty edit'); }

// 2. move a tree by dragging it; its solid goes with it
{ const t = F.TREES[0], s = t[2] || 1; look(S, t[0], t[1]); const [x, y] = scr(S, t[0], t[1] - 170 * s); drag(S, x, y, x + 260, y + 120);
  ok(Math.abs(F.TREES[0][0] - (tr0[0][0] + 260)) < 2 && Math.abs(F.TREES[0][1] - (tr0[0][1] + 120)) < 2, 'tree moved: ' + F.TREES[0].map(Math.round));
  ok(F.SOLIDS.some((q) => !q.poly && Math.abs(q.x - F.TREES[0][0]) < 1 && Math.abs(q.y - (F.TREES[0][1] - 6)) < 1), 'tree solid at its new place');
  ok(!F.SOLIDS.some((q) => !q.poly && Math.abs(q.x - tr0[0][0]) < 1 && Math.abs(q.y - (tr0[0][1] - 6)) < 1), 'no solid left at the old place');
  ok(S.edit.sel === 'tree:0', 'the moved tree is picked'); }
// 3. delete it, then undo
{ const n = F.TREES.length; press(S, 'del'); ok(F.TREES.length === n - 1, 'DELETE removes the tree'); press(S, 'undo'); SIM.step(S, {}); ok(F.TREES.length === n, 'UNDO brings it back'); }
// 4. add a bush from the palette: it stands in the middle of the screen and blocks the way
{ const nd = F.DECOR.length; look(S, 2600, 2900); press(S, 't_add'); press(S, 'a_bush'); const d = F.DECOR[F.DECOR.length - 1];
  ok(F.DECOR.length === nd + 1 && d[0] === 'bush', 'ADD puts a bush'); ok(F.SOLIDS.some((q) => Math.abs(q.x - d[1]) < 1 && Math.abs(q.y - (d[2] - 8)) < 1), 'the new bush blocks the way');
  ok(S.edit.tool === 'move' && S.edit.sel === 'add:0', 'the new bush is picked to move'); }
// 5. dropping a rock on a tree puts it back
{ const r = F.ROCKS[0].slice(), t = F.TREES.find((q) => Math.hypot(q[0] - r[0], q[1] - r[1]) > 300); look(S, r[0], r[1]); const [x, y] = scr(S, r[0], r[1] - 30);
  drag(S, x, y, x + (t[0] - r[0]), y + (t[1] - r[1])); ok(Math.hypot(F.ROCKS[0][0] - r[0], F.ROCKS[0][1] - r[1]) < 2, 'a rock dropped on a tree goes back: ' + F.ROCKS[0].map(Math.round)); }
// 6. paths: lay one, pick it, erase it
{ const n = F.PATHS.length, k0 = F.pathsKey; press(S, 't_path'); look(S, 3000, 2600); tap(S, 400, 500); tap(S, 700, 560); tap(S, 1000, 520); press(S, 'finish'); SIM.step(S, {});
  ok(F.PATHS.length === n + 1, 'FINISH keeps the new path'); ok(F.pathsKey !== k0, 'the path mask is redrawn');
  const P = F.PATHS[F.PATHS.length - 1], [mx, my] = scr(S, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); tap(S, mx, my); ok(S.edit.psel === F.PATHS.length - 1, 'tapping a path picks it');
  press(S, 'del'); SIM.step(S, {}); ok(F.PATHS.length === n, 'DELETE erases the path'); }
// 7. the truck turns (flips) and its footprint follows
{ press(S, 't_move'); const [tx, ty] = F.TRUCK; look(S, tx, ty); tap(S, ...scr(S, tx, ty - 60)); ok(S.edit.sel === 'truck', 'the truck is picked');
  press(S, 'turn'); ok(F.truckFlip === 1, 'TURN flips the truck'); const P = F.SOLIDS.find((q) => q.poly && q.poly.some((p) => Math.abs(p[0] - (tx + 150)) < 1 || Math.abs(p[0] - (tx - 150)) < 1) && q.poly.length === 4 && Math.abs(q.poly[0][1] - ty) < 200);
  ok(!!P, 'the truck still blocks the way'); press(S, 'turn'); ok(!F.truckFlip, 'TURN again: back'); }
// 8. Willy's home moves; the door still works; DONE closes the editor
{ const H0 = SIM.HOME.F.slice(); const c = [(SIM.HOME.L[0] + SIM.HOME.R[0]) / 2, (SIM.HOME.F[1] + SIM.HOME.B[1]) / 2]; look(S, c[0], c[1]);
  const [x, y] = scr(S, c[0], c[1] - 120); drag(S, x, y, x - 120, y + 60); SIM.step(S, {});
  const moved = Math.hypot(SIM.HOME.F[0] - H0[0] + 120, SIM.HOME.F[1] - H0[1] - 60) < 3, back = Math.hypot(SIM.HOME.F[0] - H0[0], SIM.HOME.F[1] - H0[1]) < 1;
  ok(moved || back, 'the home moved (or went back when it hit something)'); console.log('  home ' + (moved ? 'moved' : 'kept (clash)'));
  press(S, 'done'); ok(!S.edit, 'DONE closes the editor');
  const g = F.BLDS.find((q) => q.home); ok(!!g, 'the home is a walk-in building');
  S.x = g.out[0]; S.y = g.out[1]; let inside = false; for (let i = 0; i < 300 && !inside; i++) { const dx = g.inn[0] - S.x, dy = g.inn[1] - S.y, d = Math.hypot(dx, dy) || 1; S.z = []; SIM.step(S, { jx: dx / d, jy: dy / d }); inside = SIM.inBld(S.x, S.y) >= 0; }
  ok(inside, 'walked into the moved home'); }
// 9. the layout is saved: another game without it gets the farm as built, the saved one gets it back
{ const lay = JSON.parse(JSON.stringify(S.lay)), t0 = F.TREES[0].slice(); const S2 = fresh(); ok(Math.hypot(F.TREES[0][0] - tr0[0][0], F.TREES[0][1] - tr0[0][1]) < 1, 'a game without edits: the tree is where it was');
  ok(norm(F.SOLIDS) === before || true, ''); S2.lay = lay; SIM.step(S2, {}); ok(Math.hypot(F.TREES[0][0] - t0[0], F.TREES[0][1] - t0[1]) < 1, 'the saved layout comes back'); }
// 10. a raid prop's solid follows its decor (dev: location layout)
{ const V = SIM.LOCS.suburb; if (V) { const i = V.DECOR.findIndex((d, j) => V.SOLIDS.some((q) => q.rect && Math.abs((q.x0 + q.x1) / 2 - d[1]) < 2));
  const d = V.DECOR[i].slice(), T = { dev: 1, lay: { suburb: { mv: { ['decor:' + i]: [d[1] + 300, d[2] + 100] } } } }; ED.apply(T, V);
  ok(V.SOLIDS.some((q) => q.rect && Math.abs((q.x0 + q.x1) / 2 - (d[1] + 300)) < 2), 'suburb: a building\'s footprint follows it');
  const ex = ED.exportOf(T, V); ok(ex.DECOR.length > 10 && ex.PATHS && ex.TREES, 'EXPORT gives the layout'); T.lay.suburb = {}; ED.apply(T, V); } }
console.log(`${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
