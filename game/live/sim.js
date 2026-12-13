// live/sim.js — Willy's Defense Adventures: a farm raid. Deterministic top-down (3/4) sim, fixed 120 Hz.
// Contract (engine.md §6): create / step / at / spawn / respawn / outOfPlay / scriptInput, events in S.ev.
// Design and numbers: .claude/skills/ref2game/references/willy.md (§4 controls, §5 dog, §6 zombies, §7a rules).
(function (root) {
  const DT = 1 / 120, L = 16.0;
  // view: 1080 tall, as wide as the phone (no black side bars); the page sets WDA_AR before loading the sim
  const AR = Math.max(1.6, Math.min(2.25, (typeof window !== 'undefined' && window.WDA_AR) || 16 / 9));
  const VIEW = { W: 2 * Math.round(1080 * AR / 2), H: 1080 }, WORLD = { x0: 0, y0: 0, x1: 4200, y1: 2700 };
  // hero / weapon / dog / zombie numbers (willy.md §6: the first zombies are weak, slow and soft-hitting)
  const K = { RUN: 330, ACC: 2600, DEC: 3200, FIRE_SLOW: 0.8, R: 26, HP: 100, IFRAME: 0.5,
    GUN: { dmg: 12, rate: 2.0, range: 560, speed: 1700, kb: 170, mag: 12, reload: 1.2, wear: 300 },
    SG: { dmg: 9, pellets: 6, spread: 0.3, rate: 1.1, range: 380, speed: 1500, kb: 140, mag: 2, reload: 1.5, wear: 200 },   // shotgun: shells are a stock (willy.md §13g)
    NPC: { near: 170, walk: 110, heal: 12, repair: 0.05, gift: 10, make: 6, makeT: 45 },
    BAT: { dmg: 16, reach: 95, cd: 0.75, wind: 0.12, swing: 0.3, kb: 420, wear: 150 },   // auto melee when a zombie is close (willy.md §8a)   // pistol: endless reserve (willy.md §8a)
    MOB: 100, MED: { heal: 50 }, FOOD: { heal: 15, mob: 40, buff: 8, run: 1.15 }, START_MED: 1, START_FOOD: 2,
    DOG: { run: 520, follow: 120, fetchR: 340, carry: 0.25 },
    Z: { hp: 24, speed: 100, aggro: 460, reach: 66, windup: 0.6, strike: 0.15, recover: 0.9, dmg: 4, r: 24 },
    GAS: { r: 230, dmg: 60, kb: 520 } };
  // FIRE button (screen space, bottom right; willy.md §4): hold = auto-aimed shots at the nearest zombie
  const FIRE_BTN = { x: VIEW.W - 220, y: VIEW.H - 210, r: 120, hit: 190 };
  // small buttons around FIRE (willy.md §4 HUD): reload (with the ammo count), medkit and food quick slots
  const BTN = { reload: { x: VIEW.W - 505, y: VIEW.H - 125, r: 74, hit: 96 }, med: { x: VIEW.W - 420, y: VIEW.H - 560, r: 70, hit: 92 },
    food: { x: VIEW.W - 235, y: VIEW.H - 500, r: 70, hit: 92 }, swap: { x: VIEW.W - 470, y: VIEW.H - 345, r: 70, hit: 92 } };
  const onBtn = (b, x, y) => Math.hypot(x - b.x, y - b.y) < b.hit;
  const inSmall = (x, y) => onBtn(BTN.reload, x, y) || onBtn(BTN.med, x, y) || onBtn(BTN.food, x, y) || onBtn(BTN.swap, x, y);
  const tapped = (inp, b) => !!inp.click && onBtn(b, inp.cx ?? inp.px ?? -1e4, inp.cy ?? inp.py ?? -1e4);
  const HINT = (typeof T === 'function') ? T('hint') : 'WASD move, Space fire';

  // ---------------- the level, as data (y = ground contact point; draw order = y) ----------------
  const START = [700, 1500];
  const SG_SPOT = [3150, 1020];                                         // the shotgun lies here (willy.md §13g)
  const NPCS = [{ k: 'doctor', rig: 'npc_doctor', x: 690, y: 790, tx: 600, ty: 905 }, { k: 'mechanic', rig: 'npc_mechanic', x: 770, y: 805, tx: 860, ty: 935 }];
  const BARN = { x: 520, y: 760, w: 640, h: 300 };                     // footprint rect (ground), drawn upward
  const BALES = [[1250, 900], [1330, 960], [1900, 1700], [1980, 1640], [3100, 800], [2600, 2200], [3600, 1900]];
  const TRACTOR = [[1700, 760]];
  const ROCKS = [[2350, 1250, 1.0], [900, 2150, 0.9], [3350, 1350, 1.1], [3900, 700, 0.9]];
  const TREES = [[300, 1900, 1.1], [1500, 2350, 1.0], [2900, 450, 1.2], [3950, 2400, 1.0], [2200, 500, 1.0]];
  const GAS = [[1650, 1250], [2750, 1500], [3300, 2050], [2100, 2050]];
  const SOLIDS = [
    ...BALES.map(([x, y]) => ({ x, y: y - 10, r: 52 })), ...TRACTOR.map(([x, y]) => ({ x, y: y - 10, r: 90 })),
    ...ROCKS.map(([x, y, s]) => ({ x, y: y - 10, r: 56 * s })), ...TREES.map(([x, y, s]) => ({ x, y: y - 6, r: 30 * s })),
    // the barn: two ground rectangles that follow the drawn walls (front with the doors, the side wall going back)
    { poly: [[479, 716], [920, 800], [1225, 677], [784, 593]] } ];   // the barn's ground parallelogram (matches the drawn walls)
  // zombie zones: [cx, cy, radius, count]; zone 0 is the tutorial trickle (willy.md §7)
  const ZONES = [[1350, 1450, 260, 4], [2300, 950, 320, 7], [2500, 1850, 340, 8], [3400, 1100, 360, 10], [3700, 2050, 340, 10]];
  const h1 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const ZS = []; ZONES.forEach(([cx, cy, r, n], zi) => { for (let i = 0; i < n; i++) { const a = h1(zi * 31 + i) * 6.283, d = r * Math.sqrt(h1(zi * 17 + i + 0.5));
    ZS.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8, zone: zi, kind: Math.floor(h1(zi * 7 + i * 3) * 5) }); } });
  // decor (no collision): dirt yards, fences, flowers, litter. [name, x, y, scale, flip]
  const DIRT = [[700, 1350, 1.1], [1850, 1200, 1.0], [2750, 1750, 1.05], [3550, 1450, 0.95], [1250, 2050, 0.8]];
  const DECOR = [];
  for (let i = 0; i < 14; i++) DECOR.push([i % 3 === 2 ? 'fence_broken' : (i % 2 ? 'fence2' : 'fence'), 150 + i * 150, 560, 0.42, 0]);   // the yard fence by the barn
  for (let i = 0; i < 10; i++) DECOR.push([i % 4 === 1 ? 'fence_broken' : 'fence', 2500 + i * 150, 2520, 0.42, 0]);
  [[1100, 600], [2050, 620], [3800, 980], [250, 2450], [3550, 2550]].forEach(([x, y]) => DECOR.push(['sunflowers', x, y, 0.45, 0]));
  [[1050, 1050], [2950, 1250], [3750, 2300]].forEach(([x, y]) => DECOR.push(['pumpkins', x, y, 0.5, 0]));
  [[450, 1150], [2500, 600], [1250, 2500], [3950, 1650], [2050, 2450]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]));
  [[1550, 1100], [2600, 1350], [3300, 1700]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));
  [[1200, 1200], [1700, 1000], [2900, 2100], [600, 1800], [3500, 800]].forEach(([x, y], i) => { const n = ['crate', 'bucket', 'feed_sack', 'crate', 'bucket'][i];
    DECOR.push([n, x, y, { crate: 0.32, bucket: 0.2, feed_sack: 0.25 }[n], i % 2]); });
  // standing decor blocks the way like rocks and trees (willy.md: crates, buckets, sacks, lamp posts, bushes)
  const BLOCK = { crate: 40, bucket: 24, feed_sack: 28, lamp_post: 14, bush: 42, bush2: 44 };
  for (const [n, x, y] of DECOR) if (BLOCK[n]) SOLIDS.push({ x, y: y - 8, r: BLOCK[n] });
  const JUNK = ['j_can', 'j_can2', 'j_plank', 'j_planks', 'j_wrench', 'j_fork', 'j_straw', 'j_feather', 'j_shoe', 'j_scrap', 'j_tyre', 'j_bag'];
  for (let i = 0; i < 160; i++) DECOR.push([JUNK[Math.floor(h1(i * 5 + 0.1) * JUNK.length)], 200 + h1(i * 5 + 1) * 3800, 300 + h1(i * 5 + 2) * 2300, 0.16 + 0.08 * h1(i * 5 + 3), h1(i * 5 + 4) > 0.5 ? 1 : 0, 1]);
  const TUFTS = []; for (let i = 0; i < 0; i++) TUFTS.push([150 + h1(i * 3 + 1) * 3900, 250 + h1(i * 3 + 2) * 2350, Math.floor(h1(i * 3 + 3) * 3), 50 + 40 * h1(i + 0.3)]);

  const clampW = (o, m = 40) => { o.x = Math.max(WORLD.x0 + m, Math.min(WORLD.x1 - m, o.x)); o.y = Math.max(WORLD.y0 + 160, Math.min(WORLD.y1 - 40, o.y)); };
  const collide = (o, r) => { for (const s of SOLIDS) {
    if (s.poly) { const P = s.poly, n = P.length; let inside = true, best = null;   // convex polygon: push out to the nearest edge (+ r)
      for (let i = 0; i < n; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % n], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
        const u = Math.max(0, Math.min(1, ((o.x - ax) * ex + (o.y - ay) * ey) / L2)), qx = ax + ex * u, qy = ay + ey * u, d = Math.hypot(o.x - qx, o.y - qy);
        if ((ex * (o.y - ay) - ey * (o.x - ax)) > 0) inside = false;
        if (!best || d < best.d) best = { d, qx, qy, nx: -ey / Math.sqrt(L2), ny: ex / Math.sqrt(L2) }; }   // outward normal
      if (inside) { o.x = best.qx + best.nx * r; o.y = best.qy + best.ny * r; }
      else if (best.d < r) { const k = r / (best.d || 1); o.x = best.qx + (o.x - best.qx) * k; o.y = best.qy + (o.y - best.qy) * k; }
      continue; }
    if (s.rect) { const ry = r * 0.7, l = s.x0 - r, rt = s.x1 + r, tp = s.y0 - ry, bt = s.y1 + ry;   // push out along the shallowest side
      if (o.x > l && o.x < rt && o.y > tp && o.y < bt) { const m = Math.min(o.x - l, rt - o.x, o.y - tp, bt - o.y);
        if (m === o.x - l) o.x = l; else if (m === rt - o.x) o.x = rt; else if (m === o.y - tp) o.y = tp; else o.y = bt; } continue; }
    const dx = o.x - s.x, dy = (o.y - s.y) * 1.4, d = Math.hypot(dx, dy), rr = s.r + r;
    if (d < rr && d > 0) { o.x = s.x + dx / d * rr; o.y = s.y + dy / d * rr / 1.4; } } };

  function create() {
    return { t: 0, steps: 0, wt0: 0, x: START[0], y: START[1], vx: 0, vy: 0, faceX: 1, aim: 0, dist: 0,
      hp: K.HP, hurtT: -9, fireCD: 0, firing: 0, shotT: -9, ammo: K.GUN.mag, relT: 0, relDur: K.GUN.reload, cond: 1, batCond: 1, shots: 0, jamT: -9, batCD: 0, swingT: -9, swHit: 1, swAim: 0, swZ: -1, wpn: 'gun', hasSg: 0, sgItem: 1, sgAmmo: 0, shells: 0, sgCond: 1, sgGift: 0, makeT: 0, emptyT: -9, relW: 'gun', clearT: -1, npc: [], talk: [], lines: [], med: K.START_MED, food: K.START_FOOD,
      mob: K.MOB, buffT: -9, healT: -9, bank: 0, coins: 0, freeze: 0, kills: 0, downT: -9,
      ev: [], cam: [START[0] - VIEW.W / 2, START[1] - VIEW.H / 2], camV: [0, 0],
      z: ZS.map((z, i) => ({ i, x: z.x, y: z.y, hx: z.x, hy: z.y, kind: z.kind, zone: z.zone, hp: K.Z.hp, m: 'idle', t0: 0,
        kx: 0, ky: 0, face: 1, dist: 0, deadT: -1, hitT: -9 })),
      b: [], loot: [], lid: 0, gas: GAS.map(() => -1), splats: [],
      dog: { x: START[0] - 90, y: START[1] + 40, vx: 0, vy: 0, m: 'follow', tgt: -1, face: 1, dist: 0, barkT: -9 },
      rules: {}, rule: null };
  }
  const spawn = (worldT) => Object.assign(create(), { wt0: worldT });
  const respawn = (S, worldT) => Object.assign(spawn(worldT), { bank: S.bank + Math.floor(S.coins * 0.5) });
  const outOfPlay = (S) => S.hp <= 0 && S.t - S.downT > 2.2;
  const alive = (z) => z.deadT < 0;
  const showRule = (S, k, t, x, y) => { if (S.rules[k]) return; S.rules[k] = t; S.rule = { k, t, x, y }; S.ev.push({ k: 'rule', t, x, y, key: k }); };

  function nearestZ(S, x, y, R) { let best = null, bd = R; for (const z of S.z) { if (!alive(z)) continue; const d = Math.hypot(z.x - x, (z.y - y) * 1.15); if (d < bd) { bd = d; best = z; } } return best; }
  /* worn guns reload slower, hit softer, spread wider and jam (willy.md §8a); they never break */
  const FA = (S) => S.wpn === 'sg' ? 'sg' : 'gun';                       // the firearm in hand (or the pistol with the bat out)
  const GK = (w) => w === 'sg' ? K.SG : K.GUN;
  const condOf = (S, w) => w === 'sg' ? S.sgCond : S.cond;
  const relTime = (S, w) => GK(w).reload * (1 + 0.6 * (1 - condOf(S, w)));
  const canReload = (S, w) => w === 'sg' ? S.sgAmmo < K.SG.mag && S.shells > 0 : S.ammo < K.GUN.mag;
  const startReload = (S, t, w) => { S.relT = S.relDur = relTime(S, w); S.relW = w; S.ev.push({ k: 'reload', t, x: S.x, y: S.y - 80 }); };
  const say = (S, t, who, key) => { S.lines = S.lines.filter((l) => l.who !== who); S.lines.push({ who, key, t }); };
  function hurtZ(S, z, dmg, dx, dy, kb, t) {
    if (!alive(z)) return; z.hp -= dmg; z.hitT = t; const d = Math.hypot(dx, dy) || 1; z.kx += dx / d * kb; z.ky += dy / d * kb;
    if (z.m === 'windup') { z.m = 'chase'; z.t0 = t; }                                   // a hit interrupts the swing
    S.ev.push({ k: 'hit', t, x: z.x, y: z.y - 60, dx: dx / d, dy: dy / d });
    if (z.hp <= 0) { z.deadT = t; S.kills++; S.ev.push({ k: 'zdie', t, x: z.x, y: z.y, dx: dx / d, dy: dy / d, i: z.i });
      S.splats.push([z.x + dx / d * 20, z.y, t, z.i]); if (S.splats.length > 80) S.splats.shift();
      const n = 1 + (h1(z.i * 5.1) > 0.6 ? 1 : 0);
      const r = h1(z.i * 3.7 + 0.5), extra = r < 0.08 ? 'med' : r < 0.22 ? 'food' : null;
      if (extra) { const a = h1(z.i + 4.4) * 6.283; S.loot.push({ id: S.lid++, k: extra, x: z.x, y: z.y, x1: z.x + Math.cos(a) * 60, y1: z.y + Math.sin(a) * 36, t0: t, got: -1, by: 0 }); }
      for (let j = 0; j < n; j++) { const a = h1(z.i + j * 9.3) * 6.283; S.loot.push({ id: S.lid++, k: 'coin', x: z.x, y: z.y, x1: z.x + Math.cos(a) * 70, y1: z.y + Math.sin(a) * 40, t0: t, got: -1, by: 0 }); }
      showRule(S, 'rule3', t, S.x, S.y + 200); }   // under the hero's feet, never across him
  }
  const take = (S, l) => { if (l.k === 'med') S.med++; else if (l.k === 'food') S.food++; else S.coins++; };
  function explode(S, gi, t) {
    if (S.gas[gi] >= 0) return; S.gas[gi] = t; const [gx, gy] = GAS[gi];
    S.ev.push({ k: 'boom', t, x: gx, y: gy }); S.freeze = Math.max(S.freeze, 0.06);
    for (const z of S.z) { const d = Math.hypot(z.x - gx, z.y - gy); if (d < K.GAS.r) hurtZ(S, z, K.GAS.dmg, z.x - gx, z.y - gy, K.GAS.kb * (1 - d / K.GAS.r), t); }
    GAS.forEach(([x, y], j) => { if (j !== gi && S.gas[j] < 0 && Math.hypot(x - gx, y - gy) < K.GAS.r) S.ev.push({ k: 'chain', t: t + 0.18, j }); });
    if (Math.hypot(S.x - gx, S.y - gy) < K.GAS.r * 0.6) hurtHero(S, 10, t, gx, gy);
  }
  function hurtHero(S, dmg, t, fx, fy) {
    if (S.hp <= 0 || t - S.hurtT < K.IFRAME) return; S.hp = Math.max(0, S.hp - dmg); S.hurtT = t;
    const dx = S.x - fx, dy = S.y - fy, d = Math.hypot(dx, dy) || 1; S.vx += dx / d * 260; S.vy += dy / d * 260;
    S.ev.push({ k: 'hurt', t, x: S.x, y: S.y - 60, dmg }); if (S.hp <= 0) { S.downT = t; S.ev.push({ k: 'down', t, x: S.x, y: S.y }); }
  }
  // FIRE: a key, or any held finger on the FIRE button (multitouch: inp.touches), but not one on a small button
  const onFire = (x, y) => Math.hypot(x - FIRE_BTN.x, y - FIRE_BTN.y) < FIRE_BTN.hit && !inSmall(x, y);
  const firePressed = (inp) => !!(inp.fire || inp.jump || inp.act ||
    (inp.touches ? inp.touches.some(([x, y]) => onFire(x, y)) : (inp.press && onFire(inp.px ?? -1e4, inp.py ?? -1e4))));

  function step(S, inp) {
    const t = S.t + DT;
    // delayed chain explosions
    for (const e of S.ev) if (e.k === 'chain' && !e.done && t >= e.t) { e.done = 1; explode(S, e.j, t); }
    if (S.freeze > 0) { S.freeze -= DT; S.t = t; S.steps++; return S; }
    const down = S.hp <= 0;
    // ---- hero: analog stick (or keys at full deflection), slower while firing ----
    let jx = inp.jx, jy = inp.jy;
    if (jx === undefined) { jx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0); jy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0); }
    let jl = Math.hypot(jx, jy); if (jl > 1) { jx /= jl; jy /= jl; jl = 1; } if (jl < 0.15 || down) { jx = jy = 0; jl = 0; }
    const fire = !down && firePressed(inp); S.firing = fire ? 1 : 0;
    // quick slots and reload: a tap on the button, or keys 1 medkit, 2 food, 3 reload
    if (!down && (tapped(inp, BTN.med) || inp.slot === 1) && S.med > 0 && S.hp < K.HP) { S.med--; S.hp = Math.min(K.HP, S.hp + K.MED.heal); S.healT = t;
      S.ev.push({ k: 'heal', t, x: S.x, y: S.y - 90, n: K.MED.heal }); }
    if (!down && (tapped(inp, BTN.food) || inp.slot === 2) && S.food > 0) { S.food--; S.hp = Math.min(K.HP, S.hp + K.FOOD.heal);
      S.mob = Math.min(K.MOB, S.mob + K.FOOD.mob); S.buffT = t + K.FOOD.buff; S.healT = t; S.ev.push({ k: 'eat', t, x: S.x, y: S.y - 90, n: K.FOOD.heal }); }
    if (!down && (tapped(inp, BTN.reload) || inp.slot === 3) && S.relT <= 0 && S.wpn !== 'bat' && canReload(S, FA(S))) startReload(S, t, FA(S));
    if (S.relT > 0) { S.relT -= DT; if (S.relT <= 0) { S.relT = 0;
      if (S.relW === 'sg') { const n = Math.min(K.SG.mag - S.sgAmmo, S.shells); S.sgAmmo += n; S.shells -= n; } else S.ammo = K.GUN.mag;
      S.ev.push({ k: 'reloaded', t, x: S.x, y: S.y - 80 }); } }
    const sp = K.RUN * (fire ? K.FIRE_SLOW : 1) * (t < S.buffT ? K.FOOD.run : 1), tx = jx * sp, ty = jy * sp;
    const app = (v, tgt) => { const a = (Math.abs(tgt) > Math.abs(v) ? K.ACC : K.DEC) * DT; return v < tgt ? Math.min(tgt, v + a) : Math.max(tgt, v - a); };
    S.vx = app(S.vx, tx); S.vy = app(S.vy, ty);
    S.x += S.vx * DT; S.y += S.vy * DT; collide(S, K.R); clampW(S);
    const moved = Math.hypot(S.vx, S.vy) * DT;
    if (moved > 0.05) { const b = Math.floor(S.dist / 70); S.dist += moved; if (Math.floor(S.dist / 70) !== b) S.ev.push({ k: 'step', t, x: S.x, y: S.y }); }
    /* weapon swap: SWAP button or key 4 (willy.md §8a) */
    if (!down && (tapped(inp, BTN.swap) || inp.slot === 4)) { S.wpn = S.wpn === 'gun' ? (S.hasSg ? 'sg' : 'bat') : S.wpn === 'sg' ? 'bat' : 'gun'; S.relT = 0; S.ev.push({ k: 'swap', t, x: S.x, y: S.y - 150, w: S.wpn }); }
    const batMode = S.wpn === 'bat';
    // ---- shooting: only while FIRE is held; auto-aim the nearest zombie in range ----
    S.fireCD = Math.max(0, S.fireCD - DT);
    const fw = FA(S), G = GK(fw), fc = condOf(S, fw), am = fw === 'sg' ? S.sgAmmo : S.ammo;
    const tgt = fire && !batMode ? nearestZ(S, S.x, S.y - 50, G.range) : null;
    if (tgt) { S.aim = Math.atan2(tgt.y - 50 - (S.y - 50), tgt.x - S.x); S.faceX = Math.cos(S.aim) >= 0 ? 1 : -1; }
    else if (Math.abs(S.vx) > 30) S.faceX = Math.sign(S.vx);
    /* bat: swings by itself at a zombie in reach; with the bat in hand FIRE swings it (at a zombie a bit further, or into the air) */
    S.batCD = Math.max(0, S.batCD - DT);
    if (!down && S.batCD <= 0 && t - S.swingT > K.BAT.swing) { const z = nearestZ(S, S.x, S.y, K.BAT.reach * (batMode && fire ? 1.4 : 1));
      if (z || (batMode && fire)) { S.swingT = t; S.swHit = 0; S.swZ = z ? S.z.indexOf(z) : -1; S.batCD = K.BAT.cd;
        S.swAim = z ? Math.atan2(z.y - S.y, z.x - S.x) : (S.faceX > 0 ? 0 : Math.PI); S.faceX = Math.cos(S.swAim) >= 0 ? 1 : -1; } }
    if (!S.swHit && t - S.swingT >= K.BAT.wind) { S.swHit = 1; const z = S.z[S.swZ];
      if (z && alive(z) && Math.hypot(z.x - S.x, (z.y - S.y) * 1.15) < K.BAT.reach * (batMode ? 1.4 : 1) + 25) {
        hurtZ(S, z, K.BAT.dmg * (0.6 + 0.4 * S.batCond), z.x - S.x, z.y - S.y, K.BAT.kb, t); S.batCond = Math.max(0, S.batCond - 1 / K.BAT.wear);
        S.ev.push({ k: 'bat', t, x: (S.x + z.x) / 2, y: (S.y + z.y) / 2 - 70, f: S.faceX }); } }
    const swinging = t - S.swingT < K.BAT.swing;
    if (swinging) S.faceX = Math.cos(S.swAim) >= 0 ? 1 : -1;
    if (fire && !batMode && S.fireCD <= 0 && S.relT <= 0 && am <= 0) { if (canReload(S, fw)) startReload(S, t, fw);
      else if (t - S.emptyT > 1) { S.emptyT = t; S.ev.push({ k: 'empty', t, x: S.x, y: S.y - 150 }); } }   // shotgun without shells
    if (fire && !batMode && !swinging && S.fireCD <= 0 && S.relT <= 0 && am > 0 && h1(S.shots * 7.7 + 0.3) < 0.25 * (1 - fc) ** 2) {
      S.shots++; S.jamT = t; S.fireCD = 0.6; S.ev.push({ k: 'jam', t, x: S.x, y: S.y - 150 }); }   // jammed: lose a beat, keep the bullet
    else if (fire && !batMode && !swinging && S.fireCD <= 0 && S.relT <= 0 && am > 0) {
      const w = 1 - fc, a0 = tgt ? S.aim : (S.faceX > 0 ? 0 : Math.PI), a1 = a0 + (h1(S.shots * 1.3) - 0.5) * 2 * (0.03 + 0.3 * w), n = G.pellets || 1;
      S.aim = a0; S.fireCD = 1 / G.rate; S.shotT = t; S.shots++;
      if (fw === 'sg') { S.sgCond = Math.max(0, S.sgCond - 1 / G.wear); S.sgAmmo--; } else { S.cond = Math.max(0, S.cond - 1 / G.wear); S.ammo--; }
      if ((fw === 'sg' ? S.sgAmmo : S.ammo) <= 0 && canReload(S, fw)) startReload(S, t, fw);   // empty: reloads by itself
      const mx = S.x + Math.cos(a1) * 58, my = S.y - 62 + Math.sin(a1) * 30;
      for (let j = 0; j < n; j++) { const a = a1 + (n > 1 ? (j / (n - 1) - 0.5) * G.spread + (h1(S.shots * 3.1 + j) - 0.5) * 0.06 : 0), sp = G.speed * (n > 1 ? 0.9 + 0.2 * h1(S.shots + j * 1.7) : 1);
        S.b.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: t, x0: mx, y0: my, dmg: G.dmg * (0.6 + 0.4 * (1 - w)), kb: G.kb, rg: G.range, sg: n > 1 ? 1 : 0 }); }
      S.ev.push({ k: 'shot', t, x: mx, y: my, a: a1, sg: n > 1 ? 1 : 0 });
    }
    // ---- bullets: travel, hit the first zombie or gas can on the way ----
    S.b = S.b.filter((b) => {
      const n = 3; for (let s = 0; s < n; s++) {
        b.x += b.vx * DT / n; b.y += b.vy * DT / n;
        for (const z of S.z) if (alive(z) && Math.hypot(z.x - b.x, (z.y - 55) - b.y) < 38) { hurtZ(S, z, b.dmg, b.vx, b.vy, b.kb, t); return false; }
        for (let g = 0; g < GAS.length; g++) if (S.gas[g] < 0 && Math.hypot(GAS[g][0] - b.x, GAS[g][1] - 30 - b.y) < 34) { explode(S, g, t); return false; } }
      return Math.hypot(b.x - b.x0, b.y - b.y0) < b.rg + 80; });
    // ---- the shotgun on the ground; after the last zombie the survivors leave the barn (willy.md §13g) ----
    if (S.sgItem && !down && Math.hypot(S.x - SG_SPOT[0], (S.y - SG_SPOT[1]) * 1.2) < 75) { S.sgItem = 0; S.hasSg = 1; S.ev.push({ k: 'found', t, x: SG_SPOT[0], y: SG_SPOT[1] - 40 }); }
    if (S.clearT < 0 && S.kills >= S.z.length) { S.clearT = t;
      S.talk = [[1.5, -1, 'door'], [3.5, 0, 'doc1'], [6.5, 1, 'mec1'], [9.5, 0, 'doc2'], [12.5, 1, 'sg?']].map(([d, who, key]) => ({ t: t + d, who, key })); }
    while (S.talk.length && t >= S.talk[0].t) { const e = S.talk.shift();
      if (e.key === 'door') { S.npc = NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, face: 1, dist: 0, sp: 0 })); S.ev.push({ k: 'door', t, x: 730, y: 780 }); }
      else if (e.key === 'sg?') { if (!S.hasSg) say(S, t, 1, 'mec_find'); }
      else say(S, t, e.who, e.key); }
    for (const n of S.npc) { const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
      if (d > 4) { const v = Math.min(d / DT, K.NPC.walk); n.x += dx / d * v * DT; n.y += dy / d * v * DT; n.dist += v * DT; n.sp = v; n.face = Math.sign(dx) || n.face; }
      else { n.sp = 0; n.face = Math.sign(S.x - n.x) || n.face; }
      const near = !down && d <= 4 && Math.hypot(S.x - n.x, (S.y - n.y) * 1.2) < K.NPC.near;
      if (!near) continue;
      if (n.k === 'doctor' && S.hp < K.HP) { S.hp = Math.min(K.HP, S.hp + K.NPC.heal * DT); if (t - S.healT > 0.6) { S.healT = t; S.ev.push({ k: 'docheal', t, x: S.x, y: S.y - 90 }); } }
      if (n.k === 'mechanic' && !S.talk.length) {
        if (S.hasSg && !S.sgGift) { S.sgGift = 1; S.shells += K.NPC.gift; S.makeT = t + K.NPC.makeT; say(S, t, 1, 'mec_sg'); S.ev.push({ k: 'gift', t, x: S.x, y: S.y - 160, n: K.NPC.gift }); }
        else if (S.sgGift && S.shells + S.sgAmmo < 4 && t >= S.makeT) { S.shells += K.NPC.make; S.makeT = t + K.NPC.makeT; say(S, t, 1, 'mec_more'); S.ev.push({ k: 'gift', t, x: S.x, y: S.y - 160, n: K.NPC.make }); }
        const r = K.NPC.repair * DT; if (S.cond < 1 || S.sgCond < 1 || S.batCond < 1) { S.cond = Math.min(1, S.cond + r); S.sgCond = Math.min(1, S.sgCond + r); S.batCond = Math.min(1, S.batCond + r); S.fixT = t; } } }
    // ---- zombies: idle shuffle → chase when the hero is near → wind-up (telegraph) → strike → recover ----
    for (const z of S.z) {
      if (!alive(z)) continue;
      z.x += z.kx * DT; z.y += z.ky * DT; z.kx *= Math.exp(-9 * DT); z.ky *= Math.exp(-9 * DT);
      const dx = S.x - z.x, dy = S.y - z.y, d = Math.hypot(dx, dy * 1.15);
      let vx = 0, vy = 0;
      if (z.m === 'idle') { const w = t * 0.4 + z.i * 1.7; vx = Math.cos(w) * 18; vy = Math.sin(w * 1.3) * 12;
        if (!down && d < K.Z.aggro) { z.m = 'chase'; z.t0 = t; S.ev.push({ k: 'groan', t, x: z.x, y: z.y - 90, i: z.i }); } }
      else if (z.m === 'chase') { const s = K.Z.speed * (0.85 + 0.3 * h1(z.i)); vx = dx / (d || 1) * s; vy = dy / (d || 1) * s;
        if (down || d > K.Z.aggro * 1.8) z.m = 'idle';
        else if (d < K.Z.reach + 10) { z.m = 'windup'; z.t0 = t; showRule(S, 'rule1', t, S.x, S.y + 200); } }
      else if (z.m === 'windup' && t - z.t0 > K.Z.windup) { z.m = 'strike'; z.t0 = t;
        if (d < K.Z.reach + 24) hurtHero(S, K.Z.dmg, t, z.x, z.y); S.ev.push({ k: 'swipe', t, x: z.x, y: z.y - 60, f: Math.sign(dx) || 1 }); }
      else if (z.m === 'strike' && t - z.t0 > K.Z.strike) { z.m = 'recover'; z.t0 = t; }
      else if (z.m === 'recover' && t - z.t0 > K.Z.recover) { z.m = 'chase'; z.t0 = t; }
      if (z.m === 'windup' || z.m === 'chase') z.face = Math.sign(dx) || z.face;
      // zombies push each other apart so the horde stays readable
      z.x += vx * DT; z.y += vy * DT; z.dist += Math.hypot(vx, vy) * DT;
      collide(z, K.Z.r); clampW(z);
    }
    for (let i = 0; i < S.z.length; i++) { const a = S.z[i]; if (!alive(a)) continue;
      for (let j = i + 1; j < S.z.length; j++) { const b = S.z[j]; if (!alive(b)) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = 46;
        if (d < m && d > 0) { const p = (m - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; } } }
    // ---- loot: pops out in an arc, then the dog fetches it or the hero walks over it ----
    const D = S.dog;
    for (const l of S.loot) { if (l.got >= 0 || t - l.t0 < 0.45) continue;
      if (Math.hypot(l.x1 - S.x, l.y1 - S.y) < 70) { l.got = t; l.by = 0; take(S, l); S.ev.push({ k: 'collect', t, x: l.x1, y: l.y1 - 20, item: l.k }); } }
    // ---- dog: follows on a spring, fetches loot near the hero, barks at close zombies ----
    { let gx, gy, spd = K.DOG.run;
      if (D.m === 'follow') { const back = S.faceX > 0 ? -1 : 1; gx = S.x + back * K.DOG.follow; gy = S.y + 40;
        const cand = S.loot.find((l) => l.got < 0 && t - l.t0 > 0.45 && Math.hypot(l.x1 - S.x, l.y1 - S.y) < K.DOG.fetchR);
        if (cand && !down) { D.m = 'fetch'; D.tgt = cand.id; } }
      if (D.m === 'fetch') { const l = S.loot.find((q) => q.id === D.tgt);
        if (!l || l.got >= 0) D.m = 'follow'; else { gx = l.x1; gy = l.y1; if (Math.hypot(D.x - gx, D.y - gy) < 30) { l.got = -2; D.m = 'carry'; D.t0 = t; S.ev.push({ k: 'grab', t, x: gx, y: gy }); } } }
      if (D.m === 'carry') { gx = S.x - S.faceX * 50; gy = S.y + 20;
        if (Math.hypot(D.x - gx, D.y - gy) < 60) { const l = S.loot.find((q) => q.id === D.tgt); if (l) { l.got = t; l.by = 1; take(S, l); }
          S.ev.push({ k: 'collect', t, x: D.x, y: D.y - 30, dog: 1 }); showRule(S, 'rule2', t, S.x, S.y + 200); D.m = 'follow'; } }
      if (D.m === 'follow') { const near = nearestZ(S, D.x, D.y, 260); if (near && t - D.barkT > 1.4) { D.barkT = t; S.ev.push({ k: 'bark', t, x: D.x, y: D.y - 60 }); } }
      const dx = gx - D.x, dy = gy - D.y, d = Math.hypot(dx, dy);
      const want = D.m === 'follow' ? Math.min(spd, Math.max(0, d - 20) * 4) : spd;
      const tvx = d > 1 ? dx / d * want : 0, tvy = d > 1 ? dy / d * want : 0;
      D.vx += (tvx - D.vx) * Math.min(1, 10 * DT); D.vy += (tvy - D.vy) * Math.min(1, 10 * DT);
      D.x += D.vx * DT; D.y += D.vy * DT; D.dist += Math.hypot(D.vx, D.vy) * DT; collide(D, 18); clampW(D);
      if (Math.abs(D.vx) > 20) D.face = Math.sign(D.vx); }
    // ---- camera: follow with look-ahead, clamped to the world ----
    const tgx = Math.max(WORLD.x0, Math.min(WORLD.x1 - VIEW.W, S.x - VIEW.W / 2 + S.vx * 0.35));
    const tgy = Math.max(WORLD.y0, Math.min(WORLD.y1 - VIEW.H, S.y - VIEW.H / 2 + S.vy * 0.3));
    S.camV[0] += (30 * (tgx - S.cam[0]) - 11 * S.camV[0]) * DT; S.cam[0] += S.camV[0] * DT;
    S.camV[1] += (30 * (tgy - S.cam[1]) - 11 * S.camV[1]) * DT; S.cam[1] += S.camV[1] * DT;
    if (S.loot.length > 120) S.loot = S.loot.filter((l) => l.got < 0 || t - l.got < 1);
    if (S.ev.length > 96) S.ev.splice(0, S.ev.length - 96);
    S.t = t; S.steps++; return S;
  }

  // attract: walk toward zone 0 then 1 while holding FIRE; kite back a little when a zombie gets close
  const ROUTE = [[0, 1150, 1450], [3.5, 1500, 1250], [6.5, 1900, 1150], [9.5, 2150, 1300], [12.5, 1500, 1500]];
  const scriptInput = (t, S) => { let w = ROUTE[0]; for (const r of ROUTE) if (r[0] <= t + 1e-9) w = r;
    let dx = w[1] - S.x, dy = w[2] - S.y; const d = Math.hypot(dx, dy);
    const z = nearestZ(S, S.x, S.y, 150); if (z) { dx = S.x - z.x; dy = S.y - z.y; }
    const n = Math.hypot(dx, dy) || 1, go = z || d > 30;
    return { jx: go ? dx / n : 0, jy: go ? dy / n : 0, fire: 1 }; };
  let cache = null;
  function at(t) {
    const loop = Math.floor(t / L), q = t - loop * L, n = Math.round(q / DT);
    if (!cache || cache.loop !== loop || cache.S.steps > n) cache = { loop, S: Object.assign(create(), { wt0: loop * L }) };
    const S = cache.S; while (S.steps < n) step(S, scriptInput(S.t, S));
    return Object.assign({}, S, { loop, q });
  }
  const demoCheck = (S) => S.kills >= 3;
  const selfCheck = () => { const f = []; for (const z of ZS) for (const s of SOLIDS) if (s.poly ? false : s.rect ? (z.x > s.x0 && z.x < s.x1 && z.y > s.y0 && z.y < s.y1) : Math.hypot(z.x - s.x, (z.y - s.y) * 1.4) < s.r + K.Z.r) f.push(`zombie spawn inside a solid at ${z.x | 0},${z.y | 0}`); return f; };
  root.SIM = { DT, L, K, VIEW, WORLD, HINT, FIRE_BTN, BTN, START, BARN, BALES, TRACTOR, ROCKS, TREES, GAS, SOLIDS, DIRT, DECOR, ZONES, ZS, TUFTS,
    SG_SPOT, NPCS, FA, create, spawn, respawn, outOfPlay, step, at, scriptInput, demoCheck, selfCheck, firePressed };
  if (typeof module !== 'undefined') module.exports = root.SIM;
})(typeof window !== 'undefined' ? window : globalThis);
