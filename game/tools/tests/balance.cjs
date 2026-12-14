// the balance pass (willy.md §13j, 2026-12-13) — cd game && node tools/tests/balance.cjs [path to sim.js]
// Full-clear haul per location stays near the targets table; a standing pistol fight with each boss stays within the targets.
// Part of the raid tests; all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const { LOOT, LOCS } = SIM;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const T = { suburb: { plank: 12, scrap: 10, nail: 6, cloth: 15, food: 10, med: 4, shells: 4, coin: 60 },
  gas: { plank: 12, scrap: 25, nail: 10, cloth: 12, food: 10, med: 5, shells: 16, coin: 90 },
  industrial: { plank: 28, scrap: 32, nail: 24, cloth: 10, food: 10, med: 5, shells: 12, coin: 90 },
  park: { plank: 18, scrap: 20, nail: 12, cloth: 18, food: 12, med: 6, shells: 10, coin: 220 },
  supermarket: { plank: 9, scrap: 14, nail: 7, cloth: 13, food: 17, med: 7, shells: 8, coin: 76 },   // willy.md §13x: food and medicine
  school: { plank: 15, scrap: 15, nail: 11, cloth: 13, food: 10, med: 7, shells: 8, coin: 82 } };
for (const id in T) { const V = LOCS[id], E = LOOT.expected(id, V.tier, V.CONT, V.ZS.length);
  const off = Object.keys(T[id]).filter((k) => Math.abs(E[k] - T[id][k]) > T[id][k] * 0.35);
  ok(!off.length, id + ': full-clear haul near the targets' + (off.length ? ' — off: ' + off.map((k) => k + ' ' + E[k].toFixed(1) + '/' + T[id][k]).join(', ') : '')); }
// the real rolls agree with the expectation (breaking every container of the suburb in many trips)
{ const V = LOCS.suburb; let n = 0, med = 0, sh = 0; const trips = 60;
  for (let trip = 1; trip <= trips; trip++) V.CONT.forEach(([type], i) => { for (const { k, n: q } of LOOT.roll(type, { loc: 'suburb', tier: V.tier, i, trip })) { if (k === 'med') med += q; if (k === 'shells') sh += q; n++; } });
  const E = LOOT.expected('suburb', V.tier, V.CONT, 0); ok(Math.abs(med / trips - E.med) < 1.2 && Math.abs(sh / trips - E.shells) < 2.5, 'suburb containers, 60 trips: medkits ' + (med / trips).toFixed(1) + ' (exp. ' + E.med.toFixed(1) + '), shells ' + (sh / trips).toFixed(1) + ' (exp. ' + E.shells.toFixed(1) + ')'); }
// the farm keeps its numbers (no balance knobs on it)
ok(!LOOT.FOCUS.farm.empty, 'the farm has no empty-roll share');
// a boss's loot ignores the empty rolls
ok(LOOT.roll('stash', { loc: 'suburb', tier: 1, i: 900, trip: 1, full: 1 }).length >= 3, 'a boss drop is never cut by empty rolls');
// boss fights: standing still, pistol only, the hero kept alive — damage taken and time within the targets
const B = { suburb: [100, 20], gas: [140, 30], supermarket: [140, 30], industrial: [180, 40], school: [180, 40], park: [220, 50] };
for (const id in B) { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 312; i++) SIM.step(S, {});
  const b = S.z.find((z) => z.boss); S.z.forEach((z) => { if (z !== b) z.deadT = 0; }); Object.assign(S, { x: b.x - 450, y: b.y, vx: 0, vy: 0, hp: 100 });
  let dmg = 0, t = 0; for (; t < 120 * 120 && b.deadT < 0; t++) { SIM.step(S, { fire: 1 }); dmg += 100 - S.hp; S.hp = 100; }
  ok(b.deadT >= 0 && dmg <= B[id][0] && t / 120 <= B[id][1], id + ' boss: ' + (t / 120).toFixed(1) + ' s, hero took ' + dmg.toFixed(0) + ' (targets ≤ ' + B[id][1] + ' s, ≤ ' + B[id][0] + ')'); }
