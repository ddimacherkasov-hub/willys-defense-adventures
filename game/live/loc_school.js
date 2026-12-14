// Location — HIGH SCHOOL YARD (willy.md §13x: tier 3, after the industrial zone). Owned by Denis + Vasily.
// The school at the top, a playground on the left, a basketball court and bleachers on the right, the yellow bus by the road,
// lockers dragged out into the yard, teachers' cars; the football team, the cheerleaders, the band and the coach still hang
// around (Denis). The Janitor guards the gold stash behind the gym. Loot focus: a bit of everything, cloth and medicine.
(function (root) {
  const def = ({ h1, door, wavy, roadY, kerb }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const RP = [[-300, 2620], [1000, 2560], [2200, 2640], [3300, 2570], [4400, 2630], [5600, 2580]], ry = (x) => Math.round(roadY(RP, x));   // the road below the yard
    const DIRT = [[3850, 1650, 1.3, 'asphalt_patch'], [2400, 1550, 0.9, 'concrete_patch'], [4400, 2250, 0.8, 'asphalt_patch']];   // the court; the front yard; the teachers' lot
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    const school = bld('school_building', 2400, 1200, 0.95, 1162, 866, 0.42);
    const bus = bld('school_bus', 1500, 2330, 0.5, 646, 414, 0.3);          // the yellow bus by the road
    prop('sc_flag', 2050, 1450, 260, 16); put('sc_bikes', 2850, 1420, 110); put('sc_bikes', 3000, 1440, 110, 1);
    // the playground on the left
    prop('sc_slide', 900, 1350, 170, 60); prop('p_swing', 1250, 1250, 190, 70); prop('sc_seesaw', 1100, 1600, 90, 55); prop('sc_picnic', 1500, 1650, 100, 55); prop('sc_picnic', 700, 1750, 100, 55, 1);
    // the court and the bleachers on the right
    prop('sc_hoop', 3450, 1500, 240, 18); prop('sc_hoop', 4300, 1520, 240, 18, 1); prop('sc_bleachers', 3900, 1150, 150, 90); prop('sc_bleachers', 4550, 1950, 150, 90, 1);
    // lockers dragged out into the yard (cabinets to search), boxes of school things, crates of gym gear
    [[2050, 1650, 0], [2350, 1700, 1], [2700, 1650, 0]].forEach(([x, y, f]) => CONT.push(['cabinet', x, y, f]));
    prop('sc_lockers', 2200, 1600, 150, 45); prop('sc_lockers', 2850, 1600, 150, 45, 1);
    [[1300, 1450], [1750, 1500], [3100, 1800], [3600, 1950], [900, 2000], [2500, 1950], [2000, 2050]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[3700, 1400], [4100, 1450], [3650, 1800], [1050, 1050]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    [[1700, 1250], [3200, 1350], [800, 2200], [4800, 1500]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    [[4200, 2250], [4600, 2250], [4400, 2420]].forEach(([x, y], i) => CONT.push(['car', x, y, i % 2]));   // the teachers' cars
    // behind the gym (the school's right wing): the Janitor's corner
    CONT.push(['stash', 3500, 800, 0], ['toolbox', 3300, 780, 0], ['toolbox', 3650, 900, 0]);
    prop('sp_dumpster', 3800, 850, 120, 60); prop('p_drums', 3250, 920, 100, 45);
    // trodden paths (sim.js pathMask): the pickup's spot and the way in; across the yard to the doors, to the playground, the court and the back
    const PATHS = [], PADS = [[175, 2305, 430, 2155, 70]], P = (pts, amp = 45) => PATHS.push(wavy(pts, amp, PATHS.length * 5.7));
    P([[190, 2300], [80, 2240], [-50, 2180], [-220, 2140]], 0);
    P([[420, 2350], [800, 2150], [1300, 1950], [1900, 1880], [2300, 1700], school(200), school(150), school(40)]);
    P([[1300, 1950], [1100, 1750], [1000, 1500]], 30); P([[2300, 1850], [2900, 1900], [3400, 1800], [3700, 1700]]);
    P([[3150, 1250], [3250, 1000], [3400, 880]], 25); P([[4400, 2150], [4300, 1900], [4000, 1800]], 30);
    P([[bus(150)[0] + 60, ry(1500) - 150], bus(150), bus(40)], 0);
    // the road after the end: a wreck, a sawhorse and cones at the bus stop; weeds and litter
    const STAINS = [];
    prop('r_wreck', 2900, ry(2900) + 55, 150, 80, 1); STAINS.push([2900, ry(2900) + 60, 170, 0.55]);
    prop('r_sawhorse', 900, ry(900) + 50, 110, 40); put('r_cones', 1000, ry(1000) - 40, 72); prop('r_rubble', 4000, ry(4000) - 120, 90, 48);
    [[600, 20, 45], [2000, -30, 55], [3600, 40, 50]].forEach(([x, dy, r]) => STAINS.push([x, ry(x) + dy, r, 0.35]));
    for (const [n, x, y, H, f] of kerb(RP, 300, 60, 5150, ['t_grass', 't_dandelion', 't_crackweed', 't_dock'], 13)) put(n, x, y, H, f);
    for (let i = 0; i < 36; i++) { const x = 150 + h1(i * 2.7 + 0.5) * 4900, y = 420 + h1(i * 2.7 + 0.9) * 2600; if (Math.abs(y - ry(x)) < 220) continue;
      put(['t_grass', 't_dandelion', 't_flowers', 't_dock'][i % 4], Math.round(x), Math.round(y), 45 + 30 * h1(i + 0.6), i % 2); }
    const JUNK = ['j_can', 'j_can2', 'j_bag', 'j_shoe', 'j_plank', 'j_feather'];
    for (let i = 0; i < 150; i++) DECOR.push([JUNK[Math.floor(h1(i * 17 + 0.9) * JUNK.length)], 200 + h1(i * 17 + 1) * 4800, 500 + h1(i * 17 + 2) * 2500, 0.16 + 0.08 * h1(i * 17 + 3), h1(i * 17 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'HIGH SCHOOL', tier: 3, mood: 'dusk',
      ground: has('ground_park') ? 'ground_park' : 'ground_tex', patch: 'asphalt_patch',
      WORLD: { x0: 0, y0: 0, x1: 5200, y1: 3000 },
      START: [560, 2460], TRUCK: [330, 2310],
      MIX: { shambler: 45, crawler: 10, runner: 25, spitter: 10, shooter: 10 },
      BOSS: { t: 'janitor', x: 3500, y: 980 },   // the Janitor guards the stash behind the gym (willy.md §13x)
      ZONES: [[1100, 1500, 320, 8], [2400, 1800, 340, 9], [3900, 1650, 340, 9], [4400, 2300, 260, 5], [3450, 950, 280, 7], [1500, 2150, 260, 5]],
      ROCKS: [[300, 700, 0.9], [4950, 900, 1.0]],
      TREES: [[250, 500, 1.0], [600, 1000, 1.0], [4900, 600, 1.1], [5000, 1300, 1.0], [4950, 2000, 0.9], [1500, 500, 0.95], [3400, 450, 1.0], [300, 2850, 1.0], [2300, 2880, 0.9], [3900, 2880, 1.0]],
      GAS: [[1700, 2200], [4750, 2420], [3300, 900]],
      ROADP: [{ P: RP, rh: 300 }], STAINS,
      TUFTSET: ['t_grass', 't_dandelion', 't_flowers', 't_dock', 't_deadweed'], GROUND2: { tex: 'dirt_tex', ts: 640, tint: [0.9, 0.84, 0.74], sat: 0.62, rim: [0.3, 0.24, 0.16] },
      DIRT, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).school = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
