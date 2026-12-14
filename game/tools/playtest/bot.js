// tools/playtest/bot.js — plays a raid visit inside the game page (willy.md §13j playtest) (same SIM.step + SCENE.render). window.BOT.visit(S, id, opts) → { S, log, frames }
(function () {
  const DT = SIM.DT, R = 34, CELL = 40;
  const blockedAt = (V, x, y, r) => { const W = V.WORLD; if (x < W.x0 + 20 || y < W.y0 + 20 || x > W.x1 - 20 || y > W.y1 - 20) return true;
    for (const s of V.SOLIDS) {
      if (s.poly) { const P = s.poly, n = P.length; let inside = true, best = 1e9;
        for (let i = 0; i < n; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % n]; if (((bx - ax) * (y - ay) - (by - ay) * (x - ax)) > 0) inside = false; best = Math.min(best, SIM.segDist({ a: P[i], b: P[(i + 1) % n] }, x, y)); }
        if (inside || best < r) return true; continue; }
      if (s.rect) { if (x > s.x0 - r && x < s.x1 + r && y > s.y0 - r && y < s.y1 + r) return true; continue; }
      if (s.r != null && Math.hypot(x - s.x, y - s.y) < s.r + r) return true; }
    return false; };
  const GRIDS = new Map(); let CUR = null;   // CUR: the state whose unbroken containers block the way
  const contBlocked = (V, x, y, r) => { if (!CUR || !V.CONT) return false; for (let i = 0; i < V.CONT.length; i++) {
      const c = CUR.cont[i], [t, cx, cy] = V.CONT[i], type = SIM.CT(t);
      // Match sim.js EXTRA. Searched cars still block movement. Furniture already has house polygons.
      if (!c || type.furn || (c.brokeT >= 0 && !type.search)) continue;
      if (Math.hypot(x - cx, (y - cy + 8) * 1.4) < type.r + r) return true;
      if (t === 'car') for (const [dx, dy, br] of SIM.CAR_BODY) if (Math.hypot(x - cx - dx, (y - cy - dy) * 1.4) < br + r) return true; } return false; };
  const grid = (V) => { const key = V.id + ':' + (CUR ? CUR.cont.map((c) => c && c.brokeT >= 0 ? 1 : 0).join('') : ''); if (GRIDS.has(key)) return GRIDS.get(key); if (GRIDS.size > 40) GRIDS.clear(); const W = V.WORLD, w = Math.ceil((W.x1 - W.x0) / CELL), h = Math.ceil((W.y1 - W.y0) / CELL), B = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) B[j * w + i] = blockedAt(V, W.x0 + (i + 0.5) * CELL, W.y0 + (j + 0.5) * CELL, R) || contBlocked(V, W.x0 + (i + 0.5) * CELL, W.y0 + (j + 0.5) * CELL, R) ? 1 : 0;
    const g = { w, h, B, W }; GRIDS.set(key, g); return g; };
  const astar = (V, ax, ay, bx, by) => { const g = grid(V), { w, h, B, W } = g, ci = (x) => Math.max(0, Math.min(w - 1, Math.floor((x - W.x0) / CELL))), cj = (y) => Math.max(0, Math.min(h - 1, Math.floor((y - W.y0) / CELL)));
    let s = cj(ay) * w + ci(ax), e = cj(by) * w + ci(bx);
    const free = (k) => !B[k]; const near = (k) => { if (free(k)) return k; const i0 = k % w, j0 = Math.floor(k / w); for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < w && j < h && free(j * w + i)) return j * w + i; } return k; };
    s = near(s); e = near(e);
    const G = new Float32Array(w * h).fill(1e9), P = new Int32Array(w * h).fill(-1), H = []; G[s] = 0; const hx = (k) => Math.hypot(k % w - e % w, Math.floor(k / w) - Math.floor(e / w));
    const push = (f, k) => { H.push([f, k]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
    const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
    const open = { push: (x) => push(x[0], x[1]) }; push(0, s); const done = new Uint8Array(w * h);
    let it = 0;
    while (H.length && it++ < 200000) { const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === e) break;
      const i0 = k % w, j0 = Math.floor(k / w);
      for (const [di, dj, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) { const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= w || j >= h) continue;
        const n = j * w + i; if (B[n] || (di && dj && (B[j0 * w + i] || B[j * w + i0]))) continue; const ng = G[k] + c; if (ng < G[n]) { G[n] = ng; P[n] = k; open.push([ng + hx(n), n]); } } }
    if (P[e] < 0 && e !== s) return null; const out = []; for (let k = e; k >= 0 && k !== s; k = P[k]) out.push([W.x0 + (k % w + 0.5) * CELL, W.y0 + (Math.floor(k / w) + 0.5) * CELL]); out.reverse();
    // string-pull: keep only corners
    const pts = [[ax, ay], ...out], keep = [pts[0]]; let a = 0; for (let i = 2; i < pts.length; i++) { const [x0, y0] = pts[a], [x1, y1] = pts[i], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 15); let ok = true;
      for (let q = 1; q < n && ok; q++) { const x = x0 + (x1 - x0) * q / n, y = y0 + (y1 - y0) * q / n; if (blockedAt(V, x, y, R - 6) || contBlocked(V, x, y, R - 6)) ok = false; } if (!ok) { keep.push(pts[i - 1]); a = i - 1; } }
    keep.push(pts[pts.length - 1]); return keep.slice(1); };
  const snap = (S, w = 960) => { SCENE.state = S; SCENE.render(S.t); const c = document.getElementById('c'), cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * c.height / c.width);
    cv.getContext('2d').drawImage(c, 0, 0, cv.width, cv.height); return cv.toDataURL('image/jpeg', 0.72); };
  const alive = (S) => S.z.filter((z) => z.deadT < 0 && z.hp > 0);

  const visit = (S, id, o = {}) => { CUR = S; const log = { id, t0: S.t, stuck: [], unreach: [], zstuck: [], notes: [], deaths: 0, hp0: S.hp }, frames = [];
    if (o.heal) { S.hp = SIM.maxHP(S); S.cond = 1; S.batCond = 1; S.bleed = 0; }   // rested and repaired at the base (Mac's workshop)
    if (o.gear && SIM.GEAR && S.pocket && S.pocket.length) { for (const it of S.pocket.splice(0)) { const m = SIM.GEAR.dismantle(it); for (const k in m) S.store[k] = (S.store[k] || 0) + m[k]; log.scrapped = (log.scrapped || 0) + 1; } }   // home: Mac takes the rest apart
    if (S.loc !== id) { S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 3 && S.travel; i++) SIM.step(S, {}); }
    if (S.loc !== id) { log.notes.push('did not arrive: loc=' + S.loc); return { S, log, frames }; }
    const V = SIM.LOCS[id]; log.cont = V.CONT.length; log.z0 = alive(S).length; const k0 = S.kills;
    let path = null, goal = null, goalKey = '', last = [S.x, S.y, S.t], skip = new Set(), nextSnap = S.t + 2, bossSeen = 0, carT = 0, brk = ['', 0];
    const zlast = new Map();
    const T_MAX = S.t + (o.tmax || 420);
    while (S.t < T_MAX) {
      if (SIM.outOfPlay(S)) { log.deaths++; log.notes.push('died at ' + Math.round(S.x) + ',' + Math.round(S.y) + ' t+' + Math.round(S.t - log.t0)); frames.push(['death', snap(S)]); S = SIM.respawn(S, S.t); CUR = S; return { S, log, frames }; }
      if (S.hp <= 0) { SIM.step(S, {}); continue; }
      const Z = alive(S); let near = null, nd = 1e9; for (const z of Z) { if (z.__skip && S.t - z.__skip < 20) continue; const d = Math.hypot(z.x - S.x, z.y - S.y); if (d < nd) { nd = d; near = z; } }
      const boss = Z.find((z) => z.boss);
      // choose a goal: loot on the ground → nearest zombie in range → unbroken container → remaining zombies → done
      let tgt = null, kind = '';
      const loot = S.loot.filter((l) => l.got < 0 && !skip.has('l' + l.id) && !(SIM.MATS.includes(l.k) && SIM.bagRoom(S, l.k) <= 0) && !l.hold && !(l.k === 'gear' && (S.pocket || []).length >= 3) && !(l.k === 'thr' && SIM.thrRoom(S, l.tk) <= 0));   // a full bag: leave materials
      if (loot.length) { loot.sort((a, b) => Math.hypot(a.x1 - S.x, a.y1 - S.y) - Math.hypot(b.x1 - S.x, b.y1 - S.y)); const l = loot[0]; if (Math.hypot(l.x1 - S.x, l.y1 - S.y) < 700) { tgt = [l.x1, l.y1]; kind = 'l' + l.id; } }
      if (!tgt) { const cs = V.CONT.map((c, i) => [c, i]).filter(([c, i]) => S.cont[i] && S.cont[i].brokeT < 0 && !skip.has('c' + i));
        cs.sort((a, b) => Math.hypot(a[0][1] - S.x, a[0][2] - S.y) - Math.hypot(b[0][1] - S.x, b[0][2] - S.y));
        if (cs.length && (!near || nd > 520)) { const [c, i] = cs[0], rr = c[0] === 'car' ? 118 : 105;   // stand next to it, on a free side
          const spots = [[c[1], c[2] + rr], [c[1] - rr * 1.2, c[2]], [c[1] + rr * 1.2, c[2]], [c[1], c[2] - rr * 0.85]].filter(([x, y]) => !blockedAt(V, x, y, R - 4) && !contBlocked(V, x, y, R - 4));
          spots.sort((a, b2) => Math.hypot(a[0] - S.x, a[1] - S.y) - Math.hypot(b2[0] - S.x, b2[1] - S.y));
          if (spots.length) { tgt = spots[0]; kind = 'c' + i; } else { log.unreach.push('c' + i + ' ' + c[0] + ' no free side @' + c[1] + ',' + c[2]); skip.add('c' + i); continue; } } }
      if (!tgt && near) { tgt = [near.x, near.y]; kind = 'z'; skip.delete('z'); }
      if (!tgt) break;   // all done
      // fight: fire when a zombie is within range; the boss: keep a distance
      if (S.wpn === 'bat' && near && nd < 420 && S.t - (log._sw || -9) > 0.3) { log._sw = S.t; SIM.step(S, { slot: 4 }); continue; }   // a zombie: the gun back
      const fire = near && nd < (kind[0] === 'c' && V.CONT[+kind.slice(1)] && V.CONT[+kind.slice(1)][0] === 'car' ? 300 : 520); let jx = 0, jy = 0;
      if (boss && Math.hypot(boss.x - S.x, boss.y - S.y) < 600) { if (!bossSeen) { bossSeen = S.t; frames.push(['boss', snap(S)]); } }
      const mh = SIM.maxHP(S); if (S.hp < mh * 0.45 && S.med > 0 && S.t - (log._medT || -9) > 1) { log._medT = S.t; log.meds = (log.meds || 0) + 1; SIM.step(S, { slot: 1 }); continue; }
      if ((S.bleed > S.t || S.hp < mh * 0.7) && (S.band || 0) > 0 && S.t - (log._bandT || -9) > 1) { log._bandT = S.t; log.bands = (log.bands || 0) + 1; SIM.step(S, { slot: 8 }); continue; }
      if (SIM.THR && S.thr && Object.values(S.thr).some((n) => n > 0) && S.t - (log._thT || -9) > 1.5) {   // throwables (willy.md §13y): a crowd of 4+ or the boss close
        const pack = Z.filter((z) => Math.hypot(z.x - S.x, z.y - S.y) < 480).length, bz = boss && Math.hypot(boss.x - S.x, boss.y - S.y) < 520;
        if (pack >= 4 || bz) { log._thT = S.t; (log.thrown = log.thrown || {})[S.thrSel] = (log.thrown[S.thrSel] || 0) + 1; SIM.step(S, { thrKey: 1 }); continue; } }
      const crowd = Z.filter((z) => Math.hypot(z.x - S.x, z.y - S.y) < 260).length;
      const danger = near && nd < (near.boss ? 380 : crowd > 2 ? 200 : 130);
      if (danger) { const dx = S.x - near.x, dy = S.y - near.y, d = Math.hypot(dx, dy) || 1; jx = dx / d; jy = dy / d;
        if (near.boss && near.m === 'windup') { const sd = (Math.floor(S.t / 3) % 2) ? 1 : -1; jx = -dy / d * sd; jy = dx / d * sd; }   // the boss winds up: sidestep
        if (blockedAt(V, S.x + jx * 60, S.y + jy * 60, R - 8)) { const a = Math.atan2(jy, jx) + 1.4; jx = Math.cos(a); jy = Math.sin(a); } }
      else {
        if (kind !== goalKey || !path || !path.length || (kind === 'z' && S.t - (log._plan || 0) > 1)) { goalKey = kind; log._plan = S.t; path = astar(V, S.x, S.y, tgt[0], tgt[1]); if (!path) { log.unreach.push(kind + '@' + tgt.map(Math.round)); skip.add(kind); continue; } }
        while (path.length && Math.hypot(path[0][0] - S.x, path[0][1] - S.y) < 10) path.shift();
        const isCont = kind[0] === 'c', ci = isCont ? +kind.slice(1) : -1, at = Math.hypot(tgt[0] - S.x, tgt[1] - S.y);
        if (isCont && at < (V.CONT[ci][0] === 'car' ? 22 : 24)) { const c = V.CONT[ci];   // at the container: break it, or stand still to search a car
          if (c[0] === 'car') { carT += DT; if (carT > 5) { log.notes.push('car ' + ci + ' not searched after 5 s (srch ' + S.cont[ci].srch.toFixed(2) + ', fire ' + (fire ? 1 : 0) + ', v ' + Math.round(Math.hypot(S.vx, S.vy)) + ', d ' + Math.round(Math.hypot(S.x - c[1], (S.y - c[2]) * 1.2)) + ')'); skip.add(kind); carT = 0; } }
          else { if (brk[0] !== kind) brk = [kind, S.t]; const wantBat = !near || nd > 420; if ((S.wpn === 'bat') !== wantBat && S.t - (log._sw || -9) > 0.3) { log._sw = S.t; SIM.step(S, { slot: 4 }); continue; }   // smash boxes with the bat: save the gun
            SIM.step(S, { fire: 1 }); last = [S.x, S.y, S.t]; if (S.t - brk[1] > 14) { log.notes.push('container ' + ci + ' (' + c[0] + ') not broken after 14 s, gun cond ' + S.cond.toFixed(2)); skip.add(kind); } continue; } }
        else if (path.length) { const [px, py] = path[0], d = Math.hypot(px - S.x, py - S.y); jx = (px - S.x) / d; jy = (py - S.y) / d; carT = 0; }
        else if (at >= (isCont && V.CONT[ci][0] === 'car' ? 22 : 24)) { const d = at; if (at < 160) { jx = (tgt[0] - S.x) / d; jy = (tgt[1] - S.y) / d; } else { log.unreach.push(kind + ' path ends ' + Math.round(at) + ' px short' + (kind === 'z' && near ? ' (zombie ' + near.t + ' ' + near.m + ' @' + Math.round(near.x) + ',' + Math.round(near.y) + (blockedAt(V, near.x, near.y, 10) ? ' INSIDE A SOLID' : '') + ')' : '')); if (kind === 'z' && near) { log.zskip = (log.zskip || 0) + 1; near.__skip = S.t; } skip.add(kind); } }
        else if (!isCont && at < 40 && kind[0] === 'l') { skip.add(kind); log.notes.push('loot ' + kind + ' at ' + tgt.map(Math.round) + ' not picked up'); }
      }
      if (o.gear && SIM.GEAR && S.pocket && S.pocket.length) { const G = SIM.GEAR, score = (it) => !it ? -1 : Object.values(G.pts(it)).reduce((a, v) => a + v, 0) + it.rar * 4 + (it.kind === 'flamer' ? -30 : 0);   // wear what is better (the bot can't use a flamethrower well)
        for (let i = S.pocket.length - 1; i >= 0; i--) { const it = S.pocket[i]; if (score(it) > score(S.gear[it.slot])) { S.pocket.splice(i, 1); const prev = SIM.wearItem(S, it); if (prev) S.pocket.push(prev); (log.worn = log.worn || []).push(it.slot + ':' + it.kind + ':' + SIM.GEAR.RAR[it.rar].id + ':' + it.lv); } }
        log.found = (log.found || 0); }
      SIM.step(S, { jx, jy, fire: fire ? 1 : 0 });
      // stuck: wanted to move but barely moved in 1.5 s
      if (jx || jy) { if (S.t - last[2] > 1.5) { const moved = Math.hypot(S.x - last[0], S.y - last[1]); if (moved < 25 && !danger) { log.stuck.push([Math.round(S.x), Math.round(S.y), kind]); if (log.stuck.length <= 3) frames.push(['stuck', snap(S)]);
            if (log.stuck.filter((s) => s[2] === kind).length >= 3) skip.add(kind); path = null; } last = [S.x, S.y, S.t]; } } else last = [S.x, S.y, S.t];
      // zombies that chase but don't move for 4 s while far from the hero
      if (Math.floor(S.t * 2) !== Math.floor((S.t - DT) * 2)) for (const z of Z) {
        if (z.m !== 'chase' || Math.hypot(z.x - S.x, z.y - S.y) <= 140) { zlast.delete(z.i); continue; }
        const p = zlast.get(z.i); if (!p) { zlast.set(z.i, [z.x, z.y, S.t]); continue; }
        if (Math.hypot(z.x - p[0], z.y - p[1]) > 15) { zlast.set(z.i, [z.x, z.y, S.t]); continue; }
        if (S.t - p[2] > 4 && z.m === 'chase' && Math.hypot(z.x - S.x, z.y - S.y) > 140) { log.zstuck.push([z.i, Math.round(z.x), Math.round(z.y), z.t]); zlast.set(z.i, [z.x, z.y, S.t + 1e6]); } }
      for (const e of S.ev) if (e.k === 'collect' && e.item === 'thr' && e.t > S.t - SIM.DT * 1.5 && !e.__c) { e.__c = 1; (log.thrGot = log.thrGot || {})[e.tk] = (log.thrGot[e.tk] || 0) + 1; }
      for (const e of S.ev) if (e.k === 'collect' && e.gear && e.t > S.t - SIM.DT * 1.5 && !e.__c) { e.__c = 1; log.found = (log.found || 0) + 1; (log.rar = log.rar || [0, 0, 0, 0, 0])[e.gear.rar]++; }
      if (!Number.isFinite(S.x) || !Number.isFinite(S.y)) { log.notes.push('hero position NaN'); break; }
      if (S.t > nextSnap) { frames.push(['play', snap(S)]); nextSnap = S.t + (o.every || 25); }
    }
    log.time = Math.round(S.t - log.t0); log.kills = S.kills - k0; log.zLeft = alive(S).length; log.broken = S.cont.filter((c) => c && c.brokeT >= 0).length;
    log.hpEnd = Math.round(S.hp); log.bossDown = !!(S.bossK || {})[id] || !alive(S).some((z) => z.boss); log.lootLeft = S.loot.filter((l) => l.got < 0).length; log.belt = Object.assign({}, S.thr);
    frames.push(['end', snap(S)]);
    // home: walk back to the pickup, act, and leave
    const tr = V.TRUCK; const p2 = astar(V, S.x, S.y, tr[0] + 120, tr[1] + 60); let n = 0;
    while (p2 && p2.length && n++ < 120 * 60) { while (p2.length && Math.hypot(p2[0][0] - S.x, p2[0][1] - S.y) < 30) p2.shift(); if (!p2.length) break; const [px, py] = p2[0], d = Math.hypot(px - S.x, py - S.y); SIM.step(S, { jx: (px - S.x) / d, jy: (py - S.y) / d }); }
    for (let i = 0; i < 40 && !S.mapOpen; i++) SIM.step(S, i % 2 ? {} : { slot: 5 });
    log.mapOpened = !!S.mapOpen; S.mapOpen = 0; S.travel = { to: 'farm', t0: S.t }; for (let i = 0; i < 120 * 3 && S.travel; i++) SIM.step(S, {});
    log.home = S.loc;
    return { S, log, frames }; };
  window.BOT = { visit, snap, blockedAt, astar };
})();
