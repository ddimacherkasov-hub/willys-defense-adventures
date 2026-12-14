// tools/tests/throw.cjs — throwables of mass destruction (willy.md §13y): the four kinds, the auto-aim, the belt and the drops.
//   cd game && node tools/tests/throw.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const TH = SIM.THR; ok(!!TH, 'throw.js is loaded');
const raid = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {}); return S; };
const crowd = (S, n, cx, cy, hp) => { S.z.forEach((q) => { q.deadT = 0; }); const zs = S.z.slice(0, n); zs.forEach((q, i) => Object.assign(q, { deadT: -1, hp, x: cx + (i % 3) * 50, y: cy + Math.floor(i / 3) * 45, m: 'idle', kx: 0, ky: 0 })); return zs; };
const run = (S, sec, f) => { for (let i = 0; i < 120 * sec; i++) { SIM.step(S, {}); if (f) f(); } };
// 1) each kind: thrown at the crowd, hurts every zombie of it; the belt count drops
for (const k of TH.KINDS) { const S = raid('industrial'); S.thr = { [k]: 1 }; S.thrSel = k; S.hp = 1e6; const zs = crowd(S, 6, S.x + 360, S.y - 40, 2000), hp0 = zs.map((q) => q.hp);
  SIM.step(S, { thrKey: 1 }); ok(S.thr[k] === 0 && S.thrown.length === 1, k + ': thrown, the belt has 0 left'); run(S, 7, () => { S.hp = 1e6; });
  const hurt = zs.filter((q, i) => q.hp < hp0[i]).length, dmg = Math.round(zs.reduce((m, q, i) => m + hp0[i] - q.hp, 0));
  ok(hurt === 6, k + ': hurt ' + hurt + '/6 of the crowd (' + dmg + ' damage in all)'); }
// 2) grenade / dynamite: full damage in the middle, half at the rim; dynamite hits harder and further
{ ok(TH.falloff(0, 230) === 1 && Math.abs(TH.falloff(229.9, 230) - 0.5) < 0.01 && TH.falloff(240, 230) === 0, 'blast falloff: 100 % → 50 % → 0');
  ok(TH.T.dynamite.r > TH.T.grenade.r && TH.T.dynamite.dmg > TH.T.grenade.dmg && TH.T.dynamite.fuse > TH.T.grenade.fuse, 'dynamite: bigger, stronger, longer fuse'); }
// 3) the auto-aim picks the thick of the crowd, never closer than AIM.min, forward when nobody is around
{ const zs = [{ x: 300, y: 0 }, { x: 420, y: 220 }, { x: 460, y: 240 }, { x: 430, y: 270 }], A = TH.aim(zs, 0, 0, 230, 1);
  ok(A.n === 3 && A.x >= 420, 'aims at the group of 3, not the lone one (n ' + A.n + ')');
  const B = TH.aim([{ x: 40, y: 0 }], 0, 0, 230, 1); ok(Math.hypot(B.x, B.y * 1.15) >= TH.AIM.min - 1, 'a zombie at the feet: thrown ' + Math.round(Math.hypot(B.x, B.y)) + ' px away');
  const C = TH.aim([], 0, 0, 230, -1); ok(C.x === -TH.AIM.ahead && C.n === 0, 'nobody around: 420 px ahead'); }
// 4) too close: the hero gets hurt by his own grenade; standing in his fire hurts too
{ const S = raid('suburb'); S.thr = { grenade: 1 }; S.thrSel = 'grenade'; S.z.forEach((q) => { q.deadT = 0; }); S.hp = 100; SIM.step(S, { thrKey: 1 });
  const o = S.thrown[0]; o.x1 = S.x + 40; o.y1 = S.y; run(S, 2); ok(S.hp < 100, 'own grenade at the feet: -' + Math.round(100 - S.hp) + ' HP');
  const R = raid('suburb'); R.z.forEach((q) => { q.deadT = 0; }); R.pools.push({ k: 'molotov', x: R.x, y: R.y, t0: R.t, lt: -9, ht: -9 }); R.hp = 100; run(R, 1.2); ok(R.hp < 100, 'standing in the fire: -' + Math.round(100 - R.hp) + ' HP'); }
// 5) acid: slows and melts (more damage from a bullet afterwards); the molotov sets alight
{ const S = raid('suburb'); const [z] = crowd(S, 1, S.x + 300, S.y, 5000); S.pools.push({ k: 'acid', x: z.x, y: z.y, t0: S.t, lt: -9, ht: -9 }); Object.assign(z, { m: 'chase' });
  run(S, 0.6); ok(z.meltT > S.t && z.slowT > S.t, 'acid: the zombie is slowed and eaten');
  const h0 = z.hp; z.meltT = S.t + 5; S.pools = []; const t = S.t; const before = z.hp; SIM.step(S, {}); z.hp = before;   // one hurt with melt vs without
  const a = SIM.ztOf(z); ok(!!a, 'zombie type known');
  const R = raid('suburb'); const [y] = crowd(R, 1, R.x + 300, R.y, 5000); R.pools.push({ k: 'molotov', x: y.x, y: y.y, t0: R.t, lt: -9, ht: -9 }); run(R, 0.6); ok(y.burnT > R.t, 'molotov: the zombie burns'); }
