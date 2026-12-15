// live/scene.js — Willy's Defense Adventures, farm raid scene (placeholders until the real art lands).
// Pure function of t and the sim state. Layers: tiled ground → splats (blood decals) → rule letters on the ground →
// shadows → Y-SORTED objects (barn, bales, tractor, rocks, trees, gas cans, loot, zombies, dog, hero) → canopies → FX → HUD.
(function () {
  const S = (window.SCENE = {}), L = LIB, M = L.M, W = SIM.VIEW.W, H = SIM.VIEW.H;
  S.REPEAT = ['ground_tex', 'dirt_tex', ...Object.keys(window.ASSETS || {}).filter((n) => (/^(ground_|road_)/.test(n) || /_tex$/.test(n)) && n !== 'ground_tex' && n !== 'dirt_tex')];   // every location's ground tiles and road strips (willy.md §13j)
  const ASSETS = window.ASSETS;
  /* dirt paths (willy.md §13p): a distance mask of the path lines + the seamless dirt_tex, both in world space, so joins have no seams */
  const PATHFS = `
uniform sampler2D u_dirt, u_mask; uniform vec2 u_cam, u_wo, u_wsz; uniform float u_ts, u_hw;
void main(){ vec2 w = v_px + u_cam; float d = texture(u_mask, (w - u_wo) / u_wsz).r * 128.0;
  float R = u_hw + (vnoise(w / 30.0) - 0.5) * 18.0 + (vnoise(w / 8.0) - 0.5) * 5.0, e = R - d;   // ragged edge, same noise everywhere
  float m = clamp(e / 2.0 + 0.5, 0.0, 1.0), rim = clamp(1.0 - abs(e - 3.0) / 3.5, 0.0, 1.0), inner = clamp(e / 20.0, 0.0, 1.0);
  float sh = clamp(1.0 - abs(e + 4.0) / 7.0, 0.0, 1.0) * 0.2;   // soft shade on the grass just outside
  vec3 c = texture(u_dirt, w / u_ts).rgb * (0.92 + 0.08 * inner); c = mix(c, vec3(0.35, 0.24, 0.12), 0.45 * rim);
  o = vec4(c * m, m + sh * (1.0 - m)); }`;
  /* raid locations (willy.md §13j «приземлення»): paths AND roads in one pass over one mask. R = distance to a path line (as above),
     G = distance to the road's centre line, B = its side (signed: one switch at the centre, where the distance is 0, so filtering never mixes far values). The road strip (road_h) is laid along the curve: u runs with x
     (roads run left → right and bend gently), v across the road, so the dashes and kerbs follow every bend. The path uses the
     location's own surface (sand, gravel, dirt); where it runs onto the asphalt it crosses the kerb strip and its dirt breaks into crumbs that thin out on the asphalt. */
  const GROUNDFS = `
uniform sampler2D u_dirt, u_mask, u_road; uniform vec2 u_cam, u_wo, u_wsz; uniform float u_ts, u_hw, u_rh, u_rtw, u_hasr, u_sat; uniform vec3 u_rim, u_tint;
void main(){ vec2 w = v_px + u_cam, mu = (w - u_wo) / u_wsz; vec4 mk = texture(u_mask, mu); float d = mk.r * 128.0, dr = mk.g * 256.0 * (mk.b > 0.5 ? 1.0 : -1.0);
  float R = u_hw + (vnoise(w / 30.0) - 0.5) * 18.0 + (vnoise(w / 8.0) - 0.5) * 5.0, e = R - d;
  float m = clamp(e / 2.0 + 0.5, 0.0, 1.0), rim = clamp(1.0 - abs(e - 3.0) / 3.5, 0.0, 1.0), inner = clamp(e / 20.0, 0.0, 1.0);
  float sh = clamp(1.0 - abs(e + 4.0) / 7.0, 0.0, 1.0) * 0.1;
  vec3 dirt = texture(u_dirt, w / u_ts).rgb * u_tint * (0.92 + 0.08 * inner); dirt = mix(vec3(dot(dirt, vec3(0.3, 0.55, 0.15))), dirt, u_sat); vec3 c = mix(dirt, u_rim, 0.45 * rim);
  vec4 col = vec4(c * m, m + sh * (1.0 - m));
  if (u_hasr > 0.5) { float v = 0.5 + (dr + (vnoise(w / 22.0) - 0.5) * 10.0) / u_rh;   // a little wobble: crumbling kerbs
    vec4 rd = (v > 0.0 && v < 1.0) ? texture(u_road, vec2(w.x / u_rtw, v)) : vec4(0.0);
    // the path crosses the kerb strip as itself, then its dirt is carried onto the asphalt as crumbs that thin out within ~70 px
    float deep = u_rh * 0.42 - abs(dr), near = clamp((u_hw + 14.0 - d) / 44.0, 0.0, 1.0), cover = near * (1.0 - smoothstep(-4.0, 48.0, deep));
    float gr = vnoise(w / 7.0) * 0.5 + vnoise(w / 2.6) * 0.3 + vnoise(w / 20.0) * 0.2, crumb = smoothstep(1.02 - cover - 0.07, 1.02 - cover + 0.07, gr);
    vec3 rc = rd.a > 0.0 ? rd.rgb / rd.a : vec3(0.0);
    if (deep < 0.0) rc = mix(rc, c, m); else rc = mix(rc, dirt * 0.88, crumb * 0.9);
    col = vec4(rc * rd.a + col.rgb * (1.0 - rd.a), rd.a + col.a * (1.0 - rd.a));}
  o = col; }`;
  /* the night (willy.md §13j playtest fixes): a veil with the light cut out of it, not glows on top. The flashlight is a long,
     wide beam on the ground from the hero to where he looks or aims (soft edges, fading with distance); round the hero only
     a faint pool, so he stays sharp and in his own colours. The beam also warms the ground a little. */
  const NIGHTFS = `
uniform vec2 u_hero, u_dir; uniform float u_len, u_cut, u_tan, u_w0, u_dark, u_pool; uniform vec3 u_col, u_warm; uniform vec4 u_rq0, u_rq1; uniform float u_rh, u_room, u_mask;
float side(vec2 a, vec2 b, vec2 p) { vec2 e = b - a, d = p - a; return e.x * d.y - e.y * d.x; }
float inQ(vec2 p) { float s0 = side(u_rq0.xy, u_rq0.zw, p), s1 = side(u_rq0.zw, u_rq1.xy, p), s2 = side(u_rq1.xy, u_rq1.zw, p), s3 = side(u_rq1.zw, u_rq0.xy, p);
  return (s0 >= 0.0 && s1 >= 0.0 && s2 >= 0.0 && s3 >= 0.0) || (s0 <= 0.0 && s1 <= 0.0 && s2 <= 0.0 && s3 <= 0.0) ? 1.0 : 0.0; }
void main(){ vec2 d = v_px - u_hero; float along = dot(d, u_dir), perp = abs(d.x * u_dir.y - d.y * u_dir.x);
  float wid = u_w0 + along * u_tan, edge = smoothstep(wid, wid * 0.62, perp) * step(0.0, along);
  float reach = smoothstep(u_len, u_len * 0.45, along) * smoothstep(-20.0, 60.0, along) * smoothstep(u_cut, u_cut - 70.0, along);   // u_cut: a wall in the way
  float beam = edge * reach * (0.78 + 0.22 * (vnoise(v_px / 90.0)));   // a touch uneven, like a real torch
  float pool = u_pool * smoothstep(170.0, 40.0, length(d * vec2(1.0, 1.6)));
  float room = 0.0; if (u_room > 0.0) for (int k = 0; k < 5; k++) room = max(room, inQ(v_px + vec2(0.0, u_rh * float(k) / 4.0)));   // the house the hero is in: its lamps are on
  if (u_mask > 0.5) beam *= room;   // indoors the torch lights only the house, not the street through the walls
  room *= u_room; float light = clamp(max(max(beam, pool), room * 0.6), 0.0, 1.0), a = u_dark * (1.0 - 0.93 * light);
  o = vec4(u_col * a + u_warm * (beam * 0.10 + room * 0.12) * u_dark, a); }`;
  const FOGC = {}, ZVIS = new WeakMap(), BEAM = { len: 1050, tan: 0.93, w0: 60, pool: 0.62 };   // the flashlight: ~1.7× wider than before (willy.md §13z)   // the fog-of-war textures per location; how visible each zombie is at night (willy.md §13z)
  S.programs = () => { L.init(W, H, { docFace: DOC_FACE, docDesk: DOC_DESK, dogSkin: DOG_SKIN, willySkin: WILLY_SKIN, willy: WILLYFS, paths: PATHFS, ground: GROUNDFS, night: NIGHTFS }); L.glyphs('0123456789×+/:'); L.SUN = [W * 0.15, -400]; };
  const INK = [0.12, 0.08, 0.03], DUST = [0.80, 0.70, 0.52], SHADOW_DIR = [26, 14];
  // zombie placeholder looks per kind (farmer, tourist, cook, cap guy, granny): tint over the hero placeholder
  const ZT = [[0.55, 0.75, 0.45, 0.75], [0.65, 0.80, 0.55, 0.7], [0.70, 0.78, 0.62, 0.7], [0.50, 0.68, 0.50, 0.8], [0.68, 0.64, 0.78, 0.7]];
  const blood = (b) => { if (b) return b === 'slime' ? [0.35, 0.75, 0.2] : [0.62, 0.05, 0.06]; try { return localStorage.getItem('wda.blood') === 'slime' ? [0.35, 0.75, 0.2] : [0.62, 0.05, 0.06]; } catch (e) { return [0.62, 0.05, 0.06]; } };

  // ---- cut-out rig (rigcut.py parts on one canvas, trimmed by prep: ASSETS[part].crop is its box on that canvas) ----
  // gx, gy: ground point on screen; Hpx: drawn height; face: +1 right / -1 left. o: { p cycle phase (cycles), run 0..1,
  // stride, lift (fractions of the rig height), lean (rad), fall (rad, whole rig about the ground), arm (rad, near arm),
  // aim (screen angle or null), kick (recoil 0..1), gun (texture), u (uniforms), id (joint trace id) }
  const HCYC = 62, ZCYC = 46;                               // world px per walk cycle (two steps)
  const ang = (v) => Math.atan2(v[1], v[0]), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (v) => Math.hypot(v[0], v[1]);
  const rot2 = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  // stride scales with the drawn leg length (short-legged rigs take shorter, quicker steps)
  const legLen = (n) => { const R = RIGS[n]; if (!R) return 75; let t = 0, c = 0; for (const s of ['L', 'R']) if (R['hip' + s] && R['knee' + s] && R['ankle' + s]) { t += len(sub(R['knee' + s], R['hip' + s])) + len(sub(R['ankle' + s], R['knee' + s])); c++; } return c ? t / c : 75; };
  const cycOf = (n, base) => base * Math.max(0.75, Math.min(1.1, legLen(n) / 76));
  /* living motion helpers (willy.md §13ab; 3d-animator procedural.md §1, §7, performance.md §4): all pure functions of time */
  const lerpA = (a, b, w) => { let d = b - a; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); return a + d * w; };
  const sstep = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const hsh = (n) => { const q = Math.sin(n * 91.7) * 43758.5453; return q - Math.floor(q); };
  const seedOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973 * 100; };
  /* snap-and-hold twitch: about half the buckets hold the rest pose, the others snap to a hashed offset within `snap` s and hold */
  const twitch = (t, seed, per, snap) => { const q = t / per + seed, k = Math.floor(q), f = (q - k) * per, v = (j) => hsh(j * 1.37 + seed * 3.1) < 0.5 ? 0 : hsh(j * 1.7 + seed) * 2 - 1;
    return v(k - 1) + (v(k) - v(k - 1)) * sstep(f / snap); };
  /* a fall with gravity (angle 0 → A, t² until contact at Tc), then a short squash-bounce on the ground: speed stays continuous */
  const fallA = (t, A, Tc) => { if (t <= 0) return 0; if (t < Tc) return A * (t / Tc) ** 2; const v = 2 * A / Tc, w = 40, tt = t - Tc; return A + v / w * Math.exp(-12 * tt) * Math.sin(w * tt); };
  /* a damped flinch impulse: 0 → 1 at ~0.075 s → settles by ~0.5 s */
  const flinch = (t) => t <= 0 || t > 0.7 ? 0 : 2.1 * Math.exp(-8 * t) * Math.sin(14 * t);
  /* a turn: the new facing grows out of a narrow squash over 0.1 s instead of a one-frame mirror */
  const TURN = new WeakMap();
  const turnSq = (obj, face, t) => { if (!obj || typeof obj !== 'object') return 1; let r = TURN.get(obj);
    if (!r || t < r.t - 0.01) { r = { f: face, t: -9 }; TURN.set(obj, r); }
    if (r.f !== face) { r.f = face; r.t = t; } return 0.3 + 0.7 * sstep((t - r.t) / 0.1); };
  let RT = 0;   // the time the rigs breathe by (set each render)
  function rig(name, gx, gy, Hpx, face, o) {
    const R = RIGS[name], k = Hpx / R.h, f = (face > 0) === (R.face === 'right') ? 1 : -1, fwd = R.face === 'right' ? 1 : -1, sq = o.sq || 1;
    const root = [(R.footL[0] + R.footR[0]) / 2, R.h];
    const run = o.run || 0, S = (o.cyc || 90) / 2 / k * Math.min(1, run * 3), LIFT = (o.lift || 0.08) * R.h * Math.min(1, run * 3);   // stance foot slides back at exactly body speed
    // whole-rig transform: ground point → screen, mirrored to the facing (squashed through a turn), optional fall about the ground
    const Mw = M.of(M.t(gx, gy), M.r(o.fall || 0), M.s(f * k * sq, k), M.t(-root[0], -root[1]));
    const P = (q) => M.ap(Mw, q);
    const part = (pn, piv, a, at) => { const nm = name + '__' + pn, A = ASSETS[nm]; if (!A) return;
      const c = A.crop, pp = P(at), w = (c[2] - c[0]) * k, h = (c[3] - c[1]) * k;
      L.sprite(nm, 0, 0, { m: M.of(M.t(pp[0], pp[1]), M.r(o.fall || 0), M.s(f * sq, 1), M.r(a)), w, h, pivot: [(piv[0] - c[0]) * k, (piv[1] - c[1]) * k], u: o.u }); };
    // standing is never still (willy.md §13ab): breathing from two non-harmonic sines, a slow sway, the weight on one leg
    // (the other foot out front, heel up, knee soft) shifting over now and then; fades out as the gait comes in
    const ph = o.p || 0, rr = Math.min(1, run * 3), LL = legLen(name), tt = o.t !== undefined ? o.t : RT, sd = o.seed !== undefined ? o.seed : seedOf(o.id || name);
    const idl = (o.idle !== undefined ? o.idle : 1) * (1 - rr), br = 0.6 * Math.sin(2 * Math.PI * tt / 3.3 + sd) + 0.4 * Math.sin(2 * Math.PI * tt / 2.05 + sd * 1.7);
    const wsh = Math.max(-1, Math.min(1, 1.7 * Math.sin(2 * Math.PI * tt / 7.3 + sd * 2.3))), wOn = { L: (1 + wsh) / 2, R: (1 - wsh) / 2 };   // weight on each leg
    const drop = LL * (0.06 + 0.07 * rr + 0.09 * rr * (1 + Math.cos(4 * Math.PI * ph)) / 2 + 0.012 * br * idl + (o.crouch || 0));   // a slight crouch + the double-support dip + breath + a buckle
    const hipMid = [(R.hipL[0] + R.hipR[0]) / 2, (R.hipL[1] + R.hipR[1]) / 2], lean = ((o.lean || 0) + idl * (0.014 * br + 0.022 * Math.sin(2 * Math.PI * tt / 5.1 + sd))) * fwd;
    const legs = {};
    for (const s of ['L', 'R']) {
      const H0 = R['hip' + s], K0 = R['knee' + s], A0 = R['ankle' + s]; if (!H0 || !K0 || !A0) continue;
      const l1 = len(sub(K0, H0)), l2 = len(sub(A0, K0));
      let u = (ph + (s === 'L' ? 0 : 0.5)) % 1; if (u < 0) u += 1;
      let dx, lift = 0, toe = 0;
      if (u < 0.5) dx = S * (0.5 - 2 * u);                                       // stance: slides back at body speed
      else { const v = (u - 0.5) / 0.5, e = v * v * (3 - 2 * v); dx = -S / 2 + S * e; lift = LIFT * Math.sin(Math.PI * v); /* clears the ground at once (toe-off) */ toe = -0.35 * Math.sin(Math.PI * v) * run; }
      if (idl > 0) { const fr = 1 - wOn[s]; dx += idl * LL * (0.13 * fr - 0.03 * wOn[s]); lift += idl * LL * 0.018 * fr; toe -= 0.16 * fr * idl; }   /* the free foot out front, heel up */
      lift = Math.min(lift, 0.2 * (l1 + l2)); const Hh = [H0[0], H0[1] + drop], T = [H0[0] + 0.3 * (A0[0] - H0[0]) + fwd * dx, A0[1] - lift];   /* the stride is centred under the hip */
      let dv = sub(T, Hh), d = Math.max(Math.abs(l1 - l2) + 0.35 * Math.min(l1, l2), Math.min(len(dv), l1 + l2 - 0.5)); const a0 = ang(dv);
      const al = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
      const ka = a0 - al * fwd, Kn = [Hh[0] + l1 * Math.cos(ka), Hh[1] + l1 * Math.sin(ka)];   // knees always bend forward (no flip)
      const An = [Kn[0] + (T[0] - Kn[0]) * l2 / Math.max(1e-3, len(sub(T, Kn))), Kn[1] + (T[1] - Kn[1]) * l2 / Math.max(1e-3, len(sub(T, Kn)))];
      legs[s] = { H0, K0, A0, Hh, Kn, An, th: ang(sub(Kn, Hh)) - ang(sub(K0, H0)), sh: ang(sub(An, Kn)) - ang(sub(A0, K0)), toe: toe * fwd };
    }
    // far leg first (darker), body, near leg, near arm + gun
    const far = fwd * f > 0 ? 'L' : 'R', near = far === 'L' ? 'R' : 'L';
    const drawLeg = (s, dark) => { const g = legs[s]; if (!g) return; const uu = o.u;
      if (dark) o.u = Object.assign({}, uu, { tint: [0.72, 0.72, 0.8, 0.35] });
      part('thigh' + s, g.H0, g.th, g.Hh); part('shin' + s, g.K0, g.sh, g.Kn); part('foot' + s, g.A0, g.toe, g.An); o.u = uu;
      if (L.TRACE) { L.joint(o.id, 'hip' + s, P(g.Hh)); L.joint(o.id, 'knee' + s, P(g.Kn)); L.joint(o.id, 'ankle' + s, P(g.An)); } };
    drawLeg(far, true);
    const bodyAt = [hipMid[0], hipMid[1] + drop];
    /* a second (far) arm, if the drawing had both cut out: drawn behind the body, swinging against the near one */
    if (R.shR && R.shL) { const sh0 = R.shL, hd0 = R.handL, shW = sub(sh0, hipMid), shP = [hipMid[0] + rot2(shW, lean)[0], bodyAt[1] + rot2(shW, lean)[1]];
      const dk = o.u; o.u = Object.assign({}, dk, { tint: [0.72, 0.72, 0.8, 0.3] });
      part('armL', sh0, -(o.arm || 0) * fwd * 0.5 + 0.22 * Math.sin(2 * Math.PI * ph) * run + lean - idl * 0.05 * Math.sin(2 * Math.PI * tt / 2.9 + sd) * fwd, shP); o.u = dk; }
    part('body', hipMid, lean, bodyAt);
    drawLeg(near, false);
    if (L.TRACE) { const hv = rot2(sub(R.head, hipMid), lean); L.joint(o.id, 'ground', [gx, gy]); L.joint(o.id, 'head', P([bodyAt[0] + hv[0], bodyAt[1] + hv[1]])); L.joint(o.id, 'hip', P(bodyAt)); }
    // the near arm (rigcut cuts one arm: shR/handR or shL/handL), pinned to the leaning body at the shoulder
    const as = R.shR ? 'R' : (R.shL ? 'L' : null);
    if (as) { const sh0 = R['sh' + as], hd0 = R['hand' + as], shW = sub(sh0, hipMid), shP = [hipMid[0] + rot2(shW, lean)[0], bodyAt[1] + rot2(shW, lean)[1]];
      const rest = ang(sub(hd0, sh0)); let a;
      const free = (o.arm || 0) * fwd - 0.22 * Math.sin(2 * Math.PI * ph) * run + lean + idl * 0.06 * Math.sin(2 * Math.PI * tt / 2.7 + sd) * fwd;   // hangs and sways a little when standing
      if (o.aim !== null && o.aim !== undefined) { const dir = [Math.cos(o.aim) * f, Math.sin(o.aim) * 0.85], aa = ang(dir) - rest - (o.kick || 0) * 0.25 * fwd, w = o.aimW !== undefined ? o.aimW : 1;
        let d = aa - free; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); a = free + d * w; }   /* blends into and out of the aim (willy.md §13ab) */
      else a = free;
      part('arm' + as, sh0, a, shP);
      if (o.gun) { const hand = [shP[0] + rot2(sub(hd0, sh0), a)[0], shP[1] + rot2(sub(hd0, sh0), a)[1]], hp = P(hand), G = ASSETS[o.gun];
        const bat = o.gun === 'bat', sg = o.gun === 'shotgun' || o.gun === 'g_rifle' || o.gun === 'g_crossbow' || o.gun === 'g_flamer', gw = R.h * (bat ? 0.42 : o.gun === 'g_rifle' ? 0.46 : o.gun === 'g_crossbow' ? 0.42 : o.gun === 'g_flamer' ? 0.44 : sg ? 0.4 : 0.2) * k, gh = gw * G.h / G.w, ga = rest + a;
        L.sprite(o.gun, 0, 0, { m: M.of(M.t(hp[0], hp[1]), M.r(o.fall || 0), M.s(f * sq, 1), M.r(ga)), w: gw, h: gh, pivot: bat ? [gw * 0.1, gh * 0.5] : sg ? [gw * 0.36, gh * 0.62] : [gw * 0.28, gh * 0.62], u: o.u });
        if (L.TRACE) { L.joint(o.id, 'grip', hp); } }
      if (L.TRACE) L.joint(o.id, 'sh' + as, P(shP)); }
  }
  /* Willy the paper doll in 8 directions (willy.md §13uh): 5 drawn views (s, se, e, ne, n) + 3 mirrors; each view is a stack of
     layers (cap, head, pack, torso, arm, hand, leg, foot) from live/rig8.js, so the gear can swap a layer later.
     o.hd = the heading on screen [dx, dy] (the move, or the aim while shooting); the rest of o is the same as rig(). */
  const V8 = ['e', 'se', 's', 'se', 'e', 'ne', 'n', 'ne'], M8 = [1, 1, 1, -1, -1, -1, 1, 1];   // sector (0 = east, 45° steps clockwise on screen) → view, mirror
  const GUN8 = { s: 'L', se: 'L', e: 'L', ne: 'R', n: 'R' }, SW8 = { s: 0, se: 0.75, e: 1, ne: 0.75, n: 0 }, DP8 = { s: 1, se: 0.55, e: 0, ne: -0.55, n: -1 };
  const OLDRIG = typeof location !== 'undefined' && /[?&]rig=old/.test(location.search);
  /* the view: from the heading hd (aim / swing target) if given, else the sector the sim keeps (ST.look8); no render-time memory, so any
     state draws the same, in any order */
  const sector8 = (hd, keep) => Math.hypot(hd[0], hd[1]) < 1e-3 ? (keep ?? 2) : ((Math.round(Math.atan2(hd[1], hd[0]) / (Math.PI / 4)) % 8) + 8) % 8;
  // Willy only. Shape light and soft contact shade in the original layer UVs.
  const WILLYFS = `
uniform sampler2D u_tex;
uniform vec4 u_src, u_tint;
uniform vec4 u_ink;
uniform vec3 u_faceFoot; // blink, face view, rear shoe view
// Rear views show the rubber heel and collar. The diagonal toe recedes up-screen.
float sole(vec2 p, vec2 endPt) {
  float t = clamp(dot(p,endPt) / dot(endPt,endPt),0.,1.);
  return length(p - endPt*t) + .042*t;
}
vec4 rearShoe(vec2 uv, float diagonal) {
  vec2 p = vec2((uv.x-.5)*mix(.81,1.24,diagonal),uv.y);
  vec2 toe = mix(vec2(.001,-.065),vec2(.43,-.135),diagonal);
  vec2 heel = vec2(-.22*diagonal,.71);
  float base = sole((p-heel)*vec2(1.,1.55),toe*vec2(1.,1.55));
  float upper = sole((p-heel+vec2(0,.145))*vec2(1.,1.21),toe*vec2(1.,1.21));
  vec2 q = p - heel + vec2(0,.37);
  float collar = length(vec2(q.x,max(0.,abs(q.y)-.075)*1.9));
  float d = min(base-.36,min(upper-.338,collar-.282));
  float a = 1.-smoothstep(-.044,.044,d);
  vec3 ink = vec3(.245,.135,.105);
  vec3 col = mix(ink,vec3(.92,.83,.68),1.-smoothstep(.248,.329,base));
  col = mix(col,ink,1.-smoothstep(.285,.36,upper));
  col = mix(col,vec3(.64,.215,.174),1.-smoothstep(.225,.303,upper));
  col = mix(col,ink,1.-smoothstep(.22,.31,collar));
  col = mix(col,vec3(.56,.195,.15),1.-smoothstep(.16,.25,collar));
  float tab = max(abs(q.x)-.046,abs(q.y-.14)-.108);
  col = mix(col,vec3(.76,.58,.42),1.-smoothstep(-.035,.035,tab));
  col *= .91 + .14 * smoothstep(-.28,.12,q.x);
  return vec4(col*a,a);
}
uniform vec4 u_light; // horizontal light direction, top occlusion, occlusion reach
void main(){
  vec2 uv = mix(u_src.xy, u_src.zw, v_uv);
  vec4 c = texture(u_tex, uv);
  if (u_faceFoot.z > .0) c = rearShoe(uv, u_faceFoot.z - 1.);
  // Round both overlapping ends of the trouser leg, including the outline.
  if (u_src.y > .0 || u_src.w < 1.) {
    float tip = u_src.y > .0 ? v_uv.y : 1. - v_uv.y;
    vec2 d = vec2((uv.x - .5)*2., max(0.,1. - tip*4.5));
    c *= 1. - smoothstep(.94,1.04,dot(d,d));
  }
  if (u_ink.a > .0) { o = u_ink*c.a; return; }
  if (u_faceFoot.x > .0) {
    vec4 eye = u_faceFoot.y < .5 ? (uv.x < .61 ? vec4(.433,.537,.10,.088) : vec4(.77,.52,.086,.087))
      : u_faceFoot.y < 1.5 ? (uv.x < .66 ? vec4(.503,.499,.101,.082) : vec4(.798,.493,.064,.079))
      : vec4(.781,.515,.073,.087);
    vec2 q = (uv-eye.xy)/eye.zw;
    float lid = .31 - .22*q.x*q.x;
    float cover = (1. - smoothstep(.80,1.09,dot(q,q))) * u_faceFoot.x;
    vec3 skin = textureLod(u_tex,vec2(uv.x,eye.y+eye.w*1.11),0.).rgb;
    float line = 1. - smoothstep(.055,.18,abs(q.y-lid));
    c.rgb = mix(c.rgb,mix(skin,vec3(.22,.10,.065),line)*c.a,cover);
  }
  float x = (uv.x - .5) * 2., y = uv.y;
  float wrap = .125 + min(.065,u_light.w * .22) - .245*x*x - .115*x*u_light.x - .155*y*y;
  float shade = u_light.y * (1. - smoothstep(.0,u_light.z,y));
  vec3 rgb = c.rgb * (1. + vec3(1.,.96,.85)*wrap - vec3(.94,1.,.79)*shade);
  o = vec4(mix(rgb,rgb*u_tint.rgb,u_tint.a),c.a);
}`;
  // Follow a sector change with a short shoulder turn. Never delay the facing used by gameplay.
  const willyTurns = new WeakMap();
  function willyTurn(actor, sec, t) {
    let prev = willyTurns.get(actor);
    if (!prev || t < prev.time || prev.sec !== sec) {
      const arc = prev && t >= prev.time ? (sec - prev.sec + 12) % 8 - 4 : 0;
      prev = { sec, time: t, direction: Math.sign(arc) };
      willyTurns.set(actor, prev);
    }
    return prev.direction * (1 - sstep((t - prev.time) / .135));
  }
  // Willy v2. Atlas rectangles are in source pixels. Skeletal coordinates use an 820-unit figure.
  // One sample per part. Round the overlapping seams at elbows and knees.
  const WILLY_SKIN = `
uniform sampler2D u_tex;
uniform vec4 u_src, u_tint;
uniform vec3 u_dye;
uniform vec2 u_seam;
uniform float u_blink;
uniform float u_shade;
void main() {
  vec4 c = texture(u_tex, mix(u_src.xy,u_src.zw,v_uv));
  if (u_blink > 0.) {
    vec2 p = mix(u_src.xy,u_src.zw,v_uv)*vec2(1536.,1024.);
    vec3 eye = p.x < 310. ? (p.x < 176. ? vec3(141,148,22) : vec3(212,148,21))
      : p.x < 615. ? (p.x < 516. ? vec3(478,147,22) : vec3(539,146,14)) : vec3(830,147,16);
    vec2 q = (p-eye.xy)/vec2(eye.z,24.);
    float lid = 1.-smoothstep(.055,.16,abs(q.y-.24+.22*q.x*q.x));
    float cover = u_blink*(1.-smoothstep(.9,1.18,dot(q,q)));
    vec3 skin = textureLod(u_tex,vec2(p.x,eye.y+26.)/vec2(1536.,1024.),0.).rgb;
    c.rgb = mix(c.rgb,mix(skin,vec3(.21,.085,.06),lid)*c.a,cover);
  }
  if (u_seam.x != 0.) {
    float along = u_seam.x < 0. ? v_uv.y : 1.-v_uv.y;
    vec2 q = vec2((v_uv.x-.5)*2.35, max(0.,1.-along*u_seam.y));
    c *= 1.-smoothstep(.89,1.05,dot(q,q));
  }
  if (u_dye.r >= 0.) {
    float value = max(c.r,max(c.g,c.b));
    float chroma = value-min(c.r,min(c.g,c.b));
    c.rgb = mix(c.rgb,value*u_dye,smoothstep(.025,.16,chroma));
  }
  c.rgb *= u_shade*mix(vec3(1.),u_tint.rgb,u_tint.a);
  o = c;
}`;
  const classicWilly = typeof location !== 'undefined' && /[?&]willy=classic/.test(location.search);
  const willyViews = [
    // head centre, cap centre, torso centre, shoulder X, hip X, shoulder height, shoe pivot
    [170,172,172,76,40,321,199],
    [470,457,478,66,36,323,460],
    [765,753,764,10,11,322,728],
    [1073,1064,1071,66,36,320,1027],
    [1375,1375,1375,76,40,321,1340]
  ];
  const willyShoes = [[143,256],[405,560],[678,861],[971,1139],[1277,1402]];
  const willyBase = { head:'cap', body:'hoodie', pants:'jeans', shoes:'sneakers' };
  // Replacement skins use the same attachment coordinates as the base atlas.
  // A slot may replace its sheet independently, without duplicating the skeleton.
  const willyWardrobe = Object.create(null);
  S.willyWardrobe = willyWardrobe;
  const willySkins = {
    leather:[.36,.29,.28], leatherpants:[.32,.32,.38], bikergloves:[.26,.23,.25], hikers:[.59,.38,.27],
    workvest:[1.15,.94,.33], workgloves:[.94,.62,.24], overalls:[.45,.66,.9], workboots:[.56,.37,.21],
    kevlar:[.42,.48,.32], tactical:[.3,.36,.26], armypants:[.53,.6,.34], combat:[.24,.23,.22],
    denimjacket:[.35,.57,.83], latex:[.75,.93,1], raincoat:[1.3,1.03,.28], khakis:[.97,.8,.51]
  };
  function drawWilly(key, gx, gy, Hpx, o) {
    if (classicWilly) return L.inked(() => rig8(key,gx,gy,Hpx,o), { r:1.8, col:INK });
    const sec = sector8(o.hd || [0,0],o.sec), view = V8[sec], i = ['s','se','e','ne','n'].indexOf(view);
    const [hx,cx,tx,shoulder,hip,shY,shoeX] = willyViews[i], f = M8[sec], k = Hpx/820;
    const world = M.of(M.t(gx,gy), M.r(o.fall || 0), M.s(f*k,k), M.t(0,-820));
    const gear = o.gear || {}, t = o.t ?? RT, run = Math.min(1,(o.run || 0)*1.22), ph = o.p || 0;
    const cycle = ph*2*Math.PI, breath = Math.sin(t*2.6 + seedOf(key))*(1-run)*(o.idle ?? 1);
    const front = i === 0 || i === 4, near = i < 3 ? -1 : 1;
    const sway = Math.sin(cycle)*run, turn = (o.turn || 0)*f, lean = o.lean || 0;
    const root = [(-8*sway + 3*breath)*Math.abs(DP8[view]),491+run*(18+8*Math.cos(cycle*2-.65)) + 92*(o.crouch || 0)];
    const spine = M.of(M.t(...root),M.r(.59*lean+.023*sway*DP8[view]+.022*turn),M.s(1,1+.012*breath),M.t(0,-491));
    const neck = M.ap(spine,[turn*8,279+2*run*Math.sin(cycle*2-.9)]);
    const skull = M.of(M.t(...neck),M.r(.44*lean+.019*breath+.014*sway),M.t(0,-279));
    const pins = o.bones ? {} : null;
    const trace = (name,p) => {
      if (pins) pins[name]=M.ap(world,p);
      if (L.TRACE) L.joint(o.id,name,M.ap(world,p));
    };
    trace('hip',root); trace('ground',[0,820]); trace('head',neck); trace('top',M.ap(skull,[0,5]));
    const paint = (atlas,slot,x,y,w,h,m,far=false,seam=0) => {
      const kind = gear[slot]?.kind, custom = kind && kind !== willyBase[slot];
      const sheet = willyWardrobe[kind]?.[atlas];
      const col = !sheet && custom && (willySkins[kind] || SIM.GEAR?.setOf?.(kind)?.col || [.57,.67,.78]);
      const shade = far ? .79 : 1;
      const F = M.of(world,m,M.s(w,h));
      G.draw(L.P.willySkin, { u_tex:G.tex(sheet || atlas), u_src:[x/1536,y/1024,(x+w)/1536,(y+h)/1024],
        u_blink:slot===null && i<3 && o.idle!==0 ? 1-sstep((Math.abs((t+1)%4.37-3)-.023)/.057) : 0,
        u_tint:o.u.tint, u_dye:col || [-1,0,0], u_shade:shade, u_seam:[seam,slot==='pants'?3.65:3.25] },
        [F[0],F[1],0,F[2],F[3],0,F[4],F[5],1]);
    };
    const body = () => {
      const layer = (slot,x,y,w,h,dx,dy,sx=1,sy=sx,parent=spine) =>
        paint('willy_upper',slot,x,y,w,h,M.of(parent,M.t(dx,dy),M.s(sx,sy)));
      const pack = () => {
        const [x,w,dx,scale] = [[65,212,-74,.70],[355,244,-126,.94],[671,198,-160,1],[943,239,-134,.99],[1278,197,-99,1]][i];
        layer('pack',x,777,w,225,dx,292+3*run*Math.sin(cycle*2-1),scale,.92);
      };
      if (i===1 || i===2) pack();
      layer('body',tx-105,484,210,266,-105,239);
      if(i===1) layer('pack',66,780,72,186,-77,292,.78,.88);
      if(i===2) layer('pack',66,780,72,186,-42,292,.82,.88);
      if (i!==1 && i!==2) pack();
      layer(null,hx-120,5,240,254,-120,32,1,1,skull);
      if (o.cap !== false) layer('head',cx-137,276,274,202,[-147,-166,-171,-158,-147][i],-5,1.07,1.03,skull);
    };
    // Map both authoring pins exactly to the two endpoints of each bone.
    const bind = (a,b,x,y,X,Y,width=1) => {
      const dx=b[0]-a[0], dy=b[1]-a[1], angle=Math.atan2(-dx,dy);
      return M.of(M.t(...a),M.r(angle),M.s(width,Math.hypot(dx,dy)/Math.hypot(X-x,Y-y)),M.r(Math.atan2(X-x,Y-y)),M.t(-x,-y));
    };
    const mv=o.mv || [0,0], speed=Math.hypot(...mv) || 1, stride=(o.cyc || 62)*.5/k*sstep(run*2.6);
    const gait = side => {
      const u=(ph+(side>0?.5:0))%1, v=Math.max(0,2*u-1);
      return [u<.5 ? .5-2*u : sstep(v)-.5, Math.sin(Math.PI*v)*run];
    };
    const leg = side => {
      const [advance,lift]=gait(side), z=front?0:side*near, id=side<0?'L':'R';
      const a=[root[0]+(hip-(front?5:0))*side,root[1]+z*4], dx=advance*stride*mv[0]*f/speed;
      const b=[side*(hip+(i===2?14:10)*(1-run))+dx,[728,731,732,731,731][i]+z*7+advance*stride*mv[1]/speed*.82-lift*39];
      const vx=b[0]-a[0],vy=b[1]-a[1],d=Math.hypot(vx,vy)||1;
      const bend=Math.sqrt(Math.max(0,119*119-d*d*.25))*SW8[view]*(.55+.45*lift);
      const knee=[a[0]+vx*.5+bend*vy/d,a[1]+vy*.5-bend*vx/d];
      const far=z<0, [left,right]=willyShoes[i];
      const footAngle=lift*(.12-.63*advance)*SW8[view];
      const foot=M.of(M.t(...b),M.r(footAngle),M.s(.93,.99));
      paint('willy_limbs','shoes',left,711,right-left,127,M.mul(foot,M.t(left-shoeX,-24)),far);
      const x=front?199:766;
      paint('willy_limbs','pants',x-52,561,104,147,bind(knee,b,52,34,48,125,.94),far,-1);
      paint('willy_limbs','pants',x-52,484,104,145,bind(a,knee,52,13,52,111,.94),far,1);
      trace('hip'+id,a); trace('knee'+id,knee); trace('ankle'+id,b); trace('toe'+id,M.ap(foot,[[0,72,104,75,0][i],i>2?40:64]));
    };
    const held = GUN8[view]==='L'?-1:1, aiming=o.aim!=null, weight=aiming?(o.aimW??1):0;
    const behind=aiming && Math.sin(o.aim)*weight<-.5;
    // The prop and both hand targets share one animated transform in rig space.
    const paired = ASSETS[o.gun] && ['shotgun','g_rifle','g_crossbow','g_flamer'].includes(o.gun);
    const pose = paired && (() => {
      const w = o.gun==='g_rifle' ? 374 : o.gun==='shotgun' ? 352 : 340;
      const h = w*ASSETS[o.gun].h/ASSETS[o.gun].w;
      const blend = (lo,hi) => lo+(hi-lo)*weight;
      const x = blend([-51,-28,37,105,42][i],[-36,2,50,110,62][i]);
      const y = blend(429,347)+sway*4+breath*2;
      const rot = blend(.24+.036*sway,aiming ? Math.atan2(Math.sin(o.aim)*.55,Math.cos(o.aim)*f) : 0);
      const scale = blend(i===3 ? .68 : front ? .84 : .96, front ? .54 : i===3 ? .74 : .91);
      const matrix = M.of(spine,M.t(x,y),M.r(rot-(o.kick||0)*.09),M.s(scale,1),M.t(-w*.36,-h*.62));
      const target = side => {
        if (i===4 && side!==held) return M.ap(spine,[-45,blend(421,340)]);
        return M.ap(matrix,side===held ? [w*.36,h*.62] : [w*(i===3 ? .59 : .68),h*.5]);
      };
      const draw = () => L.sprite(o.gun,0,0,{m:M.mul(world,matrix),w,h,u:o.u});
      return {target,draw};
    })();
    const arm = side => {
      const active=side===held, far=!front && side!==near, id=side<0?'L':'R';
      const a=M.ap(spine,[side*(shoulder+(front?10:0))+turn*9,shY+(far?-7:2)]);
      let elbow, handAngle, wrist, palm, reach, curl;
      if (paired) {
        palm=pose.target(side);
        const dx=palm[0]-a[0], dy=palm[1]-a[1], d=Math.hypot(dx,dy)||1;
        const bend=Math.min(87,Math.sqrt(Math.max(0,107*107-d*d*.25)));
        const outward = front ? side : i===3 && active ? 1 : -1;
        elbow=[a[0]+dx*.44+outward*Math.abs(dy)/d*bend,a[1]+dy*.44+Math.abs(dx)/d*bend];
        if (i===3 && active) elbow=[a[0]+22,a[1]+86];
        if (i===4) elbow=[a[0]+side*17,a[1]+85];
        handAngle=Math.atan2(elbow[0]-palm[0],palm[1]-elbow[1]);
        wrist=[palm[0]+33*Math.sin(handAngle),palm[1]-33*Math.cos(handAngle)];
      } else {
        const [swing]=gait(-side);
        let angle=lean-side*(front?.21:.13)-swing*.94*run*SW8[view]+breath*.022;
        reach=1-.13*run*Math.abs(swing*DP8[view]); curl=-SW8[view]*(.18+.25*run);
        if(active && aiming){
          const x=Math.cos(o.aim)*f,y=Math.sin(o.aim)*(o.gun==='bat'?1:.5);
          const da=Math.atan2(-x,y)-angle-(o.kick||0)*.25;
          angle+=Math.atan2(Math.sin(da),Math.cos(da))*weight;
          reach+=(Math.hypot(x,y)-reach)*weight; curl*=1-weight;
        } else if(active) angle+=o.arm||0;
        const along=(p,r,len)=>[p[0]-Math.sin(r)*len,p[1]+Math.cos(r)*len];
        elbow=along(a,angle-curl*.45,88*reach); handAngle=angle+curl*.55;
        wrist=along(elbow,handAngle,94*reach); palm=along(wrist,handAngle,33);
      }
      const flip=front ? -side : (far?-1:1);
      paint('willy_limbs','body',162,263,82,100,bind(a,elbow,44,32,40,79,flip*1.06),far,1);
      paint('willy_limbs','body',162,319,82,88,bind(elbow,wrist,40,23,39,85,flip*1.06),far,-1);
      const handX=[201,468,769,1073,1338][i];
      const hand=M.of(M.t(...wrist),M.r(handAngle),M.s(flip,1),M.t(-41,-6));
      const drawHand=()=>paint('willy_limbs','gloves',handX-41,402,82,76,hand,far);
      if (paired && !active && i<3) {
        trace('sh'+id,a); trace('elbow'+id,elbow); trace('wrist'+id,wrist); trace('hand'+id,palm);
        return drawHand;
      }
      drawHand();
      if (paired && active) trace('grip',palm);
      if(!paired && active && o.gun && ASSETS[o.gun]){
        const asset=ASSETS[o.gun], bat=o.gun==='bat';
        const w=820*(bat ? .42 : .2);
        const h=w*asset.h/asset.w;
        L.sprite(o.gun,0,0,{m:M.of(world,M.t(...palm),M.r(Math.PI/2+handAngle),M.s(reach,1)),w,h,
          pivot:bat?[w*.1,h*.5]:[w*.28,h*.62],u:o.u});
        trace('grip',palm);
      }
      trace('sh'+id,a); trace('elbow'+id,elbow); trace('wrist'+id,wrist); trace('hand'+id,palm);
    };
    const last=front?(mv[1]*gait(-1)[0]>0?-1:1):near;
    // In profile and three-quarter views the far hand passes behind both thighs.
    const behindBody = side => (side===held && aiming && weight>.5) ? behind : (!front && side!==near);
    const leftBehind=behindBody(-1), rightBehind=behindBody(1);
    if (paired) {
      leg(-last); leg(last);
      if (i>=3) {
        arm(-held); pose.draw();
        if (front) arm(held);
        body();
        if (!front) arm(held);
      } else {
        if (front) body();
        const drawFarHand=arm(-held);
        if (!front) body();
        pose.draw(); arm(held); drawFarHand();
      }
    } else {
      if (leftBehind) arm(-1);
      if (rightBehind) arm(1);
      leg(-last); leg(last);
      body();
      if (!leftBehind) arm(-1);
      if (!rightBehind) arm(1);
    }
    if (pins) {
      const link = (a,b) => {
        const [x,y]=pins[a], [u,v]=pins[b], len=Math.hypot(u-x,v-y);
        const dx=(u-x)/len,dy=(v-y)/len;
        G.draw(L.P.solid,{u_col:[.12,.95,1],u_a:.93},[u-x,v-y,0,-dy*3,dx*3,0,x+dy*1.5,y-dx*1.5,1]);
      };
      link('hip','head'); link('head','top');
      for(const id of ['L','R']){
        link('head','sh'+id); link('sh'+id,'elbow'+id); link('elbow'+id,'wrist'+id); link('wrist'+id,'hand'+id);
        link('hip','hip'+id); link('hip'+id,'knee'+id); link('knee'+id,'ankle'+id); link('ankle'+id,'toe'+id);
      }
      for(const [name,[x,y]] of Object.entries(pins)) if(name!=='ground' && name!=='grip'){
        L.rrect(x-5,y-5,10,10,5,[.02,.12,.18,1]); L.rrect(x-3,y-3,6,6,3,[1,.87,.28,1]);
      }
    }
  }
  function rig8(key, gx, gy, Hpx, o) {
    const RG = window.RIG8, sec = sector8(o.hd || [0, 0], o.sec), vw = V8[sec], R = RG.views[vw], f = M8[sec], k = Hpx / RG.H, sq = o.sq || 1, H = RG.H;
    const Mw = M.of(M.t(gx, gy), M.r(o.fall || 0), M.s(f * k * sq, k), M.t(0, -H)), P = (q) => M.ap(Mw, q);
    const rearDiag = vw === 'ne', side = vw === 'e';
    // The NE torso and pack were drawn facing opposite the head. L/R are screen slots.
    const mir = R.mir || {}, near = rearDiag ? 'R' : R.near || 'both', farS = near === 'both' ? null : near === 'L' ? 'R' : 'L';
    const run = Math.min(1, (o.run || 0) * 1.2), ph = o.p || 0, tt = o.t !== undefined ? o.t : RT, sd = seedOf(key), idl = (o.idle !== undefined ? o.idle : 1) * (1 - run);
    const br = 0.6 * Math.sin(2 * Math.PI * tt / 3.3 + sd) + 0.4 * Math.sin(2 * Math.PI * tt / 2.05 + sd * 1.7);
    const step = 2 * Math.PI * ph, sway = Math.sin(step) * run;
    const blink = o.idle === 0 ? 0 : 1 - sstep((Math.abs((tt + sd) % 4.37 - 2) - .024) / .056);
    const swK = SW8[vw], dpK = DP8[vw], drop = H * (0.027 * sstep(run * 2.3) + 0.011 * run * (1 + Math.cos(2 * step - .72)) + 0.004 * br * idl) + (o.crouch || 0) * 40, lean = o.lean || 0;
    const shift = -4.5 * Math.abs(dpK) * sway + 2.9 * idl * Math.sin(tt * 1.54 + sd);
    const roll = .036 * sway * dpK + .014 * br * idl;
    const turn = (o.turn || 0) * f;
    const twist = .045 * run * Math.cos(step - .32) * swK + .075 * turn;
    // Depth from the facing and the moving foot. Keep the ankle and grip pivots fixed.
    const light = (s, travel) => {
      const depth = (farS ? (s === farS ? -1 : 1) : 0) * .72 + travel * .64;
      return { tint: o.u.tint, depth };
    };
    /* one layer: r = its rest data, at = where its pivot goes (rig units), a = its angle (0 = as at rest; + turns the tip left),
       mm = mirrored drawing, sy = vertical stretch, src = a slice of the drawing (the thigh / shin halves) */
    const lay = (r, at, a, mm, u, sy, src) => { const nm = r.img, A = ASSETS[nm]; if (!A) return; const c = A.crop, s = r.s * k, pp = P(at), m1 = mm ? -1 : 1;
      const depth = u?.depth || 0, end = r === R.handL || r === R.handR || r === R.footL || r === R.footR;
      const rearFoot = (r === R.footL || r === R.footR) && dpK < 0 ? (rearDiag ? 2 : 1) : 0;
      const sx = s * (1 + depth * (end ? .095 : .059)), syPx = s * (sy || 1) * (end ? 1 + depth * .075 : 1);
      const sv = src || [0, 0, 1, 1], w = rearFoot ? (rearDiag ? 44 : 29) * k : (c[2] - c[0]) * sx, h = rearFoot ? 41 * k : (c[3] - c[1]) * syPx, hh = h * (sv[3] - sv[1]);
      const m = M.of(M.t(pp[0], pp[1]), M.r(o.fall || 0), M.s(f * sq * m1, 1), M.r(a * m1));
      const pivot = rearFoot ? [w * (rearDiag ? .32 : .5), h * .13] : [(r.piv[0] - c[0]) * sx, (r.piv[1] - c[1]) * syPx - sv[1] * h];
      if ((L.sp && !L.sp.ink) || L.ONLY.length) return L.sprite(nm, 0, 0, { m, w, h: hh, src: sv, pivot, u: u || o.u });
      const F = M.mul(m, [w, 0, 0, hh, -pivot[0], -pivot[1]]);
      const contact = r === R.head ? 0.32 : r === R.torso ? 0.41 : r === R.cap ? 0 : 0.23;
      G.draw(L.P.willy, { u_tex: G.tex(nm), u_src: sv, u_ink: L.sp ? [...L.sp.ink, 1] : [0,0,0,0],
        u_faceFoot: [r === R.head && dpK >= 0 ? blink : 0, vw === 's' ? 0 : vw === 'se' ? 1 : 2, rearFoot], u_tint: (u || o.u).tint,
        u_light: [f * m1 + twist * 3, contact, r === R.head ? 0.57 : 0.36, depth] },
        [F[0], F[1], 0, F[2], F[3], 0, F[4] + (L.sp ? L.sp.dx : 0), F[5] + (L.sp ? L.sp.dy : 0), 1]); };
    /* planted feet (like rig()): in stance a foot slides back along the real move at body speed, in swing it lifts and reaches forward;
       the leg is a two-bone IK to that foot. Side-on views bend the knee; facing / back views mostly shorten the leg instead (the bend is in depth) */
    const mv = o.mv || [0, 0], mvl = Math.hypot(mv[0], mv[1]), dir = mvl > 1 ? [mv[0] * f / mvl, mv[1] / mvl] : [0, 0], STR = (o.cyc || 62) / 2 / k;   // stride: half a cycle, in rig units
    const fs = vw === 's' || vw === 'n' ? (dir[0] >= 0 ? 1 : -1) : 1, kw = swK;
    const legOf = (s) => { let u = (ph + (s === 'L' ? 0 : 0.5)) % 1; if (u < 0) u += 1; let st, lift = 0;
      if (u < 0.5) st = 0.5 - 2 * u; else { const v = (u - 0.5) / 0.5, e = v * v * (3 - 2 * v); st = -0.5 + e; lift = Math.sin(Math.PI * v); }
      const rr = sstep(run * 2.45);   /* the stride is the full half cycle at any speed: a planted foot keeps still on the ground */
      return { off: [dir[0] * STR * st * rr, dir[1] * STR * st * rr], lift: lift * rr * (15 + 3 * st), fw: st * 2, sw: lift }; };
    const leg = (s) => { const r = R['leg' + s], ft = R['foot' + s], g = legOf(s), mm = mir.foot === s, a0 = (mm ? -1 : 1) * r.a0, u = light(s, g.fw * dir[1] * run), A = ASSETS[r.img]; if (!A) return;
      const z = farS ? (s === near ? 1 : -1) : 0;
      const hipX = r.at[0] * (rearDiag ? .77 : 1);
      const at = [hipX + shift, r.at[1] + drop + z * 2], c = A.crop, L1 = r.len * 0.5;
      const stance = (s === 'L' ? -1 : 1) * (side ? 7 : 3) * (1 - run);
      const T = [hipX + stance + g.off[0], r.at[1] + r.len + z * 4 + g.off[1] * .66 - g.lift], dv = [T[0] - at[0], T[1] - at[1]], d = Math.min(Math.hypot(dv[0], dv[1]), r.len * 1.25);
      const aT = Math.atan2(-dv[0], dv[1]), al = Math.acos(Math.min(1, d / r.len)) * kw * (.36 + .56 * g.sw * run), sy = Math.max(0.6, d / Math.max(1e-3, r.len * Math.cos(al)));
      const th = aT - al * fs, sa = aT + al * fs;
      const kv = Math.min(0.8, Math.max(0.2, (r.piv[1] + L1 / r.s - c[1]) / (c[3] - c[1])));   // the knee as a fraction of the drawing's height
      const knee = [at[0] - Math.sin(th) * L1 * sy, at[1] + Math.cos(th) * L1 * sy], ank = [knee[0] - Math.sin(sa) * L1 * sy, knee[1] + Math.cos(sa) * L1 * sy];
      const vh = [knee[0] + Math.sin(sa) * L1 * sy, knee[1] - Math.cos(sa) * L1 * sy];   // the shin is drawn as if its hip were here, so the knee lands on the knee
      lay(r, vh, sa - a0, mm, u, sy, [0, kv - 0.125, 1, 1]);   // the shin first (the thigh overlaps it at the knee)
      lay(r, at, th - a0, mm, u, sy, [0, 0, 1, kv + 0.125]);
      lay(ft, ank, (0.10 - .41 * g.fw) * swK * g.sw * run * fs, mm, u);
      if (L.TRACE) { L.joint(o.id, 'hip' + s, P(at)); L.joint(o.id, 'knee' + s, P(knee)); L.joint(o.id, 'ankle' + s, P(ank)); } };
    const gunS = GUN8[vw], tor = R.torso;
    const armOf = (s) => { const r = R['arm' + s], mm = mir.arm === s, a0 = (mm ? -1 : 1) * r.a0, opp = legOf(s === 'L' ? 'R' : 'L');
      let g = (s === 'L' ? 1 : -1) * (R.armA || 0) * (1 - 0.6 * run) - fs * swK * 0.45 * run * opp.fw + idl * 0.05 * Math.sin(2 * Math.PI * tt / 2.7 + sd + (s === 'L' ? 0 : 1)) + lean;
      let sy = 1 - 0.14 * Math.abs(dpK) * run * Math.abs(opp.fw), lf = 1, up = 0;
      if (s === gunS && o.aim !== null && o.aim !== undefined) {   /* the arm held out level at the aim: toward or away from the camera it is foreshortened to half */
        const wx = Math.cos(o.aim) * f, wy = Math.sin(o.aim), wl = Math.hypot(wx, wy) || 1, ax = wx / wl, ay = wy / wl * (o.gun === 'bat' ? 1 : 0.5),   /* a bat swing is already an arc drawn on screen */ aw = o.aimW !== undefined ? o.aimW : 1;
        const ga = Math.atan2(-ax, ay) - (o.kick || 0) * 0.25; lf = Math.hypot(ax, ay); up = Math.max(0, -ay) * 2 * aw;
        let d = ga - g; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); g += d * aw; sy = sy * (1 - aw) + lf * aw; lf = 1 - (1 - lf) * aw; }
      else if (s === gunS) g += (o.arm || 0);
      const shoulder = rearDiag ? (s === 'R' ? 28 : -33) : side && s === farS ? 13 : r.at[0];
      const at = [shoulder + lean * 20 + shift + roll * 78 + (s === 'L' ? 1 : -1) * twist * 65, r.at[1] + drop + roll * shoulder + (farS ? (s === near ? 3 : -3) : 0)];
      return { r, mm, a0, g, at, sy, lf, up, tip: [at[0] - Math.sin(g) * r.len * sy, at[1] + Math.cos(g) * r.len * sy] }; };
    const arm = (s) => { const A = armOf(s), u = light(s, (A.tip[1] - A.at[1] - A.r.len) * .005 + (s === 'L' ? -1 : 1) * Math.cos(step) * dpK * run); lay(A.r, A.at, A.g - A.a0, A.mm, u, A.sy); lay(R['hand' + s], A.tip, A.g, near === 'both' ? s === 'R' : s === farS, u);
      if (s === gunS && o.gun && ASSETS[o.gun]) { const G = ASSETS[o.gun], hp = P([A.tip[0] - 18 * Math.sin(A.g), A.tip[1] + 18 * Math.cos(A.g)]), bat = o.gun === 'bat', sg = o.gun === 'shotgun' || o.gun === 'g_rifle' || o.gun === 'g_crossbow' || o.gun === 'g_flamer';
        const gw = H * (bat ? 0.42 : o.gun === 'g_rifle' ? 0.46 : o.gun === 'g_crossbow' ? 0.42 : o.gun === 'g_flamer' ? 0.44 : sg ? 0.4 : 0.2) * k * A.lf, gh = gw * G.h / G.w / A.lf, ga = Math.PI / 2 + A.g;
        L.sprite(o.gun, 0, 0, { m: M.of(M.t(hp[0], hp[1]), M.r(o.fall || 0), M.s(f * sq, 1), M.r(ga)), w: gw, h: gh, pivot: bat ? [gw * 0.1, gh * 0.5] : sg ? [gw * 0.36, gh * 0.62] : [gw * 0.28, gh * 0.62], u: o.u });
        if (L.TRACE) L.joint(o.id, 'grip', hp); }
      if (L.TRACE) L.joint(o.id, 'sh' + s, P(A.at)); };
    const body = () => { lay(tor, [tor.at[0] + lean * 10 + shift, tor.at[1] + drop], lean * 0.5 + roll, rearDiag, o.u, 1 + 0.008 * br * idl);
      const nod = run * Math.sin(2 * step - 0.7);
      const hd = R.head, ha = lean * 0.6 + idl * 0.028 * Math.sin(2 * Math.PI * tt / 4.1 + sd) + nod * 0.018;
      const hat = [hd.at[0] + lean * 25 + shift + roll * 68 + twist * 38, hd.at[1] + drop - 1.8 * br * idl + nod * 1.3];
      lay(hd, hat, ha, false, o.u); const cp = R.cap, rel = [cp.at[0] - hd.at[0], cp.at[1] - hd.at[1]], rc = rot2(rel, ha); lay(cp, [hat[0] + rc[0], hat[1] + rc[1]], ha, false, o.u);
      if (L.TRACE) { L.joint(o.id, 'head', P(hat)); L.joint(o.id, 'top', P([hat[0], 8 + drop])); } };   /* top: the crown of the cap (the doll's full height) */
    // Shoulder straps follow the torso, the bottom of the pack settles a little later.
    const lag = Math.sin(ph * Math.PI * 2 - 0.75) * run;
    const bounce = run * (Math.cos(ph * Math.PI * 4 - 0.95) - Math.cos(ph * Math.PI * 4)) * 4;
    const pk = () => lay(R.pack, [(rearDiag ? -15 : R.pack.at[0]) + lean * 12 + shift + 54 * roll + 2 * lag - twist * 48, R.pack.at[1] + drop + bounce - br * idl], lean * 0.5 + roll + lag * 0.04, rearDiag, o.u);
    if (L.TRACE) { L.joint(o.id, 'ground', [gx, gy]); L.joint(o.id, 'hip', P([shift, tor.at[1] + drop])); }
    if (R.pack.z === 'back') pk();
    const back = armOf(gunS).up > 0.5;   /* aimed away from the camera: the gun arm is beyond the body, drawn behind it */
    if (farS) { leg(farS); leg(near); arm(farS); if (back && gunS === near) arm(near); body(); if (R.pack.z === 'front') pk(); if (!(back && gunS === near)) arm(near); }
    else { const first = dir[1] * legOf('L').fw > 0 ? 'R' : 'L'; leg(first); leg(first === 'L' ? 'R' : 'L'); if (back) arm(gunS); body(); if (R.pack.z === 'front') pk(); for (const sd2 of ['L', 'R']) if (!(back && sd2 === gunS)) arm(sd2); }
  }
  // Mac stays on his normal route until he reaches the workshop. No extra save state.
  // Keep the elbow and journal stationary. Only the hand, pen and cuff follow each stroke.
  // Eye masks stay inside the two lenses in atlas space.
  const DOC_FACE = `
uniform sampler2D u_tex;
uniform float u_close;
void main(){
  vec2 p=vec2(960.,100.)+v_uv*vec2(576.,750.);
  vec4 c=texture(u_tex,p/vec2(1536.,1024.));
  if(u_close>0.){
    bool left=p.x<1375.;
    vec2 q=left?(p-vec2(1292.,604.))/vec2(49.,45.):(p-vec2(1432.,618.))/vec2(34.,45.);
    q.y+=q.x*(left?.22:.39);
    float edge=mix(-1.25,.92,u_close)+.15*(1.-q.x*q.x);
    float lid=1.-smoothstep(edge-.08,edge+.08,q.y);
    float line=1.-smoothstep(.055,.145,abs(q.y-min(edge,.26-.23*q.x*q.x)));
    vec3 skin=mix(vec3(.74,.51,.37),vec3(.91,.71,.52),smoothstep(-1.,.8,q.y));
    c.rgb=mix(c.rgb,mix(skin,vec3(.22,.125,.09),line),max(lid,line)*(1.-smoothstep(.82,1.06,dot(q,q))));
  }
  o=c;
}`;
  const DOC_DESK = `
uniform sampler2D u_tex;
uniform vec2 u_pen;
uniform float u_breath;
void main(){
  vec2 p=v_uv*vec2(944.,1024.);
  vec2 d=(p-vec2(463.,368.))/vec2(170.,141.);
  float wrist=(1.-smoothstep(.41,1.,dot(d,d)))*(1.-smoothstep(430.,455.,p.y));
  p-=u_pen*wrist;
  p.y-=u_breath*(1.-smoothstep(95.,290.,p.y));
  o=texture(u_tex,p/vec2(1536.,1024.));
}`;
  const doctorSeated=(n,st)=>n.k==='doctor' && st.built?.hospital && !n.sp &&
    Math.hypot(n.x-n.tx,n.y-n.ty)<=4;
  function doctorDesk(x,y,t,healing,inside,zoom=1){
    const k=.104*zoom, flip=inside?-1:1;
    const base=M.of(M.t(x,y),M.s(k*flip,k),M.t(inside?-182:-300,-972));
    const phase=(t%4.8)/4.8;
    const writing=sstep(phase/.09)*(1-sstep((phase-(healing?.29:.62))/.12));
    const breath=4*Math.sin(2.7*t), nod=writing*(.19+.017*Math.sin(t*6))-.045;
    const pen=[writing*(19*Math.sin(phase*10-2)+4*Math.sin(34*t)),writing*4*Math.sin(26*t)];
    L.shadow(x+flip*25*zoom,y-2*zoom,51*zoom,13*zoom,.54);
    const F=M.mul(base,M.s(944,1024));
    G.draw(L.P.docDesk,{u_tex:G.tex('doctor_desk'),u_pen:pen,u_breath:breath},
      [F[0],F[1],0,F[2],F[3],0,F[4],F[5],1]);
    const H=M.of(base,M.t(410,66+breath),M.r(nod),M.s(.65,.65),M.t(-279,-633),M.s(576,750));
    const beat=t%8.7, dt=Math.min(Math.abs(beat-1.84),Math.abs(beat-5.61));
    const blink=1-sstep((dt-.026)/.062);
    G.draw(L.P.docFace,{u_tex:G.tex('doctor_desk'),u_close:blink},
      [H[0],H[1],0,H[2],H[3],0,H[4],H[5],1]);
  }
  const atDesk = (n,st) => n.k==='mechanic' && st.built?.workshop && !n.sp &&
    Math.hypot(n.x-n.tx,n.y-n.ty)<=4;
  function macDesk(x,y,t,job,bench,zoom=1) {
    const k=.129*zoom, world=M.of(M.t(x,y),M.s(k,k),M.t(-240,-990));
    const part=(rect,X,Y,px,py,angle=0,sx=1,sy=sx)=>{
      const [l,u,r,b]=rect;
      L.sprite('mac_desk',0,0,{src:[l/1536,u/1024,r/1536,b/1024],w:r-l,h:b-u,
        m:M.of(world,M.t(X,Y),M.r(angle),M.s(sx,sy)),pivot:[px-l,py-u]});
    };
    // Pause to inspect the radio between turns. A real work order drives a faster cycle.
    const elapsed=job?t-job.t0:t, period=job?1.55:4.8;
    const phase=(elapsed/period)%1, pause=job?.16:.41;
    const work=sstep(phase/.12)*(1-sstep((phase-1+pause+.12)/.12));
    const twist=work*Math.sin(phase*Math.PI*(job?8:12));
    const inspect=1-work, lift=inspect*62+4*twist;
    L.shadow(x,y,54*zoom,15*zoom,.55);
    if (!bench) L.shadow(x+54*zoom,y,48*zoom,15*zoom,.48);
    part([1028,707,1528,984],349,bench?351:392,1100,785,.155+.022*twist,.64);
    part([5,173,584,1014],0,0,0,0);
    part([597,7,1001,510],265,214,767,340,.14*work+.019*twist+.018*Math.sin(t*2.4),.79);
    if (!bench) part([585,550,1033,970],380,558,585,558,0,1.09);
    const radioX=bench?513:494, radioY=bench?556:596;
    part([1088,459,1528,698],radioX,radioY,1226,683,.012*twist,.63);
    const toolX=radioX-(bench?57:42)-inspect*6, toolY=radioY-123-lift*.42;
    // The wrist turns around the tip, which stays on the radio while working.
    const angle=(bench?-.49:-.34)+.058*twist-.07*inspect;
    const hand=M.of(M.t(toolX,toolY),M.r(angle),M.s(.32,.32),M.t(-1597,-638));
    const [wx,wy]=M.ap(hand,[1350,286]);
    // Solve the downward elbow from two constant lengths in the seated drawing.
    const upperLen=148, foreLen=212, dx=wx-141, dy=wy-310;
    const d=Math.hypot(dx,dy), along=(upperLen**2-foreLen**2+d*d)/(2*d);
    const bend=Math.sqrt(Math.max(0,upperLen**2-along**2));
    const ex=141+(dx*along-dy*bend)/d, ey=310+(dy*along+dx*bend)/d;
    // Close the cuff opening with a short skin overlap, anchored inside the rolled sleeve.
    const cuffAngle=Math.atan2(ey-438,ex-103);
    L.sprite('mac_hand',0,0,{src:[190/1983,190/793,780/1983,550/793],w:590,h:360,
      m:M.of(world,M.t(103,438),M.r(cuffAngle),M.s((Math.hypot(ex-103,ey-438)+30)/408,.295)),
      pivot:[182,182],u:{grade:[1,.91,0,1]}});
    const arm=M.of(M.t(ex,ey),M.r(Math.atan2(wy-ey,wx-ex)),M.s(foreLen/567,.318));
    L.sprite('mac_hand',0,0,{src:[190/1983,190/793,985/1983,550/793],w:795,h:360,
      m:M.mul(world,arm),pivot:[182,182],u:{fade:[0,.11]}});
    L.sprite('mac_hand',0,0,{src:[1250/1983,0,1760/1983,526/793],w:510,h:526,
      m:M.of(world,hand,M.t(1250,0)),u:{fade:[.19,0]}});
    L.sprite('mac_hand',0,0,{src:[1548/1983,522/793,1648/1983,775/793],w:100,h:129,
      m:M.of(world,hand,M.t(1548,522))});
  }
  // Dog v2. The four chains share an atlas, but each paw has its own ground target.
  // Inverse skinning interpolates shoulder/hip, elbow/hock and paw without cutting the fur.
  const DOG_SKIN = `
uniform sampler2D u_tex;
uniform vec4 u_rect;
uniform vec4 u_leg; // horizontal travel, joint offset, ankle height, side padding (atlas pixels)
uniform vec3 u_style; // shade, shoulder blend, ear motion
void main() {
  vec2 p = v_uv*u_rect.zw;
  if (u_leg.z > 0.) {
    p.x += (v_uv.x*2.-1.)*u_leg.w;
    float y = v_uv.y*(u_leg.z+60.);
    float t = clamp((y-39.)/(u_leg.z-39.),0.,1.);
    p.x -= u_leg.x*t + u_leg.y*4.*t*(1.-t);
    p.y = y < 39. ? y : mix(39.,180.,t)+max(0.,y-u_leg.z);
  }
  if (u_style.z != 0.) {
    float edge = smoothstep(.18,.42,abs(v_uv.x-.5));
    p.y -= u_style.z*edge*smoothstep(.04,.37,v_uv.y)*(1.-smoothstep(.42,.71,v_uv.y));
  }
  if(any(lessThan(p,vec2(0.))) || any(greaterThan(p,u_rect.zw))) discard;
  vec4 c = texture(u_tex,(u_rect.xy+p)/vec2(1536.,1024.));
  c *= mix(1.,smoothstep(.08,.4,v_uv.y),u_style.y);
  o = vec4(c.rgb*u_style.x,c.a);
}`;
  const classicDog = typeof location !== 'undefined' && /[?&]dog=classic/.test(location.search);
  const dogFacing = new WeakMap();
  const dogViews = [
    // head, trunk, scarf atlas X; neck, rump, chest joint X; projected depth
    [156,153,151,0,0,0,1], [450,440,434,63,-74,68,.71],
    [785,769,757,92,-94,96,0], [1086,1092,1100,64,-72,70,-.71],
    [1378,1378,1377,0,0,0,-1]
  ];
  function drawDog(D,x,y,t,height=82) {
    const speed=Math.hypot(D.vx,D.vy), run=Math.min(1,speed/220);
    if (classicDog) {
      dog(x,y,D.face,D.dist/46*Math.PI,run,t-D.barkT<.3,turnSq(D,D.face,t),t);
      return [x+D.face*40,y-44];
    }
    let face=dogFacing.get(D);
    if(!face || t<face.t) {
      face={sec:D.face<0?4:0,t};
      dogFacing.set(D,face);
    }
    face.t=t;
    if(speed>14 && Math.cos(Math.atan2(D.vy,D.vx)-face.sec*Math.PI/4)<.89)
      face.sec=sector8([D.vx,D.vy],face.sec);
    const sec=face.sec, i=Math.abs(4-((sec+2)%8)), mirror=M8[sec];
    const [headX,bodyX,scarfX,neck,hip,chest,depth]=dogViews[i];
    const straight=i===0 || i===4, back=i>=3, k=height/500, phase=D.dist/92;
    const step=phase*Math.PI*2, idle=1-run, bark=t-D.barkT;
    const voice=bark>=0 && bark<.3 ? Math.sin(Math.PI*bark/.3) : 0;
    const sniff=idle*(1-voice)*Math.max(0,Math.sin(t*1.24-1.6))**8;
    const breath=idle*Math.sin(t*3.8), bounce=run*(8*Math.cos(2*step-.5)-7);
    const world=M.of(M.t(x,y),M.s(k*mirror,k),M.t(0,-500));
    const spine=M.of(M.t(6*depth*run*Math.sin(step),270+bounce+3*breath),
      M.r((straight?0:.036*run*Math.sin(step)+.07*sniff-.08*voice)),M.t(0,-270));
    const part=(rect,m,shade=1,blend=0,ear=0,leg=null)=>{
      const w=rect[2]+(leg?2*leg[3]:0), h=leg?leg[2]+60:rect[3];
      const F=M.of(world,m,M.s(w,h));
      G.draw(L.P.dogSkin,{u_tex:G.tex('dog_rig'),u_rect:rect,u_style:[shade,blend,ear],u_leg:leg||[0,0,0,0]},
        [F[0],F[1],0,F[2],F[3],0,F[4],F[5],1]);
    };
    const paw=(fore,side,far)=>{
      // Short contact phase at speed, with diagonal pairs in sync.
      const u=(phase+((side>0)===fore?0:.5))%1, contact=.48-.13*run;
      const v=Math.max(0,(u-contact)/(1-contact));
      const stride=(u<contact ? contact*.5-u : (sstep(v)-.5)*contact)*92*500/82*sstep(speed/105);
      const lift=Math.sin(Math.PI*v)*run, lateral=straight?(fore===back?66:49):i===2?8:32;
      const px=(fore?chest:hip)+side*lateral;
      const z=(fore?1:-1)*depth*19+(straight?0:(far?-10:10));
      const joint=M.ap(spine,[px,305+z*.45]);
      const goal=[px+stride*D.vx*mirror/(speed||1),485+z+stride*D.vy/(speed||1)*.64-33*lift];
      const idx=straight ? (back?3:0) : fore?1:2;
      const [left,w,pin,toe]=[[100,106,52,53],[358,132,53,59],[656,160,103,48],[1030,115,60,51]][idx];
      const scale=far ? .87 : .97, dx=(goal[0]-joint[0])/scale-(toe-pin);
      const ankle=Math.max(91,(goal[1]-joint[1])/scale-43+39);
      const bend=(fore?-1:1)*(straight?0:1)*(6+20*lift);
      const pad=Math.ceil(Math.abs(dx)+Math.abs(bend)+3);
      part([left,738,w,240],M.of(M.t(...joint),M.s(scale,scale),M.t(-pin-pad,-39)),
        far?.73:1,far?0:1,0,[dx,bend,ankle,pad]);
      if(L.TRACE) L.joint('dog',(fore?'front':'rear')+(side<0?'L':'R'),M.ap(world,goal));
    };
    const tail=()=>{
      const wag=Math.sin(t*6.6+run*Math.sin(step))*(straight?.52:.24)+.11*Math.sin(step)*run;
      part([1282,742,177,228],M.of(spine,M.t(straight?0:hip-15,straight?304:245),
        M.r((straight?.64:0)+wag),M.s(straight?.54:.84,straight?.59:.91),M.t(-145,-187)));
    };
    const head=M.of(spine,M.t(neck+voice*9,194+sniff*31-voice*18+run*5*Math.sin(2*step-.8)),
      M.r((straight?.055*Math.sin(t*2):.19*sniff-.16*voice)+.027*Math.sin(step)*run));
    const skull=()=>part([headX-126,12,252,232],M.of(head,M.t(i===2?-103:-126,-199)),1,0,run*9*Math.sin(2*step-1.1)+breath*2);
    const scarf=()=>part([scarfX-128,526,256,206],M.of(spine,M.t(neck,192+sniff*10-voice*7),
      M.r(.033*run*Math.sin(step-.8)),M.s(.88,.84),M.t([-128,-151,-159,-152,-128][i],-62)));
    const pair=far=>{
      if(straight){paw(far===back,-1,far);paw(far===back,1,far);}
      else {const side=(back?1:-1)*(far?-1:1);paw(false,side,far);paw(true,side,far);}
    };
    if(!back) tail();
    pair(true);
    if(back) skull();
    const width=[218,284,320,276,223][i];
    part([bodyX-width/2,272,width,230],M.of(spine,M.t(-width/2,153)));
    pair(false);
    scarf();
    if(!back) skull();
    if(back) tail();
    return M.ap(world,M.ap(head,[straight?0:83,-12]));
  }
  // the dog: hind and fore leg strips swing about their hip/shoulder line in alternation, body rides the stride
  function dog(x, y, face, ph, run, bark, sq, t) {
    const A = ASSETS.dog_anchor, h = 82, w = h * A.w / A.h, cut = 0.70, mid = 0.52, st = 1 - Math.min(1, run * 3);
    /* trotting: one bob per step; standing (willy.md §13ab): it breathes and pants (a quick small bounce), sways a little */
    const bob = 3 * Math.abs(Math.sin(ph)) * run + st * (0.9 * Math.abs(Math.sin((t || 0) * 11)) + 0.8 * Math.sin((t || 0) * 1.9)), sw = 0.42 * run;
    const sniff = !bark && st * Math.max(0, Math.sin(t * 1.24 - 1.6)) ** 8;
    const m0 = (dx, dy, a) => M.of(M.t(x, y), M.s(face * (sq || 1), 1), M.t(dx, dy), M.r(a));
    const leg = (u0, u1, a, dark) => { const px = (u0 + u1) / 2 * w - w / 2;
      L.sprite('dog_anchor', 0, 0, { m: m0(px, -h * (1 - cut), a), w: (u1 - u0) * w, h: h * (1 - cut) + 2, src: [u0, cut - 0.02, u1, 1], pivot: [(u1 - u0) * w / 2, 2],
        u: dark ? { tint: [0.7, 0.7, 0.75, 0.3] } : {} }); };
    L.inked(() => {
      leg(0.0, mid, -sw * Math.sin(ph), false); leg(mid, 1.0, sw * Math.sin(ph), false);
      L.sprite('dog_anchor', 0, 0, { m: m0(0, -h * (1 - cut) - bob + (bark ? -2 : 0) + sniff * 1.2, (bark ? -0.05 : 0.03 * Math.sin(2 * ph) * run + st * 0.015 * Math.sin((t || 0) * 0.8) + sniff * 0.065)), w, h: h * cut + 2, src: [0, 0, 1, cut + 0.02], pivot: [w / 2, h * cut], u: {} });
    }, { r: 1.6, col: INK });
  }

  const BH = { workshop: 300, hospital: 280, garden: 190, house: 330, doghouse: 120, barrel: 130, post: 440, radio: 330 };
  const PATHC = new Map();   // smoothed path polylines per level, cut into short pieces that never wrap the strip texture
  const pathLines = (V) => { const ck = PATHC.get(V); if (ck && ck.k === V.pathsKey) return ck.out; let out = [];
    for (let P of V.PATHS) { for (let it = 0; it < 3; it++) { const Q = [P[0]]; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1];
        Q.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]); } Q.push(P[P.length - 1]); P = Q; }   /* Chaikin corners */
      const R = [P[0]]; for (let i = 1; i < P.length; i++) { const [ax, ay] = R[R.length - 1], [bx, by] = P[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 55);
        for (let k = 1; k <= n; k++) R.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); } R.wk = (V.PATHS[out.length] && V.PATHS[out.length][0] && V.PATHS[out.length][0][2]) || 1; out.push(R); }   // wk: a path drawn in the editor is narrower (its points carry a width)
    PATHC.set(V, { k: V.pathsKey, out }); return out; };
  const PMASK = new Map();   /* per location: distance to the nearest path line, 1/4 of the world size, 0..128 world px in R */
  const pathMask = (V) => { const mk = PMASK.get(V); if (mk && mk.k === V.pathsKey) return mk; const Wd = V.WORLD, K = 4, RM = 128, w = Math.ceil((Wd.x1 - Wd.x0) / K), h = Math.ceil((Wd.y1 - Wd.y0) / K), D = new Float32Array(w * h).fill(RM);
    for (const P of pathLines(V)) for (let j = 0; j + 1 < P.length; j++) { const [ax, ay] = P[j], [bx, by] = P[j + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, wk = P.wk || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RM - Wd.x0) / K)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + RM - Wd.x0) / K));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - RM - Wd.y0) / K)), j1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + RM - Wd.y0) / K));
      for (let gy = j0; gy <= j1; gy++) { const y = Wd.y0 + (gy + 0.5) * K; for (let gx = i0; gx <= i1; gx++) { const x = Wd.x0 + (gx + 0.5) * K;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), d = Math.min(RM, Math.hypot(ax + dx * t - x, ay + dy * t - y) / wk), i = gy * w + gx; if (d < D[i]) D[i] = d; } } }
    for (const [ax, ay, bx, by, e] of V.PADS || []) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;   /* parking spots: a fat segment */
      for (let gy = 0; gy < h; gy++) { const y = Wd.y0 + (gy + 0.5) * K; if (Math.abs(y - (ay + by) / 2) > Math.abs(dy) / 2 + e + RM) continue;
        for (let gx = 0; gx < w; gx++) { const x = Wd.x0 + (gx + 0.5) * K, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), d = Math.max(0, Math.hypot(ax + dx * t - x, ay + dy * t - y) - e), i = gy * w + gx; if (d < D[i]) D[i] = d; } } }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c2 = cv.getContext('2d'), im = c2.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { im.data[i * 4] = Math.round(D[i] / RM * 255); im.data[i * 4 + 3] = 255; }
    c2.putImageData(im, 0, 0); const r = { t: G.canvasTex('pathmask_' + (V.id || 'farm'), cv), o: [Wd.x0, Wd.y0], sz: [w * K, h * K], k: V.pathsKey }; PMASK.set(V, r); return r; };
  /* raid locations (willy.md §13j «приземлення»): a prop's shadow is made from its own silhouette. Each column's pixels cast from
     that column's ground line (the sprite's bottom contour) up and to the right, flattened, plus a dark contact band along the
     contour itself, so the thing sits on the ground instead of hovering over a round blob. Built once per sprite (and mirror). */
  const SHC = {}, SH_NH = 64, SH_X = 0.55, SH_Y = 0.3, SH_PAD = 8;
  S.releaseArt = n => {
    for (const key of [n, n + '~f']) {
      if (SHC[key]) G.release(SHC[key].n);
      delete SHC[key];
    }
    G.release(n);
  };
  const blur = (D, w, h, r) => { const T = new Float32Array(D.length);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += D[y * w + Math.max(0, Math.min(w - 1, x))];
      for (let x = 0; x < w; x++) { T[y * w + x] = s / (2 * r + 1); s += D[y * w + Math.min(w - 1, x + r + 1)] - D[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += T[Math.max(0, Math.min(h - 1, y)) * w + x];
      for (let y = 0; y < h; y++) { D[y * w + x] = s / (2 * r + 1); s += T[Math.min(h - 1, y + r + 1) * w + x] - T[Math.max(0, y - r) * w + x]; } } };
  const silShadow = (n, f) => { const key = n + (f ? '~f' : ''); if (key in SHC) return SHC[key];
    let T; try { T = G.tex(n); } catch (e) { T = null; } if (!T || !T.im) return (SHC[key] = null);
    const sh = SH_NH, sw = Math.max(4, Math.round(SH_NH * T.w / T.h)), c0 = document.createElement('canvas'); c0.width = sw; c0.height = sh;
    const g0 = c0.getContext('2d'); if (f) { g0.translate(sw, 0); g0.scale(-1, 1); } g0.drawImage(T.im, 0, 0, sw, sh);
    const A = g0.getImageData(0, 0, sw, sh).data, al = (i, j) => A[(j * sw + i) * 4 + 3] / 255, P = SH_PAD;
    const cw = sw + Math.ceil(sh * SH_X) + 2 * P, ch = sh + 2 * P, C = new Float32Array(cw * ch), O = new Float32Array(cw * ch), bot = new Array(sw).fill(-1);
    for (let i = 0; i < sw; i++) for (let j = sh - 1; j >= 0; j--) if (al(i, j) > 0.5) { bot[i] = j; break; }
    for (let i = 0; i < sw; i++) { const b = bot[i]; if (b < 0) continue;
      for (let j = 0; j <= b; j++) { const a = al(i, j); if (a < 0.3) continue; const hh = b - j, gx = i + hh * SH_X + P, gy = b - hh * SH_Y + P, q = a * (1 - 0.45 * hh / sh);
        for (const dx of [0, 1]) { const k = Math.round(gy) * cw + Math.floor(gx) + dx; if (q > C[k]) C[k] = q; } }
      for (let d = -1; d <= 2; d++) { const k = (b + d + P) * cw + i + P; O[k] = 1; } }
    blur(C, cw, ch, 3); blur(C, cw, ch, 2); blur(O, cw, ch, 1);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d'), im = g.createImageData(cw, ch);
    for (let k = 0; k < cw * ch; k++) { const v = 1 - (1 - Math.min(1, C[k] * 1.3) * 0.5) * (1 - Math.min(1, O[k] * 1.6) * 0.62); im.data[k * 4 + 3] = Math.round(v * 255); }
    g.putImageData(im, 0, 0); G.canvasTex('sil_' + key, cv);
    return (SHC[key] = { n: 'sil_' + key, sw, sh, cw, ch, bot }); };
  /* raid locations: the path mask plus the roads' signed distance in G (see GROUNDFS); roads: V.ROADP = [{ P: [[x, y]…], rh }] */
  const smooth = (P0) => { let P = P0; for (let it = 0; it < 3; it++) { const Q = [P[0]]; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1];
      Q.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]); } Q.push(P[P.length - 1]); P = Q; } return P; };
  const GMASK = new Map();
  const groundMask = (V) => { const mk = GMASK.get(V); if (mk && mk.k === V.pathsKey) return mk;   // the editor redraws a raid's paths (willy.md §13yc)
    const Wd = V.WORLD, K = 4, RM = 128, RD = 256, w = Math.ceil((Wd.x1 - Wd.x0) / K), h = Math.ceil((Wd.y1 - Wd.y0) / K);
    const D = new Float32Array(w * h).fill(RM), E = new Float32Array(w * h).fill(RD), Sg = new Float32Array(w * h).fill(1);
    const run = (P, R, cb) => { for (let j = 0; j + 1 < P.length; j++) { const [ax, ay] = P[j], [bx, by] = P[j + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - Wd.x0) / K)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + R - Wd.x0) / K));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - R - Wd.y0) / K)), j1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + R - Wd.y0) / K));
      for (let gy = j0; gy <= j1; gy++) { const y = Wd.y0 + (gy + 0.5) * K; for (let gx = i0; gx <= i1; gx++) { const x = Wd.x0 + (gx + 0.5) * K;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)); cb(gy * w + gx, Math.hypot(ax + dx * t - x, ay + dy * t - y), (dx * (y - ay) - dy * (x - ax)) < 0 ? -1 : 1); } } } };
    if (V.PATHS) for (const P of pathLines(V)) run(P, RM, (i, d) => { if (d < D[i]) D[i] = d; });
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, hh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
      const sx2 = fx * fx * (3 - 2 * fx), sy2 = fy * fy * (3 - 2 * fy), a = hh(xi, yi) + (hh(xi + 1, yi) - hh(xi, yi)) * sx2, b = hh(xi, yi + 1) + (hh(xi + 1, yi + 1) - hh(xi, yi + 1)) * sx2; return a + (b - a) * sy2; };
    for (const [ax, ay, bx, by, e] of V.PADS || []) run([[ax, ay], [bx, by]], RM + e * 1.25, (i, d) => {   /* a wide pad: its rim wanders (large-scale noise), never a perfect oval */
      const x = (i % w) * K + Wd.x0, y = Math.floor(i / w) * K + Wd.y0, ee = e > 120 ? e * (0.82 + 0.36 * vn(x / 230, y / 230)) : e; d = Math.max(0, d - ee); if (d < D[i]) D[i] = d; });
    for (const r of V.ROADP || []) { const P = smooth(r.P), Q = [P[0]]; for (let i = 1; i < P.length; i++) { const [ax, ay] = Q[Q.length - 1], [bx, by] = P[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 55);
        for (let k = 1; k <= n; k++) Q.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
      run(Q, RD, (i, d, sg) => { if (d < E[i]) { E[i] = d; Sg[i] = sg; } }); }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c2 = cv.getContext('2d'), im = c2.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { im.data[i * 4] = Math.round(D[i] / RM * 255); im.data[i * 4 + 1] = Math.round(E[i] / RD * 255); im.data[i * 4 + 2] = Sg[i] > 0 ? 255 : 0; im.data[i * 4 + 3] = 255; }
    c2.putImageData(im, 0, 0); const r = { t: G.canvasTex('groundmask_' + V.id, cv), o: [Wd.x0, Wd.y0], sz: [w * K, h * K], k: V.pathsKey }; GMASK.set(V, r); return r; };
  const SCENE_BLD = {};   /* per walk-in building: r = how far the roof is gone (hero inside), d = how far the door is open */
  const SCENE_GATE = {};   /* how far each gate is swung open (eased per frame) */
  const BV = { workshop: [-0.44, 0.24, -0.01, 0.02, 0.43, 0.22], hospital: [-0.44, 0.29, 0.06, 0, 0.49, 0.32] };   /* the V of each building's base, measured on the art */   /* drawn heights of the base buildings */
  const MATTX = { plank: 'mat_planks', scrap: 'mat_scrap', nail: 'mat_nails', cloth: 'mat_cloth' };
  const gIcon = (it) => { const k = SIM.GEAR.kindOf(it).icon; return ASSETS[k] ? k : it.slot === 'weapon' ? 'pistol' : 'backpack'; };   // equipment icon (willy.md §13w)
  const rgb = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  // raid containers (willy.md §13j): [own art, stand-in, unused, stand-in tint] and the drawn height in world px
  const CART = { box: ['box', 'crate', 0, [0.95, 0.82, 0.6, 0.45]], trash: ['trash_can', 'bucket', 0, [0.55, 0.62, 0.68, 0.55]], crate: ['crate_big', 'crate', 0, null],
    cabinet: ['cabinet', 'crate', 0, [0.7, 0.5, 0.35, 0.5]], toolbox: ['toolbox', 'crate', 0, [0.9, 0.22, 0.18, 0.55]], arcade: ['arcade', 'crate', 0, [0.6, 0.3, 0.95, 0.55]],
    car: ['car', 'truck', 0, [0.55, 0.62, 0.75, 0.55]], stash: ['stash', 'crate', 0, [1, 0.8, 0.2, 0.65]] };
  const DH = { box: 62, trash: 95, crate: 120, cabinet: 150, toolbox: 70, arcade: 190, car: 210, stash: 100 };
  // an item's icon centred at x, y, s px tall (loot.js item names; shells are code-drawn)
  const itemIcon = (k, x, y, s) => { if (k === 'shells') { const q = s / 40; for (let i = 0; i < 3; i++) { const bx = x - 17 * q + i * 12 * q, by = y - 13 * q;
      L.rrect(bx, by, 10 * q, 26 * q, 4 * q, [0.88, 0.22, 0.16], [0.6, 0.1, 0.08], 1); L.rrect(bx, by + 18 * q, 10 * q, 8 * q, 3 * q, [0.98, 0.82, 0.38], [0.75, 0.55, 0.2], 1); } return; }
    const tx = MATTX[k] || ({ coin: 'coin', med: 'medkit', food: 'food', water: 'water', battery: 'battery' })[k], A = ASSETS[tx]; if (!A) return; const w = s * A.w / A.h; L.sprite(tx, x - w / 2, y - s / 2, { w, h: s }); };
  /* the doll lab (?doll in the url, willy.md §13uh): Willy's paper doll in all 8 directions, still / walking / aiming, on plain grass */
  S.dollLab = (t, o = {}) => { RT = t; const rows = o.rows || ['idle', 'walk', 'walk2', 'aim'], DIRS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
    const hp = o.h || 150, cw = W / 8.4, rh = H / (rows.length + 0.4);
    L.beginBG([0.45, 0.62, 0.25, 1]); L.sprite('ground_tex', 0, 0, { w: W, h: H, src: [0, 0, W / 640, H / 640] }); L.beginComp();
    rows.forEach((row, j) => DIRS.forEach(([dx, dy], i) => { const x = cw * (i + 0.7), y = rh * (j + 1) + 10, wk = row.startsWith('walk');
      const ph = (o.ph !== undefined ? o.ph : t * 200 / 62) + (row === 'walk2' ? 0.25 : 0), ra = row === 'aim' ? Math.atan2(dy, dx) : null;
      L.shadow(x + 5, y + 1, 44, 14, 0.6);
      drawWilly('lab' + i + row, x, y, hp, { p: wk ? ph : 0, run: wk ? 0.77 : 0, cyc: 62, mv: wk ? [dx * 200, dy * 200] : [0, 0], hd: [dx, dy], aim: ra, aimW: 1,
        idle: 1, gear:o.gear, bones:o.bones, cap:o.cap, gun: o.gun ?? 'pistol', u: { tint: [1, 1, 1, 0] }, id: 'lab' }); }));
    L.finish(t, { bloom: [0.16, 0.14], vignette: 0.5 }); };
  /* the farm's map picture (willy.md §13ad): the farm changes (buildings, levels, the editor, the home's turn), so the game renders it itself,
     like tools/minimap_bake.mjs does for the raids — the world only, by day, no actors, one screen tile a frame into bg_mm_farm (1/4 scale);
     redone when the layout changes, the old picture stays until the new one is done */
  const FMB = { sig: null, job: null, chk: -1e9, ok: 0 }, FMB_K = 0.25;
  const farmSig = (ST) => JSON.stringify([(ST.lay || {}).farm || 0, ST.plotPos || 0, ST.rot || 0, ST.built || 0, ST.blv || 0, ST.baseLv || 0, (ST.buildT || []).map((b) => b.id), ST.clearT >= 0]);
  const farmBake = (t) => { const ST = S.state, now = performance.now();
    if (!FMB.job && now - FMB.chk > 1000) { FMB.chk = now; const sig = farmSig(ST);
      if (sig !== FMB.sig) { const Wd = SIM.lv(ST).WORLD, VW = SIM.VIEW.W, VH = SIM.VIEW.H, cv = document.createElement('canvas'), tiles = [];
        cv.width = Math.round((Wd.x1 - Wd.x0) * FMB_K); cv.height = Math.round((Wd.y1 - Wd.y0) * FMB_K);
        for (let y = Wd.y0; y < Wd.y1; y += VH) for (let x = Wd.x0; x < Wd.x1; x += VW) tiles.push([x, y]);
        FMB.job = { sig, cv, g: cv.getContext('2d'), tiles, i: 0, Wd }; } }
    const J = FMB.job; if (!J) return;
    const [x, y] = J.tiles[J.i++], far = -9e4, gc = G.gl.canvas;
    const C = Object.assign({}, ST, { z: [], loot: [], b: [], spit: [], lobs: [], thrown: [], pools: [], clouds: [], splats: [], npc: [], talk: [], lines: [], toasts: [], ev: [], resc: null, rule: null,
      place: null, edit: null, sgItem: null, x: far, y: far, fl: 1, floor: 1, climb: 0, lift: 0, cam: [x, y], dog: Object.assign({}, ST.dog, { x: far, y: far }) });
    S.bake = 1; S.state = C;
    try { S.render(t); J.g.drawImage(gc, 0, 0, gc.width, gc.height, (x - J.Wd.x0) * FMB_K, (y - J.Wd.y0) * FMB_K, SIM.VIEW.W * FMB_K, SIM.VIEW.H * FMB_K); }
    catch (e) { FMB.job = null; FMB.sig = J.sig; return; }   // a failed tile: keep the old picture (or the drawn plan), try again when the layout changes
    finally { S.bake = 0; S.state = ST; }
    if (J.i >= J.tiles.length) { G.canvasTex('bg_mm_farm', J.cv); FMB.sig = J.sig; FMB.ok = 1; FMB.job = null; } };
  S.render = (t) => {
    G.control = null;
    if (!S.bake && S.state && (S.state.loc === 'farm' || !S.state.loc) && !S.state.edit && G.gl) farmBake(t);
    const ST = S.state || SIM.at(t), GT = ST.t, rnd = L.rnd, BL = blood(ST.blood), V = SIM.lv(ST), FARM = ST.loc === 'farm' || !ST.loc; RT = GT;
    let shk = 0;
    const bossStepPh = (z) => (z.dist / 75) % 1;   // a boss's heavy step: every 75 px of walking (willy.md §13j 6g)
    for (const z of ST.z || []) if (z.boss && z.deadT < 0 && (z.m === 'chase' || z.m === 'home') && Math.hypot(z.x - ST.x, z.y - ST.y) < 800 && bossStepPh(z) < 0.12) shk = Math.max(shk, 3 * (1 - bossStepPh(z) / 0.12));
    for (const e of ST.ev) { const a = GT - e.t; if (a < 0) continue;
      if (e.k === 'boom' && a < 0.45) shk = Math.max(shk, 14 * (1 - a / 0.45) ** 2);
      if (e.k === 'bboom' && a < 0.4) shk = Math.max(shk, 10 * (1 - a / 0.4) ** 2);
      if (e.k === 'tboom' && a < 0.55) shk = Math.max(shk, (e.tk === 'dynamite' ? 22 : 14) * (1 - a / 0.55) ** 2);
      if (e.k === 'bstrike' && (e.at === 'circle' || e.at === 'charge') && a < 0.3) shk = Math.max(shk, 7 * (1 - a / 0.3) ** 2);
      if (e.k === 'hurt' && a < 0.25) shk = Math.max(shk, 6 * (1 - a / 0.25)); }
    const cx = ST.cam[0] + shk * Math.sin(GT * 91), cy = ST.cam[1] + shk * Math.sin(GT * 117);
    let SLIFT = 0; const sx = (x) => x - cx, sy = (y) => y - cy - SLIFT, h1s = (v) => { const q = Math.sin(v * 127.1) * 43758.5453; return q - Math.floor(q); };
    /* actors and the walk-in buildings (willy.md §13p): one standing in front of a front wall sorts after the whole building
       (its wall line is not one y); inside, and on the doorstep, actors stand on the raised floor */
    const BG = V.BLDS && SIM.inBld ? V.BLDS : null;
    const frontY = (g, x) => { const P = [g.L, g.F, g.R, g.B]; let wy = null;   // the footprint's lower edge at x (any turn, willy.md §13yb)
      for (let j = 0; j < 4; j++) { const [ax, ay] = P[j], [bx, by] = P[(j + 1) % 4]; if (ax === bx) continue; const u = Math.max(0, Math.min(1, (x - ax) / (bx - ax))), y = ay + (by - ay) * u; if (wy == null || y > wy) wy = y; } return wy; };
    const AK = (x, y) => { if (BG) for (let i = 0; i < BG.length; i++) { const g = BG[i], xs = [g.L[0], g.F[0], g.R[0], g.B[0]]; if (x < Math.min(...xs) - 30 || x > Math.max(...xs) + 30) continue;
        const wy = frontY(g, x);
        if (y >= wy - 3 && y < g.yF + 3 && SIM.inBld(x, y) !== i) return g.yF + 3 + (y - wy) * 0.01; } return y; };
    const ALIFT = (x, y) => { if (!BG) return 0; const i = SIM.inBld(x, y); if (i >= 0) return 16 * BG[i].s / 0.75;
      for (const g of BG) { const d = SIM.segDist({ a: g.d0, b: g.d1 }, x, y); if (d < 90) return 16 * g.s / 0.75 * (1 - d / 90); } return 0; };
    /* Willy's home (willy.md §13q): upstairs, whoever is on the ground floor under it is out of sight; the hero is drawn ST.lift higher */
    const HG = BG ? BG.findIndex((g) => g.home) : -1, HFL = HG >= 0 && SIM.inBld(ST.x, ST.y) === HG ? (ST.climb ? [1, 2, 3].reduce((b, f) => Math.abs(BG[HG].LF[f] - (ST.lift || 0)) < Math.abs(BG[HG].LF[b] - (ST.lift || 0)) ? f : b, 1) : ST.floor || 1) : 1;
    const HME = V.HOUSES && window.HOUSE ? HOUSE.at(V, ST.x, ST.y, ST.fl || 1) : null;   // a house the hero is in: who is on another floor of it is out of sight (§13ya)
    const actor = (x, y, fn, lift = 0, hero = 0, fl = 1) => { if (!hero && HFL > 1 && SIM.inBld(x, y) === HG) return;
      if (!hero && HME && (fl || 1) !== (ST.fl || 1)) { const o = HOUSE.at(V, x, y, fl || 1) || HOUSE.at(V, x, y, 1); if (o && o.h === HME.h) return; } Y.push([AK(x, y), () => { SLIFT = ALIFT(x, y) + lift; try { fn(); } finally { SLIFT = 0; } }]); };

    // ===== ground =====
    const on = (x, y, m = 300) => sx(x) > -m && sx(x) < W + m && sy(y) > -m && sy(y) < H + m * 1.6;
    const base = (n, x, y, h, o = {}) => { const w = L.hsz(n, h); L.sprite(n, sx(x) - w / 2, sy(y) - h + Math.min(6, 2 + h * 0.012), Object.assign({ w, h }, o)); };   /* sunk a touch so the outline meets the ground */
    L.beginBG([0.45, 0.62, 0.25, 1]);
    { const T = 640; L.sprite(V.ground || 'ground_tex', 0, 0, { w: W, h: H, src: [cx / T, cy / T, (cx + W) / T, (cy + H) / T] }); }
    /* roads: [x0, x1, y, drawn height, asset?] — a strip that tiles along x (road_h), only the visible part (willy.md §13j) */
    for (const [x0, x1, y, rh, rn] of V.ROADS || []) { const n = ASSETS[rn] ? rn : 'road_h'; if (!ASSETS[n]) continue; const A = ASSETS[n], tw = rh * A.w / A.h;
      const a = Math.max(x0, cx - 60), b = Math.min(x1, cx + W + 60); if (b <= a || sy(y) < -rh || sy(y) > H + rh) continue;
      L.sprite(n, sx(a), sy(y) - rh / 2, { w: b - a, h: rh, src: [(a - x0) / tw, 0, (b - x0) / tw, 1] }); }
    /* ground patches: [x, y, scale, asset?] — the location's own patch (V.patch: asphalt, concrete, gravel; willy.md §13j) or farm dirt */
    /* parking lots (willy.md §13x): asphalt laid in strips from the road texture's middle band, faded bay lines, a crumbling edge */
    for (const [x, y, k, pn] of V.DIRT) if (on(x, y, 900)) { const n = ASSETS[pn] ? pn : ASSETS[V.patch] ? V.patch : 'dirt_patch', w = 900 * k, h = L.hsz(n, 1) ? w / L.hsz(n, 1) : w * 0.6; L.sprite(n, sx(x) - w / 2, sy(y) - h / 2, { w, h, u: { alpha: 0.95 } }); }
    if (!FARM && (V.ROADP || V.PATHS)) { const gm = groundMask(V), r = (V.ROADP || [])[0], RA = ASSETS.road_h, GT2 = V.GROUND2 || {};   /* raid locations: paths + curved roads (willy.md §13j) */
      G.full(L.P.ground, { u_dirt: G.tex(ASSETS[GT2.tex] ? GT2.tex : 'dirt_tex'), u_road: G.tex('road_h'), u_mask: gm.t, u_cam: [cx, cy], u_wo: gm.o, u_wsz: gm.sz, u_ts: GT2.ts || 640, u_hw: 56,
        u_rh: r ? r.rh : 300, u_rtw: r ? r.rh * RA.w / RA.h : 600, u_hasr: r ? 1 : 0, u_rim: GT2.rim || [0.35, 0.24, 0.12], u_tint: GT2.tint || [1, 1, 1], u_sat: GT2.sat || 1 }); }
    else if (V.PATHS && V.PATHS.length) { const pm = pathMask(V);   /* dirt paths (willy.md §13p): one shader pass over the screen, no strips, no seams */
      G.full(L.P.paths, { u_dirt: G.tex('dirt_tex'), u_mask: pm.t, u_cam: [cx, cy], u_wo: pm.o, u_wsz: pm.sz, u_ts: 640, u_hw: 56 }); }
    /* parking lots (after the paths: a path stops at the asphalt, never painted over it) */
    if (ASSETS.road_h) for (const [x0, y0, x1, y1] of V.LOTS || []) { if (sx(x1) < -50 || sx(x0) > W + 50 || sy(y1) < -50 || sy(y0) > H + 50) continue; const RA = ASSETS.road_h, sh = 96, tw = sh / 0.18 * RA.w / RA.h;
      for (let y = y0; y < y1; y += sh - 2) { const a = Math.max(x0, cx - 60), b = Math.min(x1, cx + W + 60); if (b <= a) continue; const fl = Math.round((y - y0) / (sh - 2)) % 2;   /* every other strip mirrored: neighbouring rows meet on the same texels, no seams (willy.md §13aa) */
        L.sprite('road_h', sx(a), sy(y), { w: b - a, h: Math.min(sh, y1 - y + 2), src: [(a - x0 + y * 0.37) / tw, fl ? 0.42 : 0.24, (b - x0 + y * 0.37) / tw, fl ? 0.24 : 0.42] }); }
      for (let bx = x0 + 160; bx < x1 - 60; bx += 230) for (const by of [y0 + 40, (y0 + y1) / 2 + 40]) if (rnd(bx, by) > 0.18) L.solid(sx(bx) + (rnd(bx, 3) - 0.5) * 6, sy(by), 140, 7, [0.95, 0.93, 0.85], Math.PI / 2, 0, 3.5, 0.35 + 0.25 * rnd(bx, by + 1));   // bay lines
      for (let ex = x0; ex < x1; ex += 70) for (const ey of [y0, y1]) L.puff(sx(ex + rnd(ex, ey) * 40), sy(ey), 22 + 16 * rnd(ex, ey + 2), [0.34, 0.33, 0.33], 0.55, ex + ey); }   // ragged edge
    for (const [x, y, r, a] of V.STAINS || []) if (on(x, y, r + 60)) {   /* oil and soot on the ground: three soft blots, never a perfect oval */
      L.shadow(sx(x), sy(y), r, r * 0.42, a); L.shadow(sx(x) + r * 0.38, sy(y) + r * 0.1, r * 0.55, r * 0.24, a * 0.8); L.shadow(sx(x) - r * 0.42, sy(y) - r * 0.06, r * 0.42, r * 0.2, a * 0.7); }
    if (V.HOUSES && window.HOUSE) HOUSE.floors(V, ST, { L, G, sx, sy, cx, cy, W, H });   // house floors (willy.md §13ya)
    L.beginComp();
    // flat litter (lies on the ground: drawn before everything that stands)
    const GONE = FARM && ST.clean || {}; V.DECOR.forEach(([n, x, y, k, f, flat], di) => { if (n && flat && !GONE[di] && on(x, y)) base(n, x, y, (ASSETS[n].h) * k, { flip: !!f }); });
    // blood / slime decals: they stay on the ground (code-drawn; willy.md §2 blood toggle)
    for (const [x, y, t0, i] of ST.splats) { const a = GT - t0; if (a < 0) continue; const g = Math.min(1, a / 0.25), dry = Math.max(0, Math.min(1, (SIM.K.SPLAT - a) / 6));   /* dries up over the last 6 s */
      for (let j = 0; j < 4; j++) L.puff(sx(x) + (rnd(i, j) - 0.5) * 70, sy(y) + (rnd(i, j + 5) - 0.5) * 26, (14 + 22 * rnd(i, j + 9)) * g * (0.6 + 0.4 * dry), BL, 0.85 * dry, i + j); }
    // the current rule, written on the ground in big letters (falls in, then stays)
    if (ST.rule) { const a = GT - ST.rule.t, drop = Math.max(0, 1 - a / 0.35), al = Math.min(1, a / 0.2) * (a > 9 ? Math.max(0, 1 - (a - 9) / 1.5) : 1);
      const rw = L.labelW('rule', T(ST.rule.k), { size: 64 }) / 2, over = Math.abs(ST.x - ST.rule.x) < rw + 40 && ST.y > ST.rule.y - 50 && ST.y < ST.rule.y + 170;
      const ex = Math.min(sx(ST.rule.x) - rw, W - sx(ST.rule.x) - rw), edge = ex < 0 ? 0 : Math.min(1, ex / 60);   /* fades out before it slides off screen */
      if (al * edge > 0) { L.label('rule', T(ST.rule.k), sx(ST.rule.x), sy(ST.rule.y) - 260 * drop ** 2, { size: 64, al: 0.5, a: al * edge * (over ? 0.3 : 1), col: '#f4ead2', out: '#3a2418' });   /* see-through when someone walks over it */
        if (a < 0.5 && a > 0.3) L.puff(sx(ST.rule.x), sy(ST.rule.y) + 20, 120 * (a - 0.3) * 5, DUST, 0.5, 3); } }

    /* boss telegraphs on the ground (willy.md §13j 6d): a strip or a circle fills up red during the wind-up (paler while it still
       aims, solid once locked: step out); a thrown can's landing circle fills while it flies; dust where Bongo's crawlers will rise */
    { const RED = [1, 0.22, 0.12];
      const oval = (x, y, r, al) => { if (r > 2) L.rrect(x - r, y - r / 1.15, 2 * r, 2 * r / 1.15, r / 1.15, RED, RED, al); };   // a filled ground ellipse
      const disc = (x, y, r, q, al) => { oval(x, y, r, 0.12 * al); oval(x, y, r * q, 0.26 * al); L.ring(x, y, r / 0.85, r / 0.85 / 1.15, RED, 0.9 * al, 0.05); };   // the ring peaks at 0.85 of its box
      const strip = (x, y, a, len, w, q, al) => { L.solid(x, y - w / 2, len, w, RED, a, 0, w / 2, 0.14 * al); if (q > 0.01) L.solid(x, y - w / 2, len * q, w, RED, a, 0, w / 2, 0.26 * al);   // solid(): top-left + pivot
        for (const sd of [-1, 1]) L.solid(x - Math.sin(a) * sd * w / 2, y + Math.cos(a) * sd * w / 2 - 2, len, 4, RED, a, 0, 2, 0.8 * al); };
      for (const z of ST.z) { if (!z.boss || z.deadT >= 0 || z.m !== 'windup' || !z.atk) continue;
        const A = SIM.ztOf(z).atk[z.atk.j], q = Math.min(1, (GT - z.t0) / A.windup), al = q >= 0.4 ? 1 : 0.55, x = sx(z.x), y = sy(z.y);
        if (A.k === 'swipe' || A.k === 'charge') strip(x, y, z.atk.a, A.len, A.w, q, al);
        else if (A.k === 'circle') { const [cx, cy] = SIM.circleAt(z, A); disc(sx(cx), sy(cy), A.r, q, al); }
        else if (A.k === 'lob') disc(sx(z.atk.x), sy(z.atk.y), A.r, 0.1, 0.7);
        else if (A.k === 'call') z.atk.pts.forEach(([px, py], k) => { disc(sx(px), sy(py), 50, q, 1); L.puff(sx(px), sy(py) - 8, 18 + 24 * q, DUST, 0.65 * q, k + z.i); });
        else if (A.k === 'shot') for (let k = 0; k < A.n; k++) { const an = z.atk.a + (A.n > 1 ? (k / (A.n - 1) - 0.5) * 2 * A.spread : 0); strip(x, y - 4, an, 300, 20, q, 0.6 * al); } }
      for (const l of ST.lobs || []) { const q = Math.min(1, (GT - l.t0) / l.dur); disc(sx(l.x1), sy(l.y1), l.r, q, 1); }
      /* throwables (willy.md §13y): a fire pool scorches the ground, acid pools glow green; a lit fuse shows the blast circle */
      const ell = (x, y, r, c, al) => { if (r > 2) L.rrect(x - r, y - r / 1.15, 2 * r, 2 * r / 1.15, r / 1.15, c, c, al); };
      for (const p of ST.pools || []) { const TT = SIM.THR.T[p.k], a = GT - p.t0; if (a < 0 || a > TT.life || !on(p.x, p.y)) continue;
        const R = TT.r * Math.min(1, a / 0.25), fade = Math.min(1, (TT.life - a) / 0.8), x = sx(p.x), y = sy(p.y);
        if (p.k === 'molotov') { ell(x, y, R * 1.05, [0.1, 0.06, 0.04], 0.28 * fade); for (let j = 0; j < 5; j++) { const an = rnd(p.t0, j + 20) * 6.283, dd = R * 0.45 * rnd(p.t0, j + 30);   /* scorched blots, burning fuel */
            ell(x + Math.cos(an) * dd, y + Math.sin(an) * dd / 1.15, R * (0.35 + 0.2 * rnd(p.t0, j + 40)), [1, 0.5 + 0.2 * Math.sin(GT * 9 + j), 0.12], 0.3 * fade); }
          L.glow(x, y - 20, R * 1.5, [1, 0.5, 0.15], 0.55 * fade * (0.85 + 0.15 * Math.sin(GT * 13)), 2); }
        else { ell(x, y, R, [0.18, 0.45, 0.06], 0.4 * fade); for (let j = 0; j < 4; j++) { const an = rnd(p.t0, j + 50) * 6.283, dd = R * 0.4 * rnd(p.t0, j + 60);   /* a puddle of acid: lobes, a wet shine */
            ell(x + Math.cos(an) * dd, y + Math.sin(an) * dd / 1.15, R * (0.4 + 0.15 * rnd(p.t0, j + 70)), [0.45, 0.95, 0.2], 0.28 * fade); }
          ell(x - R * 0.25, y - R * 0.22, R * 0.3, [0.9, 1, 0.75], 0.25 * fade); L.glow(x, y, R * 1.2, [0.5, 1, 0.25], 0.35 * fade, 2); } }
      for (const o of ST.thrown || []) { const TT = SIM.THR.T[o.k], x = sx(o.x1), y = sy(o.y1), OR = [1, 0.62, 0.15];
        if (o.st === 'fly') { const q = Math.min(1, (GT - o.t0) / o.dur); L.ring(x, y, 30 + 20 * q, (30 + 20 * q) / 1.15, OR, 0.7, 0.08); }
        else { const q = 1 - Math.max(0, o.tf - GT) / TT.fuse, bl = 0.6 + 0.4 * Math.sin(GT * (10 + 20 * q));
          ell(x, y, TT.r, [1, 0.3, 0.1], 0.08 + 0.1 * q); L.ring(x, y, TT.r / 0.85, TT.r / 0.85 / 1.15, OR, 0.8 * bl, 0.05); } } }

    /* the night (willy.md §13z): the flashlight beam and the light pool round the hero, the same numbers as the veil (NIGHTFS);
       a zombie in the dark is not drawn until the light finds it (fades in fast, out slowly); burning or just hit: seen */
    const NFq = S.bake || FARM ? 0 : (SIM.nightF ? SIM.nightF(ST, GT) : 0), DARK = NFq * NFq * (3 - 2 * NFq);
    const BHX = sx(ST.x), BHY = sy(ST.y) - 30, BMV = Math.hypot(ST.vx || 0, ST.vy || 0) > 60;
    const BA = ST.firing || GT - ST.shotT < 0.4 ? ST.aim : BMV ? Math.atan2(ST.vy, ST.vx) : (ST.faceX > 0 ? 0 : Math.PI), BDX = Math.cos(BA), BDY = Math.sin(BA);
    const lightAt = (X, Y) => { const dx = X - BHX, dy = Y - BHY, al = dx * BDX + dy * BDY, pp = Math.abs(dx * BDY - dy * BDX), wid = BEAM.w0 + al * BEAM.tan;
      const beam = (al >= 0 ? L.SS(wid, wid * 0.62, pp) : 0) * L.SS(BEAM.len, BEAM.len * 0.45, al) * L.SS(-20, 60, al), pool = BEAM.pool * L.SS(170, 40, Math.hypot(dx, dy * 1.6));
      return Math.max(beam, pool); };
    const zdt = Math.max(0, Math.min(0.1, GT - (S.zvT ?? GT))); S.zvT = GT;
    const zVis = (z) => { if (DARK <= 0) { ZVIS.set(z, 1); return 1; }
      const lit = Math.max(lightAt(sx(z.x), sy(z.y) - 60), lightAt(sx(z.x), sy(z.y))), tg = Math.max(Math.min(1, lit * 1.8), z.burnT > GT ? 1 : 0, GT - z.hitT < 0.3 ? 1 : 0);
      const p0 = ZVIS.has(z) ? ZVIS.get(z) : tg, v = tg > p0 ? Math.min(tg, p0 + zdt / 0.1) : Math.max(tg, p0 - zdt / 0.4); ZVIS.set(z, v); return 1 - DARK * (1 - v); };
    // ===== shadows, then the Y-sorted world =====
    const Y = [], NOTUFT = { lamp_post: 1, p_roadsign: 1, p_billboard: 1, p_striker: 1, car: 1, car2: 1, truck: 1, truck_home: 1 };   // cars stand on the asphalt: no grass round their wheels
    const prop = (n, x, y, h, sh, o) => { if (!on(x, y, h + 200)) return; const w = L.hsz(n, h);   /* contact shadow: centred under the footprint, a soft wide pool + a dark core where it touches */
      const fy = Math.min(h * 0.16, w * 0.14);   /* the footprint reaches back up the screen (3/4 view) */
      if (o && o.building) {   /* the base is drawn as a V: front wall from the left corner down to the near corner, side wall back up */
        const seg = (ax, ay, bx, by) => { for (let k = 0; k <= 7; k++) { const q = k / 7; L.shadow(sx(x) + w * (ax + (bx - ax) * q) + 6, sy(y) - h * (ay + (by - ay) * q) + 3, w * 0.065, 15, 0.6); } };
        const V3 = o.building === 1 ? [-0.45, 0.15, 0.1, 0, 0.48, 0.22] : o.building;   /* [left x, left up, front x, front up, right x, right up] in sprite widths / heights */
        L.shadow(sx(x) + w * V3[2], sy(y) - h * (V3[1] + V3[5]) * 0.3, w * 0.42, h * (V3[1] + V3[5]) * 0.3 + 10, 0.55);
        seg(V3[0], V3[1], V3[2], V3[3]); seg(V3[2], V3[3], V3[4], V3[5]); }
      else if (!FARM && silShadow(n, o && o.flip)) { const Q = silShadow(n, o && o.flip), kx = w / Q.sw, ky = h / Q.sh, sink = Math.min(6, 2 + h * 0.012);   /* raid locations: the silhouette's own shadow */
        L.sprite(Q.n, sx(x) - w / 2 - SH_PAD * kx, sy(y) - h + sink - SH_PAD * ky, { w: Q.cw * kx, h: Q.ch * ky, u: { alpha: o && o.u && o.u.alpha < 1 ? 0.6 : 1 } });
        if (h >= 200 && V.TUFTSET && !NOTUFT[n]) {   /* tall things: weeds, grass and rubble along the bottom edge hide where the art's base meets the ground */
          const TS = V.TUFTSET, step = Math.max(3, Math.round(Q.sw * 62 / w)), seed = x * 0.013 + y * 0.007;
          for (let i = 1; i < Q.sw - 1; i += step) { const j = Math.min(Q.sw - 2, i + Math.floor(rnd(seed, i) * step * 0.6)), b = Q.bot[j]; if (b < 0 || rnd(seed, i + 50) < 0.3) continue;
            const tn = TS[Math.floor(rnd(seed, i + 90) * TS.length)]; if (!ASSETS[tn]) continue;
            const tx = x - w / 2 + (j + 0.5) * kx, ty = y - h + sink + (b + 1) * ky + 3, th = 38 + 34 * rnd(seed, i + 7);
            Y.push([y + 0.5 + i * 0.001, () => base(tn, tx, ty, th, { flip: rnd(seed, i + 3) > 0.5 })]); } } }
      else { L.shadow(sx(x) + w * 0.1, sy(y) - fy * 0.3 + 4, w * 0.6, Math.max(14, fy + w * 0.1) + 6, 0.62); L.shadow(sx(x) + w * 0.06, sy(y) + 2, w * 0.5, Math.max(8, w * 0.07) + 5, 0.7); }   /* light from the upper left: it peeks out lower right */
      let key = y, hid = h > 70 && Math.abs(ST.x - x) < w * 0.5 + 25 && ST.y < y - 6 && ST.y > y - h * 0.95;   /* see-through while the hero is behind it */
      if (o && o.wall) { const P = o.wall; let wy = null;   /* a slanted building: the wall line at the hero's x decides in front / behind (not one corner) */
        for (let j = 0; j + 1 < P.length; j++) { const [ax, ay] = P[j], [bx, by] = P[j + 1]; if (ST.x >= Math.min(ax, bx) && ST.x <= Math.max(ax, bx)) wy = ay + (by - ay) * (ST.x - ax) / (bx - ax); }
        if (wy != null) { const front = ST.y >= wy - 4; if (front) key = Math.min(y, ST.y - 1); hid = !front && ST.y > wy - h * 0.95; } else hid = false; }
      if (!L.eco && !S.bake && !ST.edit && /^(sunflowers|bush2?|t_grass|t_flowers|t_drygrass|t_dandelion)$/.test(n)) {
        const phase = GT * 1.9 - x * 0.008 + y * 0.003;
        o = { ...o, pad: 0.035, u: { ...o?.u, sway: [0.012 + 0.005 * Math.sin(phase * 0.39), 3, phase, 1] } };
      }
      if (hid) o = Object.assign({}, o, { u: Object.assign({}, (o || {}).u, { alpha: 0.55 }) });
      Y.push([key, () => {
        base(n, x, y, h, o);
        if (!S.bake && !L.eco && !ST.edit && !hid && window.AMBIENCE &&
            (n === 'sunflowers' || n === 'p_pipes' || n === 'p_vending' || n === 'ferris_wheel')) {
          AMBIENCE.landmark(n, sx(x), sy(y), w, h, o?.flip, GT, FARM ? SIM.farmNightF(ST) : DARK, x * 0.13);
        }
      }]); };
    /* the pickup sprite (farm truck, raid cars until they get own art): a body shadow + a dark spot where each wheel meets the ground */
    const truckAt = (x, y, h, flip, o, spr = 'truck') => { const w = L.hsz(spr, h), k = h / ASSETS.truck.h, f = flip ? -1 : 1;
      const at = (px, py) => [sx(x) + f * (px - ASSETS.truck.w / 2) * k, sy(y) - h + 4 + py * k];
      { const [cx2, cy2] = at(520, 540); L.shadow(cx2 + 8, cy2 + 6, w * 0.5, 62 * h / 240, 0.6); }
      for (const [px, py, r] of [[430, 716, 30], [815, 470, 30], [215, 605, 24], [610, 365, 22]]) { const [qx, qy] = at(px, py); L.shadow(qx + 4, qy + 2, r * 1.6 * h / 240, 10 * h / 240, 0.8); }
      Y.push([y, () => base(spr, x, y, h, Object.assign({ flip: f < 0 }, o))]); };
    /* Willy's home and the storehouse (willy.md §13q): one sprite per level, all fitted to the same ground corners (F = the art's lowest point) */
    const fitBld = (n, art, F, ww, Lc, Rc) => { const A = ASSETS[n]; if (!A) return; const k = ww / art[0], c = A.crop, ax = F[0] + ((c[0] + c[2]) / 2 - art[1]) * k, ay = F[1] + (c[3] - art[2]) * k, h = A.h * k, w = A.w * k;
      const v = (q) => [(q[0] - ax) / w, (ay - q[1]) / h]; prop(n, ax, ay, h, 0, { building: [...v(Lc), ...v(F), ...v(Rc)], wall: [[Lc[0] - 40, Lc[1]], F, [Rc[0] + 40, Rc[1]]] }); };
    const HART = { bld_home0: [881, 538, 907], bld_home1: [883, 538, 908], bld_home2: [882, 539, 908], bld_home3: [706, 533, 920],   /* [bbox width, lowest x, bbox bottom] in art px */
      bld_store1: [843, 468, 946], bld_store2: [867, 466, 939], bld_store3: [901, 562, 915] };
    if (V.HOME && !SIM.homeLv(ST)) { const H = V.HOME, n = 'bld_home0'; fitBld(n, HART[n], H.F, H.ww, H.L, H.R); }   // levels 1-3 are walk-in buildings (V.BLDS)
    if (V.STOREH) { const H = V.STOREH, l = SIM.storeLv(ST), n = 'bld_store' + l; fitBld(n, HART[n], H.F, H.ww[l - 1], H.L, H.R); }
    if (V.BARN) { const b = V.BARN; prop('barn', b.x + b.w / 2, b.y + 40, 560, 330, { building: 1, wall: [[440, 716], [479, 716], [920, 800], [1225, 677], [1265, 677]] }); }
    V.BALES.forEach(([x, y]) => prop('hay_bale', x, y, 95, 62));
    V.TRACTOR.forEach(([x, y, f]) => { const m = f ? -1 : 1; if (on(x, y, 430)) { const w = L.hsz('tractor', 230);   /* the big rear wheel stands further back */
      L.shadow(sx(x) + m * w * 0.18, sy(y) - 230 * 0.14, w * 0.45, 40, 0.6); L.shadow(sx(x) + m * w * 0.38, sy(y) - 230 * 0.24, w * 0.22, 18, 0.75); L.shadow(sx(x) - m * w * 0.33, sy(y) - 230 * 0.2, w * 0.15, 13, 0.7); } prop('tractor', x, y, 230, 120, { flip: !!f }); });   // the editor mirrors a tractor
    V.ROCKS.forEach(([x, y, s]) => prop('boulder', x, y, 100 * s, 66 * s));
    V.DECOR.forEach(([n, x, y, k, f, flat], di) => { if (n && !flat && !(FARM && (ST.clean || {})[di])) prop(n, x, y, ASSETS[n].h * k, ASSETS[n].w * k * 0.4, { flip: !!f }); });
    V.TREES.forEach(([x, y, s], i) => { if (!on(x, y, 600)) return; const h = 420 * s, w = L.hsz('tree', h);
      L.shadow(sx(x) + 70 * s, sy(y) - 8, 150 * s, 55 * s, 0.32);
      const behind = Math.abs(ST.x - x) < w * 0.5 + 25 && ST.y < y - 10 && ST.y > y - h * 0.9;          // fade when the hero walks behind it
      Y.push([y, () => base('tree', x, y, h, { pad: 0.04, u: { alpha: behind ? 0.5 : 1, sway: [0.004, 4, L.ph(t, 3.7, i), 1] } })]); });
    V.GAS.forEach(([x, y], g) => { if (ST.gas[g] >= 0) return; prop('gas_can', x, y, 62, 26); });
    // raid containers (willy.md §13j): own art when it exists, else a tinted stand-in; a hit flashes and shakes, broken ones leave debris
    if (V.CONT && ST.cont) V.CONT.forEach(([type, x, y, f], i) => { const c = ST.cont[i]; if (!c || !on(x, y, 400)) return;
      if (SIM.CT(type).furn) { const h = SIM.CT(type).h, cf = V.CONT[i][4] && V.CONT[i][4].fl || 1, hA = V.HOUSES && window.HOUSE ? HOUSE.at(V, ST.x, ST.y, ST.fl || 1) : null, hB = hA ? HOUSE.at(V, x, y - 20, cf) : null,
          ins = hA ? !!hB && hA.h === hB.h && cf === (ST.fl || 1) : SIM.inBld(ST.x, ST.y) >= 0 && SIM.inBld(ST.x, ST.y) === SIM.inBld(x, y);   /* furniture is part of the building art (willy.md §13p) */
        if (c.brokeT >= 0 || !ins) return;
        if (Math.sin(t * 1.6 + i * 2.1) > 0.9) Y.push([ST.y + 2, () => L.star(sx(x) + 20, sy(y) - h * 0.8, 20, [1, 0.95, 0.7], (Math.sin(t * 1.6 + i * 2.1) - 0.9) * 10)]);   // a glint: something to find
        if (c.srch > 0) Y.push([1e9, () => { const q = c.srch / SIM.CT(type).search, bx = sx(x) - 80, by = sy(y) - h - 30;
          L.rrect(bx, by, 160, 18, 9, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8); L.rrect(bx + 3, by + 3, 154 * Math.min(1, q), 12, 6, [1, 0.85, 0.4], [0.9, 0.6, 0.2], 1);
          L.label('srch', T('searching'), sx(x), by - 24, { size: 26, al: 0.5 }); }]); return; }
      const A = CART[type] || CART.crate, alt = type === 'car' && i % 2 && ASSETS.car2 ? 'car2' : A[0], own = !!ASSETS[alt], n = own ? alt : A[1], h = (alt === 'car2' ? 235 : DH[type]) || 100;   // odd cars: the van
      if (c.brokeT >= 0 && type !== 'car') { Y.push([y - 30, () => { const da = GT - c.brokeT;
          ['j_planks', 'j_plank', 'j_scrap'].forEach((d, j) => base(d, x + (j - 1) * h * 0.35, y + (j % 2) * 10, ASSETS[d].h * 0.22, { flip: (i + j) % 2 === 1, u: { alpha: 0.85 } }));
          if (da >= 0 && da < 0.6) L.puff(sx(x), sy(y) - 30 - 40 * da, 40 + 60 * da, DUST, 0.5 * (1 - da / 0.6), c.brokeT); }]); return; }   // never a negative age
      const hit = GT - c.hitT < 0.12, sh = hit ? 5 * Math.sin(GT * 90) : 0, done = c.brokeT >= 0;
      const tint = hit ? [1, 1, 1, 0.7] : own ? [1, 1, 1, 0] : (A[3] || [1, 1, 1, 0]);
      if (n === 'truck') truckAt(x + sh, y, h, !!f, { u: { tint, alpha: done ? 0.8 : 1 } });
      else prop(n, x + sh, y, h, h * 0.4, { flip: !!f, u: { tint, alpha: done ? 0.8 : 1 } });
      if (!done && type === 'stash') Y.push([y + 1, () => L.glow(sx(x), sy(y) - h * 0.5, 110, [1, 0.8, 0.3], 0.25 + 0.1 * Math.sin(t * 3 + i), 3)]);
      else if (!done && Math.sin(t * 1.3 + i * 2.1) > 0.97) Y.push([y + 1, () => L.star(sx(x) + h * 0.25, sy(y) - h * 0.85, 18, [1, 0.95, 0.7], (Math.sin(t * 1.3 + i * 2.1) - 0.97) * 33)]);   // a glint: there is loot inside
      if (!done && c.srch > 0) Y.push([1e9, () => { const q = c.srch / SIM.CT(type).search,   /* last in the sort: never under the hero's head */ bx = sx(x) - 80, by0 = sy(y) - h - 30, by = by0 < 190 ? sy(y) + 40 : by0;   /* never under the HUD band at the top (the clock): then below the car */
        L.rrect(bx, by, 160, 18, 9, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8); L.rrect(bx + 3, by + 3, 154 * Math.min(1, q), 12, 6, [1, 0.85, 0.4], [0.9, 0.6, 0.2], 1);
        L.label('srch', T('searching'), sx(x), by - 24, { size: 26, al: 0.5 }); }]); });
    // loot: arcs out of the zombie, bobs, sparkles; carried by the dog until delivered
    for (const l of ST.loot) { if (l.got >= 0 || l.got === -2) continue; const u = Math.min(1, (GT - l.t0) / 0.45);
      const x = l.x + (l.x1 - l.x) * u, y = l.y + (l.y1 - l.y) * u, z = 120 * 4 * u * (1 - u) + (u >= 1 ? 6 + 4 * Math.sin(t * 4 + l.id) : 0);
      Y.push([y, () => { L.shadow(sx(x), sy(y), 16, 6, 0.35); L.glow(sx(x), sy(y) - z - 18, 44, [1, 0.75, 0.25], 0.25, 3.5);
        if (l.k === 'coin') L.sprite('coin', 0, 0, { m: M.of(M.t(sx(x), sy(y) - z - 18), M.s(Math.cos(t * 3 + l.id), 1)), w: 36, h: 36, pivot: [18, 18] });
        else if (l.k === 'gear' && l.item) { const it = l.item, R = SIM.GEAR.RAR[it.rar], ic = gIcon(it), A = ASSETS[ic], hh = 58, ww = Math.min(110, hh * A.w / A.h), h2 = ww * A.h / A.w, cy = sy(y) - z - 26;   /* equipment (willy.md §13w) */
          if (it.rar >= 3) L.solid(sx(x) - 7, cy - 260, 14, 260, R.col, 0, 0, 7, 0.25 + 0.1 * Math.sin(t * 3 + l.id));
          L.glow(sx(x), cy, 70 + 10 * it.rar, R.col, 0.35 + 0.1 * it.rar, 2.6); L.sprite(ic, sx(x) - ww / 2, cy - h2 / 2, { w: ww, h: h2 }); }
        else if (l.k === 'thr' && ASSETS['th_' + l.tk]) { const ic = 'th_' + l.tk, A = ASSETS[ic], hh = 56, ww = hh * A.w / A.h, cy = sy(y) - z - 26;   /* a throwable (willy.md §13y) */
          L.glow(sx(x), cy, 66, l.tk === 'acid' ? [0.5, 1, 0.3] : [1, 0.55, 0.2], 0.4, 2.6); L.sprite(ic, sx(x) - ww / 2, cy - hh / 2, { w: ww, h: hh }); }
        else if (l.k === 'shells') for (let s = 0; s < 3; s++) { const bx = sx(x) - 17 + s * 12, by = sy(y) - z - 40;   /* a few red shotgun shells, code-drawn */
          L.rrect(bx, by, 10, 26, 4, [0.88, 0.22, 0.16], [0.6, 0.1, 0.08], 1); L.rrect(bx, by + 18, 10, 8, 3, [0.98, 0.82, 0.38], [0.75, 0.55, 0.2], 1); }
        else { const tx = MATTX[l.k] || (l.k === 'med' ? 'medkit' : l.k === 'water' ? 'water' : l.k === 'battery' ? 'battery' : 'food'), hh = l.k === 'battery' ? 60 : 46, ww = hh * ASSETS[tx].w / ASSETS[tx].h; L.sprite(tx, sx(x) - ww / 2, sy(y) - z - 18 - hh / 2, { w: ww, h: hh }); } }]); }
    // zombies: cut-out rigs (legs walk with planted feet, the near arm reaches, swings on the strike)
    const ZN = ['z_farmer', 'z_tourist', 'z_cook', 'z_cap', 'z_granny'];
    /* own art per type and boss, local shamblers per location (willy.md §13j 6f): kinds 0–2 are locals, 3–4 the farm's generic ones */
    const ZRIG = { runner: ['z_runner', 'z_runner2'], fatty: ['z_fatty', 'z_fatty2'], spitter: ['z_spitter', 'z_spitter2'], shooter: 'z_guard', crawler: 'z_crawler', stalker: ['z_stalker', 'z_stalker2'],
      neighbor: 'z_neighbor', trucker: 'z_trucker', foreman: 'z_foreman', bongo: 'z_bongo', manager: 'z_manager', janitor: 'z_janitor', bertha: 'z_bertha' };   /* two looks per type (willy.md §13j 6g) */
    const LOCALS = { suburb: ['z_mailman', 'z_housewife', 'z_jogger', 'z_pizza'], gas: ['z_mechanic', 'z_clerk', 'z_biker', 'z_carwash'],
      industrial: ['z_worker', 'z_welder', 'z_guard'], park: ['z_clown', 'z_mascot', 'z_popcorn', 'z_magician'],
      supermarket: ['z_cashier', 'z_stocker', 'z_housewife', 'z_clerk'], school: ['z_football', 'z_cheer', 'z_nerd', 'z_coach', 'z_lineman', 'z_band'] };   /* the high school team (Denis, willy.md §13x) */   /* 3–4 locals per location, plus the farm's five now and then */
    const pickR = (a, i) => Array.isArray(a) ? a[i % a.length] : a;
    const ownRig = (n, ty) => [].concat(ZRIG[ty] || []).includes(n) || n.startsWith('z_') && !ZN.includes(n);   // drawn from its own art: no placeholder tint
    const zRig = (z) => { const r = pickR(ZRIG[z.t], z.i); if (r && RIGS[r]) return r; const lc = LOCALS[ST.loc]; if (lc) { const k = z.i % (lc.length + 1); if (k < lc.length && RIGS[lc[k]]) return lc[k]; } return ZN[z.kind]; };
    const ZTINT = { runner: [1, 0.55, 0.45, 0.22], fatty: [0.72, 0.95, 0.4, 0.3], spitter: [0.78, 0.5, 0.98, 0.3], crawler: [0.62, 0.55, 0.42, 0.28],
      neighbor: [1, 0.62, 0.4, 0.45], trucker: [0.45, 0.62, 1, 0.45], foreman: [1, 0.82, 0.15, 0.45], bongo: [1, 0.35, 0.82, 0.5] };   // bosses: until their art (6f)
    for (const z of ST.z) {
      const dead = z.deadT >= 0, da = dead ? GT - z.deadT : 0; if (dead && da > 1.2) continue; if (!on(z.x, z.y)) continue;
      const T = SIM.ztOf ? SIM.ztOf(z) : SIM.K.Z, ty = z.t || 'shambler', look = (T.look || 1) * (z.boss ? 1 : 0.96 + 0.16 * rnd(z.i, 3.3));   // every zombie its own height (−4 %…+12 %: shorter legs would snap the knees)
      const VT = [[0.72, 0.92, 0.5], [0.72, 0.6, 0.9], [0.62, 0.66, 0.62], [0.9, 0.82, 0.45], [0.6, 0.8, 0.85]], vt = VT[z.i % 5].concat(0.08 + 0.1 * rnd(z.i, 7.7));   // and its own skin tone
      if (z.m === 'under') { actor(z.x, z.y - 20, () => { const x = sx(z.x), y = sy(z.y);   /* a crawler waits: a low mound of dug-up earth */
        L.shadow(x, y, 36, 11, 0.35); for (let j = 0; j < 4; j++) L.puff(x - 24 + j * 16, y - 4 - 3 * Math.sin(j * 2.1 + z.i), 14 + 4 * rnd(z.i, j), [0.42, 0.33, 0.22], 0.75, z.i + j); }); continue; }
      const zv = dead ? 1 - DARK * (1 - (ZVIS.get(z) ?? 0)) : zVis(z);
      actor(z.x, z.y, () => {
        const n = zRig(z), x = sx(z.x), y = sy(z.y), walk = z.m === 'chase' ? 1 : z.m === 'inv' ? (z.lt ? 0 : 0.8) : (z.m === 'idle' ? 0.35 : 0), H0 = 132 * (ty === 'crawler' ? 1 : look);
        const WU = z.boss && z.atk ? T.atk[z.atk.j].windup : T.windup, wind = z.m === 'windup' ? Math.min(1, (GT - z.t0) / WU) : 0;
        const rise = z.m === 'rise' ? Math.min(1, (GT - z.t0) / T.rise) : 1;   // a crawler coming out of the ground
        const sink = dead ? Math.max(0, (da - 0.6) / 0.6) : 1 - rise, hit = GT - z.hitT < 0.1;
        if (z.boss && !dead) { const pu = 0.5 + 0.5 * Math.sin(GT * 3.2 + z.i);   /* a boss stands in a pulsing red aura (willy.md §13j 6g) */
          L.glow(x, y - 10, 150 + 20 * pu, [1, 0.2, 0.1], (0.28 + 0.12 * pu) * zv, 2); L.ring(x, y, (96 + 8 * pu) / 0.85, (36 + 3 * pu) / 0.85, [1, 0.3, 0.15], (0.55 + 0.25 * pu) * zv, 0.07); }
        L.shadow(x + 4, y + 1, 40 * look, 13 * look, 0.58 * (1 - sink) * zv); L.shadow(x + 2, y + 1, 24 * look, 7 * look, 0.55 * (1 - sink) * zv);
        const stride = z.dist / 60 * Math.PI + z.i * 2.4;
        const weight = ty === 'fatty' ? 0.10 : ty === 'runner' ? 0.035 : 0.062;
        const lurch = weight * Math.sin(stride) * walk, crawl = ty === 'crawler' ? z.face * -1.2 : 0, dash = ty === 'runner' ? 0.2 * walk : 0;
        const zc = cycOf(n, ZCYC) * Math.max(1, H0 / 132);   // taller zombies and bosses take longer strides (smaller ones keep the usual)
        /* the attack (willy.md §13ab): an eased wind-up that trembles at the top, a blow that accelerates into the contact, a held
           reach, then an eased return; no frame jumps between the states */
        const wE = sstep(wind / 0.7), trem = wind > 0.6 ? 0.05 * Math.sin(GT * 45 + z.i) : 0, sp = z.m === 'strike' ? Math.min(1, (GT - z.t0) / T.strike) : 0, rp = z.m === 'recover' ? (GT - z.t0) / (T.recover || 0.9) : 1;
        let zArm = -0.9 * wE + trem, zLean = -0.16 * wE;
        if (z.m === 'strike') { zArm = -0.9 + 1.6 * Math.min(1, sp / 0.5) ** 2; zLean = -0.16 + 0.4 * sstep(sp / 0.6); }
        else if (z.m === 'recover') { zArm = 0.7 * (1 - sstep((rp - 0.12) / 0.5)); zLean = 0.24 * (1 - sstep(rp / 0.5)); }
        /* alive between attacks: a snap-and-hold head and body twitch, arms that dangle; reaching for the hero up close */
        const zd = Math.hypot(ST.x - z.x, ST.y - z.y), reach = z.m === 'chase' && zd < 260 ? 1 - zd / 260 : 0;
        zLean += 0.07 * twitch(GT, z.i * 0.37, 0.9 + 0.4 * rnd(z.i, 5), 0.1); zArm += 0.16 * twitch(GT, z.i * 0.53 + 3, 1.13, 0.12) + 0.08 * Math.sin(GT * 2 + z.i) - reach * (0.3 - 0.08 * Math.sin(GT * 7 + z.i));
        /* hit: flinches away from the hero on a damped spring, the arm jerks up (a boss barely) */
        const away = (Math.sign(z.x - ST.x) || 1) === z.face ? 1 : -1, fl = dead ? 0 : flinch(GT - z.hitT) * (z.boss ? 0.35 : 1); zLean += 0.22 * fl * away; zArm -= 0.4 * fl;
        /* death: the knees buckle, it falls away from the hero with gravity, bounces once on the ground, the arm flops down */
        const fdir = (Math.sign(z.x - ST.x) || -z.face), dFall = dead ? (crawl ? crawl : fdir * fallA(da - 0.05, 1.35, 0.36)) : crawl;
        if (dead) { zArm = 0.5 * sstep((da - 0.3) / 0.25); zLean = 0; }
        if (zv > 0.02) L.inked(() => rig(n, x, y + 30 * sink + (crawl ? 10 : 0), H0, z.face, { p: z.dist / zc, run: walk, cyc: zc, lift: 0.035,
          lean: zLean + (dead ? 0 : lurch + dash), fall: dFall, crouch: dead && !crawl ? 0.15 * sstep(da / 0.1) : 0, idle: dead ? 0 : 1, sq: turnSq(z, z.face, GT),
          arm: zArm,
          u: { tint: hit ? [1, 1, 1, 0.75] : z.boss ? [1, 1, 1, 0] : (ownRig(n, ty) ? vt : ZTINT[ty] || vt), alpha: (1 - sink) * zv }, id: 'z' + z.i }), { r: z.boss ? 2.8 : 1.6, col: INK });   // bosses: a heavier outline
        if (z.burnT > GT && !dead) for (let j = 0; j < 3; j++) { const ph = (GT * 3 + j / 3 + z.i * 0.17) % 1, fx = x + (rnd(z.i, j) - 0.5) * 50, fy = y - 40 - ph * 90 * look;   /* burning (willy.md §13x) */
          L.glow(fx, fy, 30, [1, 0.5, 0.15], 0.5 * (1 - ph), 2.2); L.puff(fx, fy, 14 + 10 * (1 - ph), [1, 0.7 - 0.4 * ph, 0.2], 0.85 * (1 - ph), z.i * 7 + j); }
        if (z.meltT > GT && !dead) for (let j = 0; j < 3; j++) { const ph = (GT * 2 + j / 3 + z.i * 0.23) % 1, fx = x + (rnd(z.i * 3, j) - 0.5) * 46, fy = y - 30 - ph * 70 * look;   /* eaten by acid (willy.md §13y) */
          L.puff(fx, fy, 9 + 8 * (1 - ph), [0.6, 1, 0.3], 0.8 * (1 - ph) * zv, z.i * 5 + j); }
        if (ty === 'shooter' && !dead) { const gw = 0.5 * H0, A = ASSETS.g_rifle, an = z.m === 'windup' && z.aim != null ? z.aim : (z.face > 0 ? 0.25 : Math.PI - 0.25), gx = x + z.face * 18, gy = y - 0.5 * H0;   /* his rifle, and the laser while he aims */
          if (A && zv > 0.02) L.sprite('g_rifle', 0, 0, { m: M.of(M.t(gx, gy), M.r(an), M.s(1, Math.cos(an) < 0 ? -1 : 1)), w: gw, h: gw * A.h / A.w, pivot: [gw * 0.3, gw * A.h / A.w * 0.55], u: { alpha: zv } });
          if (z.m === 'windup' && wind > 0) { const lock = GT - z.t0 > SIM.ztOf(z).windup - SIM.ztOf(z).shoot.lock, len = 950;
            L.solid(gx, gy - 2, len, lock ? 4 : 2, [1, 0.15, 0.1], an, 0, lock ? 2 : 1, lock ? 0.9 : 0.35 + 0.3 * wind); L.glow(gx + Math.cos(an) * gw * 0.7, gy + Math.sin(an) * gw * 0.7, 26 + 20 * wind, [1, 0.3, 0.2], 0.7 * wind, 2.5); } }
        if (ty === 'spitter' && wind > 0) L.glow(x + z.face * 8, y - 118 * look, 30 + 30 * wind, [0.55, 1, 0.3], 0.8 * wind, 2.5);   // the throat swells: it is about to spit
        if (wind > 0 && ty !== 'spitter' && ty !== 'shooter' && !z.boss) L.ring(x + z.face * 44 * look, y - 80 * look, 26 + 20 * wind, 18 + 14 * wind, [1, 0.35, 0.2], 0.55 * wind, 0.18);    // the telegraph
        if (z.boss && !dead && walk > 0 && bossStepPh(z) < 0.15) { const q = bossStepPh(z) / 0.15; for (let j = 0; j < 3; j++) L.puff(x + (j - 1) * 34, y - 6 - 10 * q, 22 + 20 * q, DUST, 0.55 * (1 - q), Math.floor(z.dist / 75) + j); }   // heavy steps
        if (z.boss && !dead && (z.m === 'idle' || z.m === 'home')) { const cy = y - H0 - 46 + 6 * Math.sin(GT * 3 + z.i);   /* a red crown over a boss that hasn't seen you yet */
          L.glow(x, cy, 46, [1, 0.3, 0.2], 0.5, 2.5); L.rrect(x - 26, cy - 4, 52, 16, 5, [0.95, 0.25, 0.18], [0.7, 0.1, 0.08], 1);
          for (const dx of [-20, 0, 20]) L.solid(x + dx - 7, cy - (dx ? 18 : 26), 14, dx ? 16 : 24, [0.95, 0.25, 0.18], 0, 0, 0, 1); }
        if (z.m === 'inv' && !dead) { const a = GT - z.t0, pop = Math.min(1, a / 0.18), fade = z.lt ? Math.max(0, 1 - (GT - z.lt) / 2.5) : 1;   // heard a noise: a "?" over the head (willy.md §13j 6c)
          L.label('zq', '?', x + z.face * 6, y - (ty === 'crawler' ? 90 : 172 * look) - 14 * pop - 4 * Math.sin(GT * 5 + z.i), { size: 46, al: 0.5, a: pop * (0.35 + 0.65 * fade) * zv, col: '#ffe08a', out: '#3a2418' }); }
        if (z.m === 'rise') for (let j = 0; j < 5; j++) L.puff(x + (rnd(z.i, j) - 0.5) * 80, y - 10 - 30 * rise * rnd(z.i, j + 7), 18 + 20 * rise, DUST, 0.7 * (1 - rise * 0.6), z.i + j);
      }, z.lift || 0, 0, z.fl); }
    // spitter globs: a green ball in the air with its shadow on the ground (visible, dodgeable)
    for (const g of ST.spit || []) { if (!on(g.x, g.y)) continue; Y.push([g.y, () => { const x = sx(g.x), y = sy(g.y), a = GT - g.t0;
      if (g.kind === 'bullet') { const an = Math.atan2(g.vy, g.vx); L.solid(x - Math.cos(an) * 40, y - 60 - Math.sin(an) * 40, 46, 6, [1, 0.85, 0.5], an, 0, 3); L.glow(x, y - 60, 30, [1, 0.6, 0.3], 0.6, 3); return; }   // the shooter's bullet: a streak at chest height
      if (g.kind === 'can') { L.shadow(x, y, 16, 6, 0.4); L.solid(x, y - 64, 24, 30, [0.72, 0.74, 0.78], a * 9, 12, 15); L.solid(x, y - 64, 24, 10, [0.85, 0.25, 0.2], a * 9, 12, 5); return; }   // the Store Manager's cans
      if (g.kind === 'brick') { L.shadow(x, y, 20, 8, 0.45); L.solid(x, y - 64, 40, 20, [0.7, 0.3, 0.2], a * 11, 20, 10); L.solid(x, y - 64, 40, 6, [0.5, 0.2, 0.13], a * 11, 20, -4); return; }   // the Foreman's brick
      const gc = g.kind === 'goo' ? [1, 0.45, 0.85] : [0.55, 1, 0.3];   // Bongo's goo is pink
      if (g.kind === 'goo') { L.shadow(x, y, 18, 7, 0.45); L.glow(x, y - 64, 46, gc, 0.6, 2.5); L.puff(x, y - 64 + 3 * Math.sin(a * 20), 17, [0.95, 0.35, 0.75], 0.95, g.t0 * 10); return; }
      L.shadow(x, y, 18, 7, 0.45); L.glow(x, y - 64, 46, [0.55, 1, 0.3], 0.6, 2.5);
      L.puff(x, y - 64 + 3 * Math.sin(a * 20), 17, [0.45, 0.85, 0.2], 0.95, g.t0 * 10); L.puff(x - g.vx * 0.03, y - 64 - g.vy * 0.03, 11, [0.6, 0.95, 0.35], 0.6, g.t0 * 10 + 1); }]); }
    /* the hero's throwables (willy.md §13y): spin along an arc with a shadow; on the ground the fuse sparks */
    for (const o of ST.thrown || []) { const ic = 'th_' + o.k, A = ASSETS[ic]; if (!A) continue;
      const q = o.st === 'fly' ? Math.min(1, (GT - o.t0) / o.dur) : 1, gx = o.x0 + (o.x1 - o.x0) * q, gy = o.y0 + (o.y1 - o.y0) * q, d = Math.hypot(o.x1 - o.x0, o.y1 - o.y0);
      const hgt = o.st === 'fly' ? 110 * (1 - q) + (160 + 0.3 * d) * 4 * q * (1 - q) : 8, hh = 64, ww = hh * A.w / A.h;
      Y.push([gy, () => { const x = sx(gx), y = sy(gy); L.shadow(x, y, 20, 7, 0.45);
        const rot = o.st === 'fly' ? (GT - o.t0) * 11 * (o.x1 >= o.x0 ? 1 : -1) : (o.k === 'dynamite' ? 1.35 : 0.2);
        L.sprite(ic, 0, 0, { m: M.of(M.t(x, y - hgt - hh * 0.3), M.r(rot)), w: ww, h: hh, pivot: [ww / 2, hh / 2] });
        if (o.k === 'molotov' || (o.st === 'fuse' && o.k === 'dynamite')) { const fx = x + Math.cos(rot - 1.571) * hh * 0.5 * (o.st === 'fly' ? 1 : 0.9), fy = y - hgt - hh * 0.3 + Math.sin(rot - 1.571) * hh * 0.5;
          L.glow(fx, fy, 40, [1, 0.6, 0.2], 0.7, 2.5); L.star(fx, fy, 18 + 8 * Math.sin(GT * 40), [1, 0.9, 0.5], 0.9); }
        if (o.st === 'fuse' && o.k === 'grenade') L.glow(x, y - 20, 34, [1, 0.3, 0.15], 0.4 + 0.4 * Math.sin(GT * 30), 2.5); }]); }
    // a boss's gas can in the air: an arc, its shadow on the ground (willy.md §13j 6d)
    for (const l of ST.lobs || []) { const q = Math.min(1, (GT - l.t0) / l.dur), gx = l.x0 + (l.x1 - l.x0) * q, gy = l.y0 + (l.y1 - l.y0) * q, hgt = 120 * (1 - q) + 320 * 4 * q * (1 - q);
      Y.push([gy, () => { const x = sx(gx), y = sy(gy); L.shadow(x, y, 22 * (0.6 + 0.4 * q), 8, 0.5);
        L.solid(x, y - hgt, 26, 44, [0.85, 0.2, 0.15], q * 14, 13, 22); L.solid(x, y - hgt, 14, 10, [0.75, 0.75, 0.7], q * 14, 7, 28); }]); }
    /* construction (fence sections, buildings, upgrades): a hammer knocks with sparks, a saw cuts with sawdust (willy.md §13m) */
    const GATE = SCENE_GATE;
    /* buildings under construction / upgrade: hidden under a scaffold and a tarp, dust bursts out of it, wood chips fly (willy.md §13m) */
    const coverFx = (x, y, w, age, sd) => { const A = ASSETS.build_cover, pop = Math.min(1, age / 0.35), s = pop < 1 ? 1 - Math.pow(1 - pop, 3) * Math.cos(pop * 5) : 1;
      const knock = (GT * 2.6 + sd) % 1, sh = knock < 0.1 ? 3 * (1 - knock / 0.1) * Math.sin(knock * 90) : 0;   /* the tarp jolts on every hammer blow */
      const ww = w * s, hh = ww * A.h / A.w * (1 + 0.012 * Math.sin(GT * 2.1 + sd));
      L.shadow(x + 10, y + 4, ww * 0.52, ww * 0.13, 0.4 * s);
      L.sprite('build_cover', x - ww / 2 + sh, y - hh + 8, { w: ww, h: hh });
      if (pop < 1) for (let j = 0; j < 6; j++) L.puff(x - ww * 0.5 + ww * j / 5, y - 20, 50 + 40 * pop, DUST, 0.7 * (1 - pop), sd + j);
      for (let j = 0; j < 6; j++) { const a = (GT * 0.8 + j / 6 + sd * 0.37) % 1, side = j % 2 ? 1 : -1, r = L.rnd(j, Math.floor(GT * 0.8 + j / 6 + sd * 0.37));   /* dust rolls out of the gaps */
        L.puff(x + side * ww * (0.3 + 0.2 * a) + side * 30 * r, y - hh * (0.15 + 0.45 * r) - 60 * a, 26 + 60 * a, DUST, 0.5 * Math.sin(Math.PI * a), sd * 7 + j); }
      for (let j = 0; j < 5; j++) { const a = (GT * 1.25 + j / 5 + sd * 0.53) % 1, side = j % 2 ? 1 : -1, r = L.rnd(j + 11, Math.floor(GT * 1.25 + j / 5 + sd * 0.53));   /* chips and splinters fly out */
        L.solid(x + side * (ww * (0.2 + 0.2 * r) + 150 * a), y - hh * (0.45 + 0.25 * r) - 190 * a + 300 * a * a, 12, 5, j % 3 ? [0.78, 0.55, 0.3] : [0.55, 0.36, 0.2], a * 9 * side, 6, 2.5, Math.min(1, 4 * (1 - a))); } };
    const toolsFx = (x, y, sd) => { const ph = (GT * 2.6 + sd) % 1, hit = ph < 0.18, sw = hit ? 1 - ph / 0.18 : (ph - 0.18) / 0.82;
      const HA = ASSETS.hammer, hh = 104, hw = hh * HA.w / HA.h, ang = -0.25 - 1.05 * Math.pow(sw, 0.7);   /* lifted slowly, struck fast */
      L.shadow(x + 10, y + 150, 46, 10, 0.25); L.sprite('hammer', 0, 0, { m: M.of(M.t(x - 40, y + 10), M.r(ang)), w: hw, h: hh, pivot: [hw * 0.12, hh * 0.88] });
      if (ph < 0.08) { for (let j = 0; j < 4; j++) L.star(x + 34 + 26 * Math.cos(j * 1.6 + sd), y - 20 + 16 * Math.sin(j * 1.6 + sd), 16, [1, 0.92, 0.6], 1 - ph / 0.08); }
      const SA = ASSETS.saw, sh = 78, sw2 = sh * SA.w / SA.h, o = 16 * Math.sin(GT * 11 + sd);
      L.sprite('saw', 0, 0, { m: M.of(M.t(x + 110 + o * 0.85, y + 70 - o * 0.5), M.r(-0.35)), w: sw2, h: sh, pivot: [sw2 / 2, sh / 2] });
      for (let j = 0; j < 5; j++) { const a = (GT * 1.7 + j / 5 + sd) % 1; L.solid(x + 96 + 12 * Math.sin(j * 7 + sd), y + 100 + 50 * a, 6, 5, [0.95, 0.82, 0.55], 0, 0, 0, 1 - a); } };
    // the base fence (willy.md §13m): front pieces along the level sides, single planks stepping along the steep side, thick posts at corners and gate ends
    if (FARM && V.FENCE && ST.clearT >= 0) { const FH = 128, FA = ASSETS.fence_front, PA = ASSETS.fence_plank, BA = ASSETS.fence_beam, PH = FH;
      const steep = (f) => Math.abs(f.b[1] - f.a[1]) > Math.abs(f.b[0] - f.a[0]) * 0.8;
      const key = (f, yy) => { const [ax, ay] = f.a, [bx, by] = f.b, ex = bx - ax, ey = by - ay, u = ((ST.x - ax) * ex + (ST.y - ay) * ey) / (ex * ex + ey * ey);
        if (u < -0.05 || u > 1.05 || SIM.segDist(f, ST.x, ST.y) > 200) return yy;
        const front = (ex >= 0 ? 1 : -1) * (ex * (ST.y - ay) - ey * (ST.x - ax)) > 0;   /* the hero on the inner / south side stands in front */
        return front ? Math.min(yy, ST.y - 1) : Math.max(yy, ST.y + 1); };
      /* one front piece from p to q (world), upright, height k·FH; flip mirrors it */
      const piece = (spr, p, q, k, flip, al) => { const x0 = sx(flip ? q[0] : p[0]), y0 = sy(flip ? q[1] : p[1]), x1 = sx(flip ? p[0] : q[0]), y1 = sy(flip ? p[1] : q[1]), A = ASSETS[spr];
        L.sprite(spr, 0, 0, { m: M.of(M.t(x0, y0 + 5), [(x1 - x0) / A.w, (y1 - y0) / A.w, 0, FH * k / A.h, 0, 0]), w: A.w, h: A.h, pivot: [0, A.h], u: { alpha: al } }); };
      const plank = (x, y, k, tilt, al) => { const h = FH * k * 1.02, w = FH * PA.w / PA.h * 1.35;
        L.sprite('fence_plank', 0, 0, { m: M.of(M.t(sx(x), sy(y) + 5), M.r(tilt)), w, h, pivot: [w / 2, h], u: { alpha: al }, src: [0, Math.max(0, 1 - k), 1, 1] }); };
      const beam = (p, q, z) => { const x0 = sx(p[0]), y0 = sy(p[1]) - FH * z, x1 = sx(q[0]), y1 = sy(q[1]) - FH * z, bh = FH * BA.h / FA.h;
        L.sprite('fence_beam', 0, 0, { m: M.of(M.t(x0, y0), [(x1 - x0) / BA.w, (y1 - y0) / BA.w, 0, bh / BA.h, 0, 0]), w: BA.w, h: BA.h, pivot: [0, BA.h / 2] }); };
      /* a section at progress q (0..1 built), state: 0 intact, 1 damaged, 2 smashed */
      /* a gate swings on its hinge: open while the hero or the dog is near (zombies never get through: sim) */
      const drawGate = (f, q) => { const near = [ST, ST.dog].some((o) => o && Math.hypot(o.x - f.x, o.y - f.y) < 190), g = GATE[f.i] = GATE[f.i] || { o: 0, t: GT };
        g.o += ((near && q >= 1 ? 1 : 0) - g.o) * Math.min(1, (GT - g.t) * 7); g.t = GT;
        const H = f.i === 16 ? f.b : f.a, T0 = f.i === 16 ? f.a : f.b, len = Math.hypot(T0[0] - H[0], T0[1] - H[1]), a0 = Math.atan2(T0[1] - H[1], T0[0] - H[0]), ang = a0 + 1.25 * g.o * q;
        const E = [H[0] + len * Math.cos(ang), H[1] + len * Math.sin(ang)], g2 = { a: H, b: E, i: f.i, x: (H[0] + E[0]) / 2, y: (H[1] + E[1]) / 2 };
        if (!steep(g2)) { const lo = Math.max(H[1], E[1]); Y.push([key(f, lo), () => { L.shadow(sx(g2.x) + 6, sy(lo) + 4, Math.abs(sx(E[0]) - sx(H[0])) / 2 + 8, 12, 0.5); piece('gate_front', H, E, 0.25 + 0.75 * Math.min(1, q), false, 1); }]); }
        else drawSec(Object.assign({}, g2, { gate: 0 }), q, 0); };
      const drawSec = (f, q, state) => { if (f.gate && state < 2) { drawGate(f, q); return; } const [ax, ay] = f.a, [bx, by] = f.b, len = Math.hypot(bx - ax, by - ay), at = (u) => [ax + (bx - ax) * u, ay + (by - ay) * u];
        if (!steep(f)) { const n = Math.max(1, Math.round(len / 160));
          for (let j = 0; j < n; j++) { const u0 = j / n, u1 = (j + 1) / n, grow = Math.max(0, Math.min(1, q * n - j)); if (grow <= 0) break;
            const r = h1s(f.i * 7.3 + j), spr = state === 0 ? 'fence_front' : state === 1 ? (r < 0.6 ? 'fence_front_broken' : 'fence_front') : 'fence_front_broken';
            const k = state === 2 ? 0.34 + 0.12 * r : 0.25 + 0.75 * grow, p = at(u0 - 0.012), qq = at(u1 + 0.012), my = Math.max(p[1], qq[1]);
            Y.push([key(f, my), () => { L.shadow(sx((p[0] + qq[0]) / 2) + 6, sy(my) + 4, Math.abs(sx(qq[0]) - sx(p[0])) / 2 + 8, 12, 0.5); piece(spr, p, qq, k, (f.i + j) % 2 === 1, 1); }]); } }
        else { const n = Math.max(3, Math.round(len / 21)), P = [];
          for (let j = 0; j <= n; j++) P.push(at(j / n));
          P.forEach(([x, y], j) => { const grow = Math.max(0, Math.min(1, q * (n + 1) - j)); if (grow <= 0) return; const r = h1s(f.i * 5.1 + j * 1.7);
            let k = 0.92 + 0.08 * r, tilt = 0; if (state === 1 && r < 0.35) { k = 0.45 + 0.2 * r; tilt = (r - 0.17) * 1.2; } if (state === 2) { if (j % 2) return; k = 0.25 + 0.2 * r; tilt = (r - 0.5) * 0.6; }
            k *= 0.25 + 0.75 * grow;
            Y.push([key(f, y), () => { L.shadow(sx(x) + 5, sy(y) + 3, 16, 7, 0.45); plank(x, y, k, tilt, 1);
              if (state < 2 && j < n && q >= 1) { const Q = P[j + 1]; beam([x, y], Q, 0.3); if (!(state === 1 && r < 0.5)) beam([x, y], Q, 0.72); } }]); }); } };
      /* thick posts where the fence turns or ends (corners, gates, the world edge): the pieces butt into them */
      const ends = []; for (const f of V.FENCE) for (const p of [f.a, f.b]) { let e = ends.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 3); if (!e) ends.push(e = { p, fs: [] }); e.fs.push(f); }
      for (const e of ends) { const dirs = e.fs.map((f) => Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0])), turn = e.fs.length < 2 || e.fs.some((f) => f.gate) || Math.abs(Math.sin(dirs[0] - dirs[1])) > 0.2;
        if (!turn || !on(e.p[0], e.p[1], 400)) continue; const up = e.fs.some((f) => { const s = (ST.fence || [])[f.i]; return s && s.hp > 0; }); if (!up) continue;
        const [x, y] = e.p; Y.push([y + 2, () => { L.shadow(sx(x) + 6, sy(y) + 3, 30, 11, 0.55); const w = 30, h = FH * 1.18, PA2 = ASSETS.fence_post;
          const pw = Math.max(w, h * PA2.w / PA2.h * 1.5); L.sprite('fence_post', sx(x) - pw / 2, sy(y) + 6 - h, { w: pw, h }); }]); }
      for (const f of V.FENCE) { if (!on(f.x, f.y, 500)) continue; const sec = (ST.fence || [])[f.i], [ax, ay] = f.a, [bx, by] = f.b;
        const job = [].concat(ST.buildT || []).find((b) => b.fence === f.i);
        if (!sec) { Y.push([f.y - 200, () => { for (let j = 0; j < 14; j++) { const q = (j + 0.5) / 14; L.solid(sx(ax + (bx - ax) * q) - 9, sy(ay + (by - ay) * q) - 3, 18, 6, [1, 0.95, 0.8], 0, 0, 0, job ? 0.5 : 0.35); } }]);
          if (job) { const q = Math.min(1, (GT - job.t0) / job.dur), cx = ax + (bx - ax) * q, cy = ay + (by - ay) * q; drawSec(f, q, 0);
            Y.push([Math.max(ay, by) + 30, () => { L.puff(sx(cx), sy(cy) - 10, 36, DUST, 0.45, GT); toolsFx(sx(cx), sy(cy) - FH * 0.85, f.i); }]); }
          continue; }
        if (sec.hp <= 0) { drawSec(f, 1, 2); Y.push([f.y + 12, () => ['j_planks', 'j_plank'].forEach((d, j) => base(d, f.x + (j - 0.5) * 80, f.y + 22, ASSETS[d].h * 0.2, { flip: j === 1 }))]); }
        else drawSec(f, 1, sec.hp < SIM.K.FENCE.hp * 0.5 ? 1 : 0);
        if (job && sec.hp > 0) Y.push([Math.max(ay, by) + 30, () => toolsFx(sx(f.x), sy(f.y) - FH * 0.85, f.i)]);
        if (sec && sec.hp > 0 && (job || (sec.hp < SIM.K.FENCE.hp && Math.hypot(ST.x - f.x, ST.y - f.y) < 520))) Y.push([f.y + 5, () => { const bx2 = sx(f.x) - 70, by2 = sy(f.y) - PH - 40;
          const q = job ? Math.min(1, (GT - job.t0) / job.dur) : sec.hp / SIM.K.FENCE.hp, c = job ? [0.55, 0.8, 1] : q > 0.5 ? [0.45, 0.85, 0.35] : [0.95, 0.35, 0.25];
          L.rrect(bx2, by2, 140, 16, 8, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8); L.rrect(bx2 + 3, by2 + 3, 134 * q, 10, 5, c, c.map((v) => v * 0.75), 1); }]); } }
    // the pickup (willy.md §13d) and the base plots / buildings (§13h)
    if (V.BAY && on(V.BAY[0], V.BAY[1], 600)) { const [bx, by, ax, ay] = V.BAY, nx = -ay, ny = ax, HL = 170, HW = 100, PAINT = [0.96, 0.92, 0.78];   /* the parking spot: worn paint, open to the road */
      const line = (x0, y0, x1, y1, seed) => { const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = Math.ceil(len / 26);
        for (let i = 0; i < n; i++) { const r = L.rnd(seed + i * 7.1, 3); if (r < 0.18) continue; const u0 = i / n, l = len / n * (0.75 + 0.25 * r);
          L.solid(sx(x0 + (x1 - x0) * u0), sy(y0 + (y1 - y0) * u0) - 5, l, 10, PAINT, a, 0, 5, 0.35 + 0.3 * r); } };
      for (const sd of [-1, 1]) line(bx - ax * HL + nx * HW * sd, by - ay * HL + ny * HW * sd, bx + ax * HL + nx * HW * sd, by + ay * HL + ny * HW * sd, sd * 13);
      line(bx + ax * HL - nx * HW, by + ay * HL - ny * HW, bx + ax * HL + nx * HW, by + ay * HL + ny * HW, 31); }
    if (V.TRUCK && on(V.TRUCK[0], V.TRUCK[1], 500)) truckAt(V.TRUCK[0], V.TRUCK[1], 240, !!V.truckFlip, {}, 'truck_home');   // our pickup is red; raid cars stay blue
    if (FARM && ST.clearT >= 0) for (const p of V.PLOTS) { if (!on(p.x, p.y, 500) || (p.lv || 1) > (ST.baseLv || 1)) continue;
      if (ST.built && ST.built[p.id]) { const hh = BH[p.id] || 300, ub0 = [].concat(ST.buildT || []).find((b) => b.id === p.id && b.up);
        if (ub0) Y.push([p.y + 30, () => coverFx(sx(p.x), sy(p.y + 30), Math.max(260, L.hsz(p.id, hh) * 1.08), GT - ub0.t0, 5.1)]);   /* under repair: the tarp hides it */
        else if (!(V.BLDS || []).some((g) => g.plot === p.id)) prop(p.id, p.x, p.y + 30, hh, hh * 0.7, BV[p.id] ? { building: BV[p.id] } : undefined);   /* level 2: a walk-in building instead */
        { const ub = [].concat(ST.buildT || []).find((b) => b.id === p.id && b.up), lv = SIM.blvOf ? SIM.blvOf(ST, p.id) : 1;
          const job = ub ? [(GT - ub.t0) / ub.dur, [1, 0.85, 0.4]] : p.id === 'workshop' && ST.fixJob ? [(GT - ST.fixJob.t0) / ST.fixJob.dur, [0.55, 0.8, 1]] : p.id === 'hospital' && ST.healJob ? [ST.healJob.p / ST.healJob.dur, [0.5, 0.95, 0.5]] : null;
          Y.push([p.y + 60, () => { const bx = sx(p.x) - 80, by = sy(p.y) + 42;   /* at the building's feet, clear of the HUD */
            if (job) { const q = Math.max(0, Math.min(1, job[0])); 
              L.rrect(bx, by, 160, 18, 9, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8); L.rrect(bx + 3, by + 3, 154 * q, 12, 6, job[1], job[1].map((v) => v * 0.75), 1); }
            if (lv >= 2) { L.rrect(sx(p.x) - 34, by + 24, 68, 34, 17, [1, 0.88, 0.45], [0.85, 0.6, 0.25], 0.95); L.label('lv' + p.id, T('lv_s') + lv, sx(p.x), by + 41, { size: 22, al: 0.5, col: '#3a2418', out: '#fff4d8' }); } }]); }
      }
      else { const bb = [].concat(ST.buildT || []).find((b) => b.id === p.id), bt = bb ? Math.min(1, (GT - bb.t0) / (bb.dur || 3)) : 0;
        if (bt > 0) Y.push([p.y - 80, () => { const w = 280, h = w * ASSETS.build_plot.h / ASSETS.build_plot.w; L.sprite('build_plot', sx(p.x) - w / 2, sy(p.y) - h / 2, { w, h }); }]);   // no empty plots: the player puts buildings anywhere (willy.md §13ud)
        if (bt > 0) Y.push([p.y + 30, () => coverFx(sx(p.x), sy(p.y + 30), Math.max(260, L.hsz(p.id, BH[p.id] || 300) * 1.08), GT - bb.t0, 3.3)]);   /* closed for building: scaffold + tarp */
        Y.push([p.y + 60, () => {
          if (bt > 0) { L.rrect(sx(p.x) - 80, sy(p.y) + 42, 160, 18, 9, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8);   /* at the site's feet, not across the tarp */
            L.rrect(sx(p.x) - 77, sy(p.y) + 45, 154 * bt, 12, 6, [1, 0.85, 0.4], [0.9, 0.6, 0.2], 1); } }]); } }
    /* build menu placement (willy.md §13p): the building's ghost, green where it fits, red where it does not */
    if (FARM && ST.place) { const pl = ST.place, hh = BH[pl.id] || 300, w = L.hsz(pl.id, hh), col = pl.ok ? [0.55, 1, 0.5] : [1, 0.42, 0.36];
      /* drawn after the whole world (game critic r3): a red ghost behind the house was lost, and only the text said why */
      Y.push([1e9, () => { L.shadow(sx(pl.x), sy(pl.y + 25), w * 0.46, w * 0.15, 0.3); L.ring(sx(pl.x), sy(pl.y + 20), w * 0.5, w * 0.17, col, 0.9, 0.05); }]);
      Y.push([1e9 + 1, () => base(pl.id, pl.x, pl.y + 30, hh, { u: { alpha: 0.72 + 0.08 * Math.sin(t * 5), tint: [col[0], col[1], col[2], pl.ok ? 0.6 : 0.8] } })]); }
    // the cornfield (willy.md §13p): tall stalks sway; whoever walks in them is hidden, the hero's own clump turns see-through
    if (V.CORN) V.CORN.forEach(([x, y, k], i) => { if (!on(x, y, 300)) return; const h = 250 * k, dx = Math.abs(ST.x - x), dy = y - ST.y;
      const al = dx < 160 && dy > -20 && dy < h * 0.95 ? 0.25 + 0.75 * Math.min(1, Math.max(0, (dx - 50) / 110)) : 1;   // every clump in front of the hero thins out around him (willy.md §13ac)
      Y.push([y, () => base('corn', x, y, h, { flip: i % 2 === 1, u: { alpha: al, sway: [0.012, 3, L.ph(t, 2.1, i), 1] } })]); });
    /* stairs between the storeys of Willy's home (willy.md §13q): drawn step by step, so they always fit the room exactly */
    const quad = (O, U, V, col, a) => G.draw(L.P.solid, { u_col: col, u_a: a }, [U[0], U[1], 0, V[0], V[1], 0, O[0], O[1], 1]);
    const WOOD = { tread: [0.84, 0.6, 0.36], riser: [0.6, 0.38, 0.21], side: [0.5, 0.31, 0.17], ink: [0.18, 0.1, 0.05], rail: [0.68, 0.45, 0.25], dark: [0.13, 0.08, 0.05] };
    const stairsAt = (sc, lf, H, al) => { const N = 12, r = [(sc.top[0] - sc.foot[0]) / N, (sc.top[1] - sc.foot[1]) / N], h = H / N, wv = sc.wv;
      const E0 = [sx(sc.foot[0]) - wv[0] / 2, sy(sc.foot[1]) - lf - wv[1] / 2], P = (i) => [E0[0] + r[0] * i, E0[1] + r[1] * i - h * (i + 1)];
      L.shadow(sx((sc.foot[0] + sc.top[0]) / 2), sy((sc.foot[1] + sc.top[1]) / 2) - lf + 6, Math.hypot(sc.top[0] - sc.foot[0], sc.top[1] - sc.foot[1]) * 0.55, 30, 0.35 * al);
      { const f0 = [E0[0] + wv[0], E0[1] + wv[1]], T = [r[0] * N, r[1] * N - H];   /* the stringer under the steps */
        quad([f0[0], f0[1] - 3], T, [0, 30], WOOD.ink, al); quad([f0[0] + 2, f0[1] - 1], [T[0] - 2, T[1]], [0, 24], WOOD.side, al); }
      for (let i = N - 1; i >= 0; i--) { const p = P(i), q = [p[0] + wv[0], p[1] + wv[1]];
        quad([q[0] - 1, q[1] - 1], [r[0] + 2, r[1]], [0, h + 3], WOOD.ink, al); quad([q[0] + 1, q[1] + 1], [r[0] - 1, r[1]], [0, h], WOOD.side, al);   // the open side: one step's profile
        quad([p[0], p[1] - 2], [r[0], r[1]], [wv[0], wv[1]], WOOD.ink, al); quad(p, [r[0], r[1]], [wv[0], wv[1]], WOOD.tread, al);   // tread
        quad([p[0], p[1]], [wv[0], wv[1]], [0, h], WOOD.riser, al); quad([p[0], p[1] - 1.5], [wv[0], wv[1]], [0, 3], WOOD.ink, al); }   // riser and its edge
      const post = (i, tall) => { const p = P(i), b = [p[0] + wv[0] + r[0] * 0.5, p[1] + wv[1] + r[1] * 0.5]; quad([b[0] - 4, b[1] - tall], [8, 0], [0, tall], WOOD.ink, al); quad([b[0] - 2.5, b[1] - tall + 1], [5, 0], [0, tall - 2], WOOD.rail, al); return [b[0], b[1] - tall]; };
      const a0 = post(0, 92), a1 = post(N - 1, 76); for (const i of [3, 6, 9]) post(i, 76);
      quad([a0[0], a0[1] - 3], [a1[0] - a0[0], a1[1] - a0[1]], [0, 9], WOOD.ink, al); quad([a0[0], a0[1] - 1], [a1[0] - a0[0], a1[1] - a0[1]], [0, 5], WOOD.rail, al); };
    const stairwell = (sc, lf, H, al) => { const wv = sc.wv, U = [sc.top[0] - sc.foot[0], sc.top[1] - sc.foot[1]], O = [sx(sc.foot[0]) - wv[0] / 2, sy(sc.foot[1]) - lf - wv[1] / 2];
      quad([O[0] - 3, O[1] - 3], [U[0] + 6, U[1]], [wv[0], wv[1] + 6], WOOD.ink, al); quad(O, U, wv, WOOD.dark, al);   // the opening
      quad(O, U, [0, 26], WOOD.side, al * 0.9); quad(O, [wv[0], wv[1]], [0, 18], WOOD.riser, al * 0.8);   // the shaft's far walls
      for (let k = 1; k <= 2; k++) { const u = 1 - k / 12, p = [O[0] + U[0] * u, O[1] + U[1] * u + 26 * k * 0.9]; quad(p, [U[0] / 12, U[1] / 12], [wv[0] * 0.9, wv[1] * 0.9], WOOD.tread, al * 0.85); }   // the top steps below
      const side = [O[0] + wv[0], O[1] + wv[1]], post = (p) => { quad([p[0] - 4, p[1] - 70], [8, 0], [0, 70], WOOD.ink, al); quad([p[0] - 2.5, p[1] - 69], [5, 0], [0, 68], WOOD.rail, al); };
      for (const u of [0, 0.33, 0.66, 0.9]) post([side[0] + U[0] * u, side[1] + U[1] * u]); post(O);
      quad([O[0], O[1] - 73], [wv[0], wv[1]], [0, 8], WOOD.ink, al); quad([side[0], side[1] - 73], [U[0] * 0.9, U[1] * 0.9], [0, 8], WOOD.ink, al);
      quad([O[0], O[1] - 71], [wv[0], wv[1]], [0, 4], WOOD.rail, al); quad([side[0], side[1] - 71], [U[0] * 0.9, U[1] * 0.9], [0, 4], WOOD.rail, al); };
    /* a piece of furniture turned with its house (willy.md §13yb): its angle = its own facing (0, or 90 when flipped) + the house's turn;
       fu_<n>_r<angle> where drawn (90 / 270 / 315 mirror 0 / 180 / 135), else the plain sprite as before */
    const furnSprite = (f, rot) => { if (!rot) return { n: f.n, flip: !!f.flip }; const a = ((f.flip ? 90 : 0) + rot) % 360, [b, m] = { 45: [135, 0], 135: [45, 0], 90: [0, 1], 270: [180, 1], 315: [45, 1] }[a] || [a, 0];   // the turnaround sheet's angles run a quarter turn from the house views: at 45 the bed lies along the back wall (side-on), at 135 it runs into the room (end-on)
      const n = b === 0 && !ASSETS[f.n + '_r0'] ? f.n : f.n + '_r' + b; return ASSETS[n] ? { n, flip: !!m } : { n: f.n, flip: !!f.flip }; };
    // walk-in buildings (willy.md §13p): the outside view with a door that swings open; inside, the roof and front walls fade
    if (V.BLDS) V.BLDS.forEach((g, bi) => { if (!on(g.x, g.y - 250, 900)) return;
      const st = SCENE_BLD[g.id] || (SCENE_BLD[g.id] = { r: 0, d: 0, t: GT }), dt = Math.max(0, Math.min(0.1, GT - st.t)); st.t = GT;
      const inside = SIM.inBld(ST.x, ST.y) === bi, D = ST.dog, near = Math.hypot(ST.x - g.door[0], ST.y - g.door[1]) < 170 || (D && Math.hypot(D.x - g.door[0], D.y - g.door[1]) < 130) || inside;
      st.r += ((inside ? 1 : 0) - st.r) * Math.min(1, dt * 7); st.d += ((near ? 1 : 0) - st.d) * Math.min(1, dt * 6);
      const art = (n0, al, o = {}) => { const n = n0.replace('bld_' + g.id, 'bld_' + (g.art || g.id)), A = ASSETS[n]; if (!A || al <= 0.01) return; const c = A.crop, cx = g.mir ? 1024 - c[2] : c[0];   /* a turned view's own art, or the art flipped (willy.md §13yb) */
        const x0 = g.x + (cx - g.A.F[0]) * g.s, y0 = g.y + (c[1] - g.A.F[1]) * g.s, w = (c[2] - c[0]) * g.s, h = (c[3] - c[1]) * g.s, k = o.k ?? 1;
        L.sprite(n, sx(x0 + (g.A.hinge === 'L' ? 0 : w * (1 - k))), sy(y0), { w: w * k, h, flip: !!g.mir, u: { alpha: al } }); };   /* raw-art mapping; k squashes the door leaf towards its hinge */
      Y.push([g.yB - 60, () => { const seg = (a, b) => { for (let k = 0; k <= 9; k++) { const p = [a[0] + (b[0] - a[0]) * k / 9, a[1] + (b[1] - a[1]) * k / 9]; L.shadow(sx(p[0]) + 2, sy(p[1]) - 4, 34, 12, 0.4); } };
        const Q = [g.L, g.F, g.R, g.B], xs = Q.map((p) => p[0]); L.shadow(sx((Math.min(...xs) + Math.max(...xs)) / 2) + 10, sy((g.yF + g.yB) / 2) + 6, (Math.max(...xs) - Math.min(...xs)) * 0.55, (g.yF - g.yB) * 0.55, 0.45);
        for (let j = 0; j < 4; j++) { const a = Q[j], b = Q[(j + 1) % 4]; if ((a[1] + b[1]) / 2 > (g.yF + g.yB) / 2 - 1) seg(a, b); } }]);   // shadow along the walls nearest the camera
      if (st.r > 0.01) { const fv = g.home && inside ? HFL : 1, lf = g.LF ? g.LF[fv] : 0;   /* Willy's home: the storey the hero is on (willy.md §13q) */
        if (fv > 1) Y.push([g.yB, () => art('bld_' + g.id + '_f' + fv, st.r)]);
        else { Y.push([g.yB, () => art('bld_' + g.id + '_in', st.r)]); Y.push([g.yF + 1, () => art('bld_' + g.id + '_rim', st.r)]); }
        for (const f of (fv > 1 ? g.furnF[fv] : g.furn) || []) {
          if (g.plot==='hospital' && f===g.furn[3] && ST.npc.some(n=>n.at && doctorSeated(n,ST))) continue;
          const fs = furnSprite(f, g.rot || 0), A = ASSETS[fs.n]; if (!A) continue; const h = f.w * A.h / A.w;   /* every piece of furniture is its own y-sorted object */
          Y.push([f.r ? f.y : g.yB + 1, () => { if (f.r) L.shadow(sx(f.x) + 6, sy(f.y) - 4 - lf, f.w * 0.42, f.w * 0.16, 0.35 * st.r);
            L.sprite(fs.n, sx(f.x) - f.w / 2, sy(f.y) - h - lf, { w: f.w, h, flip: fs.flip, u: { alpha: st.r } }); }]); }
        for (const sc of g.stairs || []) { if (sc.from === fv) Y.push([Math.min(sc.foot[1], sc.top[1]) - 4, () => stairsAt(sc, lf, g.LF[sc.from + 1] - g.LF[sc.from], st.r)]);
          if (sc.from + 1 === fv) Y.push([g.yB + 2, () => stairwell(sc, lf, g.LF[sc.from + 1] - g.LF[sc.from], st.r)]); } }
      if (st.r < 0.99) { const P = [g.L, g.F, g.R, g.B]; let wy = null;   /* sorted by its front wall line (the footprint's lower edge at the hero's x), see-through while the hero is behind it */
        for (let j = 0; j < 4; j++) { const [ax, ay] = P[j], [bx, by] = P[(j + 1) % 4]; if (ST.x >= Math.min(ax, bx) && ST.x <= Math.max(ax, bx) && ax !== bx) { const y = ay + (by - ay) * (ST.x - ax) / (bx - ax); if (wy == null || y > wy) wy = y; } }
        const front = wy != null && ST.y >= wy - 4, EA = ASSETS['bld_' + (g.art || g.id)], top = EA ? g.y + (EA.crop[1] - g.A.F[1]) * g.s : g.yB, xr = EA ? [g.x + ((g.mir ? 1024 - EA.crop[2] : EA.crop[0]) - g.A.F[0]) * g.s, g.x + ((g.mir ? 1024 - EA.crop[0] : EA.crop[2]) - g.A.F[0]) * g.s] : [-1e9, 1e9],
          behind = !front && !inside && ST.y > top + 60 && ST.y < g.yF && ST.x > xr[0] + 40 && ST.x < xr[1] - 40,   /* anywhere over the picture (a roof or porch past the walls too) */ a = (1 - st.r) * (behind ? 0.55 : 1);
        Y.push([g.yF, () => { art('bld_' + g.id, a); if (st.d > 0.01) { art('bld_' + g.id + '_doorway', a * Math.min(1, st.d * 3)); art('bld_' + g.id + '_door', a, { k: Math.cos(st.d * 1.3) }); } }]); } });
    if (FARM && SIM.WATER_TOWER) { const [x, y] = SIM.WATER_TOWER; prop('bld_watertower', x, y, 700, 120); }   // the water tower: a landmark (willy.md §13p)
    // the shotgun waiting on the ground (willy.md §13g)
    if (FARM && ST.sgItem && on(SIM.SG_SPOT[0], SIM.SG_SPOT[1])) { const [x0, y0] = SIM.SG_SPOT; Y.push([y0, () => { const x = sx(x0), y = sy(y0), A = ASSETS.shotgun, w = 120, h = w * A.h / A.w, b = 4 + 4 * Math.sin(t * 3);
      L.shadow(x, y + 2, 60, 12, 0.45); L.glow(x, y - 20 - b, 90, [1, 0.8, 0.35], 0.3 + 0.12 * Math.sin(t * 4), 3);
      L.sprite('shotgun', 0, 0, { m: M.of(M.t(x, y - 18 - b), M.r(-0.12)), w, h, pivot: [w / 2, h / 2] });
      if (Math.sin(t * 2.3) > 0.6) L.star(x + 40, y - 40 - b, 22, [1, 0.95, 0.7], (Math.sin(t * 2.3) - 0.6) * 2.5); }]); }
    // survivors from the barn: rigs like the hero's, walking out, then turning to face Willy
    if (FARM && ST.clearT >= 0 && !ST.mitch && RIGS.npc_mitch && SIM.WATER_TOWER) { const [tx0, ty0] = SIM.WATER_TOWER, F = SIM.TOWER_FOOT();   /* Mitch up on the water tower (willy.md §14.4а) */
      if (on(F[0], F[1], 600)) actor(F[0], F[1] + 2, () => L.inked(() => rig('npc_mitch', sx(F[0]), sy(F[1]) - 540, 162, -1, { p: 0, run: 0, cyc: cycOf('npc_mitch', HCYC), lift: 0.04, lean: 0, aim: null,
        arm: Math.sin(GT * 2.2) > 0.6 ? -1.1 + 0.5 * Math.sin(GT * 9) : 0.08 * Math.sin(GT * 1.6), u: { tint: [1, 1, 1, 0] }, id: 'mitchtop' }), { r: 1.8, col: INK })); }
    if (FARM && ST.built && ST.built.ladder && SIM.WATER_TOWER && ASSETS.ladder) { const F = SIM.TOWER_FOOT(), A = ASSETS.ladder, h = 380, w = h * A.w / A.h;   /* the new ladder up the tower */
      if (on(F[0], F[1], 600)) Y.push([F[1] - 20, () => L.sprite('ladder', sx(F[0] + 70) - w / 2, sy(F[1] - 20) - h, { w, h })]); }
    if (FARM && ST.built && ST.built.pump && SIM.WATER_TOWER) { const F = SIM.TOWER_FOOT();   /* the pump runs: a trickle by the tower */
      if (on(F[0], F[1], 600)) Y.push([F[1] - 30, () => { const x = sx(F[0] - 110), y = sy(F[1] - 10); L.shadow(x, y + 6, 60, 16, 0.35); L.glow(x, y, 50, [0.5, 0.8, 1], 0.35 + 0.1 * Math.sin(GT * 5), 3);
        for (let j = 0; j < 3; j++) { const q = ((GT * 1.3 + j / 3) % 1); L.rrect(x - 4, y - 70 + 60 * q, 8, 14, 4, [0.6, 0.85, 1], [0.35, 0.6, 0.9], 0.8 * (1 - q)); } }]); }
    if (FARM && SIM.WATER_TOWER) for (const b of [].concat(ST.buildT || [])) if (b.id === 'ladder' || b.id === 'pump') { const F = SIM.TOWER_FOOT(), q = Math.max(0, Math.min(1, (GT - b.t0) / (b.dur || 3)));   /* ladder / pump at work */
      Y.push([F[1] + 60, () => { L.rrect(sx(F[0]) - 80, sy(F[1]) + 42, 160, 18, 9, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.8); L.rrect(sx(F[0]) - 77, sy(F[1]) + 45, 154 * q, 12, 6, b.id === 'pump' ? [0.55, 0.8, 1] : [1, 0.85, 0.4], b.id === 'pump' ? [0.35, 0.6, 0.9] : [0.9, 0.6, 0.2], 1); }]); }
    if (FARM) for (const n of ST.npc) actor(n.x, n.y, () => { const x = sx(n.x), y = sy(n.y) - (n.up || 0), run = Math.min(1, n.sp / 200);
      if (doctorSeated(n,ST)) return doctorDesk(sx(n.tx),sy(n.ty),GT,ST.healJob,!!n.at);
      if (atDesk(n,ST)) return macDesk(sx(n.tx),sy(n.ty),GT,ST.fixJob,n.at);
      L.shadow(x + 5, y + 1, 46, 14, 0.6); L.shadow(x + 2, y + 1, 28, 8, 0.6);
      L.inked(() => rig(n.rig, x, y, 162, n.face, { p: n.dist / cycOf(n.rig, HCYC), run, cyc: cycOf(n.rig, HCYC), lift: 0.04, lean: 0, aim: null, sq: turnSq(n, n.face, GT),
        arm: 0.08 * Math.sin(GT * 1.6 + n.i * 2) + (1 - run) * (n.k === 'doctor' ? -0.38 : 0.27) * Math.max(0, Math.sin(GT * 0.91 + n.i * 2)) ** 6,
        u: { tint: [1, 1, 1, 0] }, id: 'npc' + n.i }), { r: 1.8, col: INK });});
    /* survivors (willy.md §13j step 7): the one calling for help / following you on a raid; the rescued ones by the farm (drawing only) */
    const SVR = (role) => 's_' + role, SVH = 178;
    const survivor = (rg, x, y, face, dist, run, wave, id, work) => { if (!RIGS[rg]) return; L.shadow(x + 5, y + 1, 44, 13, 0.6); L.shadow(x + 2, y + 1, 26, 8, 0.6);
      L.inked(() => rig(rg, x, y, SVH, face, { p: dist / cycOf(rg, HCYC), run, cyc: cycOf(rg, HCYC), lift: 0.04, lean: work ? 0.06 * Math.max(0, Math.sin(GT * 4 + id)) : 0, aim: null,
        arm: wave ? -1.1 + 0.5 * Math.sin(GT * 9) : work ? -0.5 + 0.45 * Math.sin(GT * 4 + id) : 0.08 * Math.sin(GT * 1.6 + id), u: { tint: [1, 1, 1, 0] }, id: 'sv' + id }), { r: 1.8, col: INK }); };   /* work: hands busy (willy.md §14.3а) */
    { const RS = ST.resc; if (RS && RS.loc === ST.loc && on(RS.x, RS.y)) actor(RS.x, RS.y, () => survivor(SVR(RS.role), sx(RS.x), sy(RS.y), RS.face, RS.dist, RS.st === 'follow' && RS.mv ? 1 : 0, RS.st === 'wait' && GT - RS.callT < 1.6, 90)); }
    if (FARM) (ST.rescued || []).forEach((q, i) => { if (q.out) return; if (q.x != null) { const up = q.at === 'post' ? 205 : 0; if (on(q.x, q.y)) actor(q.x, q.y, () => survivor(SVR(q.role), sx(q.x), sy(q.y) - up, q.face || 1, q.dist || 0, q.sp > 1 ? 0.3 : 0, false, 100 + i, !!q.at && q.at !== 'post')); return; }   /* the defender stands up on the platform */   /* at work or home (willy.md §14.3а) */
      const x0 = 1350 + i * 115, y0 = 1250 + (i % 2) * 50, x = x0 + 14 * Math.sin(GT * 0.3 + i * 2.1);
      if (on(x0, y0)) actor(x, y0, () => survivor(SVR(q.role), sx(x), sy(y0), Math.cos(GT * 0.3 + i * 2.1) >= 0 ? 1 : -1, x * 3, 0.25, false, 100 + i)); });
    // Companion rendering only. Movement, interactions and saved state remain in the simulation.
    { const D = ST.dog; actor(D.x, D.y, () => { const x = sx(D.x), y = sy(D.y);
      L.shadow(x + 4, y + 1, 42, 12, 0.6); L.shadow(x + 2, y + 1, 26, 7, 0.55);
      const carryAt = drawDog(D,x,y,GT);
      if (D.m === 'carry') L.sprite('coin',carryAt[0]-12,carryAt[1]-12,{w:24,h:24}); }, D.lift || 0, 0, D.fl); }
    // hero: rig with planted feet; the gun arm aims at the target while FIRE is held, swings when it is not
    actor(ST.x, ST.y, () => {
      const sp = Math.hypot(ST.vx, ST.vy), run = Math.min(1, sp / 260), hx = sx(ST.x), hy = sy(ST.y);
      const down = ST.hp <= 0, dodge = (ST.ev || []).some((e) => e.k === 'miss' && GT >= e.t && GT - e.t < 0.45), hurt = !dodge && GT - ST.hurtT < 0.35;
      L.shadow(hx + 8, hy + 2, 49, 15, 0.53); L.shadow(hx + 1, hy + 1, 27, 8, 0.72);
      /* the arm (willy.md §13ab): blends into and out of every held pose; aim → recoil, the bat, the throw */
      const gun = ST.gear && ST.gear.weapon && ST.gear.weapon.kind !== 'pistol' && ASSETS['g_' + ST.gear.weapon.kind] ? 'g_' + ST.gear.weapon.kind : 'pistol';
      const heavy = ST.wpn === 'sg' || gun === 'g_rifle' || gun === 'g_flamer', since = GT - ST.shotT, fx = ST.faceX;
      const kick = Math.max(0, 1 - since / (heavy ? 0.16 : 0.09));
      let ra = null, aimW = 0, lean = down ? 0 : ST.vx * 0.00035 * fx, crouch = 0;
      if (ST.wpn !== 'bat' && (ST.firing || since < 0.55)) { ra = ST.aim; aimW = ST.firing || since < 0.4 ? 1 : 1 - sstep((since - 0.4) / 0.15); lean -= kick * (heavy ? 0.12 : 0.05); }
      /* bat (willy.md §13ab): with the bat in hand and a zombie close, Willy already holds it up and back (the anticipation, so the
         blow can start at once); the swing accelerates into the contact, follows through low in front, then comes back up.
         Every phase keeps the hand's speed continuous: the pop check holds it to < 6 % of the height per frame² */
      const bt = GT - ST.swingT, sw = bt >= 0 && bt < 0.55, batIn = ST.wpn === 'bat';
      let rdy = 0, rBase = 0; if (batIn && !down) { let dn = 1e9, zq = null; for (const q of ST.z) if (q.deadT < 0 && q.m !== 'under') { const d = Math.hypot(q.x - ST.x, (q.y - ST.y) * 1.15); if (d < dn) { dn = d; zq = q; } }
        rdy = 1 - sstep((dn - 140) / 160); if (zq) { const a0 = Math.atan2(zq.y - ST.y, zq.x - ST.x); rBase = Math.atan2(Math.sin(a0) * 0.6, Math.abs(Math.cos(a0))); } }
      const batA = (base, off) => fx > 0 ? base + off : Math.PI - base - off;
      if (sw) { const b1 = Math.atan2(Math.sin(ST.swAim) * 0.6, Math.abs(Math.cos(ST.swAim))), base = batIn && rdy > 0 ? rBase + (b1 - rBase) * sstep(bt / 0.06) : b1, v0 = 2 * 1.8 / 0.12, D = 2 * 1.8 / v0;   /* contact at +0.1, the follow-through brakes over 1.8 rad to +1.9 (low in front) */
        let off; if (bt < 0.12) off = -1.7 + 1.8 * (bt / 0.12) ** 2; else if (bt < 0.12 + D) { const q = bt - 0.12; off = 0.1 + v0 * q - 0.5 * v0 / D * q * q; }
        else off = 1.9 - (batIn ? 3.6 : 0) * sstep((bt - 0.24) / 0.31);
        const bA = batA(base, off), ret = sstep((bt - 0.24) / 0.31), inn = sstep(bt / 0.037);
        if (batIn) { ra = batA(base + (rBase - base) * ret, off); aimW = 1 + (rdy - 1) * ret; }   /* back up into the ready pose for whoever is nearest now */
        else if (ra !== null) { const w = bt < 0.12 ? inn : 1 - ret; ra = lerpA(ra, bA, w); aimW = aimW + (1 - aimW) * w; }   /* firing with the gun: from the aim and back to it */
        else { ra = bA; aimW = inn * (1 - ret); }
        lean += -0.08 + 0.3 * sstep(bt / 0.12) - (0.22 + (batIn ? 0.08 * rdy : 0)) * ret; }
      else if (rdy > 0) { ra = batA(rBase, -1.7); aimW = rdy; lean -= 0.08 * rdy; }
      /* the throw: an underhand toss, the arm swings forward and up from where it hangs, holds, comes back */
      const tt2 = GT - (ST.thrT || -9), thr = tt2 >= 0 && tt2 < 0.5 ? sstep(tt2 / 0.15) * (1 - sstep((tt2 - 0.25) / 0.25)) : 0;
      if (thr > 0) { aimW *= 1 - sstep(tt2 / 0.06) * (1 - sstep((tt2 - 0.25) / 0.25)); lean += 0.12 * thr; }
      /* hit: a damped flinch back, the free arm jerks, the knees give; a dodge: a quick lean away with a dip, no red */
      const fl = down ? 0 : flinch(GT - ST.hurtT);
      if (dodge) { lean -= 0.3 * fl; crouch += 0.08 * Math.max(0, fl); } else { lean -= 0.2 * fl; crouch += 0.05 * Math.max(0, fl); }
      /* death: the knees buckle, then a fall with gravity and one bounce on the ground */
      const dt0 = GT - ST.downT, fall = down ? -fx * fallA(dt0 - 0.06, 1.4, 0.42) : 0; if (down) { crouch += 0.18 * sstep(dt0 / 0.12); ra = null; aimW = 0; }
      /* the 8-direction paper doll (willy.md §13uh) faces where Willy aims while shooting, else where he walks; ?rig=old draws the old side-view rig */
      const ho = { p: ST.dist / HCYC, run, cyc: HCYC, lift: 0.045, lean, crouch, fall, idle: down ? 0 : 1, sq: turnSq(ST, fx, GT),
        aim: ra, aimW, kick, arm: down ? 0.4 * sstep((dt0 - 0.4) / 0.3) : 0.5 * Math.max(0, fl) - 2.0 * thr, gun: sw || ST.wpn === 'bat' ? 'bat' : ST.wpn === 'sg' ? 'shotgun' : gun,
        u: { tint: hurt ? [1, 0.3, 0.3, 0.6 * (1 - (GT - ST.hurtT) / 0.35)] : [1, 1, 1, 0] }, id: 'hero' };
      if (window.RIG8 && !OLDRIG) { ho.sq = 1; ho.mv = [ST.vx, ST.vy]; const hA = down ? null : sw ? ST.swAim : ST.wpn !== 'bat' && ra !== null ? ST.aim : rdy > 0.3 ? batA(rBase, 0) : null;   /* with the bat: turn to the nearest zombie before the swing */   /* the target's direction, not the swing's arc */
        ho.hd = hA !== null && hA !== undefined ? [Math.cos(hA), Math.sin(hA)] : [0, 0]; ho.sec = ST.look8;
        ho.turn = willyTurn(ST, sector8(ho.hd, ho.sec), GT);
        ho.sq = 1 - .055 * Math.abs(ho.turn);
        ho.gear = ST.gear; drawWilly('hero', hx, hy, 150, ho); S.heroAt = [hx, hy]; }
      else L.inked(() => rig('willy_anchor', hx, hy, 142, fx, ho), { r: 1.8, col: INK });
    }, ST.lift || 0, 1);
    if (V.HOUSES && window.HOUSE) HOUSE.band(V, ST, { L, G, sx, sy, cx, cy, W, H, Y, GT });   // house walls, doors, furniture, roofs (willy.md §13ya)
    Y.sort((a, b) => a[0] - b[0]).forEach(([, d]) => d());
    for (const p of ST.pools || []) { const TT = SIM.THR.T[p.k], a = GT - p.t0; if (a < 0 || a > TT.life || !on(p.x, p.y)) continue;   /* flames over a Molotov pool, bubbles over acid (willy.md §13y) */
      const R = TT.r * Math.min(1, a / 0.25), fade = Math.min(1, (TT.life - a) / 0.8), x = sx(p.x), y = sy(p.y);
      if (p.k === 'molotov') for (let j = 0; j < 22; j++) { const ph = (GT * 2.2 + j / 22 + rnd(p.t0, j)) % 1, an = rnd(p.t0 * 3, j) * 6.283, dd = R * 0.85 * Math.sqrt(rnd(p.t0 * 5, j)), fx = x + Math.cos(an) * dd + 6 * Math.sin(GT * 7 + j), fy = y + Math.sin(an) * dd / 1.15 - ph * 120;   /* tongues of fire, smoke on top */
        if (ph < 0.65) { const k = ph / 0.65; L.glow(fx, fy, 64, [1, 0.5, 0.12], 0.4 * (1 - k) * fade, 2.2); L.puff(fx, fy, (40 - 16 * k) * (0.6 + 0.4 * fade), [1, 0.85 - 0.45 * k, 0.3 - 0.2 * k], 1 - k * 0.6, p.t0 * 9 + j); L.puff(fx, fy + 6, (18 - 8 * k), [1, 0.97, 0.6], (0.9 - k) * fade, p.t0 * 7 + j); }
        else { const k = (ph - 0.65) / 0.35; L.puff(fx, fy - 10, 30 + 26 * k, [0.3, 0.26, 0.24], 0.5 * (1 - k) * fade, p.t0 * 9 + j); } }
      else for (let j = 0; j < 8; j++) { const ph = (GT * 1.2 + j / 8 + rnd(p.t0, j)) % 1, an = rnd(p.t0 * 3, j) * 6.283, dd = R * 0.8 * Math.sqrt(rnd(p.t0 * 7, j)), fx = x + Math.cos(an) * dd, fy = y + Math.sin(an) * dd / 1.15 - ph * 40;
        L.puff(fx, fy, 10 + 14 * ph, [0.65, 1, 0.35], 0.75 * (1 - ph) * fade, p.t0 * 11 + j); if (ph > 0.85) L.ring(fx, fy, 16, 8, [0.85, 1, 0.6], 0.6 * fade, 0.15); } }
    for (const c of ST.clouds || []) { const C = SIM.ztOf({ t: 'fatty' }).cloud, a = GT - c.t0; if (!C || a > C.life || !on(c.x, c.y)) continue;   /* the fatty's cloud (willy.md §6) */
      const R = C.r * Math.min(1, a / C.grow), al = Math.min(1, (C.life - a) / 0.6);
      for (let j = 0; j < 9; j++) { const an = j / 9 * 6.283 + a * 0.6, d = R * (0.35 + 0.45 * rnd(c.t0, j));
        L.puff(sx(c.x) + Math.cos(an) * d, sy(c.y) - 30 + Math.sin(an) * d * 0.55, R * 0.45, [0.5, 0.85, 0.25], 0.32 * al, c.t0 + j); } }
    // the "go here" arrow after the farm is cleared (willy.md §13l): bobs over the target, or sits on the screen edge pointing at it
    { const g = SIM.goal ? SIM.goal(ST) : null;
      if (g && !ST.menu) { const bar = (cx2, cy2, len, th, col, rot, al) => L.solid(cx2 - len / 2, cy2 - th / 2, len, th, col, rot, len / 2, th / 2, al);
        const arrow = (x, y, rot, al) => { const dx = Math.cos(rot), dy = Math.sin(rot);   /* tip at (x, y), pointing along rot */
          for (const [col, k] of [[[0.23, 0.13, 0.07], 1.35], [[1, 0.86, 0.3], 1]]) { const th = 20 * k;
            bar(x - dx * 52, y - dy * 52, 70 + (k - 1) * 30, th, col, rot, al);
            for (const sg of [-1, 1]) { const r2 = rot + Math.PI + sg * 0.75; bar(x + Math.cos(r2) * 22, y + Math.sin(r2) * 22, 52 + (k - 1) * 30, th, col, r2, al); } } };
        const gx = sx(g.x), gy = sy(g.y) - (g.k === 'npc' ? 230 : g.k === 'truck' ? 200 : 170), M2 = 110, bob = 14 * Math.sin(t * 5);
        const ty = sy(g.y);
        if (gx > M2 && gx < W - M2 && ty > 280 && ty < H - 60) { const ay = Math.max(250, gy); L.glow(gx, ay - 40 + bob, 70, [1, 0.85, 0.3], 0.35, 3); arrow(gx, ay + bob, Math.PI / 2, 1); }
        else { const hx = W / 2, hy = H / 2, ang = Math.atan2(sy(g.y) - hy, sx(g.x) - hx), c = Math.cos(ang), s2 = Math.sin(ang);
          const k = Math.min((W / 2 - M2) / Math.max(1e-3, Math.abs(c)), (H / 2 - M2 - 60) / Math.max(1e-3, Math.abs(s2)));
          const ex = Math.max(M2, Math.min(W - M2, hx + c * k + c * bob * 0.6)), ey = Math.max(310, Math.min(H - 140, hy + s2 * k + 30 + s2 * bob * 0.6));   /* under the HUD and the speech bubbles */
          L.glow(ex, ey, 70, [1, 0.85, 0.3], 0.3, 3); arrow(ex, ey, ang, 0.95); } } }

    if (FARM && SIM.unhappy) for (const n of ST.npc) { if (!SIM.unhappy(ST, n.k)) continue; const x = sx(n.x), y = sy(n.y), cx = x + 6, cy = y - 186 + 4 * Math.sin(GT * 2 + n.i), c0 = [0.52, 0.5, 0.58], c1 = [0.3, 0.28, 0.36];   /* unhappy: a little storm cloud (willy.md §14.2а) */
      for (const [ox, oy, r] of [[-20, 4, 16], [0, -6, 21], [20, 4, 16], [0, 8, 15]]) L.rrect(cx + ox - r, cy + oy - r, 2 * r, 2 * r, r, c0, c1, 0.92);
      for (let j = 0; j < 3; j++) { const k = (GT * 1.3 + j / 3) % 1; L.rrect(cx - 14 + j * 14 - 2, cy + 22 + k * 26, 4, 10, 2, [0.55, 0.7, 0.95], [0.4, 0.55, 0.85], 0.8 * (1 - k)); } }
    // speech bubbles over the survivors: pop in, hold ~4.5 s, fade
    const lastL = ST.lines.reduce((m, l) => (!m || l.t > m.t) && GT >= l.t ? l : m, null);   /* one bubble at a time: the newest line */
    for (const l of lastL && FARM ? [lastL] : []) { const n = ST.npc[l.who], a = GT - l.t; if (!n || a < 0 || a > 5) continue;
      const str = T(l.key), sz = 30, tw = L.labelW('say' + l.who, str, { size: sz }), al = Math.min(1, a / 0.15) * Math.min(1, (5 - a) / 0.4), pop = 1 + 0.15 * Math.max(0, 1 - a / 0.15);
      const bx = Math.max(20 + tw / 2 + 24, Math.min(W - 20 - tw / 2 - 24, sx(n.x))); let by = Math.max(205, sy(n.y) - 230 - (n.up || 0));
      const card = ST.ctx && !ST.mapOpen && !ST.travel && /^(upgrade|build|locked)$/.test(ST.ctx.k);   /* the BASE LEVEL / plot card sits at H/2 − 120…−70: the bubble steps above it (willy.md §13ac) */
      if (card && by > H / 2 - 220 && by < H / 2 - 20 && Math.abs(bx - W / 2) < tw / 2 + 360) by = Math.max(205, H / 2 - 220);
      L.rrect(bx - tw / 2 - 24 * pop, by - 30 * pop, tw + 48 * pop, 60 * pop, 26, [1, 0.97, 0.88], [0.93, 0.86, 0.7], 0.95 * al);
      if (by === sy(n.y) - 230) L.rrect(sx(n.x) - 10, by + 26, 20, 20, 4, [0.93, 0.86, 0.7], [0.93, 0.86, 0.7], 0.95 * al);
      L.label('say' + l.who, str, bx, by, { size: sz, al: 0.5, a: al, col: '#3a2418', out: '#fff4d8' }); }

    /* ===== the raid clock: dusk, then night (willy.md §13j 6b) ===== */
    const FNF = SIM.farmNightF && !S.bake ? SIM.farmNightF(ST) : 0, NF = S.bake ? 0 : Math.max(SIM.nightF ? SIM.nightF(ST, GT) : 0, FNF);   // baking the map pictures: always day   /* the farm's own evening and night too (willy.md §13s) */
    if (NF > 0) { const dark = NF * NF * (3 - 2 * NF), warm = Math.min(1, NF * 2.2) * (1 - dark);
      if (warm > 0) L.rrect(0, 0, W, H, 0, [0.98, 0.52, 0.2], [0.85, 0.35, 0.18], 0.17 * warm);   // the dusk: warm, low light
      if (dark > 0) { const hx = sx(ST.x), hy = sy(ST.y) - (ST.lift || 0), mv = Math.hypot(ST.vx || 0, ST.vy || 0) > 60;   // the torch is in his hand, upstairs too
        const a = ST.firing || GT - ST.shotT < 0.4 ? ST.aim : mv ? Math.atan2(ST.vy, ST.vx) : (ST.faceX > 0 ? 0 : Math.PI);   // aim, else where he walks, else where he faces
        let blen = BEAM.len; if (V.HOUSES && window.HOUSE) { const c = Math.cos(a), s = Math.sin(a), f = ST.fl || 1;   // the beam stops at a house wall (§13ya)
          for (let d = 24; d <= BEAM.len; d += 24) if (HOUSE.blocked(V, ST.x + c * (d - 24), ST.y + s * (d - 24), ST.x + c * d, ST.y + s * d, f)) { blen = d + 40; break; } }
        // indoors the lamps are on: only the house he is in is lit (its floor and walls), the street stays dark
        S.lampF = (S.lampF ?? 0) + ((HME ? 1 : 0) - (S.lampF ?? 0)) * 0.06; if (HME) S.lampH = HME.h;
        const LH = S.lampF > 0.01 && V.HOUSES[S.lampH], rq = [0, 0, 0, 0, 0, 0, 0, 0];
        if (LH) { const lo = 0.5 - HOUSE.TW / 2, z = ((ST.fl || 1) - 1) * HOUSE.FH; [[lo, lo], [LH.NI - lo, lo], [LH.NI - lo, LH.NJ - lo], [lo, LH.NJ - lo]].forEach(([p, q], k) => { const [x, y] = LH.W(p, q); rq[k * 2] = sx(x); rq[k * 2 + 1] = sy(y) - z; }); }
        G.full(L.P.night, { u_hero: [hx, hy - 30], u_dir: [Math.cos(a), Math.sin(a)], u_len: BEAM.len, u_cut: blen, u_tan: FARM ? Math.tan(0.5) : BEAM.tan, u_w0: FARM ? 34 : BEAM.w0, u_dark: 0.72 * dark, u_pool: BEAM.pool, u_rq0: rq.slice(0, 4), u_rq1: rq.slice(4), u_rh: LH ? 200 : 0, u_room: LH ? S.lampF : 0, u_mask: LH && HME ? 1 : 0,
          u_col: [0.025, 0.04, 0.11], u_warm: [1, 0.86, 0.6] });   // the night veil with the flashlight beam cut out (NIGHTFS)
        V.DECOR.forEach(([n, x, y, k, f], i) => { if (n !== 'lamp_post' || !on(x, y, 400) || i % 3 === 2) return;   // street lamps: some still work, dimly
          const lh = ASSETS.lamp_post.h * k, lw = ASSETS.lamp_post.w * k, gx = sx(x) + (f ? 1 : -1) * 0.077 * lw, gy = sy(y) - lh * 0.71, fl = 0.85 + 0.15 * Math.sin(GT * 11 + i * 3.1) * (i % 5 === 1 ? 1 : 0.15);   /* on the lantern glass (willy.md §13aa) */
          L.glow(gx, gy, 46, [1, 0.9, 0.6], 0.95 * dark * fl, 2); L.glow(gx, gy, 110, [1, 0.8, 0.45], 0.35 * dark * fl, 2.4); L.glow(gx, sy(y) - 10, 230, [1, 0.78, 0.45], 0.42 * dark * fl, 2.2); });
        if (FNF > 0) for (const g of BG || []) { if (!on(g.door[0], g.door[1], 500)) continue;   // Home at night: warm light from the doors and windows
          const fl = 0.92 + 0.08 * Math.sin(GT * 2.3 + g.door[0]);
          L.glow(sx(g.door[0]), sy(g.door[1]) - 60, 210, [1, 0.75, 0.4], 0.5 * dark * fl, 2.2); L.glow(sx(g.F[0]), sy(g.F[1]) - 150, 150, [1, 0.8, 0.45], 0.3 * dark * fl, 2.4); }
        for (const z of ST.z) { if (z.deadT >= 0 || z.m === 'under' || !on(z.x, z.y)) continue; const lk = (SIM.ztOf(z).look || 1), st = z.t === 'stalker';   // glowing eyes
          const ex = sx(z.x) + z.face * 7 * lk, ey = sy(z.y) - (z.t === 'crawler' ? 40 : 118 * lk), col = st ? [0.6, 1, 0.4] : [1, 0.32, 0.14], am = (st ? 1 : 0.85) * dark * (ZVIS.has(z) ? ZVIS.get(z) : 1);   // only the eyes the light finds (willy.md §13z)
          L.glow(ex - 6, ey, st ? 16 : 11, col, am, 2); L.glow(ex + 6, ey, st ? 16 : 11, col, am, 2); } } }
    // ===== bullets and event FX =====
    for (const b of ST.b) { const x = sx(b.x), y = sy(b.y), a = Math.atan2(b.vy, b.vx);
      if (b.bolt) { L.solid(x - Math.cos(a) * 40, y - Math.sin(a) * 40, 56, 4, [0.55, 0.4, 0.25], a, 0, 2); L.solid(x + Math.cos(a) * 10, y + Math.sin(a) * 10, 12, 8, [0.8, 0.82, 0.85], a, 0, 4); continue; }   // a crossbow bolt
      L.solid(x - Math.cos(a) * 46, y - Math.sin(a) * 46, 52, 5, [1, 0.88, 0.5], a, 0, 2.5); L.glow(x, y, 22, [1, 0.8, 0.4], 0.5, 3); }
    /* popups over the hero never sit on each other (willy.md §13j playtest fixes): each live one moves up by one line per newer
       popup near it; while the hero is down only the big «bitten» line shows */
    const POPK = { beltfull: 1.4, thrsel: 0.9, overheat: 1.2, pocketfull: 1.4, chestfull: 1.4, scrapped: 1.6, bagfull: 1.4, jam: 0.9, xp: 0.9, need: 1.2, hurt: 0.8, crafted: 1.4, wupped: 1.4, medupped: 1.4, bought: 1.4, bagup: 1.4, dropped: 1.4, crit: 0.9, miss: 0.7 }, POPDY = new Map();
    { const live = ST.ev.filter((e) => POPK[e.k] && GT - e.t >= 0 && GT - e.t < POPK[e.k]).sort((p, q) => q.t - p.t), placed = [];   // newest keeps its spot
      for (const e of live) { const x = e.x + (e.k === 'xp' ? 60 : 0), y0 = e.y; let y = y0;
        for (let k = 0; k < 8; k++) { const hit = placed.find((p) => Math.abs(p[0] - x) < 220 && Math.abs(p[1] - y) < 46); if (!hit) break; y = hit[1] - 48; }
        if (sy(y) < 250) y += 250 - sy(y);   // never up under the HUD's top band (the clock, the task; willy.md §13aa)
        placed.push([x, y]); POPDY.set(e, y - y0); } }
    for (const e of ST.ev) { const a = GT - e.t; if (a < 0) continue; if (POPK[e.k] && ST.hp <= 0) continue; const ex = sx(e.x), ey = sy(e.y) + (POPDY.get(e) || 0);
      if (e.k === 'step' && a < 0.4) { const q = a / 0.4; L.puff(ex, ey - 4 - 10 * q, 6 + 9 * q, DUST, 0.35 * (1 - q), e.t * 10); }
      if (e.k === 'flame' && a < 0.35) { const q = a / 0.35, F = SIM.GEAR.FLAMER;   /* the flamethrower's tongue of fire (willy.md §13x) */
        for (let j = 0; j < 5; j++) { const r = rnd(e.t * 13, j), d = (0.15 + 0.85 * q) * F.range * (0.55 + 0.45 * r), sp = (r - 0.5) * 2 * F.flame.cone * 0.8;
          const px = ex + Math.cos(e.a + sp) * d, py = ey + Math.sin(e.a + sp) * d * 0.6, s2 = 16 + 46 * q;
          L.glow(px, py, s2 * 1.8, [1, 0.55, 0.15], 0.45 * (1 - q), 2.2); L.puff(px, py, s2, q < 0.4 ? [1, 0.85, 0.35] : [0.95, 0.4, 0.12], 0.8 * (1 - q), e.t * 31 + j); } }
      if (e.k === 'overheat' && a < 1.2) L.label('ohot', T('overheat'), ex, ey - 40 * a, { size: 38, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.2)), col: '#ff8a4a' });
      if (e.k === 'zshot' && a < 0.09) { L.glow(ex, ey, 70, [1, 0.6, 0.3], 0.9 * (1 - a / 0.09), 3); L.star(ex, ey, 34, [1, 0.9, 0.6], 1 - a / 0.09); }   // the shooter fires
      if (e.k === 'shot' && a < 0.07) { L.glow(ex, ey, 60, [1, 0.85, 0.45], 0.9 * (1 - a / 0.07), 3); L.star(ex, ey, 30, [1, 0.95, 0.7], 1 - a / 0.07); }
      if (e.k === 'hit' && a < 0.3) { const q = a / 0.3; for (let j = 0; j < 5; j++) { const s = rnd(e.t * 7, j), an = Math.atan2(e.dy, e.dx) + (s - 0.5) * 1.6, d = 20 + 70 * q * (0.5 + s);
        L.puff(ex + Math.cos(an) * d, ey + Math.sin(an) * d * 0.7 + 60 * q * q, 7 * (1 - q) + 3, BL, 0.9 * (1 - q), e.t + j); } }
      if (e.k === 'noise' && a < 0.9) { const q = a / 0.9, r = e.r * (0.15 + 0.85 * Math.sqrt(q));   // the noise spreads: a faint ring on the ground, who you just called
        L.ring(ex, ey, r, r / 1.15, [1, 0.95, 0.85], 0.2 * (1 - q), 0.02); }
      if (e.k === 'rise' && a < 0.5) { const q = a / 0.5; L.ring(ex, ey, 30 + 70 * q, 14 + 24 * q, DUST, 0.6 * (1 - q), 0.15); }
      if (e.k === 'spit' && a < 0.25) { const q = a / 0.25; L.puff(ex + e.f * 20, ey - 30, 20 + 20 * q, [0.55, 0.95, 0.3], 0.7 * (1 - q), e.t); }
      if (e.k === 'splat' && a < 0.6) { const q = a / 0.6; for (let j = 0; j < 6; j++) { const an = j * 1.047 + e.t, d = 10 + 50 * q;
        L.puff(ex + Math.cos(an) * d, ey - 10 + Math.sin(an) * d * 0.5, 14 * (1 - q) + 5, e.kind === 'brick' ? [0.62, 0.42, 0.32] : e.kind === 'goo' ? [0.95, 0.4, 0.8] : [0.45, 0.85, 0.2], 0.8 * (1 - q), e.t + j); } }
      /* mini-bosses (willy.md §13j 6d): the can's blast, the hit landing, the roar when it notices you */
      if (e.k === 'bboom' && a < 0.8) { const q = a / 0.8;
        L.glow(ex, ey - 30, e.r * 1.5 * (1 - q * 0.5), [1, 0.6, 0.2], 1.1 * (1 - q), 2.5);
        for (let j = 0; j < 10; j++) { const s2 = rnd(e.t, j), an = j / 10 * 6.283, d = 30 + e.r * Math.sqrt(q) * (0.6 + 0.4 * s2);
          L.puff(ex + Math.cos(an) * d, ey - 30 + Math.sin(an) * d * 0.6 - 60 * q, (34 + 30 * s2) * (0.5 + q), q < 0.25 ? [1, 0.75, 0.3] : [0.25, 0.22, 0.2], 0.8 * (1 - q), e.t + j); }
        L.ring(ex, ey, 40 + e.r * q, (40 + e.r * q) / 1.15, [1, 0.9, 0.6], 0.8 * (1 - q), 0.08); }
      if (e.k === 'bstrike' && a < 0.45) { const q = a / 0.45;
        if (e.at === 'circle') { const cx = sx(e.cx), cy = sy(e.cy); L.ring(cx, cy, e.r * (0.6 + 0.5 * q), e.r * (0.6 + 0.5 * q) / 1.15, [1, 0.95, 0.8], 0.8 * (1 - q), 0.1);
          for (let j = 0; j < 8; j++) { const an = j / 8 * 6.283 + e.t; L.puff(cx + Math.cos(an) * e.r * 0.8, cy + Math.sin(an) * e.r * 0.7 - 20 * q, 22 + 26 * q, DUST, 0.7 * (1 - q), e.t + j); } }
        if (e.at === 'swipe') for (let j = 0; j < 6; j++) { const d = e.len * (j + 1) / 6; L.puff(ex + Math.cos(e.a) * d, ey + Math.sin(e.a) * d - 40 - 30 * q, 16 + 18 * q, [1, 0.95, 0.85], 0.6 * (1 - q), e.t + j); }
        if (e.at === 'charge') for (let j = 0; j < 4; j++) L.puff(ex - Math.cos(e.a) * 30 * j, ey - 10, 30 + 30 * q, DUST, 0.6 * (1 - q), e.t + j); }
      if ((e.k === 'help' || e.k === 'joined') && a < 1.8 && ST.resc && ST.resc.loc === ST.loc) { const RS = ST.resc, str = T(e.k === 'help' ? 'help' : 'joined'), sz = e.k === 'help' ? 40 : 28;   /* a speech bubble over the survivor */
        const bx = sx(RS.x), by = sy(RS.y) - SVH - 40 - 8 * Math.min(1, a / 0.2), bw = L.labelW('svb' + e.k, str, { size: sz }) + 36, al = Math.min(1, a / 0.15) * Math.min(1, (1.8 - a) / 0.3);
        L.rrect(bx - bw / 2, by - sz * 0.8, bw, sz * 1.6, sz * 0.6, [1, 0.98, 0.9], [0.92, 0.86, 0.7], 0.95 * al); L.label('svb' + e.k, str, bx, by, { size: sz, al: 0.5, a: al, col: e.k === 'help' ? '#c0301a' : '#3a2418', out: '#fff4d8' }); }
      if (e.k === 'bossup' && a < 0.6) { const q = a / 0.6; L.ring(ex, ey, 30 + 90 * q, 20 + 60 * q, [1, 0.3, 0.2], 0.8 * (1 - q), 0.1); L.star(ex, ey, 60 * (1 - q * 0.5), [1, 0.5, 0.35], 1 - q); }
      if (e.k === 'cloud' && a < 0.4) { const q = a / 0.4; L.ring(ex, ey - 30, 40 + 160 * q, 24 + 80 * q, [0.6, 1, 0.35], 0.7 * (1 - q), 0.12); }
      if (e.k === 'zdie' && a < 0.5) { const q = a / 0.5; L.ring(ex, ey - 30, 30 + 70 * q, 16 + 30 * q, [1, 0.95, 0.8], 0.6 * (1 - q)); }
      if (e.k === 'tboom' && a < 1.1) { const q = a / 1.1, R = e.r, big = e.tk === 'dynamite' ? 1.35 : 1;   /* a grenade / dynamite (willy.md §13y) */
        if (a < 0.08) L.glow(ex, ey - 40, R * 1.3, [1, 0.95, 0.8], 1.1 * (1 - a / 0.08), 2.5);
        L.glow(ex, ey - 40, R * 0.9 * (1 - q * 0.5), [1, 0.55, 0.15], 0.9 * (1 - q), 2.8);
        for (let j = 0; j < 16; j++) { const s2 = rnd(e.t, j), an = j / 16 * 6.283, dd = 40 + R * 0.85 * Math.sqrt(q) * (0.6 + 0.4 * s2);
          L.puff(ex + Math.cos(an) * dd, ey - 40 + Math.sin(an) * dd * 0.6 - 90 * big * q, (44 + 44 * s2) * big * (0.5 + q), q < 0.22 ? [1, 0.78, 0.32] : [0.24, 0.21, 0.19], 0.85 * (1 - q), e.t + j); }
        for (let j = 0; j < 10; j++) { const s2 = rnd(e.t * 3, j), an = s2 * 6.283, dd = R * 1.1 * q * (0.5 + 0.5 * rnd(e.t * 5, j));   /* flying debris */
          L.solid(ex + Math.cos(an) * dd, ey - 40 + Math.sin(an) * dd * 0.6 - 160 * q * (1 - q) * 4 * s2, 10, 6, [0.2, 0.15, 0.12], an + q * 9, 5, 3, 1 - q); }
        L.ring(ex, ey, 60 + R * 1.1 * q, (60 + R * 1.1 * q) / 2.2, [1, 0.9, 0.6], 0.9 * (1 - q), 0.08); }
      if (e.k === 'shatter' && a < 0.6) { const q = a / 0.6, gc = e.tk === 'acid' ? [0.65, 1, 0.35] : [1, 0.65, 0.2];   /* glass breaks: shards and a splash */
        L.glow(ex, ey - 20, e.r * (0.6 + 0.6 * q), gc, 0.9 * (1 - q), 2.4);
        for (let j = 0; j < 10; j++) { const an = j / 10 * 6.283 + e.t, dd = 20 + e.r * 0.8 * Math.sqrt(q); L.puff(ex + Math.cos(an) * dd, ey - 20 + Math.sin(an) * dd * 0.55 - 50 * q, 16 + 20 * q, gc, 0.8 * (1 - q), e.t + j);
          L.solid(ex + Math.cos(an) * dd * 0.7, ey - 30 + Math.sin(an) * dd * 0.4 - 70 * q * (1 - q) * 4, 8, 4, [0.85, 0.95, 1], an, 4, 2, 0.9 * (1 - q)); } }
      if (e.k === 'tland' && a < 0.3) { const q = a / 0.3; L.puff(ex, ey - 6, 14 + 20 * q, DUST, 0.5 * (1 - q), e.t); }
      if (e.k === 'beltfull' && a < 1.4) { const q = a / 1.4; L.label('bfull', T('belt_full'), ex, ey - 50 * q, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ff8a6a' }); }
      if (e.k === 'thrsel' && a < 0.9) { const q = a / 0.9; L.label('tsel', T('th_' + e.tk), ex, ey - 40 * q, { size: 36, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffe27a' }); }
      if (e.k === 'collect' && e.item === 'thr' && e.tk && a < 1.2) { const q = a / 1.2; L.label('tget', '+1 ' + T('th_' + e.tk), ex, ey - 90 - 50 * q, { size: 36, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffcf6a', out: '#1a1008' }); }
      if (e.k === 'boom' && a < 0.9) { const q = a / 0.9;
        L.glow(ex, ey - 40, 260 * (1 - q * 0.5), [1, 0.6, 0.2], 1.2 * (1 - q), 2.5);
        for (let j = 0; j < 12; j++) { const s = rnd(e.t, j), an = j / 12 * 6.283, d = 40 + 180 * Math.sqrt(q) * (0.6 + 0.4 * s);
          L.puff(ex + Math.cos(an) * d, ey - 40 + Math.sin(an) * d * 0.6 - 80 * q, (40 + 40 * s) * (0.5 + q), q < 0.25 ? [1, 0.75, 0.3] : [0.25, 0.22, 0.2], 0.8 * (1 - q), e.t + j); }
        L.ring(ex, ey, 60 + 240 * q, 30 + 110 * q, [1, 0.9, 0.6], 0.8 * (1 - q), 0.08); }
      if (e.k === 'collect' && e.item && SIM.MATS.includes(e.item) && a < 0.6) { const q = a / 0.6, b = SIM.controlsFor(ST).bag, x0 = ex, y0 = ey - 30, k = q * q;   /* the material flies into the backpack */
        const A = ASSETS[MATTX[e.item]], ih = 46 * (1 - 0.4 * q), iw = ih * A.w / A.h, fx = x0 + (b.x - x0) * k, fy = y0 + (b.y - y0) * k - 160 * Math.sin(Math.PI * q);
        L.sprite(MATTX[e.item], fx - iw / 2, fy - ih / 2, { w: iw, h: ih, u: { alpha: 1 - Math.max(0, q - 0.85) / 0.15 } }); }
      if (e.k === 'collect' && e.item && SIM.MATS.includes(e.item) && a < 1.1) { const q = a / 1.1; const row = ST.ev.filter((o, oi) => o.k === 'collect' && o.item && SIM.MATS.includes(o.item) && (o.t < e.t || (o.t === e.t && oi < ST.ev.indexOf(e))) && e.t - o.t < 1.1).length;   /* several pickups stack up */
        L.label('got' + row + (e.n || 1) + e.item, '+' + (e.n || 1) + ' ' + T('m_' + e.item), ex, ey - 40 - 70 * q - 42 * row, { size: 34, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#8dff8a' }); }
      if (e.k === 'bagfull' && a < 1.4) { const q = a / 1.4; L.label('bagfull', T('bag_full'), ex, ey - 50 * q, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ff8a6a' }); }
      if (e.k === 'dropped' && a < 1.2) { const q = a / 1.2; L.puff(ex, ey + 110, 40 + 30 * q, DUST, 0.5 * (1 - q), e.t);
        L.label('dr' + e.n + e.item, '-' + e.n + ' ' + T('m_' + e.item), ex, ey - 50 * q, { size: 34, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffd9a0' }); }
      if (e.k === 'collect' && e.gear && a < 1.8) { const q = a / 1.8, it = e.gear;   /* equipment picked up: its rarity and name (willy.md §13w) */
        L.label('gget', '+ ' + T('r_' + SIM.GEAR.RAR[it.rar].id) + ' ' + T('gk_' + it.kind), ex, ey - 110 - 50 * q, { size: 36, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: rgb(SIM.GEAR.RAR[it.rar].col), out: '#1a1008' }); }
      if ((e.k === 'pocketfull' || e.k === 'chestfull') && a < 1.4) { const q = a / 1.4; L.label('pfull', T(e.k === 'pocketfull' ? 'pocket_full' : 'chest_full'), ex, ey - 50 * q, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ff8a6a' }); }
      if (e.k === 'scrapped' && a < 1.6) { const q = a / 1.6; L.label('gscrap', Object.keys(e.m).map((k) => '+' + e.m[k] + ' ' + T('m_' + k)).join('  '), ex, ey - 50 * q, { size: 34, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#8dff8a' }); }
      if (e.k === 'collect' && a < 0.6) { const q = a / 0.6; for (let j = 0; j < 6; j++) { const an = j * 1.047 + e.t, d = 14 + 44 * (1 - (1 - q) ** 2); L.star(ex + Math.cos(an) * d, ey + Math.sin(an) * d, 10, [1, 0.9, 0.45], 1 - q); } }
      if (e.k === 'bark' && a < 0.5) L.ring(ex + 20, ey, 20 + 40 * a, 14 + 26 * a, [1, 1, 1], 0.6 * (1 - a / 0.5), 0.12);
      if ((e.k === 'heal' || e.k === 'eat') && a < 0.9) L.label('heal' + (Math.floor(e.t * 10) % 3), '+' + e.n, ex, ey - 70 * a, { size: 42, al: 0.5, a: 1 - a / 0.9, col: '#8dff8a' });
      if (e.k === 'bat' && a < 0.25) { const q = a / 0.25; L.star(ex, ey, 46 * (1 - q * 0.5), [1, 0.95, 0.8], 1 - q); L.ring(ex, ey, 20 + 50 * q, 14 + 30 * q, [1, 1, 1], 0.7 * (1 - q), 0.12); }
      if (e.k === 'jam' && a < 0.9) L.label('jam', T('jammed'), ex, ey - 40 * a, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - a / 0.9)), col: '#ffb14a' });
      if (e.k === 'empty' && a < 0.9) L.label('empty', T('no_shells'), ex, ey - 40 * a, { size: 38, al: 0.5, a: Math.min(1, 3 * (1 - a / 0.9)), col: '#ffb14a' });
      if (e.k === 'gift' && a < 1.4) L.label('gift', '+' + e.n + ' ' + T('shells'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#ffe27a' });
      if (e.k === 'docheal' && a < 0.6) L.label('dh' + (Math.floor(e.t * 10) % 2), '+', ex + 30 * Math.sin(e.t * 7), ey - 60 * a, { size: 46, al: 0.5, a: 1 - a / 0.6, col: '#8dff8a' });
      if (e.k === 'door' && a < 1.2) { const q = a / 1.2; for (let j = 0; j < 4; j++) L.puff(ex - 60 + 40 * j, ey - 10 * q, 30 + 40 * q, DUST, 0.5 * (1 - q), e.t + j); }
      if (e.k === 'shot' && e.sg && a < 0.12) { const q = a / 0.12; L.glow(ex, ey, 110, [1, 0.8, 0.4], 0.9 * (1 - q), 3); L.puff(ex + Math.cos(e.a) * 40 * q, ey + Math.sin(e.a) * 20 * q, 26 + 40 * q, [0.85, 0.82, 0.78], 0.5 * (1 - q), e.t); }
      if (e.k === 'stored' && a < 1.4) L.label('stored', '+' + e.n + ' ' + T('stored'), ex, ey - 50 * a, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#bfe9ff' });
      if (e.k === 'upgraded' && a < 1.4) { const q = a / 1.4; if (a < 1.2) for (let j = 0; j < 6; j++) L.puff(ex - 120 + 48 * j, ey + 100 - 30 * a, 40 + 50 * a / 1.2, DUST, 0.6 * (1 - a / 1.2), e.t + j); L.glow(ex, ey + 60, 220 * (0.5 + q), [1, 0.85, 0.4], 0.45 * (1 - q), 3);
        L.label('built', T('n_' + e.id) + ' ' + T('lv_s') + ' ' + e.lv + '!', ex, ey - 60 * q, { size: 50, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffe27a' }); }
      if (e.k === 'healed' && a < 1.3) L.label('healed', T('healed'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.3)), col: '#8dff8a' });
      if (e.k === 'medmade' && a < 1.4) L.label('medmade', '+' + e.n + ' ' + T('m_med'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#8dff8a' });
      if (e.k === 'onebuild' && a < 1.4) L.label('need', T('onebuild'), ex, ey - 40 * a, { size: 38, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#ffd27a' });
      if (e.k === 'drip' && a < 0.9) { const q = a / 0.9; L.rrect(ex - 4, ey + 60 * q * q - 4, 8, 10, 4, [0.75, 0.05, 0.05], [0.5, 0.02, 0.02], 0.9 * (1 - q)); }   // bleeding: drops fall off the hero
      if (e.k === 'bleed' && a < 1.4) L.label('bleedev', T('bleeding'), ex, ey - 40 * a, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#ff6a5a' });
      if (e.k === 'bagup' && a < 1.4) L.label('shopev', T('bag_lv', { n: e.lv }), ex, ey - 50 * a, { size: 42, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#9dff8a' });
      if ((e.k === 'crafted' || e.k === 'wupped' || e.k === 'medupped' || e.k === 'bought') && a < 1.4) L.label('shopev', e.k === 'wupped' ? T('w_' + e.item) + ' ' + T('lv_s') + ' ' + e.lv : e.k === 'medupped' ? T('medkit_n') + ' ' + T('lv_s') + ' ' + e.lv : '+1 ' + T(e.item === 'shotgun' ? 'w_sg' : e.item === 'bandage' ? 'bandage_n' : 'medkit_n'), ex, ey - 50 * a, { size: 42, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#9dff8a' });
      if (e.k === 'need' && a < 1.2) L.label('need', T('need'), ex, ey - 40 * a, { size: 38, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.2)), col: '#ff9a7a' });
      if (e.k === 'mint' && a < 1.2) L.label('need', T('mint'), ex, ey - 40 * a, { size: 38, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.2)), col: '#bfe9ff' });
      if (e.k === 'repaired' && a < 1.2) L.label('rep', T('repaired'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.2)), col: '#8dff8a' });
      if (e.k === 'built' && a < 1.2) { const q = a / 1.2; for (let j = 0; j < 6; j++) L.puff(ex - 120 + 48 * j, ey + 100 - 30 * q, 40 + 50 * q, DUST, 0.6 * (1 - q), e.t + j);
        L.label('built', T('built_' + e.id), ex, ey - 60 * q, { size: 54, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffe27a' }); }
      if (e.k === 'harvest' && a < 1.4) L.label('harv', '+' + e.n + ' ' + T('food_n'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#8dff8a' });
      if (e.k === 'crate' && a < 4 && ASSETS.crate_air) { const A = ASSETS.crate_air, w = 240, h = w * A.h / A.w, q = Math.min(1, a / 1), gx = sx(e.x + 90), gy = sy(e.y + 200);   /* a radio crate floats down (willy.md §14.6а) */
        const yy = gy - (1 - q * q) * 520, sw2 = Math.sin(a * 3) * 0.08 * (1 - q), al = Math.min(1, (4 - a) * 2);
        L.shadow(gx, gy, 60 * (0.4 + 0.6 * q), 16, 0.45 * q * al); if (q >= 1 && a < 1.5) for (let j = 0; j < 4; j++) L.puff(gx - 60 + 40 * j, gy - 6, 30 + 40 * (a - 1), DUST, 0.5 * (1.5 - a) * 2, e.t + j);
        L.sprite('crate_air', 0, 0, { m: M.of(M.t(gx, yy), M.r(sw2)), w, h, pivot: [w / 2, h * 0.95], u: { alpha: al } }); }
      if (e.k === 'made' && a < 1.6) { const q = a / 1.6, col = { food: '#8dff8a', water: '#8ad4ff', shells: '#ffe27a', scrap: '#e0c8a0', med: '#ff9a9a' }[e.it] || '#fff';   /* the output popping out of a building (willy.md §14.3а) */
        itemIcon(e.it, ex - 40, ey - 60 * q, 46 * Math.min(1, a * 6)); L.label('made' + e.it, '+' + e.n, ex + 14, ey - 60 * q, { size: 40, al: 0, a: Math.min(1, 3 * (1 - q)), col }); }
      if (e.k === 'postshot' && a < 0.14) { const q = a / 0.14, tx = sx(e.tx), ty = sy(e.ty), dx = tx - ex, dy = ty - ey, d = Math.hypot(dx, dy), an = Math.atan2(dy, dx);   /* the defender's shot: flash + tracer */
        L.glow(ex, ey, 70, [1, 0.8, 0.4], 0.9 * (1 - q), 3); L.solid(ex + dx * (0.3 + 0.6 * q), ey + dy * (0.3 + 0.6 * q), Math.min(90, d * 0.4), 6, [1, 0.85, 0.5], an, 0, 3); }
      if (e.k === 'drawwater' && a < 1.4) L.label('dwat', '+' + e.n + ' ' + T('water_n'), ex, ey - 50 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#8ad4ff' });
      if (e.k === 'baseup' && a < 2) { const q = a / 2; L.glow(ex, ey + 120, 300 * (0.5 + q), [1, 0.85, 0.4], 0.5 * (1 - q), 3);
        L.label('baseup', T('base_lv') + ' ' + e.lv + '!', ex, ey - 40 * q, { size: 64, al: 0.5, a: Math.min(1, 3 * (1 - q)), col: '#ffe27a' }); }
      if (e.k === 'chit' && a < 0.2) { const q = a / 0.2; for (let j = 0; j < 3; j++) L.puff(ex + (rnd(e.t * 9, j) - 0.5) * 50, ey - 30 * q, 10 + 12 * q, DUST, 0.6 * (1 - q), e.t + j); }
      if (e.k === 'xp' && a < 0.9) L.label('xp' + (Math.floor(e.t * 10) % 4), '+' + e.n + ' XP', ex + 60, ey - 50 * a, { size: 28, al: 0.5, a: 1 - a / 0.9, col: '#9fe6ff' });
      if (e.k === 'crit' && a < 0.6) L.label('crit', T('crit'), ex, ey - 40 * a, { size: 42, al: 0.5, a: 1 - a / 0.6, col: '#ffd23a' });
      if (e.k === 'miss' && a < 0.7) L.label('miss', T('miss'), ex, ey - 40 * a, { size: 40, al: 0.5, a: 1 - a / 0.7, col: '#ffffff' });
      if ((e.k === 'fhit' || e.k === 'fbreak') && a < 0.5) { const q = a / 0.5; for (let j = 0; j < (e.k === 'fbreak' ? 9 : 4); j++) { const sd = h1s(e.t * 5 + j), an = j * 1.9 + sd, d = 20 + 90 * Math.sqrt(q) * (0.5 + sd);
          L.solid(ex + Math.cos(an) * d, ey + Math.sin(an) * d * 0.6 + 70 * q * q, 20, 6, [0.6, 0.42, 0.22], an + 6 * q, 0, 0, 1 - q); } }
      if (e.k === 'fbreak' && a < 1.4) L.label('fbreak', T('fence_down'), ex, ey - 60 - 40 * a, { size: 40, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.4)), col: '#ff7a5a' });
      if ((e.k === 'fbuilt' || e.k === 'ffixed') && a < 1.2) L.label('fbuilt', T(e.k === 'fbuilt' ? 'fence_up' : 'repaired'), ex, ey - 40 * a, { size: 44, al: 0.5, a: Math.min(1, 3 * (1 - a / 1.2)), col: '#ffe27a' });
      if (e.k === 'cleaned' && a < 0.8) { const q = a / 0.8; L.puff(ex, ey - 10, 50 + 60 * q, DUST, 0.6 * (1 - q), GT); for (let j = 0; j < 5; j++) L.star(ex + Math.cos(j * 1.26) * 60 * q, ey - 30 - Math.sin(j * 1.26) * 40 * q, 14, [1, 0.95, 0.7], 1 - q);
        if (e.give) L.label('cln', '+1 ' + T('m_' + e.give), ex, ey - 70 - 40 * a, { size: 32, al: 0.5, a: 1 - q, col: '#ffe27a' }); }
      if (e.k === 'cbreak' && a < 0.7) { const q = a / 0.7;   /* splinters fly, a dust ring; the loot pops out (sim) */
        for (let j = 0; j < 10; j++) { const s = rnd(e.t * 5, j), an = j / 10 * 6.283 + s, d = 20 + 120 * Math.sqrt(q) * (0.5 + s);
          L.solid(ex + Math.cos(an) * d, ey - 50 + Math.sin(an) * d * 0.6 + 90 * q * q, 22, 7, [0.55, 0.38, 0.22], an + 6 * q, 0, 2); }
        L.ring(ex, ey, 40 + 110 * q, 20 + 50 * q, [1, 0.95, 0.8], 0.6 * (1 - q), 0.1); }
      if (e.k === 'reloaded' && a < 0.5) L.ring(ex, ey + 20, 30 + 30 * a, 20 + 20 * a, [1, 0.9, 0.6], 0.7 * (1 - a / 0.5), 0.1);
      if (e.k === 'hurt' && a < 0.8) L.label('dmg' + (Math.floor(e.t * 10) % 4), '-' + Math.max(1, Math.round(e.dmg)), ex, ey - 60 * a, { size: 40, al: 0.5, a: 1 - a / 0.8, col: '#ff6a55' });
    }
    if (S.bake) { L.finish(t, { bloom: [0.08, 0.06], vignette: 1 }); return; }   // tools/minimap_bake.mjs: the world only, no HUD (willy.md §13z)
    const sky = window.AMBIENCE?.(ST, cx, cy, NF, HME || (FARM && SIM.inBld(ST.x, ST.y) >= 0));
    L.finish(t, { bloom: [0.16, 0.14], vignette: 0.9, sky });

    // ===== HUD (screen space; text only through T()); willy.md §4 layout =====
    if (ST.edit && SIM.ED) { SIM.ED.draw(L, ST, V, ASSETS, W, H); return; }   // the editor's own screen (willy.md §13yc)
    const K = SIM.K, B = SIM.controlsFor(ST), SAFE = 110, dim = [0.1, 0.06, 0.05];
    // top left: health, mobility (glows while the food buff runs), level badge
    { const lx = SAFE + 124, hp = Math.max(0, ST.hp) / SIM.maxHP(ST), mob = Math.max(0, ST.mob) / K.MOB, buff = GT < ST.buffT, heal = GT - ST.healT < 0.6;
      L.rrect(SAFE, 26, 112, 112, 56, [0.95, 0.78, 0.35], [0.75, 0.45, 0.15], 1); L.rrect(SAFE + 7, 33, 98, 98, 49, [0.22, 0.14, 0.09], [0.12, 0.07, 0.05], 1);
      L.label('lv_t', T('lv'), SAFE + 56, 56, { size: 28, al: 0.5 }); L.text(String(ST.lvl || 1), SAFE + 56, 98, (ST.lvl || 1) > 9 ? 40 : 52, 0.5);
      { const xq = Math.min(1, (ST.xp || 0) / SIM.xpNeed(ST.lvl || 1)); L.rrect(SAFE + 6, 142, 100, 14, 7, dim, dim, 0.8); L.rrect(SAFE + 8, 144, 96 * xq, 10, 5, [0.55, 0.9, 1], [0.25, 0.6, 0.9], 1); }   // XP to the next level
      const lu = ST.ev.find((e) => e.k === 'lvlup' && GT - e.t < 2); if (lu) L.glow(SAFE + 56, 82, 120, [1, 0.85, 0.35], 0.6 * (1 - (GT - lu.t) / 2), 2.5);
      if (ST.pts > 0) { const pu = 1 + 0.12 * Math.sin(t * 6); L.glow(SAFE + 104, 34, 40, [1, 0.8, 0.3], 0.5, 2.5); L.rrect(SAFE + 104 - 17 * pu, 34 - 17 * pu, 34 * pu, 34 * pu, 17 * pu, [1, 0.85, 0.35], [0.9, 0.55, 0.15], 1);
        L.label('lv_p', '+', SAFE + 104, 33, { size: 30, al: 0.5, col: '#3a2418', out: '#fff4d8' }); }
      L.rrect(lx, 28, 520, 56, 16, dim, dim, 0.8); L.rrect(lx + 7, 35, 506 * hp, 42, 12, [0.95, 0.3, 0.25], [0.75, 0.12, 0.1], 1);
      if (heal) L.glow(lx + 260, 56, 280, [0.4, 1, 0.5], 0.5 * (1 - (GT - ST.healT) / 0.6), 2);
      L.text(String(Math.ceil(ST.hp)), lx + 24, 57, 50, 0);
      L.rrect(lx, 92, 420, 36, 12, dim, dim, 0.8); L.rrect(lx + 6, 98, 408 * mob, 24, 9, buff ? [0.55, 1, 0.65] : [0.45, 0.85, 1], buff ? [0.2, 0.75, 0.35] : [0.15, 0.5, 0.85], 1);
      L.label('mob_t', T('mob'), lx + 432, 110, { size: 28, al: 0, a: 0.9 });
      if (buff) L.glow(lx + 210, 110, 230, [0.5, 1, 0.6], 0.25 + 0.1 * Math.sin(GT * 8), 2); }
    // top centre: clearing progress
    const ZC = ST.z.filter(SIM.counts), total = ZC.length, dead = ZC.filter((z) => z.deadT >= 0).length;   /* night zombies, bosses, their crawlers, a survivor's guards, the farm's outer fields don't count (willy.md §13j 6b, 6d, 7): SIM.counts */
    L.label('cleared', T('cleared', { n: dead, m: total }), W / 2, 60, { size: 46, al: 0.5 });
    { const rt = SIM.raidT ? SIM.raidT(ST, GT) : null, Nn = SIM.NIGHT;   /* the clock (willy.md §13r): a clock face and the time; in a raid, time left until night, or NIGHT */
      const mins = SIM.dayClock ? SIM.dayClock(ST, GT) : 480, hh = Math.floor(mins / 60), mi = Math.floor(mins % 60), tstr = String(hh).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
      const left = rt !== null && Nn ? Math.max(0, Nn.day + Nn.dusk - rt) : null, isN = (left !== null && left <= 0) || (ST.loc === 'farm' && SIM.farmPhase && SIM.farmPhase(ST) === 'night'), dusk = !isN && ((left !== null && rt > Nn.day) || (ST.loc === 'farm' && SIM.farmPhase && /dusk|dawn/.test(SIM.farmPhase(ST))));
      const fph = left === null && ST.loc === 'farm' && SIM.farmPhase ? SIM.farmPhase(ST) : null;
      const sub = fph ? T('day_n', { n: ST.day || 1 }) : left === null ? '' : isN ? T('night') : T('night_in', { t: Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0') });
      const tw = L.labelW('clock_t', tstr, { size: 34 }), sw = sub ? L.labelW('clock', sub, { size: 24 }) : 0, cw = 70 + tw + 24, cx0 = W / 2 - cw / 2, cy2 = 112;
      const tc = isN ? [0.66, 0.77, 1] : dusk ? [1, 0.55, 0.2] : [1, 0.85, 0.3];
      L.rrect(cx0, cy2 - 26, cw, 52, 26, [0.1, 0.07, 0.06], [0.1, 0.07, 0.06], 0.72);
      const fx = cx0 + 32, fy = cy2;   // the clock face: a sun / dusk / moon rim, a cream dial, two hands
      if (!isN) L.glow(fx, fy, 26, tc, 0.45, 2.5);
      L.rrect(fx - 21, fy - 21, 42, 42, 21, tc, tc.map((v) => v * 0.75), 1); L.rrect(fx - 17, fy - 17, 34, 34, 17, [1, 0.96, 0.86], [0.9, 0.84, 0.72], 1);
      for (let k = 0; k < 12; k += 3) { const a = k / 12 * Math.PI * 2; L.solid(fx + Math.sin(a) * 13 - 1.5, fy - Math.cos(a) * 13 - 1.5, 3, 3, [0.35, 0.25, 0.2], 0, 0, 0, 1); }
      const hand = (a, len, th, col) => L.solid(fx, fy - th / 2, len, th, col, a - Math.PI / 2, 0, th / 2, 1);
      hand((mins % 720) / 720 * Math.PI * 2, 9, 4, [0.2, 0.14, 0.12]); hand((mins % 60) / 60 * Math.PI * 2, 13, 2.5, [0.2, 0.14, 0.12]);
      L.rrect(fx - 2.5, fy - 2.5, 5, 5, 2.5, [0.75, 0.2, 0.15], [0.75, 0.2, 0.15], 1);
      L.label('clock_t', tstr, cx0 + 62, cy2, { size: 34, al: 0, col: isN ? '#a9c4ff' : dusk ? '#ffb070' : '#fff4d8' });
      if (sub) { L.rrect(W / 2 - sw / 2 - 16, cy2 + 30, sw + 32, 34, 17, [0.1, 0.07, 0.06], [0.1, 0.07, 0.06], 0.6);   // under it: time left till night, or NIGHT
        L.label('clock', sub, W / 2, cy2 + 47, { size: 24, al: 0.5, a: 0.9, col: isN ? '#a9c4ff' : dusk ? '#ffb070' : '#d8ccb4' }); }
      { const dl = sub && ST.loc === 'farm' && SIM.daysLeft ? SIM.daysLeft(ST) : null;   /* food and water at Home, either side of DAY N: stock · days it lasts (willy.md §14.2а) */
        if (dl) [['food', ST.food || 0, dl.food, -1], ['water', ST.water || 0, dl.water, 1]].forEach(([k, n, d, side]) => { const A = ASSETS[k]; if (!A) return;
          const txt = n + ' · ' + T('days_s', { n: d }), w2 = 44 + L.labelW('hs' + k, txt, { size: 24 }) + 16, low = d < 1, yy = cy2 + 47;
          const x = side < 0 ? W / 2 - sw / 2 - 26 - w2 : W / 2 + sw / 2 + 26;
          L.rrect(x, yy - 17, w2, 34, 17, low ? [0.5, 0.08, 0.06] : [0.1, 0.07, 0.06], low ? [0.5, 0.08, 0.06] : [0.1, 0.07, 0.06], low ? 0.85 : 0.6);
          const ih = 28, iw = ih * A.w / A.h; L.sprite(k, x + 22 - iw / 2, yy - ih / 2, { w: iw, h: ih });
          L.label('hs' + k, txt, x + 40, yy, { size: 24, al: 0, a: 0.95, col: low ? '#ffb0a0' : '#d8ccb4' }); }); }
      { const hi = sub && ST.loc === 'farm' && SIM.hordeIn ? SIM.hordeIn(ST) : null;   /* the Horde under DAY N (willy.md §14.6а) */
        if (ST.horde || ST.finale === 1 || (hi != null && hi <= K.HORDE.warn)) { const now = !!ST.horde, left = now ? ST.z.filter((z) => z.horde && z.deadT < 0).length + Math.max(0, ST.horde.n - (ST.horde.made || 0)) : 0;
          const txt = now ? T('horde_left', { n: left }) : ST.finale === 1 ? T('finale_chip') : hi === 0 ? T('horde_tonight') : T('horde_in', { n: hi }), w3 = L.labelW('hordec', txt, { size: 24 }) + 34, yy = cy2 + 88, hot = now || hi === 0 || ST.finale === 1;
          L.rrect(W / 2 - w3 / 2, yy - 17, w3, 34, 17, hot ? [0.55, 0.08, 0.06] : [0.1, 0.07, 0.06], hot ? [0.55, 0.08, 0.06] : [0.1, 0.07, 0.06], hot ? 0.75 + 0.2 * Math.sin(GT * 5) : 0.6);
          L.label('hordec', txt, W / 2, yy, { size: 24, al: 0.5, col: hot ? '#ffd0c0' : '#ffb070' }); } }
      const nb = ST.ev.filter((e) => /^(dusk|nightfall|fdusk|fnight|fmorning)$/.test(e.k) && GT - e.t >= 0 && GT - e.t <= 3.2 && ST.hp > 0).slice(-1);   // not over the death line (willy.md §13ac)   /* one banner: the newest */
      for (const e of nb) { const a = GT - e.t;   /* the dusk / nightfall banner */
        const al = Math.min(1, a / 0.25) * Math.min(1, (3.2 - a) / 0.5);
        const bt = { dusk: 'night_coming', nightfall: 'night_fall', fdusk: 'f_evening', fnight: 'f_night', fmorning: 'f_morning' }[e.k], bc = /dusk/.test(e.k) ? '#ffb070' : e.k === 'fmorning' ? '#fff0b0' : '#a9c4ff';
        L.label('nightb', T(bt, { n: e.n || ST.day || 1 }), W / 2, H / 2 - 210, { size: 64, al: 0.5, a: al, col: bc }); } }
    { const mb = ST.ev.filter((e) => e.k === 'meal' && GT - e.t >= 0 && GT - e.t <= 3.2 && ST.hp > 0).slice(-1);   /* breakfast at the farm (willy.md §14.2а) */
      for (const e of mb) { const a = GT - e.t, al = Math.min(1, a * 3, (3.2 - a) * 2), bad = e.hungry > 0;
        L.label('mealb', bad ? T('meal_hungry', { n: e.hungry }) : T('meal_ok', { f: e.ate, w: e.drank }), W / 2, H / 2 - 210, { size: bad ? 56 : 48, al: 0.5, a: al, col: bad ? '#ff8a7a' : '#fff0b0' });
        if (bad) L.label('mealb2', e.sad ? T('meal_sad', { n: e.sad }) : T('meal_tip'), W / 2, H / 2 - 150, { size: 30, al: 0.5, a: al * 0.9, col: '#ffd0c0' }); } }
    { const rb2 = ST.ev.filter((e) => (e.k === 'arrive' || e.k === 'sos' || e.k === 'onair' || e.k === 'gotbattery') && GT - e.t >= 0 && GT - e.t <= 3.4).slice(-1);   /* the radio (willy.md §14.4а) */
      for (const e of rb2) { const a = GT - e.t, al = Math.min(1, a * 3, (3.4 - a) * 2), sos = e.k === 'sos';
        const str = e.k === 'arrive' ? T('arrive_t', { name: T(e.nm ? 'sv_' + e.role + '_' + e.nm : 'sv_' + e.role) }) : sos ? T('sos_t', { loc: (SIM.LOCS[e.loc] || {}).name || e.loc }) : e.k === 'onair' ? T('onair_t') : T('got_battery');
        L.label('radiob', str, W / 2, H / 2 - 210, { size: sos ? 54 : 50, al: 0.5, a: al, col: sos ? '#ff8a7a' : e.k === 'arrive' ? '#8dff8a' : '#ffe27a' });
        if (sos || e.k === 'arrive') L.label('radiob2', T(sos ? 'sos_sub' : 'arrive_sub'), W / 2, H / 2 - 150, { size: 30, al: 0.5, a: al * 0.9, col: '#ffe9c0' }); } }
    { const pb = ST.ev.filter((e) => /^(part|chapter|finaleset)$/.test(e.k) && GT - e.t >= 0 && GT - e.t <= 3.8).slice(-1);   /* radio parts and chapters (willy.md §14.5а) */
      for (const e of pb) { const a = GT - e.t, al = Math.min(1, a * 3, (3.8 - a) * 2), ic = e.loc ? 'part_' + e.loc : null;
        const str = e.k === 'part' ? T('part_t', { name: T('part_' + e.loc) }) : e.k === 'chapter' ? T('ch_title', { n: e.n }) + ' · ' + T('ch_' + e.n + '_t') : T('great_t');
        const sub2 = e.k === 'part' ? T('part_sub') : e.k === 'chapter' ? T('ch_sub', { lv: e.n + 1 }) : T('finale_chip');
        if (ic && ASSETS[ic]) { const A = ASSETS[ic], ih = 96, iw = ih * A.w / A.h, s0 = Math.min(1, a * 4), ix = W / 2 - L.labelW('partb', str, { size: 52 }) / 2 - 30 - iw / 2; L.sprite(ic, ix - iw * s0 / 2, H / 2 - 210 - ih * s0 / 2, { w: iw * s0, h: ih * s0, u: { alpha: al } }); }
        L.label('partb', str, W / 2, H / 2 - 210, { size: 52, al: 0.5, a: al, col: '#ffe27a' });
        L.label('partb2', sub2, W / 2, H / 2 - 150, { size: 30, al: 0.5, a: al * 0.9, col: '#ffe9c0' }); } }
    { const hb = ST.ev.filter((e) => /^(horde|hordewon|hordelost|hordeno|crate)$/.test(e.k) && GT - e.t >= 0 && GT - e.t <= 3.8).slice(-1);   /* the Horde, radio crates (willy.md §14.6а) */
      for (const e of hb) { const a = GT - e.t, al = Math.min(1, a * 3, (3.8 - a) * 2), bad = e.k === 'horde' || e.k === 'hordelost' || e.k === 'hordeno';
        const list = (o) => Object.keys(o || {}).filter((k) => o[k] > 0).map((k) => (e.k === 'hordelost' ? '−' : '+') + o[k] + ' ' + T('m_' + k)).join(' · ');
        const str = e.k === 'horde' ? (e.fin ? T('great_t') : T('horde_t', { n: e.hk })) : e.k === 'hordewon' ? T('hordewon_t') : e.k === 'hordelost' ? T('hordelost_t') : e.k === 'hordeno' ? T('hordeno_t') : T('crate_t');
        const sub2 = e.k === 'horde' ? T(e.fin ? 'finale_sub' : 'horde_sub') : e.k === 'hordewon' ? T('hordewon_sub', { xp: e.xp, c: e.coins }) : e.k === 'hordelost' ? list(e.lost) : e.k === 'crate' ? [list(e.got), '+' + e.coins + ' ' + T('m_coin')].concat(e.gear ? [T(e.gear > 1 ? 'crate_leg' : 'crate_gear')] : []).join(' · ') : '';
        L.label('hordeb', str, W / 2, H / 2 - 210, { size: 56, al: 0.5, a: al, col: bad ? '#ff8a7a' : '#ffe27a' });
        if (sub2) L.label('hordeb2', sub2, W / 2, H / 2 - 150, { size: 30, al: 0.5, a: al * 0.9, col: '#ffe9c0' }); } }
    { const pb = ST.ev.filter((e) => e.k === 'plv' && GT - e.t >= 0 && GT - e.t <= 3).slice(-1);   /* a survivor's new level (willy.md §14.3а) */
      for (const e of pb) { const a = GT - e.t, al = Math.min(1, a * 3, (3 - a) * 2); L.label('plvb', T('p_lvup', { name: T('sv_' + e.role), n: e.lv }), W / 2, H / 2 - 210, { size: 50, al: 0.5, a: al, col: '#ffe27a' }); } }
    { const sb = ST.ev.filter((e) => e.k === 'back' && GT - e.t >= 0 && GT - e.t <= 3.6).slice(-1);   /* back from a sortie (willy.md §14.6б) */
      for (const e of sb) { const a = GT - e.t, al = Math.min(1, a * 3, (3.6 - a) * 2), nm = T(e.nm ? 'sv_' + e.role + '_' + e.nm : 'sv_' + e.role);
        const parts = Object.keys(e.got || {}).map((k) => '+' + e.got[k] + ' ' + T(k === 'coin' ? 'm_coin' : k === 'food' ? 'food_n' : k === 'water' ? 'water_n' : k === 'shells' ? 'shells' : 'm_' + k));
        L.label('backb', T('back_t', { name: nm, loc: T('sl_' + e.loc) }), W / 2, H / 2 - 210, { size: 48, al: 0.5, a: al, col: '#8dff8a' });
        L.label('backb2', parts.length ? parts.join(' · ') : T('back_none'), W / 2, H / 2 - 150, { size: 30, al: 0.5, a: al * 0.9, col: '#ffe9c0' }); } }
    { const ab = ST.ev.filter((e) => e.k === 'away' && GT - e.t >= 0 && GT - e.t <= 5).slice(-1);   /* the farm while the game was closed (willy.md §14.3а) */
      for (const e of ab) { const a = GT - e.t, al = Math.min(1, a * 3, (5 - a) * 2), sg = (n) => (n > 0 ? '+' : '') + n, hrs = e.sec < 3600 ? Math.max(1, Math.round(e.sec / 60)) + ' min' : Math.round(e.sec / 3600) + ' h';
        const parts = [[e.food, 'food_n'], [e.water, 'water_n'], [e.shells, 'shells'], [e.scrap, 'm_scrap'], [e.med, 'm_med'], [e.plank, 'm_plank'], [e.nail, 'm_nail'], [e.cloth, 'm_cloth'], [e.coin, 'm_coin']].filter(([n]) => n).map(([n, k]) => sg(n) + ' ' + T(k)).concat(e.sorties ? [T('away_sort', { n: e.sorties })] : []);
        L.label('awayb', T('away_t', { h: hrs }), W / 2, H / 2 - 230, { size: 50, al: 0.5, a: al, col: '#fff0b0' });
        L.label('awayb2', parts.length ? parts.join('   ') : T('away_none'), W / 2, H / 2 - 170, { size: 32, al: 0.5, a: al, col: '#ffe9c0' }); } }
    /* Boss status goes below the objectives, leaving the bottom strip for supplies. */
    { const bz = ST.z.find((z) => z.boss && z.deadT < 0 && z.m !== 'idle' && z.m !== 'home');
      if (bz) { const bw = 482, bx = 238, by = 298, f = Math.max(0, bz.hp / (bz.hp0 || 1)), nm = T('boss_' + bz.t), hit = GT - bz.hitT < 0.12;
        L.rrect(bx - 14, by - 26, bw + 28, 104, 20, [0.1, 0.07, 0.06], [0.1, 0.07, 0.06], 0.72);
        L.label('bossnm', nm, bx + bw / 2, by + 6, { size: 30, al: 0.5, col: '#ffb09a' });
        L.rrect(bx, by + 32, bw, 30, 12, [0.25, 0.08, 0.07], [0.25, 0.08, 0.07], 0.9); L.rrect(bx + 4, by + 36, (bw - 8) * f, 22, 9, hit ? [1, 0.9, 0.85] : [0.95, 0.25, 0.2], hit ? [1, 0.7, 0.6] : [0.7, 0.1, 0.08], 1); }
      const bd = ST.ev.filter((e) => e.k === 'bossdown' && GT - e.t >= 0 && GT - e.t <= 3.5).slice(-1);
      for (const e of bd) { const a = GT - e.t, al = Math.min(1, a / 0.2) * Math.min(1, (3.5 - a) / 0.5), pop = 1 + 0.15 * Math.max(0, 1 - a / 0.25);
        L.label('bossdn', T('boss_down', { name: T('boss_' + e.ty) }), W / 2, H - 230, { size: 46 * pop, al: 0.5, a: al, col: '#ffd23a' }); } }
    { const dl = (e) => e.t + (e.k === 'joined' ? 1.9 : 0);   /* the rescue event's banners (step 7); "take them to the truck" waits for their THANK YOU bubble */
      const sb = ST.ev.filter((e) => (e.k === 'helpcall' || e.k === 'joined' || e.k === 'rescued') && GT - dl(e) >= 0 && GT - dl(e) <= 3.2).slice(-1);
      for (const e of sb) { const a = GT - dl(e), al = Math.min(1, a / 0.25) * Math.min(1, (3.2 - a) / 0.5), nm = T('sv_' + e.role);
        const str = e.k === 'helpcall' ? T('help_call') : e.k === 'joined' ? T('to_truck', { name: nm }) : T('rescued', { name: nm });
        L.label('svbn', str, W / 2, H / 2 - 210, { size: e.k === 'joined' ? 44 : 56, al: 0.5, a: al, col: e.k === 'rescued' ? '#8dff8a' : '#ffd23a' }); } }
    // top right: minimap (world → box), coins under it
    /* the map of the current location: the minimap and, bigger, the full map (k scales the markers) */
    /* raid maps (willy.md §13z): the baked picture of the location, the fog of war over what the hero has not seen yet, markers on top.
       view = the world rectangle shown (the minimap: a window round the hero; the big map: the whole location) */
    const fogTex = (loc) => { const F = (ST.fog || {})[loc], V2 = SIM.LOCS[loc]; if (!F || !SIM.fogDims) return null; const { cols, rows } = SIM.fogDims(V2), wpr = Math.ceil(cols / 32);
      let sig = 0; for (let i = 0; i < F.length; i++) sig = (sig * 31 + (F[i] | 0)) | 0; const C = FOGC[loc];
      if (C && (C.sig === sig || GT - C.t < 0.4 && GT >= C.t)) return C;
      const s4 = 4, cv = C ? C.cv : document.createElement('canvas'), tmp = C ? C.tmp : document.createElement('canvas'); cv.width = tmp.width = cols * s4; cv.height = tmp.height = rows * s4;
      const g = tmp.getContext('2d'); g.clearRect(0, 0, tmp.width, tmp.height); g.fillStyle = 'rgba(78,66,52,0.86)'; g.fillRect(0, 0, tmp.width, tmp.height);   /* unexplored: old paper in shadow, not a black hole (willy.md §13aa) */
      g.fillStyle = 'rgba(150,130,100,0.28)'; for (let i = 0; i < cols * rows / 2; i++) { const u = rnd(i, 1.7), v = rnd(i, 4.3); g.fillRect(u * tmp.width, v * tmp.height, 4 + 7 * rnd(i, 9), 2 + 4 * rnd(i, 11)); }   /* clouds */
      g.strokeStyle = 'rgba(40,32,24,0.22)'; g.lineWidth = 1; for (let k = -tmp.height; k < tmp.width; k += 7) { g.beginPath(); g.moveTo(k, tmp.height); g.lineTo(k + tmp.height, 0); g.stroke(); }   /* a pencil hatch */
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (F[j * wpr + (i >> 5)] & (1 << (i & 31))) g.clearRect(i * s4 - 1, j * s4 - 1, s4 + 2, s4 + 2);
      const g2 = cv.getContext('2d'); g2.clearRect(0, 0, cv.width, cv.height); g2.filter = 'blur(3px)'; g2.drawImage(tmp, 0, 0); g2.filter = 'none';
      G.canvasTex('fog_' + loc, cv); return (FOGC[loc] = { cv, tmp, sig, t: GT, w: cols * SIM.FOG.cell, h: rows * SIM.FOG.cell }); };
    const drawRaidMap = (mx, my, MW, MH, k, vw) => { const Wd = V.WORLD, ww = Wd.x1 - Wd.x0, wh = Wd.y1 - Wd.y0, vx = vw.x1 - vw.x0, vy = vw.y1 - vw.y0;
      const px = (x) => mx + (x - vw.x0) / vx * MW, py = (y) => my + (y - vw.y0) / vy * MH, inV = (x, y, m = 0) => x >= vw.x0 - m && x <= vw.x1 + m && y >= vw.y0 - m && y <= vw.y1 + m;
      const seen = FARM ? () => true : (x, y) => SIM.fogSeen(ST, ST.loc, x, y);   /* the farm is home: no fog of war (willy.md §13ad) */
      const dot = (x, y, r, c0, c1) => { if (inV(x, y)) L.rrect(px(x) - r * k, py(y) - r * k, 2 * r * k, 2 * r * k, r * k, c0, c1, 1); };
      L.rrect(mx - 6, my - 6, MW + 12, MH + 12, 16, [0.95, 0.85, 0.6], [0.6, 0.45, 0.25], 0.95);
      L.sprite(FARM ? 'bg_mm_farm' : 'bg_mm_' + ST.loc, mx, my, { w: MW, h: MH, src: [(vw.x0 - Wd.x0) / ww, (vw.y0 - Wd.y0) / wh, (vw.x1 - Wd.x0) / ww, (vw.y1 - Wd.y0) / wh] });
      const FT = !FARM && fogTex(ST.loc); if (FT) L.sprite('fog_' + ST.loc, mx, my, { w: MW, h: MH, src: [(vw.x0 - Wd.x0) / FT.w, (vw.y0 - Wd.y0) / FT.h, (vw.x1 - Wd.x0) / FT.w, (vw.y1 - Wd.y0) / FT.h] });
      if (k < 1.5) { const x0 = Math.max(mx, px(ST.cam[0])), x1 = Math.min(mx + MW, px(ST.cam[0] + W)), y0 = Math.max(my, py(ST.cam[1])), y1 = Math.min(my + MH, py(ST.cam[1] + H)), C = [1, 1, 1];   /* the screen: a frame inside the map */
        if (x1 > x0 && y1 > y0) { L.rrect(x0, y0, x1 - x0, 2, 0, C, C, 0.5); L.rrect(x0, y1 - 2, x1 - x0, 2, 0, C, C, 0.5); L.rrect(x0, y0, 2, y1 - y0, 0, C, C, 0.5); L.rrect(x1 - 2, y0, 2, y1 - y0, 0, C, C, 0.5); } }
      const NFm = FARM ? 0 : SIM.nightF ? SIM.nightF(ST, GT) : 0;
      if (FARM) { if (ST.clearT >= 0) for (const p of V.PLOTS) if (!(ST.built && ST.built[p.id]) && inV(p.x, p.y))   /* plots still to build; the built ones are in the picture */
          L.rrect(px(p.x) - 9 * k, py(p.y) - 7 * k, 18 * k, 14 * k, 3 * k, [0.55, 0.45, 0.3], [0.45, 0.35, 0.22], 0.6);
        if (V.FENCE && ST.fence) for (const f of V.FENCE) { const sec = ST.fence[f.i]; if (!sec || sec.hp > 0 || !inV(f.a[0], f.a[1]) || !inV(f.b[0], f.b[1])) continue;   /* broken fence: red */
          const x0 = px(f.a[0]), y0 = py(f.a[1]), x1 = px(f.b[0]), y1 = py(f.b[1]), ln = Math.hypot(x1 - x0, y1 - y0);
          L.solid((x0 + x1) / 2 - ln / 2, (y0 + y1) / 2 - 1.5 * k, ln, 3 * k, [0.85, 0.3, 0.2], Math.atan2(y1 - y0, x1 - x0), ln / 2, 1.5 * k, 1); }
        if (ST.sgItem && ST.clearT >= 0 && inV(SIM.SG_SPOT[0], SIM.SG_SPOT[1])) { const pu = (6 + 2 * Math.sin(t * 5)) * k; L.glow(px(SIM.SG_SPOT[0]), py(SIM.SG_SPOT[1]), 16 * k, [1, 0.85, 0.3], 0.7, 3);
          L.sprite('gem', px(SIM.SG_SPOT[0]) - pu, py(SIM.SG_SPOT[1]) - pu, { w: 2 * pu, h: 2 * pu }); }
        for (const n of ST.npc) dot(n.x, n.y, 4.5, [0.55, 0.85, 1], [0.3, 0.6, 0.95]); }
      for (const z of ST.z) if (z.deadT < 0 && z.m !== 'under' && seen(z.x, z.y) && (NFm < 0.5 || (ZVIS.get(z) || 0) > 0.3)) dot(z.x, z.y, 3.5, [1, 0.3, 0.25], [0.8, 0.12, 0.1]);   /* at night: only the ones you can see */
      for (const l of ST.loot) if (l.got < 0 && seen(l.x1, l.y1)) dot(l.x1, l.y1, 2.5, [1, 0.85, 0.3], [1, 0.7, 0.2]);
      if (V.CONT && ST.cont) V.CONT.forEach(([type, x, y], i) => { const c = ST.cont[i]; if (!c || c.brokeT >= 0 || !seen(x, y)) return;
        if (type === 'stash') { if (inV(x, y)) L.glow(px(x), py(y), 14 * k, [1, 0.85, 0.3], 0.6, 3); dot(x, y, 5, [1, 0.85, 0.3], [0.9, 0.6, 0.15]); }
        else dot(x, y, 3, type === 'car' ? [0.75, 0.8, 0.9] : [0.75, 0.55, 0.32], type === 'car' ? [0.5, 0.55, 0.65] : [0.55, 0.38, 0.2]); });
      if (V.TRUCK) { let tx = V.TRUCK[0], ty = V.TRUCK[1];   /* the pickup: always shown; off the minimap it sits on the edge, pointing the way home */
        tx = Math.max(vw.x0 + 12 / MW * vx, Math.min(vw.x1 - 12 / MW * vx, tx)); ty = Math.max(vw.y0 + 10 / MH * vy, Math.min(vw.y1 - 10 / MH * vy, ty)); const X = px(tx), Yy = py(ty);
        L.glow(X, Yy, (16 + 3 * Math.sin(t * 3)) * k, [0.8, 0.45, 1], 0.55, 3); L.rrect(X - 10 * k, Yy - 7.5 * k, 20 * k, 15 * k, 4 * k, [1, 1, 1], [0.9, 0.9, 0.95], 1);
        L.rrect(X - 8 * k, Yy - 5.5 * k, 16 * k, 11 * k, 3 * k, [0.78, 0.42, 1], [0.55, 0.22, 0.85], 1); }
      if (ST.resc && ST.resc.loc === ST.loc) { const RS = ST.resc, bl = RS.st === 'wait' ? 0.5 + 0.5 * Math.sin(t * 7) : 1; if (inV(RS.x, RS.y)) {   /* the survivor calls for help: shown under the fog too */
        L.glow(px(RS.x), py(RS.y), 20 * k, [1, 0.9, 0.3], 0.8 * bl, 3); dot(RS.x, RS.y, 5.5, [1, 0.92, 0.35], [0.95, 0.7, 0.1]); } }
      dot(ST.dog.x, ST.dog.y, 4, [0.95, 0.75, 0.4], [0.8, 0.55, 0.25]);
      if (inV(ST.x, ST.y)) { L.glow(px(ST.x), py(ST.y), 18 * k, [1, 1, 1], 0.6, 3); dot(ST.x, ST.y, 6, [1, 1, 1], [0.85, 0.9, 1]); } };
    const drawMap = (mx, my, MW, MH, k, vw) => {
      if (FARM ? FMB.ok : ASSETS['bg_mm_' + ST.loc] && SIM.fogSeen) return drawRaidMap(mx, my, MW, MH, k, vw || V.WORLD);
      const px = (x) => mx + (x - V.WORLD.x0) / (V.WORLD.x1 - V.WORLD.x0) * MW, py = (y) => my + (y - V.WORLD.y0) / (V.WORLD.y1 - V.WORLD.y0) * MH;
      const dot = (x, y, r, c0, c1) => L.rrect(px(x) - r * k, py(y) - r * k, 2 * r * k, 2 * r * k, r * k, c0, c1, 1);
      const sx2 = MW / (V.WORLD.x1 - V.WORLD.x0), sy2 = MH / (V.WORLD.y1 - V.WORLD.y0);
      L.rrect(mx - 6, my - 6, MW + 12, MH + 12, 16, [0.95, 0.85, 0.6], [0.6, 0.45, 0.25], 0.95); L.rrect(mx, my, MW, MH, 12, [0.36, 0.52, 0.22], [0.26, 0.4, 0.16], 0.95);
      for (const [r0, r1, y, rh] of V.ROADS || []) { const x0 = Math.max(r0, V.WORLD.x0), x1 = Math.min(r1, V.WORLD.x1); if (x1 > x0)   /* roads run past the world edge: clip to the map */
        L.rrect(px(x0), py(y) - rh * 0.35 * sy2, (x1 - x0) * sx2, Math.max(2, rh * 0.7 * sy2), 2, [0.42, 0.4, 0.44], [0.35, 0.33, 0.37], 0.85); }
      for (const r of V.ROADP || []) { const P = smooth(r.P); for (let j = 0; j + 1 < P.length; j++) { const [ax, ay] = P[j], [bx, by] = P[j + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 120);   /* curved roads */
        for (let q = 0; q <= n; q++) { const x = ax + (bx - ax) * q / n, y = ay + (by - ay) * q / n; if (x < V.WORLD.x0 || x > V.WORLD.x1) continue;
          L.rrect(px(x) - 60 * sx2, py(y) - r.rh * 0.35 * sy2, 120 * sx2, Math.max(2, r.rh * 0.7 * sy2), 2, [0.42, 0.4, 0.44], [0.35, 0.33, 0.37], 0.85); } } }
      for (const [x, y, q] of V.DIRT) L.rrect(px(x) - 380 * q * sx2, py(y) - 200 * q * sy2, 760 * q * sx2, 400 * q * sy2, 14 * k * q, [0.62, 0.48, 0.28], [0.55, 0.4, 0.22], 0.7);
      if (V.PATHS) for (const P of V.PATHS) for (let j = 0; j + 1 < P.length; j++) { const [ax, ay] = P[j], [bx, by] = P[j + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 250);   /* paths, the cornfield, the buildings (willy.md §13p) */
        for (let q = 0; q <= n; q++) L.rrect(px(ax + (bx - ax) * q / n) - 3 * k, py(ay + (by - ay) * q / n) - 3 * k, 6 * k, 6 * k, 3 * k, [0.62, 0.48, 0.28], [0.55, 0.4, 0.22], 0.75); }
      if (V.CORN && V.CORN.length) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of V.CORN) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        L.rrect(px(x0), py(y0 - 100), (x1 - x0) * sx2, (y1 - y0 + 100) * sy2, 4 * k, [0.85, 0.72, 0.3], [0.7, 0.58, 0.22], 0.8); }
      if (V.BLDS) for (const g of V.BLDS) { const xs = [g.L[0], g.F[0], g.R[0], g.B[0]], x0 = Math.min(...xs); L.rrect(px(x0), py(g.yB), (Math.max(...xs) - x0) * sx2, Math.max(8 * k, (g.yF - g.yB) * sy2), 3 * k, [0.7, 0.5, 0.35], [0.5, 0.32, 0.2], 1); }
      for (const H of [V.HOME, V.STOREH]) if (H) { const x0 = H.L[0], x1 = H.R[0], y0 = H.B[1]; L.rrect(px(x0), py(y0), (x1 - x0) * sx2, (H.F[1] - y0) * sy2, 3 * k, H === V.HOME ? [0.95, 0.8, 0.45] : [0.75, 0.2, 0.15], [0.45, 0.25, 0.12], 1); }
      if (V.BARN) { const b = V.BARN; L.rrect(px(b.x), py(b.y - 120), b.w * sx2, 18 * k, 3 * k, [0.75, 0.2, 0.15], [0.55, 0.12, 0.1], 1); }
      // the minimap shows only what stands or is going up: an unbuilt plot is grass (willy.md §13uf)
      for (const p of V.PLOTS) if (FARM && ST.clearT >= 0 && ((ST.built && ST.built[p.id]) || (ST.buildT || []).some((b) => b.id === p.id))) { const done = ST.built && ST.built[p.id]; L.rrect(px(p.x) - 9 * k, py(p.y) - 7 * k, 18 * k, 14 * k, 3 * k, done ? [0.75, 0.6, 0.4] : [0.55, 0.45, 0.3], done ? [0.55, 0.4, 0.25] : [0.45, 0.35, 0.22], done ? 1 : 0.6); }
      if (FARM && V.FENCE && ST.fence) for (const f of V.FENCE) { const sec = ST.fence[f.i]; if (!sec) continue; const x0 = px(f.a[0]), y0 = py(f.a[1]), x1 = px(f.b[0]), y1 = py(f.b[1]);
        const ln = Math.hypot(x1 - x0, y1 - y0); L.solid((x0 + x1) / 2 - ln / 2, (y0 + y1) / 2 - 1.5 * k, ln, 3 * k, sec.hp > 0 ? [0.55, 0.38, 0.2] : [0.85, 0.3, 0.2], Math.atan2(y1 - y0, x1 - x0), ln / 2, 1.5 * k, 1); }
      for (const [x, y, q] of V.TREES) dot(x, y, 6 * (q || 1), [0.18, 0.36, 0.14], [0.12, 0.28, 0.1]);
      for (const [x, y, q] of V.ROCKS) dot(x, y, 4 * (q || 1), [0.6, 0.62, 0.6], [0.45, 0.47, 0.45]);
      if (k < 1.5) L.ring(px(ST.cam[0] + W / 2), py(ST.cam[1] + H / 2), W / 2 * sx2, H / 2 * sy2, [1, 1, 1], 0.35, 0.04);
      for (const z of ST.z) if (z.deadT < 0 && z.m !== 'under') dot(z.x, z.y, 3.5, [1, 0.3, 0.25], [0.8, 0.12, 0.1]);
      for (const l of ST.loot) if (l.got < 0) dot(l.x1, l.y1, 2.5, [1, 0.85, 0.3], [1, 0.7, 0.2]);
      if (V.CONT && ST.cont) V.CONT.forEach(([type, x, y], i) => { const c = ST.cont[i]; if (!c || c.brokeT >= 0) return;   /* raid containers still to loot (willy.md §13j) */
        if (type === 'stash') { L.glow(px(x), py(y), 14 * k, [1, 0.85, 0.3], 0.6, 3); dot(x, y, 5, [1, 0.85, 0.3], [0.9, 0.6, 0.15]); }
        else dot(x, y, 3, type === 'car' ? [0.75, 0.8, 0.9] : [0.75, 0.55, 0.32], type === 'car' ? [0.5, 0.55, 0.65] : [0.55, 0.38, 0.2]); });
      if (FARM && ST.sgItem && ST.clearT >= 0) { const pu = (6 + 2 * Math.sin(t * 5)) * k; L.glow(px(SIM.SG_SPOT[0]), py(SIM.SG_SPOT[1]), 16 * k, [1, 0.85, 0.3], 0.7, 3);
        L.sprite('gem', px(SIM.SG_SPOT[0]) - pu, py(SIM.SG_SPOT[1]) - pu, { w: 2 * pu, h: 2 * pu }); }
      if (V.TRUCK) { const tx = px(V.TRUCK[0]), ty = py(V.TRUCK[1]);   /* the pickup: its own colour (violet), a white rim and a soft pulse, so the way home is easy to find */
        L.glow(tx, ty, (16 + 3 * Math.sin(t * 3)) * k, [0.8, 0.45, 1], 0.55, 3); L.rrect(tx - 10 * k, ty - 7.5 * k, 20 * k, 15 * k, 4 * k, [1, 1, 1], [0.9, 0.9, 0.95], 1);
        L.rrect(tx - 8 * k, ty - 5.5 * k, 16 * k, 11 * k, 3 * k, [0.78, 0.42, 1], [0.55, 0.22, 0.85], 1); }
      if (FARM) for (const n of ST.npc) dot(n.x, n.y, 4.5, [0.55, 0.85, 1], [0.3, 0.6, 0.95]);
      if (ST.resc && ST.resc.loc === ST.loc) { const RS = ST.resc, bl = RS.st === 'wait' ? 0.5 + 0.5 * Math.sin(t * 7) : 1;   /* the survivor (step 7): blinks while waiting */
        L.glow(px(RS.x), py(RS.y), 20 * k, [1, 0.9, 0.3], 0.8 * bl, 3); dot(RS.x, RS.y, 5.5, [1, 0.92, 0.35], [0.95, 0.7, 0.1]); }
      dot(ST.dog.x, ST.dog.y, 4, [0.95, 0.75, 0.4], [0.8, 0.55, 0.25]);
      L.glow(px(ST.x), py(ST.y), 18 * k, [1, 1, 1], 0.6, 3); dot(ST.x, ST.y, 6, [1, 1, 1], [0.85, 0.9, 1]); };
    { const MW = 360, MH = Math.round(MW * (V.WORLD.y1 - V.WORLD.y0) / (V.WORLD.x1 - V.WORLD.x0)), mx = W - SAFE - MW, my = 24;
      const Wd = V.WORLD, zw = Math.min(Wd.x1 - Wd.x0, 2600), zh = zw * MH / MW, zx = Math.max(Wd.x0, Math.min(Wd.x1 - zw, ST.x - zw / 2)), zy = Math.max(Wd.y0, Math.min(Wd.y1 - zh, ST.y - zh / 2));
      drawMap(mx, my, MW, MH, 1, { x0: zx, y0: zy, x1: zx + zw, y1: zy + zh });   // raids: a window round the hero, twice closer than the whole map (willy.md §13z)
      /* pause button left of the minimap */
      { const b = SIM.PAUSE_BTN; L.shadow(b.x, b.y + 5, b.r, b.r, 0.3); L.rrect(b.x - b.r, b.y - b.r, 2 * b.r, 2 * b.r, b.r, [0.22, 0.15, 0.1], [0.1, 0.07, 0.05], 0.75);
        L.ring(b.x, b.y, b.r, b.r, [1, 1, 1], 0.5, 0.08); L.rrect(b.x - 15, b.y - 17, 10, 34, 3, [1, 0.96, 0.85], [1, 0.96, 0.85], 1); L.rrect(b.x + 5, b.y - 17, 10, 34, 3, [1, 0.96, 0.85], [1, 0.96, 0.85], 1); }
      { const coins = String(ST.bank + ST.coins);
        const y = B.bag.y;
        L.rrect(W - 596, y - 46, 500, 92, 32, [0.23,0.16,0.10], [0.08,0.05,0.04], 0.68);
        for (const dx of [455,312]) L.rrect(W - dx, y - 25, 2, 50, 1, [1,0.84,0.53], undefined, 0.4);
        L.sprite('coin', W - 299, y - 24, { w: 48, h: 48 });
        L.text(coins, W - SAFE, y, Math.min(38, 206 / Math.max(1, coins.length)), 1);
      } }
    if (ST.hp <= 0) L.label('down', T('down'), W / 2, H / 2 - 120, { size: 64, al: 0.5 });
    { const e = ST.ev.find((q) => q.k === 'found'); const a = e ? GT - e.t : 9;
      if (a >= 0 && a < 3.5) { const al = Math.min(1, a / 0.2) * Math.min(1, (3.5 - a) / 0.5), A = ASSETS.shotgun, w = 260 * (1 + 0.2 * Math.max(0, 1 - a / 0.25));
        L.glow(W / 2, H / 2 - 230, 240, [1, 0.8, 0.35], 0.4 * al, 3); L.sprite('shotgun', W / 2 - w / 2, H / 2 - 230 - w * A.h / A.w / 2, { w, h: w * A.h / A.w, u: { alpha: al } });
        L.label('found', T('sg_found'), W / 2, H / 2 - 110, { size: 72, al: 0.5, a: al, col: '#ffe27a' });
        L.label('found2', T('sg_found2'), W / 2, H / 2 - 45, { size: 34, al: 0.5, a: al }); } }
    if (ST.clearT >= 0 && GT - ST.clearT < 5) L.label('done', T('farm_done'), W / 2, H / 2 - 200, { size: 80, al: 0.5, col: '#ffe27a' });
    // bottom right: FIRE (pressed look while held); RELOAD with the magazine; medkit and food quick slots
    const F = SIM.FIRE_BTN, held = ST.firing, rel = ST.relT > 0;
    let combatHud = true;
    const control = (b, focus) => {
      if (!combatHud) return;
      const size = S.controls?.size ?? 0.9, alpha = S.controls?.alpha ?? 0.85;
      const main = b === F;
      G.control = { x: b.x, y: b.y, scale: main ? 1 : size,
        alpha: focus ? 1 : main ? Math.max(0.85, alpha) : alpha * (held ? 0.72 : 1) };
    };
    control(F, held);
    L.shadow(F.x, F.y + 10, F.r * 1.05, F.r * 1.05, 0.35);
    L.ring(F.x, F.y, F.r, F.r, held ? [1, 0.75, 0.35] : [1, 1, 1], held ? 0.95 : 0.6, 0.1);
    L.glow(F.x, F.y, F.r * 0.95, held ? [1, 0.45, 0.2] : [0.8, 0.3, 0.2], held ? 0.55 : 0.25, 2);
    L.label('fire', T(ST.wpn === 'bat' ? 'hit' : 'fire'), F.x, F.y, { size: 46, al: 0.5, a: held ? 1 : 0.85 });
    const btn = (b, on, glow) => { control(b, glow || (b === B.band && ST.bleed > GT) || (b === B.med && ST.hp < SIM.maxHP(ST) * 0.45) || (b === B.reload && rel));
      L.shadow(b.x, b.y + 6, b.r, b.r, 0.3); L.rrect(b.x - b.r, b.y - b.r, 2 * b.r, 2 * b.r, b.r, [0.22, 0.15, 0.1], [0.1, 0.07, 0.05], on ? 0.75 : 0.45);
      L.ring(b.x, b.y, b.r, b.r, [1, 1, 1], on ? 0.55 : 0.25, 0.08); if (glow) L.glow(b.x, b.y, b.r, glow, 0.35, 2); };
    const fw = SIM.FA(ST), mag = fw === 'sg' ? K.SG.mag : SIM.gunOf(ST).mag, gunIc = SIM.gunOf(ST).kind && SIM.gunOf(ST).kind !== 'pistol' && ASSETS['g_' + SIM.gunOf(ST).kind] ? 'g_' + SIM.gunOf(ST).kind : 'pistol', am = fw === 'sg' ? ST.sgAmmo : ST.ammo;
    { const b = B.reload, low = (fw === 'sg' ? am + ST.shells <= 2 : am <= 3) && !rel; btn(b, ST.wpn !== 'bat', low ? [1, 0.5, 0.2] : null);
      if (rel) { const q = 1 - ST.relT / (ST.relDur || SIM.gunOf(ST).reload); L.rrect(b.x - 54, b.y + 26, 108, 16, 8, dim, dim, 0.8); L.rrect(b.x - 51, b.y + 29, 102 * q, 10, 5, [1, 0.85, 0.4], [0.9, 0.6, 0.2], 1);
        L.label('rel_t', T('reloading'), b.x, b.y - 10, { size: 26, al: 0.5 }); }
      else if (fw === 'gun' && SIM.gunOf(ST).flame) { const F = SIM.gunOf(ST).flame, hot = GT < (ST.ohT || -9), q = hot ? (ST.ohT - GT) / F.cool : (ST.heat || 0) / F.heat;   /* the flamethrower: a heat bar, not rounds */
        L.label('rel_t', T(hot ? 'overheat' : 'heat'), b.x, b.y - 26, { size: 28, al: 0.5, a: 0.85, col: hot ? '#ff8a4a' : '#fff4d8' }); L.rrect(b.x - 54, b.y + 6, 108, 20, 10, dim, dim, 0.8);
        L.rrect(b.x - 51, b.y + 9, 102 * Math.min(1, q), 14, 7, hot ? [1, 0.35, 0.15] : [1, 0.75, 0.25], hot ? [0.8, 0.2, 0.1] : [0.9, 0.5, 0.15], 1); }
      else { L.label('rel_t', T('reload'), b.x, b.y - 28, { size: 28, al: 0.5, a: 0.85 }); L.label('ammo', am + ' / ' + (fw === 'sg' ? ST.shells : '∞'), b.x, b.y + 16, { size: 42, al: 0.5, col: low ? '#ff9a5a' : '#fff4d8' }); } }
    /* weapon condition under RELOAD: pistol and bat wear bars (willy.md §8a) */
    { const b = B.reload, bar = (y, c, lab) => { const col = c > 0.5 ? [0.5, 0.9, 0.4] : c > 0.25 ? [1, 0.8, 0.3] : [1, 0.35, 0.25];
        const ic = lab === 'GUN' ? gunIc : lab === 'SG' ? 'shotgun' : 'bat', A = ASSETS[ic], iw = ic === 'pistol' ? 40 : 64;
        L.sprite(ic, 0, 0, { m: M.of(M.t(b.x - 92, y + 7)), w: iw, h: iw * A.h / A.w, pivot: [iw / 2, iw * A.h / A.w / 2] });
        L.rrect(b.x - 58, y, 116, 14, 7, dim, dim, 0.8); L.rrect(b.x - 56, y + 2, 112 * Math.max(0.03, c), 10, 5, col, col, 1); };
      bar(b.y - b.r - 52, fw === 'sg' ? ST.sgCond : ST.cond, fw === 'sg' ? 'SG' : 'GUN'); bar(b.y - b.r - 30, ST.batCond, 'BAT'); }
    /* SWAP: shows the weapon you switch to */
    { const b = B.swap, nx = ST.wpn === 'gun' ? (ST.hasSg ? 'shotgun' : 'bat') : ST.wpn === 'sg' ? 'bat' : gunIc, A = ASSETS[nx], iw = nx === 'pistol' ? 86 : 120;
      btn(b, true, ST.wpn === 'bat' ? [1, 0.7, 0.3] : null);
      L.sprite(nx, 0, 0, { m: M.of(M.t(b.x, b.y - 8), M.r(nx === 'bat' ? -0.5 : 0)), w: iw, h: iw * A.h / A.w, pivot: [iw / 2, iw * A.h / A.w / 2] });
      L.label('swap', T('swap'), b.x, b.y + 42, { size: 28, al: 0.5, a: 0.9 }); }
    /* THROW (willy.md §13y): the chosen throwable and how many; the arrow picks the next kind; hidden while the belt is empty */
    if (SIM.THR && !ST.menu && !ST.mapOpen) { const th = ST.thr || {}, ks = SIM.THR.KINDS, tot = ks.reduce((m, k) => m + (th[k] || 0), 0);
      if (tot > 0) { const b = B.throw, k = (th[ST.thrSel] || 0) > 0 ? ST.thrSel : ks.find((q) => (th[q] || 0) > 0), A = ASSETS['th_' + k], cd = GT - (ST.thrT || -9) < 0.35;
        const fresh = ST.ev.some((e) => e.k === 'collect' && e.item === 'thr' && GT - e.t < 0.6);
        btn(b, !cd, k === 'acid' ? [0.5, 1, 0.3] : [1, 0.55, 0.2]);
        if (A) { const ih = 84 * (fresh ? 1.12 : 1), iw = ih * A.w / A.h; L.sprite('th_' + k, b.x - iw / 2, b.y - 12 - ih / 2, { w: iw, h: ih, u: { alpha: cd ? 0.5 : 1 } }); }
        L.rrect(b.x + 30, b.y - 70, 54, 44, 16, [0.95, 0.85, 0.6], [0.7, 0.5, 0.3], 1); L.text(String(th[k] || 0), b.x + 57, b.y - 48, 38, 0.5);   /* the count top right, the label inside: never on each other */
        L.label('thr', T('throw'), b.x, b.y + 44, { size: 28, al: 0.5, a: 0.95 });
        if (ks.filter((q) => (th[q] || 0) > 0).length > 1) { const n2 = B.tnext; btn(n2, true);
          L.label('tnx', '›', n2.x + 2, n2.y - 5, { size: 64, al: 0.5, col: '#fff4d8' }); } } }
    G.control = null;
    if (!ST.place) {
      const quickSlot = (b, icon, count, urgent) => {
        control(b, urgent);
        const a = ASSETS[icon], k = 72 / Math.max(a.w, a.h);
        L.rrect(b.x - 65, b.y - 52, 130, 104, 30, urgent ? [0.65,0.17,0.12] : [0.23,0.16,0.10], [0.08,0.05,0.04], count ? 0.82 : 0.45);
        L.sprite(icon, b.x - 19 - a.w*k/2, b.y - a.h*k/2, { w:a.w*k, h:a.h*k, u:{alpha:count ? 1 : 0.38} });
        L.text(String(count), b.x + 36, b.y, count > 99 ? 25 : 36, 0.5);
      };
      quickSlot(B.band, 'bandage', ST.band || 0, ST.bleed > GT);
      quickSlot(B.med, 'medkit', ST.med, ST.hp < SIM.maxHP(ST) * 0.45);
      quickSlot(B.food, 'food', ST.food, false);
    }
    G.control = null;
    combatHud = false;
    if (ST.bleed > GT) { const pu = 0.6 + 0.4 * Math.sin(GT * 7);   /* bleeding (willy.md §13v): a red drop by the health bar, the bandage button glows */
      if (!ST.place) L.glow(B.band.x, B.band.y, 110, [1, 0.2, 0.15], 0.35 * pu, 2.2);
      L.rrect(552, 36, 26, 36, 13, [0.9, 0.12, 0.1], [0.55, 0.05, 0.05], 0.95); L.rrect(558, 32, 14, 14, 7, [0.9, 0.12, 0.1], [0.9, 0.12, 0.1], 0.95);
      L.label('bleed', T('bleeding'), 588, 56, { size: 24, al: 0, a: 0.6 + 0.4 * pu, col: '#ff8a7a' }); }
    // Shared inventory strip below the minimap.
    {
      const capacity = (b, icon, n, cap) => {
        const a = ASSETS[icon], gear = b === B.gear;
        const got = ST.ev.some(e => e.k === 'collect' && GT - e.t < 0.6 && (gear ? e.gear : SIM.MATS.includes(e.item)));
        const k = (got ? 69 : 62) / Math.max(a.w, a.h);
        if (gear) {
          const best = (ST.pocket || []).reduce((m, it) => Math.max(m, it.rar), -1);
          if (best >= 2) L.glow(b.x - 30, b.y, 44, SIM.GEAR.RAR[best].col, 0.45, 2);
        }
        L.sprite(icon, b.x - 30 - a.w*k/2, b.y - a.h*k/2, { w:a.w*k, h:a.h*k });
        L.label('capacity_' + icon, n + '/' + cap, b.x + 27, b.y, { size: 29, al: 0.5, col:n >= cap ? '#ff9675' : '#fff2ce' });
      };
      capacity(B.bag, 'backpack', SIM.bagSlots(ST), SIM.bagCap(ST).slots);
      if (SIM.GEAR) capacity(B.gear, 'g_armyhelm', (ST.pocket || []).length, SIM.GEAR.POCKET);
    }
    /* the BUILD button (opens the build menu) and, while placing, PLACE / CANCEL (willy.md §13p) */
    if (!ST.menu && SIM.workOn && SIM.workOn(ST)) { const b = SIM.WORK_BTN, fr = SIM.idle(ST).length, open = SIM.JOBS.some((id) => SIM.crew(ST, id).length < SIM.slotsOf(ST, id));   /* WORKERS (willy.md §14.3а) */
      btn(b, true, fr && open ? [0.55, 0.9, 1] : null); if (RIGS.s_builder) L.inked(() => rig('s_builder', b.x, b.y + 4, 66, 1, { p: 0, run: 0, cyc: cycOf('s_builder', HCYC), lift: 0, lean: 0, aim: null, arm: 0, u: { tint: [1, 1, 1, 0] }, id: 'wbtn' }), { r: 1.2, col: INK });
      L.label('wbtn', T('workers'), b.x, b.y + 34, { size: 24, al: 0.5 });
      if (fr && open) { L.rrect(b.x + 26, b.y - 58, 40, 40, 20, [1, 0.45, 0.3], [0.8, 0.25, 0.15], 1); L.label('wbn', String(fr), b.x + 46, b.y - 38, { size: 26, al: 0.5, col: '#fff' }); } }
    if (SIM.editOn && SIM.editOn(ST)) { const b = SIM.EDIT_BTN; btn(b, true, [0.6, 0.85, 1]); L.label('ed_btn', 'EDIT', b.x, b.y, { size: 26, al: 0.5 }); }
    if (!ST.menu && !ST.mapOpen && !ST.travel) { if (SIM.buildOn(ST)) { const b = SIM.BUILD_BTN, A = ASSETS.build_plot, iw = 92, ih = iw * A.h / A.w; btn(b, true, [1, 0.8, 0.35]);
        L.sprite('build_plot', b.x - iw / 2, b.y - 10 - ih / 2, { w: iw, h: ih }); L.label('bbtn', T('build'), b.x, b.y + 34, { size: 28, al: 0.5 });
        if (SIM.buildGoal(ST)) { const k = 0.5 + 0.5 * Math.sin(ST.t * 6); L.ring(b.x, b.y, b.r + 14 + 8 * k, b.r + 4 + 8 * k, [1, 0.85, 0.3], 0.6 + 0.4 * k, 0.1);   // the build quest points at BUILD (willy.md §13ud)
          L.label('bgoal', T('g_build') + '  ◀', b.x + b.r + 30 + 10 * k, b.y, { size: 30, al: 0, col: '#ffe27a', out: '#3a2418' }); } }
      if (ST.place) { const pb = SIM.PLACE_BTN, cb = SIM.CANCEL_BTN, ok = ST.place.ok && !(ST.buildT || []).length;
        btn(pb, ok, ok ? [0.5, 1, 0.45] : null); L.label('plc', T('place'), pb.x, pb.y, { size: 30, al: 0.5, a: ok ? 1 : 0.55 });
        btn(cb, true); L.label('cnl', T('cancel'), cb.x, cb.y, { size: 26, al: 0.5 });
        L.label('plh', T(ST.place.ok ? 'place_hint' : SIM.buildZone && !SIM.buildZone(ST, ST.place.x, ST.place.y, 100) ? 'place_zone' : 'place_no'), W / 2, H - 260, { size: 32, al: 0.5, col: ST.place.ok ? '#fff4d8' : '#ff9a7a' });
        L.label('pln', T('n_' + ST.place.id), W / 2, 150, { size: 44, al: 0.5, col: '#ffe27a' }); } }
    /* context buttons: MAP at the truck, BUILD on a plot, SHELLS / REPAIR at the workshop */
    if (ST.ctx && !ST.mapOpen && !ST.travel) { const c = ST.ctx, b1 = B.act1, b2 = B.act2;
      const big = (b, label, sub, on, icon) => { btn(b, on, on ? [1, 0.8, 0.35] : null);
        if (icon) { const A = ASSETS[icon], iw = 70, ih = iw * A.h / A.w; L.sprite(icon, b.x - iw / 2, b.y - 18 - ih / 2, { w: iw, h: ih, u: { alpha: on ? 1 : 0.5 } }); }
        L.label('a_' + b.x, label, b.x, b.y + (icon ? 26 : 0), { size: 28, al: 0.5, a: on ? 1 : 0.6 });
        if (sub) L.label('s_' + b.x, sub, b.x, b.y + b.r + 22, { size: 22, al: 0.5, a: 0.9, col: on ? '#fff4d8' : '#ff9a7a' }); };
      const cost = (o) => Object.keys(o).length ? Object.keys(o).map((k) => o[k] + ' ' + T('m_' + k)).join(' · ') : T('free');
      if (c.k === 'map') big(b1, T('map'), null, true, 'truck_home');
      if (c.k === 'locked') L.label('ctx', T('truck_locked'), W / 2, H / 2 + 160, { size: 34, al: 0.5, col: '#ffd9a0' });
      if (c.k === 'build') { const p = V.PLOTS.find((q) => q.id === c.id); big(b1, c.busy ? '...' : c.other ? T('busy_b') : T('build'), c.other ? T('onebuild') : cost(p.cost), c.ok && !c.busy, p.id);
        L.label('ctx', T('plot_' + c.id), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      if (c.k === 'upgrade') { big(b1, T('upgrade'), cost(c.cost || K.BASE.up), c.ok, 'bld_home' + Math.min(3, SIM.homeLv(ST) + 1)); L.label('ctx', T('base_lv') + ' ' + (ST.baseLv || 1) + ' → ' + ((ST.baseLv || 1) + 1), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' });
        L.label('ctx2', (ST.baseLv || 1) >= 4 ? T('up_hint4', { n: (ST.baseLv || 1) + 1, d: 2 * ((ST.baseLv || 1) + 1) }) : T((ST.baseLv || 1) === 1 ? 'up_hint' : 'up_hint' + Math.min(3, SIM.homeLv(ST) + 1)), W / 2, H / 2 - 70, { size: 26, al: 0.5 }); }
      if ((c.k === 'upgrade' && c.turn) || c.k === 'hturn') big(c.k === 'hturn' ? b1 : b2, T('turn'), '', 1, null);   /* TURN Willy's home by 45° (willy.md §13yb) */
      /* building level 2 (willy.md §13k): an UPGRADE button above the others, the level in the title */
      const upB = (b, id) => { if (!c.up) return; big(b, c.ubusy ? '...' : c.uother ? T('busy_b') : T('upgrade'), c.uother ? T('onebuild') : cost(c.ucost), c.uok, null);
        L.label('ctx2', T(c.lv >= 2 && /^(workshop|hospital|garden)$/.test(id) ? 'up_more' : 'up_' + id), W / 2, H / 2 - 195, { size: 26, al: 0.5 }); };   // past level 2: the E6 levels (willy.md §14.6а)
      const title = (id) => L.label('ctx', T('n_' + id) + '  ' + T('lv_s') + ' ' + c.lv + (c.up && c.k === 'bup' ? ' → ' + (c.lv + 1) : ''), W / 2, H / 2 - (c.up && c.k === 'bup' ? 240 : 120), { size: 40, al: 0.5, col: '#ffe27a' });
      if (c.k === 'work' || c.k === 'mac') { big(b1, T('mac_b'), c.fleft > 0 ? T('repairing') + ' ' + Math.ceil(c.fleft) + ' ' + T('sec') : T('mac_sub'), true, 'shotgun');   // MAC: the workshop window (willy.md §13v)
        if (c.k === 'work') { title('workshop'); } }
      if (c.k === 'doc') big(b1, T('doc_b'), T('doc_sub'), true, 'medkit');
      if (c.k === 'ladder' || c.k === 'pump') { big(b1, c.busy ? '...' : c.other ? T('busy_b') : T(c.k === 'ladder' ? 'fix_ladder' : 'fix_pump'), c.other ? T('onebuild') : cost(c.cost) + ' · ' + c.dur + ' ' + T('sec'), c.ok && !c.busy, c.k === 'ladder' ? 'ladder' : null);   /* the water tower (willy.md §14.4а) */
        L.label('ctx', T('n_tower'), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      if (c.k === 'part') { big(b1, T('install'), T('part_' + c.id), 1, 'part_' + c.id); L.label('ctx', T('ch_title', { n: c.n }), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }   /* willy.md §14.5а */
      if (c.k === 'finale') { big(b1, T('great_b'), T('great_sub'), 1, 'radio'); L.label('ctx', T('great_t'), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      if (c.k === 'onair') { big(b1, T('broadcast'), c.ok ? T('onair_sub') : T('need_' + c.why), !!c.ok, 'radio'); L.label('ctx', T('n_radio'), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      if (c.k === 'hosp') { big(b1, T('doc_b'), c.hleft > 0 ? T('healing') + ' ' + Math.ceil(c.hleft) + ' ' + T('sec') : T('doc_sub'), true, 'medkit');   // DOC: the hospital window
        title('hospital'); if (ST.hospMed && ST.hospMed.n) L.label('ctx3', '+' + ST.hospMed.n + ' ' + T('m_med'), W / 2, H / 2 + 200, { size: 30, al: 0.5, col: '#8dff8a' }); }
      if (c.k === 'bup') { upB(b1, c.id); title(c.id); }
      if (c.k === 'fence' && c.gate) { big(b1, c.busy ? '...' : c.other ? T('busy_b') : T('build'), c.other ? T('onebuild') : cost(c.cost) + ' · ' + K.FENCE.time + ' ' + T('sec'), c.ok && !c.busy, null);
        L.label('ctx', T('n_gate'), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      else if (c.k === 'fence') { big(b1, c.busy ? '...' : c.other ? T('busy_b') : T('build'), c.other ? T('onebuild') : cost(c.cost) + ' · ' + K.FENCE.time + ' ' + T('sec'), c.ok && !c.busy, null);
        L.label('ctx', T('n_fence'), W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); }
      if (c.k === 'clean') { big(b1, T('clear_b'), c.give ? '+1 ' + T('m_' + c.give) : T('tidy'), true, null);
        L.ring(sx(c.x), sy(c.y) - 6, c.n[0] === 'j' ? 46 : 80, c.n[0] === 'j' ? 18 : 30, [1, 0.9, 0.5], 0.6 + 0.25 * Math.sin(GT * 6), 0.12); }
      if (c.k === 'frep') { big(b1, c.busy ? '...' : c.other ? T('busy_b') : T('repair'), c.other ? T('onebuild') : cost(c.cost) + ' · ' + Math.ceil(c.dur) + ' ' + T('sec'), c.ok && !c.busy, null);
        L.label('ctx', T('n_fence') + '  ' + Math.round(c.hp) + '%', W / 2, H / 2 - 120, { size: 40, al: 0.5, col: '#ffe27a' }); } }
    /* the map from the truck's hood (willy.md §13j, 5a): the painted county map with a pin per location; tap a pin → the briefing (5b) */
    if (ST.mapOpen && SIM.pinMode) { const R = SIM.MAP_RECT, PAPER = [0.96, 0.9, 0.76], INKC = '#3a2418';
      if (L.qaReset) L.qaReset();                                           // the map covers the HUD: qa.mjs checks only what is visible from here
      L.rrect(0, 0, W, H, 0, [0.07, 0.05, 0.04], [0.04, 0.03, 0.02], 0.9);
      if (ASSETS[SIM.RAID.MAP]) L.sprite(SIM.RAID.MAP, R.x, R.y, { w: R.w, h: R.h }); else L.rrect(R.x, R.y, R.w, R.h, 20, PAPER, [0.85, 0.78, 0.6], 1);
      for (const id in SIM.RAID.PINS) { const P = SIM.RAID.PINS[id], A = P.art && ASSETS[P.art]; if (!A) continue; const w = P.aw * R.w, h = w * A.h / A.w;   /* places painted after the map (willy.md §13x): their own little picture on it */
        L.shadow(R.x + P.u * R.w + w * 0.08, R.y + P.v * R.h + h * 0.08, w * 0.5, h * 0.16, 0.35); L.sprite(P.art, R.x + P.u * R.w - w / 2, R.y + P.v * R.h - h * 0.72, { w, h }); }
      const plate = (id, s, x, y, size, col) => { const w = L.labelW(id, s, { size }) + 34; L.rrect(x - w / 2, y - size * 0.75, w, size * 1.5, size * 0.6, [1, 0.97, 0.88], [0.9, 0.82, 0.62], 0.92); L.label(id, s, x, y, { size, al: 0.5, col, out: '#fff4d8' }); };
      plate('maptitle', T('map_title'), R.x + R.w * 0.2, R.y + R.h * 0.075, 52, INKC);
      const need0 = (id) => SIM.farmNeed && SIM.farmNeed(ST, id);
      for (const c of SIM.mapCards()) { const here = c.id === ST.loc, info = SIM.raidInfo(ST, c.id), home = SIM.LOCS[c.id].home, lock = info.locked;
        const shake = ST.ev.some((e) => e.k === 'locked' && e.id === c.id && GT - e.t < 0.3) ? 6 * Math.sin(GT * 70) : 0, x = c.x + shake, y = c.y, pulse = 0.5 + 0.5 * Math.sin(t * 4 + c.x);
        const col = here ? [1, 1, 1] : lock ? [0.6, 0.58, 0.55] : home ? [0.45, 0.9, 0.5] : [1, 0.82, 0.3], dk = col.map((q) => q * 0.6);
        if (!lock && !here) L.glow(x, y, 80 + 14 * pulse, col, 0.45 + 0.2 * pulse, 2.5);
        L.shadow(x + 3, y + 6, 26, 12, 0.5); L.rrect(x - 22, y - 22, 44, 44, 22, col, dk, 1); L.ring(x, y, 27, 27, here ? [1, 0.85, 0.3] : [0.23, 0.14, 0.09], 0.95, 0.16);
        const ly = c.label === 'up' ? y - 104 : y + 66, sub = here ? T('you_are_here') : lock ? T('locked') : home ? T('home') : info.visited ? T('cleared_pct', { n: info.pct }) : info.total + ' ' + T('zombies');
        if (!ST.brief) { plate('pn' + c.id, c.name, x, ly, 30, INKC); plate('ps' + c.id, sub, x, ly + 42, 22, lock ? '#7a5a4a' : here ? '#5a4a3a' : '#7a2a1a'); }
        if (ST.sos && ST.sos.loc === c.id && !ST.brief) { const k = 0.5 + 0.5 * Math.sin(t * 8), ny = c.label === 'up' ? y + 62 : y - 70;   /* an SOS call (willy.md §14.4а) */
          L.glow(x, y, 90 + 20 * k, [1, 0.3, 0.2], 0.4 + 0.3 * k, 2.5); L.rrect(x - 50, ny - 24 - (need0(c.id) ? 54 : 0), 100, 48, 24, [0.95, 0.25, 0.2], [0.65, 0.1, 0.08], 0.9 + 0.1 * k);
          L.label('psos' + c.id, 'SOS', x, ny - (need0(c.id) ? 54 : 0), { size: 28, al: 0.5, col: '#fff' }); }
        const need = SIM.farmNeed ? SIM.farmNeed(ST, c.id) : null;   /* the farm is short of it: go here (willy.md §14.3а) */
        if (need && !ST.brief && !lock) { const k = 0.5 + 0.5 * Math.sin(t * 5), ny = c.label === 'up' ? y + 62 : y - 70; L.rrect(x - 74, ny - 24, 148, 48, 24, need === 'food' ? [0.6, 0.95, 0.45] : [0.5, 0.82, 1], need === 'food' ? [0.3, 0.6, 0.2] : [0.2, 0.5, 0.8], 0.85 + 0.15 * k);
          itemIcon(need, x - 44, ny, 34); L.label('pneed' + c.id, T(need === 'food' ? 'need_food' : 'need_water'), x + 14, ny, { size: 24, al: 0.5, col: '#1e2a14' }); } }   /* labels hide under the briefing */
      const cb = SIM.MAP_CLOSE; btn(cb, true); L.label('mclose', '×', cb.x, cb.y, { size: 60, al: 0.5 });
      /* the briefing panel */
      if (ST.brief) { const info = SIM.raidInfo(ST, ST.brief), P = SIM.BRIEF.panel, x0 = P.x - P.w / 2, y0 = P.y - P.h / 2, RW = SIM.RAID.WARN, lx = x0 + 60, rx = x0 + 580;
        L.rrect(0, 0, W, H, 0, [0, 0, 0], [0, 0, 0], 0.35); L.shadow(P.x, P.y + P.h / 2, P.w / 2, 40, 0.5);
        L.rrect(x0, y0, P.w, P.h, 34, PAPER, [0.88, 0.8, 0.6], 1); L.rrect(x0 + 40, y0 + 112, P.w - 80, 4, 2, [0.55, 0.42, 0.3], [0.55, 0.42, 0.3], 0.6);
        L.label('b_name', info.name, P.x, y0 + 64, { size: 58, al: 0.5, col: INKC, out: '#fff4d8' });
        const row = (id, s, x, y, size = 32, col = INKC) => L.label(id, s, x, y, { size, al: 0, col, out: '#fff4d8' });
        row('b_dg', T('danger'), lx, y0 + 168);
        for (let i = 0; i < 4; i++) L.rrect(lx + 200 + i * 40, y0 + 154, 28, 28, 14, i < info.tier ? [0.9, 0.25, 0.2] : [0.8, 0.74, 0.62], i < info.tier ? [0.65, 0.1, 0.08] : [0.7, 0.64, 0.52], 1);
        row('b_z', T('b_zombies', { n: info.alive, m: info.total }), lx, y0 + 222);
        row('b_c', info.visited ? T('cleared_pct', { n: info.pct }) : T('b_new'), lx, y0 + 276);
        row('b_k', T('b_cont', { n: info.contLeft, m: info.cont }), lx, y0 + 330);
        if (info.boss) row('b_bs', info.boss.dead ? T('b_boss_dead') : T('b_boss', { name: T('boss_' + info.boss.t) }), lx, y0 + 384, 30, info.boss.dead ? '#3f7a2a' : '#a03a2a');   // willy.md §13j 6d
        row('b_m', T('b_more'), lx, y0 + 440, 30);
        info.focus.forEach((k, i) => itemIcon(k, lx + 40 + i * 120, y0 + 504, 64));
        row('b_w', T('b_with'), rx, y0 + 168);
        [['med', ST.med], ['food', ST.food], ...(ST.hasSg ? [['shells', ST.shells + ST.sgAmmo]] : [])].forEach(([k, n], i) => { itemIcon(k, rx + 34 + i * 140, y0 + 236, 54);
          L.label('bw' + k, '×' + n, rx + 70 + i * 140, y0 + 238, { size: 32, al: 0, col: n > 0 ? INKC : '#b04030', out: '#fff4d8' }); });
        const wbar = (ic, c, y) => { const A = ASSETS[ic], iw = ic === 'pistol' ? 46 : 70, cl = c > 0.5 ? [0.45, 0.8, 0.35] : c > RW.cond ? [0.95, 0.75, 0.25] : [0.9, 0.3, 0.2];
          L.sprite(ic, rx + 40 - iw / 2, y - iw * A.h / A.w / 2, { w: iw, h: iw * A.h / A.w }); L.rrect(rx + 100, y - 9, 300, 18, 9, [0.35, 0.28, 0.22], [0.35, 0.28, 0.22], 0.8);
          L.rrect(rx + 102, y - 7, 296 * Math.max(0.03, c), 14, 7, cl, cl, 1); };
        wbar('pistol', ST.cond, y0 + 306); if (ST.hasSg) wbar('shotgun', ST.sgCond, y0 + 346); wbar('bat', ST.batCond, y0 + (ST.hasSg ? 386 : 346));
        const warns = [ST.cond < RW.cond || (ST.hasSg && ST.sgCond < RW.cond) ? 'w_worn' : null, ST.hasSg && ST.shells + ST.sgAmmo === 0 ? 'w_noshells' : null, ST.hp < RW.hp ? 'w_hp' : null].filter(Boolean);
        warns.forEach((k, i) => row('bx' + i, T(k), rx, y0 + 440 + i * 38, 26, '#b0502a'));
        { const dl = SIM.daysLeft && SIM.daysLeft(ST); if (dl) { const low = dl.food < 1 || dl.water < 1;   /* Home's stock (willy.md §14.2а) */
          row('b_home', T('b_home', { f: dl.food, w: dl.water }), rx, y0 + 440 + warns.length * 38, 26, low ? '#b0302a' : '#3f7a2a'); } }
        if (info.locked) L.label('b_lock', T('locked') + ': ' + T('need_clear', { n: Math.round(SIM.LOOT.K.UNLOCK * 100) }) + ' ' + SIM.LOCS[info.locked].name, P.x, y0 + 572, { size: 28, al: 0.5, col: '#a03a2a', out: '#fff4d8' });
        const bb = (b, label, on, c0, c1) => { L.shadow(b.x, b.y + b.h / 2, b.w / 2, 16, 0.4); L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 30, on ? c0 : [0.62, 0.6, 0.56], on ? c1 : [0.5, 0.48, 0.45], 1);
          L.label('bb' + label, label, b.x, b.y, { size: 46, al: 0.5, a: on ? 1 : 0.7 }); };
        bb(SIM.BRIEF.back, T('back'), true, [0.7, 0.55, 0.4], [0.5, 0.37, 0.25]); bb(SIM.BRIEF.go, T('go'), !info.locked, [0.45, 0.8, 0.35], [0.25, 0.58, 0.2]); } }
    else if (ST.mapOpen) { L.rrect(0, 0, W, H, 0, [0.05, 0.04, 0.03], [0.05, 0.04, 0.03], 0.72);
      L.label('maptitle', T('map_title'), W / 2, 270, { size: 64, al: 0.5, col: '#ffe27a' });
      for (const c of SIM.mapCards()) { const here = c.id === ST.loc, LV2 = SIM.LOCS[c.id], z = LV2.ZS.length, hw = c.w / 2, hh = c.h / 2, k = c.w / 380;
        const lock = SIM.lockedBy(ST, c.id), pct = Math.round(SIM.clearedOf(ST, c.id) * 100), shake = ST.ev.some((e) => e.k === 'locked' && e.id === c.id && GT - e.t < 0.3) ? 6 * Math.sin(GT * 70) : 0, cx2 = c.x + shake;
        L.shadow(cx2, c.y + hh - 10, hw, 30, 0.4); L.rrect(cx2 - hw, c.y - hh, c.w, c.h, 28 * k, here || lock ? [0.75, 0.7, 0.6] : [1, 0.95, 0.82], here || lock ? [0.6, 0.55, 0.45] : [0.88, 0.78, 0.58], 1);
        const ic = LV2.HOME ? 'bld_home1' : LV2.BARN ? 'barn' : 'truck', A = ASSETS[ic], iw = 250 * k, ih = iw * A.h / A.w; L.sprite(ic, cx2 - iw / 2, c.y - 70 * k - ih / 2, { w: iw, h: ih, u: { alpha: here || lock ? 0.5 : 1 } });
        /* every text on a card shrinks to fit its width (5 cards on a narrow phone; qa.mjs: no overlaps) */
        const fit = (id, s, y, size, o) => { const w = L.labelW(id, s, { size }), sz = w > c.w - 28 ? Math.floor(size * (c.w - 28) / w) : size; L.label(id, s, cx2, y, Object.assign({ size: sz, al: 0.5 }, o)); };
        fit('mc' + c.id, LV2.name, c.y + 90 * k, 36, { col: '#3a2418', out: '#fff4d8' });
        const sub = here ? T('you_are_here') : lock ? T('need_clear', { n: Math.round(SIM.LOOT.K.UNLOCK * 100) }) : LV2.home ? T('home') : pct > 0 ? T('cleared_pct', { n: pct }) : z + ' ' + T('zombies'), sc = here ? '#5a4a3a' : '#7a2a1a';
        fit('mz' + c.id, sub, c.y + 140 * k, 26, { col: sc, out: '#fff4d8' });
        if (lock) { fit('mn' + c.id, SIM.LOCS[lock].name, c.y + 140 * k + 30, 24, { col: sc, out: '#fff4d8' });
          fit('ml' + c.id, T('locked'), c.y - 70 * k, 40, { col: '#ffe27a', out: '#3a2418' }); } }
      const cb = SIM.MAP_CLOSE; btn(cb, true); L.label('mclose', '×', cb.x, cb.y, { size: 64, al: 0.5 }); }
    /* loading screen between locations, with a tip (willy.md §13d) */
    if (ST.travel) { const a = GT - ST.travel.t0, al = Math.min(1, a / 0.3) * Math.min(1, (2.4 - a) / 0.35);
      L.rrect(0, 0, W, H, 0, [0.12, 0.09, 0.06], [0.05, 0.04, 0.03], al);
      const to = SIM.LOCS[ST.travel.to], A = ASSETS.truck, iw = 360, ih = iw * A.h / A.w, bx = W / 2 - 300 + 600 * Math.min(1, a / 2.4);
      L.sprite('truck_home', bx - iw / 2, H / 2 - 40 - ih / 2 + 4 * Math.sin(a * 30), { w: iw, h: ih, u: { alpha: al } });
      L.label('ld1', T('driving_to'), W / 2, H / 2 - 260, { size: 34, al: 0.5, a: al });
      L.label('ld2', to ? to.name : '', W / 2, H / 2 - 200, { size: 64, al: 0.5, a: al, col: '#ffe27a' });
      const tips = T('tips').split('|'), tip = tips[Math.floor(ST.travel.t0 * 7) % tips.length];
      L.label('ld3', tip, W / 2, H / 2 + 170, { size: 32, al: 0.5, a: al, col: '#f4ead2' }); }
    /* LEVEL UP! (willy.md §13m): a banner in the middle of the screen for 2.2 s */
    { const lu = ST.ev.find((e) => e.k === 'lvlup' && GT >= e.t && GT - Math.max(e.t, ST.clearT >= 0 && ST.clearT <= e.t + 0.1 && e.t - ST.clearT < 5 ? ST.clearT + 5 : e.t) < 2.2);   /* after FARM CLEARED! if both come together */
      const t0 = lu ? Math.max(lu.t, ST.clearT >= 0 && ST.clearT <= lu.t + 0.1 && lu.t - ST.clearT < 5 ? ST.clearT + 5 : lu.t) : 0;
      if (lu && !ST.menu && GT >= t0) { const a = GT - t0, al = Math.min(1, a / 0.15) * Math.min(1, (2.2 - a) / 0.4), pop = 1 + 0.3 * Math.max(0, 1 - a / 0.2);
        L.glow(W / 2, H / 2 - 250, 360, [1, 0.85, 0.35], 0.35 * al, 2.5); L.label('lvup', T('lvl_up'), W / 2, H / 2 - 270, { size: 84 * pop, al: 0.5, a: al, col: '#ffd23a' });
        L.label('lvup2', T('lv_s') + ' ' + lu.lv + '  ·  ' + T('tap_lv'), W / 2, H / 2 - 195, { size: 32, al: 0.5, a: al }); } }
    /* tasks (willy.md §13n): the tracker under the health bar, and the NEW TASK / TASK COMPLETE toasts */
    const rewardOf = (q) => '+' + q.xp + ' XP' + (q.coins ? ', +' + q.coins + ' ' + T('coins_s') : '') + (q.mats ? Object.keys(q.mats).map((k) => ', +' + q.mats[k] + ' ' + T('m_' + k)).join('') : '');
    if (!FARM && !ST.mapOpen && !ST.travel && !ST.menu && SIM.raidInfo && SIM.LOCS[ST.loc] && !SIM.LOCS[ST.loc].lab) {   /* on a raid the task line is the raid's own goal, not the farm's (willy.md §13ac) */
      const P = SIM.QUEST_PANEL, x0 = P.x - P.w / 2, info = SIM.raidInfo(ST, ST.loc), rows = [[T('q_rsearch'), info.cont - info.contLeft, info.cont]];
      if (info.boss) rows.push([info.boss.dead ? T('b_boss_dead') : T('b_boss', { name: T('boss_' + info.boss.t) }), info.boss.dead ? 1 : 0, 1]);
      L.rrect(x0, P.y - P.h / 2, P.w, 22 + rows.length * 42, 16, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.55);
      rows.forEach(([lab, h, n], i) => { const y = P.y - P.h / 2 + 32 + i * 42, done = h >= n;
        L.rrect(x0 + 14, y - 12, 24, 24, 6, [1, 0.95, 0.82], [0.8, 0.68, 0.48], 0.95);
        if (done) { L.solid(x0 + 19, y - 1, 8, 4, [0.2, 0.5, 0.15], 0.8, 0, 2); L.solid(x0 + 23, y + 4, 14, 4, [0.2, 0.5, 0.15], -0.9, 0, 2); }
        L.label('rqt' + i, lab, x0 + 50, y, { size: 26, al: 0, col: done ? '#bff0a0' : '#fff4d8' });
        if (n > 1) L.label('rqp' + i, h + '/' + n, x0 + P.w - 16, y, { size: 26, al: 1, col: '#9fe6ff' }); }); }
    else if (!ST.mapOpen && !ST.travel && !ST.menu && ST.qdone) { const P = SIM.QUEST_PANEL, x0 = P.x - P.w / 2, act = SIM.activeQ(ST);
      if (act.length) { L.rrect(x0, P.y - P.h / 2, P.w, 22 + act.length * 42, 16, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.55);
        act.forEach((q, i) => { const [h, n] = q.prog(ST), y = P.y - P.h / 2 + 32 + i * 42, fresh = (ST.toasts || []).some((o) => o.id === q.id && o.k === 'new' && GT >= o.t && GT - o.t < 3.5);
          const rdy = (ST.qready || {})[q.id], pu = 0.5 + 0.5 * Math.sin(GT * 6);
          if (fresh) L.glow(x0 + 26, y, 40, [1, 0.85, 0.35], 0.5 + 0.3 * Math.sin(t * 8), 2.5);
          if (rdy) { L.glow(x0 + P.w / 2, y, P.w * 0.55, [0.5, 1, 0.4], 0.25 + 0.2 * pu, 2.2); L.rrect(x0 + 4, y - 19, P.w - 8, 38, 14, [0.4, 0.75, 0.3], [0.25, 0.55, 0.2], 0.85); }   // done: claim it
          L.rrect(x0 + 14, y - 12, 24, 24, 6, [1, 0.95, 0.82], [0.8, 0.68, 0.48], 0.95);
          if (rdy) { L.solid(x0 + 19, y - 1, 8, 4, [0.2, 0.5, 0.15], 0.8, 0, 2); L.solid(x0 + 23, y + 4, 14, 4, [0.2, 0.5, 0.15], -0.9, 0, 2); }   // a tick
          L.label('qt' + i, T('q_' + q.id), x0 + 50, y, { size: 26, al: 0, col: rdy ? '#fffbe8' : fresh ? '#ffe27a' : '#fff4d8' });
          if (rdy) { const cw2 = L.labelW('qcl', T('claim'), { size: 24 }) + 30, cx3 = x0 + P.w - 12 - cw2;
            L.rrect(cx3, y - 15, cw2, 30, 15, [1, 0.88, 0.4], [0.9, 0.6, 0.2], 1); L.label('qcl', T('claim'), cx3 + cw2 / 2, y, { size: 24, al: 0.5, col: '#4a2a10' }); }
          else if (n > 1) L.label('qp' + i, h + '/' + n, x0 + P.w - 16, y, { size: 26, al: 1, col: '#9fe6ff' }); }); } }
    { const o = (ST.toasts || []).find((q) => GT >= q.t && GT - q.t < 3.5), Q = o && SIM.QUESTS.find((q) => q.id === o.id);
      if (o && Q && !ST.menu && !ST.travel) { const a = GT - o.t, al = Math.min(1, a / 0.2) * Math.min(1, (3.5 - a) / 0.4), dy = -60 * Math.max(0, 1 - a / 0.25), y = 250 + dy, done = o.k === 'done' || o.k === 'ready', rdy = o.k === 'ready';
        const sub = rdy ? T('tap_claim') + ': ' + rewardOf(Q) : done ? T('reward') + ': ' + rewardOf(Q) : T('qi_' + o.id), w = Math.max(560, L.labelW('tsub', sub, { size: 24 }) + 80);
        L.shadow(W / 2, y + 62, w / 2, 20, 0.35 * al); L.rrect(W / 2 - w / 2, y - 58, w, 118, 28, done ? [0.85, 1, 0.75] : [1, 0.95, 0.8], done ? [0.55, 0.8, 0.45] : [0.9, 0.78, 0.5], 0.96 * al);
        L.label('thd', T(rdy ? 'task_done' : done ? 'reward_got' : 'new_task'), W / 2, y - 30, { size: 24, al: 0.5, a: al, col: done ? '#2f7a2a' : '#a0521a', out: '#fff4d8' });
        L.label('tti', T('q_' + o.id), W / 2, y + 4, { size: 40, al: 0.5, a: al, col: '#3a2418', out: '#fff4d8' });
        L.label('tsub', sub, W / 2, y + 40, { size: 24, al: 0.5, a: al, col: '#6a4a30', out: '#fff4d8' }); } }
    /* pause menu, new-game confirm, the big map (willy.md §13c) */
    if (ST.tip && !ST.menu) { const a = (ST.t || 0) - ST.tip.t, al = Math.max(0, Math.min(1, a * 3, (6.3 - a) * 2.5));   /* a first-time tip (willy.md §14.5а) */
      if (al > 0) { const txt = T('tip_' + ST.tip.k), tw = Math.min(1100, L.labelW('tipc', txt, { size: 30 }) + 120), ty = H - 330 + 14 * (1 - Math.min(1, a * 4));
        L.rrect(W / 2 - tw / 2, ty - 34, tw, 68, 20, [0.13, 0.1, 0.07], [1, 0.82, 0.4], 0.9 * al);
        L.label('tipq', '?', W / 2 - tw / 2 + 40, ty, { size: 38, al: 0.5, a: al, col: '#ffd23a' });
        L.label('tipc', txt, W / 2 + 20, ty, { size: 30, al: 0.5, a: al, col: '#fff4d8' }); } }
    if (ST.seasonT != null && (ST.t || 0) >= ST.seasonT) { const a = (ST.t || 0) - ST.seasonT, al = Math.min(1, a * 1.5), pop = 1 + 0.25 * Math.max(0, 1 - a * 2.5);   /* SEASON 1 COMPLETE (willy.md §14.5а) */
      L.rrect(0, 0, W, H, 0, [0.04, 0.03, 0.02], [0.04, 0.03, 0.02], 0.72 * al); L.glow(W / 2, H / 2 - 80, 520, [1, 0.75, 0.25], 0.35 * al, 2);
      L.label('seas1', T('season_t'), W / 2, H / 2 - 110, { size: 92 * pop, al: 0.5, a: al, col: '#ffd23a' });
      L.label('seas2', T('season_sub'), W / 2, H / 2 - 20, { size: 40, al: 0.5, a: al, col: '#fff0c8' });
      L.label('seas3', T('season_rw', { xp: SIM.K.FINALE.xp, c: SIM.K.FINALE.coins }), W / 2, H / 2 + 50, { size: 30, al: 0.5, a: al * 0.95, col: '#ffe9c0' });
      if (a > 1) L.label('seas4', T('tap_close'), W / 2, H / 2 + 150, { size: 26, al: 0.5, a: al * (0.6 + 0.3 * Math.sin(GT * 3)), col: '#d8ccb4' }); }
    if (ST.menu) { L.rrect(0, 0, W, H, 0, [0.05, 0.04, 0.03], [0.05, 0.04, 0.03], ST.menu === 'bigmap' || ST.menu === 'hero' || ST.menu === 'quests' || ST.menu === 'bag' || ST.menu === 'shop' || ST.menu === 'gear' || ST.menu === 'workers' ? 0.92 : 0.78);
      const rb = (b, label, hot, warn) => { L.shadow(b.x, b.y + b.h / 2, b.w / 2, 16, 0.35);
        L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 26, warn ? [0.85, 0.35, 0.25] : hot ? [1, 0.88, 0.55] : [1, 0.95, 0.82], warn ? [0.6, 0.2, 0.15] : hot ? [0.9, 0.65, 0.3] : [0.88, 0.78, 0.58], 1);
        L.label('mb_' + b.id, label, b.x, b.y, { size: 40, al: 0.5, col: warn ? '#fff4d8' : '#3a2418', out: warn ? '#3a1410' : '#fff4d8' }); };
      if (ST.menu === 'quests') { const act = SIM.activeQ(ST), x0 = W / 2 - 560;
        L.label('qtitle', T('tasks'), W / 2, 110, { size: 70, al: 0.5, col: '#ffe27a' });
        act.forEach((q, i) => { const [h, n] = q.prog(ST), y = 260 + i * 200;
          L.rrect(x0, y - 70, 1120, 170, 26, [1, 0.95, 0.82], [0.88, 0.78, 0.58], 0.95);
          L.label('qlt' + i, T('q_' + q.id), x0 + 36, y - 30, { size: 42, al: 0, col: '#3a2418', out: '#fff4d8' });
          L.label('qli' + i, T('qi_' + q.id), x0 + 36, y + 14, { size: 26, al: 0, col: '#6a4a30', out: '#fff4d8' });
          L.rrect(x0 + 36, y + 46, 560, 20, 10, [0.35, 0.28, 0.22], [0.35, 0.28, 0.22], 0.7); L.rrect(x0 + 38, y + 48, 556 * Math.min(1, h / n), 16, 8, [0.45, 0.8, 0.35], [0.3, 0.6, 0.22], 1);
          L.label('qlp' + i, h + ' / ' + n, x0 + 620, y + 56, { size: 26, al: 0, col: '#3a2418', out: '#fff4d8' });
          L.label('qlr' + i, T('reward') + ': ' + rewardOf(q), x0 + 1084, y + 56, { size: 26, al: 1, col: '#a0521a', out: '#fff4d8' });
          if ((ST.qready || {})[q.id]) { const B = SIM.QCLAIM; L.glow(B.x, B.y, 170, [0.5, 1, 0.4], 0.3 + 0.15 * Math.sin(GT * 6), 2.2); L.shadow(B.x, B.y + B.h / 2, B.w / 2, 14, 0.35);
            L.rrect(B.x - B.w / 2, B.y - B.h / 2, B.w, B.h, 26, [0.55, 0.9, 0.4], [0.3, 0.65, 0.22], 1); L.label('qcb', T('claim'), B.x, B.y, { size: 40, al: 0.5, col: '#fffbe8', out: '#24501a' }); } });
        const done = SIM.QUESTS.filter((q) => (ST.qdone || {})[q.id]), DL = ST.daily && SIM.DAILY_ROWS ? ST.daily.list : null;
        if (DL) { L.label('qdt', T('daily_t'), x0, 470, { size: 34, al: 0, col: '#ffe27a' }); L.label('qdt2', T('daily_sub'), x0 + 1120, 470, { size: 24, al: 1, col: '#d8ccb4' });   /* daily tasks (willy.md §14.6а) */
          if (!DL.length) L.label('qdnone', T('daily_none'), W / 2, 600, { size: 30, al: 0.5, col: '#d8ccb4' });
          DL.forEach((o, i) => { const B = SIM.DAILY_ROWS[i], y = B.y, h = SIM.dailyProg(ST, o), ok = h >= o.n;
            L.rrect(x0, y - 50, 1120, 100, 22, [1, 0.95, 0.82], [0.88, 0.78, 0.58], 0.95);
            L.label('qdl' + i, T('d_' + o.id, { n: o.n, loc: o.loc ? (SIM.LOCS[o.loc] || {}).name || o.loc : '' }), x0 + 30, y - 16, { size: 32, al: 0, col: '#3a2418', out: '#fff4d8' });
            L.rrect(x0 + 30, y + 14, 520, 18, 9, [0.35, 0.28, 0.22], [0.35, 0.28, 0.22], 0.7); L.rrect(x0 + 32, y + 16, 516 * Math.min(1, h / o.n), 14, 7, [0.45, 0.8, 0.35], [0.3, 0.6, 0.22], 1);
            L.label('qdp' + i, h + ' / ' + o.n, x0 + 570, y + 23, { size: 24, al: 0, col: '#3a2418', out: '#fff4d8' });
            if (ok) { L.glow(B.x, B.y, 150, [0.5, 1, 0.4], 0.25 + 0.12 * Math.sin(GT * 6), 2.2); L.rrect(B.x - B.w / 2, B.y - B.h / 2, B.w, B.h, 24, [0.55, 0.9, 0.4], [0.3, 0.65, 0.22], 1);
              L.label('qdc' + i, T('claim'), B.x, B.y, { size: 34, al: 0.5, col: '#fffbe8', out: '#24501a' }); }
            else L.label('qdr' + i, T('reward') + ': ' + T('crate_s'), B.x + B.w / 2 - 24, B.y + 20, { size: 24, al: 1, col: '#a0521a', out: '#fff4d8' }); }); }
        else if (done.length) { L.label('qdn', T('done_list') + ' (' + done.length + '/' + SIM.QUESTS.length + ')', W / 2, 700, { size: 34, al: 0.5, col: '#c8e8a0' });
          done.slice(-9).forEach((q, i) => L.label('qd' + i, '• ' + T('q_' + q.id), W / 2 - 520 + (i % 3) * 360, 760 + Math.floor(i / 3) * 50, { size: 26, al: 0, col: '#d8f0c0' })); }
        L.label('qclose', T('tap_close'), W / 2, H - 60, { size: 28, al: 0.5, a: 0.8 }); }
      if (ST.menu === 'hero') { const P = K.HERO.per, R = SIM.HERO_ROWS(ST), lvl = ST.lvl || 1, need = SIM.xpNeed(lvl), x0 = W / 2 - 600;
        L.label('htitle', T('hero') + '  ·  ' + T('lv_s') + ' ' + lvl, W / 2, 110, { size: 70, al: 0.5, col: '#ffe27a' });
        L.rrect(W / 2 - 300, 170, 600, 22, 11, [0.1, 0.06, 0.05], [0.1, 0.06, 0.05], 0.9); L.rrect(W / 2 - 297, 173, 594 * Math.min(1, (ST.xp || 0) / need), 16, 8, [0.55, 0.9, 1], [0.25, 0.6, 0.9], 1);
        L.label('hxp', Math.floor(ST.xp || 0) + ' / ' + need + ' XP', W / 2, 220, { size: 26, al: 0.5 });
        L.label('hpts', T('points') + ': ' + (ST.pts || 0), W / 2 + 470, 220, { size: 34, al: 0.5, col: ST.pts > 0 ? '#ffd23a' : '#c8b89a' });
        const pc = (v) => +(v * 100).toFixed(2) + '%';
        const eff = { health: '+' + P.health + ' HP', regen: '+' + P.regen + ' ' + T('e_hps'), agility: '+' + pc(P.agility) + ' ' + T('e_speed'), accuracy: '+' + pc(P.accuracy) + ' ' + T('e_dmg'),
          headshot: '+' + pc(P.headshot) + ' ' + T('e_hs'), luck: '+' + pc(P.luck) + ' ' + T('e_coins') + ', +' + pc(P.luckMat) + ' ' + T('e_mats'), toughness: '-' + pc(P.tough) + ' ' + T('e_hurt'),
          evasion: '+' + pc(P.evasion) + ' ' + T('e_dodge'), leadership: '+' + pc(P.lead) + ' ' + T('e_npc') };
        const ms = SIM.heroMaxScroll(), sc = ST.heroScroll || 0;
        if (ms > 0) { const y0 = 256, y1 = H - 150, th = (y1 - y0) * (y1 - y0) / (y1 - y0 + ms), tx = W / 2 + 470;   /* the scrollbar */
          L.rrect(tx, y0, 10, y1 - y0, 5, [0.3, 0.25, 0.2], [0.3, 0.25, 0.2], 0.6); L.rrect(tx, y0 + (y1 - y0 - th) * sc / ms, 10, th, 5, [1, 0.85, 0.5], [0.9, 0.7, 0.35], 0.95); }
        for (const b of R) { if (!b.vis) continue; const v = (ST.stats || {})[b.id] || 0, gv = SIM.stat(ST, b.id) - v, can = ST.pts > 0 && v < K.HERO.cap,   /* own points; the gear's bonus beside them */ flash = ST.ev.some((e) => e.k === 'statup' && e.id === b.id && GT - e.t < 0.4);
          L.rrect(x0, b.y - 40, 1060, 80, 20, flash ? [1, 0.9, 0.6] : [1, 0.95, 0.82], [0.88, 0.78, 0.58], 0.93);
          L.label('hn' + b.id, T('s_' + b.id), x0 + 30, b.y - 10, { size: 34, al: 0, col: '#3a2418', out: '#fff4d8' });
          L.label('he' + b.id, T('per_pt') + ': ' + eff[b.id], x0 + 30, b.y + 22, { size: 27, al: 0, col: '#6a4a30', out: '#fff4d8' });
          L.rrect(x0 + 520, b.y - 22, 220, 18, 9, [0.35, 0.28, 0.22], [0.35, 0.28, 0.22], 0.7); L.rrect(x0 + 522, b.y - 20, 216 * v / K.HERO.cap, 14, 7, [0.95, 0.7, 0.25], [0.8, 0.5, 0.15], 1);
          L.label('hv' + b.id, v + '/' + K.HERO.cap, x0 + 815, b.y - 13, { size: 30, al: 0.5, col: '#3a2418', out: '#fff4d8' });
          if (gv) L.label('hg' + b.id, (gv > 0 ? '+' : '') + gv + ' ' + T('from_gear'), x0 + 815, b.y + 20, { size: 24, al: 0.5, col: '#2a7a20', out: '#fff4d8' });
          L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 22, can ? [0.45, 0.8, 0.35] : [0.62, 0.6, 0.56], can ? [0.25, 0.58, 0.2] : [0.5, 0.48, 0.45], 1);
          L.label('hb' + b.id, '+', b.x, b.y - 2, { size: 56, al: 0.5, a: can ? 1 : 0.5 }); }
        rb(SIM.HERO_CLOSE, T('m_resume'), true); }
      if (ST.menu === 'shop') { const mac = ST.shop === 'mac', P = SIM.SHOP_PANEL, rows = SIM.SHOP_ROWS(ST), cost = (o) => Object.keys(o).map((k) => o[k] + ' ' + T('m_' + k)).join(' · ');   /* Mac's / Doc's window (willy.md §13v) */
        L.label('shtitle', T(mac ? 'shop_mac' : 'shop_doc'), W / 2, 100, { size: 64, al: 0.5, col: '#ffe27a' });
        { const rg = ASSETS[mac ? 'npc_mechanic' : 'npc_doctor']; if (rg) { const ih = 150, iw = ih * rg.w / rg.h; L.sprite(mac ? 'npc_mechanic' : 'npc_doctor', W / 2 - 600 - iw / 2, 70, { w: iw, h: ih }); } }
        L.label('shsub', mac ? T('in_base') + ': ' + SIM.MATS.map((k) => SIM.baseHave(ST)[k] + ' ' + T('m_' + k)).join(' · ') : T('coins_s') + ': ' + ST.coins + '   ·   ' + T('medkit_n') + ' ' + ST.med + '   ·   ' + T('bandage_n') + ' ' + (ST.band || 0), W / 2, 162, { size: 28, al: 0.5, col: '#d8c8a8' });
        const bid = mac ? 'workshop' : 'hospital', bl = rows.find((q) => q.id === 'bup'), names = mac ? ['repair', 'ammo', 'craft_sg', 'wup', 'bup'] : ['heal', 'medup', 'buy_band', 'buy_med', 'bup'], icons = mac ? ['mat_nails', 'shotgun', 'shotgun', 'pistol', bid] : ['medkit', 'medkit', 'bandage', 'medkit', bid];
        names.forEach((id, i) => { const y = H / 2 - 245 + i * 120, x0 = W / 2 - 550;
          L.rrect(x0, y - 53, 1100, 106, 24, [1, 0.95, 0.82], [0.88, 0.78, 0.58], 0.95);
          const A = ASSETS[icons[i]]; if (A) { const ih = 76, iw = Math.min(110, ih * A.w / A.h), ih2 = iw * A.h / A.w; L.sprite(icons[i], x0 + 70 - iw / 2, y - ih2 / 2, { w: iw, h: ih2 }); }
          L.label('shn' + i, id === 'bup' ? T('sh_bup', { b: T('n_' + bid).toLowerCase() }) + '  ' + T('lv_s') + ' ' + bl.lv + (bl.max ? '' : ' → ' + (bl.lv + 1)) : T('sh_' + id), x0 + 140, y - 18, { size: 36, al: 0, col: '#3a2418', out: '#fff4d8' });
          L.label('shd' + i, id === 'bup' ? (bl.max ? T('shd_bupmax') : T('up_' + bid)) : T('shd_' + id, { n: SIM.medHeal(ST), b: SIM.bandHeal(ST) }), x0 + 140, y + 22, { size: 26, al: 0, col: '#6a4a30', out: '#fff4d8' }); });
        for (const b of rows) { const on = !!b.ok;
          L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 22, on ? [0.55, 0.9, 0.4] : [0.75, 0.68, 0.58], on ? [0.3, 0.65, 0.22] : [0.6, 0.52, 0.42], 1);
          let lab, sub = '';
          if (b.id.startsWith('up_')) { lab = T('w_' + b.wp) + ' ' + b.lv + '/' + K.SHOP.wMax; sub = b.max ? T('max') : !b.have ? T('no_weapon') : cost(b.cost); }
          else if (b.max) lab = T('max'); else if (b.owned) lab = T('owned'); else if (b.info === 'busy') lab = '...'; else if (b.info === 'other') { lab = T('busy_b'); sub = T('onebuild'); } else if (b.info === 'mint') lab = T('all_good'); else if (b.info === 'full') lab = T('full_hp');
          else if (b.coins) { lab = b.coins + ' ' + T('coins_s'); } else if (b.cost) { lab = T(b.id === 'medup' || b.id === 'bup' ? 'upgrade' : b.id === 'repair' ? 'repair' : 'craft'); sub = cost(b.cost) + (b.info && b.info !== 'busy' ? ' · ' + b.info : ''); } else lab = T(b.id === 'heal' ? 'heal' : 'craft');
          const ico = b.cost && !b.id.startsWith('up_') && !b.max && !b.owned && b.info !== 'busy' && b.info !== 'other' && b.info !== 'mint';   // the price as icons inside the button: it never runs into the row's text (willy.md §13ac)
          if (ico) { sub = ''; const ks = Object.keys(b.cost), ih = 30, step = Math.min(70, (b.w - 20) / Math.max(1, ks.length)), x1 = b.x - step * (ks.length - 1) / 2;
            L.label('shb' + b.id, lab + (b.info && b.info !== 'busy' ? ' · ' + b.info : ''), b.x, b.y - 16, { size: 26, al: 0.5, col: on ? '#fffbe8' : '#4a3a2a', out: on ? '#24501a' : '#f0e4cc' });
            ks.forEach((k, j) => { const A = ASSETS[MATTX[k]], x = x1 + j * step; if (A) { const iw = ih * A.w / A.h; L.sprite(MATTX[k], x - 14 - iw / 2, b.y + 20 - ih / 2, { w: iw, h: ih, u: { alpha: on ? 1 : 0.7 } }); }
              L.label('shc' + b.id + k, String(b.cost[k]), x + 10, b.y + 21, { size: 24, al: 0, col: on ? '#fffbe8' : '#4a3a2a', out: on ? '#24501a' : '#f0e4cc' }); }); continue; }
          L.label('shb' + b.id, lab, b.x, b.y - (sub && b.id.startsWith('up_') ? 14 : 0), { size: b.id.startsWith('up_') ? 26 : 30, al: 0.5, col: on ? '#fffbe8' : '#4a3a2a', out: on ? '#24501a' : '#f0e4cc' });
          if (sub) L.label('shs' + b.id, sub, b.id.startsWith('up_') ? b.x : b.x - b.w / 2 - 16, b.id.startsWith('up_') ? b.y + 22 : b.y + 34, { size: 24, al: b.id.startsWith('up_') ? 0.5 : 1, col: b.id.startsWith('up_') ? (on ? '#fffbe8' : '#4a3a2a') : '#a0521a', out: '#f0e4cc' }); }
        rb(SIM.SHOP_CLOSE, T('m_resume'), true); }
      if (ST.menu === 'workers') { const rows = SIM.WORK_ROWS(ST), K2 = SIM.K.JOBS, sel = ST.wsel, pick = ST.wpick;   /* the WORKERS panel (willy.md §14.3а) */
        L.label('wtitle', T('workers'), W / 2, 100, { size: 64, al: 0.5, col: '#ffe27a' });
        L.label('wsub', T(pick ? 'w_pickjob' : sel ? 'w_pickman' : 'w_hint'), W / 2, 162, { size: 28, al: 0.5, col: pick || sel ? '#8dff8a' : '#d8c8a8' });
        const who = (w) => { const r = SIM.resOf(ST, w); return r ? { rg: 's_' + r.role, nm: T(r.nm ? 'sv_' + r.role + '_' + r.nm : 'sv_' + r.role), lv: r.lv || 1 } : { rg: w === 'doctor' ? 'npc_doctor' : 'npc_mechanic', nm: w === 'doctor' ? 'DOC' : 'MAC', lv: 1 }; };
        L.label('wbeds', T('w_beds', { n: (ST.rescued || []).length, m: SIM.beds(ST) }), W / 2 + 600, 100, { size: 28, al: 1, col: '#d8c8a8' });
        const person = (w, b, job) => { const P = who(w), own = job && SIM.ownJob(ST, w, job); if (RIGS[P.rg]) L.inked(() => rig(P.rg, b.x - b.w / 2 + 40, b.y + 46, 92, 1, { p: 0, run: 0, cyc: cycOf(P.rg, HCYC), lift: 0, lean: 0, aim: null, arm: 0, u: { tint: [1, 1, 1, 0] }, id: 'wp' + w }), { r: 1.2, col: INK });
          L.label('wpn' + w + (job || ''), P.nm, b.x - b.w / 2 + 80, b.y - 20, { size: P.nm.length > 10 ? 17 : P.nm.length > 8 ? 19 : 23, al: 0, col: '#3a2418', out: '#fff4d8' });
          const tr = job === 'sortie' && (ST.trips || {})[w], ts = tr && tr.loc ? T('sl_' + tr.loc) + ' ' + Math.floor(Math.max(0, tr.left) / 60) + ':' + String(Math.floor(Math.max(0, tr.left) % 60)).padStart(2, '0') : null;   /* willy.md §14.6б */
          const tsz = ts ? Math.min(20, 20 * (b.w - 92) / Math.max(1, L.labelW('wplm', ts, { size: 20 }))) : 24;
          L.label('wpl' + w + (job || ''), ts || T('lv_s') + ' ' + P.lv + (own ? '  ★' : ''), b.x - b.w / 2 + 80, b.y + 16, { size: tsz, al: 0, col: own ? '#a0521a' : '#6a4a30', out: '#fff4d8' }); };
        const JJ = SIM.workJobs(ST), RH = JJ.length > 5 ? 90 : JJ.length > 4 ? 104 : 116;
        JJ.forEach((id, i) => { const y = 236 + i * (JJ.length > 5 ? 96 : JJ.length > 4 ? 112 : 128), x0 = W / 2 - 600, built = id === 'sortie' ? SIM.slotsOf(ST, id) > 0 : ST.built && ST.built[id], lv = SIM.blvOf ? SIM.blvOf(ST, id) : 1, Y = SIM.yieldOf(ST, id), hot = sel === id;
          L.rrect(x0, y - RH / 2, 1240, RH, 24, hot ? [1, 0.9, 0.6] : [1, 0.95, 0.82], hot ? [0.9, 0.7, 0.35] : [0.88, 0.78, 0.58], built ? 0.95 : 0.55);
          const ik = id === 'pump' ? 'bld_watertower' : id === 'sortie' ? 'truck_home' : id, A = ASSETS[ik]; if (A) { const ih = 92, iw = Math.min(120, ih * A.w / A.h), ih2 = iw * A.h / A.w; L.sprite(ik, x0 + 70 - iw / 2, y - ih2 / 2, { w: iw, h: ih2, u: { alpha: built ? 1 : 0.5 } }); }
          L.label('wn' + id, T('n_' + id) + (built && id !== 'pump' && id !== 'sortie' ? '  ' + T('lv_s') + ' ' + lv : ''), x0 + 140, y - 18, { size: 32, al: 0, col: '#3a2418', out: '#fff4d8' });
          const sd = id === 'sortie' ? SIM.sortieDay(ST) : 0, out = id === 'sortie' ? (sd == null ? T('w_noclr') : sd > 0 ? T('w_sortie', { n: Math.round(sd * 10) / 10 }) : T('w_sortie0')) : !built ? T(id === 'pump' ? 'w_pumpfix' : 'w_build') : id === 'post' ? T('w_post') : Object.keys(Y).map((k) => '+' + (Math.round(Y[k] * 10) / 10) + ' ' + T(k === 'food' ? 'food_n' : k === 'med' ? 'm_med' : k === 'scrap' ? 'm_scrap' : k === 'water' ? 'water_n' : 'shells')).join(' · ') + (Object.keys(Y).length ? ' / ' + T('w_day') : '');
          L.label('wo' + id, out || T('w_nobody'), x0 + 140, y + 22, { size: 23, al: 0, col: built ? '#6a4a30' : '#a0521a', out: '#fff4d8' }); });
        for (const b of rows) { if (b.id !== 'slot') continue; const empty = !b.who, hot = empty && !b.lock && !b.none && (sel === b.job || pick);
          L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 20, b.none || b.lock ? [0.75, 0.68, 0.58] : hot ? [0.55, 0.9, 0.4] : empty ? [0.98, 0.92, 0.78] : [1, 0.98, 0.9], b.none || b.lock ? [0.6, 0.52, 0.42] : hot ? [0.3, 0.65, 0.22] : [0.8, 0.68, 0.48], b.none ? 0.35 : 1);
          if (b.none) continue; if (b.lock) { L.label('wlk' + b.job + b.k, T('w_lock', { n: b.k + 1 }), b.x, b.y, { size: 24, al: 0.5, col: '#4a3a2a' }); continue; }
          if (empty) { L.label('wpl' + b.job + b.k, '+', b.x, b.y - 4, { size: 64, al: 0.5, col: hot ? '#fffbe8' : '#a08060', out: hot ? '#24501a' : '#fff4d8' }); continue; }
          person(b.who, b, b.job); }
        const fr = rows.filter((b) => b.id === 'idle');
        L.label('wfree', fr.length ? T('w_free') : T((ST.rescued || []).length ? 'w_allbusy' : 'w_noone'), W / 2, 774, { size: 28, al: 0.5, col: '#d8c8a8' });
        for (const b of fr) { const on = pick === b.who; L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 20, on ? [0.55, 0.9, 0.4] : sel ? [1, 0.92, 0.6] : [1, 0.95, 0.82], on ? [0.3, 0.65, 0.22] : [0.88, 0.78, 0.58], 1); person(b.who, b, sel); }
        rb(SIM.WORK_CLOSE, T('m_resume'), true); }
      if (ST.menu === 'bag') { const list = SIM.bagList(ST), sel = ST.bagSel ?? -1;
        L.label('btitle', T('backpack'), W / 2, 110, { size: 70, al: 0.5, col: '#ffe27a' });
        const BC = SIM.bagCap(ST), BN = SIM.bagNext(ST);
        L.label('bsub', SIM.bagSlots(ST) + ' / ' + BC.slots + ' ' + T('slots') + '  ·  ' + T('stack_of') + ' ' + BC.stack, W / 2, 180, { size: 30, al: 0.5, col: '#d8c8a8' });
        for (let i = 0; i < BC.slots; i++) { const b = SIM.BAG_SLOT(i, BC.slots), it = list[i], on = i === sel && it;
          L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 24, on ? [1, 0.88, 0.55] : it ? [1, 0.95, 0.82] : [0.4, 0.34, 0.28], on ? [0.9, 0.65, 0.3] : it ? [0.88, 0.78, 0.58] : [0.3, 0.25, 0.2], it ? 0.95 : 0.6);
          if (on) L.ring(b.x, b.y, b.w / 2 + 8, b.h / 2 + 8, [1, 0.85, 0.4], 0.9, 0.05);
          if (it) { const A = ASSETS[MATTX[it.k]], ih = 92, iw = ih * A.w / A.h; L.sprite(MATTX[it.k], b.x - iw / 2, b.y - 20 - ih / 2, { w: iw, h: ih });
            L.label('bsn' + i, T('m_' + it.k), b.x, b.y + 52, { size: 26, al: 0.5, col: '#3a2418', out: '#fff4d8' });
            L.rrect(b.x + b.w / 2 - 66, b.y - b.h / 2 + 8, 58, 40, 16, [0.3, 0.22, 0.15], [0.3, 0.22, 0.15], 0.9); L.label('bsc' + i, String(it.n), b.x + b.w / 2 - 37, b.y - b.h / 2 + 28, { size: 28, al: 0.5 }); }
          else L.label('bse' + i, T('empty'), b.x, b.y, { size: 26, al: 0.5, a: 0.5 }); }
        if (FARM && ST.store) { const y = H - 250; L.label('bst', T('in_barn') + ':', W / 2 - 330, y, { size: 30, al: 1, col: '#d8c8a8' });   /* what is already stored */
          SIM.MATS.forEach((k, i) => { const x = W / 2 - 280 + i * 150, A = ASSETS[MATTX[k]], ih = 50, iw = ih * A.w / A.h; L.sprite(MATTX[k], x - iw / 2, y - ih / 2, { w: iw, h: ih }); L.text(String(ST.store[k]), x + 46, y + 4, 30, 0.5); }); }
        const it = list[sel]; if (it) rb(SIM.BAG_DROP, T('drop') + ' ' + it.n, false, true); else L.label('bhint', T('tap_slot'), SIM.BAG_DROP.x, SIM.BAG_DROP.y, { size: 26, al: 0.5, a: 0.7 });
        { const U = SIM.BAG_UP, home = FARM, can = home && BN && Object.keys(BN.cost).every((k) => (SIM.baseHave(ST)[k] || 0) >= BN.cost[k]);   /* a bigger bag (willy.md §13j) */
          if (!BN) L.label('bupm', T('bag_best'), U.x, U.y, { size: 28, al: 0.5, a: 0.7 });
          else if (!home) L.label('bupb', T('bag_up_base'), U.x, U.y, { size: 24, al: 0.5, a: 0.7 });
          else { L.rrect(U.x - U.w / 2, U.y - U.h / 2, U.w, U.h, 26, can ? [0.55, 0.9, 0.4] : [0.75, 0.68, 0.58], can ? [0.3, 0.65, 0.22] : [0.6, 0.52, 0.42], 1);
            L.label('bupt', T('bag_up') + '  ' + BN.slots + '×' + BN.stack, U.x, U.y - 14, { size: 28, al: 0.5, col: can ? '#fffbe8' : '#4a3a2a', out: can ? '#24501a' : '#f0e4cc' });
            L.label('bupc', Object.keys(BN.cost).map((k) => BN.cost[k] + ' ' + T('m_' + k)).join(' · '), U.x, U.y + 22, { size: 24, al: 0.5, col: can ? '#fffbe8' : '#4a3a2a', out: can ? '#24501a' : '#f0e4cc' }); } }
        rb(SIM.BAG_CLOSE, T('m_resume'), true); }
      if (ST.menu === 'gear' && SIM.GEAR) { const GR = SIM.GEAR, U = SIM.GEAR_UI, base = FARM, sel = ST.gsel, cur = SIM.gearAt(ST, sel), gear = ST.gear || {};   /* the equipment window (willy.md §13w) */
        L.label('gtitle', T('gear_title'), W / 2, 86, { size: 66, al: 0.5, col: '#ffe27a' });
        const isSel = (r) => sel && sel.w === r.w && (r.w === 'worn' ? sel.s === r.s : sel.i === r.i);
        const card = (r, it, key) => { const on = isSel(r), wide = r.w > 200;
          L.rrect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h, 22, on ? [1, 0.88, 0.55] : it ? [1, 0.95, 0.82] : [0.36, 0.3, 0.24], on ? [0.9, 0.65, 0.3] : it ? [0.88, 0.78, 0.58] : [0.27, 0.22, 0.17], 0.97);   /* an empty slot is an opaque dark card (willy.md §13aa) */
          if (on) L.ring(r.x, r.y, r.w / 2 + 8, r.h / 2 + 8, [1, 0.85, 0.4], 0.9, 0.05);
          if (!it) return; const c = GR.RAR[it.rar].col, ic = gIcon(it), A = ASSETS[ic], ih = r.h * (wide ? 0.72 : 0.58), iw = Math.min(r.w * (wide ? 0.34 : 0.7), ih * A.w / A.h), ih2 = iw * A.h / A.w;
          L.rrect(r.x - r.w / 2 + 10, r.y + r.h / 2 - 14, r.w - 20, 8, 4, c, c.map((v) => v * 0.7), 1);   // the rarity stripe
          const ix = wide ? r.x - r.w / 2 + 18 + iw / 2 : r.x; L.sprite(ic, ix - iw / 2, r.y - (wide ? 4 : 14) - ih2 / 2, { w: iw, h: ih2 });
          if (wide) { L.label('gn' + key, T('gk_' + it.kind), r.x - r.w / 2 + 40 + iw, r.y - 18, { size: 26, al: 0, col: rgb(c.map((v) => v * 0.75)), out: '#fff4d8' });
            L.label('gr' + key, T('r_' + GR.RAR[it.rar].id) + ' · ' + T('lv_short') + ' ' + it.lv, r.x - r.w / 2 + 40 + iw, r.y + 14, { size: 24, al: 0, col: '#6a4a30', out: '#fff4d8' }); }
          else L.label('gr' + key, T('lv_short') + ' ' + it.lv, r.x, r.y + r.h / 2 - 32, { size: 24, al: 0.5, col: '#3a2418', out: '#fff4d8' }); };
        GR.SLOTS.forEach((sl) => { const r = U.worn[sl]; L.label('gsl' + sl, T('sl_' + sl), r.x - r.w / 2 - 14, r.y, { size: 26, al: 1, col: '#d8c8a8' });
          card(r, gear[sl], 'w' + sl);
          if (!gear[sl]) { const SIL = { weapon: 'pistol', head: 'g_cap', body: 'g_hoodie', gloves: 'g_workgloves', pants: 'g_jeans', shoes: 'g_sneakers', amulet: 'g_dogtag' }, n = SIL[sl], A = ASSETS[n];   /* what goes here: a faint silhouette; the weapon slot shows the old pistol in hand */
            if (A) { const ih = r.h * 0.62, iw = Math.min(r.w * 0.34, ih * A.w / A.h), ih2 = iw * A.h / A.w, ix = r.x - r.w / 2 + 18 + iw / 2;
              L.sprite(n, ix - iw / 2, r.y - ih2 / 2, { w: iw, h: ih2, u: sl === 'weapon' ? {} : { alpha: 0.45, tint: [0.16, 0.12, 0.08, 0.85] } }); }
            L.label('gse' + sl, sl === 'weapon' ? T('gk_pistol') : T('empty'), r.x + 30, r.y, { size: 26, al: 0.5, a: sl === 'weapon' ? 0.95 : 0.55, col: sl === 'weapon' ? '#fff4d8' : '#d8c8a8' }); } });
        L.label('gpk', T('pocket') + '  ' + (ST.pocket || []).length + '/' + GR.POCKET, U.pocket[1].x, U.pocket[0].y - 102, { size: 28, al: 0.5, col: '#d8c8a8' });
        U.pocket.forEach((r, i) => card(r, (ST.pocket || [])[i], 'p' + i));
        if (base) { L.label('gch', T('chest') + '  ' + (ST.stash || []).length + '/' + GR.STASH, U.stash[1].x + 80, U.stash[0].y - 90, { size: 28, al: 0.5, col: '#d8c8a8' }); U.stash.forEach((r, i) => card(r, (ST.stash || [])[i], 's' + i)); }
        else L.label('gbo', T('base_only'), U.stash[1].x + 80, U.stash[4].y, { size: 26, al: 0.5, a: 0.6 });
        { const D = U.detail; L.rrect(D.x - D.w / 2, D.y - D.h / 2, D.w, D.h, 26, [0.16, 0.12, 0.09], [0.12, 0.09, 0.07], 0.92);   // what it does, against what is worn now
          const cnt = GR.setCount(gear), x0 = D.x - D.w / 2 + 30;
          const tierTxt = (tr) => tr.pts ? Object.keys(tr.pts).map((k) => '+' + tr.pts[k] + ' ' + T('s_' + k)).join(', ') : T('fx_' + Object.keys(tr.fx)[0]);
          const setBlock = (q, n, y, key, up) => {   /* a set: its name, pieces worn, and the three tiers (lit when on) — willy.md §13af */
            L.label('gsn' + key, T('set_' + q.id) + '  ' + n + '/' + q.kinds.length, x0, y, { size: 26, al: 0, col: rgb(q.col), out: '#1a1008' });
            if (up) L.label('gsu' + key, T('set_up'), D.x + D.w / 2 - 30, y, { size: 24, al: 1, col: '#8dff8a', out: '#1a1008' });
            q.tiers.forEach((tr, j) => { const on = n >= tr.n; L.label('gst' + key + j, tr.n + ' · ' + tierTxt(tr), x0 + 10, y + 34 + j * 30, { size: 20, al: 0, col: on ? '#fff4d8' : '#8a7a62', a: on ? 1 : 0.8 }); }); };
          if (!cur) { const worn = GR.SETS.filter((q) => cnt[q.id]).sort((a, b) => cnt[b.id] - cnt[a.id]);   /* nothing picked: the sets you wear, the fullest first */
            L.label('gdh', T('sets_worn'), D.x, D.y - D.h / 2 + 50, { size: 30, al: 0.5, col: '#ffe27a' });
            if (!worn.length) L.label('gdt', T('no_sets'), D.x, D.y - D.h / 2 + 110, { size: 24, al: 0.5, a: 0.6 });
            worn.slice(0, 4).forEach((q, i) => setBlock(q, cnt[q.id], D.y - D.h / 2 + 110 + i * 140, 'w' + i, 0));
            L.label('gdt2', T('tap_item'), D.x, D.y + D.h / 2 - 40, { size: 24, al: 0.5, a: 0.5 }); }
          else { const c = GR.RAR[cur.rar].col, ic = gIcon(cur), A = ASSETS[ic], ih = 130, iw = Math.min(260, ih * A.w / A.h), ih2 = iw * A.h / A.w, y0 = D.y - D.h / 2;
            L.glow(D.x, y0 + 100, 130, c, 0.35, 2.6); L.sprite(ic, D.x - iw / 2, y0 + 100 - ih2 / 2, { w: iw, h: ih2 });
            L.label('gdn', T('gk_' + cur.kind), D.x, y0 + 200, { size: 34, al: 0.5, col: rgb(c), out: '#1a1008' });
            L.label('gdr', T('r_' + GR.RAR[cur.rar].id) + ' · ' + T('sl_' + cur.slot) + ' · ' + T('lv_short') + ' ' + cur.lv, D.x, y0 + 242, { size: 26, al: 0.5, col: '#d8c8a8' });
            const p = GR.pts(cur), worn = sel.w !== 'worn' && gear[cur.slot] ? GR.pts(gear[cur.slot]) : null, keys = Object.keys(p).concat(worn ? Object.keys(worn).filter((k) => !(k in p)) : []);
            keys.forEach((k, j) => { const v = p[k] || 0, pc = k === 'dmg' || k === 'dur', y = y0 + 296 + j * 40, nm = T(k === 'dmg' ? 'st_dmg' : k === 'dur' ? 'st_dur' : 's_' + k);
              L.label('gdk' + j, nm, D.x - D.w / 2 + 30, y, { size: 24, al: 0, col: '#d8c8a8' }); L.label('gdv' + j, '+' + v + (pc ? ' %' : ''), D.x + 70, y, { size: 26, al: 0, col: '#fff4d8' });
              if (worn) { const d = v - (worn[k] || 0); if (d) L.label('gdd' + j, (d > 0 ? '▲' : '▼') + Math.abs(d), D.x + 160, y, { size: 24, al: 0, col: d > 0 ? '#8dff8a' : '#ff7a6a' }); } });
            { const q = GR.setOf(cur.kind); if (q) {   /* its set: how many you wear, and whether wearing this reaches the next tier */
              const old = sel.w !== 'worn' ? gear[cur.slot] : null, n2 = (cnt[q.id] || 0) + (sel.w !== 'worn' ? 1 - (old && GR.setOf(old.kind) === q ? 1 : 0) : 0);
              const up = sel.w !== 'worn' && q.tiers.some((tr) => n2 >= tr.n && (cnt[q.id] || 0) < tr.n);
              setBlock(q, cnt[q.id] || 0, y0 + 500, 'd', up); } }
            if (cur.slot === 'weapon' && cur.kind === 'rifle') L.label('gdw', '30 / ∞ · 7/s', D.x, y0 + D.h - 40, { size: 26, al: 0.5, a: 0.7 });
            if (sel.w === 'worn') L.label('gdx', T('worn_now'), D.x, y0 + D.h - 40, { size: 26, al: 0.5, col: '#ffe27a', a: 0.8 }); } }
        const gb = (b, label, on, warn) => { if (!on) { L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 26, [0.45, 0.4, 0.35], [0.35, 0.3, 0.26], 0.6); L.label('mb_' + b.id, label, b.x, b.y, { size: 34, al: 0.5, a: 0.5 }); } else rb(b, label, true, warn); };
        gb(U.wear, cur && sel.w === 'worn' ? T('b_off') : T('b_wear'), !!cur);
        gb(U.move, sel && sel.w === 'stash' ? T('b_topocket') : T('b_tochest'), !!cur && base && sel.w !== 'worn');
        gb(U.scrap, T('b_scrap'), !!cur && base && sel.w !== 'worn', true);
        rb(U.close, T('m_resume'), true); }
      if (ST.menu === 'build') { L.label('bmt', T('build_menu'), W / 2, 130, { size: 70, al: 0.5, col: '#ffe27a' });
        const busy = (ST.buildT || []).length > 0, cost = (o) => Object.keys(o).length ? Object.keys(o).map((k) => o[k] + ' ' + T('m_' + k)).join(' · ') : T('free');
        for (const b of SIM.BUILD_ROWS(ST)) { const can = !busy && Object.keys(b.p.cost).every((k) => (SIM.baseHave(ST)[k] || 0) >= b.p.cost[k]);
          if (b.id === SIM.buildGoal(ST)) { const k = 0.5 + 0.5 * Math.sin(ST.t * 6); L.rrect(b.x - b.w / 2 - 10 - 5 * k, b.y - b.h / 2 - 10 - 5 * k, b.w + 20 + 10 * k, b.h + 20 + 10 * k, 34, [1, 0.85, 0.3], [1, 0.65, 0.15], 0.55 + 0.4 * k); }   // the quest's building glows (willy.md §13ud)
          L.rrect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 26, can ? [1, 0.95, 0.82] : [0.45, 0.38, 0.3], can ? [0.88, 0.78, 0.58] : [0.32, 0.27, 0.22], can ? 0.95 : 0.7);
          const A = ASSETS[b.id], ih = 92, iw = Math.min(150, ih * A.w / A.h); L.sprite(b.id, b.x - b.w / 2 + 30, b.y - ih / 2, { w: iw, h: iw * A.h / A.w > ih ? ih : iw * A.h / A.w });
          L.label('bmn' + b.id, T('n_' + b.id), b.x - b.w / 2 + 210, b.y - 16, { size: 40, al: 0, col: can ? '#3a2418' : '#d8c8a8', out: can ? '#fff4d8' : undefined });
          L.label('bmc' + b.id, busy ? T('onebuild') : cost(b.p.cost), b.x - b.w / 2 + 210, b.y + 28, { size: 26, al: 0, col: can ? '#6a4a2a' : '#ff9a7a' });
          if (b.id === SIM.buildGoal(ST)) { const k = 0.5 + 0.5 * Math.sin(ST.t * 6);
            L.label('bmg' + b.id, '▶ ' + T('g_this'), b.x - b.w / 2 - 30 - 10 * k, b.y, { size: 30, al: 1, col: '#ffe27a', out: '#3a2418' }); } }
        rb(SIM.BUILD_CLOSE, T('m_resume'), true); }
      if (ST.menu === 'pause') { L.label('ptitle', T('paused'), W / 2, H / 2 - 340, { size: 80, al: 0.5, col: '#ffe27a' });
        for (const b of SIM.MENU()) rb(b, b.id === 'blood' ? T('blood') + ': ' + T(ST.blood === 'slime' ? 'slime' : 'red') : b.id === 'sound' || b.id === 'music' ? T(b.id) + ': ' + T(ST[b.id] === 0 ? 'off' : 'on') : T('m_' + b.id), b.id === 'resume', b.id === 'newgame'); }
      if (ST.menu === 'confirm') { L.label('ctitle', T('new_q'), W / 2, H / 2 - 120, { size: 64, al: 0.5, col: '#ffe27a' });
        L.label('csub', T('new_sub'), W / 2, H / 2 - 40, { size: 32, al: 0.5 }); rb(SIM.CONFIRM[0], T('yes'), false, true); rb(SIM.CONFIRM[1], T('no'), true); }
      if (ST.menu === 'bigmap') { const ar = (V.WORLD.y1 - V.WORLD.y0) / (V.WORLD.x1 - V.WORLD.x0), MW = Math.min(W - 360, (H - 300) / ar), MH = MW * ar;
        L.label('bmt', V.name, W / 2, 62, { size: 52, al: 0.5, col: '#ffe27a' });
        drawMap(W / 2 - MW / 2, 110, MW, MH, MW / 360 * 0.55);
        if (SIM.routesOn(ST)) rb(SIM.ROUTES_BTN, T('map_title'), true);
        else L.label('routeHint', T(FARM ? 'truck_locked' : 'return_truck'), W / 2, H - 116, { size: 36, al: 0.5, col: '#ffe27a' });
        L.label('bmh', T('tap_close'), W / 2, H - 30, { size: 28, al: 0.5, a: 0.85 }); } }
  };

  // QA hooks (engine.md §7, willy.md §12): worst-case HUD, a fight, the dog carrying, the farm cleared
  S.QA = () => {
    const run = (n, inp) => { const s = SIM.spawn(0); for (let i = 0; i < n; i++) SIM.step(s, inp(s)); return s; };
    const clone = (s) => JSON.parse(JSON.stringify(s));
    const fight = run(120 * 6, (s) => SIM.scriptInput(s.t, s));
    const worst = Object.assign(run(10, () => ({})), { coins: 999999, hp: 7 });
    const cleared = run(10, () => ({})); cleared.z.forEach((z) => { z.deadT = 0; }); cleared.t = 5;
    // hero walk cycle (one cycle = 160 px of travel), 8 frames, steady speed, no fire
    const hw = [], s1 = run(342, () => ({ jx: 1, jy: 0 }));   /* past the shoves at zombies on the way: a clean walk, no swing or shot in the cycle */ const per = 1, hn = Math.round(HCYC / SIM.K.RUN / SIM.DT), cam0 = s1.cam.slice();
    for (let i = 0; i < hn; i++) { hw.push(Object.assign(clone(s1), { cam: cam0 })); for (let k = 0; k < per; k++) SIM.step(s1, { jx: 1, jy: 0 }); }
    // zombie walk cycle: the hero waits inside zombie 0's aggro radius; one cycle = 150 px at its speed
    const s2 = run(5, () => ({})); const z0 = s2.z[0], ZN0 = ['z_farmer', 'z_tourist', 'z_cook', 'z_cap', 'z_granny'][z0.kind]; s2.x = z0.x - 420; s2.y = z0.y; s2.cam = [s2.x - W / 2 + 200, s2.y - H / 2];
    for (let i = 0; i < 60; i++) SIM.step(s2, {});
    const zw = [], zs = SIM.K.Z.speed * (0.85 + 0.3 * (Math.sin(0 * 127.1 + 311.7) * 43758.5453 % 1 + 1) % 1), zper = 2, zk = Math.max(1, 0.96 + 0.16 * L.rnd(z0.i, 3.3)), zn = Math.round(cycOf(ZN0, ZCYC) * zk / zs / SIM.DT / 2), zcam = s2.cam.slice();
    for (let i = 0; i < zn; i++) { zw.push(Object.assign(clone(s2), { cam: zcam })); for (let k = 0; k < zper; k++) SIM.step(s2, {}); }
    /* living motion (willy.md §13ab): idle loops and state changes 1/60 s apart, measured for pops */
    const hb = Object.assign(clone(hw[0]), { vx: 0, vy: 0, firing: 0, shotT: -9, swingT: -9, thrT: -9, hurtT: -9, ev: [] }), t0 = hb.t;
    const hAt = (dt, f) => { const q = clone(hb); q.t = t0 + dt; q.cam = hb.cam; f && f(q); return q; }, fr = (a, b, f) => [...Array(Math.round((b - a) * 60) + 1)].map((_, i) => hAt(a + i / 60, f && ((q) => f(q, a + i / 60))));
    const hero_idle = [...Array(16)].map((_, i) => hAt(i * 0.46));
    const zb = clone(zw[0]); zb.z.forEach((q, i) => { if (i) q.deadT = 0; }); Object.assign(zb.z[0], { vx: 0, vy: 0, m: 'idle', hitT: -9, deadT: -1 }); const zt0 = zb.t;
    const zAt = (dt, f) => { const q = clone(zb); q.t = zt0 + dt; q.cam = [zb.z[0].x - W / 2, zb.z[0].y - H / 2]; f && f(q.z[0], q); return q; }, zfr = (a, b, f) => [...Array(Math.round((b - a) * 60) + 1)].map((_, i) => zAt(a + i / 60, f && ((z) => f(z, a + i / 60))));
    const ZT0 = SIM.ztOf ? SIM.ztOf(zb.z[0]) : SIM.K.Z;
    const living = { loops: { hero_idle, zombie_idle: [...Array(16)].map((_, i) => zAt(i * 0.31, (z) => { z.dist += 14 * i * 0.31; z.x += 14 * i * 0.31; })) },   /* idle zombies shuffle about at ~14 px/s */
      transitions: {
        hero_death: fr(-0.05, 0.9, (q, d) => { if (d >= 0) { q.hp = 0; q.downT = t0; } }),
        hero_aim_out: fr(0.3, 0.7, (q) => { q.shotT = t0; q.aim = -0.4; q.look = -0.4; q.look8 = 7; }),   /* as the sim leaves it after a shot: he keeps facing the target */
        hero_bat: fr(-0.03, 0.6, (q, d) => { q.wpn = 'bat'; q.z.forEach((zz, i) => { if (i) zz.deadT = 0; }); Object.assign(q.z[0], { x: q.x + 110, y: q.y + 20, deadT: -1, m: 'chase' }); if (d >= 0) { q.swingT = t0; q.swAim = Math.atan2(20, 110); } }),
        hero_throw: fr(-0.03, 0.55, (q, d) => { if (d >= 0) q.thrT = t0; }),
        hero_hit: fr(-0.03, 0.6, (q, d) => { if (d >= 0) q.hurtT = t0; }),
        zombie_strike: zfr(0, ZT0.windup + ZT0.strike + 0.7, (z, d) => { z.m = d < ZT0.windup ? 'windup' : d < ZT0.windup + ZT0.strike ? 'strike' : 'recover'; z.t0 = zt0 + (z.m === 'windup' ? 0 : z.m === 'strike' ? ZT0.windup : ZT0.windup + ZT0.strike); }),
        zombie_hit: zfr(-0.03, 0.6, (z, d) => { if (d >= 0) z.hitT = zt0; }),
        zombie_death: zfr(-0.03, 0.62, (z, d) => { if (d >= 0) z.deadT = zt0; }) } };
    /* raids (willy.md §13j): each location on arrival, a container breaking, a car search, the map with locks */
    const raid = (id) => { const s = run(10, () => ({})); s.t += 30; s.clearT = 0; s.travel = { to: id, t0: s.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(s, {}); s.toasts = []; return s; };   /* no task toasts: they belong to the farm story, not to these raid frames */
    const near = (s, type, dx, dy) => { const V = SIM.LOCS[s.loc], i = V.CONT.findIndex(([t]) => t === type), [, x, y] = V.CONT[i];
      s.z.forEach((z) => { z.deadT = -9; }); Object.assign(s, { x: x + dx, y: y + dy, vx: 0, vy: 0, cam: [x + dx - W / 2, y + dy - H / 2] }); return i; };
    const brk = raid('suburb'); { const i = near(brk, 'box', 0, -220); for (let k = 0; k < 240 && brk.cont[i].brokeT < 0; k++) SIM.step(brk, { fire: 1 }); for (let k = 0; k < 14; k++) SIM.step(brk, {});  brk.toasts = []; }
    const srch = raid('suburb'); { near(srch, 'car', 0, 120); for (let k = 0; k < 120; k++) SIM.step(srch, {}); }
    const map = run(10, () => ({})); map.t += 30; map.clearT = 0; map.mapOpen = 1;
    /* the briefing (step 5b): a new place, a locked one, and the worst case for the warnings (worn guns, no shells, hurt) */
    const brief = (id, f) => { const s = clone(map); s.brief = id; if (f) f(s); return s; };
    const briefs = SIM.pinMode ? [['brief_suburb', brief('suburb')], ['brief_locked', brief('gas')],
      ['brief_worst', brief('industrial', (s) => Object.assign(s, { hasSg: 1, shells: 0, sgAmmo: 0, cond: 0.1, sgCond: 0.05, batCond: 0.2, hp: 12, med: 0, food: 99 }))]] : [];
    const raids = (SIM.LOOT ? SIM.LOOT.ORDER : []).filter((id) => SIM.LOCS[id]).map((id) => ['raid_' + id, raid(id)]);
    /* every zombie type around the hero (willy.md §13j 6a): one under the ground, one rising, a spitter about to spit, a glob in flight, a fatty's cloud */
    const zoo = SIM.LOCS.park ? raid('park') : null;
    if (zoo) { zoo.z.forEach((q) => { q.deadT = 0; }); const used = new Set(), put = (t, dx, dy, o) => { const z = zoo.z.find((q) => q.t === t && !used.has(q)); if (!z) return; used.add(z);
        Object.assign(z, { x: zoo.x + dx, y: zoo.y + dy, deadT: -1, m: 'chase', t0: zoo.t - 0.2, face: dx > 0 ? -1 : 1 }, o || {}); };
      put('shambler', -300, -60); put('runner', 0, -170); put('fatty', 190, 70); put('spitter', 360, -40, { m: 'windup', t0: zoo.t - 0.5 });
      put('crawler', -170, 90, { m: 'rise', t0: zoo.t - 0.45 }); put('crawler', -360, 170, { m: 'under' });
      Object.assign(zoo, { vx: 0, vy: 0, cam: [zoo.x - W / 2, zoo.y - H / 2 - 40], spit: [{ x: zoo.x + 210, y: zoo.y - 50, vx: -430, vy: 0, d: 100, r: 26, rg: 680, dmg: 8, t0: zoo.t - 0.3 }],
        clouds: [{ x: zoo.x + 480, y: zoo.y + 190, t0: zoo.t - 1, lt: -9 }] }); }
    /* the raid clock (willy.md §13j 6b): the dusk, and the night by a street lamp with zombies, a stalker and the nightfall banner */
    const dusk = SIM.LOCS.suburb && SIM.NIGHT ? raid('suburb') : null; if (dusk) { dusk.rt0 = dusk.t - SIM.NIGHT.day - SIM.NIGHT.dusk * 0.45; dusk.ev.push({ k: 'dusk', t: dusk.t - 0.6, x: dusk.x, y: dusk.y }); }
    const nite = SIM.LOCS.suburb && SIM.NIGHT ? raid('suburb') : null;
    if (nite) { const lamp = SIM.LOCS.suburb.DECOR.find((d, i) => d[0] === 'lamp_post' && i % 3 !== 2); nite.rt0 = nite.t - SIM.NIGHT.day - SIM.NIGHT.dusk - 60;
      const x = lamp[1] + 160, y = lamp[2] + 140; Object.assign(nite, { x, y, vx: 0, vy: 0, faceX: 1, cam: [x - W / 2, y - H / 2] });
      const live = nite.z.filter((q) => q.deadT < 0).slice(0, 3); live.forEach((q, k) => Object.assign(q, { x: x + 260 + k * 90, y: y - 80 + k * 70, m: 'chase', face: -1 }));
      nite.z.push(Object.assign({}, live[0], { i: nite.z.length, t: 'stalker', night: 1, x: x - 280, y: y + 60, face: 1, m: 'windup', t0: nite.t - 0.3 }));
      nite.ev.push({ k: 'nightfall', t: nite.t - 0.8, x, y }); }
    /* noise (willy.md §13j 6c): one shot, the ring spreads, three zombies outside their aggro heard it and come over with a "?" */
    const loud = SIM.LOCS.gas && SIM.RAID && SIM.RAID.NOISE ? raid('gas') : null;
    if (loud) { loud.z.forEach((q) => { q.deadT = 0; }); const W0 = SIM.LOCS.gas.WORLD, x = (W0.x0 + W0.x1) / 2, y = (W0.y0 + W0.y1) / 2 + 100;
      Object.assign(loud, { x, y, vx: 0, vy: 0, faceX: 1, cam: [x - W / 2, y - H / 2 - 40] });   /* past the gun's reach (560), inside the shot's noise (600) */
      [[590, 0], [-585, 40], [300, 440]].forEach(([dx, dy], k) => Object.assign(loud.z[k], { x: x + dx, y: y + dy, deadT: -1, hp: 24, m: 'idle', face: dx > 0 ? -1 : 1 }));
      SIM.step(loud, { fire: 1 }); loud.b = []; for (let k = 0; k < 40; k++) SIM.step(loud, {}); loud.toasts = []; }
    /* mini-bosses (willy.md §13j 6d): each one mid-telegraph next to the hero, its HP bar at the bottom; and the DOWN banner */
    const bossQA = (SIM.LOOT ? SIM.LOOT.ORDER : []).filter((id) => SIM.LOCS[id] && SIM.LOCS[id].BOSS).map((id) => { const s = raid(id), b = s.z.find((q) => q.boss); if (!b) return null;
      s.z.forEach((q) => { if (q !== b) q.deadT = 0; }); const T0 = SIM.ztOf(b), pick = { suburb: 'swipe', gas: 'charge', industrial: 'circle', park: 'call' }[id], j = Math.max(0, T0.atk.findIndex((A) => A.k === pick)), A = T0.atk[j];
      const x = b.x - (A.k === 'charge' ? 520 : A.k === 'call' ? 380 : 170), y = b.y + 30, an = Math.atan2(y - b.y, x - b.x);
      Object.assign(s, { x, y, vx: 0, vy: 0, faceX: 1, cam: [(x + b.x) / 2 - W / 2, y - H / 2 - 60] }); b.hp = b.hp0 * 0.62;
      Object.assign(b, { m: 'windup', t0: s.t - A.windup * 0.6, face: -1, atk: { j, a: an, x, y, hit: 0, pts: A.k === 'call' ? [0, 2.1, 4.2].map((q) => [x + Math.cos(q) * A.r, y + Math.sin(q) * A.r / 1.15]) : undefined } });
      if (id === 'suburb') s.lobs = [{ x0: b.x, y0: b.y, x1: x - 260, y1: y + 120, t0: s.t - 0.55, dur: 1, r: 150, dmg: 14, i: b.i }];
      if (id === 'industrial') s.spit = [{ x: b.x - 120, y: b.y - 60, vx: -600, vy: 0, d: 120, r: 24, rg: 760, dmg: 10, t0: s.t - 0.2, kind: 'brick' }];
      if (id === 'park') s.spit = [-0.32, 0, 0.32].map((d, k) => ({ x: b.x - 140 + 20 * k, y: b.y - 40 + 50 * (k - 1), vx: -430 * Math.cos(d), vy: 430 * Math.sin(d), d: 140, r: 26, rg: 700, dmg: 8, t0: s.t - 0.3, kind: 'goo' }));
      s.toasts = []; return ['boss_' + id, s]; }).filter(Boolean);
    const bdown = bossQA.length ? clone(bossQA[0][1]) : null;
    if (bdown) { const b = bdown.z.find((q) => q.boss); Object.assign(b, { deadT: bdown.t - 0.4, m: 'chase', atk: null }); bdown.lobs = []; bdown.ev.push({ k: 'bossdown', t: bdown.t - 0.5, x: b.x, y: b.y - 160, ty: b.t }); }
    /* the rescue event (willy.md §13j step 7): a survivor calling for help inside a ring of zombies; one following the hero; the farm with all five rescued */
    const rw = SIM.startRescue && SIM.RAID.RESCUE ? raid('industrial') : null;
    if (rw) { rw.z.forEach((q) => { q.deadT = 0; }); SIM.startRescue(rw, SIM.LOCS.industrial); const R0 = rw.resc, x = R0.x - 520, y = R0.y + 60;
      Object.assign(rw, { x, y, vx: 0, vy: 0, faceX: 1, cam: [(x + R0.x) / 2 - W / 2, R0.y - H / 2 - 40] }); R0.callT = rw.t - 0.5; R0.face = -1; rw.ev = rw.ev.filter((e) => e.k !== 'helpcall'); rw.ev.push({ k: 'help', t: rw.t - 0.5, x: R0.x, y: R0.y, role: R0.role }); rw.toasts = []; }
    const rf = rw ? clone(rw) : null;
    if (rf) { rf.z.forEach((q) => { if (q.evz) q.deadT = 0; }); const R0 = rf.resc; Object.assign(R0, { st: 'follow', mv: 1, x: rf.x - 120, y: rf.y + 30, face: -1, dist: 37 });
      rf.faceX = -1; rf.cam = [rf.x - W / 2, rf.y - H / 2]; rf.ev = rf.ev.filter((e) => e.k !== 'help'); rf.ev.push({ k: 'joined', t: rf.t - 2.4, x: R0.x, y: R0.y, role: R0.role }); }   /* the banner after the bubble */
    const farmR = SIM.RAID.RESCUE ? clone(cleared) : null;
    if (farmR) { farmR.rescued = SIM.RAID.RESCUE.roles.map((role, id) => ({ id, role, loc: 'gas', trip: 1 })); Object.assign(farmR, { x: 1560, y: 1150, vx: 0, vy: 0, cam: [1560 - W / 2, 1180 - H / 2] });
      farmR.ev.push({ k: 'rescued', t: farmR.t - 0.8, x: farmR.x, y: farmR.y, role: 'medic' }); farmR.toasts = []; }
    /* each location's landmark building: the hero stands in front of the first footprint (art check, willy.md §13j step 5) */
    const lands = (SIM.LOOT ? SIM.LOOT.ORDER : []).filter((id) => SIM.LOCS[id] && SIM.LOCS[id].SOLIDS.some((q) => q.rect)).map((id) => { const s = raid(id), R = SIM.LOCS[id].SOLIDS.find((q) => q.rect);
      s.z.forEach((z) => { z.deadT = -9; }); const x = (R.x0 + R.x1) / 2, y = R.y1 + 260; Object.assign(s, { x, y, vx: 0, vy: 0, cam: [x - W / 2, y - H / 2 - 120] }); return ['land_' + id, s]; });
    return { states: [['start', run(120, () => ({}))], ['fight', fight], ['hud_worst', worst], ['cleared', cleared], ...raids, ...lands, ...(zoo ? [['zombie_types', zoo]] : []), ...(dusk ? [['raid_dusk', dusk], ['raid_night', nite], ['raid_night_jump', (() => { const s = clone(nite); s.ev.push({ k: 'dusk', t: s.t - 0.5, x: s.x, y: s.y }, { k: 'nightfall', t: s.t - 0.5, x: s.x, y: s.y }); return s; })()]] : []),   /* both banners at once: only one may show */ ...(loud ? [['raid_noise', loud]] : []), ...bossQA, ...(bdown ? [['boss_down', bdown]] : []), ...(rw ? [['rescue_wait', rw], ['rescue_follow', rf], ['farm_rescued', farmR]] : []), ['cont_break', brk], ['car_search', srch], ['map_locks', map], ...briefs],
      cycles: { hero_walk: hw, zombie_walk: zw, dog_trot: [...Array(12)].map((_, i) => { const q = clone(hw[0]); q.cam = hw[0].cam; q.dog.x = q.x + 140; q.dog.y = q.y; q.dog.vx = 300; q.dog.vy = 0; q.dog.dist = i * 92 / 12; return q; }) }, subject: { hero_walk: 'hero', zombie_walk: 'z0', hero_idle: 'hero', zombie_idle: 'z0', hero_death: 'hero', hero_aim_out: 'hero', hero_bat: 'hero', hero_throw: 'hero', hero_hit: 'hero',
        zombie_strike: 'z' + zb.z[0].i, zombie_hit: 'z' + zb.z[0].i, zombie_death: 'z' + zb.z[0].i }, loops: living.loops, transitions: living.transitions,
      cycleT: { hero_walk: HCYC / SIM.K.RUN, zombie_walk: cycOf(ZN0, ZCYC) * zk / zs, dog_trot: 0.5 }, actors: ['hero', 'zombie', 'dog'], sprites: { hero_walk: ['willy_anchor__body'], zombie_walk: [ZN0 + '__body'], dog_trot: ['dog_anchor'] }, box: (nm, st) => { const a = nm === 'dog_trot' ? [st.dog.x, st.dog.y, 70, 110] : nm === 'zombie_walk' ? [st.z[0].x, st.z[0].y, 110, 170] : [st.x, st.y, 110, 175];
        return [a[0] - st.cam[0] - a[2], a[1] - st.cam[1] - a[3], 2 * a[2], a[3] + 25]; } };
  };
})();
