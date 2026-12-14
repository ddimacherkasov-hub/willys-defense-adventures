// tools/minimap_bake.mjs — the raid maps for the minimap and the big map (willy.md §13z): renders each raid location in
// screen-sized tiles (the world only: no zombies, hero, HUD or night; SCENE.bake) and stitches them at 1/4 scale into
// art/gen/bg_mm_<loc>.png. Rerun after a location's layout or art changes, then prep.py.
//   cd game && node tools/playtest/serve.cjs .   (static server on :8931)
//   node tools/minimap_bake.mjs [suburb,gas,...]
import { createRequire } from 'module';
import { fileURLToPath } from 'url'; import path from 'path';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '..', '..', '.claude', 'skills', 'ref2game', 'scripts', 'package.json'));
const { chromium } = require('playwright'); const fs = require('fs');
const SCALE = 0.25, LOCS = (process.argv[2] || 'suburb,gas,supermarket,industrial,school,park').split(',');
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8931/live/index.html?render=1'); await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
for (const id of LOCS) {
  const url = await p.evaluate(([id, K]) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {});
    const V = SIM.LOCS[id], Wd = V.WORLD, VW = SIM.VIEW.W, VH = SIM.VIEW.H, cv = document.getElementById('c');
    Object.assign(S, { z: [], loot: [], b: [], spit: [], lobs: [], thrown: [], pools: [], clouds: [], resc: null, ev: [], toasts: [], rule: null, x: -9e4, y: -9e4, rt0: S.t });
    S.dog.x = S.dog.y = -9e4;
    const out = document.createElement('canvas'); out.width = Math.round((Wd.x1 - Wd.x0) * K); out.height = Math.round((Wd.y1 - Wd.y0) * K); const g = out.getContext('2d');
    SCENE.bake = 1;
    for (let y = Wd.y0; y < Wd.y1; y += VH) for (let x = Wd.x0; x < Wd.x1; x += VW) { S.cam = [x, y]; SCENE.state = S; SCENE.render(S.t);
      g.drawImage(cv, 0, 0, cv.width, cv.height, (x - Wd.x0) * K, (y - Wd.y0) * K, VW * K, VH * K); }
    SCENE.bake = 0; return out.toDataURL('image/png'); }, [id, SCALE]);
  const f = path.join(HERE, '..', 'art', 'gen', `bg_mm_${id}.png`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('baked', f); }
// the source stays small too: 256 colours (prep.py keeps them: ref2game.json prep.palette)
const { execFileSync } = require('child_process');
execFileSync('python', ['-c', "import sys\nfrom PIL import Image\nfor f in sys.argv[1:]: Image.open(f).convert('RGB').quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f, optimize=True)",
  ...LOCS.map((id) => path.join(HERE, '..', 'art', 'gen', `bg_mm_${id}.png`))]);
await b.close();
