// noise draws zombies (willy.md §13j 6c) — cd game && node tools/tests/noise.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const N = SIM.RAID.NOISE;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const at = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); return S; };
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
// one idle zombie of a type at (dx, dy) from the hero, every other one dead; the hero stands in an open spot with nothing to hit
// an open spot: nothing solid, no container, no gas can within 820 (zombies walk straight and would get stuck on a building)
const openSpot = (id) => { const V = SIM.LOCS[id], W = V.WORLD, R = 820;
  const far = (x, y) => V.SOLIDS.every((q) => q.rect ? Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.y0 - y, 0, y - q.y1)) > R : Math.hypot(q.x - x, q.y - y) - q.r > R)
    && V.CONT.every(([, cx, cy]) => Math.hypot(cx - x, cy - y) > R) && (V.GAS || []).every(([gx, gy]) => Math.hypot(gx - x, gy - y) > R);
  let best = null; for (let y = W.y0 + 300; y < W.y1 - 100 && !best; y += 50) for (let x = W.x0 + 900; x < W.x1 - 900 && !best; x += 50) if (far(x, y)) best = [x, y];
  return best || [(W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2]; };
const scene = (id, type, dx, dy) => { const S = at(id), z = S.z.find((q) => q.t === (type || 'shambler'));
  S.z.forEach((q) => { if (q !== z) q.deadT = 0; }); const [x, y] = openSpot(id);
  Object.assign(S, { x, y, vx: 0, vy: 0, faceX: 1 }); Object.assign(z, { x: x + dx, y: y + dy, m: z.m === 'under' ? 'under' : 'idle', kx: 0, ky: 0 }); return [S, z]; };
const shoot = (S, wpn) => { if (wpn === 'sg') Object.assign(S, { hasSg: 1, wpn: 'sg', sgAmmo: 2 }); SIM.step(S, { fire: 1 }); S.b = []; };   // the bullet itself hits nothing
const heard = (S) => S.ev.filter((e) => e.k === 'heard').length;

ok(N && N.gun === 600 && N.sg === 800 && N.boom === 1000 && N.cont === 450, 'noise radii: pistol 600, shotgun 800, explosion 1000, container 450');
// the pistol: an idle zombie past its own aggro (460) and past the gun's reach (560), inside 600, comes to check
{ const [S, z] = scene('gas', 'shambler', 590, 0); shoot(S);
  ok(z.m === 'inv' && z.nx === S.x && heard(S) === 1, 'pistol shot: a zombie 590 away heard it (' + z.m + ')');
  ok(S.ev.some((e) => e.k === 'noise' && e.r === 600), 'the shot leaves a noise ring of 600');
  const x0 = z.x; run(S, 0.5); ok(z.x < x0 - 25, 'it walks towards the shot (' + (x0 - z.x).toFixed(0) + ' px in 0.5 s)');
  run(S, 2.5); ok(z.m === 'chase' || z.m === 'windup', 'on the way it sees the hero and chases (' + z.m + ')'); }
{ const [S, z] = scene('gas', 'shambler', 700, 0); shoot(S); ok(z.m === 'idle', 'pistol: a zombie 700 away did not hear it (' + z.m + ')'); }
// the shotgun is louder
{ const [S, z] = scene('gas', 'shambler', 760, 0); shoot(S, 'sg'); ok(z.m === 'inv', 'shotgun: a zombie 760 away heard it (' + z.m + ')'); }
// the bat is quiet
{ const [S, z] = scene('gas', 'shambler', 590, 0); S.wpn = 'bat'; run(S, 1, { fire: 1 }); ok(z.m === 'idle' && heard(S) === 0, 'the bat swung in the air: silence (' + z.m + ')'); }
// a crawler under the ground does not hear
{ const [S, z] = scene('suburb', 'crawler', 450, 0); shoot(S); ok(z.m === 'under', 'a crawler under the ground does not hear a shot (' + z.m + ')'); }
// a chasing zombie keeps chasing
{ const [S, z] = scene('gas', 'shambler', 300, 0); z.m = 'chase'; shoot(S); ok(z.m === 'chase', 'a chasing zombie keeps chasing (' + z.m + ')'); }
// arrives, looks around, stays there
{ const [S, z] = scene('gas', 'shambler', 590, 0); const sx = S.x, sy = S.y; shoot(S); S.y += 1400; S.x -= 900;   // the hero ran off
  run(S, 7); const d = Math.hypot(z.x - sx, z.y - sy);
  ok(d < 120, 'it reached the spot of the shot (' + d.toFixed(0) + ' px from it)'); run(S, N.look + 0.5); ok(z.m === 'idle', 'looked around and went back to idle (' + z.m + ')'); }
