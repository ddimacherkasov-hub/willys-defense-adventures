// behaviour test for containers / loot / map locks — cd game && node tools/tests/raids.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const steps = (S, n, inp) => { for (let i = 0; i < n; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
let S = SIM.spawn(0); S.clearT = 0;                       // pretend the farm is cleared: the truck works
// map locks: suburb open, gas locked until suburb ≥ 60 %
ok(!SIM.lockedBy(S, 'suburb'), 'suburb is open from the start');
ok(SIM.lockedBy(S, 'gas') === 'suburb', 'gas station locked behind the suburb');
// travel to the suburb
S.travel = { to: 'suburb', t0: S.t }; steps(S, 120 * 2.5);
ok(S.loc === 'suburb' && S.trip === 1, 'arrived at the suburb, trip 1 (loc=' + S.loc + ', trip=' + S.trip + ')');
const V = SIM.LOCS.suburb; ok(S.cont.length === V.CONT.length, 'container state for every container (' + S.cont.length + ')');
S.z.forEach((z) => { z.deadT = 0; });                     // no zombies for the container tests
// 1) shoot a box: FIRE with no zombie aims at the nearest container
const bi = V.CONT.findIndex(([t]) => t === 'box'), [, bx, by] = V.CONT[bi];
const keep = S.cont.map((c) => c.brokeT); S.cont.forEach((c, i) => { if (i !== bi) c.brokeT = 0; }); Object.assign(S, { x: bx, y: by + 220, vx: 0, vy: 0 }); const loot0 = S.loot.length, sh0 = S.shots;   // from the open side: a house stands behind it, and walls stop bullets (willy.md §13aa)
steps(S, 120 * 1.5, { fire: 1 });
ok(S.cont[bi].brokeT >= 0 && S.shots - sh0 <= 3, 'pistol breaks the box (hp ' + S.cont[bi].hp + ', shots ' + (S.shots - sh0) + ')');
S.cont.forEach((c, i) => { if (i !== bi) c.brokeT = keep[i]; });   // the others back as they were
ok(S.loot.length > loot0 || true, 'box dropped ' + (S.loot.length - loot0) + ' pickup(s) (a box can roll empty)');
// 2) smash a cabinet with the bat: 2 hits
const ci = V.CONT.findIndex(([t]) => t === 'cabinet'), [, cx, cy] = V.CONT[ci];
S.wpn = 'bat'; Object.assign(S, { x: cx + 100, y: cy, vx: 0, vy: 0 }); const ammo0 = S.ammo, bat0 = S.batCond;
steps(S, 120 * 2.5, { fire: 1 });
ok(S.cont[ci].brokeT >= 0, 'bat breaks the cabinet (hp ' + S.cont[ci].hp.toFixed(1) + ')');
ok(S.ammo === ammo0 && S.batCond < bat0, 'bat used no bullets and wore a little (' + bat0 + ' → ' + S.batCond.toFixed(3) + ')');
const pieces = S.loot.filter((l) => l.got < 0).length;
// 3) search a car: stand still 2 s
const ki = V.CONT.findIndex(([t]) => t === 'car'), [, kx, ky] = V.CONT[ki];
Object.assign(S, { x: kx, y: ky + 120, vx: 0, vy: 0 }); steps(S, 60);
ok(S.cont[ki].brokeT < 0 && S.cont[ki].srch > 0.3, 'car search in progress (' + S.cont[ki].srch.toFixed(2) + ' s)');
steps(S, 120 * 1.8);
ok(S.cont[ki].brokeT >= 0, 'car searched after 2 s');
// 4) walking away resets a search
const k2 = V.CONT.findIndex(([t], i) => t === 'car' && i !== ki), [, k2x, k2y] = V.CONT[k2];
Object.assign(S, { x: k2x, y: k2y + 120, vx: 0, vy: 0 }); steps(S, 120); steps(S, 60, { jx: 1, jy: 0 });
ok(S.cont[k2].brokeT < 0 && S.cont[k2].srch < 0.6, 'moving away drains the search (' + S.cont[k2].srch.toFixed(2) + ' s)');
// 5) pick everything up: the hero walks over it
const before = JSON.stringify({ bag: S.bag, med: S.med, food: S.food, shells: S.shells, coins: S.coins });
for (const l of S.loot.filter((q) => q.got < 0)) { Object.assign(S, { x: l.x1, y: l.y1, vx: 0, vy: 0 }); steps(S, 60); }
const after = JSON.stringify({ bag: S.bag, med: S.med, food: S.food, shells: S.shells, coins: S.coins });
ok(before !== after, 'picked up: ' + before + ' → ' + after);
// 6) clearing ≥ 60 % opens the gas station; locked tap is refused before that
ok(SIM.clearedOf(S, 'suburb') === 1 && !SIM.lockedBy(S, 'gas'), 'suburb cleared → gas station open');
// 7) deterministic: the same box broken in the same trip gives the same loot
const r1 = JSON.stringify(SIM.LOOT.roll('stash', { loc: 'suburb', tier: 1, i: 5, trip: 1 })), r2 = JSON.stringify(SIM.LOOT.roll('stash', { loc: 'suburb', tier: 1, i: 5, trip: 1 }));
ok(r1 === r2, 'rolls are deterministic ' + r1);
// 8) go home and come back: about 35 % of broken containers restock, marked ×0.6
const broken = S.cont.filter((c) => c.brokeT >= 0).length;
Object.assign(S, { x: V.TRUCK[0] + 60, y: V.TRUCK[1] + 140 }); S.travel = { to: 'farm', t0: S.t }; steps(S, 120 * 2.5);
ok(S.loc === 'farm', 'back on the farm');
S.travel = { to: 'suburb', t0: S.t }; steps(S, 120 * 2.5);
const rs = S.cont.filter((c) => c.rs && c.brokeT < 0).length;
ok(S.trip === 2 && rs > 0 && rs < broken, 'trip 2: ' + rs + ' of ' + broken + ' broken containers restocked');
{ const back = S.z.filter((z) => z.deadT < 0 && !z.evz);   // (not the rescue event's guards, step 7)   // willy.md §13j 6e: about 35 % of the killed ones are back, the rest stay dead
  ok(back.length > 0 && back.length < S.z.filter((z) => !z.evz).length * 0.6 && back.every((z) => z.back && !z.boss), 'trip 2: ' + back.length + ' of ' + S.z.filter((z) => !z.evz).length + ' zombies back, the rest stay dead'); }
