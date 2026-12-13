// Location 3 — GAS STATION by the highway (willy.md §7, §13j: tier 2, sunset, key art C). Owned by Denis + Vasily.
// A forecourt with pumps (lots of gas cans: chain explosions), the shop's shelves behind it, a repair garage on the right,
// cars and trailers along the highway at the bottom, a gold stash in the garage. Loot focus: scrap, shells, coins.
(function (root) {
  const def = ({ h1 }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const HWY = 2250;                                                         // the highway: a long dirt strip at the bottom
    const DIRT = [[2400, 1250, 1.6], [4000, 950, 0.8]];                     // the forecourt and the garage yard (asphalt)
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33) => { DECOR.push([n, x, y, k, 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 }); };   // a building: sprite + footprint
    bld('gas_station', 2400, 700, 0.55, 462, 400);                         // the shop, its shelves (cabinets) carried out in front
    // the shop: a row of shelves (cabinets) with boxes, stock crates behind it
    for (let i = 0; i < 5; i++) CONT.push(['cabinet', 2160 + i * 130, 820, i % 2]);
    [[1960, 640], [2860, 640], [2880, 480]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));   // stock crates beside the shop
    for (let i = 0; i < 9; i++) DECOR.push([i % 4 === 2 ? 'fence_broken' : 'fence', 1950 + i * 150, 400, 0.42, 0]);
    // the repair garage: toolboxes along the wall, crates, the stash in the corner
    [[3700, 900], [3860, 870], [4020, 910], [4180, 880]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0]));
    [[3900, 1160], [4120, 1190]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    CONT.push(['stash', 4520, 1060, 0]);
    // a shed on the left
    [[1000, 800], [1160, 830]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0])); CONT.push(['crate', 900, 1020, 0]);
    // forecourt and highway cars; bins and boxes everywhere people dropped them
    [[1880, 1520], [2920, 1520], [1200, HWY], [2450, HWY + 40], [3650, HWY + 30], [4350, HWY]].forEach(([x, y], i) => CONT.push(['car', x, y, i % 2]));
    [[1800, 950], [3020, 930], [2420, 1640], [1580, 1760], [3320, 1780], [4520, 1520]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    [[1700, 1160], [3120, 1170], [1980, 1060], [2820, 1060], [600, 1900], [4500, 700], [1300, 1320], [3330, 1300]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1400, 1500], [3400, 1050], [2780, 2180], [800, 2000], [4400, 1900]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));
    const JUNK = ['j_can', 'j_can2', 'j_tyre', 'j_scrap', 'j_wrench', 'j_bag', 'j_plank'];
    for (let i = 0; i < 150; i++) DECOR.push([JUNK[Math.floor(h1(i * 11 + 0.3) * JUNK.length)], 200 + h1(i * 11 + 1) * 4400, 500 + h1(i * 11 + 2) * 2100, 0.16 + 0.08 * h1(i * 11 + 3), h1(i * 11 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'GAS STATION', tier: 2, mood: 'sunset',
      ground: has('ground_gas') ? 'ground_gas' : 'ground_tex', patch: 'asphalt_patch',   // forecourt and highway
      WORLD: { x0: 0, y0: 0, x1: 4800, y1: 2800 },
      START: [520, 1320], TRUCK: [300, 1160],
      MIX: { shambler: 55, crawler: 15, runner: 30 },   // zombie types in % (zombies.js; willy.md §13j step 6)
      BOSS: { t: 'trucker', x: 4360, y: 1120 },   // the mini-boss (zombies.js; willy.md §13j 6d): the Trucker guards the stash in the garage
      ZONES: [[1500, 1350, 260, 6], [2400, 1050, 320, 8], [2400, 1900, 320, 8], [4050, 1050, 320, 8], [3800, 2000, 300, 6]],
      ROCKS: [[300, 2500, 1.0], [4650, 2550, 0.9]],
      TREES: [[250, 600, 1.0], [4650, 450, 1.1], [1500, 450, 0.9]],
      GAS: [[2100, 1260], [2300, 1250], [2500, 1260], [2700, 1250], [3600, 960], [1450, 2000]],   // the pumps: one shot sets off the row
      ROADS: [[-2000, 6800, HWY, 340]],                                          // the highway
      DIRT, DECOR, CONT, SOLIDS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).gas = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
