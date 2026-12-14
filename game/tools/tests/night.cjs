// raid clock / night behaviour — cd game && node tools/tests/night.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const N = SIM.NIGHT;
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
const at = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; run(S, 2.6); return S; };
const night = (S, sec) => { S.rt0 = S.t - (N.day + N.dusk + (sec || 1)); };
ok(N && N.day === 180 && N.dusk === 60, 'night settings from raid.js: day ' + N.day + ' s, dusk ' + N.dusk + ' s');
// the clock
{ const F = SIM.spawn(0); run(F, 1); ok(SIM.nightF(F) === 0 && SIM.raidT(F) === null, 'the farm has no raid clock');
  const S = at('suburb'); ok(SIM.raidT(S) > 0 && SIM.raidT(S) < 3 && SIM.nightF(S) === 0, 'arrival: day, raid clock ' + SIM.raidT(S).toFixed(2) + ' s');
  S.rt0 = S.t - 210; ok(Math.abs(SIM.nightF(S) - 0.5) < 0.02, 'half way through the dusk at 210 s: ' + SIM.nightF(S).toFixed(2));
  night(S); ok(SIM.nightF(S) === 1, 'night after 240 s'); }
// dusk and nightfall events fire once
{ const S = at('suburb'); S.rt0 = S.t - 179.5; run(S, 1); ok(S.ev.filter((e) => e.k === 'dusk').length === 1, 'NIGHT IS COMING once at dusk');
  S.rt0 = S.t - 239.5; run(S, 1); ok(S.ev.filter((e) => e.k === 'nightfall').length === 1, 'nightfall once'); }
// reinforcements: only at night, from far away, flagged, not counted; a stalker among them in time
{ const S = at('suburb'); S.z.forEach((z) => { z.deadT = 0; }); const z0 = S.z.length; const W = SIM.LOCS.suburb.WORLD; Object.assign(S, { x: (W.x0 + W.x1) / 2, y: (W.y0 + W.y1) / 2 });
  run(S, 15); ok(S.z.length === z0, 'no reinforcements by day');
  night(S); const hx = S.x, hy = S.y; let far = true; const seen = new Set();
  for (let i = 0; i < 120 * 14; i++) { SIM.step(S, {}); S.hp = 100; S.x = hx; S.y = hy; for (const z of S.z.slice(z0)) if (!seen.has(z.i)) { seen.add(z.i); if (Math.hypot(z.x - hx, z.y - hy) < N.far - 30) far = false; } }
  const nz = S.z.slice(z0); ok(nz.length >= 1 && nz.length <= 4 && nz.every((z) => z.night), 'night: ' + nz.length + ' zombies came in 14 s, all flagged night');
  ok(far, 'they appear at least ' + N.far + ' px from the hero');
  ok(SIM.clearedOf(S, 'suburb') === 1, 'night zombies do not count: suburb still 100 % cleared');
  ok(SIM.raidInfo(S, 'suburb').alive === 0, 'briefing alive count ignores them');
  for (let i = 0; i < 120 * 120; i++) { SIM.step(S, {}); S.hp = 100; S.x = hx; S.y = hy; S.z.forEach((z) => { if (z.night && z.deadT < 0 && Math.hypot(z.x - hx, z.y - hy) < 300) z.deadT = S.t; }); }
  const types = {}; S.z.slice(z0).forEach((z) => { types[z.t] = (types[z.t] || 0) + 1; });
  ok(types.stalker > 0 && !types.crawler, 'over 2 min: ' + JSON.stringify(types) + ' (stalkers come, crawlers do not)'); }
// the cap: no more than NIGHT.cap night zombies alive (the location's own don't count, willy.md §13aa)
{ const S = at('park'); night(S); S.z.forEach((z) => { z.deadT = -1; z.m = 'idle'; }); const W = SIM.LOCS.park.WORLD; Object.assign(S, { x: (W.x0 + W.x1) / 2, y: 200 });
  while (S.z.filter((z) => z.deadT < 0 && z.night).length < N.cap) S.z.push(Object.assign({}, S.z[0], { i: S.z.length, deadT: -1, m: 'idle', night: 1 }));
  const n0 = S.z.length; run(S, 13, () => { S.hp = 100; return {}; }); ok(S.z.length === n0, 'at ' + N.cap + ' night zombies alive no one else comes'); }
