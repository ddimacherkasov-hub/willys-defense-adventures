// live/throw.js — throwables of mass destruction (willy.md §13y): numbers, drop odds and the auto-aim. Pure data + functions;
// sim.js throws, flies and blows them up. Every roll is a hash (never Math.random(): the sim is a function of time and input).
(function (root) {
  const KINDS = ['grenade', 'molotov', 'dynamite', 'acid'];
  // max = how many fit on the belt; fuse = seconds on the ground before the blast (0: breaks on landing → a pool)
  const T = {
    grenade: { max: 5, fuse: 0.7, r: 230, dmg: 75, kb: 520, cont: 60, self: 20, noise: 'boom', nk: 1 },
    molotov: { max: 5, fuse: 0, r: 170, life: 5, dps: 10, burn: 3, cont: 8, self: 5, noise: 'gun', nk: 1 },
    dynamite: { max: 3, fuse: 1.8, r: 340, dmg: 160, kb: 800, cont: 200, self: 35, noise: 'boom', nk: 1.4 },
    acid: { max: 4, fuse: 0, r: 150, life: 6, dps: 8, slow: 0.5, melt: 0.35, meltDur: 4, self: 4, noise: 'gun', nk: 0.3 } };
  const AIM = { range: 620, min: 170, ahead: 420, fly: [0.45, 0.75], edge: 0.5 };   // edge: damage at the blast's rim
  // a container's chance to hold one (§13y); a stash holds two
  const CHANCE = { stash: 0.5, car: 0.2, toolbox: 0.15, crate: 0.15, cabinet: 0.12, box: 0.08, trash: 0.06, arcade: 0.04, f_shelf: 0.08, f_bench: 0.08, f_cupboard: 0.05 };
  const COUNT = { stash: 2 };
  const ZOMBIE = 0.025, SHOOTER = 0.2, BOSS = 2;
  // what each location has: weights (sum 100); the farm has none
  const WEIGHTS = {
    suburb: { molotov: 60, acid: 25, grenade: 15, dynamite: 0 }, gas: { molotov: 55, grenade: 20, acid: 15, dynamite: 10 },
    supermarket: { molotov: 40, acid: 35, grenade: 20, dynamite: 5 }, industrial: { dynamite: 40, grenade: 25, molotov: 20, acid: 15 },
    school: { acid: 50, molotov: 25, grenade: 15, dynamite: 10 }, park: { grenade: 40, dynamite: 25, molotov: 20, acid: 15 } };
  const hh = (a) => { const v = Math.sin(a * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  /* which throwable (by the location's weights) for the hash u in [0, 1) */
  const pick = (loc, u) => { const w = WEIGHTS[loc]; if (!w) return null; let x = u * 100; for (const k of KINDS) if ((x -= w[k] || 0) < 0) return k; return KINDS[0]; };
  /* where to throw: the zombie whose blast would catch the most others (ties: the nearer), not closer than AIM.min.
     zs = [{ x, y }], from (hx, hy), r = the blast radius, face = ±1 when nobody is around. → { x, y, n } */
  const aim = (zs, hx, hy, r, face) => { let best = null;
    for (const z of zs) { const d = Math.hypot(z.x - hx, (z.y - hy) * 1.15); if (d > AIM.range) continue;
      let n = 0; for (const q of zs) if (Math.hypot(q.x - z.x, (q.y - z.y) * 1.15) < r * 0.85) n++;
      if (!best || n > best.n || (n === best.n && d < best.d)) best = { x: z.x, y: z.y, n, d }; }
    if (!best) return { x: hx + (face || 1) * AIM.ahead, y: hy, n: 0 };
    const mn = Math.max(AIM.min, r * 0.5 + 40);   // never inside its own self-damage circle
    if (best.d < mn) { const a = best.d > 1 ? Math.atan2(best.y - hy, best.x - hx) : (face > 0 ? 0 : Math.PI); best.x = hx + Math.cos(a) * mn; best.y = hy + Math.sin(a) * mn / 1.15; }
    return { x: best.x, y: best.y, n: best.n }; };
  /* a blast's damage at distance d (full in the middle, AIM.edge at the rim, nothing outside) */
  const falloff = (d, r) => d >= r ? 0 : 1 - (1 - AIM.edge) * d / r;
  const fly = (d) => AIM.fly[0] + (AIM.fly[1] - AIM.fly[0]) * Math.min(1, d / AIM.range);
  root.THROW = { KINDS, T, AIM, CHANCE, COUNT, ZOMBIE, SHOOTER, BOSS, WEIGHTS, pick, aim, falloff, fly, hh };
  if (typeof module !== 'undefined') module.exports = root.THROW;
})(typeof window !== 'undefined' ? window : globalThis);
