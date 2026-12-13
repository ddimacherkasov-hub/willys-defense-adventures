// Location 2 — QUIET SUBURB (willy.md §7: "Тиха околиця", evening; key art A).
// STARTER STUB written so the truck and the map work end to end. The co-author owns this file: replace everything below
// with the real location (art in art/gen → prep.py; new prop names go in DECOR). Nothing in sim.js / scene.js needs editing.
//
// Format (all coordinates in world px; y is the ground contact point; draw order = y):
//   name     shown on the map and the loading screen
//   WORLD    { x0, y0, x1, y1 } — the playable rect (camera is clamped to it)
//   START    [x, y] — where Willy arrives (keep it next to TRUCK)
//   TRUCK    [x, y] — the pickup: walk up to it → MAP → back home
//   ZONES    [[cx, cy, radius, count], ...] — zombie groups (zone 0 = the first, small one)
//   ROCKS    [[x, y, scale]], TREES [[x, y, scale]], BALES [[x, y]], TRACTOR [[x, y]] — solid props
//   GAS      [[x, y]] — gas cans (shoot them)
//   DIRT     [[x, y, scale]] — flat dirt patches
//   DECOR    [[asset, x, y, scale, flip, flat]] — crate / bucket / feed_sack / lamp_post / bush / bush2 block the way; flat=1 lies on the ground
//   SOLIDS   extra blockers: { x, y, r } circles, { rect: 1, x0, y0, x1, y1 } or { poly: [[x, y], ...] } (convex)
//   ground   tiled ground texture asset name (default 'ground_tex')
// May also be a function ({ h1, K }) => { ... } for generated layouts (h1 = deterministic hash 0..1).
(function (root) {
  const def = ({ h1 }) => {
    const DECOR = [];
    for (let i = 0; i < 18; i++) DECOR.push([i % 4 === 2 ? 'fence_broken' : (i % 2 ? 'fence2' : 'fence'), 200 + i * 150, 520, 0.42, 0]);
    for (let i = 0; i < 18; i++) DECOR.push([i % 5 === 3 ? 'fence_broken' : 'fence', 1900 + i * 150, 2780, 0.42, 0]);
    [[900, 1000], [1700, 1000], [2500, 1000], [3300, 1000], [4100, 1000], [1300, 2000], [2100, 2000], [2900, 2000], [3700, 2000]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));
    [[1150, 1250], [2050, 1600], [3150, 1300], [3900, 2300], [700, 2300]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'crate' : 'feed_sack', x, y, i % 2 ? 0.32 : 0.25, i % 2]));
    [[600, 800], [2300, 700], [3600, 700], [4600, 2000], [1600, 2550]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]));
    const JUNK = ['j_can', 'j_can2', 'j_plank', 'j_scrap', 'j_tyre', 'j_bag', 'j_shoe'];
    for (let i = 0; i < 140; i++) DECOR.push([JUNK[Math.floor(h1(i * 7 + 0.2) * JUNK.length)], 200 + h1(i * 7 + 1) * 4600, 650 + h1(i * 7 + 2) * 2100, 0.16 + 0.08 * h1(i * 7 + 3), h1(i * 7 + 4) > 0.5 ? 1 : 0, 1]);
    return {
      name: 'QUIET SUBURB',
      WORLD: { x0: 0, y0: 0, x1: 5000, y1: 3000 },
      START: [560, 1560], TRUCK: [330, 1400],
      ZONES: [[1500, 1500, 280, 5], [2600, 1250, 340, 8], [3100, 2250, 320, 8], [4250, 1500, 360, 10]],
      ROCKS: [[1900, 2350, 1.0], [3500, 1750, 0.9]],
      TREES: [[250, 2600, 1.1], [1200, 700, 1.0], [2800, 600, 1.1], [4700, 900, 1.0], [4500, 2600, 1.2]],
      GAS: [[2300, 1450], [3400, 2100], [4000, 1250]],
      DIRT: [[650, 1500, 1.0], [2600, 1300, 1.1], [3200, 2200, 1.0], [4250, 1550, 1.1]],
      DECOR,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).suburb = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
