// tools/tests/bag.cjs — the backpack and its upgrades (willy.md §13j playtest fixes, 2026-12-14).
//   cd game && node tools/tests/bag.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const K = SIM.K, U = SIM.BAG_UP, tap = (S) => SIM.step(S, { click: 1, cx: U.x, cy: U.y });
let S = SIM.spawn(0); S.clearT = 0; S.z.forEach((z) => { z.deadT = 0; }); SIM.step(S, {});
ok(SIM.bagCap(S).slots === 6 && SIM.bagCap(S).stack === 10, 'a new bag: 6 slots of 10');
ok(SIM.bagRoom(S, 'plank') === 60, 'empty bag: room for 60 planks');
S.menu = 'bag'; S.store = { plank: 0, scrap: 0, nail: 0, cloth: 0 }; tap(S);
ok((S.bagLv || 0) === 0, 'no cloth in the barn: no upgrade');
S.menu = 'bag'; S.store = { plank: 0, scrap: 50, nail: 50, cloth: 50 };
const lv = [[8, 10], [8, 15], [10, 20]];
lv.forEach(([sl, st], i) => { const c = K.BAG.lv[i + 1].cost, before = Object.assign({}, S.store); S.menu = 'bag'; tap(S);
  ok(S.bagLv === i + 1 && SIM.bagCap(S).slots === sl && SIM.bagCap(S).stack === st && Object.keys(c).every((k) => before[k] - S.store[k] === c[k]),
    'level ' + (i + 2) + ': ' + sl + ' × ' + st + ', paid ' + JSON.stringify(c)); });
S.menu = 'bag'; tap(S); ok(S.bagLv === 3 && !SIM.bagNext(S), 'the best bag: no more levels');
ok(SIM.bagRoom(S, 'plank') === 200, 'best bag: room for 200 planks');
// raids: the button does nothing away from the base
let R = SIM.spawn(0); R.clearT = 0; R.store = { plank: 0, scrap: 50, nail: 50, cloth: 50 }; R.travel = { to: 'suburb', t0: R.t }; for (let i = 0; i < 360; i++) SIM.step(R, {});
R.menu = 'bag'; tap(R); ok((R.bagLv || 0) === 0 && R.store.cloth === 50, 'in a raid: no upgrade');
// the bag survives death
S.hp = 0; S.downT = S.t; for (let i = 0; i < 300; i++) SIM.step(S, {}); const n = SIM.respawn(S, 0); ok(n.bagLv === 3, 'the bag level survives death');
ok(K.GUN.wear === 600, 'the pistol lasts 600 shots');
