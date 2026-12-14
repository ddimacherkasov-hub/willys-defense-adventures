// tools/playtest/play.mjs — a bot plays the raids in the real page (same SIM.step + SCENE.render; willy.md §13j playtest).
//   cd game && node tools/playtest/serve.cjs .   (in another terminal: a static server on :8931 that survives ~600 images at once)
//   node tools/playtest/play.mjs OUTDIR [LAPS=1] [suburb,gas,industrial,park]
// Saves frames (every 30 s of play, boss, stuck, death, end) and OUTDIR/log.json: stuck spots, unreachable targets, stuck zombies,
// containers that would not break, deaths, console errors. The bot rests and repairs at the base between raids.
import { createRequire } from 'module';
import { fileURLToPath } from 'url'; import path from 'path';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '..', '..', '..', '.claude', 'skills', 'ref2game', 'scripts', 'package.json'));
const { chromium } = require('playwright'); const fs = require('fs');
const OUT = process.argv[2], LAPS = +(process.argv[3] || 1), LOCS = (process.argv[4] || 'suburb,gas,supermarket,industrial,school,park').split(',');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); const errs = [];
p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:8931/live/index.html?render=1&stream');
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await p.evaluate(() => window.__renderAt(0));
await p.locator('#c').screenshot({ path: path.join(OUT, 'farm.png') });
await p.addScriptTag({ path: path.join(HERE, 'bot.js') });
await p.evaluate(() => { const S = SIM.spawn(0); S.clearT = 0; S.z.forEach((z) => { z.deadT = 0; }); window.__S = S; });
const all = [];
for (let lap = 1; lap <= LAPS; lap++) for (const id of LOCS) {
  await p.evaluate(id => window.__art.prepare(id), id);
  const r = await p.evaluate(([id]) => { const res = BOT.visit(window.__S, id, { every: 30, heal: 1, gear: 1 }); window.__S = res.S; return { log: res.log, frames: res.frames, lv: res.S.lvl, hp: res.S.hp, coins: res.S.coins, gear: Object.fromEntries(Object.entries(res.S.gear || {}).map(([k, v]) => [k, v ? v.kind + ':' + SIM.GEAR.RAR[v.rar].id + ':' + v.lv : null])), mhp: SIM.maxHP(res.S), tough: SIM.STATS ? 0 : 0 }; }, [id]);
  r.frames.forEach(([tag, url], i) => fs.writeFileSync(`${OUT}/L${lap}_${id}_${String(i).padStart(2, '0')}_${tag}.jpg`, Buffer.from(url.split(',')[1], 'base64')));
  const L = Object.assign({ lap }, r.log, { heroLv: r.lv, coins: r.coins, gear: r.gear }); all.push(L);
  console.log(JSON.stringify(L)); }
await p.evaluate(() => window.__art.prepare('farm'));
fs.writeFileSync(`${OUT}/log.json`, JSON.stringify({ visits: all, errors: errs }, null, 1));
console.log('errors:', errs.length, errs.slice(0, 10));
await b.close();
