// Location 5 — FUNFAIR (willy.md §7, §13j: tier 4, night with garlands). Owned by Denis + Vasily.
// The entrance with a car park, two arcade halls (rows of machines full of coins), food stalls with cabinets and boxes,
// bins along the paths, crates behind the stalls, two gold stashes (behind each hall). Loot focus: coins, cloth.
(function (root) {
  const def = ({ h1 }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const DIRT = [[1400, 1600, 1.2], [2600, 900, 1.3], [2600, 2250, 1.3], [4000, 1000, 1.2], [4000, 2300, 1.2]];   // plazas
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33) => { DECOR.push([n, x, y, k, 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 }); };   // a building: sprite + footprint
    bld('ferris_wheel', 1650, 1000, 0.684, 480, 640, 0.15); bld('circus_tent', 4750, 2750, 0.494, 422, 430);   // the landmarks
    // arcade hall 1 (top) and 2 (bottom right): two rows of three machines each
    for (const [ox, oy] of [[2300, 780], [3700, 2150]]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) CONT.push(['arcade', ox + i * 210, oy + j * 260, j]);
    CONT.push(['stash', 2950, 600, 0], ['stash', 4400, 2600, 1]);
    // food stalls: cabinets and boxes
    [[1300, 1300], [3900, 900]].forEach(([x, y], i) => CONT.push(['cabinet', x, y, i]));
    [[1450, 1350], [1200, 1480], [2400, 2100], [2700, 2150], [4100, 980], [3800, 1150], [2500, 1300], [4300, 1700]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1150, 1150], [2200, 2350], [2950, 2420], [4250, 800], [3550, 1250], [1600, 1950]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    // bins along the paths
    [[1700, 1500], [2000, 1100], [2000, 2000], [3100, 1100], [3200, 1700], [3300, 2050], [3500, 800], [4600, 1350], [4700, 1900], [1100, 2100]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    // the car park at the entrance
    [[750, 2300], [1050, 2550]].forEach(([x, y], i) => CONT.push(['car', x, y, i]));
    // garlands: lamp posts along the paths
    for (let i = 0; i < 8; i++) DECOR.push(['lamp_post', 1500 + i * 450, i % 2 ? 1500 : 1650, 0.55, 0]);
    for (let i = 0; i < 12; i++) DECOR.push([i % 5 === 2 ? 'fence_broken' : 'fence2', 400 + i * 150, 600, 0.42, 0]);
    [[1900, 1600], [3300, 1600], [4800, 1000]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]));
    const JUNK = ['j_can', 'j_can2', 'j_bag', 'j_shoe', 'j_feather', 'j_straw', 'j_plank'];
    for (let i = 0; i < 170; i++) DECOR.push([JUNK[Math.floor(h1(i * 17 + 0.5) * JUNK.length)], 200 + h1(i * 17 + 1) * 4800, 500 + h1(i * 17 + 2) * 2500, 0.16 + 0.08 * h1(i * 17 + 3), h1(i * 17 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'FUNFAIR', tier: 4, mood: 'night',
      ground: has('ground_park') ? 'ground_park' : 'ground_tex', patch: 'gravel_patch',   // plazas
      WORLD: { x0: 0, y0: 0, x1: 5200, y1: 3200 },
      START: [560, 1620], TRUCK: [330, 1460],
      MIX: { shambler: 30, crawler: 10, runner: 20, fatty: 15, spitter: 25 },   // zombie types in % (zombies.js; willy.md §13j step 6)
      BOSS: { t: 'bongo', x: 4240, y: 2580 },   // the mini-boss (zombies.js; willy.md §13j 6d): Bongo the clown guards the stash behind the far hall
      ZONES: [[1450, 1650, 280, 7], [2600, 1050, 320, 9], [2600, 2000, 320, 9], [4000, 1250, 320, 9], [4000, 2050, 340, 10]],
      ROCKS: [],
      TREES: [[250, 800, 1.0], [300, 2800, 1.1], [5000, 600, 1.0], [5000, 2900, 1.1], [1800, 2850, 1.0], [3500, 450, 1.0]],
      GAS: [[1800, 1250], [3400, 1400], [2300, 1700], [4500, 1550]],
      ROADS: [[-2000, 1500, 2420, 240]],                                         // the entrance road from the car park
      DIRT, DECOR, CONT, SOLIDS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).park = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
