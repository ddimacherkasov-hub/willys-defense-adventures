// zombies come back to a visited location (willy.md §13j 6e) — cd game && node tools/tests/returns.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const go = (S, id) => { S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); return S; };
const share = SIM.RAID.RETURN;
// kill every zombie of the location through the sim (hp to 0 by a hit), so S.best follows the real path
// (the others stand still far away meanwhile, the hero can't be hurt; the bat swings by itself at 150 px)
const killAll = (S) => { for (const z of S.z) if (z.deadT < 0 && !z.boss && !z.evz) { if (z.m === 'under') z.m = 'idle'; z.hp = 0.01;
  const park = S.z.filter((q) => q !== z && q.deadT < 0).map((q) => [q, q.x, q.y, q.m]);
  for (let i = 0; i < 240 && z.deadT < 0; i++) { Object.assign(S, { x: z.x - 80, y: z.y, vx: 0, vy: 0, hp: 100 }); SIM.step(S, { fire: 1 }); park.forEach(([q, x, y, m]) => Object.assign(q, { x, y, m })); } } };

ok(share === 0.35, 'the share that comes back: 35 %');
{ const S = go(SIM.spawn(0), 'suburb'); const n = S.z.filter((z) => !z.boss && !z.evz).length; killAll(S);
  ok(S.z.filter((z) => !z.boss && !z.evz).every((z) => z.deadT >= 0), 'the whole suburb shot dead (' + n + ')');
  ok(SIM.clearedOf(S, 'suburb') === 1 && S.best && S.best.suburb === 1, 'cleared 100 %, and that is remembered as the best');
  go(S, 'farm'); ok(!SIM.lockedBy(S, 'gas'), 'the gas station is open');
  go(S, 'suburb'); const back = S.z.filter((z) => z.deadT < 0 && !z.boss && !z.evz);
  ok(back.length >= n * share * 0.6 && back.length <= n * share * 1.4, 'trip 2: ' + back.length + ' of ' + n + ' are back (~35 %)');
  ok(back.every((z) => Math.hypot(z.x - z.hx, z.y - z.hy) < 80), 'each one at its own spot');
  ok(back.every((z) => Math.abs(z.hp - SIM.ZT.T[z.t].hp * SIM.ZT.mul(SIM.LOCS.suburb.tier).hp) < 1e-9), 'with full HP');
  ok(back.filter((z) => z.t === 'crawler').every((z) => z.m === 'under'), 'crawlers under the ground again');
  const pct = SIM.raidInfo(S, 'suburb').pct; ok(pct < 100 && pct > 50, 'the briefing shows it: ' + pct + ' % cleared');
  ok(!SIM.lockedBy(S, 'gas'), 'the gas station stays open even below 60 % now');
  const ids = back.map((z) => z.i).join(); go(S, 'farm'); go(S, 'suburb'); const back3 = S.z.filter((z) => z.deadT < 0 && !z.boss && !z.evz);
  ok(back3.length >= back.length && back3.map((z) => z.i).join() !== ids, 'trip 3: more come back (' + back3.length + '), different ones'); }
// the same trip number gives the same zombies back (deterministic, like the containers)
{ const run = () => { const S = go(SIM.spawn(0), 'gas'); killAll(S); go(S, 'farm'); go(S, 'gas'); return S.z.filter((z) => z.deadT < 0 && !z.boss && !z.evz).map((z) => z.i).join(); };
  ok(run() === run(), 'deterministic: the same ones come back'); }
// the boss never does
{ const S = go(SIM.spawn(0), 'suburb'), b = S.z.find((z) => z.boss); b.hp = 0.01; Object.assign(S, { x: b.x - 200, y: b.y, vx: 0, vy: 0 });
  for (let i = 0; i < 240 && b.deadT < 0; i++) SIM.step(S, { fire: 1 });
  for (let k = 0; k < 4; k++) { go(S, 'farm'); go(S, 'suburb'); } ok(b.deadT >= 0 && !S.z.some((z) => z.boss && z.deadT < 0), 'the boss never comes back (4 more trips)'); }
// a location never visited is untouched by it; the farm keeps its own rules (farm_vs_main.cjs)
{ const S = go(SIM.spawn(0), 'gas'); ok(S.z.every((z) => !z.back), 'first visit: nobody is "back"'); }
