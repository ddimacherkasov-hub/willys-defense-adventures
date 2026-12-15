// Run each aspect ratio in an isolated Node process so the level registry is fresh.
const assert = require('node:assert/strict');
if (!process.argv[2]) {
  for (const ratio of [1.6, 16/9, 19.5/9, 2.25]) {
    require('node:child_process').execFileSync(process.execPath, [__filename, String(ratio)], {stdio:'inherit'});
  }
} else {
  global.WDA_AR = +process.argv[2];
  global.window = global;
  const live = require('node:path').resolve(__dirname, '../../live');
  for (const file of require('node:fs').readdirSync(live)) {
    if (/^loc_.*\.js$/.test(file)) require(live + '/' + file);
  }
  const sim = require('../../live/sim.js');
  assert(sim.LOCS.gas && sim.LOCS.park);
  assert.equal(sim.VIEW.W, 2 * Math.round(540 * global.WDA_AR));
  assert.equal(sim.controlsFor({loc:'farm'}).med, sim.BTN.med);
  for (const [id,v] of Object.entries(sim.LOCS)) {
    assert.equal(sim.controlsFor({loc:id}), sim.controlsFor({loc:'farm'}));
    const b = sim.controlsFor({loc:id}), map = sim.miniRect(v);
    for (const name of ['band','med','food','gear','bag']) {
      const t = b[name], s = sim.create(id);
      assert(t.y - t.hit > map.y + map.h/2 && t.y + t.hit < sim.VIEW.H);
      assert(sim.hudHit(s,t.x,t.y));
      for (const other of [b.med,b.food,b.band,b.gear,b.bag,b.reload,b.swap,b.throw,b.tnext,sim.FIRE_BTN]) {
        if (t !== other) assert(Math.hypot(t.x-other.x,t.y-other.y) >= t.hit+other.hit, id + ' overlap ' + name);
      }
      s.hp = 50;
      s.med = s.band = s.food = 3;
      sim.step(s, {click:1,cx:t.x,cy:t.y});
      if (name === 'gear' || name === 'bag') assert.equal(s.menu,name);
      else assert.equal(s[name],2);
    }
    for (const old of [{x:sim.VIEW.W-605,y:480},{x:sim.VIEW.W-235,y:580},{x:sim.VIEW.W-420,y:520}]) {
      const s = sim.create(id);
      s.hp = 50;
      s.med = s.band = s.food = 3;
      sim.step(s,{click:1,cx:old.x,cy:old.y});
      assert.deepEqual([s.med,s.band,s.food],[3,3,3]);
    }
  }
  console.log('PASS shared controls at width ' + sim.VIEW.W);
}
