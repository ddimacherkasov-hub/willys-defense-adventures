// Location — SUPERMARKET (willy.md §13x: tier 2, after the gas station). Owned by Denis + Vasily.
// A big store on a parking lot: carts everywhere, cars in the bays, the shelves dragged out by looters at the doors, a loading
// dock round the back with pallets and dumpsters; the Store Manager guards the gold stash at the dock. Loot focus: food, medicine.
(function (root) {
  const def = ({ h1, door, wavy, roadY, kerb }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const RP = [[-300, 2560], [900, 2500], [2000, 2590], [3100, 2510], [4200, 2580], [5500, 2520]], ry = (x) => Math.round(roadY(RP, x));   // the road below the lot
    const DIRT = [[4150, 950, 0.9, 'concrete_patch'], [1150, 900, 0.6, 'concrete_patch']];   // the dock apron; the storage yard
    const LOTS = [[1000, 1300, 4350, 2280]];   // the parking lot (scene.js: asphalt strips and bay lines)
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    const store = bld('sm_building', 2600, 1200, 0.9, 1306, 806, 0.42);    // the store: the doors face the lot
    // the lot: cars in the bays, carts left anywhere, corrals; looters dragged shelves and checkouts out of the doors
    [[1250, 1600], [1550, 1850], [2100, 1950], [3100, 1950], [3650, 1650], [4000, 1950], [2450, 2150]].forEach(([x, y], i) => CONT.push(['car', x, y, i % 2]));
    [[2350, 1480, 0], [2600, 1500, 1], [2860, 1470, 0]].forEach(([x, y, f]) => CONT.push(['cabinet', x, y, f]));   // the shelves at the doors
    [[2200, 1560], [3000, 1560], [1900, 1450], [3300, 1420], [2750, 1700], [1700, 2050], [3450, 2100]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1100, 1350], [4300, 1400], [900, 2000], [4600, 1900]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    prop('sp_shelf', 2480, 1440, 170, 40); prop('sp_shelf', 2740, 1440, 170, 40, 1); prop('sp_checkout', 3180, 1500, 150, 55); prop('sp_checkout', 2050, 1500, 150, 55, 1);
    prop('sp_sign', 1700, 1380, 120, 26); put('sp_baskets', 2930, 1600, 90); put('sp_baskets', 2290, 1620, 80, 1);
    [[1400, 1500], [1800, 1700], [2300, 1800], [2900, 1850], [3350, 1750], [3800, 1500], [4200, 2100], [1300, 2150], [3000, 2250], [2000, 1650]].forEach(([x, y], i) => prop('sp_cart', x, y, 100, 30, i % 2));
    prop('sp_corral', 1900, 1900, 110, 55); prop('sp_corral', 3400, 1900, 110, 55, 1); prop('sp_corral', 2650, 2050, 110, 55);
    // the loading dock round the back right: pallets, dumpsters, crates; the stash and its keeper
    [[3900, 900], [4120, 880], [4350, 930], [4050, 1080]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    CONT.push(['stash', 4450, 1120, 0], ['toolbox', 4250, 1150, 0]);
    prop('sp_pallet', 3780, 1000, 110, 55); prop('sp_pallet', 4500, 820, 110, 55, 1); prop('sp_dumpster', 4650, 1050, 120, 60); prop('sp_dumpster', 1000, 900, 120, 60, 1);
    prop('p_forklift', 4300, 760, 170, 55); prop('p_pallets2', 1200, 1000, 90, 50);
    bld('warehouse_b', 1150, 760, 0.4, 560, 393); bld('shipcont_a', 3300, 640, 0.46, 245, 240, 0.4); bld('shipcont_b', 3650, 600, 0.46, 266, 240, 0.4);   // storage behind
    bld('p_cabin', 780, 1600, 0.55, 254, 237);   // the lot attendant's booth
    prop('p_billboard', 650, 2250, 360, 30); prop('sp_dumpster', 1900, 900, 120, 60); prop('sp_pallet', 1500, 1000, 100, 50, 1);
    [[2000, 600, 'bush'], [2900, 650, 'bush2'], [600, 900, 'bush'], [4700, 1600, 'bush2'], [800, 1250, 'bush2']].forEach(([x, y, n], i) => prop(n, x, y, 110, 40, i % 2));
    // trodden paths (sim.js pathMask): the pickup's spot and the way in; to the store's doors, round to the dock, to the road
    const PATHS = [], PADS = [[175, 2245, 430, 2095, 70]], P = (pts, amp = 45) => PATHS.push(wavy(pts, amp, PATHS.length * 6.3));
    P([[190, 2240], [80, 2180], [-50, 2120], [-220, 2080]], 0);
    P([[420, 2290], [700, 2150], [950, 1950], [1150, 1800]]);
    P([[store(260)[0] - 80, 1640], store(150), store(40)], 20);
    P([[3550, 1500], [3700, 1300], [3800, 1150], [3950, 1050]]);
    P([[4300, 1250], [4700, 1350], [5000, 1450], [5350, 1500]]);
    P([[2600, 2300], [2580, ry(2580) - 150]], 20);
    // the road after the end: a wreck, an overturned row of carts as a barricade, cones; weeds and litter
    const STAINS = [];
    prop('r_wreck', 1500, ry(1500) + 50, 150, 80); STAINS.push([1500, ry(1500) + 55, 170, 0.55]);
    prop('r_barrier', 3300, ry(3300) - 50, 130, 50); put('r_cones', 3420, ry(3420) + 20, 72); prop('r_sandbags', 4200, ry(4200) + 95, 85, 60);
    [[700, 20, 50], [2600, -40, 55], [4800, 30, 45]].forEach(([x, dy, r]) => STAINS.push([x, ry(x) + dy, r, 0.35]));
    for (const [n, x, y, H, f] of kerb(RP, 300, 60, 5150, ['t_grass', 't_dandelion', 't_crackweed', 't_dock'], 11)) put(n, x, y, H, f);
    for (let i = 0; i < 30; i++) { const x = 150 + h1(i * 3.1 + 0.7) * 4900, y = 420 + h1(i * 3.1 + 0.2) * 2700; if (Math.abs(y - ry(x)) < 220 || (Math.abs(x - 2600) < 1700 && y > 1300 && y < 2300)) continue;
      put(['t_grass', 't_dock', 't_dandelion', 't_flowers'][i % 4], Math.round(x), Math.round(y), 45 + 30 * h1(i + 0.4), i % 2); }
    const JUNK = ['j_can', 'j_can2', 'j_bag', 'j_shoe', 'j_plank', 'j_scrap'];
    for (let i = 0; i < 160; i++) DECOR.push([JUNK[Math.floor(h1(i * 13 + 0.6) * JUNK.length)], 200 + h1(i * 13 + 1) * 4800, 500 + h1(i * 13 + 2) * 2500, 0.16 + 0.08 * h1(i * 13 + 3), h1(i * 13 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'SUPERMARKET', tier: 2, mood: 'evening',
      ground: has('ground_suburb') ? 'ground_suburb' : 'ground_tex', patch: 'asphalt_patch',
      WORLD: { x0: 0, y0: 0, x1: 5200, y1: 3000 },
      START: [560, 2400], TRUCK: [330, 2250],
      MIX: { shambler: 50, crawler: 10, runner: 20, fatty: 10, shooter: 10 },
      BOSS: { t: 'manager', x: 4300, y: 1250 },   // the Store Manager guards the stash at the loading dock (willy.md §13x)
      ZONES: [[1400, 1700, 300, 7], [2600, 1700, 340, 9], [3800, 1700, 300, 7], [2600, 2250, 260, 5], [4150, 1050, 300, 7]],
      ROCKS: [[400, 600, 0.9], [4900, 2800, 1.0]],
      TREES: [[250, 500, 1.0], [700, 1200, 0.9], [4900, 500, 1.1], [5000, 1700, 0.9], [1500, 600, 0.95], [3500, 480, 1.0], [300, 2800, 1.0], [2100, 2850, 0.9], [3700, 2850, 1.0]],
      GAS: [[1650, 1650], [3550, 1480], [2450, 2000]],
      ROADP: [{ P: RP, rh: 300 }], STAINS,
      TUFTSET: ['t_grass', 't_dandelion', 't_flowers', 't_dock', 't_crackweed'], GROUND2: { tex: 'dirt_tex', ts: 640, tint: [0.9, 0.84, 0.74], sat: 0.66, rim: [0.3, 0.24, 0.15] },
      DIRT, LOTS, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).supermarket = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
