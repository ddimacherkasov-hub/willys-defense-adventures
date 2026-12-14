// live/house.js — walk-in houses built from plans of cells (willy.md §13ya), seen at 45° (isometric, like the farm buildings):
// thin walls on a grid, doors, windows, rooms, furniture, stairs along a wall up to the next floor or the attic; the roof fades
// away when the hero walks in and every wall in front of the hero drops low (as in The Sims).
// Sim part (node and browser): compile(), attach(V), at(), blocked(), via(), track(). Render part (browser): floors(), band().
//
// A plan is rows of characters, one floor each. Plan coordinates (p, q) count cells: p along a row (on screen: right and down),
// q down the rows (on screen: left and down). A wall runs along the middle of its cells, so a door cell between two wall cells
// leaves a doorway of 2 − TW cells. The walls you see from outside are the last row (front left) and the last column (front right).
//   ' ' outside   '#' wall   'W' window   'D' door (a leaf swings open)   'O' open doorway   '.' floor
//   '1'…'9' stairs: two cells wide, the digits climb towards the top (the cell past the top digit is where you come out upstairs;
//           the bottom end must be open, the stairs run along a wall)   letters: furniture (FURN), the same letter in touching
//           cells is one piece. Back walls (the first row and the first column) are where furniture stands: it faces into the room.
(function (root) {
  const A = 64, TW = 0.3, WH = 200, LOW = 30, FH = 216, AWH = 64, RH = 190;   // half a cell on screen, wall thickness (cells), wall / cut-away / storey / attic knee wall / roof heights (px)
  const CELL = Math.hypot(A, A / 2);   // one cell along a wall, in world px (71.6)
  // furniture: models built in code (furni.js), so they stand right at any angle
  const FURNI = root.FURNI || require('./furni.js'), FURN = FURNI.FURN, ROOMK = FURNI.ROOMK;
  const isWall = (ch) => ch === '#' || ch === 'W', isGap = (ch) => ch === 'D' || ch === 'O', isStair = (ch) => ch >= '1' && ch <= '9';

  // ---- one floor of a plan → walls, doors, rooms, furniture, stairs (all in plan coordinates) ----
  function compileFloor(rows0, f, below, o) {
    const rows = rows0.map((r) => r.replace(/\s+$/, '')), NJ = rows.length, NI = Math.max(...rows.map((r) => r.length));
    const at = (i, j) => (j < 0 || j >= NJ || i < 0 || i >= NI) ? ' ' : (rows[j][i] || ' ');
    const F = { f, attic: !!o.attic, z: 0, wh: o.attic ? AWH : WH, NI, NJ, at, runs: [], doors: [], rooms: [], room: [], furn: [], stairs: [], rects: [], wallR: [], holes: [] };
    // wall runs: chains of wall cells along a row ('p') or down a column ('q'); their rect = the centre line ± TW/2, TW/2 past each end
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      if (isWall(at(i, j)) && isWall(at(i + 1, j)) && !isWall(at(i - 1, j))) { let k = i; while (isWall(at(k + 1, j))) k++; F.runs.push({ o: 'p', i0: i, i1: k, j, r: { p0: i + 0.5 - TW / 2, p1: k + 0.5 + TW / 2, q0: j + 0.5 - TW / 2, q1: j + 0.5 + TW / 2 } }); }
      if (isWall(at(i, j)) && isWall(at(i, j + 1)) && !isWall(at(i, j - 1))) { let k = j; while (isWall(at(i, k + 1))) k++; F.runs.push({ o: 'q', j0: j, j1: k, i, r: { p0: i + 0.5 - TW / 2, p1: i + 0.5 + TW / 2, q0: j + 0.5 - TW / 2, q1: k + 0.5 + TW / 2 } }); } }
    for (const r of F.runs) { F.rects.push(r.r); F.wallR.push(r.r); }
    // rooms: floor cells joined by flood fill
    const R = F.room; for (let j = 0; j < NJ; j++) R.push(new Array(NI).fill(-1));
    const floorCh = (ch) => ch !== ' ' && !isWall(ch) && !isGap(ch);
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { if (R[j][i] >= 0 || !floorCh(at(i, j))) continue;
      const id = F.rooms.length, qu = [[i, j]], cells = []; R[j][i] = id;
      while (qu.length) { const [a, b] = qu.pop(); cells.push([a, b]); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const na = a + da, nb = b + db;
        if (R[nb] && R[nb][na] === -1 && floorCh(at(na, nb))) { R[nb][na] = id; qu.push([na, nb]); } } }
      const chars = cells.map(([a, b]) => at(a, b)).join(''), kind = F.attic ? 'attic' : (ROOMK.find(([, s]) => [...s].some((c) => chars.includes(c))) || ['living'])[0];
      F.rooms.push({ id, cells, kind }); }
    // doors and open doorways (a row of 'O' is one wide doorway)
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const ch = at(i, j); if (!isGap(ch)) continue;
      const alongP = isWall(at(i - 1, j)) || isGap(at(i - 1, j)) || isWall(at(i + 1, j));
      if (ch === 'O' && (alongP ? isGap(at(i - 1, j)) : isGap(at(i, j - 1)))) continue;
      let n = 1; if (ch === 'O') while (alongP ? at(i + n, j) === 'O' : at(i, j + n) === 'O') n++;
      const sp = (a, b) => at(a, b) === ' ', out = alongP ? (sp(i, j + 1) ? 1 : sp(i, j - 1) ? -1 : 0) : (sp(i + 1, j) ? 1 : sp(i - 1, j) ? -1 : 0);   // an outside door: which side is the street
      const d = { i, j, n, o: alongP ? 'p' : 'q', leaf: ch === 'D', out, front: out !== 0, c: alongP ? [i + n / 2, j + 0.5] : [i + 0.5, j + n / 2], jambs: [] }; F.doors.push(d);
      /* a door ('D') is one cell wide: the walls on both sides come in to it as jambs (the gap between two wall runs is 2 − TW wide,
         an 'O' doorway keeps all of it) */
      if (d.leaf) { const s = alongP ? i : j, c = (alongP ? j : i) + 0.5;
        for (const [a0, a1] of [[s - 0.5 + TW / 2, s], [s + 1, s + 1.5 - TW / 2]]) { const r = alongP ? { p0: a0, p1: a1, q0: c - TW / 2, q1: c + TW / 2 } : { q0: a0, q1: a1, p0: c - TW / 2, p1: c + TW / 2 };
          d.jambs.push({ a0, a1 }); F.rects.push(r); F.wallR.push(r); } } }
    // stairs: the digits, two cells wide; the axis runs from the lowest digit to the highest
    const sc = []; for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) if (isStair(at(i, j))) sc.push([i, j, +at(i, j)]);
    if (sc.length) { const n = Math.max(...sc.map((c) => c[2])), lo = sc.filter((c) => c[2] === 1), hi = sc.filter((c) => c[2] === n);
      const mean = (L, k) => L.reduce((s, c) => s + c[k], 0) / L.length, dp = mean(hi, 0) - mean(lo, 0), dq = mean(hi, 1) - mean(lo, 1);
      const ax = Math.abs(dp) > Math.abs(dq) ? 'p' : 'q', dir = Math.sign(ax === 'p' ? dp : dq);
      const p0 = Math.min(...sc.map((c) => c[0])), p1 = Math.max(...sc.map((c) => c[0])) + 1, q0 = Math.min(...sc.map((c) => c[1])), q1 = Math.max(...sc.map((c) => c[1])) + 1;
      const st = { fb: f, ax, dir, n, p0, p1, q0, q1 }; F.stairs.push(st);
      // rails: both long sides (unless a wall stands there) and the top end — a walker on this floor gets on only at the foot
      const RT = 0.1, wallBy = (side) => { const cells = []; if (ax === 'p') for (let i = p0; i < p1; i++) cells.push(side < 0 ? [i, q0 - 1] : [i, q1]); else for (let j = q0; j < q1; j++) cells.push(side < 0 ? [p0 - 1, j] : [p1, j]); return cells.every(([a, b]) => isWall(at(a, b))); };
      st.rail = [];
      for (const side of [-1, 1]) if (!wallBy(side)) st.rail.push(ax === 'p' ? { p0, p1, q0: side < 0 ? q0 - RT / 2 : q1 - RT / 2, q1: side < 0 ? q0 + RT / 2 : q1 + RT / 2 } : { q0, q1, p0: side < 0 ? p0 - RT / 2 : p1 - RT / 2, p1: side < 0 ? p0 + RT / 2 : p1 + RT / 2 });
      const top = dir > 0 ? (ax === 'p' ? p1 : q1) : (ax === 'p' ? p0 : q0), bot = dir > 0 ? (ax === 'p' ? p0 : q0) : (ax === 'p' ? p1 : q1);
      st.top = top; st.bot = bot; st.endR = ax === 'p' ? { p0: top - RT / 2, p1: top + RT / 2, q0, q1 } : { q0: top - RT / 2, q1: top + RT / 2, p0, p1 };
      st.botR = ax === 'p' ? { p0: bot - RT / 2, p1: bot + RT / 2, q0, q1 } : { q0: bot - RT / 2, q1: bot + RT / 2, p0, p1 };
      for (const r of st.rail) F.rects.push(r); F.rects.push(st.endR); }
    // the stairwell from the floor below: rails round it, open on the side you come out at
    if (below) for (const st of below.stairs) { F.holes.push(st); const RT = 0.1, { p0, p1, q0, q1 } = st;
      // rails on every side but the top end, unless this floor has a wall there
      const sides = st.ax === 'p' ? [['q', q0, p0, p1], ['q', q1, p0, p1]] : [['p', p0, q0, q1], ['p', p1, q0, q1]];
      for (const [ax, c, a0, a1] of sides) { let walled = true; for (let k = a0; k < a1; k++) { const cell = ax === 'q' ? at(k, c < (q0 + q1) / 2 ? q0 - 1 : q1) : at(c < (p0 + p1) / 2 ? p0 - 1 : p1, k); if (!isWall(cell)) walled = false; }
        if (!walled) F.rects.push(ax === 'q' ? { p0: a0, p1: a1, q0: c - RT / 2, q1: c + RT / 2 } : { q0: a0, q1: a1, p0: c - RT / 2, p1: c + RT / 2 }); }
      F.rects.push(st.botR); }
    // furniture
    const seen = R.map((r) => r.map(() => 0));
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const ch = at(i, j), D = FURN[ch]; if (!D || seen[j][i]) continue;
      const qu = [[i, j]], cells = []; seen[j][i] = 1;
      while (qu.length) { const [a, b] = qu.pop(); cells.push([a, b]); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const na = a + da, nb = b + db;
        if (!D.one && seen[nb] && !seen[nb][na] && at(na, nb) === ch) { seen[nb][na] = 1; qu.push([na, nb]); } } }
      const i0 = Math.min(...cells.map((c) => c[0])), i1 = Math.max(...cells.map((c) => c[0])) + 1, j0 = Math.min(...cells.map((c) => c[1])), j1 = Math.max(...cells.map((c) => c[1])) + 1;
      /* its back: a wall it stands against (a bed with its head end, most things with a long side; a chair turns its back on the table);
         a free-standing piece keeps its back to q− */
      const side = (sd) => { const L = []; if (sd[0] === 'q') for (let a = i0; a < i1; a++) L.push([a, sd[1] === '-' ? j0 - 1 : j1]); else for (let b = j0; b < j1; b++) L.push([sd[1] === '-' ? i0 - 1 : i1, b]); return L; };
      const walled = ['q-', 'p-', 'q+', 'p+'].filter((sd) => side(sd).every(([a, b]) => isWall(at(a, b)) || isGap(at(a, b))) && side(sd).some(([a, b]) => isWall(at(a, b))));
      const lenOf = (sd) => sd[0] === 'q' ? i1 - i0 : j1 - j0, longest = Math.max(i1 - i0, j1 - j0), shortest = Math.min(i1 - i0, j1 - j0);
      let bk = null;
      const tgt = D.face ? (() => { const rm = R[j0][i0]; for (const fc of D.face) for (let b = 0; b < NJ; b++) for (let a = 0; a < NI; a++) if (R[b][a] === rm && at(a, b) === fc) return [a + 0.5, b + 0.5]; return null; })() : null;
      if (tgt) { const dp = tgt[0] - (i0 + i1) / 2, dq = tgt[1] - (j0 + j1) / 2; bk = Math.abs(dp) > Math.abs(dq) ? (dp > 0 ? 'p-' : 'p+') : (dq > 0 ? 'q-' : 'q+'); }
      else if (D.back === 'chair') { const T = ['q-', 'p-', 'q+', 'p+'].find((sd) => side(sd).some(([a, b]) => 'tT'.includes(at(a, b)))); bk = T ? { 'q-': 'q+', 'q+': 'q-', 'p-': 'p+', 'p+': 'p-' }[T] : walled[0]; }
      else { const want = walled.filter((sd) => lenOf(sd) === (D.back === 'short' ? shortest : longest)); bk = want[0] || walled[0]; }
      bk = bk || 'q-';
      const m = 0.06, snap = (sd) => walled.includes(sd);
      let p0 = (snap('p-') ? i0 - 0.5 + TW / 2 : i0) + m, p1 = (snap('p+') ? i1 + 0.5 - TW / 2 : i1) - m, q0 = (snap('q-') ? j0 - 0.5 + TW / 2 : j0) + m, q1 = (snap('q+') ? j1 + 0.5 - TW / 2 : j1) - m;
      if (D.d && walled.includes(bk)) { if (bk === 'q-') q1 = Math.min(q1, q0 + D.d); if (bk === 'q+') q0 = Math.max(q0, q1 - D.d); if (bk === 'p-') p1 = Math.min(p1, p0 + D.d); if (bk === 'p+') p0 = Math.max(p0, p1 - D.d); }   // shallow pieces sit against their wall
      const flip = 0;
      F.furn.push({ ch, D, p0, p1, q0, q1, bk, flip, room: R[j0][i0], srch: D.srch, flat: D.flat, seed: F.furn.length * 7.3 + f * 31 }); }
    return F; }

  function compile(def, ox, oy, o = {}) {
    const plans = Array.isArray(def) ? [def] : [...def.floors, ...(def.attic ? [def.attic] : [])], FL = [];
    plans.forEach((rows, k) => { const F = compileFloor(rows, k + 1, FL[k - 1], { attic: !Array.isArray(def) && def.attic && k === plans.length - 1 }); F.z = k * FH; FL.push(F); });
    const Hs = { id: o.id || 'house', ox, oy, floors: FL, NI: FL[0].NI, NJ: FL[0].NJ, ext: o.ext || 'siding', tint: o.tint || [0.62, 0.7, 0.74], roof: o.roof || [0.42, 0.24, 0.2], trim: o.trim || [0.92, 0.9, 0.84] };
    /* the house turned by rot degrees on the ground (45: the farm's diamond view; 0: rows run straight across the screen; any angle);
       the ground is seen squashed 2:1, as everywhere in the game */
    const th = (o.rot ?? 45) * Math.PI / 180, s = A * Math.SQRT2, z6 = (v) => Math.abs(v) < 1e-6 ? 0 : v;
    const U = [z6(s * Math.cos(th)), z6(s * Math.sin(th) / 2)], V = [z6(-s * Math.sin(th)), z6(s * Math.cos(th) / 2)], det = U[0] * V[1] - V[0] * U[1];
    Hs.rot = o.rot ?? 45; Hs.U = U; Hs.V = V;
    Hs.vq = Math.sign(z6(Math.cos(th))); Hs.vp = Math.sign(z6(Math.sin(th)));   // which faces the camera sees: q+ / q− walls, p+ / p− walls (0: edge-on)
    Hs.W = (p, q) => [ox + p * U[0] + q * V[0], oy + p * U[1] + q * V[1]];                          // plan → world (ground)
    Hs.P = (x, y) => { const dx = x - ox, dy = y - oy; return [(dx * V[1] - V[0] * dy) / det, (U[0] * dy - dx * U[1]) / det]; };   // world → plan
    const P = (r, fl, extra) => { const c = [[r.p0, r.q0], [r.p1, r.q0], [r.p1, r.q1], [r.p0, r.q1]].map(([p, q]) => Hs.W(p, q));
      const cx = c.reduce((s, v) => s + v[0], 0) / 4, cy = c.reduce((s, v) => s + v[1], 0) / 4, ex = c[1][0] - c[0][0], ey = c[1][1] - c[0][1];
      return Object.assign({ poly: ex * (cy - c[0][1]) - ey * (cx - c[0][0]) > 0 ? c.reverse() : c, fl, house: 1 }, extra); };
    Hs.solids = []; for (const F of FL) { for (const r of F.rects) Hs.solids.push(P(r, F.f)); for (const p of F.furn) if (!p.flat) { const m = 0.08, sh = (a, b) => b - a > 2 * m + 0.1 ? [a + m, b - m] : [a, b], [p0, p1] = sh(p.p0, p.p1), [q0, q1] = sh(p.q0, p.q1);   // a little inside the footprint: room to pass between pieces
      Hs.solids.push(P({ p0, p1, q0, q1 }, F.f, { furn: 1 })); } }
    const cn = [[0.3, 0.3], [Hs.NI - 0.3, 0.3], [0.3, Hs.NJ - 0.3], [Hs.NI - 0.3, Hs.NJ - 0.3]].map(([p, q]) => Hs.W(p, q));
    Hs.X0 = Math.min(...cn.map((c) => c[0])); Hs.X1 = Math.max(...cn.map((c) => c[0])); Hs.Y0 = Math.min(...cn.map((c) => c[1])); Hs.Y1 = Math.max(...cn.map((c) => c[1]));
    return Hs; }

  // ---- sim: hook a level's houses in ----
  const inR = (r, p, q, m = 0) => p > r.p0 - m && p < r.p1 + m && q > r.q0 - m && q < r.q1 + m;
  const rectX = (r, p1, q1, p2, q2, m) => { let t0 = 0, t1 = 1; const dp = p2 - p1, dq = q2 - q1;   // Liang–Barsky in plan space: the segment touches the rect (+ m)
    for (const [pp, v] of [[-dp, p1 - (r.p0 - m)], [dp, (r.p1 + m) - p1], [-dq, q1 - (r.q0 - m)], [dq, (r.q1 + m) - q1]]) {
      if (!pp) { if (v < 0) return false; continue; } const k = v / pp; if (pp < 0) { if (k > t1) return false; if (k > t0) t0 = k; } else { if (k < t0) return false; if (k < t1) t1 = k; } } return true; };
  const near = (Hs, x1, y1, x2, y2) => !(Math.max(x1, x2) < Hs.X0 - 80 || Math.min(x1, x2) > Hs.X1 + 80 || Math.max(y1, y2) < Hs.Y0 - 80 || Math.min(y1, y2) > Hs.Y1 + 80);
  // a wall between two ground points on floor f (sight, hits, bullets)
  const blocked = (V, x1, y1, x2, y2, f = 1) => { if (!V.HOUSES) return false; for (const Hs of V.HOUSES) { const F = Hs.floors[f - 1]; if (!F || !near(Hs, x1, y1, x2, y2)) continue;
      const [a, b] = Hs.P(x1, y1), [c, d] = Hs.P(x2, y2); for (const r of F.wallR) if (rectX(r, a, b, c, d, 0)) return true; } return false; };
  // a walker fits through on floor f: no wall or rail within m cells (door jambs!); fu: furniture too (the path graph's own edges)
  const pass = (V, x1, y1, x2, y2, f = 1, m = 0.36, fu = 0) => { for (const Hs of V.HOUSES) { const F = Hs.floors[f - 1]; if (!F || !near(Hs, x1, y1, x2, y2)) continue;
      const [a, b] = Hs.P(x1, y1), [c, d] = Hs.P(x2, y2); for (const r of F.rects) if (rectX(r, a, b, c, d, m)) return false;
      if (fu) for (const p of F.furn) if (!p.flat && rectX(p, a, b, c, d, 0.3)) return false; } return true; };
  function attach(V) { if (!V.HOUSES || V.HNAV) return V;
    V.HOUSES.forEach((Hs, hi) => { for (const s of Hs.solids) V.SOLIDS.push(s);
      for (const F of Hs.floors) for (const p of F.furn) if (p.srch) { const pc = (p.p0 + p.p1) / 2, qc = (p.q0 + p.q1) / 2, [x, y] = Hs.W(...{ 'q-': [pc, p.q1 + 0.25], 'q+': [pc, p.q0 - 0.25], 'p-': [p.p1 + 0.25, qc], 'p+': [p.p0 - 0.25, qc] }[p.bk || 'q-']);
        p.ci = V.CONT.length; V.CONT.push([p.srch, x, y, 0, { house: hi, fl: F.f }]); } });
    // path nodes [x, y, floor]: both sides of every doorway, round every house, the foot and the top of every stair
    const N = [], SE = [], SN = {};
    V.HOUSES.forEach((Hs) => { for (const F of Hs.floors) { for (const d of F.doors) { const [pc, qc] = d.c;
          // both sides of a doorway: the first spot out from it where a walker fits (furniture can stand near a door)
          for (const s of [-1, 1]) { let best = null; for (const k of [0.9, 1.3, 0.65, 1.7]) for (const l of [0, 0.3, -0.3, 0.6, -0.6]) { if (best) break;
              const w = d.o === 'p' ? Hs.W(pc + l, qc + s * k) : Hs.W(pc + s * k, qc + l), m = d.o === 'p' ? Hs.W(pc + l, qc) : Hs.W(pc, qc + l);
              if (pass(V, ...w, ...w, F.f, 0.36, 1) && pass(V, ...m, ...w, F.f, 0.3, 1)) best = w; }
            N.push([...(best || (d.o === 'p' ? Hs.W(pc, qc + s * 0.9) : Hs.W(pc + s * 0.9, qc))), F.f]); } }
        for (const st of F.stairs) { const cc = st.ax === 'p' ? (st.q0 + st.q1) / 2 : (st.p0 + st.p1) / 2, out = (a) => st.ax === 'p' ? Hs.W(a, cc) : Hs.W(cc, a);
          const b = N.length; N.push([...out(st.bot - st.dir * 0.7), st.fb], [...out(st.top + st.dir * 0.7), st.fb + 1]); SE.push([b, b + 1, st.n * CELL * 1.3]); st.nodes = [b, b + 1]; SN[b] = SN[b + 1] = { Hs, st }; } }
      for (const [p, q] of [[-0.5, -0.5], [Hs.NI + 0.5, -0.5], [-0.5, Hs.NJ + 0.5], [Hs.NI + 0.5, Hs.NJ + 0.5]]) N.push([...Hs.W(p, q), 1]);
      // round the furniture: a node off each corner of a piece, where a walker fits
      for (const F of Hs.floors) for (const pc of [...F.furn.filter((u) => !u.flat), ...F.stairs, ...F.holes]) for (const [p, q] of [[pc.p0 - 0.45, pc.q0 - 0.45], [pc.p1 + 0.45, pc.q0 - 0.45], [pc.p0 - 0.45, pc.q1 + 0.45], [pc.p1 + 0.45, pc.q1 + 0.45]]) {
        const [x, y] = Hs.W(p, q); if (p < 0.5 || q < 0.5 || p > Hs.NI - 0.5 || q > Hs.NJ - 0.5 || !pass(V, x, y, x, y, F.f, 0.38, 1) || onStair(V, x, y, F.f)) continue;
        if (N.some((v) => v[2] === F.f && Math.hypot(v[0] - x, v[1] - y) < 3)) continue; N.push([x, y, F.f]); } });
    const n = N.length, D = [], NX = []; for (let i = 0; i < n; i++) { D.push(new Float64Array(n).fill(1e9)); NX.push(new Int16Array(n).fill(-1)); D[i][i] = 0; NX[i][i] = i; }
    const link = (i, j, d) => { D[i][j] = D[j][i] = d; NX[i][j] = j; NX[j][i] = i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (N[i][2] === N[j][2] && pass(V, N[i][0], N[i][1], N[j][0], N[j][1], N[i][2], 0.4, 1)) link(i, j, Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1]));
    for (const [a, b, d] of SE) link(a, b, d);
    for (let k = 0; k < n; k++) { const Dk = D[k]; for (let i = 0; i < n; i++) { const Di = D[i], dik = Di[k]; if (dik >= 1e9) continue; const Ni = NX[i], nik = Ni[k]; for (let j = 0; j < n; j++) { const d = dik + Dk[j]; if (d < Di[j]) { Di[j] = d; Ni[j] = nik; } } } }
    V.HNAV = { N, D, NX, SN, cache: new Map() }; return V; }
  // the stair an actor on floor f stands on: { Hs, st, p, q }, or null
  const onStair = (V, x, y, f) => { for (const Hs of V.HOUSES) { if (!near(Hs, x, y, x, y)) continue; const [p, q] = Hs.P(x, y);
      for (const F of Hs.floors) for (const st of F.stairs) if ((f === st.fb || f === st.fb + 1) && inR(st, p, q, 0.02)) return { Hs, st, p, q }; } return null; };
  /* where a walker at x,y on floor f heads for, to reach gx,gy on floor gf: null = straight there, else the next node on the
     shortest way through the doors and up or down the stairs */
  function via(V, x, y, gx, gy, f = 1, gf = 1) { const G = V.HNAV; if (!G) return null;
    const S = onStair(V, x, y, f); if (S) { if (gf === f && S.st.fb + (f > S.st.fb ? 1 : 0) === gf && pass(V, x, y, gx, gy, f)) return null;   // on the stairs: on up or back down
      const [b, t] = S.st.nodes, tgt = G.N[gf > S.st.fb ? t : b]; return [tgt[0], tgt[1]]; }
    if (f === gf && (pass(V, x, y, gx, gy, f, 0.3, 1) || (Math.hypot(gx - x, gy - y) < 70 && pass(V, x, y, gx, gy, f, 0.2)))) return null;   // nothing in the way (furniture included)
    const { N, D, NX } = G, n = N.length, key = f + ':' + gf + ':' + (x >> 5) + ',' + (y >> 5) + ',' + (gx >> 6) + ',' + (gy >> 6);
    let pair = G.cache.get(key);   // the best (first node, last node), cached per 32 px of start and 64 px of goal
    if (!pair) { const seen = (ax, ay, fl) => { for (const [m, fu] of [[0.3, 1], [0.36, 0], [0.2, 0], [0.05, 0]]) {   // the nodes in sight: clear of furniture, else past it (a walker hugging a wall: a thinner margin)
          const L = []; for (let i = 0; i < n; i++) if (N[i][2] === fl && Math.hypot(N[i][0] - ax, N[i][1] - ay) < 2000 && pass(V, ax, ay, N[i][0], N[i][1], fl, m, fu)) L.push(i); if (L.length) return L; } return []; };
      const from = seen(x, y, f), to = seen(gx, gy, gf);
      let best = 1e9; pair = [-1, -1]; for (const i of from) for (const j of to) { const d = Math.hypot(N[i][0] - x, N[i][1] - y) + D[i][j] + Math.hypot(N[j][0] - gx, N[j][1] - gy); if (d < best) { best = d; pair = [i, j]; } }
      if (G.cache.size > 4000) G.cache.clear(); G.cache.set(key, pair); }
    const [bi, bj] = pair; if (bi < 0) return null;
    // the next node after the first: straight there when nothing is in the way (up a stair: once at its foot), else the first node first
    const last = bi === bj, nx = last ? [gx, gy, gf] : N[NX[bi][bj]], db = Math.hypot(N[bi][0] - x, N[bi][1] - y);
    const inLine = () => { const sn = G.SN[bi]; if (!sn) return false; const { st } = sn, [pp, qq] = sn.Hs.P(x, y), c = st.ax === 'p' ? qq : pp, c0 = st.ax === 'p' ? st.q0 : st.p0, c1 = st.ax === 'p' ? st.q1 : st.p1; return c > c0 + 0.15 && c < c1 - 0.15; };   // in line with the stair
    return (nx[2] !== f ? db < 36 || inLine() : pass(V, x, y, nx[0], nx[1], f, 0.2, last ? 0 : 1)) ? [nx[0], nx[1]] : [N[bi][0], N[bi][1]]; }
  // after a step: which floor an actor is on (o.fl) and how high it is drawn (o.lift); on the stairs both follow the climb
  function track(V, o) { if (!V.HOUSES) return; const f = o.fl || 1, S = onStair(V, o.x, o.y, f);
    if (S) { const { st } = S, a = st.ax === 'p' ? S.p : S.q, prog = Math.max(0, Math.min(1, (a - st.bot) * st.dir / st.n)); o.fl = prog >= 0.85 ? st.fb + 1 : st.fb;   // the floor flips near the top: the whole flight stays in view while climbing
      o.lift = (st.fb - 1) * FH + prog * FH; o.stair = 1; return; }
    o.stair = 0; if (f > 1 && !at(V, o.x, o.y, f)) o.fl = 1; o.lift = ((o.fl || 1) - 1) * FH; }
  // which house (and room) a ground point is in on floor f: { h, room, i, j } (room −1: on a wall or a doorway), or null
  function at(V, x, y, f = 1) { if (!V.HOUSES) return null; for (let h = 0; h < V.HOUSES.length; h++) { const Hs = V.HOUSES[h], F = Hs.floors[f - 1]; if (!F) continue;
      const [p, q] = Hs.P(x, y), i = Math.floor(p), j = Math.floor(q); if (p < 0.5 - TW / 2 || q < 0.5 - TW / 2 || p > F.NI - 0.5 + TW / 2 || q > F.NJ - 0.5 + TW / 2) continue;
      const ch = F.at(i, j); if (ch === ' ') continue; return { h, room: F.room[j] ? F.room[j][i] : -1, i, j }; } return null; }

  // ---- a lab location to try houses out (not on the map): ?lab in the page URL, or HOUSE_LAB = 1 in node ----
  const PLANS = {
    cottage: [   // one floor: kitchen with a dining table, bedroom, living room with a fireplace; the front door with a porch on the front wall
      '##W######W###',
      '#fkkoi#mbb.w#',
      '#.xTTx#.bb.w#',
      '#.xTTx#....c#',
      '#.....#.....#',
      '#OO######D###',
      '#...rr.vv.hh#',
      '#F..rr.CC..p#',
      '#F.a...ss.a.#',
      '#W##D###WW#W#'],
    twostorey: { floors: [
      [ '##W###W###W##',   // kitchen and dining room, living room with the stairs up along the back wall, bathroom
        '#fkoki#4321.#',
        '#.....#4321.#',
        '#.xTTx#.....#',
        '#.xTTxO.sC.v#',
        '#H....O.sC.v#',
        '###D###.rr.p#',
        '#uu.n#..rr..#',
        '#....#.....a#',
        '#lj..#......#',
        '#W#######D#W#'],
      [ '##W###W###W##',   // the landing, two bedrooms, a bathroom, the stairs on up to the attic
        '#bb.w#.....h#',
        '#bb..D......#',
        '#m..c#.1234.#',
        '######D####D#',
        '#w.mbb.#nlj.#',
        '#w..bb.#....#',
        '#..rr..#u...#',
        '#..rr..#u..z#',
        '#.M....#...z#',
        '##W#W###W#W##'] ],
      attic: [
        '#############',
        '#qq..ee..g.y#',
        '#qq.........#',
        '#...........#',
        '#...........#',
        '#g....S.....#',
        '#...........#',
        '#..........q#',
        '#.c........q#',
        '#...........#',
        '#############'] },
    /* more fillings (willy.md §13ya): a hunter's cabin, a garage workshop, a small clinic */
    cabin: [   // one room to live in and a kitchen corner, a bathroom behind a door
      '###W##W###',
      '#bb.m#nul#',
      '#bb..#...#',
      '#....##D##',
      '#a.......#',
      '#..rr...o#',
      '#..rr....#',
      '#h....x..#',
      '#h...xtt.#',
      '###D###W##'],
    garage: [   // a workshop: the bench and shelves along the back, tyres and barrels, a safe in the corner, a wide open door
      '##W####W###',
      '#eee.hh..S#',
      '#.........#',
      '#yy.......#',
      '#yy.......#',
      '#.........#',
      '#q.....g.g#',
      '#q........#',
      '##OOO###W##'],
    clinic: [   // a ward with beds, the doctor's room with a desk and a cabinet, a washroom
      '##W###W###W##',
      '#bb.bb.#nH.l#',
      '#bb.bb.#....#',
      '#......##D###',
      '#.....m.....#',
      '#bb.bb......#',
      '#bb.bb.#.tt.#',
      '#......#.tt.#',
      '#c.....#x..p#',
      '###D#######W#'] };
  const labV = () => ({ name: 'HOUSE LAB', tier: 1, mood: 'evening', ground: 'ground_suburb', patch: 'asphalt_patch',
    WORLD: { x0: 0, y0: 0, x1: 6000, y1: 3800 }, START: [3000, 3500], TRUCK: [400, 3500],
    HOUSES: [   // the same plans at different angles (willy.md §13ya: houses stand at any angle)
      compile(PLANS.cottage, 1100, 500, { id: 'cottage45', rot: 45 }),
      compile(PLANS.cottage, 2300, 600, { id: 'cottage0', rot: 0, tint: [0.78, 0.72, 0.55] }),
      compile(PLANS.twostorey, 5300, 900, { id: 'twostorey135', rot: 135, ext: 'brick', tint: [0.62, 0.36, 0.28], roof: [0.3, 0.32, 0.36] }),
      compile(PLANS.cottage, 1500, 1750, { id: 'cottage90', rot: 90, tint: [0.66, 0.78, 0.66] }),
      compile(PLANS.twostorey, 4300, 2750, { id: 'twostorey180', rot: 180, tint: [0.74, 0.7, 0.78], roof: [0.36, 0.22, 0.2] }),
      compile(PLANS.cabin, 3300, 1250, { id: 'cabin45', rot: 45, tint: [0.7, 0.55, 0.4], roof: [0.3, 0.26, 0.22] }),
      compile(PLANS.garage, 700, 2900, { id: 'garage0', rot: 0, ext: 'brick', tint: [0.6, 0.6, 0.62], roof: [0.3, 0.32, 0.36] }),
      compile(PLANS.clinic, 5550, 2200, { id: 'clinic90', rot: 90, tint: [0.9, 0.9, 0.86], roof: [0.5, 0.2, 0.18] })],
    MIX: { shambler: 100 }, CONT: [], DECOR: [], TREES: [[300, 300, 1], [5800, 300, 1.1], [5800, 3600, 1], [200, 3000, 1]] });
  const lab = () => { const V = labV(); V.ZONES = V.HOUSES.map((Hs) => [...Hs.W(Hs.NI / 2 + 0.5, Hs.NJ - 2), 10, 1]); return V; };
  if (root.HOUSE_LAB || (typeof location !== 'undefined' && /[?&]lab\b/.test(location.search || ''))) (root.LOC_DEFS = root.LOC_DEFS || {}).lab = lab;

  // ===================== render (browser) =====================
  const FS = {
    hfloor: `uniform vec2 u_off; uniform vec2 u_sz; uniform float u_mat; uniform vec3 u_tint; uniform float u_a;
void main(){ vec2 p = u_off + v_uv * u_sz; vec3 c;
  if (u_mat < 0.5) { float row = floor(p.y / 16.0), fy = fract(p.y / 16.0), Lb = 150.0, off = hash(vec2(row, 3.1)) * Lb, bx = floor((p.x + off) / Lb), fx = fract((p.x + off) / Lb), v = hash(vec2(bx, row));
    c = u_tint * (0.8 + 0.3 * v) * (0.9 + 0.14 * vnoise(vec2(p.x * 0.06, p.y * 0.9) + v * 10.0));
    c *= 0.62 + 0.38 * smoothstep(0.0, 0.1, fy) * smoothstep(1.0, 0.9, fy); c *= 0.72 + 0.28 * smoothstep(0.0, 0.015, fx) * smoothstep(1.0, 0.985, fx); }
  else if (u_mat < 1.5) { vec2 q = p / 32.0, id = floor(q), f = fract(q); float chk = mod(id.x + id.y, 2.0);
    c = mix(u_tint, u_tint * 0.6, chk) * (0.94 + 0.08 * hash(id)); float g = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); c *= mix(0.62, 1.0, smoothstep(0.02, 0.06, g)); }
  else if (u_mat < 2.5) { c = u_tint * (0.86 + 0.16 * fbm(p * 0.08)) * (0.95 + 0.1 * hash(floor(p * 0.7))); }
  else { c = u_tint * (0.8 + 0.22 * fbm(p * 0.02) + 0.06 * hash(floor(p))); }
  c *= 0.84 + 0.16 * fbm(p * 0.006 + 3.0); o = vec4(c * u_a, u_a); }`,
    // a vertical face: v_uv.x along it (u_len px), v_uv.y up (u_h px); mats: 0 siding, 1 wallpaper, 2 brick, 3 wood door, 4 flat colour
    hwall: `uniform float u_len; uniform float u_off; uniform float u_h; uniform float u_full; uniform float u_mat; uniform vec3 u_tint; uniform float u_a; uniform float u_win; uniform float u_tri; uniform float u_shade;
void main(){ if (u_tri > 0.5 && v_uv.x + v_uv.y > 1.0) discard; float x = u_off + v_uv.x * u_len, hy = v_uv.y * u_h; vec3 c;
  if (u_mat < 0.5) { float b = hy / 17.0, f = fract(b); c = u_tint * (0.9 + 0.1 * hash(vec2(floor(b), floor(x / 230.0)))); c *= mix(0.66, 1.0, smoothstep(0.0, 0.3, 1.0 - f)); c *= 0.86 + 0.14 * fbm(vec2(x * 0.01, hy * 0.02)); }
  else if (u_mat < 1.5) { float s = fract(x / 30.0); c = u_tint * (0.93 + 0.07 * step(0.5, s)) * (0.92 + 0.08 * fbm(vec2(x * 0.02, hy * 0.02))); if (hy < 12.0) c = vec3(0.84, 0.8, 0.72) * (hy < 2.5 ? 0.6 : 1.0); }
  else if (u_mat < 2.5) { float rh = 13.0, r = floor(hy / rh), bx = (x + mod(r, 2.0) * 20.0) / 40.0; vec2 f = vec2(fract(bx), fract(hy / rh));
    c = u_tint * (0.8 + 0.25 * hash(vec2(floor(bx), r))); float m = min(min(f.x, 1.0 - f.x) * 40.0, min(f.y, 1.0 - f.y) * rh); c = mix(vec3(0.62, 0.58, 0.52), c, smoothstep(0.8, 1.8, m)); }
  else if (u_mat < 3.5) { c = u_tint * (0.86 + 0.14 * vnoise(vec2(x * 0.3, hy * 0.02))); float px = v_uv.x, py = v_uv.y;
    float pan = step(0.14, px) * step(px, 0.86) * (step(0.1, py) * step(py, 0.42) + step(0.52, py) * step(py, 0.88)); c *= 1.0 - 0.14 * pan; if (px > 0.8 && px < 0.86 && py > 0.45 && py < 0.5) c = vec3(0.9, 0.78, 0.4); }
  else { c = u_tint; }
  if (u_win > 0.5 && u_full > 0.0) { float wy = hy / u_full; vec2 w = vec2(v_uv.x, wy); vec2 lo = vec2(0.2, 0.36), hi = vec2(0.8, 0.8);
    if (all(greaterThan(w, lo - vec2(0.04, 0.03))) && all(lessThan(w, hi + vec2(0.04, 0.03)))) { c = vec3(0.93, 0.91, 0.85);
      if (all(greaterThan(w, lo)) && all(lessThan(w, hi))) { vec2 g = (w - lo) / (hi - lo); c = mix(vec3(0.22, 0.32, 0.44), vec3(0.08, 0.11, 0.18), g.y);
        if (abs(g.x - 0.5) < 0.035 || abs(g.y - 0.5) < 0.04) c = vec3(0.93, 0.91, 0.85); if (abs(g.x - g.y * 0.6 - 0.1) < 0.05) c += 0.08; } } }
  c *= mix(0.62, 1.0, smoothstep(0.0, 24.0, hy)); c *= u_shade; o = vec4(c * u_a, u_a); }`,
    hroof: `uniform vec2 u_sz; uniform vec3 u_tint; uniform float u_a; uniform float u_shade;
void main(){ vec2 p = v_uv * u_sz; float rh = 18.0, r = floor(p.y / rh), bx = (p.x + mod(r, 2.0) * 15.0) / 30.0; vec2 f = vec2(fract(bx), fract(p.y / rh));
  vec3 c = u_tint * (0.78 + 0.3 * hash(vec2(floor(bx), r))); c *= mix(0.55, 1.0, smoothstep(0.0, 0.35, 1.0 - f.y)); c *= mix(0.74, 1.0, smoothstep(0.0, 0.07, min(f.x, 1.0 - f.x)));
  c *= 0.8 + 0.26 * fbm(p * 0.01); c = mix(c, vec3(0.3, 0.36, 0.18), 0.22 * smoothstep(0.55, 0.8, fbm(p * 0.02 + 7.0))); c *= u_shade; o = vec4(c * u_a, u_a); }` };
  const FLOORK = { living: [0, [0.62, 0.43, 0.27]], bed: [2, [0.52, 0.57, 0.68]], kitchen: [1, [0.88, 0.86, 0.8]], bath: [1, [0.74, 0.84, 0.86]], garage: [3, [0.52, 0.52, 0.5]], attic: [0, [0.56, 0.44, 0.32]] };
  const PAPER = { living: [0.76, 0.68, 0.52], bed: [0.64, 0.7, 0.76], kitchen: [0.8, 0.76, 0.58], bath: [0.68, 0.8, 0.78], garage: [0.58, 0.57, 0.54], attic: [0.6, 0.48, 0.34] };
  const ST8 = {};   // per house: roof fade, each wall piece's height, each door's swing
  let E = null;     // this frame's render context (L, G, sx, sy, …)
  const prog = (n) => E.G.program('h_' + n, FS[n]);
  const S2 = (Hs, p, q, z = 0) => { const [x, y] = Hs.W(p, q); return [E.sx(x), E.sy(y) - z]; };   // plan → screen
  const quad = (P, U, O, a, b) => E.G.draw(P, U, [a[0], a[1], 0, b[0], b[1], 0, O[0], O[1], 1]);   // unit square → O + u·a + v·b
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const flat = (col, Op, Ap, Bp, al = 1) => quad(E.L.P.solid, { u_col: col, u_a: al }, Op, sub(Ap, Op), sub(Bp, Op));
  // a vertical face standing on the ground segment a→b (plan), from z0 up h px
  const face = (Hs, a, b, z0, h, U) => { if (h < 0.5) return; const O = S2(Hs, a[0], a[1], z0), Bt = S2(Hs, b[0], b[1], z0);
    quad(prog('hwall'), Object.assign({ u_len: Math.hypot(Bt[0] - O[0], Bt[1] - O[1]), u_off: 0, u_h: h, u_full: 0, u_win: 0, u_tri: 0, u_shade: 1, u_a: 1 }, U), O, sub(Bt, O), [0, -h]); };
  // a box on the floor (plan rect, z0…z1): the front-left face (q+), the front-right face (p+), the top
  const box = (Hs, r, z0, z1, top, fl, fr, al = 1) => { const { p0, p1, q0, q1 } = r, qs = Hs.vq >= 0 ? q1 : q0, ps = Hs.vp >= 0 ? p1 : p0;   // the faces the camera sees
    if (Hs.vq) flat(fl, S2(Hs, p0, qs, z0), S2(Hs, p1, qs, z0), S2(Hs, p0, qs, z1), al); if (Hs.vp) flat(fr, S2(Hs, ps, q0, z0), S2(Hs, ps, q1, z0), S2(Hs, ps, q0, z1), al);
    flat(top, S2(Hs, p0, q0, z1), S2(Hs, p1, q0, z1), S2(Hs, p0, q1, z1), al); };
  const shade = (c, k) => c.map((v) => v * k);
  const frontY = (Hs, r) => Math.max(...[[r.p0, r.q0], [r.p1, r.q0], [r.p0, r.q1], [r.p1, r.q1]].map(([p, q]) => Hs.W(p, q)[1]));   // a footprint's nearest point (sort key)

  // a floor's slab (the ground floor: in the ground pass; upper floors: one item in the band): the quarters of wall cells take
  // the floor of the room they look into; a stairwell from below is a dark hole with the top steps in it
  function slab(Hs, F, z) { const P = prog('hfloor'), rk = (i, j) => (F.room[j] && F.room[j][i] >= 0) ? F.room[j][i] : -1;
    for (let j2 = 0; j2 < F.NJ * 2; j2++) { let run = null; const flush = () => { if (run && run.r >= 0) { const [m, tint] = FLOORK[F.rooms[run.r].kind] || FLOORK.living, p0 = run.a / 2, p1 = run.b / 2, q0 = j2 / 2, q1 = q0 + 0.5;
          const O = S2(Hs, p0, q0, z); quad(P, { u_off: [p0 * 64, q0 * 64], u_sz: [(p1 - p0) * 64, 32], u_mat: m, u_tint: tint, u_a: 1 }, O, sub(S2(Hs, p1, q0, z), O), sub(S2(Hs, p0, q1, z), O)); } run = null; };
      for (let i2 = 0; i2 <= F.NI * 2; i2++) { const i = i2 >> 1, j = j2 >> 1, di = i2 & 1 ? 1 : -1, dj = j2 & 1 ? 1 : -1;
        let r = i2 >= F.NI * 2 || F.at(i, j) === ' ' ? -2 : rk(i, j); if (r === -1) r = [rk(i + di, j), rk(i, j + dj), rk(i + di, j + dj)].find((v) => v >= 0) ?? -1;
        if (F.holes.some((st) => inR(st, i + 0.25 + (i2 & 1) * 0.5, j + 0.25 + (j2 & 1) * 0.5))) r = -3;
        if (run && run.r === r) run.b = i2 + 1; else { flush(); run = { r, a: i2, b: i2 + 1 }; } } flush(); }
    for (const st of F.holes) { flat([0.05, 0.04, 0.04], S2(Hs, st.p0, st.q0, z), S2(Hs, st.p1, st.q0, z), S2(Hs, st.p0, st.q1, z)); stairs(Hs, st, 0.75); }
    for (const p of F.furn) if (p.flat) furn(Hs, F, p, z); }
  function floors(V, ST, e) { if (!V.HOUSES) return; E = e; V.HOUSES.forEach((Hs) => { if (E.sx(Hs.X1) < -100 || E.sx(Hs.X0) > E.W + 100 || E.sy(Hs.Y1) < -100 || E.sy(Hs.Y0) > E.H + 100) return;
    slab(Hs, Hs.floors[0], 0); for (const d of Hs.floors[0].doors) if (d.front && d.leaf) porch(Hs, d); }); }
  // the porch in front of an outside door: a wooden deck, its edge, a doormat (the lamp over the door comes with the walls)
  function porch(Hs, d) { const WD = [0.56, 0.4, 0.26], o = d.out, line = d.o === 'p' ? d.j + 0.5 : d.i + 0.5, a = line + o * TW / 2, b = line + o * 1.6, m0 = line + o * 0.3, m1 = line + o * 0.95;
    const R = (u0, u1, v0, v1) => d.o === 'p' ? [[u0, v0], [u1, v0], [u0, v1]] : [[v0, u0], [v0, u1], [v1, u0]], c0 = d.o === 'p' ? d.i : d.j;
    const pl = (col, u0, u1, v0, v1) => { const [P0, P1, P2] = R(u0, u1, v0, v1); flat(col, S2(Hs, ...P0), S2(Hs, ...P1), S2(Hs, ...P2)); };
    pl(WD, c0 - 0.7, c0 + 1.7, a, b); for (let k = 1; k < 6; k++) pl(shade(WD, 0.75), c0 - 0.7 + k * 0.4, c0 - 0.67 + k * 0.4, a, b);   // a deck of boards
    pl([0.55, 0.22, 0.16], c0 + 0.1, c0 + 0.9, m0, m1); }   // the doormat

  // stairs: steps from the foot up to the next floor and a rail on the open side; from > 0 draws only the top part (seen from upstairs)
  function stairs(Hs, st, from = 0) { const K = st.n * 3, WD = [0.6, 0.43, 0.27], z0 = (st.fb - 1) * FH;
    const ctr = (k) => { const a = st.bot + st.dir * st.n * (k + 0.5) / K, c = st.ax === 'p' ? (st.q0 + st.q1) / 2 : (st.p0 + st.p1) / 2; return st.ax === 'p' ? Hs.W(a, c)[1] : Hs.W(c, a)[1]; };
    const order = []; for (let k = 0; k < K; k++) order.push(k); order.sort((a, b) => ctr(a) - ctr(b));   // back to front
    for (const k of order) { if (k / K < from) continue; const a = st.bot + st.dir * st.n * k / K, b = st.bot + st.dir * st.n * (k + 1) / K, lo = Math.min(a, b), hi = Math.max(a, b);
      const r = st.ax === 'p' ? { p0: lo, p1: hi, q0: st.q0 + 0.05, q1: st.q1 - 0.05 } : { q0: lo, q1: hi, p0: st.p0 + 0.05, p1: st.p1 - 0.05 };
      box(Hs, r, z0 + FH * from, z0 + FH * (k + 1) / K, shade(WD, 1.05), shade(WD, 0.72), shade(WD, 0.85)); }
    if (!from) for (const rl of st.rail) { const c = st.ax === 'p' ? (rl.q0 + rl.q1) / 2 : (rl.p0 + rl.p1) / 2, pt = (a, z) => st.ax === 'p' ? S2(Hs, a, c, z) : S2(Hs, c, a, z);
      for (let k = 0; k <= st.n; k++) { const a = st.bot + st.dir * k, P0 = pt(a, z0 + FH * k / st.n), P1 = pt(a, z0 + FH * k / st.n + 90); flat([0.4, 0.27, 0.17], P1, [P1[0] + 6, P1[1]], P0); }
      const A0 = pt(st.bot, z0 + 90), A1 = pt(st.top, z0 + FH + 90); flat([0.36, 0.24, 0.15], A0, A1, [A0[0], A0[1] + 8]); } }

  // the same stairs as y-sorted bits: each step keyed by its back edge (whoever stands on a step is drawn after it and before the
  // steps in front of it), each rail segment by its middle
  function stairBits(Hs, st, Y) { const K = st.n * 3, WD = [0.6, 0.43, 0.27], z0 = (st.fb - 1) * FH;
    for (let k = 0; k < K; k++) { const a = st.bot + st.dir * st.n * k / K, b = st.bot + st.dir * st.n * (k + 1) / K, lo = Math.min(a, b), hi = Math.max(a, b);
      const r = st.ax === 'p' ? { p0: lo, p1: hi, q0: st.q0 + 0.05, q1: st.q1 - 0.05 } : { q0: lo, q1: hi, p0: st.p0 + 0.05, p1: st.p1 - 0.05 };
      const back = Math.min(...[[r.p0, r.q0], [r.p1, r.q0], [r.p0, r.q1], [r.p1, r.q1]].map(([p, q]) => Hs.W(p, q)[1]));
      Y.push([back - 0.5, () => { const zt = z0 + FH * (k + 1) / K; box(Hs, r, z0, zt, shade(WD, 1.05), shade(WD, 0.72), shade(WD, 0.85));   // solid down to the floor: a staircase, not floating treads
        const qs = Hs.vq >= 0 ? r.q1 : r.q0, ps = Hs.vp >= 0 ? r.p1 : r.p0, NS = shade(WD, 0.45);   // the nosing of each tread on the faces the camera sees
        if (Hs.vq) flat(NS, S2(Hs, r.p0, qs, zt), S2(Hs, r.p1, qs, zt), S2(Hs, r.p0, qs, zt - 4));
        if (Hs.vp) flat(shade(NS, 0.9), S2(Hs, ps, r.q0, zt), S2(Hs, ps, r.q1, zt), S2(Hs, ps, r.q0, zt - 4)); }]); }
    for (const rl of st.rail) { const c = st.ax === 'p' ? (rl.q0 + rl.q1) / 2 : (rl.p0 + rl.p1) / 2, gp = (a) => st.ax === 'p' ? [a, c] : [c, a], pt = (a, z) => S2(Hs, ...gp(a), z);
      for (let k = 0; k <= st.n; k++) { const a = st.bot + st.dir * k, a1 = st.bot + st.dir * Math.min(st.n, k + 1), ym = (Hs.W(...gp(a))[1] + Hs.W(...gp(a1))[1]) / 2;
        Y.push([ym + 0.2, () => { const P0 = pt(a, z0 + FH * k / st.n), P1 = pt(a, z0 + FH * k / st.n + 90); flat([0.4, 0.27, 0.17], P1, [P1[0] + 6, P1[1]], P0);
          if (k < st.n) { const A0 = pt(a, z0 + FH * k / st.n + 90), A1 = pt(a1, z0 + FH * (k + 1) / st.n + 90); flat([0.36, 0.24, 0.15], A0, A1, [A0[0], A0[1] + 8]); } }]); } } }

  // a piece of furniture: a sprite from the farm houses when there is one (flipped to face into the room), else a stand-in
  function furn(Hs, F, p, z, al = 1) { const { L, G } = E;
    FURNI.draw({ prog: (n, fs) => G.program('h_' + n, fs), draw: (P, U, O, a, b) => quad(P, U, O, a, b), S2: (pp, qq, zz) => S2(Hs, pp, qq, zz), vp: Hs.vp, vq: Hs.vq,
      sc: Math.hypot(Hs.U[0], 2 * Hs.U[1]), al, t: E.GT, glow: (x, y, r, c, a, k) => L.glow(x, y, r, c, a, k) }, p, z);
    if (!p.flat && p.ch === 'F') { const c = S2(Hs, (p.p0 + p.p1) / 2, (p.q0 + p.q1) / 2, z + 40), fl = 0.75 + 0.25 * Math.sin(E.GT * 9) * Math.sin(E.GT * 5.3 + 1);
      L.glow(c[0], c[1], 150, [1, 0.6, 0.25], 0.22 * fl * al, 3); }   // the fire lights the room, flickering
    if (!p.flat && p.D.safe) { const c = S2(Hs, (p.p0 + p.p1) / 2, (p.q0 + p.q1) / 2, z + 110); L.glow(c[0], c[1], 40, [1, 0.85, 0.4], 0.12 + 0.08 * Math.sin(E.GT * 3), 2); } }

  /* the y-sorted band: wall pieces, door leaves, stairs, furniture, upper floors, the roof. Inside, every piece in front of the hero
     drops to LOW; floors above the hero are not drawn; floors below show only their outside walls */
  function band(V, ST, e) { if (!V.HOUSES) return; E = e; const { L, Y, GT } = E, dt = Math.min(0.1, Math.max(0, GT - (ST8.t ?? GT))); ST8.t = GT;
    const hf = ST.fl || 1, me = at(V, ST.x, ST.y, hf) || (ST.stair ? at(V, ST.x, ST.y, Math.max(1, hf - 1)) : null);
    V.HOUSES.forEach((Hs, hi) => { if (E.sx(Hs.X1) < -150 || E.sx(Hs.X0) > E.W + 150 || E.sy(Hs.Y1) < -150 || E.sy(Hs.Y0) - Hs.floors.length * FH - RH > E.H + 150) return;
      const s8 = ST8[hi] || (ST8[hi] = { roof: 1, hp: {}, door: {}, fu: {}, ct: {} }), inside = !!me && me.h === hi, ease = (v, to, k) => v + (to - v) * Math.min(1, dt * k);
      const behind = !inside && ST.x > Hs.X0 - 40 && ST.x < Hs.X1 + 40 && ST.y < (Hs.Y0 + Hs.Y1) / 2 + 20 && ST.y > Hs.Y0 - 3 * FH;
      s8.roof = ease(s8.roof, inside ? 0 : behind ? 0.45 : 1, 7); const roofA = s8.roof;
      const kindAt = (F, i, j) => { const r = F.room[j] && F.room[j][i]; return r >= 0 ? F.rooms[r].kind : null; };
      /* the Sims cutaway, but only where it is needed: a wall piece (a door leaf, a tall piece of furniture) in front of the hero on his
         floor drops (fades) only while it actually covers him on screen; side walls that hide nothing stay up */
      const hX = E.sx(ST.x), hY = E.sy(ST.y) - (ST.lift || 0), HB = [hX - 48, hY - 165, hX + 48, hY + 10];
      const hits = (pts) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        return x1 > HB[0] && x0 < HB[2] && y1 > HB[1] && y0 < HB[3]; };
      const quadPts = (A, B, z, h) => [S2(Hs, ...A, z), S2(Hs, ...B, z), S2(Hs, ...A, z + h), S2(Hs, ...B, z + h)];
      /* a piece hides the hero when its footprint comes into the strip of ground just in front of him (toward the camera, as deep
         as the piece is tall, as wide as his body): that part of it stands up over him on screen */
      const hides = (r, ht) => { for (let dy = 6; dy <= ht; dy += 10) for (let dx = -26; dx <= 26; dx += 13) { const [pp, qq] = Hs.P(ST.x + dx, ST.y + dy);
          if (pp > r.p0 && pp < r.p1 && qq > r.q0 && qq < r.q1) return true; } return false; };
      const cut = (F, y, pts) => inside && F.f === hf && y > ST.y - 6 && hits(pts);
      const hOf = (key, F, c) => { const v = s8.hp[key] ?? F.wh, to = c ? Math.min(LOW, F.wh) : F.wh; return (s8.hp[key] = ease(v, to, 9)); };
      const CAP = [0.32, 0.27, 0.24], vis = (o) => o === 'p' ? Hs.vq : Hs.vp, FRONT = (F, i, j, o) => vis(o) !== 0 && (o === 'p' ? F.at(i, j + vis(o)) : F.at(i + vis(o), j)) === ' ';
      Hs.floors.forEach((F) => { const z = F.z, mode = !inside ? 'out' : F.f < hf ? 'out' : F.f === hf ? 'in' : 'none';
        if (mode === 'none' || (!inside && F.attic)) return;
        // a floor below the hero's (seen from upstairs): under everything, so its walls never cover anyone up here
        const KY = inside && F.f < hf ? (k) => Hs.Y0 - 6 + (k - Hs.Y0) / (Hs.Y1 - Hs.Y0 + 400) : (k) => k;
        if (mode === 'in' && F.f > 1) Y.push([Hs.Y0 - 1, () => slab(Hs, F, z)]);   // an upper floor: its slab under everything on it
        // walls: one piece per cell; outside only the walls that face the street
        /* inside, on the hero's floor: the outside walls that face the camera (the front of the storey) are down whole; any other wall
           comes down a whole run at a time, and only if some of it covers the hero */
        for (const r of F.runs) { const along = r.o === 'p'; let rc = false;
          if (mode === 'in' && F.f === hf) for (let k = along ? r.i0 : r.j0; k <= (along ? r.i1 : r.j1) && !rc; k++) { const vs = vis(r.o), a0 = Math.max(along ? r.r.p0 : r.r.q0, k), a1 = Math.min(along ? r.r.p1 : r.r.q1, k + 1);
            const fc = (along ? r.j + 0.5 : r.i + 0.5) + (vs || 1) * TW / 2, g = (a) => along ? [a, fc] : [fc, a], gy = Math.max(Hs.W(...g(a0))[1], Hs.W(...g(a1))[1]);
            rc = FRONT(F, along ? k : r.i, along ? r.j : k, r.o) || cut(F, gy, quadPts(g(a0), g(a1), z, F.wh)); }
          // a wall seen edge-on (90°, 180°…) hides nothing: it stays put; and a run that came down stays down a moment (no flicker)
          if (!vis(r.o) && !(mode === 'in' && F.f === hf && FRONT(F, along ? r.i0 : r.i, along ? r.j : r.j0, r.o))) rc = false;
          { const rk = 'f' + F.f + r.o + (along ? r.i0 + '_' + r.j : r.i + '_' + r.j0); if (rc) s8.ct[rk] = E.GT; else if (E.GT - (s8.ct[rk] ?? -9) < 0.6) rc = true; }
          for (let k = along ? r.i0 : r.j0; k <= (along ? r.i1 : r.j1); k++) { const i = along ? k : r.i, j = along ? r.j : k, ext = FRONT(F, i, j, r.o);
            if (mode === 'out' && !ext) continue;
            const vs = vis(r.o), ve = vis(along ? 'q' : 'p');   // the face the camera sees, and which end of the run it sees
            const a0 = Math.max(along ? r.r.p0 : r.r.q0, k), a1 = Math.min(along ? r.r.p1 : r.r.q1, k + 1), c = along ? r.j + 0.5 : r.i + 0.5, fc = c + (vs || 1) * TW / 2, bc = c - (vs || 1) * TW / 2;
            const g = (a, cc) => along ? [a, cc] : [cc, a], gy = Math.max(Hs.W(...g(a0, fc))[1], Hs.W(...g(a1, fc))[1]), key = KY(gy + 0.3);
            const kk = 'f' + F.f + r.o + i + '_' + j, h = mode === 'out' ? F.wh : hOf(kk, F, rc || (mode === 'in' && F.f === hf && ext)), win = F.at(i, j) === 'W', kd = kindAt(F, along ? i : i + (vs || 1), along ? j + (vs || 1) : j);
            const mat = kd && !ext ? 1 : Hs.ext === 'brick' ? 2 : 0, tint = kd && !ext ? PAPER[kd] : Hs.tint, sh = along ? 0.88 : 1;
            const endA = (along ? F.at(i + ve, j) : F.at(i, j + ve)) === 'D' ? null : ve > 0 && k === (along ? r.i1 : r.j1) ? a1 : ve < 0 && k === (along ? r.i0 : r.j0) ? a0 : null;   // (a door's jamb carries on past this end)
            Y.push([key, () => { if (vs) face(Hs, g(a0, fc), g(a1, fc), z, h, { u_mat: mat, u_tint: tint, u_off: a0 * CELL, u_len: (a1 - a0) * CELL, u_win: win ? 1 : 0, u_full: F.wh, u_shade: sh });
              if (endA !== null) face(Hs, g(endA, c - TW / 2), g(endA, c + TW / 2), z, h, { u_mat: 4, u_tint: shade(tint, 0.75) });
              flat(CAP, S2(Hs, ...g(a0, bc), z + h), S2(Hs, ...g(a1, bc), z + h), S2(Hs, ...g(a0, fc), z + h)); }]); } }
        // the trim between storeys, outside
        if (F.f > 1 && mode === 'out') { const lo = 0.5 - TW / 2, qf = Hs.vq >= 0 ? Hs.NJ - 0.5 + TW / 2 : lo, pf = Hs.vp >= 0 ? Hs.NI - 0.5 + TW / 2 : lo, pa = Hs.NI - 0.5 + TW / 2, qa = Hs.NJ - 0.5 + TW / 2;
          Y.push([KY(Hs.Y1 + 0.4), () => { if (Hs.vq) flat(Hs.trim, S2(Hs, lo, qf, z), S2(Hs, pa, qf, z), S2(Hs, lo, qf, z - 14)); if (Hs.vp) flat(shade(Hs.trim, 0.85), S2(Hs, pf, lo, z), S2(Hs, pf, qa, z), S2(Hs, pf, lo, z - 14)); }]); }
        /* doorways: a lintel over every one (so a doorway reads as a doorway, not a gap in the wall), and a door leaf, a slab with some
           thickness hinged at one side of the opening, that swings away from the camera (into the room behind the wall) while
           someone on this floor is near: it never hangs across whoever walks through */
        const who = [[ST.x, ST.y, hf], ...(ST.dog ? [[ST.dog.x, ST.dog.y, ST.dog.fl || 1]] : []), ...ST.z.filter((q) => q.deadT < 0).map((q) => [q.x, q.y, q.fl || 1])];
        F.doors.forEach((d, di) => { const seen = d.out !== 0 && d.out === vis(d.o); if (mode === 'out' && !seen) return;
          const along = d.o === 'p', line = along ? d.j + 0.5 : d.i + 0.5, s0 = d.leaf ? (along ? d.i : d.j) : (along ? d.i : d.j) - 0.5 + TW / 2, s1 = d.leaf ? s0 + 1 : (along ? d.i : d.j) + d.n + 0.5 - TW / 2, P = (a, cc) => along ? [a, cc] : [cc, a];
          const vs = vis(d.o) || 1, far = -vs, fc = line + vs * TW / 2, bc = line - vs * TW / 2, [dx, dy] = Hs.W(...d.c), kk = 'f' + F.f + 'd' + di;
          const gy = Math.max(Hs.W(...P(s0, fc))[1], Hs.W(...P(s1, fc))[1]), c = mode === 'in' && F.f === hf && (d.out !== 0 && d.out === vis(d.o) || cut(F, gy, quadPts(P(s0, fc), P(s1, fc), z, F.wh))), lh = hOf(kk + 'l', F, c);
          // the jambs: short pieces of wall either side of a door, drawn like the wall (they come down with it)
          { const ext = d.out !== 0 && d.out === vis(d.o), jh = mode === 'out' ? F.wh : hOf(kk + 'j', F, c), kd = kindAt(F, along ? d.i : d.i + vs, along ? d.j + vs : d.j);
            const mat = kd && !ext ? 1 : Hs.ext === 'brick' ? 2 : 0, tint = kd && !ext ? PAPER[kd] : Hs.tint;
            for (const jb of d.jambs) { const A = P(jb.a0, fc), B = P(jb.a1, fc), ky = Math.max(Hs.W(...A)[1], Hs.W(...B)[1]) + 0.3;
              Y.push([KY(ky), () => { if (vis(d.o)) face(Hs, A, B, z, jh, { u_mat: mat, u_tint: tint, u_off: jb.a0 * CELL, u_len: (jb.a1 - jb.a0) * CELL, u_win: 0, u_full: F.wh, u_shade: along ? 0.88 : 1 });
                const e = jb.a0 > s0 ? jb.a0 : jb.a1;   // the end that faces into the doorway, if the camera sees it
                if ((jb.a0 > s0 ? -1 : 1) === vis(along ? 'q' : 'p')) face(Hs, P(e, line - TW / 2), P(e, line + TW / 2), z, jh, { u_mat: 4, u_tint: shade(tint, 0.75) });
                flat(CAP, S2(Hs, ...P(jb.a0, bc), z + jh), S2(Hs, ...P(jb.a1, bc), z + jh), S2(Hs, ...P(jb.a0, fc), z + jh)); }]); } }
          // the doorway stays an empty gap in the wall (no lintel); an outside door gets a lamp beside it
          if (seen && d.leaf && lh > F.wh * 0.9) Y.push([KY(gy + 0.3), () => { const lp = S2(Hs, ...P(s1 + 0.25, fc + vs * 0.02), z + F.wh * 0.78); L.glow(lp[0], lp[1], 90, [1, 0.8, 0.45], 0.35, 3); L.solid(lp[0] - 5, lp[1] - 8, 10, 14, [1, 0.92, 0.7]); }]);
          if (!d.leaf) return;
          const nearby = who.some(([x, y, f]) => f === F.f && Math.hypot(x - dx, y - dy) < 125), a = s8.door[kk] = ease(s8.door[kk] || 0, nearby ? 1 : 0, 6), ang = vis(d.o) ? a * Math.PI / 2 * 0.92 : 0, lal = vis(d.o) ? 1 : 1 - a;   // edge-on: the leaf can't swing without hanging across the view, so it fades
          const Lf = s1 - s0 - 0.04, hng = P(s0 + 0.02, line), dir = along ? [Math.cos(ang), far * Math.sin(ang)] : [far * Math.sin(ang), Math.cos(ang)], end = [hng[0] + dir[0] * Lf, hng[1] + dir[1] * Lf];
          const nrm = [-dir[1], dir[0]], tk = 0.07, side = (Hs.W(hng[0] + nrm[0], hng[1] + nrm[1])[1] > Hs.W(...hng)[1]) ? 1 : -1;   // the leaf's face toward the camera
          const off = (p, k) => [p[0] + nrm[0] * side * k, p[1] + nrm[1] * side * k], hh = Math.min(F.wh * 0.84, hOf(kk, F, c) - 4), ky = Math.max(Hs.W(...off(hng, tk))[1], Hs.W(...off(end, tk))[1]);
          Y.push([KY(ky + 0.1), () => { const A = off(hng, tk / 2), B = off(end, tk / 2), A2 = off(hng, -tk / 2), B2 = off(end, -tk / 2);
            if (lal < 0.03) return; face(Hs, A, B, z, hh, { u_mat: 3, u_tint: [0.55, 0.36, 0.22], u_shade: 0.9 + 0.1 * Math.cos(ang), u_a: lal });
            face(Hs, B, B2, z, hh, { u_mat: 4, u_tint: [0.36, 0.23, 0.14], u_a: lal });   // its edge
            flat([0.42, 0.28, 0.17], S2(Hs, ...A2, z + hh), S2(Hs, ...B2, z + hh), S2(Hs, ...A, z + hh), lal); }]); });
        // stairs (step by step, so whoever is on them stands on the right step) and furniture (tall pieces in front of the hero fade)
        if (mode === 'in') { for (const st of F.stairs) stairBits(Hs, st, Y);
          for (const p of F.furn) if (!p.flat) { const fy = frontY(Hs, p), ht = p.ht ?? (p.ht = FURNI.height(p)), kk = 'f' + F.f + 'u' + p.p0 + '_' + p.q0;
            const fade = inside && F.f === hf && ht > 50 && fy > ST.y + 4 && hides(p, ht);
            const al = s8.fu[kk] = ease(s8.fu[kk] ?? 1, fade ? 0.32 : 1, 8);
            /* who stands by it is drawn in front of it only if past one of its faces the camera sees, else behind it (a box is
               convex and nobody walks into it, so that is the true painter's order, at any angle) */
            let key = fy - 2; for (const [x, y, f] of who) { if (f !== F.f) continue; const [pp, qq] = Hs.P(x, y); if (pp < p.p0 - 1.5 || pp > p.p1 + 1.5 || qq < p.q0 - 1.5 || qq > p.q1 + 1.5) continue;
              const fr = (Hs.vq > 0 && qq > p.q1) || (Hs.vq < 0 && qq < p.q0) || (Hs.vp > 0 && pp > p.p1) || (Hs.vp < 0 && pp < p.p0);
              if (fr && y <= key) key = y - 0.5; else if (!fr && y >= key) key = y + 0.5; }
            Y.push([key, () => furn(Hs, F, p, z, al)]); } } });
      // the roof: a gable over the top storey (the ridge along the longer side); fades out inside, see-through from behind
      if (roofA > 0.01) { const top = Hs.floors.filter((F) => !F.attic), F = top[top.length - 1], zr = F.z + F.wh, ov = 0.35, alongP = Hs.NI >= Hs.NJ;
        const p0 = 0.5 - TW / 2 - ov, p1 = Hs.NI - 0.5 + TW / 2 + ov, q0 = 0.5 - TW / 2 - ov, q1 = Hs.NJ - 0.5 + TW / 2 + ov, pm = (p0 + p1) / 2, qm = (q0 + q1) / 2, zt = zr + RH;
        const gm = Hs.ext === 'brick' ? 2 : 0;
        Y.push([Hs.Y1 + 30, () => { const a = roofA, R = prog('hroof'), dl = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1]);
          /* any rotation: the ridge runs along axis 'a' (p or q); c is the cross axis. The far slope, then the gable end the camera sees, then the near slope */
          const vc = (alongP ? Hs.vq : Hs.vp) >= 0 ? 1 : -1, ve = alongP ? Hs.vp : Hs.vq, g = (A1, C1, z) => alongP ? S2(Hs, A1, C1, z) : S2(Hs, C1, A1, z);
          const a0 = (alongP ? p0 : q0) + ov, a1 = (alongP ? p1 : q1) - ov,   /* no overhang at the gable ends: the gable, the slopes and the barge boards meet in one line */
            c0 = alongP ? q0 : p0, c1 = alongP ? q1 : p1, cm = (c0 + c1) / 2, cf = vc > 0 ? c0 : c1, cn = vc > 0 ? c1 : c0;
          const Rg0 = g(a0, cm, zt), Rg1 = g(a1, cm, zt), Bf = g(a0, cf, zr), Bn = g(a0, cn, zr);
          quad(R, { u_sz: [dl(Rg0, Rg1), dl(Bf, Rg0)], u_tint: Hs.roof, u_a: a, u_shade: 0.72 }, Rg0, sub(Rg1, Rg0), sub(Bf, Rg0));
          if (ve) { const ae = ve > 0 ? a1 : a0, G0 = g(ae, c0 + ov, zr), G1 = g(ae, c1 - ov, zr), Gt = g(ae, cm, zt);   // the gable end
            quad(prog('hwall'), { u_tri: 1, u_mat: gm, u_tint: Hs.tint, u_a: a, u_len: dl(G0, G1), u_h: RH, u_off: 0, u_full: 0, u_win: 0, u_shade: 0.85 }, G0, sub(G1, G0), sub(Gt, G0)); }
          quad(R, { u_sz: [dl(Rg0, Rg1), dl(Rg0, Bn)], u_tint: Hs.roof, u_a: a, u_shade: 1 }, Rg0, sub(Rg1, Rg0), sub(Bn, Rg0));
          if (ve) { const ae = ve > 0 ? a1 : a0, E0 = g(ae, c0, zr), Et = g(ae, cm, zt), E1 = g(ae, c1, zr), BB = [0.9, 0.87, 0.8];   // barge boards along the gable's rakes
            flat(BB, E0, Et, [E0[0], E0[1] + 11], a); flat(BB, Et, E1, [Et[0], Et[1] + 11], a); }
          flat([0.22, 0.14, 0.12], Rg0, Rg1, [Rg0[0], Rg0[1] + 9], a); flat([0.9, 0.87, 0.8], Bn, g(a1, cn, zr), [Bn[0], Bn[1] + 9], a);   // ridge cap, fascia
          const ch = alongP ? { p0: p0 + (p1 - p0) * 0.7, p1: p0 + (p1 - p0) * 0.7 + 0.8, q0: qm - 1.2, q1: qm - 0.4 } : { p0: pm - 1.2, p1: pm - 0.4, q0: q0 + (q1 - q0) * 0.3, q1: q0 + (q1 - q0) * 0.3 + 0.8 };
          box(Hs, ch, zr + RH * 0.45, zt + 40, [0.3, 0.28, 0.26], [0.5, 0.26, 0.2], [0.42, 0.22, 0.17], a); }]); } }); }

  const HOUSE = { A, TW, WH, LOW, FH, CELL, FURN, PLANS, compile, attach, blocked, pass, via, at, track, onStair, floors, band };
  root.HOUSE = HOUSE; if (typeof module !== 'undefined') module.exports = HOUSE;
})(typeof window !== 'undefined' ? window : globalThis);
