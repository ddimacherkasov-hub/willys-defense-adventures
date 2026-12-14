// Location 3 — GAS STATION by the highway (willy.md §7, §13j: tier 2, sunset, key art C). Owned by Denis + Vasily.
// A forecourt with pumps (lots of gas cans: chain explosions), the shop's shelves behind it, a repair garage on the right,
// cars and trailers along the highway at the bottom, a gold stash in the garage. Loot focus: scrap, shells, coins.
(function (root) {
  const def = ({ h1, door, wavy, roadY, kerb }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const RP = [[-300, 2290], [800, 2195], [1800, 2310], [2800, 2190], [3800, 2300], [5100, 2215]], ry = (x) => Math.round(roadY(RP, x));   // the highway bends a little (ROADP)
    const HWY = 2250;                                                         // the highway: a long dirt strip at the bottom
    const DIRT = [[2400, 1250, 1.6], [4000, 950, 0.8]];                     // the forecourt and the garage yard (asphalt)
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };   // a building: sprite + footprint; returns its door (sim.js door(): the point k px out of it)
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;   // props (willy.md §13j «огляд локацій»): H = height in world px
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    const PATHS = [], PADS = [], P = (pts, amp = 50) => PATHS.push(wavy(pts, amp, PATHS.length * 5.9));   // dirt paths (sim.js pathMask, as on the farm)
    const shop = bld('gas_station', 2400, 700, 0.55, 462, 400);            // the shop
    put('gas_canopy', 2400, 1420, 540);                                     // the fuel island under its canopy (see-through from behind)
    const diner = bld('gas_diner', 3250, 820, 0.565, 520, 466);                       // the roadside diner
    const garage = bld('warehouse_b', 4100, 700, 0.429, 600, 421);                     // the repair garage
    const shed = bld('p_cabin', 1080, 680, 0.65, 300, 280);                         // the shed on the left
    // the shop's shelves (cabinets) dragged out around the door, a vending machine and the ice chest beside them
    [[2150, 840, 0], [2330, 880, 1], [2610, 850, 0], [1950, 930, 1], [2790, 920, 0]].forEach(([x, y, f]) => CONT.push(['cabinet', x, y, f]));
    prop('p_vending', 2700, 760, 200, 40); prop('p_pallets', 1830, 800, 100, 60, 1);
    [[1960, 640], [2860, 640], [2880, 480]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));   // stock crates beside the shop
    // the repair garage: toolboxes along the wall, tyres and barrels, crates, the stash in the corner
    [[3700, 900], [3860, 870], [4020, 910], [4180, 880]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0]));
    prop('p_tyres', 3560, 820, 110, 50); prop('p_barrels', 4340, 960, 120, 55, 1); prop('p_tyres', 4420, 1280, 110, 50, 1);
    [[3900, 1160], [4120, 1190]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    CONT.push(['stash', 4520, 1060, 0]);
    [[1000, 800], [1160, 830]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0])); CONT.push(['crate', 900, 1020, 0]);   // the shed
    prop('p_airpump', 2950, 1330, 150, 24); prop('p_barrels', 700, 950, 120, 55);
    // forecourt and highway cars; bins and boxes everywhere people dropped them
    [[1880, 1520], [2920, 1520], [1200, ry(1200)], [2450, ry(2450) + 40], [3650, ry(3650) + 30], [4350, ry(4350)]].forEach(([x, y], i) => CONT.push(['car', x, y, i % 2]));
    [[1800, 950], [3020, 930], [2420, 1640], [1580, 1760], [3320, 1780], [4520, 1520]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    [[1700, 1160], [3120, 1170], [1980, 1060], [2820, 1060], [600, 1900], [4500, 700], [1300, 1320], [3330, 1300]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1400, 1500], [3400, 1050], [2780, ry(2780) - 210], [800, ry(800) - 210], [4400, 1900]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));   // off the bending highway
    // along the highway: billboards and signs; the desert beyond it
    prop('p_billboard', 1550, 2020, 380, 30); prop('p_billboard', 3950, 2030, 380, 30, 1); prop('p_roadsign', 1000, 2050, 230, 14); prop('p_roadsign', 4600, 2480, 230, 14, 1);
    prop('p_tyres', 2100, 2560, 110, 50); prop('p_barrels', 3300, 2600, 120, 55); put('p_pallets', 600, 2550, 100, 1); prop('p_vending', 2900, 2520, 200, 40, 1);
    // the pickup's parking spot and the track it came in by (off the west edge); worn trails from it to the forecourt and to every door,
    // on past the garage to the boss's yard and off the east edge; a trail down to the highway
    PADS.push([145, 1155, 400, 1005, 70]); P([[160, 1150], [60, 1090], [-60, 1010], [-220, 960]], 0);
    P([[400, 1200], [700, 1290], [1050, 1310], [1400, 1260], [1720, 1250]]);
    P([[860, 1300], [1000, 1120], [shed(150)[0] + 40, 900], shed(150), shed(40)]);
    P([[2190, 1000], [2230, 900], shop(150), shop(40)], 25);
    P([[2980, 1010], [3040, 950], diner(150), diner(40)], 25);
    P([[3110, 1260], [3380, 1200], [3560, 1090], [3760, 960], garage(150), garage(40)]);
    P([[4380, 1120], [4560, 1230], [4800, 1330], [5050, 1420]]);
    P([[2470, 1610], [2420, 1850], [2480, ry(2480) - 150]], 30);
    // the highway after the end (willy.md §13j «загородження»): a roadblock of concrete blocks and cones, sandbags, a burnt-out wreck,
    // concrete rubble, a spilled drum, a fallen pole; oil and soot on the asphalt, dry weeds in the cracks, tumbleweed scrub all over
    const STAINS = [];
    prop('r_barrier', 2040, ry(2040) - 45, 140, 52); prop('r_barrier', 2175, ry(2175) + 45, 140, 52, 1); put('r_cones', 2290, ry(2290) - 10, 78); put('r_cones', 1960, ry(1960) + 105, 72, 1);
    prop('r_sandbags', 1780, ry(1780) + 110, 90, 62); prop('r_wreck', 3100, ry(3100) + 55, 160, 85); STAINS.push([3100, ry(3100) + 60, 180, 0.55], [3020, ry(3020) + 10, 80, 0.4]);
    prop('r_rubble2', 4000, ry(4000) + 120, 95, 50); prop('r_rubble', 520, ry(520) + 130, 85, 45); prop('r_drum', 900, ry(900) - 85, 82, 32, 1); STAINS.push([860, ry(860) - 65, 80, 0.55]);
    put('r_pole', 3420, ry(3420) - 150, 110);
    [[1450, 30, 50], [2600, -60, 45], [3800, 70, 55], [4600, -20, 40]].forEach(([x, dy, r]) => STAINS.push([x, ry(x) + dy, r, 0.35]));
    for (const [n, x, y, H, f] of kerb(RP, 340, 60, 4760, ['t_straw', 't_drygrass', 't_thorn', 't_crackweed'], 5)) put(n, x, y, H, f);
    for (let i = 0; i < 34; i++) { const x = 150 + h1(i * 3.3 + 0.2) * 4500, y = 420 + h1(i * 3.3 + 0.7) * 2300; if (Math.abs(y - ry(x)) < 250 || (Math.abs(x - 2400) < 800 && Math.abs(y - 1250) < 450)) continue;
      put(['t_shrub', 't_straw', 't_drygrass', 't_thorn'][i % 4], Math.round(x), Math.round(y), 45 + 35 * h1(i + 0.3), i % 2); }   // scrub over the sand, not on the forecourt
    const JUNK = ['j_can', 'j_can2', 'j_tyre', 'j_scrap', 'j_wrench', 'j_bag', 'j_plank'];
    for (let i = 0; i < 150; i++) DECOR.push([JUNK[Math.floor(h1(i * 11 + 0.3) * JUNK.length)], 200 + h1(i * 11 + 1) * 4400, 500 + h1(i * 11 + 2) * 2100, 0.16 + 0.08 * h1(i * 11 + 3), h1(i * 11 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'GAS STATION', tier: 2, mood: 'sunset',
      ground: has('ground_gas') ? 'ground_gas' : 'ground_tex', patch: 'asphalt_patch',   // forecourt and highway
      WORLD: { x0: 0, y0: 0, x1: 4800, y1: 2800 },
      START: [520, 1320], TRUCK: [300, 1160],
      MIX: { shambler: 55, crawler: 15, runner: 30 },   // zombie types in % (zombies.js; willy.md §13j step 6)
      BOSS: { t: 'trucker', x: 4360, y: 1120 },   // the mini-boss (zombies.js; willy.md §13j 6d): the Trucker guards the stash in the garage
      ZONES: [[1500, 1350, 260, 6], [2400, 1050, 320, 8], [2400, 1900, 320, 8], [3980, 1070, 320, 8], [3800, 2000, 300, 6]],
      ROCKS: [[300, 2500, 1.0], [4650, 2550, 0.9], [2600, 2700, 0.8], [1150, 2560, 0.9], [3600, 430, 0.8]],
      TREES: [[250, 600, 1.0], [4650, 450, 1.1], [1500, 450, 0.9], [3300, 420, 0.9], [600, 1550, 0.85], [4650, 1700, 0.9], [1500, 2700, 1.0], [3800, 2720, 0.9]],
      GAS: [[2100, 1260], [2300, 1250], [2500, 1260], [2700, 1250], [3600, 960], [1450, 2000]],   // the pumps: one shot sets off the row
      ROADP: [{ P: RP, rh: 340 }], STAINS,                                       // the highway (scene.js groundMask); oil and soot on it
      TUFTSET: ['t_drygrass', 't_straw', 't_shrub', 't_thorn', 't_deadweed'], GROUND2: { tex: 'sand_track_tex', ts: 520, tint: [0.95, 0.9, 0.82], rim: [0.5, 0.4, 0.26] },
      DIRT, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).gas = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
