// Location 2 — QUIET SUBURB (willy.md §7, §13j: tier 1, evening, key art A). Owned by Denis + Vasily (raids & loot).
// Two rows of house lots along one street: fenced yards with cabinets and boxes, trash cans at the kerb, cars parked
// on the street, a gold stash in the last yard. Loot focus: cloth, food, medkits (loot.js FOCUS.suburb).
//
// Format (all coordinates in world px; y is the ground contact point; draw order = y) — see sim.js mkLevel:
//   name, tier (loot quantity and later zombie strength), mood (lighting, later), WORLD, START, TRUCK, ZONES [[cx, cy, r, n]],
//   ROCKS / TREES [[x, y, scale]], GAS [[x, y]], DIRT [[x, y, scale]], DECOR [[asset, x, y, scale, flip, flat]],
//   CONT [[type, x, y, flip]] — raid containers (loot.js C: box, trash, crate, cabinet, toolbox, arcade, car, stash)
(function (root) {
  const def = ({ h1 }) => {
    const DECOR = [], DIRT = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const STREET = 1550;                                                      // the street runs left → right
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33) => { DECOR.push([n, x, y, k, 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 }); };   // a building: sprite + footprint
    const LOTS = []; for (const up of [1, 0]) for (let i = 0; i < 6; i++) LOTS.push([1100 + i * 700, up ? 950 : 2150, up]);
    LOTS.forEach(([lx, ly, up], i) => {
      const back = up ? ly - 170 : ly + 200, kerb = up ? ly + 250 : ly - 250;
      for (let k = 0; k < 4; k++) DECOR.push([(i + k) % 5 === 3 ? 'fence_broken' : (k % 2 ? 'fence2' : 'fence'), lx - 225 + k * 150, back, 0.42, 0]);   // the back fence
      DIRT.push([lx, ly, 0.45, 'dirt_patch']);                                // the yard (dirt), the street is asphalt
      if (up) { if (i % 2) bld('house_b', lx, ly - 190, 0.575, 509, 460); else bld('house_a', lx, ly - 190, 0.49, 467, 430); }   // the houses behind the upper yards
      if (i % 2 === 0) CONT.push(['cabinet', lx - 110, ly - 40, i % 4 === 0 ? 1 : 0]);   // garden cabinets / dressers carried out
      if (i % 3 !== 1) CONT.push(['box', lx + 70, ly - 70, 0]);
      if (i === 3) CONT.push(['toolbox', lx + 160, ly + 30, 0]);             // a garage corner
      else if (i % 4 === 0) CONT.push(['crate', lx + 160, ly + 30, 0]);
      if (i % 2 === 1) CONT.push(['trash', lx + 200, kerb, 0]);              // bins at the kerb
      if (i % 3 === 0) CONT.push(['car', lx - 160, kerb + (up ? 40 : -40), i % 2]);   // parked on the street
      DECOR.push([i % 2 ? 'bush2' : 'bush', lx - 235, ly + 70, 0.42, i % 2]);
      if (i % 2 === 1) DECOR.push(['lamp_post', lx + 40, up ? STREET - 120 : STREET + 140, 0.55, 0]);
    });
    CONT.push(['stash', 4620, 2210, 0]);                                     // the last yard: guarded by the biggest group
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
      TREES: [[250, 2600, 1.1], [200, 650, 1.0], [2800, 520, 1.1], [4900, 560, 1.0], [4850, 2780, 1.2], [1450, 2780, 1.0]],
      GAS: [[2300, 1470], [3400, 1640], [4000, 1420]],
      ROADS: [[-2000, 7000, STREET, 300]],                                       // the street
      DIRT, DECOR, CONT, SOLIDS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).suburb = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
