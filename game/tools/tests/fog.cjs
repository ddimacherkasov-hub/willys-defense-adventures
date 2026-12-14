// tools/tests/fog.cjs — the fog of war on raid maps (willy.md §13z): opens round the hero, stays open, survives death; none on the farm.
//   cd game && node tools/tests/fog.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const raid = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {}); return S; };
const bits = (F) => (F || []).reduce((m, w) => { let n = 0; for (let x = w >>> 0; x; x &= x - 1) n++; return m + n; }, 0);
{ const S = raid('suburb'), W = SIM.LOCS.suburb.WORLD, { cols, rows } = SIM.fogDims(SIM.LOCS.suburb);
  ok(SIM.fogSeen(S, 'suburb', S.x, S.y), 'the start is explored'); const n0 = bits(S.fog.suburb);
  ok(n0 > 60 && n0 < cols * rows * 0.25, 'about a screen around the hero (' + n0 + ' of ' + cols * rows + ' cells)');
  ok(!SIM.fogSeen(S, 'suburb', W.x1 - 50, W.y1 - 50) || Math.hypot(W.x1 - S.x, W.y1 - S.y) < 1000, 'the far corner is still in the fog');
  const x0 = S.x; S.z.forEach((z) => { z.deadT = 0; }); for (let i = 0; i < 120 * 5; i++) { SIM.step(S, { jx: S.x < W.x1 / 2 ? 1 : -1, jy: 0 }); S.hp = 100; }
  const n1 = bits(S.fog.suburb); ok(n1 > n0 && Math.abs(S.x - x0) > 600, 'walking opens more (' + n0 + ' → ' + n1 + ')'); ok(SIM.fogSeen(S, 'suburb', x0, S.y), 'where it has been stays open');
  S.travel = { to: 'farm', t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {}); ok(S.loc === 'farm' && bits(S.fog.suburb) === n1, 'home: the suburb map is kept');
  ok(!(S.fog && S.fog.farm), 'the farm has no fog (its minimap stays as it was)');
  ok(SIM.fogSeen(S, 'farm', 5000, 3000), 'farm points always count as seen');
  const R = raid('gas'); R.fog.suburb = S.fog.suburb.slice(); R.hp = 0; const N = SIM.respawn(R, R.t); ok(N.fog && bits(N.fog.suburb) === n1 && bits(N.fog.gas) > 0, 'the fog survives death');
  ok(JSON.parse(JSON.stringify(N)).fog.gas.length === N.fog.gas.length, 'saved as plain numbers'); }
