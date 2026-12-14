/* editor.js — the base / location editor (willy.md §13yc).
   The player lays out the farm base: moves Willy's home, the storehouse, the workshop / hospital / garden plots, the truck,
   trees, rocks, bales, decor; turns the home and flips the truck and decor; deletes and adds props; draws and erases dirt paths.
   With ?edit (dev) the same editor works on every location and also moves zombie zones; EXPORT gives the layout as JSON,
   which is how new locations are laid out by hand.

   Edits live in the save as S.lay[locId] = { mv: { key: [x, y] }, fl: { key: 1 }, del: { key: 1 }, add: [{ t, x, y, s, f }], paths }
   (+ S.plotPos for the plots and S.rot for the home's turn, as before). apply() rebuilds the location's data from a pristine
   snapshot each time the edits change, so every edit can be undone and an old save stays valid.
   Keys: tree:i rock:i bale:i tractor:i decor:i zone:i (base data index), add:i (added), truck, home, store, tower, bld:i, plot:<id>.
   Pure data + input: no DOM here; scene.js draws through draw(), index.html downloads the export. */
(function (root) {
  const make = (I) => {
    const { VIEW, LOCS, BLOCK } = I, F = I.farm;
    const BTN = (id, x, y, r = 56) => ({ id, x, y, r, hit: r + 14 });
    const PAL = ['tree', 'rock', 'bush', 'bush2', 'hay_bale', 'tractor', 'crate', 'bucket', 'feed_sack', 'sunflowers', 'pumpkins', 'lamp_post', 'fence', 'fence2', 'zone'];
    const PAL_NAME = { bush2: 'SHRUB', fence2: 'RAILS', hay_bale: 'HAY BALE', feed_sack: 'FEED SACK', lamp_post: 'LAMP' };
    const PAL_ICON = { tree: 'tree', rock: 'boulder', hay_bale: 'hay_bale', tractor: 'tractor', zone: null };
    const DECOR_K = { bush: 0.42, bush2: 0.42, crate: 0.32, bucket: 0.2, feed_sack: 0.25, sunflowers: 0.45, pumpkins: 0.5, lamp_post: 0.55, fence: 0.42, fence2: 0.42 };
    const ui = (S) => { const W = VIEW.W, H = VIEW.H, y = H - 92, dev = !!S.dev, tools = ['move', 'path', 'add'];
      const b = tools.map((t, i) => BTN('t_' + t, 300 + i * 150, y));
      b.push(BTN('undo', 300 + 3 * 150 + 40, y, 48)); if (dev) b.push(BTN('export', W - 330, y, 52)); b.push(BTN('done', W - 170, y, 62));
      const e = S.edit;
      if (e.tool === 'move' && e.sel) { const o0 = find(S, e.sel), o = o0 && Math.abs(o0.cx - e.cam[0] - W / 2) < W * 0.6 && Math.abs(o0.cy - e.cam[1] - H / 2) < H * 0.6 ? o0 : null; if (o && o.turn) b.push(BTN('turn', W - 150, H / 2 - 150)); if (o && o.del) b.push(BTN('del', W - 150, H / 2 + 10)); }
      if (e.tool === 'path') { if (e.path && e.path.length > 1) b.push(BTN('finish', W - 150, H / 2 - 150)); if (e.path) b.push(BTN('cancel', W - 150, H / 2 + 10)); else if (e.psel != null) b.push(BTN('del', W - 150, H / 2 + 10)); else if ((LOCS[S.loc] || F.FARM).PATHS.length) b.push(BTN('clear', W - 150, H / 2 + 10, 50)); }
      if (e.tool === 'add') { const L = PAL.filter((k) => k !== 'zone' || dev), per = Math.max(1, Math.floor((W - 400) / 150));
        L.forEach((k, i) => b.push(Object.assign(BTN('a_' + k, 300 + (i % per) * 150, H - 250 - Math.floor(i / per) * 150, 58), { k }))); }
      return b; };
    const hitBtn = (B, x, y) => B.find((b) => Math.hypot(x - b.x, y - b.y) < b.hit);
    const lay = (S, V) => { S.lay = S.lay || {}; return S.lay[V.id] || (S.lay[V.id] = {}); };
    const isFarm = (V) => V === F.FARM;

    // ---------- the pristine copy of a location's editable data ----------
    const SNAP = new Map();
    const snap = (V) => { if (SNAP.has(V)) return SNAP.get(V); const c = (a) => JSON.parse(JSON.stringify(a == null ? null : a));
      const s = { TREES: c(V.TREES), ROCKS: c(V.ROCKS), BALES: c(V.BALES), TRACTOR: c(V.TRACTOR), DECOR: c(V.DECOR), ZONES: c(V.ZONES), TRUCK: c(V.TRUCK), BAY: c(V.BAY), PADS: c(V.PADS),
        PATHS: c(isFarm(V) ? F.PATHS0 : V.PATHS), CONT: c(V.CONT) };
      /* raid props: a solid that stands on a decor entry follows it (the location files push both: DECOR + SOLIDS) */
      s.SOLIDS = V.SOLIDS.filter((q) => !q.gen && !q.dyn).map((q) => { const o = Object.assign({}, q, q.poly ? { poly: q.poly.map((p) => p.slice()) } : {});
        if (!isFarm(V) && o.dd == null) { const cx = o.rect ? (o.x0 + o.x1) / 2 : o.x, i = V.DECOR.findIndex((d) => Math.abs(d[1] - cx) < 2 && (o.rect ? o.y1 >= d[2] - 400 && o.y0 <= d[2] + 10 : Math.abs(d[2] - 8 - o.y) < 2));
          if (i >= 0) o.dd = i; } return o; });
      if (isFarm(V)) { s.HOME = c([F.HOME.F, F.HOME.L, F.HOME.R, F.HOME.B, F.HOME.door, F.HOME.step]); s.STOREH = c([F.STOREH.F, F.STOREH.L, F.STOREH.R, F.STOREH.B, F.STOREH.door]);
        s.STORE = c(V.STORE); s.TOWER = c(F.WATER_TOWER); s.BLDS = c(F.BLDS); s.SOLIDS = []; }   // the farm's static solids are all rebuilt from its things
      SNAP.set(V, s); return s; };
    const fill = (dst, src) => { dst.length = 0; for (const q of src) dst.push(JSON.parse(JSON.stringify(q))); return dst; };
    const setP = (p, q) => { p[0] = q[0]; p[1] = q[1]; };

    // ---------- the selectable things of a location ----------
    const things = (S, V) => { const out = [], E = lay(S, V), add = (key, x, y, cx, cy, r, o = {}) => out.push(Object.assign({ key, x, y, cx, cy, r }, o));
      const base = snap(V);
      base.TREES.forEach((_, i) => { if (E.del && E.del['tree:' + i]) return; const p = at(E, 'tree:' + i, base.TREES[i]), s = base.TREES[i][2] || 1; add('tree:' + i, p[0], p[1], p[0], p[1] - 170 * s, 110 * s, { del: 1, fr: 30 * s }); });
      base.ROCKS.forEach((_, i) => { if (E.del && E.del['rock:' + i]) return; const p = at(E, 'rock:' + i, base.ROCKS[i]); add('rock:' + i, p[0], p[1], p[0], p[1] - 30, 60, { del: 1, fr: 56 * (base.ROCKS[i][2] || 1) }); });
      base.BALES.forEach((_, i) => { if (E.del && E.del['bale:' + i]) return; const p = at(E, 'bale:' + i, base.BALES[i]); add('bale:' + i, p[0], p[1], p[0], p[1] - 30, 60, { del: 1, fr: 52 }); });
      base.TRACTOR.forEach((_, i) => { if (E.del && E.del['tractor:' + i]) return; const p = at(E, 'tractor:' + i, base.TRACTOR[i]); add('tractor:' + i, p[0], p[1], p[0], p[1] - 90, 130, { del: 1, turn: 'flip', fr: 90 }); });
      base.DECOR.forEach((d, i) => { if (!d[0] || (E.del && E.del['decor:' + i]) || (isFarm(V) && (S.clean || {})[i])) return; const p = at(E, 'decor:' + i, [d[1], d[2]]), big = /^(bld_|house|shop|store|gas_|ind_|park_|school)/.test(d[0]);
        add('decor:' + i, p[0], p[1], p[0], p[1] - (d[5] ? 0 : big ? 200 : 35), big ? 260 : d[5] ? 34 : 55, { del: 1, turn: 'flip', fr: d[5] ? 0 : big ? 150 : Math.max(32, BLOCK[d[0]] || 0), tiny: d[5] ? 1 : 0 }); });
      (E.add || []).forEach((a, i) => { const tall = a.t === 'tree' ? 170 : a.t === 'tractor' ? 90 : a.t === 'zone' ? 0 : 30;
        add('add:' + i, a.x, a.y, a.x, a.y - tall, a.t === 'tree' ? 110 : a.t === 'tractor' ? 130 : a.t === 'zone' ? 130 : 55, { del: 1, turn: a.t === 'zone' || a.t === 'tree' || a.t === 'rock' ? null : 'flip', fr: a.t === 'zone' ? 0 : a.t === 'tree' ? 30 : a.t === 'rock' ? 56 : a.t === 'hay_bale' ? 52 : a.t === 'tractor' ? 90 : Math.max(32, BLOCK[a.t] || 0) }); });
      add('hero', S.x, S.y, S.x, S.y, 0, { fr: 40 });   // nothing is dropped on Willy
      if (S.dev) base.ZONES.forEach((z, i) => { if (E.del && E.del['zone:' + i]) return; const p = at(E, 'zone:' + i, z); add('zone:' + i, p[0], p[1], p[0], p[1], Math.min(140, z[2]), { del: 1, zone: 1 }); });
      if (V.TRUCK) add('truck', V.TRUCK[0], V.TRUCK[1], V.TRUCK[0], V.TRUCK[1] - 60, 150, { turn: 'flip', fr: 130 });
      if (isFarm(V)) { const H = F.HOME, hg = F.BGEO.find((q) => q.home), c = [(H.L[0] + H.R[0]) / 2, (H.F[1] + H.B[1]) / 2], m = hg ? [(hg.L[0] + hg.F[0] + hg.R[0] + hg.B[0]) / 4, (hg.L[1] + hg.F[1] + hg.R[1] + hg.B[1]) / 4] : c;   // moved by the footprint's middle, picked on the drawn house
        add('home', c[0], c[1], m[0], m[1] - 120, 260, { fr: 300, fx: m[0], fy: m[1], frr: 300, turn: F.turns('home' + Math.max(1, F.homeLv(S))) && F.homeLv(S) > 0 ? 'view' : null });
        const T = F.STOREH, d = [(T.L[0] + T.R[0]) / 2, (T.F[1] + T.B[1]) / 2]; add('store', d[0], d[1], d[0], d[1] - 80, 150, { fr: 140 });
        add('tower', F.WATER_TOWER[0], F.WATER_TOWER[1], F.WATER_TOWER[0], F.WATER_TOWER[1] - 250, 200, { fr: 180 });
        for (const p of V.PLOTS) if ((p.lv || 1) <= (S.baseLv || 1) && (S.built[p.id] || (S.buildT || []).some((b) => b.id === p.id))) {   // an unbuilt plot is just grass (willy.md §13uf)
          const g2 = F.BGEO.find((q) => q.dyn && q.plot === p.id), m = g2 && [(g2.L[0] + g2.R[0]) / 2, (g2.F[1] + g2.B[1]) / 2];
          add('plot:' + p.id, p.x, p.y, g2 ? m[0] : p.x, (g2 ? m[1] : p.y) - 80, g2 ? 220 : 150, g2 ? { fr: 120, fx: m[0], fy: m[1], frr: 230, poly: [g2.L, g2.F, g2.R, g2.B] } : { fr: p.flat ? 130 : p.r || 120 }); }
        add('spawn', 730, 1000, 730, 1000, 0, { fr: 50 }); add('dogspot', 640, 1040, 640, 1040, 0, { fr: 40 });   // where Willy and the dog wake up after a death: kept free
        F.BLDS.forEach((b, i) => { const g = F.BGEO.find((q) => !q.dyn && q.id === b.id); if (!g) return; const m = [(g.L[0] + g.R[0]) / 2, (g.F[1] + g.B[1]) / 2]; add('bld:' + i, b.x, b.y, m[0], m[1] - 120, 220, { fr: 0, fx: m[0], fy: m[1], frr: 230 }); }); }
      return out; };
    /* two things may not stand on each other: footprints (fr, around the ground point; a building around its middle) must not overlap */
    const clash = (S, V, key) => { const L = things(S, V), o = L.find((q) => q.key === key); if (!o) return null; const R = (q) => q.frr || q.fr, P = (q) => q.frr ? [q.fx, q.fy] : [q.x, q.y];
      if (!R(o)) return null; const [ox, oy] = P(o);
      const inQ = (Q, x, y, m) => { let pos = 0, neg = 0; for (let i = 0; i < Q.length; i++) { const a = Q[i], c = Q[(i + 1) % Q.length], cr = (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; }
        return !pos || !neg || Q.some((a, i) => I.segDist({ a, b: Q[(i + 1) % Q.length] }, x, y) < m); };
      const hit = (q, a) => q.poly ? inQ(q.poly, a.frr ? a.fx : a.x, a.frr ? a.fy : a.y, (a.poly ? 0 : a.fr) * 0.8) || (a.poly && a.poly.some(([x, y]) => inQ(q.poly, x, y, 0))) : false;   // a level-2 walk-in: its real floor, not a circle
      return L.find((q) => q !== o && R(q) && (Math.hypot(P(q)[0] - ox, (P(q)[1] - oy) * 1.25) < (R(q) + R(o)) * 0.9 || hit(q, o) || hit(o, q))) || null; };
    const BASEK = /^(home|store|truck|plot:.*)$/;
    const fits = (S, V, key, was) => { const c = clash(S, V, key); if (c && (!was || c.key !== was)) return false;
      if (isFarm(V) && /^(add|decor):/.test(key)) { const o = things(S, V).find((q) => q.key === key);   // a prop in a fence gap would be a free wall that zombies never break (willy.md §13uf)
        if (o && !o.zone && !o.tiny && (V.FENCE || []).some((f) => I.segDist(f, o.x, o.y) < 90)) return false; }
      if (isFarm(V) && I.inBase && BASEK.test(key)) { const o = things(S, V).find((q) => q.key === key); if (!o) return true;
        const hg = key === 'home' && F.BGEO.find((q) => q.home), Q = hg ? [hg.L, hg.F, hg.R, hg.B] : null;
        const pts = Q ? Q.concat(Q.map((p, i) => [(p[0] + Q[(i + 1) % 4][0]) / 2, (p[1] + Q[(i + 1) % 4][1]) / 2]), [[o.fx, o.fy]]) : [[o.frr ? o.fx : o.x, o.frr ? o.fy : o.y]];
        for (const [x, y] of pts) { if (!I.inBase(S, x, y, Q ? 10 : 60)) return false; if ((V.FENCE || []).some((f) => I.segDist(f, x, y) < (Q ? 40 : 0.8 * (o.frr || o.fr)))) return false; } }   // inside the base, clear of its fence lines
      if (isFarm(V) && /^bld:/.test(key)) { const b = F.BLDS[+key.slice(4)], g = b && F.BGEO.find((q) => !q.dyn && q.id === b.id);   // walk-in buildings stay off the base fence and its gates (willy.md §13ac)
        if (g) { const Q = [g.L, g.F, g.R, g.B], inQ = (x, y) => { let pos = 0, neg = 0; for (let i = 0; i < 4; i++) { const a = Q[i], c = Q[(i + 1) % 4], cr = (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } return !pos || !neg; };
          for (const f of V.FENCE || []) { for (let k = 0; k <= 6; k++) { const x = f.a[0] + (f.b[0] - f.a[0]) * k / 6, y = f.a[1] + (f.b[1] - f.a[1]) * k / 6; if (inQ(x, y)) return false; }
            if (Q.some((p, i) => I.segDist(f, p[0], p[1]) < 40 || I.segDist(f, (p[0] + Q[(i + 1) % 4][0]) / 2, (p[1] + Q[(i + 1) % 4][1]) / 2) < 40)) return false; } } }
      return true; };
    const undo1 = (S) => { const u = S.edit.u.pop(); if (u) { const o = JSON.parse(u); S.lay = o.lay; S.plotPos = o.plotPos; S.rot = o.rot; } };
    const at = (E, key, p) => (E.mv && E.mv[key]) || p;
    const find = (S, key) => things(S, LOCS[S.loc] || F.FARM).find((o) => o.key === key);
    const pick = (S, V, wx, wy) => { let best = null, bd = 1e9; for (const o of things(S, V)) { const d = Math.hypot(wx - o.cx, (wy - o.cy) * 1.1); if (d < o.r && d / o.r + o.r / 2000 < bd) { bd = d / o.r + o.r / 2000; best = o; } } return best; };

    // ---------- applying the edits to the location's data ----------
    const apply = (S, V) => { const E = (S.lay || {})[V.id], key = JSON.stringify(E || 0) + '|' + JSON.stringify(isFarm(V) ? [S.plotPos, S.rot] : 0);
      if (V.__layK === key) return false; if (!E && !V.__layK) { V.__layK = key; return false; }   // never edited: leave the data as built
      V.__layK = key; const B = snap(V), mv = (E && E.mv) || {}, del = (E && E.del) || {}, fl = (E && E.fl) || {}, adds = (E && E.add) || [];
      const list = (dst, src, tag) => { const out = []; src.forEach((q, i) => { if (del[tag + i]) return; const r = q.slice(); const m = mv[tag + i]; if (m) { r[0] = m[0]; r[1] = m[1]; } if (tag === 'tractor:' && fl[tag + i]) r[2] = r[2] ? 0 : 1; out.push(r); }); fill(dst, out); };
      list(V.TREES, B.TREES, 'tree:'); list(V.ROCKS, B.ROCKS, 'rock:'); list(V.BALES, B.BALES, 'bale:'); list(V.TRACTOR, B.TRACTOR, 'tractor:');
      if (B.ZONES) list(V.ZONES, B.ZONES, 'zone:');
      fill(V.DECOR, B.DECOR.map((d, i) => { const r = d.slice(); if (del['decor:' + i]) r[0] = ''; const m = mv['decor:' + i]; if (m) { r[1] = m[0]; r[2] = m[1]; } if (fl['decor:' + i]) r[4] = r[4] ? 0 : 1; return r; }));   // indices stay (CLEAR, solids)
      adds.forEach((a) => { if (a.t === 'tree') V.TREES.push([a.x, a.y, a.s || 1]); else if (a.t === 'rock') V.ROCKS.push([a.x, a.y, a.s || 1]); else if (a.t === 'hay_bale') V.BALES.push([a.x, a.y]);
        else if (a.t === 'tractor') V.TRACTOR.push([a.x, a.y, a.f ? 1 : 0]); else if (a.t === 'zone') { if (V.ZONES) V.ZONES.push([a.x, a.y, 300, a.n || 6]); } else V.DECOR.push([a.t, a.x, a.y, DECOR_K[a.t] || 0.4, a.f ? 1 : 0]); });
      // the truck, its parking bay and the dirt pad under it
      if (V.TRUCK && B.TRUCK) { const m = mv.truck || B.TRUCK, d = [m[0] - B.TRUCK[0], m[1] - B.TRUCK[1]], f = fl.truck ? -1 : 1, tx = m[0];
        V.TRUCK[0] = m[0]; V.TRUCK[1] = m[1]; V.truckFlip = f < 0 ? 1 : 0;
        const mx = (x) => f < 0 ? 2 * tx - (x + d[0]) : x + d[0];
        if (B.BAY && V.BAY) { V.BAY[0] = mx(B.BAY[0]); V.BAY[1] = B.BAY[1] + d[1]; V.BAY[2] = B.BAY[2] * f; V.BAY[3] = B.BAY[3]; }
        if (B.PADS && V.PADS && B.PADS[0]) { const P = B.PADS[0]; V.PADS[0] = [mx(P[0]), P[1] + d[1], mx(P[2]), P[3] + d[1], P[4]]; } }
      // paths: the whole list once the player has drawn or erased one
      const paths = (E && E.paths) || B.PATHS; if (paths) { if (isFarm(V)) fill(F.PATHS0, paths); fill(V.PATHS, paths); }
      if (isFarm(V)) farm(S, V, B, mv);
      // solids: what stood here before the editor (moved with its decor), then everything rebuilt from the things
      const SO = V.SOLIDS, dyn = SO.filter((q) => q.dyn); SO.length = 0;
      for (const q of B.SOLIDS) { if (q.dd != null) { const d0 = B.DECOR[q.dd], d1 = V.DECOR[q.dd]; if (!d1[0]) continue; const dx = d1[1] - d0[1], dy = d1[2] - d0[2];
          SO.push(q.rect ? Object.assign({}, q, { x0: q.x0 + dx, x1: q.x1 + dx, y0: q.y0 + dy, y1: q.y1 + dy }) : q.poly ? Object.assign({}, q, { poly: q.poly.map((p) => [p[0] + dx, p[1] + dy]) }) : Object.assign({}, q, { x: q.x + dx, y: q.y + dy })); }
        else SO.push(q); }
      I.regen(V, SO); for (const q of dyn) SO.push(q);
      if (I.rezs && (adds.some((a) => a.t === 'zone') || Object.keys(mv).concat(Object.keys(del)).some((k) => k.startsWith('zone:')))) I.rezs(V);   // the zombies follow their zones
      pkSync(S, V);
      if (isFarm(V)) F.resetDyn();
      return true; };
    /* the path mask is baked again only when the paths / pads really changed, and never mid-drag (a phone would stutter) */
    const pkSync = (S, V) => { if (S.edit && S.edit.down) { V.__drag = 1; return; }
      if (isFarm(V)) { if (V.__drag) { V.__drag = 0; F.resetDyn(); } return; }   // the farm: syncDyn keys the mask on the paths as bent to the doors
      V.__drag = 0; const pk = JSON.stringify([V.PATHS, V.PADS]); if (pk === V.__layP) return; V.__layP = pk; V.layN = (V.layN || 0) + 1; V.pathsKey = 'lay' + V.layN; };
    const farm = (S, V, B, mv) => { const sh = (pts, base, d) => pts.forEach((p, i) => setP(p, [base[i][0] + d[0], base[i][1] + d[1]]));
      const c0 = (P) => [(P[1][0] + P[2][0]) / 2, (P[0][1] + P[3][1]) / 2];   // middle of L/R, F/B
      { const H = F.HOME, b = B.HOME, m = mv.home, o = c0(b), d = m ? [m[0] - o[0], m[1] - o[1]] : [0, 0]; sh([H.F, H.L, H.R, H.B, H.door, H.step], b, d); }
      { const T = F.STOREH, b = B.STOREH, m = mv.store, o = c0(b), d = m ? [m[0] - o[0], m[1] - o[1]] : [0, 0]; sh([T.F, T.L, T.R, T.B, T.door], b, d); V.STORE[0] = B.STORE[0] + d[0]; V.STORE[1] = B.STORE[1] + d[1]; }
      setP(F.WATER_TOWER, mv.tower || B.TOWER);
      F.BLDS.forEach((b, i) => { const m = mv['bld:' + i] || [B.BLDS[i].x, B.BLDS[i].y]; b.x = m[0]; b.y = m[1]; });
      F.rebuildStatic(); };

    // ---------- input (the world is frozen while editing) ----------
    const enter = (S) => { S.edit = { tool: 'move', sel: null, cam: S.cam.slice(), u: [], path: null, psel: null, inB: I.inBld ? I.inBld(S.x, S.y) : -1 }; { const g0 = S.edit.inB >= 0 && F.BGEO[S.edit.inB]; S.edit.inQ = g0 ? JSON.stringify([g0.L, g0.F, g0.R, g0.B]) : null; } S.cam = S.edit.cam; };
    const snapU = (S) => JSON.stringify({ lay: S.lay || {}, plotPos: S.plotPos || {}, rot: S.rot || {} });
    const pushU = (S) => { const e = S.edit; e.u.push(snapU(S)); if (e.u.length > 40) e.u.shift(); };
    const E0 = (S) => lay(S, LOCS[S.loc] || F.FARM);
    const moveTo = (S, o, x, y) => { const Wd = (LOCS[S.loc] || F.FARM).WORLD; x = Math.round(Math.max(Wd.x0 + 100, Math.min(Wd.x1 - 100, x))); y = Math.round(Math.max(Wd.y0 + 150, Math.min(Wd.y1 - 60, y))); const E = E0(S);
      if (o.key.startsWith('plot:')) { S.plotPos = Object.assign({}, S.plotPos, { [o.key.slice(5)]: [x, y] }); return; }
      if (o.key.startsWith('add:')) { const a = E.add[+o.key.slice(4)]; a.x = x; a.y = y; return; }
      if (o.key === 'home' || o.key === 'store') { E.mv = E.mv || {}; E.mv[o.key] = [x, y]; return; }
      E.mv = E.mv || {}; E.mv[o.key] = [x, y]; };
    const turn = (S, o) => { const E = E0(S);
      if (o.turn === 'view') { S.rot = S.rot || {}; S.rot.home = F.VIEWS[(F.VIEWS.indexOf(F.homeRot(S)) + 1) % F.VIEWS.length]; return; }
      if (o.key.startsWith('add:')) { const a = E.add[+o.key.slice(4)]; a.f = a.f ? 0 : 1; return; }
      E.fl = E.fl || {}; if (E.fl[o.key]) delete E.fl[o.key]; else E.fl[o.key] = 1; };
    const remove = (S, o) => { const E = E0(S);
      if (o.key.startsWith('add:')) { E.add.splice(+o.key.slice(4), 1); return; }
      E.del = E.del || {}; E.del[o.key] = 1; if (E.mv) delete E.mv[o.key]; };
    /* paths are erased a piece at a time (willy.md §13yc): the tap point's place along the path (arc length), and the path cut around it */
    const CUT = 75, PW = 0.6;   // half the erased piece; the width of a drawn path (1 = the farm's own dirt roads)
    const along = (P, x, y) => { let s = 0, best = 1e9, at = 0; for (let j = 1; j < P.length; j++) { const [ax, ay] = P[j - 1], [bx, by] = P[j], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (l * l))), d = Math.hypot(ax + dx * u - x, ay + dy * u - y);
      if (d < best) { best = d; at = s + u * l; } s += l; } return at; };
    const ptAt = (P, s0) => { let s = 0; for (let j = 1; j < P.length; j++) { const a = P[j - 1], b = P[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (s + l >= s0) { const u = (s0 - s) / l, p = [Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u)]; if (a[2] != null) p.push(a[2]); return [p, j]; } s += l; } const q = P[P.length - 1]; return [q.slice(), P.length - 1]; };
    const plen = (P) => { let s = 0; for (let j = 1; j < P.length; j++) s += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]); return s; };
    const piece = (P, s0, s1) => { const [a, ja] = ptAt(P, s0), [b, jb] = ptAt(P, s1); return [a, ...P.slice(ja, jb).map((q) => q.slice()), b]; };
    const cutPath = (P, s0) => { const L = plen(P), out = []; if (s0 - CUT > 30) out.push(piece(P, 0, s0 - CUT)); if (L - (s0 + CUT) > 30) out.push(piece(P, s0 + CUT, L)); return out; };
    const pathNear = (V, x, y) => { let best = -1, bd = 46; (V.PATHS || []).forEach((P, i) => { for (let j = 1; j < P.length; j++) { const d = I.segDist({ a: P[j - 1], b: P[j] }, x, y); if (d < bd) { bd = d; best = i; } } }); return best; };
    const step = (S, inp, t) => { const e = S.edit, V = LOCS[S.loc] || F.FARM, B = ui(S), W = VIEW.W, H = VIEW.H; S.cam = e.cam;
      // pan with the keys / a stick
      if (inp.jx || inp.jy) { e.cam[0] += (inp.jx || 0) * 1400 * I.DT; e.cam[1] += (inp.jy || 0) * 1400 * I.DT; }
      const Wd = V.WORLD; e.cam[0] = Math.max(Wd.x0 - W / 2, Math.min(Wd.x1 - W / 2, e.cam[0])); e.cam[1] = Math.max(Wd.y0 - H / 2, Math.min(Wd.y1 - H / 2, e.cam[1]));   // the camera stays over the world
      const wx = (sx) => e.cam[0] + sx, wy = (sy) => e.cam[1] + sy;
      if (inp.click) { const b = hitBtn(B, inp.cx, inp.cy); e.down = null;
        if (b) { const id = b.id;
          if (id.startsWith('t_')) { e.tool = id.slice(2); e.sel = null; e.path = null; e.psel = null; }
          else if (id === 'done') { S.edit = null; if ((S.floor || 1) > 1 || S.climb) { S.floor = 1; S.lift = 0; S.climb = null; }   // never left upstairs in a moved home (willy.md §13ac)
            const bi = I.inBld ? I.inBld(S.x, S.y) : -1, g = bi >= 0 && F.BGEO[bi];
            if (g && g.out && JSON.stringify([g.L, g.F, g.R, g.B]) !== e.inQ) { S.x = g.out[0]; S.y = g.out[1]; if (S.dog) { S.dog.x = g.out[0] + 60; S.dog.y = g.out[1] + 30; } }   // a building put over Willy: out by its door
            I.unstick(S); return; }
          else if (id === 'undo') { const u = e.u.pop(); if (u) { const o = JSON.parse(u); S.lay = o.lay; S.plotPos = o.plotPos; S.rot = o.rot; e.sel = null; e.psel = null; } }
          else if (id === 'export') e.out = JSON.stringify(exportOf(S, V), null, 1);
          else if (id === 'turn') { const o = find(S, e.sel); if (o) { const was = (clash(S, V, o.key) || {}).key; pushU(S); turn(S, o); e.moved = 1;
            if (o.turn === 'view') { apply(S, V); if (I.sync && isFarm(V)) I.sync(S); if (!fits(S, V, o.key, was)) { undo1(S); apply(S, V); if (I.sync && isFarm(V)) I.sync(S); e.bump = { t, key: o.key }; } } } }
          else if (id === 'del') { if (e.tool === 'path' && e.psel != null) { pushU(S); const E = E0(S); const base = E.paths || JSON.parse(JSON.stringify(snap(V).PATHS)), P = base[e.psel];
              if (P) { const cut = cutPath(P, along(P, e.ppt[0], e.ppt[1])); E.paths = base.slice(0, e.psel).concat(cut, base.slice(e.psel + 1)); } e.psel = null; }   // erase the picked piece only
            else { const o = find(S, e.sel); if (o) { pushU(S); remove(S, o); e.sel = null; } } }
          else if (id === 'finish') { if (e.path && e.path.length > 1) { pushU(S); const E = E0(S); E.paths = (E.paths || JSON.parse(JSON.stringify(snap(V).PATHS))).concat([e.path]); } e.path = null; }
          else if (id === 'cancel') e.path = null;
          else if (id === 'clear') { pushU(S); E0(S).paths = []; e.psel = null; }
          else if (id.startsWith('a_')) { pushU(S); const E = E0(S), k = b.k; E.add = E.add || []; const a = { t: k, x: Math.round(wx(W / 2)), y: Math.round(wy(H / 2)), s: 1, f: 0 }; E.add.push(a); const key = 'add:' + (E.add.length - 1), x0 = a.x, y0 = a.y;
            for (let r = 0, k2 = 0; r < 1400 && clash(S, V, key); k2++) { r = 70 + k2 * 9; const an = k2 * 2.4; a.x = Math.round(x0 + Math.cos(an) * r); a.y = Math.round(y0 + Math.sin(an) * r * 0.8); }   // in the middle, or the nearest free spot
            if (clash(S, V, key)) { undo1(S); e.bump = { t, key: null }; } else { e.tool = 'move'; e.sel = key; } }
          return; }
        const o = e.tool === 'move' ? pick(S, V, wx(inp.cx), wy(inp.cy)) : null;
        e.down = { x: inp.cx, y: inp.cy, o: o ? o.key : null, was: o ? (clash(S, V, o.key) || {}).key : null, ox: o ? o.x - wx(inp.cx) : 0, oy: o ? o.y - wy(inp.cy) : 0, far: 0, cam: e.cam.slice(), u: 0 }; }
      const d = e.down;
      if (d && inp.press) { const px = inp.px ?? d.x, py = inp.py ?? d.y; if (Math.hypot(px - d.x, py - d.y) > 14) d.far = 1;
        if (d.far) { if (d.o && (d.o === e.sel || e.tool === 'move')) { const o = find(S, d.o); if (o) { if (!d.u) { pushU(S); d.u = 1; } e.sel = d.o; moveTo(S, o, wx(px) + d.ox, wy(py) + d.oy); } }
          else { e.cam[0] = d.cam[0] - (px - d.x); e.cam[1] = d.cam[1] - (py - d.y); } } }
      if (d && !inp.press) { e.down = null;
        if (d.far && d.u) e.moved = 1;
        if (d.far && d.u && !fits(S, V, d.o, d.was)) { const o = find(S, d.o), x0 = o ? o.x : 0, y0 = o ? o.y : 0; let ok = false;   // dropped on something: the nearest free spot close by, or back where it was
          for (let k = 0; o && k < 28 && !ok; k++) { const r = 40 + k * 10, an = k * 2.4; moveTo(S, o, x0 + Math.cos(an) * r, y0 + Math.sin(an) * r * 0.8); apply(S, V); if (I.sync && isFarm(V)) I.sync(S); ok = fits(S, V, d.o, d.was); }
          if (!ok) { undo1(S); e.bump = { t, key: d.o }; } }
        if (!d.far) { const x = wx(d.x), y = wy(d.y);
          if (e.tool === 'move') e.sel = d.o;
          else if (e.tool === 'path') { if (e.path) e.path.push([Math.round(x), Math.round(y), PW]); else { const i = pathNear(V, x, y); if (i >= 0 && !(e.psel === i && Math.hypot(x - e.ppt[0], y - e.ppt[1]) < CUT)) { e.psel = i; e.ppt = [x, y]; } else if (e.psel != null) e.psel = null; else e.path = [[Math.round(x), Math.round(y), PW]]; } } } }
      apply(S, V); pkSync(S, V); };
    const exportOf = (S, V) => { const o = { id: V.id, WORLD: V.WORLD, START: V.START, TRUCK: V.TRUCK, truckFlip: V.truckFlip || 0, BAY: V.BAY, PADS: V.PADS, TREES: V.TREES, ROCKS: V.ROCKS, BALES: V.BALES,
        TRACTOR: V.TRACTOR, DECOR: V.DECOR.filter((d) => d[0]), ZONES: V.ZONES, PATHS: V.PATHS, SOLIDS: V.SOLIDS.filter((q) => !q.gen && !q.dyn) };
      if (isFarm(V)) Object.assign(o, { HOME: F.HOME, STOREH: F.STOREH, WATER_TOWER: F.WATER_TOWER, BLDS: F.BLDS, plotPos: S.plotPos || {}, rot: S.rot || {} });
      return o; };

    // ---------- drawing (scene.js hands over its helpers) ----------
    const LABEL = { t_move: 'MOVE', t_path: 'PATHS', t_add: 'ADD', undo: 'UNDO', done: 'DONE', export: 'EXPORT', turn: 'TURN', del: 'DELETE', finish: 'FINISH', cancel: 'CANCEL', clear: 'ERASE ALL' };
    const HINT = { move: 'Tap a thing to pick it, drag it to move. Drag the ground to look around.', path: 'Tap the ground: points of a new path, FINISH keeps it. Tap a path: DELETE erases the red piece.', add: 'Pick what to add: it appears in the middle.' };
    const draw = (L, S, V, ASSETS, W, H) => { const e = S.edit, cam = S.cam, sx = (x) => x - cam[0], sy = (y) => y - cam[1];
      L.rrect(0, 0, W, 70, 0, [0.08, 0.06, 0.04], [0.08, 0.06, 0.04], 0.55); L.label('ed_title', (S.dev ? 'EDIT ' + (V.name || V.id) : 'EDIT BASE') + '  ·  ' + HINT[e.tool], W / 2, 36, { size: 30, al: 0.5, col: '#ffe9b0' });
      // the world overlay: zones, paths, the pick
      if (S.dev && V.ZONES) V.ZONES.forEach((z) => L.ring(sx(z[0]), sy(z[1]), z[2], z[2] * 0.8, [1, 0.35, 0.3], 0.5, 0.03));
      if (e.tool === 'path') (V.PATHS || []).forEach((P, i) => { const col = i === e.psel ? [1, 0.85, 0.3] : [1, 1, 1], a = i === e.psel ? 0.7 : 0.45;
        for (let j = 1; j < P.length; j++) seg(L, sx(P[j - 1][0]), sy(P[j - 1][1]), sx(P[j][0]), sy(P[j][1]), i === e.psel ? 8 : 5, col, a);
        if (i === e.psel && e.ppt) { const s0 = along(P, e.ppt[0], e.ppt[1]), Q = piece(P, Math.max(0, s0 - CUT), Math.min(plen(P), s0 + CUT)); for (let j = 1; j < Q.length; j++) seg(L, sx(Q[j - 1][0]), sy(Q[j - 1][1]), sx(Q[j][0]), sy(Q[j][1]), 16, [1, 0.3, 0.2], 0.95); } });   // the piece DELETE takes away
      if (e.path) { for (let j = 1; j < e.path.length; j++) seg(L, sx(e.path[j - 1][0]), sy(e.path[j - 1][1]), sx(e.path[j][0]), sy(e.path[j][1]), 12, [0.85, 0.6, 0.3], 0.95);
        for (const p of e.path) L.rrect(sx(p[0]) - 10, sy(p[1]) - 10, 20, 20, 10, [1, 0.9, 0.5], [0.8, 0.5, 0.2], 1); }
      if (e.tool === 'move') for (const o of things(S, V)) { const sel = o.key === e.sel;
        if (sel) { const bad = e.down && e.down.far && (clash(S, V, o.key) || (e.down.far && !fits(S, V, o.key, e.down.was) ? { key: null } : null)); if (bad && bad.key) { const q = things(S, V).find((t) => t.key === bad.key); if (q) L.ring(sx(q.frr ? q.fx : q.x), sy(q.frr ? q.fy : q.y), q.frr || q.fr, (q.frr || q.fr) * 0.75, [1, 0.25, 0.2], 0.8, 0.08); } L.ring(sx(o.cx), sy(o.cy), o.r, o.r * 0.8, bad ? [1, 0.25, 0.2] : [1, 0.85, 0.3], 0.9, 0.06); L.ring(sx(o.x), sy(o.y), 40, 22, [1, 0.85, 0.3], 0.8, 0.15); }
        else if (o.r && !o.tiny && (!o.key.startsWith('decor:') || !/^j_/.test((V.DECOR[+o.key.slice(6)] || [])[0] || ''))) L.rrect(sx(o.x) - 6, sy(o.y) - 6, 12, 12, 6, [1, 1, 1], [0.8, 0.8, 0.8], 0.35); }
      // buttons (the palette on a board)
      if (e.tool === 'add') { const P = ui(S).filter((b) => b.k); if (P.length) { const x0 = Math.min(...P.map((b) => b.x)) - 80, x1 = Math.max(...P.map((b) => b.x)) + 80, y0 = Math.min(...P.map((b) => b.y)) - 75, y1 = Math.max(...P.map((b) => b.y)) + 100;
        L.rrect(x0, y0, x1 - x0, y1 - y0, 28, [0.16, 0.11, 0.07], [0.1, 0.07, 0.04], 0.8); } }
      for (const b of ui(S)) { const on = (b.id === 't_' + e.tool), red = b.id === 'del';
        L.shadow(b.x, b.y + 6, b.r, b.r, 0.3); L.rrect(b.x - b.r, b.y - b.r, 2 * b.r, 2 * b.r, b.r, red ? [0.6, 0.18, 0.12] : on ? [0.95, 0.7, 0.3] : [0.24, 0.16, 0.1], red ? [0.4, 0.1, 0.07] : on ? [0.7, 0.45, 0.15] : [0.12, 0.08, 0.05], 0.85);
        if (b.k) { const n = b.k === 'rock' ? 'boulder' : PAL_ICON[b.k] !== undefined ? PAL_ICON[b.k] : b.k, A = n && ASSETS[n];
          if (A) { const s = Math.min(b.r * 1.5 / A.w, b.r * 1.5 / A.h); L.sprite(n, b.x - A.w * s / 2, b.y - A.h * s / 2, { w: A.w * s, h: A.h * s }); }
          else L.ring(b.x, b.y, b.r * 0.6, b.r * 0.45, [1, 0.35, 0.3], 0.9, 0.12);
          L.label('ed_a_' + b.k, PAL_NAME[b.k] || b.k.replace('_', ' ').toUpperCase(), b.x, b.y + b.r + 16, { size: 20, al: 0.5 }); }
        else L.label('ed_' + b.id, LABEL[b.id] || b.id, b.x, b.y, { size: b.r > 54 ? 24 : 20, al: 0.5, col: on ? '#3a2418' : '#fff4d8' }); } };
    const seg = (L, x0, y0, x1, y1, w, col, a) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l < 1) return; L.solid(x0, y0 - w / 2, l, w, col, Math.atan2(dy, dx), 0, w / 2, a); };

    return { apply, step, enter, draw, things, pick, exportOf, ui, PAL, clash, fits };
  };
  root.EDITOR = { make };
  if (typeof module !== 'undefined') module.exports = root.EDITOR;
})(typeof window !== 'undefined' ? window : globalThis);
