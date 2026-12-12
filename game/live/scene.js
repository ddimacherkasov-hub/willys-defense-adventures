// live/scene.js — Willy's Defense Adventures, farm raid scene (placeholders until the real art lands).
// Pure function of t and the sim state. Layers: tiled ground → splats (blood decals) → rule letters on the ground →
// shadows → Y-SORTED objects (barn, bales, tractor, rocks, trees, gas cans, loot, zombies, dog, hero) → canopies → FX → HUD.
(function () {
  const S = (window.SCENE = {}), L = LIB, M = L.M, W = SIM.VIEW.W, H = SIM.VIEW.H;
  S.REPEAT = ['ground_tex'];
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
    L.beginBG([0.36, 0.5, 0.22, 1]);
    { const T = 512; L.sprite('ground_tex', 0, 0, { w: W, h: H, src: [cx / T, cy / T, (cx + W) / T, (cy + H) / T], u: { tint: [1.05, 0.95, 0.7, 0.35] } }); }
    L.sprite('path', sx(500), sy(1300), { w: 2600, rot: -0.12, u: { alpha: 0.85 } }); L.sprite('path', sx(2200), sy(1500), { w: 2200, rot: 0.3, u: { alpha: 0.85 } });
    L.beginComp();
    // blood / slime decals: they stay on the ground (code-drawn; willy.md §2 blood toggle)
    for (const [x, y, t0, i] of ST.splats) { const a = GT - t0; if (a < 0) continue; const g = Math.min(1, a / 0.25);
      for (let j = 0; j < 4; j++) L.puff(sx(x) + (rnd(i, j) - 0.5) * 70, sy(y) + (rnd(i, j + 5) - 0.5) * 26, (14 + 22 * rnd(i, j + 9)) * g, BL, 0.85, i + j); }
    // the current rule, written on the ground in big letters (falls in, then stays)
    if (ST.rule) { const a = GT - ST.rule.t, drop = Math.max(0, 1 - a / 0.35), al = Math.min(1, a / 0.2) * (a > 9 ? Math.max(0, 1 - (a - 9) / 1.5) : 1);
      if (al > 0) { const k = ST.rule.k; L.label('rule', T(k), sx(ST.rule.x), sy(ST.rule.y) - 260 * drop ** 2, { size: 64, al: 0.5, a: al, col: '#f4ead2', out: '#3a2418' });
        if (a < 0.5 && a > 0.3) L.puff(sx(ST.rule.x), sy(ST.rule.y) + 20, 120 * (a - 0.3) * 5, DUST, 0.5, 3); } }

    // ===== shadows, then the Y-sorted world =====
    const Y = [];
    { const b = SIM.BARN; Y.push([b.y, () => { const x = sx(b.x), y = sy(b.y);           // barn placeholder: walls + roof blocks
      L.shadow(x + b.w / 2 + 40, y + 10, b.w * 0.6, 60, 0.35);
      L.solid(x, y - 260, b.w, 260, [0.62, 0.16, 0.12]); L.solid(x, y - 330, b.w, 90, [0.3, 0.3, 0.34]);
      L.solid(x + b.w / 2 - 80, y - 190, 160, 190, [0.35, 0.1, 0.08]); }]); }
    SIM.BALES.forEach(([x, y]) => { L.shadow(sx(x) + 20, sy(y) + 6, 70, 22, 0.35);
      Y.push([y, () => L.sprite('rock', sx(x) - 60, sy(y) - 80, { w: 120, h: 80, u: { tint: [1.0, 0.82, 0.35, 0.85] } })]); });
    SIM.TRACTOR.forEach(([x, y]) => { L.shadow(sx(x) + 20, sy(y) + 6, 110, 30, 0.4);
      Y.push([y, () => L.sprite('rock', sx(x) - 100, sy(y) - 140, { w: 200, h: 140, u: { tint: [0.3, 0.5, 0.3, 0.85] } })]); });
    SIM.ROCKS.forEach(([x, y, s]) => { L.shadow(sx(x) + SHADOW_DIR[0] * s, sy(y) + 6, 90 * s, 30 * s, 0.4);
      Y.push([y, () => { const h = 110 * s; L.sprite('rock', sx(x) - L.hsz('rock', h) / 2, sy(y) - h, { h }); }]); });
    SIM.TREES.forEach(([x, y, s]) => { L.shadow(sx(x) + 60 * s, sy(y) - 10, 150 * s, 80 * s, 0.32);
      Y.push([y, () => { const h = 150 * s; L.sprite('tree_trunk', sx(x) - L.hsz('tree_trunk', h) / 2, sy(y) - h, { h }); }]); });
    SIM.TUFTS.forEach(([x, y, kind, th], i) => { if (sx(x) < -100 || sx(x) > W + 100 || sy(y) < -100 || sy(y) > H + 200) return;
      Y.push([y, () => { const n = 'tuft_' + kind, w = L.hsz(n, th); L.sprite(n, sx(x) - w / 2, sy(y) - th, { w, h: th, pad: 0.3, u: { sway: [0.006, 5, t * 2 + i, 1] } }); }]); });
    SIM.GAS.forEach(([x, y], g) => { if (ST.gas[g] >= 0) return; L.shadow(sx(x) + 8, sy(y) + 4, 26, 9, 0.4);
      Y.push([y, () => { L.solid(sx(x) - 20, sy(y) - 62, 40, 60, [0.78, 0.12, 0.08]); L.solid(sx(x) - 8, sy(y) - 74, 16, 14, [0.25, 0.25, 0.25]); }]); });
    // loot: arc out of the zombie, bob, sparkle; carried by the dog until delivered
    for (const l of ST.loot) { if (l.got >= 0 || l.got === -2) continue; const u = Math.min(1, (GT - l.t0) / 0.45);
      const x = l.x + (l.x1 - l.x) * u, y = l.y + (l.y1 - l.y) * u, z = 120 * 4 * u * (1 - u) + (u >= 1 ? 6 + 4 * Math.sin(t * 4 + l.id) : 0);
      Y.push([y, () => { L.shadow(sx(x), sy(y), 16, 6, 0.35); L.glow(sx(x), sy(y) - z - 18, 44, [1, 0.75, 0.25], 0.25, 3.5);
        L.sprite('coin', 0, 0, { m: M.of(M.t(sx(x), sy(y) - z - 18), M.s(Math.cos(t * 3 + l.id), 1)), w: 38, h: 38, pivot: [19, 19] }); }]); }
    // zombies (placeholder: hero body tinted per kind; telegraph = lean back + raise during the wind-up)
    for (const z of ST.z) {
      const dead = z.deadT >= 0, da = dead ? GT - z.deadT : 0; if (dead && da > 1.2) continue;
      Y.push([z.y, () => {
        const x = sx(z.x), y = sy(z.y), ph = z.dist / 55 * Math.PI, walk = (z.m === 'chase') ? 1 : 0.3;
        const wind = z.m === 'windup' ? Math.min(1, (GT - z.t0) / SIM.K.Z.windup) : 0, strike = z.m === 'strike' ? 1 : 0;
        const fall = dead ? Math.min(1, da / 0.35) : 0, sink = dead ? Math.max(0, (da - 0.6) / 0.6) : 0, hit = GT - z.hitT < 0.1;
        L.shadow(x, y, 30, 10, 0.4 * (1 - sink));
        const h = 112 * (1 - 0.5 * sink), w = L.hsz('hero_top', 112), rot = dead ? z.face * -1.35 * fall : (-0.12 * wind + 0.22 * strike) * z.face + 0.05 * Math.sin(ph) * walk;
        const draw = () => L.sprite('hero_top', 0, 0, { m: M.of(M.t(x, y - 4 * Math.abs(Math.sin(ph)) * walk + 30 * sink), M.r(rot), M.s(z.face, 1 - 0.08 * wind)), w, h: 112, pivot: [w / 2, 112],
          u: { tint: hit ? [1, 1, 1, 0.8] : ZT[z.kind], alpha: 1 - sink } });
        L.inked(draw, { r: 2, col: INK });
        if (wind > 0) L.ring(x + z.face * 40, y - 70, 26 + 20 * wind, 18 + 14 * wind, [1, 0.35, 0.2], 0.55 * wind, 0.18);    // the telegraph
      }]); }
    // dog (placeholder critter), trotting gait = body bob; carries a coin in its mouth
    { const D = ST.dog; Y.push([D.y, () => { const x = sx(D.x), y = sy(D.y), ph = D.dist / 40 * Math.PI, run = Math.min(1, Math.hypot(D.vx, D.vy) / 200);
      L.shadow(x, y, 26, 8, 0.4); const h = 64, w = L.hsz('critter', h);
      L.inked(() => L.sprite('critter', 0, 0, { m: M.of(M.t(x, y - 6 * Math.abs(Math.sin(ph)) * run), M.r(0.08 * Math.sin(ph) * run), M.s(D.face, 1)), w, h, pivot: [w / 2, h],
        u: { tint: [0.85, 0.62, 0.42, 0.6] } }), { r: 2, col: INK });
      if (D.m === 'carry') L.sprite('coin', x + D.face * 26 - 12, y - 48, { w: 24, h: 24 }); }]); }
    // hero: bob + lean; gun arm aims along S.aim while firing
    Y.push([ST.y, () => {
      const sp = Math.hypot(ST.vx, ST.vy), run = Math.min(1, sp / 200), ph = ST.dist / 70 * Math.PI, hx = sx(ST.x), hy = sy(ST.y);
      const hurt = GT - ST.hurtT < 0.35, down = ST.hp <= 0, bob = run * 7 * Math.abs(Math.sin(ph));
      L.shadow(hx, hy, 34, 10, 0.45);
      const h = 120, w = L.hsz('hero_top', h);
      L.inked(() => L.sprite('hero_top', 0, 0, { m: M.of(M.t(hx, hy - 6 - bob), M.r(down ? -1.4 * ST.faceX : ST.vx * 0.0005), M.s(ST.faceX, 1)), w, h, pivot: [w / 2, h],
        u: { tint: hurt ? [1, 0.3, 0.3, 0.6 * (1 - (GT - ST.hurtT) / 0.35)] : [1, 1, 1, 0] } }), { r: 2.4, col: INK });
      if (!down) { const a = ST.aim, gx = hx + Math.cos(a) * 34, gy = hy - 62 + Math.sin(a) * 18;    // gun (placeholder bar)
        L.solid(gx, gy, 46, 14, [0.18, 0.18, 0.2], a, 0, 7); }
    }]);
    Y.sort((a, b) => a[0] - b[0]).forEach(([, d]) => d());
    SIM.TREES.forEach(([x, y, s], i) => { const h = 360 * s, w = L.hsz('tree_canopy', h), top = y - 150 * s - h * 0.78;
      const under = Math.abs(ST.x - x) < w * 0.42 && ST.y < y + 20 && ST.y > top + h * 0.2;
      L.sprite('tree_canopy', sx(x) - w / 2, sy(top), { w, h, pad: 0.04, u: { alpha: under ? 0.45 : 1, sway: [0.006, 4, L.ph(t, 3.7, i), 1] } }); });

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
    const F = SIM.FIRE_BTN, on = ST.firing;
    L.shadow(F.x, F.y + 10, F.r * 1.05, F.r * 1.05, 0.35);
    L.ring(F.x, F.y, F.r, F.r, on ? [1, 0.75, 0.35] : [1, 1, 1], on ? 0.95 : 0.6, 0.1);
    L.glow(F.x, F.y, F.r * 0.95, on ? [1, 0.45, 0.2] : [0.8, 0.3, 0.2], on ? 0.55 : 0.25, 2);
    L.label('fire', T('fire'), F.x, F.y, { size: 46, al: 0.5, a: on ? 1 : 0.85 });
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
