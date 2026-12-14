// live/house.js — houses built from a plan of cells (willy.md §13y): thin walls on a grid, doors, windows, rooms, furniture,
// a roof that fades away when the hero walks in and walls in front of the hero that drop low (as in The Sims).
// Sim part (node and browser): compile(), attach(V), at(), blocked(), via(). Render part (browser): floors(), band().
//
// A plan is rows of characters, one cell = C world px. The wall runs along the middle of its cells (T px thick), so a door cell
// between two wall cells leaves a doorway of 2C − T px.
//   ' ' outside   '#' wall   'W' window (a wall you see through)   'D' door (a leaf that swings open)   'O' open doorway
//   '.' floor     letters: furniture (FURN below); the same letter in touching cells is one piece (a bed of 2×2 cells)
(function (root) {
  const C = 64, T = 22, WH = 210, LOW = 34, RH = 150;   // cell, wall thickness, wall height, cut-away height, roof height (px)
  // furniture: letter → kind, height (px), search type (loot.js), wall = stands against a wall
  const FURN = {
    b: { k: 'bed', h: 44, srch: 'f_bed' }, t: { k: 'table', h: 60, srch: 'f_table' }, c: { k: 'cupboard', h: 150, srch: 'f_cupboard' },
    h: { k: 'shelf', h: 165, srch: 'f_shelf' }, k: { k: 'counter', h: 76, srch: 'f_cupboard' }, f: { k: 'fridge', h: 175, srch: 'f_cupboard' },
    o: { k: 'stove', h: 78 }, s: { k: 'sofa', h: 66 }, v: { k: 'tv', h: 100 }, w: { k: 'wardrobe', h: 180, srch: 'f_cupboard' },
    u: { k: 'bath', h: 48 }, l: { k: 'toilet', h: 58 }, n: { k: 'sink', h: 80 }, r: { k: 'rug', h: 0, flat: 1 }, x: { k: 'chair', h: 70 },
    e: { k: 'bench', h: 84, srch: 'f_bench' }, S: { k: 'safe', h: 96, safe: 1 } };
  const ROOMK = [['bath', 'uln'], ['kitchen', 'kof'], ['garage', 'e'], ['bed', 'bw']];   // a room's kind from what stands in it
  const isWall = (ch) => ch === '#' || ch === 'W', isGap = (ch) => ch === 'D' || ch === 'O';

  function compile(plan, ox, oy, o = {}) {
    const rows = plan.map((r) => r.replace(/\s+$/, '')), NJ = rows.length, NI = Math.max(...rows.map((r) => r.length));
    const at = (i, j) => (j < 0 || j >= NJ || i < 0 || i >= NI) ? ' ' : (rows[j][i] || ' ');
    const cx = (i) => ox + (i + 0.5) * C, cy = (j) => oy + (j + 0.5) * C;
    const Hs = { id: o.id || 'house', ox, oy, NI, NJ, C, at, cx, cy, ext: o.ext || 'siding', tint: o.tint || [0.62, 0.7, 0.74], roof: o.roof || [0.42, 0.24, 0.2],
      runs: [], segs: [], doors: [], furn: [], rooms: [], room: [], solids: [] };
    // ---- wall runs: chains of wall cells, horizontal and vertical ----
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      if (isWall(at(i, j)) && isWall(at(i + 1, j)) && !isWall(at(i - 1, j))) { let k = i; while (isWall(at(k + 1, j))) k++; Hs.runs.push({ o: 'h', i0: i, i1: k, j }); }
      if (isWall(at(i, j)) && isWall(at(i, j + 1)) && !isWall(at(i, j - 1))) { let k = j; while (isWall(at(i, k + 1))) k++; Hs.runs.push({ o: 'v', i, j0: j, j1: k }); } }
    for (const r of Hs.runs) {   // the segment that blocks (sight, bullets, paths): the centre line, T/2 past each end
      if (r.o === 'h') { r.a = [cx(r.i0) - T / 2, cy(r.j)]; r.b = [cx(r.i1) + T / 2, cy(r.j)]; Hs.solids.push({ rect: 1, x0: r.a[0], x1: r.b[0], y0: r.a[1] - T / 2, y1: r.a[1] + T / 2, house: 1 }); }
      else { r.a = [cx(r.i), cy(r.j0) - T / 2]; r.b = [cx(r.i), cy(r.j1) + T / 2]; Hs.solids.push({ rect: 1, x0: r.a[0] - T / 2, x1: r.a[0] + T / 2, y0: r.a[1], y1: r.b[1], house: 1 }); }
      Hs.segs.push([r.a, r.b]); }
    // ---- rooms: floor cells joined by flood fill (walls, doors and the outside split them) ----
    const R = Hs.room; for (let j = 0; j < NJ; j++) R.push(new Array(NI).fill(-1));
    const floorCh = (ch) => ch !== ' ' && !isWall(ch) && !isGap(ch);
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { if (R[j][i] >= 0 || !floorCh(at(i, j))) continue;
      const id = Hs.rooms.length, q = [[i, j]], cells = []; R[j][i] = id;
      while (q.length) { const [a, b] = q.pop(); cells.push([a, b]); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const na = a + da, nb = b + db;
        if (R[nb] && R[nb][na] === -1 && floorCh(at(na, nb))) { R[nb][na] = id; q.push([na, nb]); } } }
      const chars = cells.map(([a, b]) => at(a, b)).join(''), kind = (ROOMK.find(([, s]) => [...s].some((c) => chars.includes(c))) || ['living'])[0];
      Hs.rooms.push({ id, cells, kind, i0: Math.min(...cells.map((c) => c[0])), i1: Math.max(...cells.map((c) => c[0])), j0: Math.min(...cells.map((c) => c[1])), j1: Math.max(...cells.map((c) => c[1])) }); }
    // ---- doors and open doorways ----
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const ch = at(i, j); if (!isGap(ch)) continue;
      const hz = isWall(at(i - 1, j)) || isGap(at(i - 1, j)) || isWall(at(i + 1, j)), x = cx(i), y = cy(j);
      if (ch === 'O' && (isGap(at(i - 1, j)) || isGap(at(i, j - 1)))) continue;   // a wide doorway: one entry
      Hs.doors.push({ i, j, o: hz ? 'h' : 'v', x, y, leaf: ch === 'D', a0: hz ? [x - C + T / 2, y] : [x, y - C + T / 2], a1: hz ? [x + C - T / 2, y] : [x, y + C - T / 2], open: 0 }); }
    // ---- furniture: the same letter in touching cells is one piece ----
    const seen = R.map((r) => r.map(() => 0));
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const ch = at(i, j), F = FURN[ch]; if (!F || seen[j][i]) continue;
      const q = [[i, j]], cells = []; seen[j][i] = 1;
      while (q.length) { const [a, b] = q.pop(); cells.push([a, b]); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const na = a + da, nb = b + db;
        if (seen[nb] && !seen[nb][na] && at(na, nb) === ch) { seen[nb][na] = 1; q.push([na, nb]); } } }
      const i0 = Math.min(...cells.map((c) => c[0])), i1 = Math.max(...cells.map((c) => c[0])), j0 = Math.min(...cells.map((c) => c[1])), j1 = Math.max(...cells.map((c) => c[1]));
      // snug against the walls it touches: a wall's face is T/2 from the cell centre line
      const wl = isWall(at(i0 - 1, j0)), wr = isWall(at(i1 + 1, j0)), wt = isWall(at(i0, j0 - 1)), wb = isWall(at(i0, j1 + 1));
      const x0 = wl ? cx(i0 - 1) + T / 2 + 2 : ox + i0 * C + 8, x1 = wr ? cx(i1 + 1) - T / 2 - 2 : ox + (i1 + 1) * C - 8;
      const y0 = wt ? cy(j0 - 1) + T / 2 + 2 : oy + j0 * C + 8, y1 = wb ? cy(j1 + 1) - T / 2 - 2 : oy + (j1 + 1) * C - 8;
      const p = { ch, k: F.k, h: F.h, x0, x1, y0, y1, room: R[j0][i0], srch: F.srch, safe: F.safe, flat: F.flat, seed: Hs.furn.length * 7.3 + ox * 0.01 };
      Hs.furn.push(p); if (!F.flat) Hs.solids.push({ rect: 1, x0, x1, y0: y0 + (F.h > 100 ? 0 : 4), y1, house: 1, furn: 1 }); }
    // the outline: the outer wall lines
    const xs = Hs.segs.flatMap(([a, b]) => [a[0], b[0]]), ys = Hs.segs.flatMap(([a, b]) => [a[1], b[1]]);
    Hs.X0 = Math.min(...xs); Hs.X1 = Math.max(...xs); Hs.Y0 = Math.min(...ys); Hs.Y1 = Math.max(...ys);
    return Hs; }

  // ---- sim: hook a level's houses in (solids, searchable furniture as containers, the path graph) ----
  function attach(V) { if (!V.HOUSES || V.HSEGS) return V; V.HSEGS = []; V.HFURN = []; V.HRECTS = [];
    V.HOUSES.forEach((Hs, hi) => { for (const s of Hs.solids) { V.SOLIDS.push(s); if (!s.furn) V.HRECTS.push(s); } for (const s of Hs.segs) V.HSEGS.push(s);
      for (const p of Hs.furn) { if (!p.flat) V.HFURN.push(p); if (p.srch) { p.ci = V.CONT.length; V.CONT.push([p.srch, (p.x0 + p.x1) / 2, p.y1 + 2, 0, { house: hi }]); } } });
    // path nodes: both sides of every doorway, and round every house's corners
    const N = []; V.HOUSES.forEach((Hs) => { for (const d of Hs.doors) { const k = C * 1.05; if (d.o === 'h') N.push([d.x, d.y - k], [d.x, d.y + k]); else N.push([d.x - k, d.y], [d.x + k, d.y]); }
      const m = 70; N.push([Hs.X0 - m, Hs.Y0 - m], [Hs.X1 + m, Hs.Y0 - m], [Hs.X0 - m, Hs.Y1 + m], [Hs.X1 + m, Hs.Y1 + m]); });
    const n = N.length, D = [], NX = []; for (let i = 0; i < n; i++) { D.push(new Array(n).fill(1e9)); NX.push(new Array(n).fill(-1)); D[i][i] = 0; NX[i][i] = i; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (clear(V, N[i][0], N[i][1], N[j][0], N[j][1])) { const d = Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1]); D[i][j] = D[j][i] = d; NX[i][j] = j; NX[j][i] = i; }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { if (D[i][k] >= 1e9) continue; for (let j = 0; j < n; j++) { const d = D[i][k] + D[k][j]; if (d < D[i][j]) { D[i][j] = d; NX[i][j] = NX[i][k]; } } }
    V.HNAV = { N, D, NX, cache: new Map() }; return V; }
  const segX = (ax, ay, bx, by, cx, cy, dx, dy) => { const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false;
    const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
  const rectX = (p, x1, y1, x2, y2, m) => { let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;   // Liang–Barsky: does the segment touch the rect (+ m)?
    const my = m * 0.7;   // the collision squashes y (sim.js collide: ry = r × 0.7)
    for (const [pp, q] of [[-dx, x1 - (p.x0 - m)], [dx, (p.x1 + m) - x1], [-dy, y1 - (p.y0 - my)], [dy, (p.y1 + my) - y1]]) {
      if (!pp) { if (q < 0) return false; continue; } const r = q / pp; if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } return true; };
  // a wall between two ground points (sight, hits, bullets)
  const blocked = (V, x1, y1, x2, y2) => { const S = V.HSEGS; if (!S) return false; for (const [a, b] of S) if (segX(a[0], a[1], b[0], b[1], x1, y1, x2, y2)) return true; return false; };
  // a walker can go straight: no wall, no furniture in the way (with a margin)
  // a walker fits through: no wall within m px of the line (door jambs!), no furniture within 22 px for the graph's own edges
  const pass = (V, x1, y1, x2, y2, m = 22) => !V.HRECTS.some((p) => rectX(p, x1, y1, x2, y2, m));
  const clear = (V, x1, y1, x2, y2) => pass(V, x1, y1, x2, y2, 26) && !V.HFURN.some((p) => rectX(p, x1, y1, x2, y2, 22));
  /* where a walker at x,y heads for, to reach gx,gy: straight, or the next node on the shortest way through the doors */
  function via(V, x, y, gx, gy) { const G = V.HNAV; if (!G || pass(V, x, y, gx, gy)) return null;
    const { N, D, NX } = G, n = N.length, key = (x >> 5) + ',' + (y >> 5) + ',' + (gx >> 6) + ',' + (gy >> 6);
    let pair = G.cache.get(key);   // the best (first node, last node) pair, cached per 32 px of start and 64 px of goal
    if (!pair) { const from = [], to = [];
      for (let i = 0; i < n; i++) { if (Math.hypot(N[i][0] - x, N[i][1] - y) < 1800 && pass(V, x, y, N[i][0], N[i][1])) from.push(i); if (Math.hypot(N[i][0] - gx, N[i][1] - gy) < 1800 && pass(V, gx, gy, N[i][0], N[i][1])) to.push(i); }
      let best = 1e9; pair = [-1, -1]; for (const i of from) for (const j of to) { const d = Math.hypot(N[i][0] - x, N[i][1] - y) + D[i][j] + Math.hypot(N[j][0] - gx, N[j][1] - gy); if (d < best) { best = d; pair = [i, j]; } }
      if (G.cache.size > 4000) G.cache.clear(); G.cache.set(key, pair); }
    const [bi, bj] = pair; if (bi < 0) return null;
    if (Math.hypot(N[bi][0] - x, N[bi][1] - y) > 36) return N[bi];   // on the way to the first node
    const nx = bi === bj ? [gx, gy] : N[NX[bi][bj]]; return pass(V, x, y, nx[0], nx[1]) ? nx : N[bi]; }   // there: on to the next one
  // which house (and room) a ground point is in: { h, room } (room −1: on a wall or doorway cell), or null
  function at(V, x, y) { if (!V.HOUSES) return null; for (let h = 0; h < V.HOUSES.length; h++) { const Hs = V.HOUSES[h];
      if (x < Hs.X0 || x > Hs.X1 || y < Hs.Y0 || y > Hs.Y1) continue; const i = Math.floor((x - Hs.ox) / C), j = Math.floor((y - Hs.oy) / C), ch = Hs.at(i, j);
      if (ch === ' ') continue; return { h, room: Hs.room[j] ? Hs.room[j][i] : -1 }; } return null; }

  // ---- a lab location to try houses out (not on the map): ?lab in the page URL, or HOUSE_LAB = 1 in node ----
  const PLANS = {
    ranch: [
      '######################',
      '#ww...#bb...#kkkkof..#',
      '#.....#bb...#........#',
      '#bb...#.....#....tt..#',
      '#bb..h#....h#....tt..#',
      '###D#####D####OO######',
      '#....................#',
      '#####D###............#',
      '#nl.....#...sss......#',
      '#uu.....#.......rrr..#',
      '#########..v....rrr..#',
      '#hhS.D...............#',
      '#ee..#..............c#',
      '##WW###WWW######D##WW#'] };
  const lab = () => ({ name: 'HOUSE LAB', tier: 1, mood: 'evening', ground: 'ground_suburb', patch: 'asphalt_patch',
    WORLD: { x0: 0, y0: 0, x1: 3200, y1: 2400 }, START: [1700, 1650], TRUCK: [500, 1900],
    HOUSES: [compile(PLANS.ranch, 1000, 500, { id: 'ranch' })],
    ZONES: [[1700, 1050, 30, 1], [1560, 760, 20, 1], [2600, 1400, 120, 2]], MIX: { shambler: 100 }, CONT: [], DECOR: [], TREES: [[600, 600, 1], [2700, 600, 1.1], [2800, 2100, 1]] });
  if (root.HOUSE_LAB || (typeof location !== 'undefined' && /[?&]lab\b/.test(location.search || ''))) (root.LOC_DEFS = root.LOC_DEFS || {}).lab = lab;

  // ===================== render (browser) =====================
  const FS = {
    hfloor: `uniform vec2 u_cam; uniform float u_mat; uniform vec3 u_tint; uniform float u_a;
void main(){ vec2 p = v_px + u_cam; vec3 c;
  if (u_mat < 0.5) { float row = floor(p.y / 24.0), fy = fract(p.y / 24.0), Lb = 190.0, off = hash(vec2(row, 3.1)) * Lb, bx = floor((p.x + off) / Lb), fx = fract((p.x + off) / Lb), v = hash(vec2(bx, row));
    c = u_tint * (0.8 + 0.3 * v) * (0.9 + 0.14 * vnoise(vec2(p.x * 0.05, p.y * 0.7) + v * 10.0));
    c *= 0.62 + 0.38 * smoothstep(0.0, 0.09, fy) * smoothstep(1.0, 0.92, fy); c *= 0.72 + 0.28 * smoothstep(0.0, 0.012, fx) * smoothstep(1.0, 0.988, fx); }
  else if (u_mat < 1.5) { vec2 q = p / 46.0, id = floor(q), f = fract(q); float chk = mod(id.x + id.y, 2.0);
    c = mix(u_tint, u_tint * 0.55, chk) * (0.94 + 0.08 * hash(id)); float g = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); c *= mix(0.6, 1.0, smoothstep(0.02, 0.05, g)); }
  else if (u_mat < 2.5) { c = u_tint * (0.86 + 0.16 * fbm(p * 0.06)) * (0.95 + 0.1 * hash(floor(p * 0.5))); }
  else { c = u_tint * (0.8 + 0.22 * fbm(p * 0.012) + 0.06 * hash(floor(p))); }
  c *= 0.84 + 0.16 * fbm(p * 0.004 + 3.0); o = vec4(c * u_a, u_a); }`,
    hwall: `uniform vec2 u_cam; uniform float u_mat; uniform vec3 u_tint; uniform float u_base; uniform float u_h; uniform float u_a;
void main(){ float hy = u_base - v_px.y, x = v_px.x + u_cam.x; vec3 c;
  if (u_mat < 0.5) { float b = hy / 19.0, f = fract(b); c = u_tint * (0.9 + 0.1 * hash(vec2(floor(b), floor(x / 260.0))));
    c *= mix(0.68, 1.0, smoothstep(0.0, 0.28, 1.0 - f)); c *= 0.86 + 0.14 * fbm(vec2(x * 0.01, hy * 0.02)); }
  else if (u_mat < 1.5) { float s = fract(x / 34.0); c = u_tint * (0.93 + 0.07 * step(0.5, s)) * (0.92 + 0.08 * fbm(vec2(x * 0.02, hy * 0.02)));
    if (hy < 13.0) c = vec3(0.84, 0.8, 0.72) * (hy < 2.5 ? 0.6 : 1.0); }
  else { float rh = 14.0, r = floor(hy / rh), bx = (x + mod(r, 2.0) * 22.0) / 44.0; vec2 f = vec2(fract(bx), fract(hy / rh));
    c = u_tint * (0.8 + 0.25 * hash(vec2(floor(bx), r))); float m = min(min(f.x, 1.0 - f.x) * 44.0, min(f.y, 1.0 - f.y) * rh); c = mix(vec3(0.55, 0.52, 0.48), c, smoothstep(0.8, 1.8, m)); }
  c *= mix(0.6, 1.0, smoothstep(0.0, 26.0, hy)); c *= mix(1.0, 0.82, smoothstep(u_h - 5.0, u_h, hy)); o = vec4(c * u_a, u_a); }`,
    hroof: `uniform vec2 u_cam; uniform vec3 u_tint; uniform float u_a; uniform float u_shade; uniform float u_y0;
void main(){ vec2 p = vec2(v_px.x + u_cam.x, v_px.y - u_y0); float rh = 20.0, r = floor(p.y / rh), bx = (p.x + mod(r, 2.0) * 17.0) / 34.0; vec2 f = vec2(fract(bx), fract(p.y / rh));
  vec3 c = u_tint * (0.78 + 0.3 * hash(vec2(floor(bx), r))); c *= mix(0.5, 1.0, smoothstep(0.0, 0.32, f.y)); c *= mix(0.72, 1.0, smoothstep(0.0, 0.06, min(f.x, 1.0 - f.x)));
  c *= 0.8 + 0.26 * fbm((p + u_cam) * 0.008); c = mix(c, vec3(0.3, 0.36, 0.18), 0.25 * smoothstep(0.55, 0.8, fbm(p * 0.02 + 7.0))); c *= u_shade; o = vec4(c * u_a, u_a); }` };
  const FLOORK = { living: [0, [0.6, 0.42, 0.26]], bed: [2, [0.5, 0.56, 0.66]], kitchen: [1, [0.86, 0.84, 0.78]], bath: [1, [0.72, 0.82, 0.84]], garage: [3, [0.5, 0.5, 0.48]] };
  const PAPER = { living: [0.72, 0.64, 0.5], bed: [0.62, 0.68, 0.74], kitchen: [0.78, 0.74, 0.56], bath: [0.66, 0.78, 0.76], garage: [0.56, 0.55, 0.52] };
  const ST8 = {};   // per house: roof fade, each wall piece's height, each door's swing
  const prog = (G, n) => G.program('h_' + n, FS[n]);

  // floors (the ground pass): every cell's four quarters take the floor of the room they look into; runs of one floor are one draw
  function floors(V, ST, E) { if (!V.HOUSES) return; const { G, sx, sy, cx, cy, W, H } = E, P = prog(G, 'hfloor');
    V.HOUSES.forEach((Hs) => { if (sx(Hs.X1) < -50 || sx(Hs.X0) > W + 50 || sy(Hs.Y1) < -50 || sy(Hs.Y0) > H + WH + 50) return;
      const q = C / 2, rk = (i, j) => (Hs.room[j] && Hs.room[j][i] >= 0) ? Hs.room[j][i] : -1;
      for (let j2 = 0; j2 < Hs.NJ * 2; j2++) { let run = null; const flush = () => { if (run && run.r >= 0) { const [m, tint] = FLOORK[Hs.rooms[run.r].kind] || FLOORK.living;
            G.draw(P, { u_cam: [cx, cy], u_mat: m, u_tint: tint, u_a: 1 }, G.xf(sx(Hs.ox + run.a * q), sy(Hs.oy + j2 * q), (run.b - run.a) * q, q)); } run = null; };
        for (let i2 = 0; i2 <= Hs.NI * 2; i2++) { const i = i2 >> 1, j = j2 >> 1, di = i2 & 1 ? 1 : -1, dj = j2 & 1 ? 1 : -1;
          let r = i2 >= Hs.NI * 2 || Hs.at(i, j) === ' ' ? -2 : rk(i, j); if (r === -1) r = [rk(i + di, j), rk(i, j + dj), rk(i + di, j + dj)].find((v) => v >= 0) ?? -1;
          if (run && run.r === r) run.b = i2 + 1; else { flush(); run = { r, a: i2, b: i2 + 1 }; } } flush(); }
      for (const p of Hs.furn) if (p.flat) rug(E, p); }); }
  const rug = ({ L, sx, sy }, p) => { const x = sx(p.x0), y = sy(p.y0), w = p.x1 - p.x0, h = p.y1 - p.y0;
    L.rrect(x, y, w, h, 6, [0.55, 0.2, 0.16], [0.48, 0.16, 0.13], 1); L.rrect(x + 10, y + 8, w - 20, h - 16, 4, [0.78, 0.6, 0.36], [0.7, 0.52, 0.3], 1); L.rrect(x + 18, y + 14, w - 36, h - 28, 3, [0.5, 0.18, 0.15], [0.45, 0.15, 0.12], 1); };

  /* the y-sorted band: wall pieces, door leaves, furniture, the roof. Inside, every piece in front of the hero drops to LOW */
  function band(V, ST, E) { if (!V.HOUSES) return; const { L, G, sx, sy, cx, cy, W, H, Y, GT } = E, dt = Math.min(0.1, Math.max(0, GT - (ST8.t || GT))); ST8.t = GT;
    const me = at(V, ST.x, ST.y), PW = prog(G, 'hwall'), PR = prog(G, 'hroof');
    V.HOUSES.forEach((Hs, hi) => { if (sx(Hs.X1) < -100 || sx(Hs.X0) > W + 100 || sy(Hs.Y1) < -100 || sy(Hs.Y0) - WH - RH > H + 100) return;
      const s8 = ST8[hi] || (ST8[hi] = { roof: 1, hp: {}, door: {} }), inside = me && me.h === hi, ease = (v, to, k) => v + (to - v) * Math.min(1, dt * k);
      const behind = !inside && ST.x > Hs.X0 - 30 && ST.x < Hs.X1 + 30 && ST.y < Hs.Y0 && ST.y > Hs.Y0 - WH - RH;
      s8.roof = ease(s8.roof, inside ? 0 : behind ? 0.5 : 1, 7); const roofA = s8.roof;
      const hOf = (key, y) => { const v = s8.hp[key] ?? WH, to = inside && y > ST.y - 6 ? LOW : WH; return (s8.hp[key] = ease(v, to, 9)); };
      const kindAt = (i, j) => { const r = Hs.room[j] && Hs.room[j][i]; return r >= 0 ? Hs.rooms[r].kind : null; };
      const face = (x0, x1, yb, h, mat, tint, a = 1) => { if (h < 1 || x1 <= x0) return; G.draw(PW, { u_cam: [cx, cy], u_mat: mat, u_tint: tint, u_base: sy(yb), u_h: h, u_a: a }, G.xf(sx(x0), sy(yb) - h, x1 - x0, h)); };
      const CAP = [0.3, 0.25, 0.22], CAPL = [0.46, 0.4, 0.34];
      const showAll = roofA < 0.98;   // under a solid roof only the front (south) wall shows
      for (const r of Hs.runs) {
        if (r.o === 'h') { const y = r.a[1] + T / 2, ext = r.j === Hs.NJ - 1 || Hs.at(r.i0, r.j + 1) === ' '; if (!showAll && !ext) continue;
          for (let i = r.i0; i <= r.i1; i++) { const x0 = Math.max(r.a[0], Hs.ox + i * C), x1 = Math.min(r.b[0], Hs.ox + (i + 1) * C), win = Hs.at(i, r.j) === 'W', key = 'h' + r.j + '_' + i;
            const h = hOf(key, y), k = kindAt(i, r.j + 1), mat = k ? 1 : Hs.ext === 'brick' ? 2 : 0, tint = k ? PAPER[k] : Hs.tint;
            Y.push([y, () => { face(x0, x1, y, h, mat, tint); L.solid(sx(x0), sy(y) - h - T, x1 - x0, T, CAP); L.solid(sx(x0), sy(y) - h - T, x1 - x0, 3, CAPL);
              if (win && h > WH * 0.8) { const ww = C * 0.78, wx = sx((x0 + x1) / 2) - ww / 2, wy = sy(y) - WH * 0.78, wh = WH * 0.4, al = Math.min(1, (h - WH * 0.8) / (WH * 0.2));
                L.rrect(wx - 6, wy - 6, ww + 12, wh + 12, 3, [0.92, 0.9, 0.84], [0.82, 0.8, 0.74], al); L.rrect(wx, wy, ww, wh, 2, [0.2, 0.3, 0.42], [0.1, 0.14, 0.22], al);
                L.solid(wx + ww / 2 - 2, wy, 4, wh, [0.92, 0.9, 0.84], 0, 0, 0, al); L.solid(wx, wy + wh / 2 - 2, ww, 4, [0.92, 0.9, 0.84], 0, 0, 0, al);
                L.solid(wx + 8, wy + wh - 10, ww * 0.5, 6, [0.6, 0.75, 0.9], -0.8, 0, 0, 0.35 * al); } }]); } }
        else { if (!showAll) continue; const x = r.a[0];
          for (let j = r.j0; j <= r.j1; j++) { const y0 = Math.max(r.a[1], Hs.oy + j * C), y1 = Math.min(r.b[1], Hs.oy + (j + 1) * C), key = 'v' + r.i + '_' + j, h = hOf(key, y1), last = j === r.j1;
            const win = Hs.at(r.i, j) === 'W';
            Y.push([y1 - 0.5, () => { L.solid(sx(x - T / 2), sy(y0) - h - T, T, y1 - y0, win && h > WH * 0.8 ? [0.35, 0.5, 0.62] : CAP); L.solid(sx(x - T / 2), sy(y0) - h - T, 3, y1 - y0, CAPL);
              if (last) { const k = kindAt(r.i - 1, j) || kindAt(r.i + 1, j); face(x - T / 2, x + T / 2, y1, h, k && !(r.j1 === Hs.NJ - 1) ? 1 : 0, k && !(r.j1 === Hs.NJ - 1) ? PAPER[k] : Hs.tint); } }]); } } }
      // door leaves: swing open while someone is near (the hero, the dog, a zombie)
      const who = [[ST.x, ST.y], ...(ST.dog ? [[ST.dog.x, ST.dog.y]] : []), ...ST.z.filter((z) => z.deadT < 0).map((z) => [z.x, z.y])];
      Hs.doors.forEach((d, di) => { if (!d.leaf) return; const near = who.some(([x, y]) => Math.hypot(x - d.x, y - d.y) < 115), a = s8.door[di] = ease(s8.door[di] || 0, near ? 1 : 0, 6);
        if (!showAll && !(d.o === 'h' && d.j === Hs.NJ - 1)) return;
        const gw = 2 * C - T, WOOD = [0.5, 0.33, 0.2], WOODL = [0.62, 0.43, 0.27];
        if (d.o === 'h') { const y = d.y + T / 2, h = Math.min(WH * 0.86, hOf('h' + d.j + '_' + (d.i - 1), y)), hx = d.a0[0], w = gw * Math.cos(a * Math.PI / 2), dep = gw * Math.sin(a * Math.PI / 2) * 0.9;
          Y.push([y - 1, () => { if (w > 1) { face(hx, hx + w, y - 4, h - 4, 0, WOOD); L.solid(sx(hx + w) - 10, sy(y) - h * 0.5, 6, 6, [0.85, 0.75, 0.4]); }
            if (dep > 1) { L.solid(sx(hx), sy(y - 4 - dep) - h, 8, dep, WOODL); L.solid(sx(hx), sy(y - 4) - h, 8, h - 4, WOOD); } }]); }
        else { const y1 = d.a1[1], hx = d.x, dep = gw * Math.cos(a * Math.PI / 2), w = gw * Math.sin(a * Math.PI / 2) * 0.9, h = Math.min(WH * 0.86, hOf('v' + d.i + '_' + (d.j + 1), y1 + C));
          Y.push([d.a0[1] + Math.max(dep, 4), () => { if (dep > 1) L.solid(sx(hx - 4), sy(d.a0[1]) - h, 8, dep, WOODL); if (w > 1) face(hx, hx + w, d.a0[1] + 6, h - 4, 0, WOOD); }]); } });
      // furniture
      if (showAll) for (const p of Hs.furn) if (!p.flat) Y.push([p.y1, () => furn(E, p, 1 - roofA * 0.0)]);
      // the roof: two slopes of shingles, the ridge along x; fades out when the hero is inside, see-through when he is behind
      if (roofA > 0.01) { const X0 = Hs.X0 - 26, X1 = Hs.X1 + 26, ym = (Hs.Y0 + Hs.Y1) / 2, ridge = sy(ym) - WH - RH, n0 = sy(Hs.Y0) - WH - 18, s1 = sy(Hs.Y1) - WH + 26;
        Y.push([Hs.Y1 + T / 2 + 1, () => { const a = roofA;
          L.solid(sx(X0), s1 - 4, X1 - X0, 30, [0, 0, 0], 0, 0, 0, 0.25 * a);   // the eave's shadow on the front wall
          if (ridge > n0) G.draw(PR, { u_cam: [cx, cy], u_tint: Hs.roof, u_a: a, u_shade: 0.72, u_y0: n0 }, G.xf(sx(X0), n0, X1 - X0, ridge - n0));
          G.draw(PR, { u_cam: [cx, cy], u_tint: Hs.roof, u_a: a, u_shade: 1, u_y0: ridge }, G.xf(sx(X0), Math.max(ridge, n0), X1 - X0, s1 - Math.max(ridge, n0)));
          L.solid(sx(X0), Math.max(ridge, n0) - 6, X1 - X0, 12, [0.25, 0.15, 0.13], 0, 0, 0, a); L.solid(sx(X0), s1 - 8, X1 - X0, 10, [0.85, 0.82, 0.74], 0, 0, 0, a);   // ridge cap, fascia
          const chx = sx(X0 + (X1 - X0) * 0.72); L.solid(chx, Math.max(ridge, n0) - 70, 56, 92, [0.5, 0.26, 0.2], 0, 0, 0, a); L.solid(chx - 5, Math.max(ridge, n0) - 78, 66, 12, [0.36, 0.33, 0.3], 0, 0, 0, a); }]); } }); }

  // a piece of furniture from code (stand-ins until the art: willy.md §13y)
  function furn({ L, sx, sy }, p) { const x = sx(p.x0), w = p.x1 - p.x0, d = p.y1 - p.y0, h = p.h, top = sy(p.y0) - h, fr = sy(p.y1) - h;
    const box = (c0, c1, ct) => { L.solid(x, top, w, d, ct); L.solid(x, fr, w, h, c0); L.solid(x, fr + h - 6, w, 6, c1); L.solid(x, fr, w, 2, [1, 1, 1], 0, 0, 0, 0.18); };
    L.shadow(x + w / 2, sy(p.y1) - 2, w * 0.55, 10, 0.35);
    const WD = [0.46, 0.31, 0.19], WDT = [0.58, 0.41, 0.26], WDD = [0.32, 0.21, 0.13];
    switch (p.k) {
      case 'bed': { box(WD, WDD, [0.92, 0.9, 0.86]); const vert = d > w; L.rrect(x + 8, top + 8 + (vert ? 34 : 0), w - 16, d - 16 - (vert ? 34 : 0), 8, [0.34, 0.46, 0.66], [0.28, 0.38, 0.56], 1);
        L.rrect(x + 12, top + 8, w - 24, 26, 10, [0.97, 0.96, 0.92], [0.86, 0.85, 0.8], 1); L.solid(x, top - 40, w, 40 + 2, WD); L.solid(x, top - 40, w, 4, WDT); break; }
      case 'table': { L.solid(x, top, w, d, WDT); L.solid(x, fr, w, 10, WD); for (const lx of [x + 6, x + w - 14]) L.solid(lx, fr + 10, 8, h - 10, WDD); break; }
      case 'chair': { L.solid(x + 6, top + d * 0.4, w - 12, d * 0.6, WDT); L.solid(x + 6, top - 36, w - 12, 40, WD); L.solid(x + 8, fr + 6, 6, h - 6, WDD); L.solid(x + w - 14, fr + 6, 6, h - 6, WDD); break; }
      case 'cupboard': case 'wardrobe': { box(WD, WDD, WDT); L.solid(x + w / 2 - 1, fr + 8, 2, h - 16, WDD); L.solid(x + w / 2 - 10, fr + h * 0.45, 5, 16, [0.85, 0.75, 0.4]); L.solid(x + w / 2 + 5, fr + h * 0.45, 5, 16, [0.85, 0.75, 0.4]); break; }
      case 'shelf': { box(WD, WDD, WDT); for (let k = 1; k < 4; k++) { L.solid(x + 4, fr + k * h / 4, w - 8, 5, WDD);
          for (let b = 0; b < Math.floor((w - 12) / 12); b++) { const r = L.rnd(p.seed + k, b); L.solid(x + 6 + b * 12, fr + k * h / 4 - 22 - r * 10, 10, 22 + r * 10, [[0.6, 0.2, 0.18], [0.2, 0.35, 0.55], [0.75, 0.62, 0.3], [0.3, 0.5, 0.3]][Math.floor(r * 4)]); } } break; }
      case 'counter': { box([0.82, 0.8, 0.74], [0.4, 0.38, 0.35], [0.66, 0.66, 0.66]); for (let k = 0; k < w / C - 0.2; k++) { L.solid(x + k * C + 4, fr + 14, C - 10, h - 24, [0.74, 0.72, 0.66]); L.solid(x + k * C + C / 2 - 8, fr + 22, 16, 4, [0.4, 0.4, 0.42]); } break; }
      case 'fridge': { box([0.9, 0.9, 0.88], [0.6, 0.6, 0.6], [0.96, 0.96, 0.95]); L.solid(x + 4, fr + h * 0.35, w - 8, 3, [0.6, 0.6, 0.6]); L.solid(x + w - 14, fr + 20, 5, 40, [0.55, 0.55, 0.58]); break; }
      case 'stove': { box([0.88, 0.86, 0.82], [0.5, 0.5, 0.5], [0.3, 0.3, 0.32]); for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.72], [0.7, 0.72]]) L.ring(x + w * a, top + d * b, 9, 7, [0.1, 0.1, 0.1], 1, 0.4);
        L.rrect(x + 8, fr + 18, w - 16, h - 30, 4, [0.15, 0.15, 0.16], [0.08, 0.08, 0.08], 1); break; }
      case 'sofa': { box([0.55, 0.22, 0.2], [0.3, 0.12, 0.1], [0.65, 0.3, 0.26]); L.solid(x, top - 34, w, 40, [0.48, 0.18, 0.16]); L.solid(x - 2, top - 10, 14, d + h - 6, [0.5, 0.2, 0.18]); L.solid(x + w - 12, top - 10, 14, d + h - 6, [0.5, 0.2, 0.18]); break; }
      case 'tv': { L.solid(x, top + d * 0.3, w, d * 0.7, WDT); L.solid(x, fr + 50, w, h - 50, WD); L.rrect(x + 4, fr - 20, w - 8, 66, 4, [0.12, 0.12, 0.14], [0.06, 0.06, 0.08], 1); L.solid(x + 9, fr - 15, w - 18, 56, [0.15, 0.2, 0.25]); break; }
      case 'bath': { box([0.92, 0.92, 0.9], [0.6, 0.6, 0.62], [0.95, 0.95, 0.94]); L.rrect(x + 8, top + 8, w - 16, d - 16, 14, [0.45, 0.62, 0.72], [0.35, 0.52, 0.62], 1); break; }
      case 'toilet': { L.solid(x + w * 0.2, top - 30, w * 0.6, 34, [0.92, 0.92, 0.9]); L.rrect(x + w * 0.22, top + 4, w * 0.56, d * 0.8, 14, [0.95, 0.95, 0.94], [0.85, 0.85, 0.84], 1); L.solid(x + w * 0.3, fr + 10, w * 0.4, h - 10, [0.9, 0.9, 0.88]); break; }
      case 'sink': { box([0.9, 0.9, 0.88], [0.55, 0.55, 0.55], [0.95, 0.95, 0.94]); L.rrect(x + 10, top + 8, w - 20, d - 18, 8, [0.6, 0.7, 0.75], [0.5, 0.6, 0.66], 1); break; }
      case 'bench': { box([0.5, 0.42, 0.32], [0.3, 0.25, 0.2], [0.6, 0.52, 0.4]); L.solid(x + 10, top + 6, 26, 10, [0.6, 0.15, 0.12]); L.solid(x + 44, top + 10, 30, 6, [0.5, 0.5, 0.55]); break; }
      case 'safe': { box([0.32, 0.34, 0.37], [0.16, 0.17, 0.19], [0.42, 0.44, 0.47]); L.rrect(x + 8, fr + 8, w - 16, h - 16, 4, [0.38, 0.4, 0.44], [0.28, 0.3, 0.33], 1);
        L.ring(x + w * 0.4, fr + h * 0.48, 13, 13, [0.75, 0.72, 0.6], 1, 0.3); L.solid(x + w * 0.66, fr + h * 0.38, 6, 22, [0.75, 0.72, 0.6]); break; }
      default: box(WD, WDD, WDT); } }

  const HOUSE = { C, T, WH, LOW, FURN, PLANS, compile, attach, blocked, clear, via, at, floors, band };
  root.HOUSE = HOUSE; if (typeof module !== 'undefined') module.exports = HOUSE;
})(typeof window !== 'undefined' ? window : globalThis);