// gives up after `give` s if it can't get there
{ const [S, z] = scene('gas', 'shambler', 590, 0); shoot(S); S.y += 1400; S.x -= 900; z.nx = z.x + 5000; run(S, N.give + N.look + 0.5);
  ok(z.m === 'idle', 'gives up after ' + N.give + ' s plus a look around (' + z.m + ')'); }
// a later sound pulls it to the new spot
{ const [S, z] = scene('gas', 'shambler', 590, 0); S.y -= 260; z.y -= 260; shoot(S); const m0 = z.ny; run(S, 0.3); S.y += 150; S.fireCD = 0; shoot(S);   // still inside 600 of it, still past its aggro (moved up: the gas station's open spot has a car beside it)
  ok(z.m === 'inv' && z.ny === S.y && z.ny !== m0, 'a newer shot pulls it to the new spot'); }
// breaking a container is loud, searching a car is quiet
{ const S = at('suburb'), V = SIM.LOCS.suburb, ci = V.CONT.findIndex(([t]) => t === 'box'), [, cx, cy] = V.CONT[ci];
  S.z.forEach((q) => { q.deadT = 0; }); const z = S.z[0]; Object.assign(z, { deadT: -1, x: cx + 400, y: cy + 100, m: 'idle', hp: 99 });   // an open spot next to the box (not in a bush)
  Object.assign(S, { x: cx - 2000, y: cy, vx: 0, vy: 0 }); S.cont[ci].hp = 0.1; S.cont[ci].hitT = S.t;
  // break it from afar through the sim's own path: a bullet into it
  S.b.push({ x: cx - 60, y: cy - SIM.CT('box').h * 0.45, vx: 1700, vy: 0, t0: S.t, x0: cx - 60, y0: cy, dmg: 5, crit: 0, kb: 0, rg: 400, sg: 0 }); run(S, 0.1);
  ok(S.cont[ci].brokeT >= 0 && z.m === 'inv', 'a box broken ~420 from a zombie: it comes to check (' + z.m + ')'); }
{ const S = at('suburb'), V = SIM.LOCS.suburb, ci = V.CONT.findIndex(([t]) => t === 'car'), [, cx, cy] = V.CONT[ci];
  S.z.forEach((q) => { q.deadT = 0; }); const z = S.z[0]; Object.assign(z, { deadT: -1, x: cx + 480, y: cy - 200, m: 'idle', hp: 99 });
  Object.assign(S, { x: cx, y: cy + 120, vx: 0, vy: 0 }); run(S, SIM.CT('car').search + 0.5);
  ok(S.cont[ci].brokeT >= 0 && z.m === 'idle' && !S.ev.some((e) => e.k === 'noise'), 'a car searched: no noise (' + z.m + ')'); }
// a gas can blowing up is heard from 1000
{ const S = at('gas'), G = SIM.LOCS.gas.GAS || [];
  if (!G.length) ok(true, 'no gas cans at the gas station: explosion check skipped');
  else { const [gx, gy] = G[0]; S.z.forEach((q) => { q.deadT = 0; }); const z = S.z[0]; Object.assign(z, { deadT: -1, x: gx + 950, y: gy, m: 'idle', hp: 99 });
    Object.assign(S, { x: gx - 1500, y: gy, vx: 0, vy: 0 });
    S.b.push({ x: gx - 60, y: gy - 30, vx: 1700, vy: 0, t0: S.t, x0: gx - 60, y0: gy - 30, dmg: 5, crit: 0, kb: 0, rg: 400, sg: 0 }); run(S, 0.1);
    ok(S.gas[0] >= 0 && z.m === 'inv', 'a gas can blown up 950 from a zombie: it comes to check (' + z.m + ')'); } }
// the farm: no noise at all (the farm plays as in main)
{ const S = SIM.spawn(0); run(S, 2.6); const z = S.z.find((q) => q.deadT < 0); Object.assign(S, { x: z.x - 590, y: z.y, vx: 0, vy: 0 }); z.m = 'idle'; shoot(S);
  ok(z.m === 'idle' && !S.ev.some((e) => e.k === 'noise'), 'on the farm a shot draws no one (' + z.m + ')'); }
