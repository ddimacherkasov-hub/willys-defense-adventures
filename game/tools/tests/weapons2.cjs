// tools/tests/weapons2.cjs — the shooter zombie, the crossbow and the flamethrower (willy.md §13x).
//   cd game && node tools/tests/weapons2.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = SIM.GEAR;
const raid = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {}); return S; };
const arm = (S, kind) => { const it = G.roll(3, { tier: 3, slot: 'weapon', minRar: 2 }); it.kind = kind; it.main = { dmg: 0 }; it.bon = []; SIM.wearItem(S, it); S.cond = 1; };
// 1) the shooter: aims, locks, fires a visible bullet; standing still gets hit, side-stepping the locked line does not
{ const S = raid('industrial'), z = S.z.find((q) => q.t === 'shooter' && q.deadT < 0); ok(!!z, 'industrial has shooters (' + S.z.filter((q) => q.t === 'shooter').length + ')');
  S.z.forEach((q) => { if (q !== z) q.deadT = 0; }); Object.assign(S, { x: 2400, y: 1250, hp: 1e6 }); Object.assign(z, { x: 2860, y: 1250, m: 'chase' });
  let wind = 0, shot = 0, hit = 0; for (let i = 0; i < 120 * 6; i++) { SIM.step(S, {}); S.hp = 1e6; if (z.m === 'windup') wind++; if (S.ev.some((e) => e.k === 'zshot' && e.t === S.t)) shot++; if (S.ev.some((e) => e.k === 'hurt' && e.t === S.t)) hit++; }
  ok(wind > 0 && shot >= 1, 'it aims (laser) and fires (' + shot + ' shots in 6 s)'); ok(hit >= 1, 'standing still: hit ' + hit + ' time(s)');
  const R = raid('industrial'), y = R.z.find((q) => q.t === 'shooter' && q.deadT < 0); R.z.forEach((q) => { if (q !== y) q.deadT = 0; }); Object.assign(R, { x: 2400, y: 1250, hp: 1e6 }); Object.assign(y, { x: 2860, y: 1250, m: 'chase' });
  let dodged = 0, hits2 = 0; for (let i = 0; i < 120 * 6; i++) { const locked = y.m === 'windup' && R.t - y.t0 > SIM.ztOf(y).windup - SIM.ztOf(y).shoot.lock; SIM.step(R, locked || R.spit.length ? { jx: 0, jy: (Math.floor(R.t / 2) % 2) ? 1 : -1 } : {}); R.hp = 1e6;
    if (R.ev.some((e) => e.k === 'hurt' && e.t === R.t)) hits2++; if (R.ev.some((e) => e.k === 'zshot' && e.t === R.t)) dodged++; }
  ok(dodged >= 1 && hits2 < dodged, 'stepping out of the locked line dodges (' + (dodged - hits2) + '/' + dodged + ')'); }
// 2) the crossbow: one bolt goes through 3 zombies in a row
{ const S = raid('suburb'); arm(S, 'crossbow'); ok(SIM.gunOf(S).mag === 1 && SIM.gunOf(S).pierce === 3, 'crossbow: 1 bolt, pierces 3');
  S.z.forEach((q) => { q.deadT = 0; }); const zs = S.z.slice(0, 4); zs.forEach((q, i) => Object.assign(q, { deadT: -1, hp: 200, x: S.x + 200 + i * 70, y: S.y, m: 'idle', kx: 0, ky: 0 }));
  const hp0 = zs.map((q) => q.hp); S.aim = 0; SIM.step(S, { fire: 1 }); for (let i = 0; i < 60; i++) SIM.step(S, {});
  const hurt = zs.filter((q, i) => q.hp < hp0[i]).length; ok(hurt === 3, 'one bolt hurt ' + hurt + ' zombies in a row'); }
// 3) the flamethrower: burns the cone, sets alight, overheats after 4 s
{ const S = raid('suburb'); arm(S, 'flamer'); S.z.forEach((q) => { q.deadT = 0; }); const z = S.z[0]; Object.assign(z, { deadT: -1, hp: 500, x: S.x + 160, y: S.y + 10, m: 'idle', kx: 0, ky: 0 });
  const behind = S.z[1]; Object.assign(behind, { deadT: -1, hp: 500, x: S.x - 200, y: S.y, m: 'idle' });
  for (let i = 0; i < 120; i++) SIM.step(S, { fire: 1 }); ok(z.hp < 500 - 15 && z.burnT > S.t, 'flame: the zombie in front burns (' + Math.round(500 - z.hp) + ' dmg in 1 s)');
  ok(behind.hp === 500, 'the one behind is untouched');
  z.deadT = 0; behind.deadT = 0; S.heat = 0; for (let i = 0; i < 120 * 4.2; i++) SIM.step(S, { fire: 1 });   // nobody close: no bat swings in between ok(S.ohT > S.t && S.ohT - S.t < 2.5, 'it overheats after 4 s of fire (cools till +' + (S.ohT - S.t).toFixed(1) + ' s)');
  const h0 = z.hp; for (let i = 0; i < 120; i++) SIM.step(S, { fire: 1 }); ok(S.ohT > S.t || z.hp < h0, 'cooling down: no fire until it cools'); }
// 4) rolls: crossbow and flamethrower only from tier 3, the flamethrower Rare+
{ const ks = {}; for (let i = 0; i < 1500; i++) { const it = G.roll(i * 1.31, { tier: 4, slot: 'weapon' }); ks[it.kind] = (ks[it.kind] || 0) + 1; if (it.kind === 'flamer' && it.rar < 2) ks.bad = 1; }
  ok(ks.crossbow > 0 && ks.flamer > 0 && !ks.bad, 'tier 4 weapons: ' + JSON.stringify(ks));
  ok([...Array(500)].every((_, i) => { const it = G.roll(i, { tier: 2, slot: 'weapon' }); return !['crossbow', 'flamer'].includes(it.kind) || it.rar >= 3; }), 'below tier 3 only as an Epic or Legendary find'); }