// night reinforcements walk all the way to the hero (they don't give up at the edge, willy.md §13aa)
{ const S = at('suburb'); night(S); S.z.forEach((z) => { z.deadT = 0; }); const W = SIM.LOCS.suburb.WORLD; Object.assign(S, { x: (W.x0 + W.x1) / 2, y: (W.y0 + W.y1) / 2 });
  let near = 0; run(S, 60, (S) => { S.hp = 1e6; if (S.z.some((z) => z.night && z.deadT < 0 && Math.hypot(z.x - S.x, z.y - S.y) < 300)) near = 1; return {}; });
  ok(near, 'within a minute a night zombie reached the hero in the middle of the map'); }
// leaving drops them
{ const S = at('suburb'); night(S); run(S, 13, () => { S.hp = 100; return {}; }); const extra = S.z.filter((z) => z.night).length;
  S.travel = { to: 'farm', t0: S.t }; run(S, 2.6); ok(extra > 0 && S.away.suburb.z.every((z) => !z.night), extra + ' night zombies left behind are gone, not saved');
  ok(SIM.raidT(S) === null && SIM.nightF(S) === 0, 'back home: no raid clock');
  S.travel = { to: 'suburb', t0: S.t }; run(S, 2.6); ok(SIM.nightF(S) === 0 && SIM.raidT(S) < 3, 'next trip starts at day again'); }
// zombies are 15 % faster at night
{ const sp = (isNight) => { const S = at('suburb'), z = S.z.find((q) => q.t === 'shambler'); S.z.forEach((q) => { if (q !== z) q.deadT = 0; });
    Object.assign(S, { x: z.x + 400, y: z.y }); z.m = 'chase'; z.t0 = S.t; if (isNight) night(S); const x0 = z.x, y0 = z.y; S.rfT = -999; run(S, 1, () => ({})); return Math.hypot(z.x - x0, z.y - y0); };
  const d = sp(false), n = sp(true); ok(Math.abs(n / d - N.speed) < 0.03, 'night speed ×' + (n / d).toFixed(3)); }
// containers broken at night give ×1.5
{ const L = SIM.LOOT, sum = (a) => a.reduce((q, x) => q + x.n, 0); let day = 0, ngt = 0;
  for (let i = 0; i < 40; i++) { day += sum(L.roll('stash', { loc: 'suburb', tier: 1, i, trip: 1, mul: 1 })); ngt += sum(L.roll('stash', { loc: 'suburb', tier: 1, i, trip: 1, mul: L.K.NIGHT })); }
  ok(ngt > day * 1.3, 'stash loot at night ' + ngt + ' vs by day ' + day);
  const S = at('suburb'), V = SIM.LOCS.suburb, ci = V.CONT.findIndex(([t]) => t === 'stash'); S.z.forEach((z) => { z.deadT = 0; }); night(S);
  Object.assign(S, { x: V.CONT[ci][1], y: V.CONT[ci][2] - 260, vx: 0, vy: 0 }); S.rfT = -999; const l0 = S.loot.length;
  for (let i = 0; i < 120 * 12 && S.cont[ci].brokeT < 0; i++) { SIM.step(S, { fire: 1 }); S.hp = 100; } ok(S.cont[ci].brokeT >= 0 && S.loot.length > l0, 'a stash shot open at night drops ' + (S.loot.length - l0) + ' pieces'); }
// the stalker crouches, then leaps and hits
{ const S = at('park'); night(S); S.rfT = -999; S.z.forEach((z) => { z.deadT = 0; }); const z = Object.assign({}, S.z[0], { i: S.z.length, t: 'stalker', hp: 35, deadT: -1, night: 1, m: 'chase', t0: S.t, kx: 0, ky: 0 });
  S.z.push(z); Object.assign(S, { x: z.x + 110, y: z.y, vx: 0, vy: 0 }); const hp0 = S.hp; let crouched = false;
  for (let i = 0; i < 120 * 1.2; i++) { SIM.step(S, {}); if (z.m === 'windup') crouched = true; }
  ok(crouched && S.hp < hp0, 'the stalker crouched, leapt and hit (' + hp0 + ' → ' + S.hp.toFixed(0) + ')'); }
// jumping straight into the night (a loaded save): only the nightfall banner, no dusk one
{ const S = at('suburb'); night(S, 20); run(S, 0.5); ok(S.ev.filter((e) => e.k === 'nightfall').length === 1 && !S.ev.some((e) => e.k === 'dusk'), 'straight into the night: nightfall only'); }
