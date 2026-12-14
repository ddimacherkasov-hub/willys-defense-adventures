// Willy's Defense Adventures — furniture for the walk-in houses (willy.md §13ya), built in code from boxes and cylinders so a piece
// looks right at any angle a house stands at. Every model is laid out in its own frame: u along its back wall (0…W cells),
// v from the back wall out into the room (0…D cells), z up in px (the hero is ~142 px, a wall 200 px, a cell ~1.1 m).
// The plan letter of a piece (house.js) picks its model; cells of the same letter side by side make one piece.
(function (root) {
  'use strict';
  // ---- palette ----
  const WOOD = [0.55, 0.37, 0.22], DARKW = [0.38, 0.24, 0.15], LIGHTW = [0.72, 0.55, 0.36], WHITE = [0.95, 0.94, 0.91], CREAM = [0.92, 0.88, 0.78];
  const STEEL = [0.66, 0.68, 0.7], BLACK = [0.12, 0.12, 0.14], LINEN = [0.95, 0.95, 0.93], STONE = [0.78, 0.77, 0.74], BRASS = [0.86, 0.7, 0.36];
  const M = { paint: 0, wood: 1, fabric: 2, metal: 3, enamel: 4, glass: 5, books: 6, quilt: 7, rug: 8, washer: 9, fire: 10, safe: 11, leaf: 12, water: 13, mirror: 14, brick: 15 };
  // part helpers: B = box [u0,u1,v0,v1,z0,z1], C = cylinder [u,v,r,z0,z1], F = flat decal on top of something at z
  const B = (u0, u1, v0, v1, z0, z1, c, m = M.paint, o = {}) => Object.assign({ b: [u0, u1, v0, v1, z0, z1], c, m }, o);
  const C = (u, v, r, z0, z1, c, m = M.paint, o = {}) => Object.assign({ cy: [u, v, r, z0, z1], c, m }, o);
  const legs = (u0, u1, v0, v1, z, t, c, m = M.wood) => [B(u0, u0 + t, v0, v0 + t, 0, z, c, m), B(u1 - t, u1, v0, v0 + t, 0, z, c, m), B(u0, u0 + t, v1 - t, v1, 0, z, c, m), B(u1 - t, u1, v1 - t, v1, 0, z, c, m)];
  const tint = (c, k) => c.map((v) => Math.min(1, v * k));
  const pick = (L, s) => L[Math.floor(Math.abs(Math.sin(s * 12.9898) * 43758.5453) % 1 * L.length)];

  /* the models: letter → { name, srch (loot.js search type), d (depth against a wall, cells), back ('long': its long side against the
     wall, 'short': a short side, e.g. a bed's head end), kind (what room it makes), parts(W, D, seed) } */
  const FURN = {
    b: { name: 'bed', srch: 'f_bed', back: 'short', kind: 'bed', parts: (W, D, s) => { const q = pick([[0.36, 0.5, 0.72], [0.72, 0.36, 0.34], [0.46, 0.62, 0.42], [0.8, 0.62, 0.36]], s), out = [
      B(0, W, 0, 0.12, 0, 92, WOOD, M.wood), B(0.03, W - 0.03, 0.1, D - 0.06, 8, 26, DARKW, M.wood), B(0.08, W - 0.08, 0.13, D - 0.1, 26, 44, LINEN, M.fabric),
      B(0.05, W - 0.05, D * 0.42, D - 0.07, 26, 48, q, M.quilt), B(0, W, D - 0.08, D, 0, 54, WOOD, M.wood)];
      for (let k = 0; k < Math.max(1, Math.round(W)); k++) { const w = W / Math.max(1, Math.round(W)); out.push(B(k * w + 0.12, (k + 1) * w - 0.12, 0.18, 0.5, 44, 56, WHITE, M.fabric)); }
      return out; } },
    w: { name: 'wardrobe', srch: 'f_cupboard', d: 0.62, kind: 'bed', parts: (W, D) => [B(0, W, 0, D, 4, 168, WOOD, M.wood, { div: [Math.max(2, Math.round(W * 2)), 1] }),
      B(-0.03, W + 0.03, 0, D + 0.04, 168, 176, DARKW, M.wood), B(0.04, W - 0.04, 0.04, D - 0.04, 0, 4, DARKW)] },
    h: { name: 'bookshelf', srch: 'f_shelf', d: 0.45, parts: (W, D) => [B(0, W, 0, D, 0, 160, WOOD, M.wood, { mf: M.books, div: [Math.max(1, Math.round(W * 2)), 5] })] },
    c: { name: 'dresser', srch: 'f_cupboard', d: 0.55, parts: (W, D, s) => [B(0, W, 0, D, 6, 78, LIGHTW, M.wood, { div: [Math.max(1, Math.round(W)), 3] }), B(-0.02, W + 0.02, 0, D + 0.03, 78, 84, WOOD, M.wood),
      C(W * 0.75, D * 0.45, 0.08, 84, 108, pick([[0.4, 0.6, 0.8], [0.8, 0.4, 0.4], [0.9, 0.85, 0.6]], s), M.enamel)] },
    M: { name: 'vanity dresser', srch: 'f_cupboard', d: 0.55, kind: 'bed', parts: (W, D) => [B(0, W, 0, D, 6, 76, WHITE, M.paint, { div: [2, 3] }), B(-0.02, W + 0.02, 0, D + 0.03, 76, 82, CREAM),
      B(W * 0.18, W * 0.82, 0, 0.06, 82, 170, LIGHTW, M.wood, { mf: M.mirror })] },
    m: { name: 'nightstand', srch: 'f_cupboard', d: 0.5, kind: 'bed', parts: (W, D) => [B(0.05, W - 0.05, 0, D, 4, 52, LIGHTW, M.wood, { div: [1, 2] }), B(0.03, W - 0.03, 0, D + 0.02, 52, 56, WOOD, M.wood),
      C(W / 2, D * 0.45, 0.06, 56, 80, BRASS, M.metal), C(W / 2, D * 0.45, 0.16, 80, 102, [0.98, 0.92, 0.75], M.fabric, { glow: 1 })] },
    t: { name: 'table', srch: 'f_table', parts: (W, D) => [...legs(0.15, W - 0.15, 0.15, D - 0.15, 60, 0.1, WOOD), B(0.08, W - 0.08, 0.08, D - 0.08, 60, 67, WOOD, M.wood)] },
    T: { name: 'dining table', srch: 'f_table', kind: 'dining', parts: (W, D, s) => { const out = [...legs(0.2, W - 0.2, 0.2, D - 0.2, 60, 0.11, DARKW), B(0.1, W - 0.1, 0.1, D - 0.1, 60, 68, DARKW, M.wood),
        B(0.35, W - 0.35, D / 2 - 0.16, D / 2 + 0.16, 68, 69, [0.94, 0.9, 0.8], M.fabric)];   // a table runner
      for (let k = 0; k < Math.floor(W); k++) out.push(C(k + 0.5, D * 0.3, 0.1, 68, 71, WHITE, M.enamel), C(k + 0.5, D * 0.7, 0.1, 68, 71, WHITE, M.enamel));   // plates
      out.push(C(W / 2, D / 2, 0.06, 69, 96, [0.85, 0.82, 0.7], M.enamel)); return out; } },
    C: { name: 'coffee table', parts: (W, D) => [...legs(0.15, W - 0.15, 0.2, D - 0.2, 30, 0.08, DARKW), B(0.1, W - 0.1, 0.15, D - 0.15, 30, 36, DARKW, M.wood),
      B(W * 0.3, W * 0.55, D * 0.35, D * 0.6, 36, 40, [0.7, 0.3, 0.25], M.paint)] },
    x: { name: 'chair', back: 'chair', one: 1, parts: (W, D) => { const a = W / 2 - 0.26, b = W / 2 + 0.26; return [...legs(a, b, 0.2, 0.72, 38, 0.06, WOOD), B(a, b, 0.2, 0.72, 38, 44, WOOD, M.wood),
      B(a, a + 0.06, 0.2, 0.26, 44, 96, WOOD, M.wood), B(b - 0.06, b, 0.2, 0.26, 44, 96, WOOD, M.wood), B(a, b, 0.2, 0.25, 72, 92, WOOD, M.wood)]; } },
    a: { name: 'armchair', back: 'long', face: 'vF', parts: (W, D, s) => { const f = pick([[0.36, 0.48, 0.4], [0.6, 0.3, 0.26], [0.5, 0.44, 0.6]], s); return [B(0.08, W - 0.08, 0.1, D - 0.08, 0, 36, f, M.fabric),
      B(0.08, W - 0.08, 0.1, 0.34, 36, 78, f, M.fabric), B(0.08, 0.26, 0.1, D - 0.08, 36, 56, tint(f, 0.92), M.fabric), B(W - 0.26, W - 0.08, 0.1, D - 0.08, 36, 56, tint(f, 0.92), M.fabric),
      B(0.26, W - 0.26, 0.34, D - 0.12, 36, 44, tint(f, 1.1), M.fabric)]; } },
    s: { name: 'sofa', d: 0.85, face: 'vF', parts: (W, D, s) => { const f = pick([[0.62, 0.3, 0.26], [0.34, 0.44, 0.56], [0.48, 0.52, 0.36]], s), n = Math.max(1, Math.round(W)), out = [
      B(0, W, 0, D, 4, 34, f, M.fabric), B(0, W, 0, 0.26, 34, 76, f, M.fabric), B(0, 0.2, 0.26, D, 34, 56, tint(f, 0.9), M.fabric), B(W - 0.2, W, 0.26, D, 34, 56, tint(f, 0.9), M.fabric)];
      const w = (W - 0.4) / n; for (let k = 0; k < n; k++) out.push(B(0.2 + k * w + 0.02, 0.2 + (k + 1) * w - 0.02, 0.26, D - 0.04, 34, 44, tint(f, 1.08), M.fabric));
      out.push(B(0.26, 0.5, 0.26, 0.4, 44, 70, [0.9, 0.82, 0.5], M.fabric)); return out; } },
    v: { name: 'tv', d: 0.5, parts: (W, D) => [B(0, W, 0.02, D, 0, 42, DARKW, M.wood, { div: [2, 1] }), B(W / 2 - 0.08, W / 2 + 0.08, 0.15, 0.3, 42, 50, BLACK, M.metal),
      B(0.12, W - 0.12, 0.18, 0.26, 50, 106, BLACK, M.paint, { mf: M.glass })] },
    F: { name: 'fireplace', d: 0.72, parts: (W, D) => { const BR = [0.6, 0.32, 0.25], b = D - 0.2; return [
      B(-0.1, W + 0.1, b, D, 0, 5, STONE, M.enamel),                                         // the hearth stone in front
      B(0, W, 0, b, 0, 118, BR, M.brick, { mf: M.fire }),                                    // the firebox in brick
      B(-0.07, W + 0.07, 0, b + 0.05, 118, 128, DARKW, M.wood),                              // the mantel shelf
      B(0.14, W - 0.14, 0, b - 0.16, 128, 200, BR, M.brick),                                 // the chimney breast up the wall
      C(W * 0.2, b * 0.55, 0.05, 128, 146, BRASS, M.metal), C(W * 0.8, b * 0.55, 0.05, 128, 146, BRASS, M.metal),   // candlesticks
      B(W * 0.4, W * 0.6, 0.04, 0.16, 128, 150, [0.3, 0.24, 0.2], M.wood)]; } },          // a mantel clock
    p: { name: 'plant', one: 1, parts: (W, D) => [C(W / 2, D / 2, 0.2, 0, 40, [0.72, 0.4, 0.26], M.enamel), C(W / 2, D / 2, 0.36, 40, 96, [0.3, 0.52, 0.26], M.leaf, { ball: 1 })] },
    // the kitchen
    k: { name: 'counter', srch: 'f_cupboard', d: 0.65, kind: 'kitchen', parts: (W, D) => [B(0, W, 0, D - 0.04, 6, 70, CREAM, M.paint, { div: [Math.max(1, Math.round(W * 2)), 1] }),
      B(0, W, 0, D, 70, 76, STONE, M.enamel), B(0, W, 0, 0.04, 76, 108, [0.82, 0.86, 0.84], M.enamel), B(0.02, W - 0.02, 0.02, D - 0.06, 0, 6, BLACK)] },
    i: { name: 'kitchen sink', srch: 'f_cupboard', d: 0.65, kind: 'kitchen', parts: (W, D) => [B(0, W, 0, D - 0.04, 6, 70, CREAM, M.paint, { div: [2, 1] }), B(0, W, 0, D, 70, 76, STONE, M.enamel),
      B(W / 2 - 0.3, W / 2 + 0.3, 0.12, D - 0.12, 75, 76.5, [0.58, 0.62, 0.66], M.metal), C(W / 2, 0.08, 0.04, 76, 100, STEEL, M.metal), B(W / 2 - 0.02, W / 2 + 0.02, 0.08, 0.28, 96, 100, STEEL, M.metal),
      B(0, W, 0, 0.04, 76, 108, [0.82, 0.86, 0.84], M.enamel)] },
    o: { name: 'stove', d: 0.65, kind: 'kitchen', parts: (W, D) => [B(0.02, W - 0.02, 0, D, 0, 72, WHITE, M.enamel, { mf: M.washer, div: [1, 1] }), B(0.02, W - 0.02, 0, D, 72, 74, BLACK, M.metal),
      C(W * 0.3, D * 0.3, 0.11, 74, 75.5, [0.2, 0.2, 0.22], M.metal), C(W * 0.7, D * 0.3, 0.11, 74, 75.5, [0.2, 0.2, 0.22], M.metal), C(W * 0.3, D * 0.7, 0.11, 74, 75.5, [0.2, 0.2, 0.22], M.metal), C(W * 0.7, D * 0.7, 0.11, 74, 75.5, [0.2, 0.2, 0.22], M.metal),
      B(0.02, W - 0.02, 0, 0.1, 74, 96, WHITE, M.enamel), C(W * 0.7, D * 0.3, 0.14, 75.5, 92, [0.6, 0.6, 0.62], M.metal)] },   // a pot on the back burner
    f: { name: 'fridge', srch: 'f_cupboard', d: 0.7, kind: 'kitchen', parts: (W, D) => [B(0.03, W - 0.03, 0, D, 0, 156, WHITE, M.enamel, { div: [1, 2], fr: 1 })] },
    H: { name: 'china cabinet', srch: 'f_cupboard', d: 0.5, kind: 'dining', parts: (W, D) => [B(0, W, 0, D, 4, 70, DARKW, M.wood, { div: [Math.max(2, Math.round(W * 2)), 1] }),
      B(0.04, W - 0.04, 0, D - 0.12, 70, 166, DARKW, M.wood, { mf: M.mirror, div: [Math.max(2, Math.round(W * 2)), 2] }), B(-0.03, W + 0.03, 0, D + 0.03, 166, 174, DARKW, M.wood)] },
    // the bathroom
    u: { name: 'bath', back: 'long', kind: 'bath', parts: (W, D) => [B(0, W, 0, D, 0, 48, WHITE, M.enamel), B(0.12, W - 0.12, 0.12, D - 0.12, 47, 48.5, [0.55, 0.75, 0.86], M.water),
      C(0.22, D / 2, 0.05, 48, 66, STEEL, M.metal)] },
    z: { name: 'shower', back: 'long', kind: 'bath', parts: (W, D) => [B(0, W, 0, D, 0, 8, WHITE, M.enamel), B(0.08, W - 0.08, 0.08, D - 0.08, 8, 9, [0.75, 0.82, 0.86], M.water),
      C(W / 2, 0.1, 0.06, 150, 156, STEEL, M.metal), B(0, 0.04, 0, D, 8, 180, [0.8, 0.9, 0.95], M.glass, { al: 0.35 }), B(0, W, D - 0.04, D, 8, 180, [0.8, 0.9, 0.95], M.glass, { al: 0.35 })] },
    l: { name: 'toilet', d: 0.75, kind: 'bath', parts: (W, D) => [B(W / 2 - 0.22, W / 2 + 0.22, 0, 0.22, 30, 78, WHITE, M.enamel), C(W / 2, 0.42, 0.18, 0, 34, WHITE, M.enamel),
      C(W / 2, 0.42, 0.13, 34, 35, [0.7, 0.78, 0.82], M.water), B(W / 2 - 0.18, W / 2 + 0.18, 0.04, 0.2, 78, 82, WHITE, M.enamel)] },
    n: { name: 'washbasin', srch: 'f_cupboard', d: 0.55, kind: 'bath', parts: (W, D) => [B(0.05, W - 0.05, 0, D, 4, 66, WHITE, M.paint, { div: [2, 1] }), B(0.03, W - 0.03, 0, D + 0.03, 66, 72, WHITE, M.enamel),
      C(W / 2, D * 0.55, 0.16, 71, 72.5, [0.72, 0.8, 0.84], M.water), C(W / 2, 0.08, 0.03, 72, 90, STEEL, M.metal), B(W * 0.2, W * 0.8, 0, 0.04, 100, 170, [0.8, 0.86, 0.9], M.paint, { mf: M.mirror })] },
    j: { name: 'washing machine', d: 0.65, kind: 'bath', parts: (W, D) => [B(0.05, W - 0.05, 0, D, 0, 82, WHITE, M.enamel, { mf: M.washer })] },
    // the garage, the attic
    e: { name: 'workbench', srch: 'f_bench', d: 0.62, kind: 'garage', parts: (W, D) => [...legs(0.05, W - 0.05, 0.05, D - 0.05, 72, 0.1, DARKW), B(0.05, W - 0.05, 0.05, D - 0.05, 18, 22, DARKW, M.wood),
      B(0, W, 0, D, 72, 80, LIGHTW, M.wood), B(0, W, 0, 0.05, 80, 150, [0.6, 0.48, 0.3], M.wood), B(W * 0.7, W * 0.85, D * 0.5, D * 0.8, 80, 94, [0.3, 0.42, 0.6], M.metal)] },
    q: { name: 'crates', srch: 'f_shelf', kind: 'garage', parts: (W, D) => [B(0.06, W * 0.62, 0.06, D * 0.62, 0, 46, LIGHTW, M.wood), B(W * 0.4, W - 0.06, D * 0.38, D - 0.06, 0, 46, LIGHTW, M.wood),
      B(0.12, W * 0.56, 0.12, D * 0.56, 46, 88, [0.68, 0.52, 0.34], M.wood)] },
    g: { name: 'barrel', one: 1, parts: (W, D) => [C(W / 2, D / 2, 0.3, 0, 82, [0.34, 0.46, 0.6], M.metal, { band: 3 })] },
    y: { name: 'tyres', kind: 'garage', parts: (W, D) => [0, 1, 2].map((k) => C(W / 2, D / 2, 0.34, k * 20, k * 20 + 19, [0.16, 0.16, 0.17], M.paint, { hole: 0.5 })) },
    S: { name: 'safe', d: 0.7, safe: 1, parts: (W, D) => [B(0.08, W - 0.08, 0, D, 0, 96, [0.36, 0.38, 0.42], M.metal, { mf: M.safe }), B(0.04, W - 0.04, 0, D + 0.02, 96, 100, [0.28, 0.3, 0.33], M.metal)] },
    // flat on the floor
    r: { name: 'rug', flat: 1, parts: (W, D, s) => [B(0.05, W - 0.05, 0.05, D - 0.05, 0, 1.2, pick([[0.62, 0.26, 0.22], [0.3, 0.42, 0.58], [0.56, 0.5, 0.3]], s), M.rug)] } };
  // a room's kind from what stands in it (first match wins)
  const ROOMK = [['bath', 'ulnzj'], ['kitchen', 'kofi'], ['dining', 'TH'], ['garage', 'eqy'], ['bed', 'bwmM']];

  // ===================== render (browser) =====================
  const FS = { hfu: `uniform vec3 u_col; uniform float u_a; uniform float u_mat; uniform float u_shade; uniform vec2 u_sz; uniform vec2 u_div; uniform float u_ell; uniform float u_seed;
uniform float u_cyl; uniform float u_band; uniform float u_hole; uniform float u_glow; uniform float u_top; uniform float u_tm;
void main(){ vec2 uv = v_uv, p = uv * u_sz; float d2 = length(uv - 0.5);
  if (u_ell > 0.5 && d2 > 0.5) discard; if (u_hole > 0.0 && d2 < 0.5 * u_hole) discard;
  vec3 c = u_col; float m = u_mat;
  if (m < 0.5) c *= 0.95 + 0.06 * vnoise(p * 0.06 + u_seed);
  else if (m < 1.5) { vec2 g = u_sz.x >= u_sz.y ? p : p.yx; c *= 0.84 + 0.12 * vnoise(vec2(g.x * 0.015, g.y * 0.5) + u_seed) + 0.08 * fbm(vec2(g.x * 0.004, g.y * 0.12) + u_seed); }
  else if (m < 2.5) c *= (0.92 + 0.06 * hash(floor(p * 0.9))) * (0.94 + 0.08 * fbm(p * 0.04 + u_seed));
  else if (m < 3.5) { c *= 0.86 + 0.1 * hash(vec2(floor(p.x * 0.7), 1.0)) * 0.4 + 0.16 * (1.0 - uv.y); }
  else if (m < 4.5) { c *= 0.9 + 0.12 * (1.0 - uv.y); c += 0.08 * smoothstep(0.08, 0.0, abs(uv.x - 0.25 - uv.y * 0.2)); }
  else if (m < 5.5) { c = mix(vec3(0.16, 0.2, 0.26), vec3(0.05, 0.06, 0.08), uv.y) + 0.12 * smoothstep(0.06, 0.0, abs(uv.x - uv.y * 0.5 - 0.2)); }
  else if (m < 6.5) { float rows = max(1.0, u_div.y), r = floor(uv.y * rows), fy = fract(uv.y * rows); float bx = p.x / 7.0, id = floor(bx + hash(vec2(r, 2.0)) * 3.0);
    vec3 bc = vec3(0.5) + 0.4 * cos(6.28 * (hash(vec2(id, r)) + vec3(0.0, 0.33, 0.67))); float bh = 0.55 + 0.35 * hash(vec2(id, r + 9.0));
    c = fy > 0.16 && fy < 0.16 + bh * 0.8 && hash(vec2(id, r + 4.0)) > 0.12 ? bc * (0.75 + 0.2 * step(0.5, fract(bx))) : (fy <= 0.16 ? u_col * 0.8 : u_col * 0.35); }
  else if (m < 7.5) { vec2 q = floor(p / 14.0); vec3 pc = vec3(0.6) + 0.35 * cos(6.28 * (hash(q + u_seed) * 0.4 + vec3(0.0, 0.33, 0.67))); c = mix(u_col, pc, 0.45) * (0.9 + 0.08 * hash(floor(p)));
    vec2 f = fract(p / 14.0); c *= mix(0.82, 1.0, smoothstep(0.0, 0.08, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)))); }
  else if (m < 8.5) { vec2 e = min(uv, 1.0 - uv) * u_sz; float b = min(e.x, e.y); vec3 c2 = vec3(0.92, 0.84, 0.62);
    c = b < 6.0 ? c2 * 0.9 : b < 14.0 ? u_col * 0.7 : u_col; vec2 q = abs(uv - 0.5) * u_sz / 22.0; float dm = fract(q.x + q.y); if (b > 18.0 && dm < 0.18) c = c2; if (b > 18.0 && length((uv - 0.5) * u_sz) < 16.0) c = c2 * 0.85;
    c *= 0.92 + 0.08 * hash(floor(p * 1.3)); }
  else if (m < 9.5) { c *= 0.92 + 0.1 * (1.0 - uv.y); vec2 q = (uv - vec2(0.5, 0.45)) * u_sz; float r = min(u_sz.x, u_sz.y) * 0.3;
    if (u_div.x > 0.5) { if (uv.y > 0.2 && uv.y < 0.75 && uv.x > 0.12 && uv.x < 0.88) { c = mix(vec3(0.12, 0.12, 0.14), vec3(0.3, 0.3, 0.33), uv.y); if (uv.y > 0.68) c = vec3(0.8); } if (uv.y > 0.84) c *= 0.6 + 0.4 * step(0.08, fract(uv.x * 5.0)); }
    else { float l = length(q); if (l < r) c = mix(vec3(0.3, 0.4, 0.5), vec3(0.12, 0.16, 0.22), l / r) + 0.15 * smoothstep(0.2 * r, 0.0, abs(q.x + q.y * 0.6 + r * 0.3)); else if (l < r * 1.2) c = vec3(0.72); if (uv.y > 0.86 && uv.x < 0.4) c = vec3(0.55); } }
  else if (m < 10.5 || m > 14.5) {   // brick (15), and a fireplace front (10): brick with an arched firebox, logs and live flames
    float rh = 9.0, r = floor(p.y / rh), bx = (p.x + mod(r, 2.0) * 9.0) / 18.0; vec2 f = vec2(fract(bx), fract(p.y / rh));
    c = u_col * (0.8 + 0.25 * hash(vec2(floor(bx), r))); c = mix(vec3(0.7, 0.65, 0.58), c, smoothstep(0.03, 0.09, min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y))));
    if (m < 10.5) { vec2 q = vec2((uv.x - 0.5) * u_sz.x, (1.0 - uv.y) * u_sz.y);   // q.y up from the floor
      float w = u_sz.x * 0.3, h = u_sz.y * 0.42, ar = length(vec2(q.x, max(0.0, q.y - h)));
      if (ar < w + 5.0 && q.y < h + w + 5.0 && abs(q.x) < w + 5.0) c = vec3(0.55, 0.5, 0.46) * (0.9 + 0.1 * hash(floor(p * 0.4)));   // a stone surround
      if (ar < w && abs(q.x) < w) { float dep = q.y / (h + w);
        c = mix(vec3(0.09, 0.06, 0.05), vec3(0.03, 0.02, 0.02), dep);   // the sooty back of the firebox
        float lg = step(abs(q.y - 7.0), 4.0) * step(abs(q.x), w * 0.75) + step(abs(q.y - 13.0), 3.5) * step(abs(q.x + 3.0), w * 0.5);
        float n = vnoise(vec2(q.x * 0.09, q.y * 0.07 - u_tm * 2.6)) * 0.7 + 0.3 * vnoise(vec2(q.x * 0.2 + 7.0, q.y * 0.15 - u_tm * 4.1));
        float fl = smoothstep(0.0, 1.0, (1.0 - q.y / (h * 1.25 + 14.0 * n)) * smoothstep(w * 0.85, w * 0.15, abs(q.x)) * 1.4 + n * 0.3 - 0.35);
        c = mix(c, mix(vec3(0.85, 0.22, 0.05), vec3(1.0, 0.85, 0.4), fl * fl), clamp(fl, 0.0, 1.0));
        if (lg > 0.5) c = mix(vec3(0.32, 0.18, 0.1), vec3(1.0, 0.45, 0.1), 0.25 * step(0.6, hash(floor(q * 0.5))));
        c += vec3(1.0, 0.5, 0.15) * 0.25 * smoothstep(12.0, 0.0, q.y); } } }
  else if (m < 11.5) { c *= 0.88 + 0.12 * (1.0 - uv.y); vec2 q = (uv - vec2(0.42, 0.55)) * u_sz; float l = length(q), r = min(u_sz.x, u_sz.y) * 0.16;
    if (l < r) c = mix(vec3(0.85, 0.8, 0.6), vec3(0.5, 0.45, 0.3), l / r) * (0.85 + 0.15 * step(0.5, fract(atan(q.y, q.x) * 3.0))); if (l < r * 0.25) c = vec3(0.2);
    if (abs(uv.x - 0.78) < 0.025 && abs(uv.y - 0.55) < 0.14) c = vec3(0.78, 0.76, 0.72); vec2 e = min(uv, 1.0 - uv) * u_sz; if (min(e.x, e.y) < 5.0 && min(e.x, e.y) > 3.0) c *= 0.6; }
  else if (m < 12.5) { vec2 q = (uv - 0.5) * 2.0; float n = fbm(uv * 6.0 + u_seed); c *= 0.7 + 0.5 * n; c *= 1.0 - 0.35 * smoothstep(0.2, 1.0, q.y); if (n > 0.62) c = mix(c, vec3(0.5, 0.75, 0.35), 0.5); }
  else if (m < 13.5) { c *= 0.86 + 0.14 * (1.0 - uv.y); c += 0.15 * smoothstep(0.05, 0.0, abs(uv.x - uv.y * 0.6 - 0.25)); }
  else { c = mix(vec3(0.75, 0.84, 0.88), vec3(0.42, 0.52, 0.6), uv.y) + 0.18 * smoothstep(0.07, 0.0, abs(uv.x - uv.y * 0.7 - 0.15)); vec2 e = min(uv, 1.0 - uv) * u_sz; if (min(e.x, e.y) < 4.0) c = u_col; }
  // cupboard doors and drawers: panels with a bevel and a knob (fr: fridge handles)
  if (u_div.x > 0.5 && m != 9.0 && m != 6.0) { vec2 g = uv * u_div, f = fract(g), id = floor(g), cs = u_sz / u_div; float e = min(min(f.x, 1.0 - f.x) * cs.x, min(f.y, 1.0 - f.y) * cs.y);
    c *= e < 1.6 ? 0.58 : e < 4.0 ? 1.07 : 1.0;
    vec2 kp = u_div.y > 1.5 && u_div.x < 2.5 && cs.x > cs.y * 1.2 ? vec2(0.5, 0.75) : vec2(mod(id.x, 2.0) < 0.5 ? 0.86 : 0.14, 0.62);
    if (u_glow > 0.5) kp = vec2(0.12, id.y > 0.5 ? 0.15 : 0.85);
    vec2 kd = (f - kp) * cs; if (u_glow > 0.5 ? (abs(kd.x) < 1.8 && abs(kd.y) < cs.y * 0.25) : length(kd) < 2.6) c = vec3(0.86, 0.74, 0.44); }
  if (u_band > 0.5) { float b = fract(uv.y * u_band); c *= b < 0.1 ? 0.55 : 1.0; }
  if (u_cyl > 0.5) c *= 0.62 + 0.5 * sqrt(max(0.0, sin(3.1416 * uv.x))) - 0.12 * uv.x;
  if (u_ell > 0.5 && u_top < 0.5) c *= 0.9;
  vec2 e = min(uv, 1.0 - uv) * u_sz; if (u_ell < 0.5) c *= mix(0.55, 1.0, smoothstep(0.4, 1.6, min(e.x, e.y)));   // an inked outline, as the rest of the game
  else c *= mix(0.55, 1.0, smoothstep(0.5, 0.47, d2) * (u_hole > 0.0 ? smoothstep(0.5 * u_hole, 0.5 * u_hole + 0.03, d2) : 1.0));
  c *= u_shade; if (u_glow > 0.5 && u_div.x < 0.5) c = c * 1.2 + vec3(0.12, 0.1, 0.02);
  o = vec4(c * u_a, u_a); }` };

  /* draw one piece. X: { prog(name, fs), draw(P, U, O, a, b), S2(p, q, z) → screen, vp, vq (faces the camera sees), sc (screen px per plan
     cell, x), al } ; piece: { p0, p1, q0, q1, bk ('q-' | 'q+' | 'p-' | 'p+': its back wall), D (model), seed }, z = floor height */
  // how tall a piece stands (px), for the cutaway
  const height = (pc) => Math.max(0, ...pc.D.parts(1.5, 1, pc.seed || 0).map((pt) => pt.b ? pt.b[5] : pt.cy[4]));
  function draw(X, pc, z) { const D = pc.D, P = X.prog('hfu', FS.hfu), bk = pc.bk || 'q-', al = X.al ?? 1;
    const W = bk[0] === 'q' ? pc.p1 - pc.p0 : pc.q1 - pc.q0, Dp = bk[0] === 'q' ? pc.q1 - pc.q0 : pc.p1 - pc.p0;
    // local (u, v) → plan (p, q): a rotation of the frame, so the back is always v = 0
    const L2P = (u, v) => bk === 'q-' ? [pc.p0 + u, pc.q0 + v] : bk === 'q+' ? [pc.p1 - u, pc.q1 - v] : bk === 'p-' ? [pc.p0 + v, pc.q1 - u] : [pc.p1 - v, pc.q0 + u];
    const front = { 'q-': 'q+', 'q+': 'q-', 'p-': 'p+', 'p+': 'p-' }[bk];
    const parts = D.parts(W, Dp, pc.seed || 0).map((pt, k) => { if (pt.b) { const [u0, u1, v0, v1, z0, z1] = pt.b, a = L2P(u0, v0), b = L2P(u1, v1);
        return Object.assign({ k, r: { p0: Math.min(a[0], b[0]), p1: Math.max(a[0], b[0]), q0: Math.min(a[1], b[1]), q1: Math.max(a[1], b[1]) }, z0: z + z0, z1: z + z1 }, pt); }
      const [u, v, r, z0, z1] = pt.cy, [cp, cq] = L2P(u, v); return Object.assign({ k, cp, cq, rr: r, r: { p0: cp - r, p1: cp + r, q0: cq - r, q1: cq + r }, z0: z + z0, z1: z + z1 }, pt); });
    // painter's order: below before above, then along each axis away from the camera first
    const before = (a, b) => { if (a.z1 <= b.z0 + 0.01) return true; if (b.z1 <= a.z0 + 0.01) return false;
      if (X.vp && (X.vp > 0 ? a.r.p1 <= b.r.p0 + 1e-3 : a.r.p0 >= b.r.p1 - 1e-3)) return true; if (X.vp && (X.vp > 0 ? b.r.p1 <= a.r.p0 + 1e-3 : b.r.p0 >= a.r.p1 - 1e-3)) return false;
      if (X.vq && (X.vq > 0 ? a.r.q1 <= b.r.q0 + 1e-3 : a.r.q0 >= b.r.q1 - 1e-3)) return true; if (X.vq && (X.vq > 0 ? b.r.q1 <= a.r.q0 + 1e-3 : b.r.q0 >= a.r.q1 - 1e-3)) return false;
      return a.z0 < b.z0 || (a.z0 === b.z0 && a.k < b.k); };
    const left = parts.slice(), order = []; while (left.length) { let bi = 0; for (let i = 0; i < left.length; i++) { let ok = true; for (let j = 0; j < left.length; j++) if (j !== i && before(left[j], left[i]) && !before(left[i], left[j])) { ok = false; break; } if (ok) { bi = i; break; } } order.push(left.splice(bi, 1)[0]); }
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]);
    const U0 = { u_div: [0, 0], u_ell: 0, u_cyl: 0, u_band: 0, u_hole: 0, u_glow: 0, u_top: 0, u_tm: X.t || 0, u_seed: (pc.seed || 0) % 17 };
    for (const pt of order) { const a = al * (pt.al ?? 1), sd = (pt.k * 3.7 + (pc.seed || 0)) % 23;
      if (pt.b) { const { p0, p1, q0, q1 } = pt.r, h = pt.z1 - pt.z0;
        // the side faces the camera sees, each lit by where it faces (light from the upper left)
        const faces = []; if (X.vq) faces.push(['q' + (X.vq > 0 ? '+' : '-'), X.vq > 0 ? q1 : q0]); if (X.vp) faces.push(['p' + (X.vp > 0 ? '+' : '-'), X.vp > 0 ? p1 : p0]);
        for (const [nm, c] of faces) { let A = nm[0] === 'q' ? [p0, c] : [c, q0], Bp = nm[0] === 'q' ? [p1, c] : [c, q1]; let Os = X.S2(A[0], A[1], pt.z0), Bs = X.S2(Bp[0], Bp[1], pt.z0);
          if (Bs[0] < Os[0]) { [Os, Bs] = [Bs, Os]; } const dx = Bs[0] - Os[0], dy = Bs[1] - Os[1], isF = nm === front;
          const sh = 0.84 + 0.14 * dy / (len([dx, dy]) || 1);
          X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: isF && pt.mf != null ? pt.mf : pt.m, u_shade: Math.max(0.62, Math.min(0.98, sh)), u_sz: [len([dx, dy]), h],
            u_div: isF && pt.div ? pt.div : [0, 0], u_glow: isF && pt.fr ? 1 : 0, u_seed: sd }), [Os[0], Os[1] - h], [dx, dy], [0, h]); }
        const O = X.S2(p0, q0, pt.z1), A1 = X.S2(p1, q0, pt.z1), B1 = X.S2(p0, q1, pt.z1), tm = pt.m === M.rug || pt.m === M.quilt || pt.m === M.water ? pt.m : pt.m === M.books ? M.wood : pt.m;
        X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: tm, u_shade: 1.04, u_sz: [len(sub(A1, O)) + 1, len(sub(B1, O)) + 1], u_top: 1, u_seed: sd, u_glow: 0 }), O, sub(A1, O), sub(B1, O)); continue; }
      // a cylinder: a circle on the ground is an upright ellipse on screen at any angle
      const c0 = X.S2(pt.cp, pt.cq, pt.z0), c1 = X.S2(pt.cp, pt.cq, pt.z1), rx = pt.rr * X.sc, ry = rx / 2, h = pt.z1 - pt.z0, hole = pt.hole || 0;
      if (pt.ball) { X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: pt.m, u_shade: 1, u_sz: [rx * 2, h + ry], u_ell: 1, u_top: 1, u_seed: sd }), [c1[0] - rx, c1[1] - ry * 1.2], [rx * 2, 0], [0, h + ry * 1.6]); continue; }
      X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: pt.m, u_shade: 0.72, u_sz: [rx * 2, ry * 2], u_ell: 1, u_seed: sd }), [c0[0] - rx, c0[1] - ry], [rx * 2, 0], [0, ry * 2]);
      if (h > 1.5) X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: pt.m, u_shade: 1, u_sz: [rx * 2, h], u_cyl: 1, u_band: pt.band || 0, u_seed: sd }), [c1[0] - rx, c1[1]], [rx * 2, 0], [0, h]);
      X.draw(P, Object.assign({}, U0, { u_col: pt.c, u_a: a, u_mat: pt.m === M.metal && !pt.band ? M.metal : pt.m, u_shade: 1.06, u_sz: [rx * 2, ry * 2], u_ell: 1, u_top: 1, u_hole: hole, u_glow: pt.glow || 0, u_seed: sd }), [c1[0] - rx, c1[1] - ry], [rx * 2, 0], [0, ry * 2]);
      if (pt.glow && X.glow) X.glow(c1[0], c1[1], 60, [1, 0.85, 0.5], 0.3, 2); } }

  const FURNI = { FURN, ROOMK, M, draw, height, FS };
  root.FURNI = FURNI; if (typeof module !== 'undefined') module.exports = FURNI;
})(typeof window !== 'undefined' ? window : globalThis);
