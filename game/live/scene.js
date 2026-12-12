// live/scene.js — Willy's Defense Adventures, farm raid scene (placeholders until the real art lands).
// Pure function of t and the sim state. Layers: tiled ground → splats (blood decals) → rule letters on the ground →
// shadows → Y-SORTED objects (barn, bales, tractor, rocks, trees, gas cans, loot, zombies, dog, hero) → canopies → FX → HUD.
(function () {
  const S = (window.SCENE = {}), L = LIB, M = L.M, W = SIM.VIEW.W, H = SIM.VIEW.H;
  S.REPEAT = ['ground_tex'];
  const ASSETS = window.ASSETS;
  S.programs = () => { L.init(W, H); L.glyphs('0123456789×+/:'); L.SUN = [W * 0.15, -400]; };
  const INK = [0.12, 0.08, 0.03], DUST = [0.80, 0.70, 0.52], SHADOW_DIR = [26, 14];
  // zombie placeholder looks per kind (farmer, tourist, cook, cap guy, granny): tint over the hero placeholder
  const ZT = [[0.55, 0.75, 0.45, 0.75], [0.65, 0.80, 0.55, 0.7], [0.70, 0.78, 0.62, 0.7], [0.50, 0.68, 0.50, 0.8], [0.68, 0.64, 0.78, 0.7]];
  const blood = () => { try { return localStorage.getItem('wda.blood') === 'slime' ? [0.35, 0.75, 0.2] : [0.62, 0.05, 0.06]; } catch (e) { return [0.62, 0.05, 0.06]; } };

  S.render = (t) => {
    const ST = S.state || SIM.at(t), GT = ST.t, rnd = L.rnd, BL = blood();
    let shk = 0;
    for (const e of ST.ev) { const a = GT - e.t; if (a < 0) continue;
      if (e.k === 'boom' && a < 0.45) shk = Math.max(shk, 14 * (1 - a / 0.45) ** 2);
      if (e.k === 'hurt' && a < 0.25) shk = Math.max(shk, 6 * (1 - a / 0.25)); }
    const cx = ST.cam[0] + shk * Math.sin(GT * 91), cy = ST.cam[1] + shk * Math.sin(GT * 117);
    const sx = (x) => x - cx, sy = (y) => y - cy;

    // ===== ground =====
    const on = (x, y, m = 300) => sx(x) > -m && sx(x) < W + m && sy(y) > -m && sy(y) < H + m * 1.6;
    const base = (n, x, y, h, o = {}) => { const w = L.hsz(n, h); L.sprite(n, sx(x) - w / 2, sy(y) - h, Object.assign({ w, h }, o)); };
    L.beginBG([0.45, 0.62, 0.25, 1]);
    { const T = 640; L.sprite('ground_tex', 0, 0, { w: W, h: H, src: [cx / T, cy / T, (cx + W) / T, (cy + H) / T] }); }
    for (const [x, y, k] of SIM.DIRT) if (on(x, y, 900)) { const w = 900 * k, h = L.hsz('dirt_patch', 1) ? w / L.hsz('dirt_patch', 1) : w * 0.6; L.sprite('dirt_patch', sx(x) - w / 2, sy(y) - h / 2, { w, h, u: { alpha: 0.95 } }); }
    L.beginComp();
    // flat litter (lies on the ground: drawn before everything that stands)
    for (const [n, x, y, k, f, flat] of SIM.DECOR) if (flat && on(x, y)) base(n, x, y, (ASSETS[n].h) * k, { flip: !!f });
    // blood / slime decals: they stay on the ground (code-drawn; willy.md §2 blood toggle)
    for (const [x, y, t0, i] of ST.splats) { const a = GT - t0; if (a < 0) continue; const g = Math.min(1, a / 0.25);
      for (let j = 0; j < 4; j++) L.puff(sx(x) + (rnd(i, j) - 0.5) * 70, sy(y) + (rnd(i, j + 5) - 0.5) * 26, (14 + 22 * rnd(i, j + 9)) * g, BL, 0.85, i + j); }
    // the current rule, written on the ground in big letters (falls in, then stays)
    if (ST.rule) { const a = GT - ST.rule.t, drop = Math.max(0, 1 - a / 0.35), al = Math.min(1, a / 0.2) * (a > 9 ? Math.max(0, 1 - (a - 9) / 1.5) : 1);
      if (al > 0) { L.label('rule', T(ST.rule.k), sx(ST.rule.x), sy(ST.rule.y) - 260 * drop ** 2, { size: 64, al: 0.5, a: al, col: '#f4ead2', out: '#3a2418' });
        if (a < 0.5 && a > 0.3) L.puff(sx(ST.rule.x), sy(ST.rule.y) + 20, 120 * (a - 0.3) * 5, DUST, 0.5, 3); } }

    // ===== shadows, then the Y-sorted world =====
    const Y = [];
    const prop = (n, x, y, h, sh, o) => { if (!on(x, y, h + 200)) return; L.shadow(sx(x) + sh * 0.35, sy(y) - 4, sh, sh * 0.3, 0.33); Y.push([y, () => base(n, x, y, h, o)]); };
    { const b = SIM.BARN; prop('barn', b.x + b.w / 2, b.y + 40, 560, 330); }
    SIM.BALES.forEach(([x, y]) => prop('hay_bale', x, y, 95, 62));
    SIM.TRACTOR.forEach(([x, y]) => prop('tractor', x, y, 230, 120));
    SIM.ROCKS.forEach(([x, y, s]) => prop('boulder', x, y, 100 * s, 66 * s));
    for (const [n, x, y, k, f, flat] of SIM.DECOR) if (!flat) prop(n, x, y, ASSETS[n].h * k, ASSETS[n].w * k * 0.4, { flip: !!f });
    SIM.TREES.forEach(([x, y, s], i) => { if (!on(x, y, 600)) return; const h = 420 * s, w = L.hsz('tree', h);
      L.shadow(sx(x) + 70 * s, sy(y) - 8, 150 * s, 55 * s, 0.32);
      const behind = Math.abs(ST.x - x) < w * 0.42 && ST.y < y - 10 && ST.y > y - h * 0.9;          // fade when the hero walks behind it
      Y.push([y, () => base('tree', x, y, h, { pad: 0.04, u: { alpha: behind ? 0.5 : 1, sway: [0.004, 4, L.ph(t, 3.7, i), 1] } })]); });
    SIM.GAS.forEach(([x, y], g) => { if (ST.gas[g] >= 0) return; prop('gas_can', x, y, 62, 26); });
    // loot: arcs out of the zombie, bobs, sparkles; carried by the dog until delivered
    for (const l of ST.loot) { if (l.got >= 0 || l.got === -2) continue; const u = Math.min(1, (GT - l.t0) / 0.45);
      const x = l.x + (l.x1 - l.x) * u, y = l.y + (l.y1 - l.y) * u, z = 120 * 4 * u * (1 - u) + (u >= 1 ? 6 + 4 * Math.sin(t * 4 + l.id) : 0);
      Y.push([y, () => { L.shadow(sx(x), sy(y), 16, 6, 0.35); L.glow(sx(x), sy(y) - z - 18, 44, [1, 0.75, 0.25], 0.25, 3.5);
        L.sprite('coin', 0, 0, { m: M.of(M.t(sx(x), sy(y) - z - 18), M.s(Math.cos(t * 3 + l.id), 1)), w: 36, h: 36, pivot: [18, 18] }); }]); }
    // zombies: whole-body sprites for now (rigs next); the art faces LEFT, so mirror for face = +1
    const ZN = ['z_farmer', 'z_tourist', 'z_cook', 'z_cap', 'z_granny'];
    for (const z of ST.z) {
      const dead = z.deadT >= 0, da = dead ? GT - z.deadT : 0; if (dead && da > 1.2) continue; if (!on(z.x, z.y)) continue;
      Y.push([z.y, () => {
        const n = ZN[z.kind], x = sx(z.x), y = sy(z.y), ph = z.dist / 55 * Math.PI, walk = (z.m === 'chase') ? 1 : 0.3;
        const wind = z.m === 'windup' ? Math.min(1, (GT - z.t0) / SIM.K.Z.windup) : 0, strike = z.m === 'strike' ? 1 : 0;
        const fall = dead ? Math.min(1, da / 0.35) : 0, sink = dead ? Math.max(0, (da - 0.6) / 0.6) : 0, hit = GT - z.hitT < 0.1;
        L.shadow(x, y, 32, 10, 0.4 * (1 - sink));
        const h = 132, w = L.hsz(n, h), rot = dead ? z.face * 1.35 * fall : (-0.12 * wind + 0.22 * strike) * z.face + 0.05 * Math.sin(ph) * walk;
        L.inked(() => L.sprite(n, 0, 0, { m: M.of(M.t(x, y - 4 * Math.abs(Math.sin(ph)) * walk + 30 * sink), M.r(rot), M.s(-z.face, 1 - 0.06 * wind)), w, h, pivot: [w / 2, h],
          u: { tint: hit ? [1, 1, 1, 0.75] : [1, 1, 1, 0], alpha: 1 - sink } }), { r: 1.6, col: INK });
        if (wind > 0) L.ring(x + z.face * 40, y - 76, 26 + 20 * wind, 18 + 14 * wind, [1, 0.35, 0.2], 0.55 * wind, 0.18);    // the telegraph
      }]); }
    // dog: trotting bob; carries a coin in its mouth
    { const D = ST.dog; Y.push([D.y, () => { const x = sx(D.x), y = sy(D.y), ph = D.dist / 40 * Math.PI, run = Math.min(1, Math.hypot(D.vx, D.vy) / 200);
      L.shadow(x, y, 30, 9, 0.4); const h = 78, w = L.hsz('dog_anchor', h);
      L.inked(() => L.sprite('dog_anchor', 0, 0, { m: M.of(M.t(x, y - 6 * Math.abs(Math.sin(ph)) * run), M.r(0.06 * Math.sin(ph) * run), M.s(D.face, 1)), w, h, pivot: [w / 2, h] }), { r: 1.6, col: INK });
      if (D.m === 'carry') L.sprite('coin', x + D.face * 34 - 12, y - 52, { w: 24, h: 24 }); }]); }
    // hero: bob + lean; gun aims along S.aim
    Y.push([ST.y, () => {
      const sp = Math.hypot(ST.vx, ST.vy), run = Math.min(1, sp / 200), ph = ST.dist / 70 * Math.PI, hx = sx(ST.x), hy = sy(ST.y);
      const hurt = GT - ST.hurtT < 0.35, down = ST.hp <= 0, bob = run * 6 * Math.abs(Math.sin(ph));
      L.shadow(hx, hy, 36, 11, 0.45);
      const h = 140, w = L.hsz('willy_anchor', h);
      L.inked(() => L.sprite('willy_anchor', 0, 0, { m: M.of(M.t(hx, hy - bob), M.r(down ? -1.4 * ST.faceX : ST.vx * 0.0005), M.s(ST.faceX, 1)), w, h, pivot: [w / 2, h],
        u: { tint: hurt ? [1, 0.3, 0.3, 0.6 * (1 - (GT - ST.hurtT) / 0.35)] : [1, 1, 1, 0] } }), { r: 1.8, col: INK });
      if (!down) { const a = ST.aim, gx = hx + Math.cos(a) * 30, gy = hy - 80 + Math.sin(a) * 18;    // pistol (placeholder bar until the rig)
        L.solid(gx, gy, 44, 13, [0.2, 0.2, 0.24], a, 0, 6.5); }
    }]);
    Y.sort((a, b) => a[0] - b[0]).forEach(([, d]) => d());

    // ===== bullets and event FX =====
    for (const b of ST.b) { const x = sx(b.x), y = sy(b.y), a = Math.atan2(b.vy, b.vx);
      L.solid(x - Math.cos(a) * 46, y - Math.sin(a) * 46, 52, 5, [1, 0.88, 0.5], a, 0, 2.5); L.glow(x, y, 22, [1, 0.8, 0.4], 0.5, 3); }
    for (const e of ST.ev) { const a = GT - e.t; if (a < 0) continue; const ex = sx(e.x), ey = sy(e.y);
      if (e.k === 'step' && a < 0.4) { const q = a / 0.4; L.puff(ex, ey - 4 - 10 * q, 6 + 9 * q, DUST, 0.35 * (1 - q), e.t * 10); }
      if (e.k === 'shot' && a < 0.07) { L.glow(ex, ey, 60, [1, 0.85, 0.45], 0.9 * (1 - a / 0.07), 3); L.star(ex, ey, 30, [1, 0.95, 0.7], 1 - a / 0.07); }
      if (e.k === 'hit' && a < 0.3) { const q = a / 0.3; for (let j = 0; j < 5; j++) { const s = rnd(e.t * 7, j), an = Math.atan2(e.dy, e.dx) + (s - 0.5) * 1.6, d = 20 + 70 * q * (0.5 + s);
        L.puff(ex + Math.cos(an) * d, ey + Math.sin(an) * d * 0.7 + 60 * q * q, 7 * (1 - q) + 3, BL, 0.9 * (1 - q), e.t + j); } }
      if (e.k === 'zdie' && a < 0.5) { const q = a / 0.5; L.ring(ex, ey - 30, 30 + 70 * q, 16 + 30 * q, [1, 0.95, 0.8], 0.6 * (1 - q)); }
      if (e.k === 'boom' && a < 0.9) { const q = a / 0.9;
        L.glow(ex, ey - 40, 260 * (1 - q * 0.5), [1, 0.6, 0.2], 1.2 * (1 - q), 2.5);
        for (let j = 0; j < 12; j++) { const s = rnd(e.t, j), an = j / 12 * 6.283, d = 40 + 180 * Math.sqrt(q) * (0.6 + 0.4 * s);
          L.puff(ex + Math.cos(an) * d, ey - 40 + Math.sin(an) * d * 0.6 - 80 * q, (40 + 40 * s) * (0.5 + q), q < 0.25 ? [1, 0.75, 0.3] : [0.25, 0.22, 0.2], 0.8 * (1 - q), e.t + j); }
        L.ring(ex, ey, 60 + 240 * q, 30 + 110 * q, [1, 0.9, 0.6], 0.8 * (1 - q), 0.08); }
      if (e.k === 'collect' && a < 0.6) { const q = a / 0.6; for (let j = 0; j < 6; j++) { const an = j * 1.047 + e.t, d = 14 + 44 * (1 - (1 - q) ** 2); L.star(ex + Math.cos(an) * d, ey + Math.sin(an) * d, 10, [1, 0.9, 0.45], 1 - q); } }
      if (e.k === 'bark' && a < 0.5) L.ring(ex + 20, ey, 20 + 40 * a, 14 + 26 * a, [1, 1, 1], 0.6 * (1 - a / 0.5), 0.12);
      if (e.k === 'hurt' && a < 0.8) L.label('dmg' + (Math.floor(e.t * 10) % 4), '-' + e.dmg, ex, ey - 60 * a, { size: 40, al: 0.5, a: 1 - a / 0.8, col: '#ff6a55' });
    }
    L.finish(t, { bloom: [0.16, 0.14], vignette: 0.9 });

    // ===== HUD (screen space; text only through T()) =====
    const hp = Math.max(0, ST.hp) / SIM.K.HP;
    L.rrect(110, 40, 420, 40, 12, [0.12, 0.06, 0.05], [0.12, 0.06, 0.05], 0.8);
    L.rrect(116, 46, 408 * hp, 28, 9, [0.95, 0.3, 0.25], [0.75, 0.12, 0.1], 1);
    L.text(String(Math.ceil(ST.hp)), 140, 60, 38, 0);
    const coins = ST.bank + ST.coins; L.sprite('coin', W - 320, 30, { w: 64, h: 64 }); L.text('×' + coins, W - 245, 62, 52, 0);
    const total = ST.z.length, dead = ST.z.filter((z) => z.deadT >= 0).length;
    L.label('cleared', T('cleared', { n: dead, m: total }), W / 2, 58, { size: 38, al: 0.5 });
    if (ST.hp <= 0) L.label('down', T('down'), W / 2, H / 2 - 120, { size: 64, al: 0.5 });
    if (dead === total) L.label('done', T('farm_done'), W / 2, H / 2 - 200, { size: 80, al: 0.5, col: '#ffe27a' });
    // FIRE button (bottom right): pressed look while held
    const F = SIM.FIRE_BTN, held = ST.firing;
    L.shadow(F.x, F.y + 10, F.r * 1.05, F.r * 1.05, 0.35);
    L.ring(F.x, F.y, F.r, F.r, held ? [1, 0.75, 0.35] : [1, 1, 1], held ? 0.95 : 0.6, 0.1);
    L.glow(F.x, F.y, F.r * 0.95, held ? [1, 0.45, 0.2] : [0.8, 0.3, 0.2], held ? 0.55 : 0.25, 2);
    L.label('fire', T('fire'), F.x, F.y, { size: 46, al: 0.5, a: held ? 1 : 0.85 });
  };

  // QA hooks (engine.md §7, willy.md §12): worst-case HUD, a fight, the dog carrying, the farm cleared
  S.QA = () => {
    const run = (n, inp) => { const s = SIM.spawn(0); for (let i = 0; i < n; i++) SIM.step(s, inp(s)); return s; };
    const fight = run(120 * 6, (s) => SIM.scriptInput(s.t, s));
    const worst = Object.assign(run(10, () => ({})), { coins: 999999, hp: 7 });
    const cleared = Object.assign(run(10, () => ({})), {}); cleared.z = cleared.z.map((z) => Object.assign({}, z, { deadT: -5 }));
    return { states: [['start', run(120, () => ({}))], ['fight', fight], ['hud_worst', worst], ['cleared', cleared]], cycles: {}, sprites: {}, box: () => [0, 0, W, H] };
  };
})();
