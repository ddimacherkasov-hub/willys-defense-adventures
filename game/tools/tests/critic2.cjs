// tools/tests/critic2.cjs — the fixes after the critics' second play-through (willy.md §13ac).
//   cd game && node tools/tests/critic2.cjs [path to sim.js]
globalThis.HOUSE_LAB = 1;   // the house lab (floors) is checked too
const path = require('path');
const SIM = require(process.argv[2] || path.join(__dirname, '..', '..', 'live', 'sim.js'));
const HOUSE = require(path.join(path.dirname(process.argv[2] || path.join(__dirname, '..', '..', 'live', 'sim.js')), 'house.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const run = (S, n, inp) => { for (let i = 0; i < n; i++) SIM.step(S, typeof inp === 'function' ? inp(i, S) : (inp || {})); return S; };
const sec = (S, s, inp) => run(S, Math.round(s * 120), inp);
const go = (id, S) => { S = S || SIM.spawn(0); if (S.clearT < 0) S.clearT = 0; S.travel = { to: id, t0: S.t }; return run(S, 360); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99; return S; };
const F = SIM.LOCS.farm;

// 1) the base pays from the storehouse and the backpack together (TODO-1)
{ const S = clearFarm(); S.built = { workshop: 1, hospital: 1 }; S.store = { plank: 0, scrap: 1, nail: 0, cloth: 0 }; S.bag = { plank: 4, scrap: 9, nail: 6, cloth: 3 };
  S.menu = 'shop'; S.shop = 'mac'; const ammo = SIM.SHOP_ROWS(S).find((r) => r.id === 'ammo');
  ok(ammo.ok, 'Mac: shells can be made with scrap in the backpack');
  const need = ammo.cost.scrap; SIM.step(S, { click: 1, cx: ammo.x, cy: ammo.y });
  ok(S.store.scrap === 0 && S.bag.scrap === 10 - need, 'the storehouse pays first, the backpack the rest (store ' + S.store.scrap + ', bag ' + S.bag.scrap + ')'); }
// 2) an old save whose clock restarted at 0: the clock jumps past its stamps (TODO-2)
{ const S = clearFarm(); S.clearT = S.t + 300; const z = S.z.find((q) => q.deadT < 0); Object.assign(z, { m: 'windup', t0: S.t + 400 });
  const P = Object.assign(SIM.create(S.loc), JSON.parse(JSON.stringify(Object.assign({}, S, { ev: [], b: [], clk: 0 }))), { ev: [] }); SIM.step(P, {});
  ok(P.t > P.clearT + 0.5, 'a loaded save with stamps in the future moves its clock past them'); sec(P, 6); ok(!(P.t - P.clearT < 5), 'the FARM CLEARED banner is gone within 5 s'); }
// 3) a fallen hero opens no HERO menu, and a Health point lifts nobody
{ const S = go('industrial'); S.pts = 3; S.hp = 0; S.downT = S.t; sec(S, 0.5); SIM.step(S, { heroKey: 1 });
  ok(S.menu !== 'hero', 'HERO does not open while he lies dead'); sec(S, 4); ok(SIM.outOfPlay(S), 'the death plays out'); }
// 4) the editor is closed upstairs in the home
{ const S = clearFarm(); S.z.forEach((z) => { z.deadT = 0; }); run(S, 2); S.floor = 2; ok(!SIM.editOn(S), 'no EDIT upstairs at home'); S.floor = 1; ok(SIM.editOn(S), 'EDIT downstairs'); }
// 5) a grenade does not blast through a raid building; noise does not aggro through it
{ const S = go('suburb'), q = SIM.LOCS.suburb.SOLIDS.find((s) => s.rect); S.z.forEach((z) => { z.deadT = 0; }); const z = S.z[0];
  Object.assign(S, { x: (q.x0 + q.x1) / 2, y: q.y1 + 60, vx: 0, vy: 0 }); Object.assign(z, { deadT: -1, hp: 500, x: (q.x0 + q.x1) / 2, y: q.y0 - 60, m: 'idle', kx: 0, ky: 0 });
  S.thr = { grenade: 1 }; S.thrSel = 'grenade'; const h0 = z.hp; SIM.step(S, { thrKey: 1 }); sec(S, 3);
  ok(z.hp === h0, 'a grenade does not reach a zombie behind a house (' + Math.round(h0 - z.hp) + ' dmg)'); }
// 6) houses: spit from the floor below does not reach the hero upstairs
if (SIM.LOCS.lab) { const V = SIM.LOCS.lab, Hs = V.HOUSES.find((h) => h.id === 'twostorey135');
  const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: 'lab', t0: S.t }; sec(S, 2.6); S.z.forEach((z) => { z.deadT = 0; });
  const put = (o, p, q, fl) => { [o.x, o.y] = Hs.W(p, q); o.fl = fl; o.lift = (fl - 1) * HOUSE.FH; };
  let sp = null; for (let p = 1; p < Hs.NI && !sp; p += 0.5) for (let q = 1; q < Hs.NJ && !sp; q += 0.5) { const a = HOUSE.at(V, ...Hs.W(p, q), 2), b = HOUSE.at(V, ...Hs.W(p, q), 1); if (a && a.room >= 0 && b && b.room >= 0) sp = [p, q]; }
  const z = S.z[0]; Object.assign(z, { deadT: -1, hp: 500, t: 'spitter', m: 'chase', kx: 0, ky: 0 }); S.wpn = 'bat'; const h0 = S.hp;
  for (let i = 0; i < 120 * 8; i++) { put(z, sp[0] + 2.5, sp[1], 1); SIM.step(S, {}); put(S, sp[0], sp[1], 2); S.vx = S.vy = 0; }
  ok(S.hp === h0, 'spit from the ground floor does not hit him upstairs (' + h0 + ' -> ' + Math.round(S.hp) + ')'); }
// 7) a paid build survives a death
{ const S = clearFarm(); S.built = { workshop: 1 }; const p = F.PLOTS.find((q) => q.id === 'workshop'); S.buildT.push({ id: 'workshop', t0: S.t, x: p.x, y: p.y, dur: 10, up: 2 });
  go('suburb', S); S.hp = 0; S.downT = S.t; sec(S, 2.5); const N = SIM.respawn(S, 0); sec(N, 15); ok(SIM.blvOf(N, 'workshop') === 2, 'the paid workshop upgrade finishes after a death'); }
// 8) a lone zombie still lands hits on a hero standing with the auto-bat
{ const S = go('park'); S.z.forEach((z) => { z.deadT = 0; }); Object.assign(S, { x: SIM.LOCS.park.START[0] + 300, y: SIM.LOCS.park.START[1] }); S.hp = 1000; S.wpn = 'bat';
  const z = S.z[0]; Object.assign(z, { deadT: -1, hp: 1e6, t: 'shambler', x: S.x + 200, y: S.y, m: 'chase', kx: 0, ky: 0 });
  let hits = 0; for (let i = 0; i < 120 * 30; i++) { SIM.step(S, {}); for (const e of S.ev) if (e.t === S.t && e.k === 'hurt') hits++; }
  ok(hits >= 3, 'one zombie vs the auto-bat: it still lands hits (' + hits + ' in 30 s)'); }
// 9) the editor keeps walk-in buildings off the base fence
{ const S = clearFarm(); S.z.forEach((z) => { z.deadT = 0; }); run(S, 2); SIM.ED.enter(S); let n = 0, bad = 0;
  for (let bi = 0; bi < F.BLDS.length; bi++) for (const f of F.FENCE) { const key = 'bld:' + bi, mx = (f.a[0] + f.b[0]) / 2, my = (f.a[1] + f.b[1]) / 2;
    S.lay = { farm: { mv: { [key]: [Math.round(mx), Math.round(my + 120)] } } }; SIM.ED.apply(S, F);
    const g = F.BLDS.find((q) => !q.dyn && q.id === F.BLDS[bi].id); if (!g || SIM.inBld(mx, my) < 0) continue; n++; if (SIM.ED.fits(S, F, key)) bad++; }
  ok(n > 0 && bad === 0, 'no walk-in building may cover the base fence (' + bad + ' of ' + n + ' allowed)'); }
// 10) BUILD: the ghost starts on its own plot, where it fits; a card it can't pay for says so; Esc cancels placing
{ const S = clearFarm(); S.z.forEach((z) => { z.deadT = 0; }); run(S, 2); Object.assign(S, { x: 1200, y: 1500 }); S.menu = 'build';
  const r = SIM.BUILD_ROWS(S).find((b) => b.id === 'workshop'); SIM.step(S, { click: 1, cx: r.x, cy: r.y });
  ok(S.place && SIM.placeOk(S, 'workshop', S.place.x, S.place.y), 'the workshop ghost starts where it can be built (' + (S.place && [Math.round(S.place.x), Math.round(S.place.y)]) + ')');
  SIM.step(S, { menuKey: 1 }); ok(!S.place && S.menu !== 'pause', 'Esc cancels placing, the pause menu stays shut');
  const p = F.PLOTS.find((q) => Object.keys(q.cost).length); if (p) { S.store = { plank: 0, scrap: 0, nail: 0, cloth: 0 }; S.bag = { plank: 0, scrap: 0, nail: 0, cloth: 0 }; S.baseLv = 9; S.menu = 'build';
    const r2 = SIM.BUILD_ROWS(S).find((b) => b.id === p.id); if (r2) { S.ev = []; SIM.step(S, { click: 1, cx: r2.x, cy: r2.y }); ok(S.ev.some((e) => e.k === 'need'), 'a card it cannot pay for says NOT ENOUGH'); } } }
