// Run from game with Playwright installed. Serve only build inputs, on loopback.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../../../.claude/skills/ref2game/scripts/package.json', import.meta.url));
const { chromium } = require('playwright');
const files = ['index.html', 'manifest.webmanifest', ...readdirSync('live').filter(n => n.endsWith('.js')),
  ...['assets', 'icons'].flatMap(dir => readdirSync('live/' + dir).filter(n => n.endsWith('.png')).map(n => dir + '/' + n))];
const template = readFileSync('../.claude/skills/ref2game/templates/pwa/sw.js', 'utf8');
const html = readFileSync('live/index.html', 'utf8').replace('<script>', '<script>window.__STATIC__=1</script><script>');
let version = 1;
const server = createServer((req, res) => {
  const f = req.url.split('?')[0].slice(1) || 'index.html';
  if (f !== 'sw.js' && !files.includes(f)) return res.writeHead(404).end();
  const mime = { html: 'text/html', png: 'image/png', js: 'text/javascript', webmanifest: 'application/manifest+json' };
  res.setHeader('Content-Type', mime[f.split('.').pop()]);
  res.setHeader('Cache-Control', 'no-store');
  if (f === 'sw.js') return res.end(template.replace('__VERSION__', 'wda-test-' + version).replace('__FILES__', JSON.stringify(['./', ...files])));
  res.end(f === 'index.html' ? html : readFileSync('live/' + f));
});
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 915, height: 412 }, hasTouch: true });
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  p.setDefaultTimeout(120000);
  for (const mode of ['eager', 'stream']) {
    await p.goto(url + '?render&' + mode);
    await p.waitForFunction(() => window.__ready);
    const result = await p.evaluate(() => {
      const readyMs = Math.round(performance.now());
      const gl = G.gl, draw = gl.drawArrays;
      let calls = 0;
      gl.drawArrays = function (...args) { calls++; draw.apply(this, args); };
      SCENE.render(0);
      gl.drawArrays = draw;
      return { readyMs, resident: __art.count(), calls };
    });
    console.log(mode, result);
  }
  await p.evaluate(async () => {
    await caches.open('unrelated');
    await navigator.serviceWorker.register('sw.js');
  });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  version++;
  await p.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await p.waitForFunction(async () => (await caches.has('wda-test-2')) && !(await caches.has('wda-test-1')));
  assert(await p.evaluate(() => caches.has('unrelated')));
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForFunction(() => window.__ready);
  const counts = await p.evaluate(async () => {
    const sizes = [], initial = __art.count();
    for (const id of Object.keys(SIM.LOCS)) {
      await __art.prepare('farm', id);
      await __art.prepare(id);
      sizes.push([id, __art.count()]);
      await __art.prepare('farm');
      if (__art.count() !== initial) throw Error('resident set drift');
    }
    const s = SIM.spawn(0);
    s.travel = { to: 'gas', t0: s.t };
    localStorage.setItem('wda.save.v1', JSON.stringify({v:1,play:s}));
    return sizes;
  });
  console.log('offline', counts);
  await p.goto(url + '?quality=eco');
  await p.waitForFunction(() => window.__ready && window.LIB.eco);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.SCENE?.state?.loc === 'gas' && !SCENE.state.travel);
  const restored = p.waitForEvent('load');
  await p.evaluate(() => {
    const ext = G.gl.getExtension('WEBGL_lose_context');
    if (!ext) throw Error('WEBGL_lose_context unavailable');
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 200);
  });
  await restored;
  await p.waitForFunction(() => window.__ready);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('wda.save.v1')).play.loc), 'gas');
  assert.deepEqual(errors, []);
  console.log('PASS update, offline travel, eco, save and context restoration');
} finally {
  await browser.close();
  server.close();
}
