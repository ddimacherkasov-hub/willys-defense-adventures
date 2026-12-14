// From game with serve.cjs running. Use a fresh browser and an output folder outside the checkout.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../../../.claude/skills/ref2game/scripts/package.json', import.meta.url));
const { chromium } = require('playwright');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist']});
try {
  const p = await browser.newPage({viewport:{width:915,height:412}, isMobile:true, hasTouch:true});
  const url = 'http://127.0.0.1:8931/live/index.html';
  const errors = [];
  p.setDefaultTimeout(120000);
  p.on('pageerror', error => errors.push(error.message));
  p.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.__ready);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
  const fire = await p.evaluate(() => ({x: Math.round(SIM.FIRE_BTN.x * innerWidth / G.W), y: Math.round(SIM.FIRE_BTN.y * innerHeight / G.H), id:2}));
  await touch('touchStart', [{x:110,y:285,id:1}]);
  await touch('touchMove', [{x:166,y:285,id:1}]);
  await touch('touchStart', [{x:166,y:285,id:1},fire]);
  await p.waitForFunction(() => SCENE.state?.vx > 0 && SCENE.state.firing);
  await p.screenshot({path: out + '/touch.png'});
  await touch('touchEnd', []);
  console.log('PASS move and FIRE with two touches');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#controls:visible');
  const sliders = p.locator('#controls input');
  await sliders.first().press('Home');
  await sliders.last().press('End');
  assert.deepEqual(await p.evaluate(() => SCENE.controls), {size:0.75,alpha:1});
  await p.screenshot({path:out + '/pause.png'});
  await p.evaluate(() => {
    const s = SCENE.state;
    s.menu = null;
    s.travel = {to:'gas',t0:s.t};
  });
  await p.waitForFunction(() => SCENE.state?.loc === 'gas' && !SCENE.state.travel);
  const tapSlot = async name => {
    const [x,y] = await p.evaluate(key => {
      const b = SIM.controlsFor(SCENE.state)[key];
      const r = document.querySelector('#c').getBoundingClientRect();
      return [r.left + b.x * r.width / G.W, r.top + b.y * r.height / G.H];
    }, name);
    await p.touchscreen.tap(x,y);
  };
  await p.evaluate(() => { Object.assign(SCENE.state, {hp:40,band:3}); });
  await tapSlot('band');
  await p.waitForFunction(() => SCENE.state.band === 2);
  for (const key of ['bag','gear']) {
    await tapSlot(key);
    await p.waitForFunction(name => SCENE.state.menu === name,key);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !SCENE.state.menu);
  }
  console.log('PASS raid quick slot, backpack and equipment via touch');
  await p.goto(url + '?render&stream');
  await p.waitForFunction(() => window.__ready);
  assert.deepEqual(await p.evaluate(() => [localStorage.getItem('wda.hud.size'),localStorage.getItem('wda.hud.alpha')]), ['75','100']);
  console.log('PASS adjustable controls and saved preferences');
  for (const [id, x, y, clock] of [
    ['farm',1180,860,20],['farm',1180,860,390],['farm',1180,860,485],
    ['gas',2700,760,0],['industrial',3600,2480,0],['park',1650,1000,0],
    ['school',1500,2330,0],['supermarket',2600,1200,0],['suburb',1500,1560,0]
  ]) {
    const frame = await p.evaluate(async ([id,x,y,clock]) => {
      await __art.prepare(id);
      const s = SIM.create(id);
      s.fT = clock;
      s.cam = [x - G.W / 2, y - G.H * 0.7];
      s.x = x + 170; s.y = y + 30; s.t = 3;
      if (id === 'park') {
        const boss = s.z.find(z => z.boss);
        if (boss) boss.m = 'chase';
      }
      SCENE.state = s;
      SCENE.render(s.t);
      if (G.gl.getError() !== G.gl.NO_ERROR) throw Error('WebGL error on ' + id);
      return document.getElementById('c').toDataURL('image/jpeg',0.88);
    }, [id,x,y,clock]);
    fs.writeFileSync(out + '/' + id + clock + '.jpg', Buffer.from(frame.split(',')[1],'base64'));
  }
  assert.deepEqual(errors, []);
  console.log('PASS all seven locations and farm lighting');
} finally { await browser.close(); }
