// Location 5 — FUNFAIR (willy.md §7, §13j: tier 4, night with garlands). Owned by Denis + Vasily.
// The entrance with a car park, two arcade halls (rows of machines full of coins), food stalls with cabinets and boxes,
// bins along the paths, crates behind the stalls, two gold stashes (behind each hall). Loot focus: coins, cloth.
(function (root) {
  const def = ({ h1, door, wavy }) => {
    const DECOR = [], CONT = [], has = (n) => typeof ASSETS !== 'undefined' && !!ASSETS[n];
    const DIRT = [[1400, 1600, 1.2], [2600, 900, 1.3], [2600, 2250, 1.3], [4000, 1000, 1.2], [4000, 2300, 1.2], [3250, 1650, 0.9], [1800, 2430, 0.75, 'asphalt_patch']];   // plazas, the carousel square, the car park
    const SOLIDS = [], bld = (n, x, y, k, w, h, d = 0.33, f = 0) => { DECOR.push([n, x, y, k, f ? 1 : 0]); SOLIDS.push({ rect: 1, x0: x - w * 0.42, x1: x + w * 0.42, y0: y - h * d, y1: y - 8 });
      return door(n, x, y, w, h, f); };   // a building: sprite + footprint; returns its door (sim.js door(): the point k px out of it)
    const A = (n) => (typeof ASSETS !== 'undefined' && ASSETS[n]) || null;   // props (willy.md §13j «огляд локацій»): H = height in world px
    const put = (n, x, y, H, f = 0) => DECOR.push([n, x, y, A(n) ? H / A(n).h : 1, f ? 1 : 0]);
    const prop = (n, x, y, H, r, f = 0) => { put(n, x, y, H, f); SOLIDS.push({ x, y: y - 8, r }); };
    const wheel = bld('ferris_wheel', 1650, 1000, 0.684, 480, 640, 0.15), tent = bld('circus_tent', 4650, 2560, 0.494, 422, 430);   // the landmarks
    const caro = bld('carousel', 3250, 1700, 0.645, 560, 600, 0.25);                  // the carousel in the middle of the fair
    // arcade hall 1 (top) and 2 (bottom right): two rows of three machines each
    for (const [ox, oy] of [[2300, 780], [3700, 2150]]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)   // not a grid: an arcade corner, some machines pushed aside
      CONT.push(['arcade', ox + i * 215 + (j ? 70 : 0) + Math.round((h1(ox + i * 3 + j) - 0.5) * 50), oy + j * 270 + Math.round((h1(oy + i + j * 5) - 0.5) * 60), (i + j) % 2]);
    CONT.push(['stash', 2950, 600, 0], ['stash', 4400, 2600, 1]);
    // food stalls: cabinets and boxes
    [[1300, 1300], [3900, 900]].forEach(([x, y], i) => CONT.push(['cabinet', x, y, i]));
    [[1450, 1350], [1200, 1480], [2400, 2100], [2700, 2150], [4100, 980], [3800, 1150], [2500, 1300], [4300, 1700]].forEach(([x, y]) => CONT.push(['box', x, y, 0]));
    [[1150, 1150], [2200, 2350], [2950, 2420], [4250, 800], [3550, 1250], [1600, 1950]].forEach(([x, y]) => CONT.push(['crate', x, y, 0]));
    // bins along the paths
    [[1700, 1500], [2000, 1100], [2000, 2000], [3100, 1100], [2950, 1800], [3300, 2050], [3500, 800], [4600, 1350], [4700, 1900], [1100, 2100]].forEach(([x, y]) => CONT.push(['trash', x, y, 0]));
    // the car park at the entrance
    [[750, 2300], [1050, 2550]].forEach(([x, y], i) => CONT.push(['car', x, y, i]));
    // garlands: lamp posts along the paths
    for (let i = 0; i < 8; i++) if (i !== 4) DECOR.push(['lamp_post', 1500 + i * 450, i % 2 ? 1500 : 1650, 0.55, 0]);
    for (let i = 0; i < 12; i++) if (i % 5 !== 2) put('p_stripefence', 470 + i * 150, 600, 90, i % 2);   // the striped fence of the fairground
    [[1900, 1600], [4800, 1000]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]));
    // stalls behind the food cabinets, carts, rides, the ticket booth at the car park
    prop('p_foodstall', 1420, 1170, 250, 70); prop('p_foodstall', 4060, 810, 250, 70, 1); prop('p_popcorn', 2420, 1960, 200, 40); prop('p_ballooncart', 2850, 1300, 210, 40, 1);
    prop('p_bumpercar', 3420, 2480, 110, 45); prop('p_bumpercar', 3560, 2590, 110, 45, 1); prop('p_bumpercar', 3300, 2620, 110, 45);
    prop('p_striker', 4820, 1520, 330, 35); prop('p_ticket', 2020, 2250, 230, 60); prop('p_popcorn', 4450, 1150, 200, 40, 1); prop('p_ballooncart', 1250, 2050, 210, 40);
    for (let i = 0; i < 4; i++) put('p_stripefence', 2150 + i * 150, 2300, 90, i % 2);   // the entrance gate line
    prop('p_foodstall', 2950, 2550, 250, 70, 1); prop('p_striker', 1050, 800, 330, 35, 1);
    // trodden paths (sim.js pathMask, as on the farm): the pickup's parking spot and the way it came in (off the west edge); plaza to plaza,
    // to the ticket booth under the wheel, round to the carousel's front, the circus tent's flap, down to the car park and off the east edge
    const PATHS = [], PADS = [[175, 1455, 430, 1305, 70]], P = (pts, amp = 50) => PATHS.push(wavy(pts, amp, PATHS.length * 4.7));
    P([[190, 1450], [80, 1390], [-50, 1330], [-220, 1300]], 0);
    P([[420, 1500], [700, 1570], [900, 1600]]);
    P([[1520, 1320], [1600, 1230], wheel(150), wheel(40)], 20);
    P([[1860, 1660], [2200, 1770], [2550, 1750], [2880, 1800], [3080, 1900], caro(150), caro(40)]);
    P([[3120, 1420], [3010, 1240], [2860, 1160]], 30); P([[3480, 1480], [3680, 1380], [3800, 1290]], 30);
    P([[3480, 1850], [3580, 1980], [3660, 2060]], 30); P([[2980, 1880], [2900, 1960], [2850, 2020]], 20);
    P([[1500, 1890], [1580, 2120], [1700, 2290]], 30);
    P([[4430, 2660], [4600, 2830], [4760, 2840], tent(150), tent(40)], 20);   // round the tent's front, not under it
    P([[4540, 1080], [4800, 1180], [5050, 1230], [5400, 1260]]);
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
      TREES: [[250, 800, 1.0], [300, 2800, 1.1], [5000, 600, 1.0], [5000, 2950, 1.1], [1800, 2900, 1.0], [3500, 400, 1.0], [2600, 2950, 0.95], [3500, 2950, 1.05],
        [4300, 420, 0.95], [2300, 400, 1.0], [5050, 1900, 0.9], [1250, 2850, 0.9]],
      GAS: [[1800, 1250], [3400, 1400], [2300, 1700], [4500, 1550]],
      ROADS: [[-2000, 1550, 2420, 240]],                                          // the entrance road ends at the car park                                         // the entrance road from the car park
      DIRT, DECOR, CONT, SOLIDS, PATHS, PADS,
    };
  };
  (root.LOC_DEFS = root.LOC_DEFS || {}).park = def;
  if (typeof module !== 'undefined') module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
