// Location 4 — INDUSTRIAL ZONE (willy.md §7, §13j: tier 3, dusk). Owned by Denis + Vasily.
// Four fenced storage yards (pallets of crates, toolbox rows, an office with cabinets), barrels between them, and a far
// yard with two gold stashes behind the biggest group. Loot focus: scrap, nails, planks.
(function (root) {
  const def = ({ h1, door, wavy, roadY, kerb }) => {
    const RP = [[-300, 1680], [700, 1600], [1700, 1700], [2600, 1600], [3500, 1690], [4200, 1640]], ry = (x) => Math.round(roadY(RP, x));   // the service road (ROADP)
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const DIRT = [[1600, 900, 1.0], [3000, 900, 1.0], [1600, 2300, 1.0], [3000, 2300, 1.0], [4600, 1650, 1.2], [2330, 1300, 0.55]];   // yards; the far yard ends the road; the office lot
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };   // a building: sprite + footprint; returns its door (sim.js door(): the point k px out of it)
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;   // props (willy.md §13j «огляд локацій»): H = height in world px
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    const fenceRow = (x0, y, n) => { for (let i = 0; i < n; i++) if (i % 5 !== 3) put('p_chainfence', x0 + 90 + i * 150, y, 150, i % 2); };   // chain-link, a gap here and there
    // yard A and B: pallets of crates, 3 × 2 each
    for (const ox of [1350, 2750]) { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 3 !== 2) CONT.push(['crate', ox + i * 200, 790 + j * 210, (i + j) % 2]); fenceRow(ox - 200, 600, 6); }
    // yard C: a workbench row of toolboxes, boxes of parts
    for (let i = 0; i < 3; i++) CONT.push(['toolbox', 1300 + i * 250, 2200, 0]);
    [[1300, 2420], [1600, 2450], [1900, 2410]].forEach(([x, y]) => CONT.push(['box', x, y, 0])); fenceRow(1150, 2640, 6);
    // yard D: crates and toolboxes
    [[2800, 2180], [3020, 2200], [3240, 2170]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    [[2850, 2420], [3080, 2440], [3300, 2410]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0])); fenceRow(2600, 2640, 6);
    // the office between the yards
    const office = bld('p_cabin', 2330, 1230, 0.65, 300, 280);                          // the site office: its cabinets stand outside it
    [[2200, 1380], [2450, 1390]].forEach(([x, y], i) => CONT.push(['cabinet', x, y, i])); CONT.push(['cabinet', 4150, 1380, 0]);
    // the far yard: stashes, toolboxes, crates; forklifts and vans (cars) parked around
    CONT.push(['stash', 4750, 1500, 0], ['stash', 4800, 1800, 1]);
    [[4400, 1350], [4450, 1950]].forEach(([x, y]) => CONT.push(['toolbox', x, y, 0])); [[4300, 1650], [4950, 1650]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    [[1000, 1250], [3700, 1300], [3700, 2050], [2100, 2950]].forEach(([x, y], i) => CONT.push(['car', x, y, i % 2]));
    [[1150, 1700], [3600, 700], [4200, 2700], [2000, 600]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    [[900, 2000], [2560, 1260], [3500, 1600], [4100, 900]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1200, 1450], [2600, 1900], [3880, 1470], [2300, 1050]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));   // off the road
    const wh = bld('warehouse', 4650, 1180, 0.667, 782, 520);                       // the warehouse behind the far yard
    bld('shipcont_a', 900, 2550, 0.46, 245, 240, 0.4); bld('shipcont_b', 3950, 2620, 0.46, 266, 240, 0.4); bld('shipcont_a', 2300, 560, 0.46, 245, 240, 0.4);
    bld('shipcont_b', 1700, 2950, 0.46, 266, 240, 0.4); bld('shipcont_a', 2600, 2950, 0.46, 245, 240, 0.4); bld('shipcont_b', 3300, 2950, 0.46, 266, 240, 0.4);   // the container stack along the south edge
    const shop = bld('warehouse_b', 3700, 600, 0.5, 700, 490);                        // the second workshop
    // yard clutter: forklifts, pallets, drums, pipes, a water tower, the site office
    prop('p_forklift', 1250, 1150, 190, 60); prop('p_pallets2', 1050, 880, 90, 55); prop('p_drums', 2150, 980, 110, 50, 1); prop('p_forklift', 3420, 1120, 190, 60, 1);
    prop('p_pallets2', 3350, 2180, 90, 55); prop('p_pipes', 3600, 2480, 120, 70); prop('p_drums', 1950, 2250, 110, 50); prop('p_pipes', 700, 1150, 120, 70, 1);
    prop('p_watertank', 5150, 1420, 430, 60); prop('p_drums', 4300, 2100, 110, 50); prop('p_pallets2', 5000, 2050, 90, 55, 1); prop('p_drums', 900, 450, 110, 50);
    prop('p_pipes', 1500, 430, 120, 70); prop('p_pallets2', 4400, 420, 90, 55); prop('p_forklift', 4750, 2650, 190, 60);
    // worn tracks (sim.js pathMask, as on the farm): the pickup's parking spot and the way it came in (off the west edge); from the road into
    // every yard, to the office, the workshop and the warehouse doors, and out of the far yard past the water tower off the east edge
    const PATHS = [], PADS = [[145, 1455, 400, 1305, 70]], P = (pts, amp = 45) => PATHS.push(wavy(pts, amp, PATHS.length * 6.1));
    P([[160, 1450], [60, 1390], [-60, 1330], [-220, 1290]], 0);
    P([[1620, ry(1620) - 115], [1560, 1320], [1610, 1110]], 30); P([[3000, ry(3000) - 115], [3060, 1310], [2990, 1110]], 30);
    P([[1600, ry(1600) + 115], [1650, 1950], [1590, 2090]], 30); P([[3000, ry(3000) + 115], [2950, 1950], [3010, 2090]], 30);
    P([[2300, ry(2300) - 115], [2290, 1420], office(150), office(40)], 0);
    P([[3700, ry(3700) - 115], [3550, 1330], [3510, 1000], shop(150), shop(40)], 35);
    P([[4650, 1440], [4700, 1350], wh(150), wh(40)], 0);
    P([[5100, 1760], [5300, 1830], [5600, 1880]], 30);
    // the road after the end (willy.md §13j «загородження»): a burnt-out wreck, a checkpoint of concrete blocks, a sawhorse and cones,
    // sandbags at the workshop, rubble, a spilled drum, a fallen pole; oil and soot, weeds breaking the concrete
    const STAINS = [];
    prop('r_wreck', 760, ry(760) + 55, 150, 80); STAINS.push([760, ry(760) + 60, 170, 0.55]);
    prop('r_barrier', 2600, ry(2600) - 50, 125, 48); prop('r_barrier', 2730, ry(2730) - 30, 125, 48, 1); prop('r_sawhorse', 2690, ry(2690) + 75, 110, 40); put('r_cones', 2830, ry(2830) + 25, 72);
    prop('r_rubble', 3300, ry(3300) + 100, 90, 48); prop('r_rubble2', 950, ry(950) - 115, 90, 48, 1); prop('r_drum', 4020, ry(4020) - 70, 80, 32); STAINS.push([4060, ry(4060) - 50, 80, 0.55]);
    put('r_pole', 2050, ry(2050) + 125, 105, 1); prop('r_sandbags', 3320, ry(3320) - 100, 88, 60);
    [[600, 20, 50], [1900, -40, 60], [3150, 30, 45], [3900, 10, 70]].forEach(([x, dy, r]) => STAINS.push([x, ry(x) + dy, r, 0.4]));
    for (const [n, x, y, H, f] of kerb(RP, 260, 60, 4100, ['t_crackweed', 't_deadweed', 't_dock', 't_rubble'], 7)) put(n, x, y, H, f);
    for (let i = 0; i < 34; i++) { const x = 150 + h1(i * 2.9 + 0.1) * 5100, y = 420 + h1(i * 2.9 + 0.6) * 2700; if (Math.abs(y - ry(x)) < 220) continue;
      put(['t_crackweed', 't_deadweed', 't_rubble', 't_dock', 't_thorn'][i % 5], Math.round(x), Math.round(y), 42 + 32 * h1(i + 0.9), i % 2); }   // nature takes the yard back
    const JUNK = ['j_scrap', 'j_wrench', 'j_tyre', 'j_planks', 'j_plank', 'j_can', 'j_bag'];
    for (let i = 0; i < 170; i++) DECOR.push([JUNK[Math.floor(h1(i * 13 + 0.4) * JUNK.length)], 200 + h1(i * 13 + 1) * 5000, 500 + h1(i * 13 + 2) * 2500, 0.16 + 0.09 * h1(i * 13 + 3), h1(i * 13 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'INDUSTRIAL ZONE', tier: 3, mood: 'dusk',
      ground: has('ground_industrial') ? 'ground_industrial' : 'ground_tex', patch: has('concrete_patch_ind') ? 'concrete_patch_ind' : 'concrete_patch',   // yard floors: a gravel rim on grey ground, not a lawn (willy.md §13aa)
      WORLD: { x0: 0, y0: 0, x1: 5400, y1: 3200 },
      START: [520, 1620], TRUCK: [300, 1460],
      MIX: { shambler: 30, crawler: 10, runner: 22, fatty: 23, shooter: 15 },   // zombie types in % (zombies.js; willy.md §13j step 6)
      BOSS: { t: 'foreman', x: 4600, y: 1650 },   // the mini-boss (zombies.js; willy.md §13j 6d): the Foreman guards the two stashes in the far yard
      ZONES: [[1600, 1150, 280, 7], [3000, 1150, 300, 8], [1600, 1950, 280, 8], [3000, 1950, 300, 8], [4600, 1650, 360, 9]],
      ROCKS: [[700, 700, 1.0], [5100, 600, 1.1], [600, 2800, 0.9], [5150, 2900, 1.0]],
      TREES: [[250, 500, 0.9], [5200, 2300, 1.0], [250, 2950, 0.9], [5150, 3050, 1.0], [2950, 420, 0.85]],
      GAS: [[2300, 1300], [2950, 1650], [4100, 1150], [4100, 2150], [1950, 1650]],   // barrels between the yards
      ROADP: [{ P: RP, rh: 260 }], STAINS,
      TUFTSET: ['t_crackweed', 't_rubble', 't_deadweed', 't_dock', 't_thorn'], GROUND2: { tex: 'gravel_tex', ts: 420, tint: [1.4, 1.36, 1.3], sat: 0.7, rim: [0.42, 0.4, 0.36] },                                          // the service road ends at the far yard                                         // the service road between the yards
      DIRT, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).industrial = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
