// Location 2 — QUIET SUBURB (willy.md §7, §13j: tier 1, evening, key art A). Owned by Denis + Vasily (raids & loot).
// Two rows of house lots along one street (four kinds of house, both sides): yards with toys, picket fences or hedges and mailboxes, cabinets and boxes, trash cans at the kerb, cars parked
// on the street, a gold stash in the last yard. Loot focus: cloth, food, medkits (loot.js FOCUS.suburb).
//
// Format (all coordinates in world px; y is the ground contact point; draw order = y) — see sim.js mkLevel:
//   name, tier (loot quantity and later zombie strength), mood (lighting, later), WORLD, START, TRUCK, ZONES [[cx, cy, r, n]],
//   ROCKS / TREES [[x, y, scale]], GAS [[x, y]], DIRT [[x, y, scale]], DECOR [[asset, x, y, scale, flip, flat]],
//   CONT [[type, x, y, flip]] — raid containers (loot.js C: box, trash, crate, cabinet, toolbox, arcade, car, stash)
(function (root) {
  const def = ({ h1, door, wavy, roadY, kerb }) => {
    const DECOR = [], DIRT = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const STREET = 1550;                                                      // the street runs left → right, with gentle bends (ROADP)
    const RP = [[-300, 1585], [700, 1515], [1600, 1595], [2600, 1505], [3500, 1590], [4400, 1510], [5300, 1560]], ry = (x) => roadY(RP, x);
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };   // a building: sprite + footprint; returns its door (sim.js door(): the point k px out of it)
    // props (willy.md §13j «огляд локацій»): H = height in world px; prop() can't be walked through
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    // four kinds of house, both sides of the street: the upper ones stand behind their yards, the lower ones behind theirs (south)
    const HOUSE = [['house_a', 0.49, 467, 430], ['house_c', 0.663, 520, 377], ['house_b', 0.575, 509, 460], ['house_d', 0.573, 325, 470]];
    const YARD = [['p_swing', 190, 70], ['p_trampoline', 150, 75], ['p_pool', 75, 0], ['p_grill', 110, 30], ['p_gnome', 60, 0], ['p_swing', 190, 70]];
    const PATHS = [], PADS = [], P = (pts, amp = 45) => PATHS.push(wavy(pts, amp, PATHS.length * 7.3));   // dirt paths (sim.js pathMask, as on the farm)
    const LANE = [], LOTS = []; for (const up of [1, 0]) for (let i = 0; i < 6; i++) LOTS.push([1100 + i * 700, up ? 950 : 2150, up]);
    LOTS.forEach(([lx, ly, up], i) => {
      const kerb = up ? ly + 250 : ly - 250, front = up ? ly + 175 : ly - 185, hv = HOUSE[(i * 3 + (up ? 0 : 1)) % 4], hy = up ? ly - 190 : ly + 410;
      const dr = bld(hv[0], lx + (up ? 0 : 30), hy, hv[1], hv[2], hv[3], 0.33, i % 3 === 1);   // some houses mirrored
      // a walk from the street through the gate: upper houses face their yard and the street; the lower ones face the back lane (below)
      if (up) P([[lx + 30, ry(lx + 30) - 125], [lx + 5, 1270], [lx + 20, front], [lx - 20 + (dr(150)[0] - lx) * 0.4, ly + 20], dr(150), dr(40)]);
      else { P([[lx + 30, ry(lx + 30) + 135], [lx + 5, 1845], [lx + 20, front], [lx - 10, ly - 10]]); LANE.push(dr(150)); P([[dr(150)[0] + 40, 2720], dr(150), dr(40)], 0); }
      PADS.push([lx - 120, ly + 15, lx + 120, ly - 25, 70]);                   // the yard: trodden earth, the same surface as the walks
      // the street side of the yard: a white picket fence or a hedge, a mailbox at the kerb
      if ((i + (up ? 0 : 1)) % 3 === 2) { prop('p_hedge', lx - 120, front, 110, 50); prop('p_hedge', lx + 110, front, 110, 50); }
      else { put('p_picket', lx - 185, front, 95); put('p_picket', lx - 75, front, 95, 1); if (i % 2) put('p_picket', lx + 120, front, 95); }   // the gate gap: lx − 30 … lx + 75
      prop('p_mailbox', lx + 255, front + (up ? 10 : -10), 110, 14);
      // one yard toy or the barbecue, never the same as the neighbour
      const Y = YARD[(i + (up ? 0 : 3)) % YARD.length]; (Y[2] ? prop : put)(Y[0], lx - 175, ly + (up ? 80 : 120), Y[1], ...(Y[2] ? [Y[2]] : []), i % 2);   // beside the walk, not on it
      if (i % 2 === 0) CONT.push(['cabinet', lx - 110, ly - 40, i % 4 === 0 ? 1 : 0]);   // dressers carried out into the yard
      if (i % 3 !== 1) CONT.push(['box', lx + 70, ly - 70, 0]);
      if (i === 3) CONT.push(['toolbox', lx + 160, ly + 30, 0]);
      else if (i % 4 === 0) CONT.push(['crate', lx + 160, ly + 30, 0]);
      if (i % 2 === 1) CONT.push(['trash', lx + 200, kerb, 0]);              // bins at the kerb
      if (i % 3 === 0) CONT.push(['car', lx - 160, kerb + (up ? 40 : -40), i % 2]);   // parked on the street
      DECOR.push([i % 2 ? 'bush2' : 'bush', lx - 235, ly + (up ? -60 : 70), 0.42, i % 2]);
      if (i % 2 === 1) DECOR.push(['lamp_post', lx + 150, Math.round(ry(lx + 150) + (up ? -160 : 170)), 0.55, 0]);   // beside the walk
    });
    // the back lane behind the lower row: from the street at the west end, past every front door, off the east edge; a cut-through to the street
    P([[760, ry(760) + 135], [720, 1950], [800, 2350], [980, 2690], ...LANE.map(([x]) => [x + 40, 2715 + (h1(x * 0.01) - 0.5) * 60]), [4880, 2700], [5150, 2640]], 35);
    P([[2900, ry(2900) + 135], [2870, 2000], [2930, 2380], [2890, 2715]]);   // a cut-through between the lower houses
    // the pickup's parking spot (a wide patch of dirt, as on the farm) and a rutted track off the west edge
    PADS.push([175, 1395, 430, 1245, 70]); P([[190, 1390], [100, 1320], [-20, 1240], [-200, 1180]], 0);
    // between the houses and at the ends of the street: hedges, gnomes, a welcome sign by the truck
    for (let i = 0; i < 5; i++) { prop('p_hedge', 1450 + i * 700, 640, 110, 50, i % 2); put('p_gnome', 1380 + i * 700, 2390, 60, i % 2); }
    prop('p_roadsign', 820, 1330, 230, 14); put('p_grill', 700, 2350, 110, 1); prop('p_trampoline', 760, 700, 150, 75);
    CONT.push(['stash', 4620, 2210, 0]);                                     // the last yard: guarded by the biggest group
    // the street after the end (willy.md §13j «загородження»): a burnt-out wreck, a police checkpoint of concrete blocks and a sawhorse
    // with cones, sandbags by the last houses, a spilled drum, a fallen pole; oil and soot on the asphalt, weeds in the kerbs
    const STAINS = [];
    prop('r_wreck', 2180, ry(2180) + 55, 150, 80); STAINS.push([2180, ry(2180) + 60, 170, 0.55], [2120, ry(2120) + 20, 70, 0.4]);
    prop('r_barrier', 3500, ry(3500) - 70, 130, 50); prop('r_barrier', 3640, ry(3640) - 45, 130, 50, 1); prop('r_sawhorse', 3580, ry(3580) + 85, 115, 40);
    put('r_cones', 3720, ry(3720) + 30, 75); put('r_cones', 3420, ry(3420) + 100, 70, 1);
    prop('r_sandbags', 4280, ry(4280) - 95, 85, 60); prop('r_drum', 1480, ry(1480) + 70, 80, 32); STAINS.push([1530, ry(1530) + 85, 75, 0.55]);
    put('r_pole', 2860, ry(2860) + 150, 105, 1); prop('r_rubble', 560, ry(560) + 160, 85, 45);   // not where you stand to search the first car
    [[700, 25, 45], [2700, -40, 55], [3950, 60, 40], [4900, -20, 50]].forEach(([x, dy, r]) => STAINS.push([x, ry(x) + dy, r, 0.35]));
    for (const [n, x, y, H, f] of kerb(RP, 300, 80, 4950, ['t_grass', 't_dandelion', 't_crackweed', 't_dock'], 3)) put(n, x, y, H, f);
    for (let i = 0; i < 26; i++) { const x = 150 + h1(i * 3.1 + 0.4) * 4700, y = 420 + h1(i * 3.1 + 0.8) * 2450; if (Math.abs(y - ry(x)) < 230) continue;   // overgrowth
      put(['t_grass', 't_dock', 't_dandelion', 't_flowers'][i % 4], Math.round(x), Math.round(y), 45 + 30 * h1(i + 0.5), i % 2); }
    const JUNK = ['j_can', 'j_can2', 'j_plank', 'j_scrap', 'j_tyre', 'j_bag', 'j_shoe'];
    for (let i = 0; i < 140; i++) DECOR.push([JUNK[Math.floor(h1(i * 7 + 0.2) * JUNK.length)], 200 + h1(i * 7 + 1) * 4600, 650 + h1(i * 7 + 2) * 2100, 0.16 + 0.08 * h1(i * 7 + 3), h1(i * 7 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'QUIET SUBURB', tier: 1, mood: 'evening',
      ground: has('ground_suburb') ? 'ground_suburb' : 'ground_tex', patch: 'asphalt_patch',
      WORLD: { x0: 0, y0: 0, x1: 5000, y1: 3000 },
      START: [560, 1560], TRUCK: [330, 1400],
      MIX: { shambler: 80, crawler: 20 },   // zombie types in % (zombies.js; willy.md §13j step 6)
      BOSS: { t: 'neighbor', x: 4460, y: 2260 },   // the mini-boss (zombies.js; willy.md §13j 6d): Mister Neighbor guards the stash in the last yard
      ZONES: [[1500, 1560, 240, 5], [2600, 1450, 300, 8], [3250, 1900, 300, 8], [4300, 1850, 340, 10]],
      ROCKS: [],
      TREES: [[250, 2600, 1.1], [200, 650, 1.0], [2800, 420, 1.1], [4900, 560, 1.0], [4850, 2780, 1.2], [1450, 2840, 1.0], [1100, 380, 0.9], [2150, 400, 1.0], [3500, 380, 0.95],
        [4250, 420, 1.05], [2850, 2850, 1.1], [3550, 2870, 0.95], [4300, 2900, 1.0], [600, 2900, 1.0], [180, 1900, 0.9], [4930, 1300, 0.9]],
      GAS: [[2300, 1470], [3400, 1640], [4000, 1420]],
      ROADP: [{ P: RP, rh: 300 }], STAINS,                                       // the street (sim.js / scene.js groundMask); oil and soot on it
      TUFTSET: ['t_grass', 't_dandelion', 't_flowers', 't_dock', 't_grass'], GROUND2: { tex: 'dirt_tex', ts: 640, tint: [0.9, 0.84, 0.74], sat: 0.66, rim: [0.3, 0.24, 0.15] },
      DIRT, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).suburb = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
