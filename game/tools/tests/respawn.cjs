// tools/tests/respawn.cjs — dying keeps one clock (willy.md §13j, playtest 2026-12-14).
//   cd game && node tools/tests/respawn.cjs [path to sim.js]
// Break things in a raid, die, wake at the base and go back: every stamp the location kept (broken containers, loot,
// splats, gas cans) must lie in the past. A fresh clock after death put them in the future and the screen filled with a dust puff.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
let S = SIM.spawn(0); S.clearT = 0; S.z.forEach((z) => { z.deadT = 0; });
for (let i = 0; i < 120 * 200; i++) SIM.step(S, {});   // some time passes at the base
S.travel = { to: 'suburb', t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {});
S.z.forEach((z) => { z.deadT = S.t; }); const V = SIM.LOCS.suburb;
const bi = V.CONT.findIndex(([t]) => t === 'box'), [, bx, by] = V.CONT[bi]; Object.assign(S, { x: bx, y: by + 200, vx: 0, vy: 0 });
for (let i = 0; i < 120 * 3 && S.cont[bi].brokeT < 0; i++) SIM.step(S, { fire: 1 });
ok(S.cont[bi].brokeT >= 0, 'a box broken at t ' + S.cont[bi].brokeT.toFixed(1));
const tDie = S.t; S.hp = 0; S.downT = S.t; for (let i = 0; i < 120 * 3; i++) SIM.step(S, {});
ok(SIM.outOfPlay(S), 'the hero is down');
const n = SIM.respawn(S, 12345); ok(n.loc === 'farm' && n.t >= tDie, 'woke at the base, the clock runs on (' + n.t.toFixed(1) + ' ≥ ' + tDie.toFixed(1) + ')');
n.travel = { to: 'suburb', t0: n.t }; for (let i = 0; i < 360; i++) SIM.step(n, {});
const fut = []; n.cont.forEach((c, i) => { if (c && c.brokeT > n.t) fut.push('cont' + i); if (c && c.hitT > n.t) fut.push('hit' + i); });
n.loot.forEach((l) => { if (l.t0 > n.t) fut.push('loot ' + l.k); }); n.splats.forEach((s) => { if (s[2] > n.t) fut.push('splat'); }); n.gas.forEach((g, i) => { if (g > n.t) fut.push('gas' + i); });
ok(n.loc === 'suburb' && !fut.length, 'back in the suburb: nothing stamped in the future' + (fut.length ? ' — ' + fut.slice(0, 6).join(', ') : ''));