// 6) acid makes everything hit harder: the same pool, a melted zombie loses more
{ const dmgOf = (melt) => { const S = raid('suburb'); const [z] = crowd(S, 1, S.x + 300, S.y, 5000); if (melt) z.meltT = S.t + 100; S.pools.push({ k: 'molotov', x: z.x, y: z.y, t0: S.t, lt: -9, ht: -9 }); run(S, 2); return 5000 - z.hp; };
  const a = dmgOf(0), b = dmgOf(1); ok(b > a * 1.3, 'melted: ' + Math.round(b) + ' vs ' + Math.round(a) + ' damage (+35 %)'); }
// 7) the belt: holds max, picks the next kind when one runs out, survives death
{ const S = raid('suburb'); S.thr = { molotov: 5 }; S.thrSel = 'molotov'; S.loot.push({ id: 9999, k: 'thr', tk: 'molotov', x: S.x, y: S.y, x1: S.x, y1: S.y, t0: S.t - 1, got: -1, by: 0 });
  S.z.forEach((q) => { q.deadT = 0; }); run(S, 0.3); ok(S.thr.molotov === 5 && S.ev.some((e) => e.k === 'beltfull'), 'belt full of molotovs: the 6th stays on the ground');
  S.loot = []; S.thr = { grenade: 1, acid: 2 }; S.thrSel = 'grenade'; SIM.step(S, { thrKey: 1 }); ok(S.thrSel === 'acid', 'grenades gone: switches to acid');
  SIM.step(S, { thrNext: 1 }); ok(S.thrSel === 'acid', 'next with one kind left: stays');
  S.thr = { grenade: 1, acid: 2, dynamite: 1 }; run(S, 0.5); SIM.step(S, { thrNext: 1 }); ok(S.thrSel === 'grenade', 'next: acid → grenade (round the belt)'); SIM.step(S, { thrNext: 1 }); ok(S.thrSel === 'dynamite', 'next: grenade → dynamite (skips the missing molotov)');
  S.hp = 0; const n = SIM.respawn(S, S.t); ok(n.thr && n.thr.acid === 2 && n.thr.dynamite === 1, 'the belt survives death'); }
// 8) drops: containers (by CHANCE), zombies, the boss; never on the farm; location mix
{ let got = 0, n = 0; for (const id of ['suburb', 'gas', 'supermarket', 'industrial', 'school', 'park']) for (let trip = 0; trip < 6; trip++) { const S = raid(id); S.trip = trip; S.loot = [];
    SIM.LOCS[id].CONT.forEach((c, i) => { if (S.cont[i] && S.cont[i].brokeT < 0) { SIM.breakCont(S, i, S.t); n++; } }); got += S.loot.filter((l) => l.k === 'thr').length; }
  ok(got / n > 0.06 && got / n < 0.35, 'containers: ' + got + ' throwables from ' + n + ' containers (' + (100 * got / n).toFixed(1) + ' %)');
  const pk = {}; for (let i = 0; i < 4000; i++) { const k = TH.pick('school', i / 4000); pk[k] = (pk[k] || 0) + 1; }
  ok(pk.acid > pk.molotov && pk.molotov > pk.grenade, 'school: acid first (chem lab) ' + JSON.stringify(pk));
  const pi = {}; for (let i = 0; i < 4000; i++) { const k = TH.pick('industrial', i / 4000); pi[k] = (pi[k] || 0) + 1; } ok(pi.dynamite > pi.grenade, 'industrial: dynamite first');
  ok(!TH.pick('suburb', 0.999) || TH.WEIGHTS.suburb.dynamite === 0, 'suburb: no dynamite'); ok(TH.pick('farm', 0.5) === null, 'the farm: none');
  const F = SIM.spawn(0); F.thr = {}; for (const z of F.z) z.hp = 0.01; run(F, 0.2); ok(!F.loot.some((l) => l.k === 'thr'), 'farm zombies drop no throwables'); }
// 9) a boss always leaves 2 (blown up by dynamite here)
{ const S = raid('supermarket'), b = S.z.find((q) => SIM.ztOf(q).boss); ok(!!b, 'supermarket has its boss'); S.z.forEach((q) => { if (q !== b) q.deadT = 0; });
  b.hp = 1; Object.assign(S, { x: b.x - 380, y: b.y, hp: 1e6 }); S.thr = { dynamite: 1 }; S.thrSel = 'dynamite'; S.loot = []; SIM.step(S, { thrKey: 1 }); run(S, 4, () => { S.hp = 1e6; });
  const n1 = S.loot.filter((l) => l.k === 'thr').length; ok(b.deadT >= 0 && n1 >= 2, 'boss blown up: ' + n1 + ' throwables'); }
