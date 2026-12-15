const assert = require('node:assert/strict');
const { LOCS, RAID } = require('../../live/sim.js');
const { TextureSets } = require('../../live/textures.js');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../../live/assets.js'), 'utf8');
const assets = JSON.parse(source.replace(/^window\.ASSETS = /, '').replace(/;\s*$/, ''));

async function test() {
  const { shared, local } = TextureSets.groups(LOCS, assets, RAID.PINS);
  const all = Object.keys(assets);
  assert(shared.size < all.length);
  for (const [id, level] of Object.entries(LOCS)) {
    const data = JSON.stringify(level);
    for (const n of all) if (!shared.has(n) && data.includes(JSON.stringify(n))) {
      assert(local.get(id).has(n), id + ' missing ' + n);
    }
  }
  console.log('PASS all level references covered');
  const resident = new Set();
  let fail = true, active = 0, peak = 0;
  const art = TextureSets.create(LOCS, assets, async n => {
    assert(!resident.has(n));
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    if (fail && n === 'bg_mm_gas') throw Error('offline');
    resident.add(n);
  }, n => assert(resident.delete(n)), () => {}, false, RAID.PINS);
  await art.prepare('farm');
  for (const pin of Object.values(RAID.PINS)) if (pin.art) assert(resident.has(pin.art), pin.art);
  console.log('PASS county map overlays available from farm');
  assert(peak <= 12);
  assert.deepEqual(resident, shared);
  await art.prepare('school');
  await assert.rejects(art.prepare('gas'), /offline/);
  assert(!art.ready('gas') && resident.has('bg_mm_school'));
  fail = false;
  await art.prepare('gas');
  assert(!resident.has('bg_mm_school') && resident.has('bg_mm_gas'));
  console.log('PASS failed transition, retry and eviction');
  for (let i = 0; i < 3; i++) for (const id of Object.keys(LOCS)) {
    await art.prepare('farm', id);
    assert(art.ready('farm', id));
    await art.prepare(id);
    assert.deepEqual(resident, new Set([...shared, ...local.get(id)]));
    await art.prepare('farm');
    assert.deepEqual(resident, shared);
  }
  console.log('PASS three complete travel cycles without asset growth');
}
test().catch(e => { console.error(e); process.exitCode = 1; });
