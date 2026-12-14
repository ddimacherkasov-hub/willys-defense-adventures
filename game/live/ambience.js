// Render-only ambience. The simulation clock and camera also drive replay frames.
(function () {
  const L = LIB;
  const profiles = {
    farm:        { tint: [1.042, 1.012, 0.964], wind: 28, kind: 'chaff' },
    suburb:      { tint: [1.028, 1.006, 0.975], wind: 38, kind: 'leaf' },
    gas:         { tint: [1.058, 0.998, 0.938], wind: 72, kind: 'dust' },
    industrial:  { tint: [0.973, 0.995, 1.030], wind: 48, kind: 'ash' },
    supermarket: { tint: [0.973, 1.008, 1.045], wind: 27, kind: 'paper' },
    school:      { tint: [1.035, 1.003, 0.972], wind: 36, kind: 'paper' },
    park:        { tint: [0.971, 1.034, 1.012], wind: 22, kind: 'leaf' }
  };
  let clouds;
  function paint() {
    // Seamless cloud cover for the existing final pass. No full-size framebuffer.
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      const r = 13 + L.rnd(i, 44) * 46;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
        const x = L.rnd(i, 21) * 256 + dx, y = L.rnd(i, 22) * 256 + dy;
        if (x < -r || x > 256 + r || y < -r || y > 256 + r) continue;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, '#ffffffb0'); grad.addColorStop(1, '#ffffff00');
        ctx.fillStyle = grad; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    clouds = G.canvasTex('sky_mask', cv);
    const gl = G.gl;
    gl.bindTexture(gl.TEXTURE_2D, clouds.t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    cv.width = 64; cv.height = 48;
    ctx.fillStyle = '#774321'; ctx.beginPath(); ctx.moveTo(4, 35);
    ctx.bezierCurveTo(15, 9, 30, 5, 60, 11); ctx.quadraticCurveTo(44, 47, 4, 35); ctx.fill();
    ctx.fillStyle = '#e8ac43'; ctx.beginPath(); ctx.moveTo(8, 32);
    ctx.quadraticCurveTo(20, 8, 55, 13); ctx.quadraticCurveTo(32, 18, 8, 32); ctx.fill();
    G.canvasTex('air_leaf', cv);
    ctx.clearRect(0, 0, 64, 48); ctx.fillStyle = '#fff4d6'; ctx.fillRect(6, 5, 50, 36);
    ctx.fillStyle = '#907e67'; for (let j = 0; j < 3; j++) ctx.fillRect(12, 12 + j * 7, 28, 2);
    G.canvasTex('air_paper', cv);
    ctx.clearRect(0, 0, 64, 48);
    ctx.fillStyle = '#4b3223'; ctx.beginPath(); ctx.moveTo(4, 29);
    ctx.bezierCurveTo(43, -17, 77, 3, 54, 25); ctx.bezierCurveTo(57, 52, 20, 48, 4, 29); ctx.fill();
    ctx.fillStyle = '#ffbe35'; ctx.beginPath(); ctx.ellipse(34, 18, 20, 9, -0.44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ec791e'; ctx.beginPath(); ctx.ellipse(34, 32, 14, 7, 0.13, 0, Math.PI * 2); ctx.fill();
    G.canvasTex('monarch_wing', cv);
  }
  const wrap = (x, m) => x - m * Math.floor(x / m);
  window.AMBIENCE = (st, cx, cy, darkness, indoors) => {
    const p = profiles[st.loc || 'farm'];
    if (!p || st.edit || L.eco || indoors) return null;
    if (!clouds) paint();
    const t = st.t, day = 1 - darkness, drift = p.wind * t + 18 * Math.sin(t * 0.82);
    const width = G.W + 120, height = G.H + 120;
    for (let i = 0; i < 18; i++) {
      const z = L.rnd(i, 33), a = t * (1.1 + z) + i * 7, near = i < 4;
      const x = wrap(width * L.rnd(i, 53) + drift * (0.5 + z) - cx * (near ? 1.08 : 1), width) - 60;
      const y = wrap(height * L.rnd(i, 73) + Math.sin(a) * 14 + t * (near ? 26 : 5) - cy, height) - 60;
      if (Math.hypot(x - st.x + cx, y - st.y + cy + 75) < 145) continue;
      if (near && (p.kind === 'leaf' || p.kind === 'paper')) {
        const w = (14 + 10 * z) * (0.3 + 0.7 * Math.abs(Math.cos(a)));
        L.sprite('air_' + p.kind, x, y, { w, h: 12, rot: a * 0.85, pivot: [w / 2, 6], u: { alpha: 0.65 * day } });
      } else if (near && p.kind === 'dust') L.puff(x, y, 50 + z * 60, [0.98, 0.77, 0.48], day * 0.12, i);
      else {
        const pulse = 0.5 + 0.5 * Math.sin(a);
        L.glow(x, y, 4 + 6 * z + 5 * darkness, p.kind === 'ash' ? [1, 0.42, 0.12] : [1, 0.85, 0.42], (0.14 + 0.27 * pulse) * (0.4 + z * 0.6), 3);
      }
    }
    return { clouds, tint: p.tint, offset: [cx - drift, cy - t * 7, day] };
  };
  // Attached to the prop's depth layer, so a passing character occludes the effect.
  window.AMBIENCE.landmark = (n, x, y, w, h, flip, t, night, seed) => {
    const f = flip ? -1 : 1;
    if (n === 'sunflowers' && night < 0.6) {
      if (!clouds) paint();
      const a = t * 1.7 + seed, flap = 3 + 11 * Math.abs(Math.cos(14 * t + seed));
      const bx = x + Math.cos(a) * 54 + 12 * Math.sin(a * 2), by = y - h * 0.9 + 23 * Math.sin(a * 2) + 3 * Math.sin(t * 8);
      for (const sign of [-1, 1]) L.sprite('monarch_wing', bx, by, {
        w: flap, h: 15, rot: Math.sin(a) * 0.46, pivot: [sign < 0 ? flap : 0, 8],
        flip: sign < 0, u: { alpha: Math.min(1, (0.6 - night) * 4) }
      });
    } else if (n === 'p_pipes') {
      for (let i = 0; i < 4; i++) {
        const q = wrap(t * 0.46 + seed + i / 4, 1);
        L.puff(x - f * w * (0.21 + q * 0.17) + 25 * q * q, y - h * 0.53 - 105 * q * q,
          13 + 45 * q, [0.9, 0.92, 0.89], 0.32 * Math.sin(q * Math.PI), seed + i);
      }
    } else if (n === 'p_vending') {
      const light = 0.55 + 0.09 * Math.sin(t * 4 + seed) - 0.32 * Math.max(0, Math.sin(t * 1.7)) ** 20;
      L.glow(x + f * w * 0.39, y - 0.68 * h, 42, [0.26, 1, 0.72], light, 3);
    } else if (n === 'ferris_wheel') {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const pulse = 0.42 + 0.24 * Math.cos(3 * a - t * 2);
        L.glow(x + f * w * (0.44 * Math.cos(a) - 0.06), y - h * (0.59 + 0.39 * Math.sin(a)),
          19, i % 2 ? [1, 0.49, 0.17] : [0.48, 0.93, 1], pulse, 3);
      }
    }
  };
})();
