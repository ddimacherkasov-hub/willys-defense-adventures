// live/audio.js: every sound is synthesised here with Web Audio (no files, no API), driven by the sim event bus (S.ev).
// willy.md §13c, §13l. AUDIO.unlock() on the first touch/key (iOS); AUDIO.update(S) once per frame after the sim steps.
(function (root) {
  let ctx = null, master = null, sfx = null, mus = null, amb = null, noiseBuf = null, seen = new WeakSet(), lastS = null;
  const st = { fs: 0, menu: null, swingT: -9, hammer: 0, saw: 0, bird: 0, nextBar: 0, bar: 0, last: {}, sayEnd: 0 };
  const rnd = (() => { let x = 12345; return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.8; sfx.connect(comp);
    mus = ctx.createGain(); mus.gain.value = 0; mus.connect(comp);
    amb = ctx.createGain(); amb.gain.value = 0; amb.connect(comp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // wind: looping noise through a slowly breathing low-pass
    const w = ctx.createBufferSource(); w.buffer = noiseBuf; w.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const wg = ctx.createGain(); wg.gain.value = 0.09; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.06;
    lfo.connect(lg); lg.connect(wg.gain); w.connect(lp); lp.connect(wg); wg.connect(amb); w.start(); lfo.start();
    buildPlucks();
  }

  // ---- building blocks ----
  const now = () => ctx.currentTime;
  const out = (vol, pan) => { const g = ctx.createGain(); g.gain.value = vol; let n = g;
    if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sfx); } else g.connect(sfx); return n; };
  function tone(dst, { type = 'sine', f0 = 440, f1 = f0, t = 0, dur = 0.2, a = 0.005, vol = 0.3, curve = 'exp' }) {
    const o = ctx.createOscillator(), g = ctx.createGain(), T0 = now() + t; o.type = type;
    o.frequency.setValueAtTime(f0, T0); if (f1 !== f0) (curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), T0 + dur) : o.frequency.linearRampToValueAtTime(f1, T0 + dur));
    g.gain.setValueAtTime(0.0001, T0); g.gain.exponentialRampToValueAtTime(vol, T0 + a); g.gain.exponentialRampToValueAtTime(0.0001, T0 + dur);
    o.connect(g); g.connect(dst); o.start(T0); o.stop(T0 + dur + 0.05); return o; }
  function noise(dst, { t = 0, dur = 0.2, a = 0.003, vol = 0.3, type = 'bandpass', f0 = 1000, f1 = f0, q = 1 }) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), T0 = now() + t;
    s.buffer = noiseBuf; s.playbackRate.value = 0.8 + 0.4 * rnd(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, T0); if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, T0 + dur);
    g.gain.setValueAtTime(0.0001, T0); g.gain.exponentialRampToValueAtTime(vol, T0 + a); g.gain.exponentialRampToValueAtTime(0.0001, T0 + dur);
    s.connect(fl); fl.connect(g); g.connect(dst); s.start(T0, rnd() * 1.5); s.stop(T0 + dur + 0.05); }
  const notes = (dst, fs, step, o) => fs.forEach((f, i) => tone(dst, Object.assign({ type: 'triangle', f0: f, t: i * step, dur: 0.35, vol: 0.18 }, o)));

  // ---- the sounds, one per sim event ----
  const SND = {
    // footsteps by surface (willy.md §13p): one short thud plus the surface's texture
    step: (d, e, S) => { const s = surface(S, e), p = (st.fs ^= 1) ? 1 : 0.92;
      if (s === 'wood') { tone(d, { type: 'triangle', f0: 150 * p, f1: 90, dur: 0.07, vol: 0.22 }); noise(d, { dur: 0.05, vol: 0.12, f0: 900 * p, q: 3 }); }
      else if (s === 'stone') { noise(d, { dur: 0.05, vol: 0.2, type: 'highpass', f0: 2400 * p }); noise(d, { t: 0.02, dur: 0.07, vol: 0.12, f0: 3600, q: 2 }); tone(d, { f0: 120, f1: 70, dur: 0.05, vol: 0.1 }); }
      else if (s === 'dirt') { noise(d, { dur: 0.09, vol: 0.45, type: 'lowpass', f0: 900 * p, f1: 300 }); noise(d, { t: 0.01, dur: 0.06, vol: 0.16, f0: 2000, q: 1.5 }); tone(d, { f0: 110 * p, f1: 60, dur: 0.06, vol: 0.14 }); }
      else { noise(d, { dur: 0.12, vol: 0.3, f0: 3200 * p, f1: 1800, q: 0.8, a: 0.02 }); noise(d, { dur: 0.06, vol: 0.25, type: 'lowpass', f0: 500 }); } },
    shot: (d, e) => { if (e.sg) { noise(d, { dur: 0.35, vol: 0.65, type: 'lowpass', f0: 2600, f1: 300 }); tone(d, { f0: 110, f1: 40, dur: 0.3, vol: 0.5 }); }
      else { noise(d, { dur: 0.14, vol: 0.6, f0: 1800, f1: 700, q: 0.7 }); tone(d, { f0: 160, f1: 55, dur: 0.12, vol: 0.5 }); noise(d, { t: 0.01, dur: 0.05, vol: 0.25, type: 'highpass', f0: 5000 }); } },
    reload: (d) => { noise(d, { dur: 0.04, vol: 0.35, type: 'highpass', f0: 3000 }); noise(d, { t: 0.12, dur: 0.18, vol: 0.15, f0: 1500, f1: 3000, q: 2 }); },
    reloaded: (d) => { noise(d, { dur: 0.04, vol: 0.4, type: 'highpass', f0: 2500 }); tone(d, { type: 'square', f0: 1800, dur: 0.03, vol: 0.06, t: 0.03 }); },
    empty: (d) => { tone(d, { type: 'square', f0: 2200, f1: 1800, dur: 0.035, vol: 0.12 }); },
    jam: (d) => { tone(d, { type: 'square', f0: 900, f1: 600, dur: 0.05, vol: 0.15 }); noise(d, { t: 0.06, dur: 0.08, vol: 0.2, f0: 1200, q: 3 }); },
    swing: (d) => noise(d, { dur: 0.2, vol: 0.55, f0: 500, f1: 2400, q: 1.5, a: 0.06 }),
    bat: (d) => { tone(d, { f0: 210, f1: 70, dur: 0.14, vol: 0.6 }); noise(d, { dur: 0.08, vol: 0.4, type: 'lowpass', f0: 1400 }); },
    hit: (d) => { noise(d, { dur: 0.07, vol: 0.35, type: 'lowpass', f0: 1100 }); tone(d, { f0: 170, f1: 80, dur: 0.08, vol: 0.25 }); },
    zdie: (d, e) => { const b = 70 + 25 * ((e.i || 0) % 4); tone(d, { type: 'sawtooth', f0: b * 1.4, f1: b * 0.6, dur: 0.6, a: 0.04, vol: 0.12 }); noise(d, { t: 0.05, dur: 0.25, vol: 0.3, type: 'lowpass', f0: 600, f1: 200 }); },
    groan: (d, e) => { const b = 80 + 22 * ((e.i || 0) % 5), o = tone(d, { type: 'sawtooth', f0: b, f1: b * 0.8, dur: 0.9, a: 0.2, vol: 0.1, curve: 'lin' });
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5 + (e.i || 0) % 3; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.frequency); lfo.start(); lfo.stop(now() + 1); },
    swipe: (d) => noise(d, { dur: 0.18, vol: 0.4, f0: 400, f1: 1600, q: 1.2, a: 0.05 }),
    hurt: (d) => { tone(d, { type: 'triangle', f0: 340, f1: 190, dur: 0.18, vol: 0.3 }); noise(d, { dur: 0.08, vol: 0.3, type: 'lowpass', f0: 900 }); },
    grab: (d) => tone(d, { type: 'triangle', f0: 300, f1: 220, dur: 0.12, vol: 0.2 }),
    down: (d) => tone(d, { type: 'triangle', f0: 300, f1: 90, dur: 1.0, vol: 0.3, a: 0.02 }),
    boom: (d) => { noise(d, { dur: 1.2, vol: 0.7, type: 'lowpass', f0: 1800, f1: 120, a: 0.005 }); tone(d, { f0: 70, f1: 30, dur: 0.9, vol: 0.6 }); },
    bark: (d) => { for (const t of [0, 0.16]) { tone(d, { type: 'square', f0: 520, f1: 260, dur: 0.09, vol: 0.12, t }); noise(d, { t, dur: 0.08, vol: 0.18, f0: 900, q: 2 }); } },
    collect: (d, e) => { if (e.item === 'coin' || !e.item) notes(d, [1320, 1760], 0.06, { type: 'sine', dur: 0.25, vol: 0.12 }); else notes(d, [660, 990], 0.05, { dur: 0.18, vol: 0.12 }); },
    stored: (d) => notes(d, [523, 659, 784], 0.07, { vol: 0.14 }),
    gift: (d) => notes(d, [784, 1047], 0.09, { type: 'sine', vol: 0.16 }),
    found: (d) => notes(d, [523, 659, 784, 1047], 0.09, { vol: 0.18 }),
    build: (d) => SND.knock(d),
    knock: (d) => { tone(d, { f0: 320 + 80 * rnd(), f1: 120, dur: 0.07, vol: 0.35 }); noise(d, { dur: 0.04, vol: 0.25, f0: 2500, q: 2 }); },
    built: (d) => notes(d, [523, 659, 784, 1047], 0.1, { vol: 0.2, dur: 0.5 }),
    baseup: (d) => { notes(d, [392, 523, 659, 784, 1047], 0.11, { vol: 0.2, dur: 0.6 }); notes(d, [262, 330], 0.33, { type: 'sine', vol: 0.15, dur: 0.9 }); },
    harvest: (d) => notes(d, [700, 880], 0.08, { type: 'sine', vol: 0.15 }),
    drawwater: (d) => { notes(d, [520, 660], 0.08, { type: 'sine', vol: 0.12 }); noise(d, { t: 0.05, dur: 0.25, vol: 0.12, f0: 900, q: 0.8 }); },   // water from the barrel (willy.md §14.2а)
    heal: (d) => tone(d, { f0: 500, f1: 1000, dur: 0.35, vol: 0.12, curve: 'lin' }),
    eat: (d) => { for (const t of [0, 0.13, 0.26]) noise(d, { t, dur: 0.06, vol: 0.4, f0: 1500, q: 1.5 }); },
    docheal: (d) => tone(d, { f0: 880, f1: 1320, dur: 0.3, vol: 0.06 }),
    chit: (d) => noise(d, { dur: 0.05, vol: 0.5, f0: 1400, q: 3 }),
    flame: (d) => { noise(d, { dur: 0.12, vol: 0.18, type: 'lowpass', f0: 900, f1: 500 }); }, overheat: (d) => { noise(d, { dur: 0.6, vol: 0.35, f0: 4000, f1: 1500, q: 2 }); },   // the flamethrower (willy.md §13x)
    /* a zombie close by in the dark (willy.md §13z): a wet growl or a rasping breath, its own pitch; a shuffle of feet */
    zgrowl: (d, z) => { const b = 70 + 9 * ((z.i || 0) % 7), k = rnd();
      if (k < 0.6) { tone(d, { type: 'sawtooth', f0: b * 1.15, f1: b * 0.75, dur: 0.7 + 0.5 * rnd(), a: 0.08, vol: 0.16, curve: 'lin' }); noise(d, { dur: 0.8, vol: 0.12, f0: 380 + 120 * rnd(), f1: 220, q: 4, a: 0.1 }); }
      else { noise(d, { dur: 0.45, vol: 0.14, f0: 900, f1: 500, q: 2, a: 0.12 }); noise(d, { t: 0.55, dur: 0.6, vol: 0.12, f0: 700, f1: 380, q: 2, a: 0.15 }); } },
    zshuffle: (d) => { noise(d, { dur: 0.12, vol: 0.12, type: 'lowpass', f0: 700, f1: 300 }); noise(d, { t: 0.22, dur: 0.1, vol: 0.09, type: 'lowpass', f0: 600, f1: 250 }); },
    throw: (d) => { noise(d, { dur: 0.25, vol: 0.18, f0: 600, f1: 2200, q: 1.5 }); },   // throwables (willy.md §13y): a whoosh
    tland: (d, e) => { tone(d, { type: 'triangle', f0: 260, f1: 180, dur: 0.06, vol: 0.2 }); if (e.tk === 'dynamite') noise(d, { t: 0.05, dur: 1.6, vol: 0.12, f0: 5000, f1: 4000, q: 4 }); },   // a clink; the fuse hisses
    shatter: (d, e) => { for (let i = 0; i < 4; i++) tone(d, { type: 'triangle', f0: 2400 + 900 * i, f1: 1800 + 700 * i, t: i * 0.02, dur: 0.12, vol: 0.12 }); noise(d, { dur: 0.35, vol: 0.3, f0: 3500, f1: 900, q: 1 });
      if (e.tk === 'molotov') noise(d, { t: 0.05, dur: 1.2, vol: 0.35, type: 'lowpass', f0: 1200, f1: 300, a: 0.08 }); else noise(d, { t: 0.05, dur: 1.0, vol: 0.18, f0: 6000, f1: 3000, q: 3, a: 0.1 }); },   // whoomph of fire / acid fizz
    tboom: (d, e) => { const big = e.tk === 'dynamite' ? 1.3 : 1; noise(d, { dur: 1.4 * big, vol: 0.8, type: 'lowpass', f0: 2200, f1: 90, a: 0.004 }); tone(d, { f0: 80 / big, f1: 28, dur: 1.0 * big, vol: 0.7 }); },
    zshot: (d) => { noise(d, { dur: 0.22, vol: 0.45, type: 'lowpass', f0: 1800, f1: 400 }); tone(d, { f0: 180, f1: 60, dur: 0.18, vol: 0.3 }); },   // the shooter's rifle (willy.md §13x)
    cbreak: (d) => { noise(d, { dur: 0.3, vol: 0.5, f0: 2000, f1: 600, q: 0.8 }); for (let i = 0; i < 4; i++) noise(d, { t: 0.03 * i + 0.02, dur: 0.03, vol: 0.25, f0: 3000, q: 4 }); },
    door: (d) => { const o = tone(d, { type: 'sawtooth', f0: 180, f1: 260, dur: 0.8, a: 0.1, vol: 0.09, curve: 'lin' }); noise(d, { t: 0.7, dur: 0.15, vol: 0.3, type: 'lowpass', f0: 500 }); },
    map: (d) => noise(d, { dur: 0.3, vol: 0.15, type: 'highpass', f0: 2500, a: 0.05 }),
    brief: (d) => noise(d, { dur: 0.25, vol: 0.12, type: 'highpass', f0: 2800, a: 0.04 }),
    travel: (d) => { tone(d, { type: 'sawtooth', f0: 45, f1: 90, dur: 1.6, a: 0.2, vol: 0.18, curve: 'lin' }); noise(d, { dur: 1.6, vol: 0.12, type: 'lowpass', f0: 300, f1: 700, a: 0.2 }); },
    need: (d) => notes(d, [330, 247], 0.12, { type: 'square', vol: 0.1, dur: 0.15 }),
    upgraded: (d) => SND.baseup(d), healed: (d) => notes(d, [659, 784, 1047], 0.08, { type: 'sine', vol: 0.16 }), medmade: (d) => SND.gift(d),
    fixstart: (d) => { for (let i = 0; i < 3; i++) noise(d, { t: i * 0.09, dur: 0.04, vol: 0.3, f0: 2600, q: 4 }); }, healstart: (d) => SND.heal(d),
    qdone: (d) => notes(d, [659, 880, 1175], 0.08, { type: 'sine', vol: 0.18, dur: 0.4 }),
    lvlup: (d) => { notes(d, [523, 659, 784, 1047, 1319], 0.09, { vol: 0.22, dur: 0.7 }); notes(d, [262, 392], 0.2, { type: 'sine', vol: 0.15, dur: 1 }); },
    crit: (d) => { tone(d, { type: 'square', f0: 1400, f1: 700, dur: 0.08, vol: 0.12 }); }, miss: (d) => noise(d, { dur: 0.18, vol: 0.35, f0: 600, f1: 2600, q: 1.5, a: 0.04 }),
    statup: (d) => notes(d, [784, 1175], 0.06, { type: 'sine', vol: 0.15 }), xp: null,
    fhit: (d) => { tone(d, { f0: 240, f1: 90, dur: 0.1, vol: 0.4 }); noise(d, { dur: 0.08, vol: 0.3, f0: 1800, q: 2 }); },
    fbreak: (d) => { SND.cbreak(d); tone(d, { f0: 160, f1: 50, dur: 0.3, vol: 0.5 }); }, cleaned: (d, e) => { noise(d, { dur: 0.25, vol: 0.45, f0: 300, f1: 1800, q: 1.2, a: 0.03 }); if (e.give) SND.collect(d, { item: e.give }); }, fbuilt: (d) => SND.built(d), ffixed: (d) => SND.repaired(d),
    onebuild: (d) => SND.need(d), locked: (d) => SND.need(d), mint: (d) => SND.need(d),
    repaired: (d) => { for (let i = 0; i < 4; i++) noise(d, { t: i * 0.07, dur: 0.03, vol: 0.2, f0: 3000, q: 5 }); notes(d, [1047], 0, { type: 'sine', t: 0.3, vol: 0.14 }); },
    swap: (d) => { noise(d, { dur: 0.04, vol: 0.25, f0: 2000, q: 2 }); noise(d, { t: 0.08, dur: 0.04, vol: 0.2, f0: 1200, q: 2 }); },
    rule: (d) => tone(d, { f0: 880, dur: 0.12, vol: 0.1 }),
    menu: (d) => tone(d, { type: 'triangle', f0: 660, dur: 0.06, vol: 0.12 }),
    say: (d, e, S) => { const base = e.who === 0 ? 300 : 150, str = (root.T ? root.T(e.key) : e.key) || '', n = Math.min(14, Math.max(4, Math.round(str.length / 4)));
      for (let i = 0; i < n; i++) { const f = base * (0.85 + 0.35 * rnd()), t = i * 0.085;
        tone(d, { type: 'triangle', f0: f, f1: f * (0.9 + 0.2 * rnd()), t, dur: 0.07, vol: 0.15, a: 0.01 }); noise(d, { t, dur: 0.05, vol: 0.04, f0: base * 6, q: 3 }); } },
  };
  const THROTTLE = { flame: 0.09, docheal: 0.6, collect: 0.05, hit: 0.03, groan: 0.5, chain: 99 };

  // ---- music: a quiet finger-picked guitar (Karplus-Strong plucks rendered once into buffers) ----
  let PL = {};
  function buildPlucks() {
    const sr = ctx.sampleRate, mk = (f) => { const n = Math.floor(sr * 1.6), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), N = Math.round(sr / f), r = new Float32Array(N);
      for (let i = 0; i < N; i++) r[i] = Math.random() * 2 - 1; let p = 0;
      for (let i = 0; i < n; i++) { const a = r[p], b2 = r[(p + 1) % N]; r[p] = 0.4985 * (a + b2); d[i] = a * (i < 30 ? i / 30 : 1); p = (p + 1) % N; } return b; };
    for (const m of [40, 43, 45, 47, 48, 50, 52, 54, 55, 57, 59, 60, 62, 64, 66, 67, 69, 71]) PL[m] = mk(440 * Math.pow(2, (m - 69) / 12)); }
  const pluck = (m, T0, vol) => { if (!PL[m]) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = PL[m]; g.gain.value = vol; s.connect(g); g.connect(mus); s.start(T0); };
  // G, Em, C, D (farm, day) and Am, F, C, G (raids): bass + a 6-note pattern
  const SONGS = { day: [[43, 59, 62, 67, 71], [40, 55, 59, 64, 67], [48, 55, 60, 64, 67], [50, 57, 62, 66, 69]], raid: [[45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67]] };
  const PAT = [0, 2, 3, 4, 3, 2, 1, 3];
  function music(S) { const bpm = S.loc === 'farm' ? 84 : 72, e8 = 60 / bpm / 2, song = SONGS[S.loc === 'farm' ? 'day' : 'raid'];
    if (st.nextBar < now()) st.nextBar = now() + 0.1;
    while (st.nextBar < now() + 0.6) { const ch = song[st.bar % 4], T0 = st.nextBar;
      PAT.forEach((k, i) => pluck(k === 0 ? ch[0] : ch[k], T0 + i * e8 + (i % 2 ? 0.012 : 0), k === 0 ? 0.5 : 0.28));
      st.nextBar += e8 * 8; st.bar++; } }

  const SIMOK = () => root.SIM && root.SIM.lv;
  function surface(S, e) { if (e && e.s) return e.s; if (!SIMOK() || !S || !e) return 'grass'; const V = root.SIM.lv(S);
    if (V.BLDS) { const i = root.SIM.inBld ? root.SIM.inBld(e.x, e.y) : -1; if (i >= 0) { const id = V.BLDS[i].id; return id === 'cellar' || id === 'greenhouse' ? 'stone' : 'wood'; } }
    for (const pl of V.PATHS || []) for (let i = 1; i < pl.length; i++) if (root.SIM.segDist({ a: pl[i - 1], b: pl[i] }, e.x, e.y) < 55) return 'dirt';
    for (const [x, y, k] of V.DIRT || []) if (Math.hypot((e.x - x) / (380 * k), (e.y - y) / (210 * k)) < 1) return 'dirt';
    return 'grass'; }
  function update(S) {
    if (!ctx || !S) return; if (ctx.state === 'suspended') return;
    if (S !== lastS) { lastS = S; for (const e of S.ev) seen.add(e); st.menu = S.menu; st.swingT = S.swingT; }   // a new game / a loaded save: do not replay its old events
    const on = S.sound !== 0, T0 = now();
    sfx.gain.setTargetAtTime(on ? 0.8 : 0, T0, 0.03);
    mus.gain.setTargetAtTime(on && S.music !== 0 && !S.travel ? (S.menu ? 0.06 : 0.14) : 0, T0, 0.4);
    amb.gain.setTargetAtTime(on && !S.travel ? (S.loc === 'farm' ? 0.5 : 0.35) : 0, T0, 0.5);
    if (on && S.music !== 0) music(S);
    if (!on) { for (const e of S.ev) seen.add(e); st.menu = S.menu; st.swingT = S.swingT; return; }
    if (S.menu !== st.menu) { st.menu = S.menu; SND.menu(out(0.8, 0)); }
    if (S.swingT !== st.swingT) { st.swingT = S.swingT; if (S.t - S.swingT < 0.2) SND.swing(out(0.7, 0)); }
    for (const e of S.ev) { if (seen.has(e)) continue; if (e.t > S.t) continue; seen.add(e);
      const f = SND[e.k]; if (!f || S.t - e.t > 0.4) continue;
      const th = THROTTLE[e.k]; if (th) { if (S.t - (st.last[e.k] ?? -99) < th) continue; st.last[e.k] = S.t; }
      const dx = (e.x ?? S.x) - S.x, dy = (e.y ?? S.y) - S.y, d = Math.hypot(dx, dy * 1.3), vol = e.k === 'say' || e.k === 'travel' ? 1 : Math.max(0, 1 - d / 1700);
      if (vol > 0.02) f(out(vol, dx / 1100), e, S); }
    /* night (willy.md §13z): zombies you cannot see make themselves heard — the closer, the louder and more often; at most 3 a second */
    const NF = root.SIM && root.SIM.nightF && S.loc !== 'farm' ? root.SIM.nightF(S, S.t) : 0;   // raids only (the farm's nights are the friend's part)
    if (NF > 0.5 && !S.menu && !S.travel && S.z) { st.zs = st.zs || new WeakMap(); st.zrec = (st.zrec || []).filter((x) => S.t - x < 1 && S.t >= x);
      let shuf = null, sd = 1e9;
      for (const z of S.z) { if (z.deadT >= 0 || z.m === 'under') continue; const dx = z.x - S.x, dy = (z.y - S.y) * 1.3, d = Math.hypot(dx, dy); if (d > 900) continue;
        if (z.m === 'chase' && d < 450 && d < sd) { sd = d; shuf = [z, dx]; }
        const nt = st.zs.get(z); if (nt === undefined || nt > S.t + 10) { st.zs.set(z, S.t + 0.3 + 2.5 * rnd()); continue; }
        if (S.t < nt || st.zrec.length >= 3) continue;
        const q = 1 - d / 900; st.zs.set(z, S.t + 1.5 + 4 * d / 900 + rnd()); st.zrec.push(S.t); SND.zgrowl(out((0.12 + 0.88 * q * q) * NF, dx / 900), z); }
      if (shuf && S.t - (st.shufT ?? -9) > 0.55 || shuf && st.shufT > S.t) { st.shufT = S.t; const q = 1 - sd / 450; SND.zshuffle(out((0.15 + 0.85 * q) * NF, shuf[1] / 900)); } }
    // the hammer while a building goes up, birds on the farm
    if (S.loc === 'farm' && S.buildT && S.buildT.length && !S.menu && S.t >= st.hammer) { const b = S.buildT[0], d = Math.hypot(b.x - S.x, (b.y - S.y) * 1.3);
      st.hammer = S.t + 0.42 + 0.1 * rnd(); if (d < 1500) SND.knock(out(0.7 * (1 - d / 1500), (b.x - S.x) / 1100));
      if (S.t >= st.saw) { st.saw = S.t + 1.6 + 0.8 * rnd(); if (d < 1500) { const o = out(0.55 * (1 - d / 1500), (b.x - S.x) / 1100);   /* the saw: three strokes, push and pull */
        for (let i = 0; i < 3; i++) noise(o, { t: 0.08 + i * 0.22, dur: 0.18, vol: 0.32, f0: i % 2 ? 2200 : 1500, f1: i % 2 ? 1500 : 2400, q: 4, a: 0.03 }); } } }
    if (S.loc === 'farm' && !S.menu && S.t >= st.bird) { st.bird = S.t + 3 + 5 * rnd(); const p = (rnd() - 0.5) * 1.6, b = 2600 + 900 * rnd(), n = 2 + Math.floor(3 * rnd());
      for (let i = 0; i < n; i++) tone(out(0.5, p), { f0: b, f1: b * 1.25, t: i * 0.11, dur: 0.07, vol: 0.05, a: 0.01 }); }
  }

  /* test hook: render one sound offline and return its peak and RMS (used by QA scripts, never by the game) */
  async function probe(k, e) { const OC = root.OfflineAudioContext; const save = [ctx, sfx, noiseBuf];
    ctx = new OC(1, 44100 * 1.5, 44100); sfx = ctx.createGain(); sfx.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, 88200, 44100); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    SND[k](out(1, 0), Object.assign({ k, x: 0, y: 0, who: 1, key: 'mec1', i: 2, item: 'coin' }, e || {}), {}); const r = await ctx.startRendering(); [ctx, sfx, noiseBuf] = save;
    const b = r.getChannelData(0); let pk = 0, ss = 0, n = 0; for (const v of b) { pk = Math.max(pk, Math.abs(v)); ss += v * v; if (Math.abs(v) > 0.01) n++; } return { peak: +pk.toFixed(3), rms: +Math.sqrt(ss / b.length).toFixed(4), dur: +(n / 44100).toFixed(2) }; }
  root.AUDIO = { probe, surface, unlock, update, get ctx() { return ctx; }, get master() { return master; } };
})(typeof window !== 'undefined' ? window : globalThis);
