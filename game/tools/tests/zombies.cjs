// zombie types behaviour — cd game && node tools/tests/zombies.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const at = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); return S; };
// isolate one zombie of a type: every other one dead, hero placed relative to it
const solo = (S, type, dx, dy) => { const z = S.z.find((q) => q.t === type); S.z.forEach((q) => { if (q !== z) q.deadT = 0; });
  Object.assign(S, { x: z.x + dx, y: z.y + dy, vx: 0, vy: 0 }); return z; };
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
// tier strength
{ const a = at('suburb'), b = at('park'); const sa = a.z.find((z) => z.t === 'shambler'), sb = b.z.find((z) => z.t === 'shambler');
  ok(sa.hp === 24, 'suburb shambler 24 HP (base, tier 1): ' + sa.hp); ok(Math.abs(sb.hp - 24 * 1.35 ** 3) < 1e-9, 'funfair shambler ' + sb.hp.toFixed(1) + ' HP (×1.35³)'); }
// crawler: under the ground, can't be shot, rises when the hero comes close
{ const S = at('suburb'), z = solo(S, 'crawler', 600, 0);
  ok(z.m === 'under', 'crawler waits under the ground'); run(S, 1.5, { fire: 1 }); ok(z.hp === 14 && z.m === 'under', 'not a target while under (hp ' + z.hp + ')');
  S.x = z.x + 200; run(S, 0.1); ok(z.m === 'rise', 'rises when the hero is within 300'); run(S, 1.0); ok(z.m !== 'under' && z.m !== 'rise', 'crawls out after 0.8 s (' + z.m + ')'); }
// runner vs shambler: chase speed over 1 s (the hero stays inside the chase radius)
{ const speed = (type) => { const S = at('gas'), z = solo(S, type, 700, 0); z.m = 'chase'; z.t0 = S.t; const x0 = z.x, y0 = z.y; run(S, 1); return Math.hypot(z.x - x0, z.y - y0); };
  const r = speed('runner'), s = speed('shambler'); ok(r > s * 1.4, 'runner much faster than a shambler: ' + r.toFixed(0) + ' vs ' + s.toFixed(0) + ' px/s'); }
// fatty: shot dead, it leaves a cloud that hurts while you stand in it, and not from afar
{ const kill = (id, d) => { const S = at(id), z = solo(S, 'fatty', d, 0); z.hp = 1; z.m = 'idle'; for (let i = 0; i < 120 * 2 && z.deadT < 0; i++) SIM.step(S, { fire: 1 }); return [S, z]; };
  const [S, z] = kill('industrial', 400); ok(z.deadT >= 0 && S.clouds.length === 1, 'fatty shot dead leaves a cloud');
  Object.assign(S, { x: S.clouds[0].x, y: S.clouds[0].y, vx: 0, vy: 0 }); const hp0 = S.hp; run(S, 1.2);
  ok(S.hp < hp0, 'the cloud hurts the hero standing in it: ' + hp0 + ' → ' + S.hp.toFixed(0));
  const [S2, z2] = kill('industrial', 400); Object.assign(S2, { x: S2.clouds[0].x + 600, y: S2.clouds[0].y, vx: 0, vy: 0 }); const hp1 = S2.hp; run(S2, 2.0);
  ok(z2.deadT >= 0 && S2.hp === hp1, 'a cloud 600 px away does nothing (' + hp1 + ' → ' + S2.hp + ')');
  run(S2, 2.0); ok(S2.clouds.length === 0, 'the cloud fades after 3 s'); }
// spitter: keeps its distance, spits a glob that hits a standing hero and misses a running one
{ const S = at('park'), z = solo(S, 'spitter', 150, 0); z.m = 'chase'; z.t0 = S.t; run(S, 1.0);
  const d = Math.hypot(S.x - z.x, S.y - z.y); ok(d > 200, 'backs away from a close hero (distance ' + d.toFixed(0) + ')');
  const S2 = at('park'), z2 = solo(S2, 'spitter', 380, 0); z2.m = 'chase'; z2.t0 = S2.t - 1; const hp0 = S2.hp; let spat = 0;
  for (let i = 0; i < 120 * 3; i++) { SIM.step(S2, {}); if (S2.spit.length) spat = 1; }
  ok(spat && S2.hp < hp0, 'a glob hits a hero who stands still (' + hp0 + ' → ' + S2.hp.toFixed(0) + ')');
  const S3 = at('park'), z3 = solo(S3, 'spitter', 380, 0); z3.m = 'chase'; z3.t0 = S3.t - 1; const hp3 = S3.hp; let fired = 0;
  for (let i = 0; i < 120 * 2; i++) { if (S3.spit.length) fired = 1; SIM.step(S3, { jx: 0, jy: 1 }); }
  ok(fired && S3.hp === hp3, 'a hero running sideways dodges the glob (' + hp3 + ' → ' + S3.hp.toFixed(0) + ')'); }
// the mix per location
for (const id of ['suburb', 'gas', 'industrial', 'park']) { const c = {}; SIM.LOCS[id].ZS.forEach((z) => { c[z.t] = (c[z.t] || 0) + 1; });
  ok(Object.keys(c).length === Object.keys(SIM.LOCS[id].MIX).length, id + ' types: ' + JSON.stringify(c)); }
