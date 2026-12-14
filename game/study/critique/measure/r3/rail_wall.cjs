// The editor's ADD palette has FENCE / RAILS, free and unlimited; since §13ue they are solid for zombies and cannot be broken.
// A gap of the base fence sealed with free rails holds forever, while a paid fence section (2 planks + 1 nail) gets smashed.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const f0 = F.FENCE[1];   // a north section
const trial = (mode) => { const S = clearFarm(); run(S, 2); S.fence = F.FENCE.map((f) => ({ hp: 100 })); let fitsAll = true;
  if (mode !== 'built') S.fence[f0.i] = { hp: 0 };
  if (mode === 'rails') { SIM.ED.enter(S); S.lay = { farm: { add: [] } }; const E = S.lay.farm;
    for (let k = -1; k <= 2; k++) { const x = r(f0.a[0] + (f0.b[0] - f0.a[0]) * (k + 0.5) / 2 - 20 * k), y = r(f0.a[1] + (f0.b[1] - f0.a[1]) * (k + 0.5) / 2) + 20; E.add.push({ t: process.argv[2] || 'fence2', x, y, s: 1, f: 0 }); SIM.ED.apply(S, F); if (!SIM.ED.fits(S, F, 'add:' + (E.add.length - 1))) fitsAll = false; }
    S.edit = null; }
  Object.assign(S, { x: f0.x, y: f0.y + 300, vx: 0, vy: 0, hp: 1e6 }); S.wpn = 'bat'; S.hasSg = 0;
  const z = S.z.find((q) => !q.outer); Object.assign(z, { deadT: -1, hp: 1e6, t: 'shambler', x: f0.x, y: f0.y - 200, m: 'chase', kx: 0, ky: 0, fl: 1 });
  let inside = -1; for (let i = 0; i < 120 * 60; i++) { SIM.step(S, {}); Object.assign(S, { x: f0.x, y: f0.y + 300, vx: 0, vy: 0 }); if (inside < 0 && z.y > f0.y + 40) inside = S.t; }
  return `${mode.padEnd(6)}: rails accepted by the editor ${mode === 'rails' ? fitsAll : '-'} | zombie got inside the base ${inside >= 0 ? 'yes' : 'NO (60 s)'} | section hp ${S.fence[f0.i].hp} | zombie at ${r(z.x)},${r(z.y)}`; };
console.log('prop', process.argv[2] || 'fence2', '| fence section', f0.i, 'from', f0.a.map(r), 'to', f0.b.map(r));
for (const m of ['open', 'built', 'rails']) console.log(trial(m));
