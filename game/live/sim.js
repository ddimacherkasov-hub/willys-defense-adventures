// live/sim.js — Willy's Defense Adventures: a farm raid. Deterministic top-down (3/4) sim, fixed 120 Hz.
// Contract (engine.md §6): create / step / at / spawn / respawn / outOfPlay / scriptInput, events in S.ev.
// Design and numbers: .claude/skills/ref2game/references/willy.md (§4 controls, §5 dog, §6 zombies, §7a rules).
(function (root) {
  const DT = 1 / 120, L = 16.0;
  // view: 1080 tall, as wide as the phone (no black side bars); the page sets WDA_AR before loading the sim
  const AR = Math.max(1.6, Math.min(2.25, (typeof window !== 'undefined' && window.WDA_AR) || 16 / 9));
  const VIEW = { W: 2 * Math.round(1080 * AR / 2), H: 1080 }, WORLD = { x0: 0, y0: 0, x1: 6000, y1: 3800 };   // the farm, twice the old area (willy.md §13p)
  // hero / weapon / dog / zombie numbers (willy.md §6: the first zombies are weak, slow and soft-hitting)
  const K = { RUN: 330, ACC: 2600, DEC: 3200, FIRE_SLOW: 0.8, R: 26, HP: 100, IFRAME: 0.5,
    GUN: { dmg: 12, rate: 2.0, range: 560, speed: 1700, kb: 170, mag: 12, reload: 1.2, wear: 600 },   // wear: shots from mint to 0 (willy.md §13j playtest: 300 lasted less than one industrial raid)
    SG: { dmg: 9, pellets: 6, spread: 0.3, rate: 1.1, range: 380, speed: 1500, kb: 140, mag: 2, reload: 1.5, wear: 200 },   // shotgun: shells are a stock (willy.md §13g)
    BASE: { up: { plank: 6, scrap: 4, nail: 3, cloth: 2 }, maxLv: 10, g: 1.25, zoneStep: 250, hospHeal: 20, gardenEvery: 90, gardenMax: 3, dogFetch: 1.3 },   // willy.md §13j
    SHELTER: { eat: 2, drink: 2, water0: 8, barrelEvery: 150, barrelMax: 3, hungry: 0.5, unhappy: 2 },   // food and water at the farm (willy.md §14.2а)
    JOBS: { garden: { food: 3, self: 2 }, workshop: { shells: 4, scrap: 1 }, hospital: { med: 1 }, post: { R: 650, every: 1.4, kb: 120 },   // a day's output of one level-1 worker (willy.md §14.3а)
      own: 1.5, perLv: 0.2, bldLv: 0.5, lvDays: [0, 2, 5, 9, 14], awayDays: 2, pump: { water: 3 } },
    SORTIE: { dur: 300, share: 0.15, radio: 6 },   // sorties without the hero (willy.md §14.6б): a trip's length (game s), the share of a full sweep, from radio level
    FINALE: { n: 60, groups: [0, 15, 30, 45, 60], k: 5, hpk: 4, xp: 500, coins: 100 },   // the Great Broadcast (willy.md §14.5а)
    RADIO: { meetR: 600, ladder: { plank: 3, nail: 2 }, ladderT: 6, pump: { scrap: 4, nail: 2 }, pumpT: 20, every: [3, 3, 3, 2, 2, 1, 1], sos: 0.35, sosK: 0.05, sosDays: 2, partXP: 80, beds0: 2, bedsPer: 3 },
    HORDE: { every: 5, n0: 20, nk: 8, groups: [0, 15, 30, 45], hp: 0.12, bhp: 0.2, xp0: 100, xpk: 50, coins: 15, steal: 0.15, warn: 4,   // the Horde (willy.md §14.6а)
      bosses: ['neighbor', 'trucker', 'manager', 'foreman', 'janitor', 'bongo'], post: { R: 0.08, every: 0.06 } },
    CRATE: { gear: 0.6, leg: 0.05 },   // a radio crate: the gear chances (willy.md §14.6а)   // Mitch and the radio (willy.md §14.4а)
    WORK: { shells: { scrap: 2 }, shellsN: 6, fix: { scrap: 1, nail: 1, cloth: 1 }, shells2: { scrap: 1 }, shellsN2: 8,
      fixUnit: { scrap: 1, nail: 1, cloth: 0.5 }, fixUnit2: { scrap: 1, nail: 0.5 }, fixSec: 8, fixSec2: 5 },   // repair price and time per weapon fixed from 0 % (willy.md §13k)
    BAG: { slots: 6, stack: 10,   // the backpack (willy.md §13p): slots, and how many of one material fit in a slot (level 1)
      lv: [{ slots: 6, stack: 10 }, { slots: 8, stack: 10, cost: { cloth: 6, scrap: 3 } }, { slots: 8, stack: 15, cost: { cloth: 10, scrap: 5, nail: 4 } },
        { slots: 10, stack: 20, cost: { cloth: 16, scrap: 8, nail: 6 } }] },   // a bigger bag, sewn from the barn's stock (willy.md §13j playtest fixes)
    SPLAT: 14,   // blood decals dry up and vanish (willy.md §2)
    FENCE: { hp: 100, cost: { plank: 2, nail: 1 }, gate: { plank: 3, nail: 2 }, time: 5, fixPer: 50, fixSec: 6 },   // the base fence (willy.md §13m)
    HERO: { xpZ: 10, xpCont: 3, xpClear: 100, base: 250, pow: 1.35, maxLv: 100, cap: 50, ptsPer: 3, ver: 3,   // ver 3: points re-given once (gear was baked into skills, willy.md §13aa)   // hero levels (willy.md §13m): XP, the curve, effects per point
      per: { health: 5, agility: 0.01, accuracy: 0.005, headshot: 0.005, luck: 0.01, luckMat: 0.01, tough: 0.005, regen: 0.1, regenAfter: 2, evasion: 0.005, lead: 0.01 } },
    UPG: { workshop: { plank: 6, scrap: 4, nail: 3 }, hospital: { plank: 4, nail: 2, cloth: 4 }, garden: { plank: 4, nail: 2 }, house: { plank: 5, nail: 3, cloth: 1 }, post: { plank: 4, nail: 2, scrap: 1 }, time: 10, maxLv: 10, g: 1.3,   // building level 2 (willy.md §13k)
      healSec: 10, healSec2: 6, medEvery: 120, medMax: 2, gardenEvery2: 60, gardenMax2: 5 },   // workshop prices (willy.md §13h)
    NPC: { near: 170, walk: 110, heal: 12, repair: 0.05, gift: 10, make: 6, makeT: 45 },
    BAT: { dmg: 16, reach: 95, cd: 0.75, wind: 0.12, swing: 0.3, kb: 420, wear: 150 },   // auto melee when a zombie is close (willy.md §8a)   // pistol: endless reserve (willy.md §8a)
    MOB: 100, MED: { heal: 25, perLv: 2.5 }, BAND: { heal: 10, perLv: 1 }, START_BAND: 2, BLEED: { chance: 0.25, dps: 1, dur: 30 },   // willy.md §13v
    SHOP: { band: 3, med: 10, medUp: [{ cloth: 3, scrap: 2 }, { cloth: 5, scrap: 3 }, { cloth: 8, scrap: 5 }], sg: { scrap: 6, nail: 4, plank: 2 }, wUpK: 0.05, wMax: 3 },
     FOOD: { heal: 15, mob: 40, buff: 8, run: 1.15 }, START_MED: 1, START_FOOD: 2,
    DOG: { run: 520, follow: 120, fetchR: 340, carry: 0.25 },
    Z: { hp: 24, speed: 100, aggro: 460, reach: 66, windup: 0.6, strike: 0.15, recover: 0.9, dmg: 4, r: 24 },
    GAS: { r: 230, dmg: 60, kb: 520 } };
  // FIRE button (screen space, bottom right; willy.md §4): hold = auto-aimed shots at the nearest zombie
  const FIRE_BTN = { x: VIEW.W - 220, y: VIEW.H - 210, r: 120, hit: 190 };
  // small buttons around FIRE (willy.md §4 HUD): reload (with the ammo count), medkit and food quick slots
  const supply = i => ({ x: VIEW.W / 2 + i * 150, y: VIEW.H - 110, r: 56, hit: 74 });
  const BTN = { reload: { x: VIEW.W - 505, y: VIEW.H - 125, r: 74, hit: 96 }, band: supply(-1), med: supply(0), food: supply(1), swap: { x: VIEW.W - 470, y: VIEW.H - 345, r: 70, hit: 92 },
    act1: { x: VIEW.W / 2 + 60, y: VIEW.H / 2 + 60, r: 76, hit: 88 }, act2: { x: VIEW.W / 2 + 250, y: VIEW.H / 2 + 60, r: 76, hit: 88 }, act3: { x: VIEW.W / 2 + 155, y: VIEW.H / 2 - 130, r: 66, hit: 78 },
    throw: { x: VIEW.W - 660, y: VIEW.H - 300, r: 66, hit: 86 }, tnext: { x: VIEW.W - 772, y: VIEW.H - 412, r: 44, hit: 62 } };   // THROW and the next-kind arrow (willy.md §13y)   // context buttons: MAP / BUILD / SHELLS / REPAIR
  const onBtn = (b, x, y) => Math.hypot(x - b.x, y - b.y) < b.hit;
  const inSmall = (x, y) => onBtn(BUILD_BTN, x, y) || onBtn({ x: 110, y: 470, hit: 72 }, x, y) || onBtn({ x: 110, y: 610, hit: 72 }, x, y) || onBtn(PLACE_BTN, x, y) || onBtn(CANCEL_BTN, x, y) || onBtn(BTN.reload, x, y) || onBtn(BTN.med, x, y) || onBtn(BTN.band, x, y) || onBtn(BTN.food, x, y) || onBtn(BTN.swap, x, y) || onBtn(BTN.throw, x, y) || onBtn(BTN.tnext, x, y) || onBtn(BTN.act1, x, y) || onBtn(BTN.act2, x, y) || onBtn(PAUSE_BTN, x, y) || onBtn(LV_BTN, x, y) || onBtn(BAG_BTN, x, y) || (Math.abs(x - QUEST_PANEL.x) < QUEST_PANEL.w / 2 && Math.abs(y - QUEST_PANEL.y) < QUEST_PANEL.h / 2);
  const tapped = (inp, b) => !!inp.click && onBtn(b, inp.cx ?? inp.px ?? -1e4, inp.cy ?? inp.py ?? -1e4);
  const HINT = (typeof T === 'function') ? T('hint') : 'WASD move, Space fire';

  // ---------------- the level, as data (y = ground contact point; draw order = y) ----------------
  /* where Willy looks (willy.md §13uh): S.look = the angle (a shot with no target goes there), S.look8 = the drawn view, a 45° sector
     with a little hysteresis (no flicker on a diagonal). Set by moving, and by each shot / swing: after it he keeps facing the target */
  const look8 = (S, a) => { S.look = a; const w8 = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8; let d8 = a - (S.look8 || 0) * Math.PI / 4; d8 -= 2 * Math.PI * Math.round(d8 / (2 * Math.PI));
    if (S.look8 === undefined || Math.abs(d8) > Math.PI / 8 + 0.14) S.look8 = w8; };
  const START = [700, 1500];
  const SG_SPOT = [3150, 1020];                                         // the shotgun lies here (willy.md §13g)
  const NPCS = [{ k: 'doctor', rig: 'npc_doctor', x: 690, y: 745, tx: 600, ty: 905 }, { k: 'mechanic', rig: 'npc_mechanic', x: 740, y: 765, tx: 860, ty: 935 }];   // they hid in the old house
  const BARN = { x: 520, y: 760, w: 640, h: 300 };                     // (the old barn: gone, Willy's home stands there now)
  /* Willy's home (willy.md §13q): where the barn was; its look follows the base level (bld_home0 = abandoned … bld_home3 = three storeys).
     Corners are the lv1 art's ground corners scaled to world (k = 800 / 883); every level shares the footprint. */
  const HOME = { F: [920, 800], ww: 800, L: [514, 566], R: [1262, 612], B: [856, 378], door: [786, 612], step: [700, 760] };
  HOME.poly = [HOME.L, HOME.F, HOME.R, HOME.B];
  /* the storehouse (§13q): a small building of its own; storage is dropped at its door. Three looks (bld_store1..3) */
  const STOREH = { F: [1550, 550], ww: [270, 300, 330], L: [1404, 480], R: [1674, 478], B: [1528, 408], door: [1478, 510] };   // set back behind the hospital plot so a level-2 hospital doesn't hide its door
  STOREH.poly = [STOREH.L, STOREH.F, STOREH.R, STOREH.B];
  const homeLv = (S) => Math.max(0, Math.min(3, (S.baseLv || 1) - 1)), storeLv = (S) => Math.max(1, Math.min(3, S.baseLv || 1));
  const baseCost = (lv) => { const c = {}; for (const k in K.BASE.up) c[k] = Math.ceil(K.BASE.up[k] * Math.pow(K.BASE.g, lv - 1) - 1e-9); return c; };   // ×1.25 a level (willy.md §14.6а)   // each level costs more                     // footprint rect (ground), drawn upward
  const BALES = [[3100, 800], [2600, 2200], [3600, 1900]];   // the bales by the hospital and the fence corner are gone (they were in the way)
  const TRACTOR = [[2140, 760]];   // clear of the hospital plot and outside the base fence
  const ROCKS = [[2350, 1250, 1.0], [900, 2150, 0.9], [3350, 1350, 1.1], [3900, 700, 0.9]];
  const TREES = [[300, 1900, 1.1], [1500, 2350, 1.0], [2900, 450, 1.2], [3950, 2400, 1.0], [2200, 500, 1.0]];
  const GAS = [[1330, 1060], [2750, 1500], [3300, 2050], [2100, 2050]];
  const SOLIDS = [
    ...BALES.map(([x, y]) => ({ x, y: y - 10, r: 52 })), ...TRACTOR.map(([x, y]) => ({ x, y: y - 10, r: 90 })),
    ...ROCKS.map(([x, y, s]) => ({ x, y: y - 10, r: 56 * s })), ...TREES.map(([x, y, s]) => ({ x, y: y - 6, r: 30 * s })),
    { poly: STOREH.poly } ];   // (the home's own solids come and go with its level: syncDyn)   // Willy's home and the storehouse: their ground parallelograms
  // zombie zones: [cx, cy, radius, count]; zone 0 is the tutorial trickle (willy.md §7)
  const ZONES = [[1350, 1450, 260, 4], [2300, 950, 320, 7], [2500, 1850, 340, 8], [3400, 1100, 360, 10], [3700, 2050, 340, 10],
    // the new fields (willy.md §13p): 'outer' zombies roam the farm's new half; they do not count for FARM CLEARED (the 39 do)
    [5050, 3250, 420, 8, 1], [4850, 1750, 300, 5, 1], [2650, 2950, 300, 6, 1], [1150, 3250, 360, 6, 1], [5400, 1650, 220, 5, 1]];
  const h1 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const zsOf = (zones) => { const out = []; zones.forEach(([cx, cy, r, n, outer], zi) => { for (let i = 0; i < n; i++) { const a = h1(zi * 31 + i) * 6.283, d = r * Math.sqrt(h1(zi * 17 + i + 0.5));
    out.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8, zone: zi, kind: Math.floor(h1(zi * 7 + i * 3) * 5), outer: outer ? 1 : 0 }); } }); return out; };
  const ZS = zsOf(ZONES);
  // decor (no collision): dirt yards, fences, flowers, litter. [name, x, y, scale, flip]
  const DIRT = [];   // the old yard dirt 'islands' are gone: the yard has paths now (willy.md §13p)
  const DECOR = [];
  for (let i = 12; i < 14; i++) DECOR.push([i % 3 === 2 ? 'fence_broken' : (i % 2 ? 'fence2' : 'fence'), 150 + i * 150, 560, 0.42, 0]);   // the old yard fence east of the base (the base's own fence is built: FENCE)
  for (let i = 0; i < 10; i++) DECOR.push([i % 4 === 1 ? 'fence_broken' : 'fence', 2500 + i * 150, 2520, 0.42, 0]);
  [[1180, 860], [2050, 620], [3800, 980], [250, 2450], [3550, 2550]].forEach(([x, y]) => DECOR.push(['sunflowers', x, y, 0.45, 0]));
  [[2150, 1300], [2950, 1250], [3750, 2300]].forEach(([x, y]) => DECOR.push(['pumpkins', x, y, 0.5, 0]));
  [[170, 1250], [2500, 600], [1250, 2500], [3950, 1650], [2050, 2450]].forEach(([x, y], i) => DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]));
  [[2170, 1400], [2600, 1350], [3300, 1700]].forEach(([x, y]) => DECOR.push(['lamp_post', x, y, 0.55, 0]));
  [[1450, 1230], [1850, 1050], [2900, 2100], [600, 1800], [3500, 800]].forEach(([x, y], i) => { const n = ['crate', 'bucket', 'feed_sack', 'crate', 'bucket'][i];
    DECOR.push([n, x, y, { crate: 0.32, bucket: 0.2, feed_sack: 0.25 }[n], i % 2]); });
  // standing decor blocks the way like rocks and trees (willy.md: crates, buckets, sacks, lamp posts, bushes)
  const BLOCK = { crate: 40, bucket: 24, feed_sack: 28, lamp_post: 14, bush: 42, bush2: 44 };
  const RAILS = { fence: 66, fence2: 66 };   // a fence prop is a long thin wall, not a round thing (fence_broken: a gap you walk through)
  const decSolid = (n, x, y, di) => RAILS[n] ? { rect: 1, x0: x - RAILS[n], x1: x + RAILS[n], y0: y - 24, y1: y - 6, di } : BLOCK[n] ? { x, y: y - 8, r: BLOCK[n], di } : null;
  DECOR.forEach(([n, x, y], di) => { const q = decSolid(n, x, y, di); if (q) SOLIDS.push(q); });   // di: a CLEAR-ed decor stops blocking
  const JUNK = ['j_can', 'j_can2', 'j_plank', 'j_planks', 'j_wrench', 'j_fork', 'j_straw', 'j_feather', 'j_shoe', 'j_scrap', 'j_tyre', 'j_bag'];
  for (let i = 0; i < 160; i++) DECOR.push([JUNK[Math.floor(h1(i * 5 + 0.1) * JUNK.length)], 200 + h1(i * 5 + 1) * 3800, 300 + h1(i * 5 + 2) * 2300, 0.16 + 0.08 * h1(i * 5 + 3), h1(i * 5 + 4) > 0.5 ? 1 : 0, 1]);
  const TUFTS = []; for (let i = 0; i < 0; i++) TUFTS.push([150 + h1(i * 3 + 1) * 3900, 250 + h1(i * 3 + 2) * 2350, Math.floor(h1(i * 3 + 3) * 3), 50 + 40 * h1(i + 0.3)]);


  /* ---------------- locations (willy.md §13h): the farm is built above; every other location is data in live/loc_<id>.js ----------------
     A location file registers LOC_DEFS[id] = { name, WORLD, START, TRUCK, ZONES, ROCKS, TREES, BALES, TRACTOR, GAS, DIRT, DECOR, SOLIDS, ground }
     (or a function ({ h1, K }) => that object). Solids are built from rocks, trees, bales, tractors, blocking decor and the truck. */
  // raid loot (willy.md §13j): containers, drop tables, location focus — data and pure functions in live/loot.js
  const LOOT = root.LOOT || (typeof require === 'function' ? (() => { try { return require('./loot.js'); } catch (e) { return null; } })() : null);
  // zombie types (willy.md §6, §13j step 6a): numbers per type, strength per tier, the type mix of a location — data in live/zombies.js
  const THR = root.THROW || (typeof require === 'function' ? (() => { try { return require('./throw.js'); } catch (e) { return null; } })() : null);   // throwables (willy.md §13y)
  const GEAR = root.GEAR || (typeof require === 'function' ? (() => { try { return require('./gear.js'); } catch (e) { return null; } })() : null);   // equipment (willy.md §13w)
  const HOUSE = root.HOUSE || (typeof require === 'function' ? (() => { try { return require('./house.js'); } catch (e) { return null; } })() : null);   // houses from a plan of cells (willy.md §13ya)
  const ZT = root.ZTYPES || (typeof require === 'function' ? (() => { try { return require('./zombies.js'); } catch (e) { return null; } })() : null);
  const ztT = (t) => (ZT && ZT.T[t || 'shambler']) || K.Z, zmul = () => (ZT ? ZT.mul(LV.tier) : { hp: 1, dmg: 1 });
  const mkLevel = (d) => { const V = Object.assign({ name: String(d.id || '').toUpperCase(), BARN: null, BALES: [], TRACTOR: [], ROCKS: [], TREES: [], GAS: [], ZONES: [], DIRT: [],
      DECOR: [], TUFTS: [], PLOTS: [], CONT: [], tier: 0, ground: 'ground_tex', TRUCK: null, WORLD: { x0: 0, y0: 0, x1: 4200, y1: 2700 }, START: [600, 1400] }, d);
    if (!d.ZS) V.ZS = zsOf(V.ZONES);
    if (V.MIX && ZT) V.ZS = V.ZS.map((z, i) => Object.assign({}, z, { t: ZT.pickType(V.MIX, h1(i * 13.7 + 0.31)) }));
    V.SOLIDS = d.SOLIDS_DONE ? [...d.SOLIDS] : [...(d.SOLIDS || [])]; if (!d.SOLIDS_DONE) regenRaid(V, V.SOLIDS);   // gen: rebuilt by the editor (willy.md §13yc)
    if (V.TRUCK) truckSolid(V, V.SOLIDS);
    if (V.HOUSES && HOUSE) { V.CONT = [...V.CONT]; HOUSE.attach(V); }   // walls, furniture, searchable furniture as containers, the way through the doors (willy.md §13ya)
    return V; };
  const truckSolid = (V, into) => { const [tx, ty] = V.TRUCK, f = V.truckFlip ? -1 : 1;   /* the truck's ground footprint, as a convex polygon */
    let P = [[-150, -50], [-5, 12], [150, -95], [30, -150]].map(([px, py]) => [tx + f * px, ty + py]); if (f < 0) P = P.reverse(); into.push({ poly: P, gen: 1 }); };
  const regenRaid = (V, into) => { for (const s of [...V.BALES.map(([x, y]) => ({ x, y: y - 10, r: 52 })), ...V.TRACTOR.map(([x, y]) => ({ x, y: y - 10, r: 90 })),
      ...V.ROCKS.map(([x, y, s]) => ({ x, y: y - 10, r: 56 * (s || 1) })), ...V.TREES.map(([x, y, s]) => ({ x, y: y - 6, r: 30 * (s || 1) })),
      ...V.DECOR.filter((e) => e[0] && !e[5]).map(([n, x, y]) => decSolid(n, x, y)).filter(Boolean)]) { s.gen = 1; into.push(s); } };
  /* the base fence (willy.md §13m): sections on the north, east and south sides of x 40…1800, y 300…1640, two open gaps */
  const FENCE = (() => { const out = [], run = (ax, ay, bx, by, n) => { for (let i = 0; i < n; i++) out.push({ a: [ax + (bx - ax) * i / n, ay + (by - ay) * i / n], b: [ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n] }); };
    const ex = (y) => 1800 + 300 * (y - 300) / (1640 - 300);   // the east side leans out to the south-east (a straight vertical line reads as a pole)
    run(40, 315, 1800, 300, 6); run(1800, 300, ex(1050), 1050, 2); run(ex(1210), 1210, 2100, 1640, 2); run(2100, 1640, 720, 1640, 4); run(560, 1640, 40, 1640, 2);   // the north side runs behind Willy's home and the storehouse (willy.md §13t)
    out.push({ a: [720, 1640], b: [560, 1640], gate: 1 }, { a: [ex(1050), 1050], b: [ex(1210), 1210], gate: 1 });   // the two gates (16, 17): open for us, a wall for zombies
    return out.map((f, i) => Object.assign(f, { i, x: (f.a[0] + f.b[0]) / 2, y: (f.a[1] + f.b[1]) / 2 })); })();
  const CLEANABLE = /^(bush|bush2|crate|bucket|feed_sack|pumpkins|sunflowers|j_\w+)$/, inBase = (x, y) => x > 20 && y > 305 && y < 1640 && x < 1800 + 300 * (y - 300) / 1340;
  const CLEAN_GIVES = { j_plank: 'plank', j_planks: 'plank', j_scrap: 'scrap', j_wrench: 'scrap', j_bag: 'cloth' };
  const CLEAN = DECOR.map(([n, x, y], i) => CLEANABLE.test(n) && inBase(x, y) ? i : -1).filter((i) => i >= 0);   // decor indices the player can clear at the base
  const fencePoly = (f, th = 16) => { const [ax, ay] = f.a, [bx, by] = f.b, L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L * th, ny = (bx - ax) / L * th;
    let P = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]];
    const cx = (ax + bx) / 2, cy = (ay + by) / 2, [p0, p1] = P, ex = p1[0] - p0[0], ey = p1[1] - p0[1];
    if (ex * (cy - p0[1]) - ey * (cx - p0[0]) > 0) P = P.reverse(); return { poly: P, fence: f.i, gate: f.gate ? 1 : 0 }; };   // interior on the side collide() expects
  const segHit = (ax, ay, bx, by, cx, cy, dx, dy) => { const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false;
    const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
  const segDist = (f, x, y) => { const [ax, ay] = f.a, [bx, by] = f.b, ex = bx - ax, ey = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); return Math.hypot(x - ax - ex * u, y - ay - ey * u); };
  /* walk-in buildings (willy.md §13p): art = an outside view bld_<id> and a cutaway bld_<id>_in (+ its front rim bld_<id>_rim).
     Geometry in the raw 1024 px art: ground corners L (left), F (front), R (right), B (back); door = [t0, t1] along L→F.
     The cutaway is an EMPTY room: every piece of furniture is its own object (sprite fu_*), so rooms can be refurnished later
     (a house the player furnishes, willy.md §13p). furn: [sprite, x, y (its ground point, raw px), width (raw px), flip, search
     type or null, solid radius (raw px)]. In the world the F corner stands at x, y; s = world px per art px. */
  /* furniture (willy.md §13p): every piece is its own object. FU = each sprite's width and depth (raw art px, the depth is how far it
     sticks out from the wall it stands against). A building lists [sprite, wall, u, search type, solid r (raw px), gap]: wall 'L' or 'R'
     = the left / right back wall, u = where along it (0 at the back corner B, 1 at L or R), the piece's back touches the wall (plus gap);
     wall 'C' = free standing at [a, b]: a of the way along the right wall and b along the left wall, from B. */
  const FMINW = { fu_bed: 120, fu_stove: 80, fu_bookshelf: 80, fu_table: 95, fu_chair: 40, fu_cupboard: 85, fu_wardrobe: 85 };   // plan art px: the narrowest a piece is drawn in a turned view
  const FU = { fu_stove: [95, 60], fu_bookshelf: [105, 42], fu_cupboard: [120, 48], fu_wardrobe: [105, 48], fu_bed: [250, 105], fu_table: [140, 0], fu_chair: [52, 0],
    fu_rug: [160, 0], fu_workbench: [175, 62], fu_toolcab: [88, 44], fu_wallshelf: [125, 40], fu_barrel: [68, 58], fu_crates: [82, 70], fu_tyres: [92, 76], fu_nests: [140, 48], fu_potting: [148, 58] };
  const BLD_ART = {   // ext corners from tools/bld_cut.py (B = the fitted cutaway's back corner); hinge: the door leaf's hinge side
    house: { s: 0.75, L: [100, 605], F: [615, 875], R: [945, 610], B: [485, 352], door: [0.63, 0.825], hinge: 'R',
      furn: [['fu_stove', 'L', 0.62, null, 40], ['fu_bookshelf', 'L', 0.32, 'f_shelf', 36], ['fu_cupboard', 'R', 0.3, 'f_cupboard', 42], ['fu_bed', 'R', 0.66, 'f_bed', 70],
        ['fu_rug', 'C', [0.55, 0.62], null, 0], ['fu_table', 'C', [0.36, 0.5], 'f_table', 52], ['fu_chair', 'C', [0.44, 0.6], null, 20]] },
    coop: { s: 0.6, L: [130, 663], F: [616, 876], R: [917, 693], B: [503, 491], door: [0.62, 0.83], hinge: 'L',
      furn: [['fu_nests', 'R', 0.35, 'f_hay', 46], ['fu_nests', 'L', 0.45, 'f_hay', 46], ['fu_barrel', 'L', 0.86, null, 28], ['fu_crates', 'R', 0.8, 'f_shelf', 34]] },
    toolshed: { s: 0.6, L: [130, 663], F: [616, 876], R: [917, 693], B: [503, 491], door: [0.62, 0.83], hinge: 'L',
      furn: [['fu_workbench', 'R', 0.42, 'f_bench', 52], ['fu_wallshelf', 'L', 0.4, 'f_shelf', 38], ['fu_barrel', 'L', 0.84, null, 28], ['fu_crates', 'R', 0.85, 'f_shelf', 34]] },
    cellar: { s: 0.6, L: [120, 700], F: [547, 880], R: [920, 667], B: [568, 502], door: [0.42, 0.61], hinge: 'L',
      furn: [['fu_wallshelf', 'R', 0.32, 'f_cupboard', 38], ['fu_wallshelf', 'L', 0.38, 'f_cupboard', 38], ['fu_barrel', 'L', 0.82, null, 28], ['fu_barrel', 'R', 0.8, null, 28]] },
    garage: { s: 0.85, L: [120, 656], F: [617, 876], R: [920, 693], B: [497, 485], door: [0.62, 0.83], hinge: 'R',
      furn: [['fu_workbench', 'R', 0.3, 'f_bench', 52], ['fu_toolcab', 'L', 0.3, 'f_shelf', 32], ['fu_tyres', 'R', 0.78, null, 36], ['fu_barrel', 'L', 0.78, null, 28], ['fu_crates', 'R', 0.6, 'f_shelf', 34]] },
    greenhouse: { s: 0.75, L: [129, 707], F: [587, 927], R: [920, 720], B: [529, 550], door: [0.38, 0.63], hinge: 'R',
      furn: [['fu_potting', 'R', 0.35, 'f_hay', 48], ['fu_potting', 'L', 0.45, 'f_hay', 48], ['fu_barrel', 'R', 0.82, null, 28], ['fu_crates', 'L', 0.88, 'f_shelf', 34]] },
    /* level-2 base buildings (willy.md §13p): the workshop becomes a garage-workshop, the hospital a small infirmary; both walk-in */
    workshop2: { s: 0.78, L: [120, 735], F: [582, 942], R: [868, 738], B: [465, 535], door: [0.6, 0.81], hinge: 'R', base: 'workshop',
      furn: [['fu_workbench', 'R', 0.35, null, 52], ['fu_toolcab', 'L', 0.3, null, 32], ['fu_wallshelf', 'L', 0.65, null, 30], ['fu_tyres', 'R', 0.8, null, 36], ['fu_barrel', 'R', 0.62, null, 28]] },
    /* Willy's home (willy.md §13q): ground corners of the house walls (the porch is outside); low = the art's lowest point (it sits on HOME.F);
       H = one storey in art px; stairs = [[a, b] foot, [a, b] top, width axis, width] on the floor below, as a (B→L) and b (B→R) fractions; furn2/furn3 = the upper floors' furniture */
    home1: { s: 0.906, L: [175, 620], F: [625, 870], R: [915, 705], B: [465, 455], door: [0.4, 0.55], hinge: 'L', low: [538, 908], H: 325, furn: [['fu_bed', 'R', 0.62, null, 60], ['fu_stove', 'R', 0.2, null, 40], ['fu_table', 'C', [0.45, 0.6], null, 40], ['fu_chair', 'C', [0.55, 0.68], null, 18], ['fu_bookshelf', 'L', 0.35, null, 36]] },
    home2: { s: 0.906, L: [175, 620], F: [625, 870], R: [915, 705], B: [465, 455], door: [0.4, 0.55], hinge: 'L', low: [539, 908], H: 325, stairs: [[[0.5, 0.92], [0.5, 0.5], 'a', 0.17]], furn: [['fu_stove', 'R', 0.22, null, 40], ['fu_cupboard', 'R', 0.62, null, 42], ['fu_table', 'C', [0.25, 0.75], null, 40], ['fu_chair', 'C', [0.33, 0.83], null, 18]], furn2: [['fu_wardrobe', 'C', [0.93, 0.72], null, 36], ['fu_table', 'C', [0.72, 0.9], null, 40], ['fu_chair', 'C', [0.82, 0.93], null, 18]] },
    home3: { s: 1.1325, L: [242, 691], F: [602, 891], R: [834, 759], B: [474, 559], door: [0.4, 0.55], hinge: 'L', low: [533, 920], H: 260, H3: 358,
      stairs: [[[0.5, 0.92], [0.5, 0.5], 'a', 0.17], [[0.86, 0.405], [0.47, 0.405], 'b', 0.13]], furn: [['fu_stove', 'R', 0.22, null, 40], ['fu_cupboard', 'R', 0.62, null, 42], ['fu_table', 'C', [0.25, 0.75], null, 40], ['fu_chair', 'C', [0.33, 0.83], null, 18]], furn2: [['fu_wardrobe', 'C', [0.93, 0.72], null, 36], ['fu_table', 'C', [0.72, 0.9], null, 40], ['fu_chair', 'C', [0.82, 0.93], null, 18]], furn3: [['fu_bed', 'C', [0.72, 0.47], null, 60], ['fu_crates', 'C', [0.33, 0.92], null, 34]] },
    /* Willy's home turned (willy.md §13yb): 45 = the porch wall faces the camera, 135 = the gable end does (the door wall, L→F, is the long
       right wall seen edge-on); corners in plan order (L→F = the door wall); plan: whose furniture it shows, mapped by plan fractions */
    home1_r45: { s: 0.873, L: [190, 850], F: [850, 850], R: [775, 485], B: [255, 485], door: [0.4, 0.56], hinge: 'L', H: 337, plan: 'home1', furn: [] },
    home1_r135: { s: 1.25, L: [558, 450], F: [578, 880], R: [275, 880], B: [311, 450], door: [0.45, 0.6], hinge: 'R', H: 288, plan: 'home1', edge: 1, furn: [] },
    hospital2: { s: 0.78, L: [117, 682], F: [594, 897], R: [899, 662], B: [482, 457], door: [0.38, 0.6], hinge: 'R', base: 'hospital',
      furn: [['fu_bed', 'R', 0.3, null, 60], ['fu_bed', 'R', 0.72, null, 60], ['fu_cupboard', 'L', 0.28, null, 40], ['fu_table', 'C', [0.45, 0.62], null, 40]] },
    trailer: { s: 0.7, L: [140, 693], F: [653, 853], R: [913, 627], B: [460, 400], door: [0.55, 0.74], hinge: 'R',
      furn: [['fu_bed', 'R', 0.55, 'f_bed', 60], ['fu_cupboard', 'L', 0.35, 'f_cupboard', 40], ['fu_table', 'C', [0.32, 0.55], 'f_table', 44], ['fu_chair', 'C', [0.4, 0.66], null, 18]] } };
  const BLDS = [{ id: 'house', x: 4750, y: 1500 }, { id: 'coop', x: 5450, y: 2250 }, { id: 'toolshed', x: 4600, y: 2350 }, { id: 'cellar', x: 5600, y: 1050 },
    { id: 'garage', x: 3150, y: 3350 }, { id: 'greenhouse', x: 1700, y: 3350 }, { id: 'trailer', x: 650, y: 3500 }];   // F corner in the world
  const WATER_TOWER = [5000, 760];   // a landmark: no way in, a crate at its foot (willy.md §13p)
  const lerp2 = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  /* a piece of furniture → { n, x, y (world ground point = the middle of its front edge), w (world width), flip, ty (search type), r } */
  const furnAt = (A, w, [n, wall, u, ty, r, gap = 6], map = (p) => p, G = A) => { const [fw, fd] = FU[n] || [80, 40], s = G.s, B = G.B;   // sizes at the plan's scale: a turned view drawn bigger keeps the furniture life-size   // G: the art its place is measured in (a turned view: its plan's)
    const unit = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); return [dx / d, dy / d]; };
    let p; if (wall === 'C' || wall === 'CL') p = [B[0] + (G.R[0] - B[0]) * u[0] + (G.L[0] - B[0]) * u[1], B[1] + (G.R[1] - B[1]) * u[0] + (G.L[1] - B[1]) * u[1]];   // u = [along the right wall, along the left wall]
    let C;   // its footprint's corners in the plan art: a turned view draws it as wide as that footprint looks from there
    if (wall === 'C' || wall === 'CL') { const a1 = unit(B, G.R), a2 = unit(B, G.L), h1 = fw / 2, h2 = (fd || fw * 0.6) / 2; C = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [p[0] + a1[0] * h1 * i + a2[0] * h2 * j, p[1] + a1[1] * h1 * i + a2[1] * h2 * j]); }
    else { const end = wall === 'L' ? G.L : G.R, inward = unit(end, G.F), al = unit(B, end), on = lerp2(B, end, u), d = fd + gap; p = [on[0] + inward[0] * d, on[1] + inward[1] * d];   // its back against the wall
      C = [gap, d].flatMap((k) => [-1, 1].map((sg) => [on[0] + inward[0] * k + al[0] * fw / 2 * sg, on[1] + inward[1] * k + al[1] * fw / 2 * sg])); }
    const q = w(map(p)), xs = C.map((c) => w(map(c))[0]), ww = A === G ? fw * s : Math.max(Math.max(...xs) - Math.min(...xs), (FMINW[n] || 0) * s);   // seen end-on it is narrower, but never a toy
    return { n, x: q[0], y: q[1], w: ww, flip: wall === 'L' || wall === 'CL' ? 1 : 0, ty, r: r * s }; };
  /* turned buildings (willy.md §13yb): five views, 0 / 45 / 90 / 135 / 315 (the door never faces away); 90 and 315 mirror 0 and 135.
     A point of the plan is (a along the door wall L→F, b from it to the back); bil / unbil map it to and from a view's art px */
  const VIEWS = [0, 45, 90, 135, 315];
  const bil = (Q, a, b) => [0, 1].map((k) => (1 - a) * (1 - b) * Q.L[k] + a * (1 - b) * Q.F[k] + a * b * Q.R[k] + (1 - a) * b * Q.B[k]);
  const unbil = (Q, p) => { let a = 0.5, b = 0.5; for (let i = 0; i < 10; i++) { const P = bil(Q, a, b), e = 1e-3, Pa = bil(Q, a + e, b), Pb = bil(Q, a, b + e);
    const j11 = (Pa[0] - P[0]) / e, j21 = (Pa[1] - P[1]) / e, j12 = (Pb[0] - P[0]) / e, j22 = (Pb[1] - P[1]) / e, d = j11 * j22 - j12 * j21, rx = p[0] - P[0], ry = p[1] - P[1];
    a += (j22 * rx - j12 * ry) / d; b += (-j21 * rx + j11 * ry) / d; } return [a, b]; };
  const mirArt = (A, id) => { const m = (p) => [1024 - p[0], p[1]];   // the art flipped: corners relabelled so L→F is still the door wall seen from outside
    return Object.assign({}, A, { L: m(A.F), F: m(A.L), R: m(A.B), B: m(A.R), door: [1 - A.door[1], 1 - A.door[0]], hinge: A.hinge === 'L' ? 'R' : 'L', low: A.low && m(A.low), mir: 1, plan: A.plan || id }); };
  const turns = (id) => !!BLD_ART[id + '_r45'];   // a building that has its turned views drawn
  const viewOf = (id, rot) => { const [src, mir] = { 45: [id + '_r45', 0], 90: [id, 1], 135: [id + '_r135', 0], 315: [id + '_r135', 1] }[turns(id) ? rot : 0] || [id, 0];
    const A = BLD_ART[src]; return { art: src, A: mir ? mirArt(A, id) : A, mir, rot: turns(id) ? rot : 0 }; };
  const homeRot = (S) => VIEWS.includes((S.rot || {}).home) ? S.rot.home : 0;
  /* a turned view squeezes the plan: pieces that came to overlap are pushed apart and kept inside the walls (rugs and a table with its chairs may touch) */
  const SOFT = /rug|chair|table/;
  const unclash = (list, Q) => { const c = [0, 1].map((k) => (Q[0][k] + Q[1][k] + Q[2][k] + Q[3][k]) / 4), inQ = (x, y) => { let sg = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) % 4], k = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax)); if (!k) continue; if (sg && k !== sg) return false; sg = k; } return true; };
    for (let it = 0; it < 24; it++) { let moved = 0;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (!a.r || !b.r || (SOFT.test(a.n) && SOFT.test(b.n))) continue;
        let dx = b.x - a.x, dy = (b.y - b.r * 0.5) - (a.y - a.r * 0.5), d = Math.hypot(dx, dy); const need = (a.r + b.r) * 0.9; if (d >= need) continue;
        if (d < 1e-3) { dx = 1; dy = 0; d = 1; } const push = (need - d) / 2 + 0.5; dx /= d; dy /= d; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push; moved = 1; }
      for (const f of list) { if (!f.r) continue; let n = 0; const hw = (f.w || 0) * 0.42; while (!(inQ(f.x, f.y - f.r * 0.5) && inQ(f.x - hw, f.y - f.r * 0.3) && inQ(f.x + hw, f.y - f.r * 0.3)) && n++ < 40) { f.x += (c[0] - f.x) * 0.08; f.y += (c[1] - f.y) * 0.08; } }
      if (!moved) break; }
    return list; };
  const mkGeo = (b) => { const A = b.A || BLD_ART[b.id], s = A.s, w = ([px, py]) => [b.x + (px - A.F[0]) * s, b.y + (py - A.F[1]) * s];
    const L = w(A.L), F = w(A.F), R = w(A.R), B = A.B ? w(A.B) : [L[0] + R[0] - F[0], L[1] + R[1] - F[1]], lf = Math.hypot(F[0] - L[0], F[1] - L[1]), dm = (A.door[0] + A.door[1]) / 2, dh = Math.max((A.door[1] - A.door[0]) / 2, 50 / lf), d0 = lerp2(L, F, dm - dh), d1 = lerp2(L, F, dm + dh);   // the doorway: at least 100 wide to walk through
    return { id: b.id, A, s, x: b.x, y: b.y, w, L, F, R, B, d0, d1, door: lerp2(L, F, (A.door[0] + A.door[1]) / 2),
      walls: [[L, d0], [d1, F], [F, R], [R, B], [B, L]], ...(() => { const P = A.plan && BLD_ART[A.plan], A0 = P || A, map = P ? (p) => bil(A, ...unbil(A0, p)) : (p) => p;   // a turned view shows its plan's furniture
        const fu = A0.furn.map((e) => furnAt(A, w, e, map, A0)); return { furn: P ? unclash(fu, [w(A.L), w(A.F), w(A.R), A.B ? w(A.B) : w(A.R)]) : fu, plan: A0 }; })(),
      H: (A.H || 0) * s, LF: [0, 0, (A.H || 0) * s, (A.H3 || 2 * (A.H || 0)) * s], stairs: (A.stairs || []).map(([f0, t0, ax, wd], i) => { const P = ([a, b]) => [B[0] + a * (L[0] - B[0]) + b * (R[0] - B[0]), B[1] + a * (L[1] - B[1]) + b * (R[1] - B[1])];   // a floor point from its fractions
        const wv = ax === 'a' ? [(L[0] - B[0]) * wd, (L[1] - B[1]) * wd] : [(R[0] - B[0]) * wd, (R[1] - B[1]) * wd]; return { foot: P(f0), top: P(t0), wv, from: i + 1, f0, t0, ax, wd }; }), furnF: [null, null, (A.furn2 || []).map((e) => furnAt(A, w, e)), (A.furn3 || []).map((e) => furnAt(A, w, e))],
      yF: Math.max(L[1], F[1], R[1], B[1]), yB: Math.min(L[1], F[1], R[1], B[1]) }; };
  const BGEO = BLDS.filter((b) => BLD_ART[b.id]).map(mkGeo);
  const inQuad = (P, x, y) => { let sg = 0; for (let i = 0; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length], c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (!c) continue; if (sg && Math.sign(c) !== sg) return false; sg = Math.sign(c); } return true; };
  const inBld = (x, y) => BGEO.findIndex((g) => inQuad([g.L, g.F, g.R, g.B], x, y));   // which building a point is inside (-1: none)
  /* the walls of the walk-in buildings block sight, hits and bullets; walkers go round to the door (willy.md §13p) */
  const geoWay = (g) => { const c = [(g.L[0] + g.F[0] + g.R[0] + g.B[0]) / 4, (g.L[1] + g.F[1] + g.R[1] + g.B[1]) / 4], e = [g.F[0] - g.L[0], g.F[1] - g.L[1]], d = Math.hypot(e[0], e[1]);
    let n = [e[1] / d, -e[0] / d]; if ((g.door[0] - c[0]) * n[0] + (g.door[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
    g.out = [g.door[0] + n[0] * 70, g.door[1] + n[1] * 70]; g.inn = [g.door[0] - n[0] * 70, g.door[1] - n[1] * 70];
    g.corners = [g.L, g.F, g.R, g.B].map((p) => { const v = [p[0] - c[0], p[1] - c[1]], m = Math.hypot(v[0], v[1]); return [p[0] + v[0] / m * 75, p[1] + v[1] / m * 75]; }); };
  BGEO.forEach(geoWay);
  const wallHit = (g, x1, y1, x2, y2) => g.walls.some(([a, b]) => segHit(a[0], a[1], b[0], b[1], x1, y1, x2, y2));
  /* raids (willy.md §13aa): a building's ground rectangle is a wall too — for sight, bullets, spit and the way round */
  const rectHit = (q, x1, y1, x2, y2) => { let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;   // Liang–Barsky: does the segment touch the rectangle?
    for (const [p, v] of [[-dx, x1 - q.x0], [dx, q.x1 - x1], [-dy, y1 - q.y0], [dy, q.y1 - y1]]) { if (p === 0) { if (v < 0) return false; continue; } const r = v / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } return true; };
  const raidRects = () => (LV && LV !== FARM && !LV.home ? LV.SOLIDS.filter((q) => q.rect) : []);
  const inRaidWall = (x, y) => raidRects().some((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1);
  const wallBetween = (S, x1, y1, x2, y2, f) => S.loc === 'farm' ? BGEO.some((g) => wallHit(g, x1, y1, x2, y2)) : raidRects().some((q) => rectHit(q, x1, y1, x2, y2)) ||
    !!(HOUSE && LOCS[S.loc] && LOCS[S.loc].HOUSES && HOUSE.blocked(LOCS[S.loc], x1, y1, x2, y2, f || S.fl || 1));   // houses with rooms (willy.md §13ya)
  /* round a raid building: the shortest way over its corners (pushed 70 px out), like the farm's walk-in buildings */
  const raidVia = (x, y, gx, gy) => { const R = raidRects().filter((q) => rectHit(q, x, y, gx, gy)); if (!R.length) return [gx, gy];
    const q = R.reduce((a, b) => (Math.hypot((a.x0 + a.x1) / 2 - x, (a.y0 + a.y1) / 2 - y) < Math.hypot((b.x0 + b.x1) / 2 - x, (b.y0 + b.y1) / 2 - y) ? a : b)), m = 70;
    const C = [[q.x0 - m, q.y0 - m], [q.x1 + m, q.y0 - m], [q.x1 + m, q.y1 + m], [q.x0 - m, q.y1 + m]], hit = (a, b) => rectHit(q, a[0], a[1], b[0], b[1]);
    let best = null, bd = 1e9; for (const c of C) { if (hit([x, y], c)) continue; const d1 = Math.hypot(c[0] - x, c[1] - y), d2 = hit(c, [gx, gy]) ? Math.min(...C.filter((e) => e !== c && !hit(c, e) && !hit(e, [gx, gy])).map((e) => Math.hypot(e[0] - c[0], e[1] - c[1]) + Math.hypot(gx - e[0], gy - e[1])), 1e6) : Math.hypot(gx - c[0], gy - c[1]);
      if (d1 > 25 && d1 + d2 < bd) { bd = d1 + d2; best = c; } }
    return best || [gx, gy]; };
  /* where a walker at x,y heads for, to reach gx,gy: straight there, or the next step round a building and through its door */
  const via = (S, x, y, gx, gy, f, gf) => { if (S.loc !== 'farm') { const V = LOCS[S.loc], w = HOUSE && V && V.HNAV ? HOUSE.via(V, x, y, gx, gy, f || 1, gf || 1) : null; return w || raidVia(x, y, gx, gy); }   // houses: through the doors (willy.md §13ya)
    if (!wallBetween(S, x, y, gx, gy)) return [gx, gy];
    const bi = inBld(x, y); if (bi >= 0) { const g = BGEO[bi]; return Math.hypot(x - g.door[0], y - g.door[1]) > 45 && !wallHit(g, x, y, g.door[0], g.door[1]) ? g.door : g.out; }   // inside: out by the door
    const tb = inBld(gx, gy); const g = tb >= 0 ? BGEO[tb] : BGEO.find((q) => wallHit(q, x, y, gx, gy));
    if (tb >= 0 && Math.hypot(x - g.out[0], y - g.out[1]) < 50) return g.inn;   // at its door: in
    const goal = tb >= 0 ? g.out : [gx, gy], P = [[x, y], ...g.corners, goal], N = P.length, dist = P.map(() => 1e9), prev = P.map(() => -1), done = P.map(() => 0);
    dist[0] = 0; for (let it = 0; it < N; it++) { let u = -1; for (let i = 0; i < N; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0 || dist[u] >= 1e9) break; done[u] = 1;   // shortest way round its corners
      for (let v = 0; v < N; v++) if (!done[v] && !wallHit(g, P[u][0], P[u][1], P[v][0], P[v][1])) { const nd = dist[u] + Math.hypot(P[v][0] - P[u][0], P[v][1] - P[u][1]); if (nd < dist[v]) { dist[v] = nd; prev[v] = u; } } }
    if (prev[N - 1] < 0) return goal; const way = []; for (let v = N - 1; v > 0; v = prev[v]) way.unshift(v);
    for (const v of way) if (Math.hypot(P[v][0] - x, P[v][1] - y) > 20) return P[v]; return goal; };
  const geoSolids = (g, dyn, into = SOLIDS) => { const out = [];
    for (const [a, b] of g.walls) { const P = fencePoly({ a, b, i: -1 }, 11); delete P.fence; delete P.gate; out.push(P); }
    for (const c of [g.L, g.F, g.R, g.B, g.d0, g.d1]) out.push({ x: c[0], y: c[1], r: 13 });   // walls with a doorway, posts at the corners
    for (const f of g.furn) if (f.r) out.push({ x: f.x, y: f.y - f.r * 0.5, r: f.r });   // furniture stands in the way
    for (const o of out) { if (dyn) o.dyn = 1; into.push(o); } };
  BGEO.forEach((g) => geoSolids(g));
  /* level-2 base buildings stand where their plot is (S.plotPos) and appear when the upgrade is done: built into BGEO / SOLIDS on the fly */
  let DYNKEY = '';
  const homeAt = (hl, rot) => { const id = 'home' + hl, A = BLD_ART[id], g0 = mkGeo({ id, x: HOME.F[0] + (A.F[0] - A.low[0]) * A.s, y: HOME.F[1] + (A.F[1] - A.low[1]) * A.s }), v = viewOf(id, rot);
    let g = g0; if (v.rot) { const c = (Q) => [0, 1].map((k) => (Q.L[k] + Q.F[k] + Q.R[k] + Q.B[k]) / 4), c0 = c(g0), cv = c(v.A);   // turned: the same middle on the ground
      g = mkGeo({ id, A: v.A, x: c0[0] + (v.A.F[0] - cv[0]) * v.A.s, y: c0[1] + (v.A.F[1] - cv[1]) * v.A.s }); }
    g.art = v.art; g.mir = v.mir; g.rot = v.rot; return g; };
  /* what a base building may grow into (willy.md §13uf): every level and view of Willy's home (walls + the porch in front of its door), and a plot's
     level-2 walk-in footprint, so a building placed now still fits after its upgrade and never blocks the home's door */
  let HOMEFEET = null;
  const homeFeet = () => HOMEFEET || (HOMEFEET = [1, 2, 3].flatMap((hl) => VIEWS.map((r) => { const g = homeAt(hl, r); geoWay(g); return { P: [g.L, g.F, g.R, g.B], out: g.out }; })));
  const foot2 = (id, x, y) => { const A = BLD_ART[id + '2']; if (!A) return null; const mx = (A.L[0] + A.R[0]) / 2, my = (A.L[1] + A.R[1]) / 2, gx = x + (A.F[0] - mx) * A.s, gy = y + 20 + (A.F[1] - my) * A.s;
    const w = ([px, py]) => [gx + (px - A.F[0]) * A.s, gy + (py - A.F[1]) * A.s]; return [w(A.L), w(A.F), w(A.R), w(A.B)]; };
  const syncDyn = (S, plots) => { const want = S.loc === 'farm' ? plots.filter((p) => S.built[p.id] && ((S.blv || {})[p.id] || 1) >= 2 && BLD_ART[p.id + '2'] && !(S.buildT || []).some((b) => b.id === p.id && b.up)) : [];
    const hl = S.loc === 'farm' ? homeLv(S) : -1, key = want.map((p) => p.id + p.x + ',' + p.y).join('|') + '|home' + hl + '|r' + homeRot(S); if (key === DYNKEY) return; DYNKEY = key;
    for (let i = BGEO.length - 1; i >= 0; i--) if (BGEO[i].dyn) BGEO.splice(i, 1);
    const SO = LOCS.farm.SOLIDS; for (let i = SO.length - 1; i >= 0; i--) if (SO[i].dyn) SO.splice(i, 1);
    for (const p of want) { const A = BLD_ART[p.id + '2'], mx = (A.L[0] + A.R[0]) / 2, my = (A.L[1] + A.R[1]) / 2;   // the footprint's middle on the plot
      const g = mkGeo({ id: p.id + '2', x: p.x + (A.F[0] - mx) * A.s, y: p.y + 20 + (A.F[1] - my) * A.s }); g.dyn = 1; g.plot = p.id; geoWay(g); BGEO.push(g); geoSolids(g, 1, SO); }
    if (hl === 0) SO.push({ poly: HOME.poly, dyn: 1 });   // the abandoned house: boarded up, no way in
    else if (hl > 0) { const g = homeAt(hl, homeRot(S)); g.dyn = 1; g.home = hl; geoWay(g); BGEO.push(g); geoSolids(g, 1, SO); }
    /* paths follow: the path that ended at the old site now bends to the new building's door (willy.md §13p) */
    PATHS.length = 0; PATHS0.forEach((P) => PATHS.push(P.map((q) => q.slice())));
    for (const g of BGEO) if (g.dyn) { const e = [g.F[0] - g.L[0], g.F[1] - g.L[1]], d = Math.hypot(e[0], e[1]), c = [(g.L[0] + g.R[0]) / 2, (g.F[1] + g.B[1]) / 2]; let n = [e[1] / d, -e[0] / d];
      if ((g.door[0] - c[0]) * n[0] + (g.door[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const at = (k) => [Math.round(g.door[0] + n[0] * k), Math.round(g.door[1] + n[1] * k)];
      let best = null, bd = 520; for (const P of PATHS) { const q = P[P.length - 1], dd = Math.hypot(q[0] - g.door[0], q[1] - g.door[1]); if (dd < bd) { bd = dd; best = P; } }
      if (best) { best.pop(); best.push(at(150), at(40)); } }
    if (S.edit && S.edit.down) return;   // mid-drag: the mask waits for the drop (editor.js pkSync)
    const F0 = LOCS.farm, pk = JSON.stringify([PATHS, F0.PADS]); if (pk !== F0.__bentP) { F0.__bentP = pk; F0.bentN = (F0.bentN || 0) + 1; } F0.pathsKey = 'b' + F0.bentN; };
  { const [x, y] = WATER_TOWER; SOLIDS.push({ poly: [[x - 200, y - 101], [x, y + 12], [x + 200, y - 101], [x, y - 210]] }); }   // the water tower: its four legs and the bracing between them
  /* the farm's new half (willy.md §13p): dirt paths between the buildings, the cornfield, trees, rocks, bushes and litter.
     Appended after the old decor, so saved CLEAR indices (S.clean) still point at the same things. */
  /* paths lead to each building's door (a short spur straight out of it) and go round rocks, trees, pumpkins and props */
  const spur = (id, k) => { const g = BGEO.find((q) => q.id === id), c = [(g.L[0] + g.R[0]) / 2, (g.F[1] + g.B[1]) / 2], e = [g.F[0] - g.L[0], g.F[1] - g.L[1]], d = Math.hypot(e[0], e[1]);
    let n = [e[1] / d, -e[0] / d]; if ((g.door[0] - c[0]) * n[0] + (g.door[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
    return [Math.round(g.door[0] + n[0] * k), Math.round(g.door[1] + n[1] * k)]; };
  /* the truck's parking spot: a wide patch of dirt under it, and the road out of the farm starts there (pathMask: dist − pad) */
  const PADS = [[175, 1375, 430, 1225, 70]];
  const PATHS = [[[190, 1380], [90, 1460], [-40, 1560], [-200, 1640]],   // the way out: from the parking spot off the west edge
    [[400, 1450], [800, 1570], [1100, 1590], [1450, 1560], [1720, 1420], [1980, 1130]],   // the yard: truck → house front → out east
    [[790, 1565], [760, 1250], [720, 960], [690, 770]], [[760, 1250], [520, 1240], [320, 1050]],   // up to the home's porch, and over to the workshop
    [[725, 920], [1000, 880], [1290, 700], [1445, 575]],   // round the home to the storehouse door
    [[1720, 1420], [1560, 1200], [1515, 965]],   // to the hospital
    [[1050, 1585], [1090, 1520], [1110, 1470]],   // up to the survivors' house porch (its steps are at the front-left)
    [[1980, 1130], [2450, 1100], [2800, 1100], [3100, 1110], [3350, 1190], [3800, 1290], [4250, 1430], spur('house', 130), spur('house', 40)],
    [spur('house', 130), [4720, 1650], [4720, 1900], [4950, 2180], [4860, 2440], spur('toolshed', 130), spur('toolshed', 40)],
    [[4950, 2180], [5160, 2340], spur('coop', 120), spur('coop', 40)],
    [spur('house', 130), [4900, 1590], [5150, 1420], [5300, 1220], spur('cellar', 120), spur('cellar', 40)], [[5300, 1220], [5200, 1000], [5150, 900]],
    [[800, 1570], [740, 2300], [900, 2850], [1100, 3100], spur('greenhouse', 120), spur('greenhouse', 40)],
    [spur('greenhouse', 120), [1900, 3440], [2300, 3400], [2720, 3490], spur('garage', 120), spur('garage', 40)],
    [spur('garage', 120), [3300, 3490], [3700, 3310], [4000, 3150], [4300, 2800], [4380, 2600], spur('toolshed', 130)], [[4300, 2800], [4470, 2930]],
    [[1100, 3100], [1000, 3260], [880, 3610], spur('trailer', 120), spur('trailer', 40)]];
  const PATHS0 = PATHS.map((P) => P.map((q) => q.slice()));   // as laid out; syncDyn re-bends spurs to upgraded buildings
  const onPath = (x, y, r) => PATHS.some((P) => P.some((q, i) => i && segDist({ a: P[i - 1], b: q }, x, y) < r));
  for (const d of DECOR) if (d[5]) for (let k = 0; k < 8 && onPath(d[1], d[2], 95); k++) d[2] += 40;   // litter steps off the paths (indices stay)
  { const inP = (P, x, y, m) => { const c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]); return P.every((q, i) => { const n = P[(i + 1) % P.length], cr = (n[0] - q[0]) * (y - q[1]) - (n[1] - q[1]) * (x - q[0]), cc = (n[0] - q[0]) * (c[1] - q[1]) - (n[1] - q[1]) * (c[0] - q[0]);
      return Math.sign(cr) === Math.sign(cc) || Math.abs(cr) / Math.hypot(n[0] - q[0], n[1] - q[1]) < m; }) ? c : null; };   // inside a convex outline (with a margin): its centre, else null
    for (const d of DECOR) if (d[5]) for (const P of [HOME.poly, STOREH.poly]) for (let k = 0; k < 20; k++) { const c = inP(P, d[1], d[2], 40); if (!c) break;   // litter never lies under Willy's home or the storehouse
      const dx = d[1] - c[0], dy = d[2] - c[1], l = Math.hypot(dx, dy) || 1; d[1] += dx / l * 40; d[2] += dy / l * 40; } }
  const CORN = []; for (let gx = 0; gx < 14; gx++) for (let gy = 0; gy < 8; gy++) { if (h1(gx * 3.3 + gy * 5.1) > 0.9) continue;   // a few gaps
    CORN.push([4520 + gx * 98 + (h1(gx * 13 + gy) - 0.5) * 40, 2930 + gy * 95 + (h1(gx * 7 + gy * 3) - 0.5) * 30, 0.9 + 0.25 * h1(gx + gy * 11)]); }
  const NEWT = [[4400, 650, 1.1], [5850, 1500, 1.0], [3700, 2850, 1.1], [2400, 3600, 1.0], [150, 2950, 1.2], [5850, 2600, 1.0], [3650, 3700, 0.9], [1000, 3650, 1.0], [2300, 2850, 0.9]];
  for (const t of NEWT) { TREES.push(t); SOLIDS.push({ x: t[0], y: t[1] - 6, r: 30 * t[2] }); }
  for (const r of [[5700, 400, 1.0], [2600, 3350, 0.9], [4100, 3500, 1.1], [1300, 2950, 0.8]]) { ROCKS.push(r); SOLIDS.push({ x: r[0], y: r[1] - 10, r: 56 * r[2] }); }
  [[4300, 1900], [5750, 2000], [3500, 3050], [2050, 3550], [350, 3150], [5100, 3780 - 60], [5800, 900]].forEach(([x, y], i) => { const di = DECOR.length;
    DECOR.push([i % 2 ? 'bush2' : 'bush', x, y, 0.42, i % 2]); SOLIDS.push({ x, y: y - 8, r: BLOCK[i % 2 ? 'bush2' : 'bush'], di }); });
  [[5900, 3000], [2000, 3700], [4650, 400]].forEach(([x, y]) => DECOR.push(['sunflowers', x, y, 0.45, 0]));
  for (let i = 0; i < 400 && DECOR.length < 4000; i++) { const east = i % 5 < 2, x = east ? 4250 + h1(i * 7 + 0.31) * 1700 : 200 + h1(i * 7 + 0.31) * 4000, y = east ? 300 + h1(i * 7 + 0.62) * 2500 : 2750 + h1(i * 7 + 0.62) * 950;
    if (i >= 130 || inBld(x, y) >= 0 || (x > 4450 && y > 2880) || onPath(x, y, 90)) continue;   // not inside a building or the corn
    DECOR.push([JUNK[Math.floor(h1(i * 5 + 0.7) * JUNK.length)], x, y, 0.16 + 0.08 * h1(i * 5 + 0.9), h1(i * 5 + 0.4) > 0.5 ? 1 : 0, 1]); }
  const FARM_CONT = [['crate', WATER_TOWER[0] + 130, WATER_TOWER[1] + 40, 0]].concat(BGEO.flatMap((g) => g.furn.filter((f) => f.ty).map((f) => [f.ty, f.x, f.y - f.r * 0.5, 0])));   // searchable furniture = containers
  const FARM = mkLevel({ id: 'farm', name: 'THE FARM', home: 1, WORLD, START, TRUCK: [330, 1380], BAY: [325, 1255, 0.9, -0.44], BARN: null, HOME, STOREH, BALES, TRACTOR, ROCKS, TREES, GAS, ZONES, ZS, DIRT, DECOR, TUFTS,
    SOLIDS, SOLIDS_DONE: 1, STORE: [1450, 565], FENCE, CLEAN, CONT: FARM_CONT, BLDS: BGEO, PATHS, PADS, CORN, PLOTS: [{ id: 'workshop', x: 340, y: 960, lv: 1, cost: {}, bt: 10 },
      { id: 'hospital', x: 1510, y: 880, lv: 1, cost: {}, bt: 10 },
      { id: 'garden', x: 980, y: 1130, lv: 1, flat: 1, cost: {}, bt: 10 },
      { id: 'house', x: 1180, y: 1430, lv: 2, cost: { plank: 5, nail: 3, cloth: 1 } },
      { id: 'doghouse', x: 560, y: 1110, lv: 2, r: 40, cost: { plank: 2, nail: 1 } },
      { id: 'barrel', x: 1330, y: 1080, lv: 1, r: 36, cost: { plank: 2, nail: 1 }, bt: 5 },
      { id: 'post', x: 1760, y: 1260, lv: 1, r: 44, cost: { plank: 4, nail: 2, scrap: 1 }, bt: 8 },
      { id: 'radio', x: 1900, y: 860, lv: 1, r: 70, cost: { plank: 6, nail: 4, cloth: 2 }, bt: 12, need: 'ladder' }] });   // Mitch's radio room (willy.md §14.4а)   // the defender's post (willy.md §14.3а)   // the rain barrel: water (willy.md §14.2а)   // base plots (willy.md §13h, §13j)
  FARM.PLOTS.forEach((p) => { p.x0 = p.x; p.y0 = p.y; });   // where each building stands by default; S.plotPos moves it (build menu, willy.md §13p)
  const LOCS = { farm: FARM };
  /* the base / location editor (willy.md §13yc): live/editor.js, handed the farm's insides */
  const EDK = root.EDITOR || (typeof require === 'function' ? (() => { try { return require('./editor.js'); } catch (e) { return null; } })() : null);
  const regenFarm = (V, into) => { const push = (s) => { s.gen = 1; into.push(s); };
    V.BALES.forEach(([x, y]) => push({ x, y: y - 10, r: 52 })); V.TRACTOR.forEach(([x, y]) => push({ x, y: y - 10, r: 90 }));
    V.ROCKS.forEach(([x, y, s]) => push({ x, y: y - 10, r: 56 * (s || 1) })); V.TREES.forEach(([x, y, s]) => push({ x, y: y - 6, r: 30 * (s || 1) }));
    push({ poly: STOREH.poly }); V.DECOR.forEach(([n, x, y, , , flat], di) => { const q = n && !flat && decSolid(n, x, y, di); if (q) push(q); });
    { const [x, y] = WATER_TOWER; push({ poly: [[x - 200, y - 101], [x, y + 12], [x + 200, y - 101], [x, y - 210]] }); }
    const tmp = []; BGEO.filter((g) => !g.dyn).forEach((g) => geoSolids(g, 0, tmp)); tmp.forEach(push); if (V.TRUCK) truckSolid(V, into); };
  const rebuildStatic = () => { for (let i = BGEO.length - 1; i >= 0; i--) if (!BGEO[i].dyn) BGEO.splice(i, 1);
    BLDS.filter((b) => BLD_ART[b.id]).map(mkGeo).reverse().forEach((g) => { geoWay(g); BGEO.unshift(g); });
    const C = [['crate', WATER_TOWER[0] + 130, WATER_TOWER[1] + 40, 0]].concat(BGEO.filter((g) => !g.dyn).flatMap((g) => g.furn.filter((f) => f.ty).map((f) => [f.ty, f.x, f.y - f.r * 0.5, 0])));
    C.forEach((c, i) => { if (FARM.CONT[i]) FARM.CONT[i] = c; }); };
  const ED = EDK ? EDK.make({ VIEW, LOCS, BLOCK, DT, segDist: (f, x, y) => segDist(f, x, y), inBase: (S, x, y, R) => buildZone(S, x, y, R), inBld: (x, y) => inBld(x, y), sync: (S) => syncDyn(S, FARM.PLOTS),
    rezs: (V) => { V.ZS = zsOf(V.ZONES); if (V.MIX && ZT) V.ZS = V.ZS.map((z, i) => Object.assign({}, z, { t: ZT.pickType(V.MIX, h1(i * 13.7 + 0.31)) })); }, unstick: (S) => { for (let i = 0; i < 12; i++) collide(S, 34); },
    regen: (V, into) => (V === FARM ? regenFarm : (W, o) => { regenRaid(W, o); if (W.TRUCK) truckSolid(W, o); })(V, into),
    farm: { FARM, HOME, STOREH, WATER_TOWER, BLDS, BGEO, PATHS0, VIEWS, homeRot, homeLv, turns, rebuildStatic, resetDyn: () => { DYNKEY = ''; } } }) : null;
  const EDIT_BTN = { x: 110, y: 610, r: 54, hit: 72 };   // (WORKERS sits at 470, willy.md §14.3а)
  const editOn = (S) => !!ED && !S.menu && !S.mapOpen && !S.travel && !S.place && !S.edit && !((S.fl || 1) > 1) && !((S.floor || 1) > 1) && !S.climb && S.hp > 0 && !(S.z || []).some((z) => alive(z) && z.m !== 'idle' && z.m !== 'under' && Math.hypot(z.x - S.x, z.y - S.y) < 1600)   // not upstairs, not dead, not while zombies come for him (no free walls in a fight)
    && (S.dev || (S.loc === 'farm' && S.clearT >= 0));
  if (typeof window === 'undefined' && typeof require === 'function') {   // node (qa, pack): load every live/loc_*.js next to this file
    try { const fs = require('fs'), path = require('path'); for (const f of fs.readdirSync(__dirname)) if (/^loc_\w+\.js$/.test(f)) require(path.join(__dirname, f)); } catch (e) { /* no files */ } }
  /* raid locations' dirt paths (willy.md §13j «стежки»): the same pathMask as the farm's. Where each building's door is on its sprite:
     [fx, fy] = the door's ground point as a share of the drawn sprite (from its top-left), [nx, ny] = the way the door faces (out of the wall) */
  const DOORS = { house_a: [0.33, 0.83, -0.35, 0.94], house_b: [0.58, 0.9, -0.67, 0.74], house_c: [0.25, 0.8, -0.28, 0.96], house_d: [0.13, 0.92, -0.58, 0.81],
    gas_station: [0.33, 0.7, -0.35, 0.94], gas_diner: [0.28, 0.84, -0.4, 0.92], warehouse_b: [0.26, 0.7, -0.37, 0.93], p_cabin: [0.2, 0.68, -0.37, 0.93],
    warehouse: [0.55, 0.88, 0.3, 0.95], carousel: [0.5, 0.97, 0, 1], circus_tent: [0.66, 0.88, 0.3, 0.95], ferris_wheel: [0.45, 0.97, 0, 1],
    sm_building: [0.47, 0.86, -0.3, 0.95], school_building: [0.33, 0.93, -0.35, 0.94], school_bus: [0.3, 0.92, -0.4, 0.92] };
  /* door(n, x, y, w, h, f) → (k) => the point k px straight out of the door (k 0 = the door itself), as in syncDyn: a path ends …door(150), door(40) */
  const door = (n, x, y, w, h, f = 0) => { const [fx, fy, nx, ny] = DOORS[n] || [0.5, 1, 0, 1], s = f ? -1 : 1, dx = x + (fx - 0.5) * w * s, dy = y - (1 - fy) * h;
    return (k) => [Math.round(dx + nx * s * k), Math.round(dy + ny * k)]; };
  /* roadY(P, x): the y of a left → right road polyline at x (for placing things along a curved road; willy.md §13j) */
  const roadY = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; return ay + (by - ay) * (x - ax) / (bx - ax); } return P[P.length - 1][1]; };
  /* kerb(P, rh, x0, x1, set, seed): weeds along a road's edges and in its cracks → [[name, x, y, H, flip]] (the road left to nature) */
  const kerb = (P, rh, x0, x1, set, seed = 0) => { const out = []; for (let x = x0, i = 0; x < x1; i++) { const r = (k) => h1(seed + i * 7.31 + k * 1.37), sd = r(1) < 0.5 ? -1 : 1, mid = r(2) < 0.12;
      out.push([set[Math.floor(r(3) * set.length)], Math.round(x), Math.round(roadY(P, x) + (mid ? (r(4) - 0.5) * rh * 0.3 : sd * (rh * 0.4 + (r(4) - 0.3) * 30))), mid ? 34 + 14 * r(5) : 42 + 30 * r(5), r(6) < 0.5 ? 1 : 0]);
      x += 120 + 220 * r(7); } return out; };
  /* wavy(P, amp): a path never runs ruler-straight — long legs get a midpoint pushed sideways a little (deterministic) */
  const wavy = (P, amp = 60, seed = 0) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i], l = Math.hypot(bx - ax, by - ay);
      if (l > 320) { const n = Math.min(3, Math.floor(l / 320)); for (let j = 1; j <= n; j++) { const t = j / (n + 1), o = (h1(seed + i * 3.7 + j * 1.3) - 0.5) * 2 * amp;
        out.push([Math.round(ax + (bx - ax) * t - (by - ay) / l * o), Math.round(ay + (by - ay) * t + (bx - ax) / l * o)]); } }
      out.push(P[i]); } return out; };
  { const DEFS = root.LOC_DEFS || {}; for (const id in DEFS) { try { const d = typeof DEFS[id] === 'function' ? DEFS[id]({ h1, K, door, wavy, roadY, kerb }) : DEFS[id]; const V = LOCS[id] = mkLevel(Object.assign({ id }, d));
      if (V.PATHS) { V.pathsKey = 'static';   // raid buildings never change: the path mask is made once
        const near = (x, y, r) => V.PATHS.some((P) => P.some((q, i) => i && segDist({ a: P[i - 1], b: q }, x, y) < r));
        for (const e of V.DECOR) if (e[5]) for (let k = 0; k < 8 && near(e[1], e[2], 95); k++) e[2] += 40; } }   // litter steps off the paths, as on the farm
    catch (e) { if (typeof console !== 'undefined') console.error('location ' + id + ': ' + e.message); } } }
  let LV = FARM, EXTRA = [], GONE = null;   // GONE: the farm decor cleared away (S.clean)   // the level this step runs in, and solids that come from the save (built buildings)
  const MATS = ['plank', 'scrap', 'nail', 'cloth'];
  /* the backpack (willy.md §13p): each material fills slots in stacks; room = what one more pickup of k can still add */
  const bagCap = (S) => K.BAG.lv[Math.min(K.BAG.lv.length - 1, S.bagLv || 0)];   // this bag's slots and stack
  const bagSlots = (S) => { const st = bagCap(S).stack; return MATS.reduce((a, k) => a + Math.ceil((S.bag[k] || 0) / st), 0); };
  const bagRoom = (S, k) => { const C = bagCap(S), n = S.bag[k] || 0, part = n % C.stack; return (part ? C.stack - part : 0) + Math.max(0, C.slots - bagSlots(S)) * C.stack; };
  const bagList = (S) => { const st = bagCap(S).stack, out = []; for (const k of MATS) { let n = S.bag[k] || 0; while (n > 0) { const q = Math.min(st, n); out.push({ k, n: q }); n -= q; } } return out; };
  const bagNext = (S) => K.BAG.lv[(S.bagLv || 0) + 1] || null;   // the next bag, or null at the top
  const clampW = (o, m = 40) => { const W = LV.WORLD; o.x = Math.max(W.x0 + m, Math.min(W.x1 - m, o.x)); o.y = Math.max(W.y0 + 160, Math.min(W.y1 - 40, o.y)); };
  /* floors and stairs in Willy's home (willy.md §13q). The hero keeps ground-plane x, y; S.floor says which storey, S.lift how high
     (world px) the body is drawn. Upstairs the room's walls are closed, only that floor's furniture blocks, no firing; zombies cannot reach. */
  const homeGeo = (S) => S.loc === 'farm' ? BGEO.find((g) => g.home) : null;
  const FLOORQ = [null, null, [0.38, 0.95, 0.33, 0.95], [[0.35, 0.28], [1.1, 0.24], [0.88, 0.85], [0.12, 0.85]]];   // walkable part of an upper floor: a (B→L) and b (B→R) ranges, or a convex (a, b) outline (the attic's floor sits skewed in its art)
  const floorAt = (g, f, x, y) => { const ex = [g.L[0] - g.B[0], g.L[1] - g.B[1]], ey = [g.R[0] - g.B[0], g.R[1] - g.B[1]], dx = x - g.B[0], dy = y - g.B[1], det = ex[0] * ey[1] - ex[1] * ey[0];
    const a = (dx * ey[1] - dy * ey[0]) / det, b = (ex[0] * dy - ex[1] * dx) / det, q = FLOORQ[f] || [0.05, 0.95, 0.05, 0.95];
    if (Array.isArray(q[0])) { let sg = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length], c = Math.sign((n[0] - p[0]) * (b - p[1]) - (n[1] - p[1]) * (a - p[0])); if (c && sg && c !== sg) return false; sg = sg || c; } } else if (!(a >= q[0] && a <= q[1] && b >= q[2] && b <= q[3])) return false;
    for (const st of g.stairs) if (st.from + 1 === f) { const P = [a, b], i = st.ax === 'a' ? 0 : 1, j = 1 - i, lo = Math.min(st.f0[j], st.t0[j]), hi = Math.max(st.f0[j], st.t0[j]), up = st.t0[j] < st.f0[j];   // the stairwell: only its top end is open
      if (Math.abs(P[i] - st.f0[i]) < st.wd / 2 + 0.02 && P[j] > lo + (up ? 0.07 : -0.02) && P[j] < hi - (up ? -0.02 : 0.07)) return false; }
    return true; };
  const floorStep = (S, t) => { const g = homeGeo(S);
    if (!g) { S.floor = 1; S.lift = 0; S.climb = null; return; }
    if (S.climb) { const c = S.climb, u = Math.min(1, (t - c.t0) / c.dur), e = u * u * (3 - 2 * u); S.vx = (c.b[0] - c.a[0]) / c.dur; S.vy = (c.b[1] - c.a[1]) / c.dur - (c.l1 - c.l0) / c.dur;   /* the legs walk up the steps */
      S.x = c.a[0] + (c.b[0] - c.a[0]) * e; S.y = c.a[1] + (c.b[1] - c.a[1]) * e; S.lift = c.l0 + (c.l1 - c.l0) * e; S.faceX = c.b[0] >= c.a[0] ? 1 : -1;
      if (u >= 1) { S.floor = c.f1; S.lift = c.l1; S.climb = null; S.stairLock = c.lock; S.vx = S.vy = 0; } return; }
    const ox = S.x, oy = S.y, f = S.floor, ok0 = floorAt(g, f, ox, oy); S.x += S.vx * DT; if (ok0 && !floorAt(g, f, S.x, S.y)) { S.x = ox; S.vx = 0; } S.y += S.vy * DT; if (ok0 && !floorAt(g, f, S.x, S.y)) { S.y = oy; S.vy = 0; }
    for (const q of g.furnF[f] || []) if (q.r) { const cy = q.y - q.r * 0.5, dx = S.x - q.x, dy = S.y - cy, d = Math.hypot(dx, dy) || 1, m = q.r + K.R * 0.8; if (d < m) { S.x = q.x + dx / d * m; S.y = cy + dy / d * m; } }
    if (ok0 && !floorAt(g, f, S.x, S.y)) { S.x = ox; S.y = oy; } };   // off the floor (a landing spot at the edge): walk back on
  const stairCheck = (S, t) => { const g = homeGeo(S), f = S.floor || 1; if (!g || !g.stairs.length) { if (f > 1) { S.floor = 1; S.lift = 0; } return; }
    if (f === 1 && inBld(S.x, S.y) !== BGEO.indexOf(g)) return;
    const lk = S.stairLock; if (lk && Math.hypot(S.x - lk[0], S.y - lk[1]) > 75) S.stairLock = 0;   // the stair end we just came off waits till we step away
    for (const st of g.stairs) { const dir = [st.top[0] - st.foot[0], st.top[1] - st.foot[1]], dl = Math.hypot(dir[0], dir[1]), u = [dir[0] / dl, dir[1] / dl];
      if (st.from === f) { const d = Math.hypot(S.x - st.foot[0], S.y - st.foot[1]);
        if (d < 38 && !S.stairLock) { S.climb = { t0: t, dur: 1.1, a: [S.x, S.y], b: [st.top[0] + u[0] * 40, st.top[1] + u[1] * 40], l0: g.LF[f], l1: g.LF[f + 1], f1: f + 1, lock: st.top }; S.ev.push({ k: 'stairs', t, x: S.x, y: S.y }); return; } }
      if (st.from + 1 === f) { const d = Math.hypot(S.x - st.top[0], S.y - st.top[1]);
        if (d < 34 && !S.stairLock) { S.climb = { t0: t, dur: 1.0, a: [S.x, S.y], b: [st.foot[0] - u[0] * 45, st.foot[1] - u[1] * 45], l0: g.LF[f], l1: g.LF[f - 1], f1: f - 1, lock: st.foot }; S.ev.push({ k: 'stairs', t, x: S.x, y: S.y }); return; } } }
  };
  const collide = (o, r0, ally) => { let r = r0; for (const s of EXTRA.length ? LV.SOLIDS.concat(EXTRA) : LV.SOLIDS) { if (s.di != null && GONE && GONE[s.di] && LV === FARM) continue; if (ally && s.gate) continue; if (s.fl && s.fl !== (o.fl || 1)) continue;   // gates open for the hero and the dog; a house's floors (§13ya)
    if (s.poly) { const r = r0;
      const bb = s.bb || (s.bb = s.poly.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]));
      if (o.x < bb[0] - r || o.x > bb[2] + r || o.y < bb[1] - r || o.y > bb[3] + r) continue;   // far off: skip
      const ky = s.house ? 2 : 1, P = ky === 1 ? s.poly : (s.polyG || (s.polyG = s.poly.map(([x, y]) => [x, y * ky]))), n = P.length, oy = o.y * ky; let inside = true, best = null;   // convex polygon: push out to the nearest edge (+ r)
      // a house's walls and furniture: on the true ground (y × 2, the view squashes it), so a room is as roomy at any angle (§13ya)
      for (let i = 0; i < n; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % n], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
        const u = Math.max(0, Math.min(1, ((o.x - ax) * ex + (oy - ay) * ey) / L2)), qx = ax + ex * u, qy = ay + ey * u, d = Math.hypot(o.x - qx, oy - qy);
        if ((ex * (oy - ay) - ey * (o.x - ax)) > 0) inside = false;
        if (!best || d < best.d) best = { d, qx, qy, nx: -ey / Math.sqrt(L2), ny: ex / Math.sqrt(L2) }; }   // outward normal
      if (inside) { o.x = best.qx + best.nx * r; o.y = (best.qy + best.ny * r) / ky; }
      else if (best.d < r) { const k = r / (best.d || 1); o.x = best.qx + (o.x - best.qx) * k; o.y = (best.qy + (oy - best.qy) * k) / ky; }
      continue; }
    if (s.rect) { const ry = r * 0.7, l = s.x0 - r, rt = s.x1 + r, tp = s.y0 - ry, bt = s.y1 + ry;   // push out along the shallowest side
      if (o.x > l && o.x < rt && o.y > tp && o.y < bt) { const m = Math.min(o.x - l, rt - o.x, o.y - tp, bt - o.y);
        if (m === o.x - l) o.x = l; else if (m === rt - o.x) o.x = rt; else if (m === o.y - tp) o.y = tp; else o.y = bt; } continue; }
    const dx = o.x - s.x, dy = (o.y - s.y) * 1.4, d = Math.hypot(dx, dy), rr = s.r + r;
    if (d < rr && d > 0) { o.x = s.x + dx / d * rr; o.y = s.y + dy / d * rr / 1.4; } } };

  const mkZ = (z, i) => { const ty = z.t || 'shambler', T = ztT(ty); let zx = z.x, zy = z.y;
    for (const q of raidRects()) if (zx > q.x0 && zx < q.x1 && zy > q.y0 && zy < q.y1) zy = q.y1 + 30;   // a spawn point inside a raid building: out in front of it (willy.md §13aa)
    return { i, outer: z.outer || 0, x: zx, y: zy, hx: zx, hy: zy, kind: z.kind, zone: z.zone, t: ty, hp: T.hp * zmul().hp, m: T.wake ? 'under' : 'idle', t0: 0, kx: 0, ky: 0, face: 1, dist: 0, deadT: -1, hitT: -9 }; };
  /* the location's mini-boss (willy.md §13j 6d): stands by the gold stash; S.bossK[loc] once it is dead, and then never again */
  const mkBoss = (S, V) => { const B = V.BOSS; if (!B || !ztT(B.t).boss || (S.bossK || {})[V.id] || (S.z || []).some((z) => z.boss)) return null;
    return Object.assign(mkZ({ x: B.x, y: B.y, kind: 3, zone: -1, t: B.t }, (S.z || []).length), { boss: 1, m: 'idle', cd: {}, gcd: 0 }, { hp: ztT(B.t).hp * bzmul().hp, hp0: ztT(B.t).hp * bzmul().hp }); };
  const bzmul = () => (ZT && ZT.bmul ? ZT.bmul(LV.tier) : zmul());   // bosses: linear growth per tier
  const counts = (z) => !z.night && !z.boss && !z.minion && !z.evz && !z.outer;   // night zombies, the boss, its minions, a survivor's guards, the farm's outer fields: not in CLEARED
  const hidden = (z) => z.m === 'under';                                   // a crawler still under the ground: not a target, not solid
  // containers of a location (willy.md §13j): CONT = [[type, x, y, flip]]; state per container: hp, brokeT, srch (car search), rs (restocked)
  const CT = (type) => (LOOT && LOOT.C[type]) || { hp: 1, rolls: 0, r: 30, h: 80, t: {} };
  const mkCont = (V) => V.CONT.map(([type]) => ({ hp: CT(type).hp || 0, brokeT: -1, srch: 0, rs: 0, hitT: -9 }));
  function create(loc) {
    const V = LOCS[loc] || FARM, START = V.START; LV = V;
    return { loc: V.id, menu: null, blood: 'red', sound: 1, music: 1, intro: 0, introT: 0, introF: null, baseLv: 1, fT: 30, day: 1, garden: { n: 0, t: 0 }, water: K.SHELTER.water0, hun: {}, barrel: { n: 0, t: 0 }, work: {}, prod: {}, bag: { plank: 0, scrap: 0, nail: 0, cloth: 0 }, store: { plank: 0, scrap: 0, nail: 0, cloth: 0 }, built: {}, fence: [], clean: {}, xp: 0, lvl: 1, pts: 0, stats: {}, statsV: K.HERO.ver, clr: {}, qdone: {}, qseen: {}, qc: { stored: 0, cont: 0 }, toasts: [], blv: {}, hospMed: { n: 0, t: 0 }, fixJob: null, healJob: null, buildT: [], mapOpen: 0, travel: null, away: {}, ctx: null,
      t: 0, steps: 0, wt0: 0, x: START[0], y: START[1], vx: 0, vy: 0, faceX: 1, aim: 0, dist: 0,
      hp: K.HP, hurtT: -9, fireCD: 0, firing: 0, shotT: -9, ammo: K.GUN.mag, relT: 0, relDur: K.GUN.reload, cond: 1, batCond: 1, gear: { weapon: null, head: null, body: null, gloves: null, pants: null, shoes: null, amulet: null }, pocket: [], stash: [], cond0: 1, gsel: null, shots: 0, jamT: -9, batCD: 0, swingT: -9, swHit: 1, swAim: 0, swZ: -1, wpn: 'gun', hasSg: 0, sgItem: 1, sgAmmo: 0, shells: 0, sgCond: 1, sgGift: 0, makeT: 0, emptyT: -9, relW: 'gun', clearT: -1, npc: [], talk: [], lines: [], med: K.START_MED, band: K.START_BAND, bleed: 0, medLv: 0, wup: { gun: 0, sg: 0, bat: 0 }, food: K.START_FOOD,
      mob: K.MOB, buffT: -9, healT: -9, bank: 0, coins: 0, freeze: 0, kills: 0, downT: -9,
      ev: [], cam: [START[0] - VIEW.W / 2, START[1] - VIEW.H / 2], camV: [0, 0],
      z: V.ZS.map(mkZ),
      b: [], loot: [], lid: 0, gas: V.GAS.map(() => -1), splats: [], cont: mkCont(V), trip: 0, swC: -1, spit: [], clouds: [], thr: {}, thrSel: 'grenade', thrown: [], pools: [],
      dog: { x: START[0] - 90, y: START[1] + 40, vx: 0, vy: 0, m: 'follow', tgt: -1, face: 1, dist: 0, barkT: -9 },
      rules: {}, rule: null };
  }
  const spawn = (worldT) => Object.assign(create(), { wt0: worldT });
  const respawn = (S, worldT) => { const hl = S.horde && S.loc === 'farm' && S.clearT >= 0 ? hordeLost(S, S.t) : null; const n = Object.assign(spawn(worldT), { bank: 0, coins: (S.bank || 0) + Math.floor(S.coins * 0.5) });   // one purse: half the coins are lost (willy.md §13aa)
    if (S.clearT < 0) return n;
    /* died on a raid (willy.md §7, §13aa): half of the backpack spills where he fell and stays on that location for the next trip */
    if (S.loc !== 'farm' && LOCS[S.loc] && !LOCS[S.loc].home) { let j = 0; for (const k of MATS) { const q = Math.floor((S.bag[k] || 0) / 2); if (q <= 0) continue; S.bag[k] -= q;
      const a = j++ * 1.6 + 0.4; S.loot.push(landOut({ id: S.lid++, k, n: q, x: S.x, y: S.y - 20, x1: S.x + Math.cos(a) * 50, y1: S.y + Math.sin(a) * 30, t0: S.t, got: -1, by: 0 })); } }                                            // before the base opens: the farm raid starts over
    /* the base is open: wake by the barn with 1/4 HP (willy.md §13b); the base, the weapons and every location's state stay */
    for (const k of ['hasSg', 'sgItem', 'sgAmmo', 'shells', 'sgCond', 'sgGift', 'makeT', 'clearT', 'npc', 'talk', 'lines', 'store', 'bag', 'built', 'cond', 'batCond',
      'rules', 'plotPos', 'lay', 'rot', 'away', 'kills', 'med', 'band', 'medLv', 'wup', 'food', 'lid', 'trip', 'baseLv', 'garden', 'blv', 'hospMed', 'fixJob', 'buildT', 'zoneLv', 'fence', 'clean', 'xp', 'lvl', 'pts', 'stats', 'statsV', 'clr', 'qdone', 'qseen', 'qready', 'qc', 'fT', 'day', 'bagLv', 'gear', 'pocket', 'stash', 'cond0', 'ammo0', 'thr', 'thrSel', 'fog', 'blood', 'sound', 'music', 'intro', 'introT', 'introF', 'bossK', 'best', 'rescued', 'water', 'hun', 'barrel', 'grumble', 'work', 'prod', 'offEat', 'mitch', 'battery', 'radio', 'sos', 'lastCall', 'hordeN', 'hordeLast', 'daily', 'cnt', 'crates', 'parts', 'season', 'finale', 'tips', 'tipQ', 'trips', 'sortN']) if (S[k] !== undefined) n[k] = JSON.parse(JSON.stringify(S[k]));
    const farm = S.loc === 'farm' ? { z: S.z, loot: S.loot.filter((l) => l.got < 0), gas: S.gas, splats: S.splats, cont: S.cont } : S.away.farm;
    if (S.loc !== 'farm') n.away[S.loc] = { z: S.z.filter((z) => !z.night && !z.minion && !z.evz), loot: S.loot.filter((l) => l.got < 0), gas: S.gas, splats: S.splats, cont: S.cont };
    if (farm) Object.assign(n, JSON.parse(JSON.stringify(farm)));
    n.npc.forEach((q) => { q.x = q.tx; q.y = q.ty; }); n.talk = []; n.lines = [];
    /* the clock runs on (willy.md §13j playtest): everything carried over (broken containers, loot, splats, gas, jobs) is stamped with
       the old clock; restarting at t 0 put those stamps in the future (a broken box's dust puff with a negative age filled the screen) */
    Object.assign(n, { t: S.t, steps: S.steps, wt0: S.wt0, hp: maxHP(n) / 4, x: 730, y: 1000, cam: [730 - VIEW.W / 2, 1000 - VIEW.H / 2] }); n.dog.x = 640; n.dog.y = 1040; if (hl) n.ev.push(Object.assign(hl, { t: S.t + 1 })); return n; };
  const outOfPlay = (S) => S.hp <= 0 && S.t - S.downT > 2.2;
  const alive = (z) => z.deadT < 0;
  const showRule = (S, k, t, x, y) => { if (S.rules[k]) return; S.rules[k] = t; S.rule = { k, t, x, y }; S.ev.push({ k: 'rule', t, x, y, key: k }); };

  function nearestZ(S, x, y, R) { let best = null, bd = R; for (const z of S.z) { if (!alive(z) || hidden(z) || (z.fl || 1) !== (S.fl || 1)) continue; const d = Math.hypot(z.x - x, (z.y - y) * 1.15); if (d < bd && !wallBetween(S, x, y + 50, z.x, z.y)) { bd = d; best = z; } } return best; }
  /* worn guns reload slower, hit softer, spread wider and jam (willy.md §8a); they never break */
  const FA = (S) => S.wpn === 'sg' ? 'sg' : 'gun';                       // the firearm in hand (or the pistol with the bat out)
  const SFX = (S) => GEAR && S && S.gear ? GEAR.setFx(S.gear) : {};   // effects of worn sets (willy.md §13af)
  const buildK = (S) => SFX(S).buildK || 1;   // the Worker set: building, upgrades and repairs go faster
  const GK = (w, S) => { if (w === 'sg') return K.SG; const g = GEAR && S && S.gear ? GEAR.weapon(S.gear.weapon, K.GUN) : K.GUN, m = SFX(S).magK;   // the pistol, or the weapon item in the slot (willy.md §13w)
    return m && g.mag > 1 ? Object.assign({}, g, { mag: Math.round(g.mag * m) }) : g; };   // the Soldier set: a bigger magazine
  const condOf = (S, w) => w === 'sg' ? S.sgCond : S.cond;
  const relTime = (S, w) => GK(w, S).reload * (1 + 0.6 * (1 - condOf(S, w))) * (SFX(S).relK || 1);
  const canReload = (S, w) => w === 'sg' ? S.sgAmmo < K.SG.mag && S.shells > 0 : S.ammo < GK('gun', S).mag;
  const startReload = (S, t, w) => { S.relT = S.relDur = relTime(S, w); S.relW = w; S.ev.push({ k: 'reload', t, x: S.x, y: S.y - 80 }); };
  const INTRO = [[0, 'doc1'], [0, 'doc2'], [1, 'mec1'], [1, 'int_base'], [1, 'int_store', 'store'], [1, 'int_ws', 'workshop'], [0, 'int_hosp', 'hospital'], [0, 'int_garden', 'garden'], [1, 'int_free'], [1, 'sg?']], INTRO_GAP = 3.6;
  /* where to go next on the farm after clearing it (willy.md §13l): the arrow's target, or null */
  const goal = (S) => { if (S.loc !== 'farm' || S.clearT < 0 || !S.npc.length || S.travel || S.mapOpen) return null; const V = LOCS.farm;
    if (S.introF) { if (S.introF === 'store') return { x: V.STORE[0], y: V.STORE[1] - 40, k: 'store' }; const p = V.PLOTS.find((q) => q.id === S.introF); return p && S.built[p.id] ? { x: p.x, y: p.y, k: p.id } : null; }   // unbuilt: no spot to point at, the BUILD button glows
    if (S.intro != null && S.intro < INTRO.length) { const n = S.npc[0], m = S.npc[1] || n, x = (n.x + m.x) / 2, y = (n.y + m.y) / 2; return Math.hypot(S.x - x, (S.y - y) * 1.2) > 420 ? { x, y: y - 40, k: 'npc' } : null; }
    if (S.buildT && S.buildT.length) return null;
    if (V.PLOTS.some((p) => (p.lv || 1) <= S.baseLv && !S.built[p.id] && !Object.keys(p.cost).length)) return null;   // free buildings to put: the BUILD button points the way (willy.md §13ud)
    if (!S.trip) return { x: V.TRUCK[0], y: V.TRUCK[1] - 60, k: 'truck' };
    return null; };
  /* building levels (willy.md §13k): built = level 1; an upgrade takes K.UPG.time and obeys "one build at a time" */
  /* repair price and time grow with the wear: d = how many "whole weapons" are missing (willy.md §13k) */
  const repairOf = (S) => { const d = (1 - S.cond) + (S.hasSg ? 1 - S.sgCond : 0) + (1 - S.batCond), W2 = blvOf(S, 'workshop') >= 2, u = W2 ? K.WORK.fixUnit2 : K.WORK.fixUnit, cost = {};
    if (d > 0.005) { for (const k in u) { const n = Math.round(d * u[k]); if (n > 0) cost[k] = n; } cost.scrap = Math.max(1, cost.scrap || 0); }   // rounded; a scratch costs just 1 scrap
    return { d, cost, dur: d > 0.005 ? Math.max(2, Math.round(d * (W2 ? K.WORK.fixSec2 : K.WORK.fixSec))) : 0 }; };
  const blvOf = (S, id) => S.built[id] ? ((S.blv || {})[id] || 1) : 0;
  /* Mac's and Doc's windows (willy.md §13v): rows of actions; SHOP_ROWS gives each its rect, cost and whether it can be done now */
  const medHeal = (S) => (K.MED.heal + K.MED.perLv * (S.medLv || 0)) * (SFX(S).medK || 1), bandHeal = (S) => (K.BAND.heal + K.BAND.perLv * (S.medLv || 0)) * (SFX(S).medK || 1),   // Doc's upgrade: medkit +2.5, bandage +1 per level; the Medic set ×1.5 (willy.md §13ah)
    wK = (S, w) => 1 + K.SHOP.wUpK * ((S.wup || {})[w] || 0);
  const wUpCost = (lv) => ({ scrap: 3 + 3 * lv, nail: 2 + lv });
  const SHOP_PANEL = { x: VIEW.W / 2, y: VIEW.H / 2 + 20, w: 1180, h: 840 }, SHOP_CLOSE = { id: 'close', x: VIEW.W / 2, y: VIEW.H / 2 + 375, w: 360, h: 76 };
  const SHOP_ROWS = (S) => { const y0 = VIEW.H / 2 - 245, dy = 120, x = VIEW.W / 2, w = 1100, h = 106, row = (i, o) => Object.assign({ x, y: y0 + i * dy, w, h }, o);
    const btnR = (i, o) => Object.assign({ x: x + w / 2 - 130, y: y0 + i * dy, w: 220, h: 80 }, o);   // the action button at the row's right end
    const bupR = () => { const id = S.shop === 'mac' ? 'workshop' : 'hospital', p = LOCS.farm.PLOTS.find((q) => q.id === id), c = upCtx(S, p);   // the building's own upgrade (willy.md §13v)
      return btnR(4, { id: 'bup', bid: id, lv: c.lv, cost: c.up ? c.ucost : null, ok: !!c.uok, max: c.up ? 0 : 1, info: c.ubusy ? 'busy' : c.uother ? 'other' : null }); };
    if (S.shop === 'mac') { const W2 = blvOf(S, 'workshop') >= 2, sc = W2 ? K.WORK.shells2 : K.WORK.shells, sn = W2 ? K.WORK.shellsN2 : K.WORK.shellsN, R = repairOf(S);
      const rows = [btnR(0, { id: 'repair', cost: R.cost, ok: R.d > 0.005 && !S.fixJob && canPay(baseHave(S), R.cost), info: S.fixJob ? 'busy' : R.d > 0.005 ? Math.max(1, Math.round(R.dur / leadK(S) / buildK(S) / workK(S, 'mechanic'))) + ' s' : 'mint' }),
        btnR(1, { id: 'ammo', cost: sc, ok: canPay(baseHave(S), sc), n: sn }),
        btnR(2, { id: 'craft_sg', cost: K.SHOP.sg, ok: !S.hasSg && canPay(baseHave(S), K.SHOP.sg), owned: S.hasSg ? 1 : 0 })];
      ['gun', 'sg', 'bat'].forEach((wp, j) => { const lv = (S.wup || {})[wp] || 0, c = wUpCost(lv), max = lv >= K.SHOP.wMax, have = wp !== 'sg' || S.hasSg;
        rows.push({ id: 'up_' + wp, wp, x: x - 20 + j * 220, y: y0 + 3 * dy + 4, w: 206, h: 86, cost: c, lv, max: max ? 1 : 0, ok: have && !max && canPay(baseHave(S), c), have: have ? 1 : 0 }); });
      rows.push(bupR()); return rows; }
    const hp = S.ctx && S.ctx.k === 'hosp' ? S.ctx : null, miss = 1 - S.hp / maxHP(S), ml = S.medLv || 0;
    return [btnR(0, { id: 'heal', ok: (miss > 0.005 || S.bleed > S.t) && !S.healJob, info: S.healJob ? 'busy' : miss > 0.005 || S.bleed > S.t ? 'free' : 'full' }),
      btnR(1, { id: 'medup', cost: K.SHOP.medUp[ml] || null, ok: ml < K.SHOP.medUp.length && canPay(baseHave(S), K.SHOP.medUp[ml]), lv: ml, max: ml >= K.SHOP.medUp.length ? 1 : 0 }),
      btnR(2, { id: 'buy_band', coins: K.SHOP.band, ok: S.coins >= K.SHOP.band }), btnR(3, { id: 'buy_med', coins: K.SHOP.med, ok: S.coins >= K.SHOP.med }), bupR()]; };
  const shopDo = (S, b, t) => { const need = () => S.ev.push({ k: 'need', t, x: S.x, y: S.y - 160 });
    if (b.id === 'bup') { if (b.max || b.info === 'busy') return; const n = S.buildT.length; startUp(S, LOCS.farm.PLOTS.find((q) => q.id === b.bid), t); if (S.buildT.length > n) S.menu = null; return; }   // Mac / Doc start the building's upgrade
    if (!b.ok) { if (!(b.max || b.owned || b.info === 'busy' || b.info === 'mint' || b.info === 'full')) need(); return; }
    const ev = (k, o) => S.ev.push(Object.assign({ k, t, x: S.x, y: S.y - 160 }, o || {}));
    if (b.id === 'repair') { payBase(S, b.cost); S.fixJob = { t0: t, dur: repairOf(S).dur / leadK(S) / buildK(S) / workK(S, 'mechanic'), wid: S.gear && S.gear.weapon ? S.gear.weapon.id : 0 }; S.menu = null; ev('fixstart'); }   // Mac takes the weapons for a while   // remember which gun Mac took (willy.md §13aa)
    else if (b.id === 'ammo') { payBase(S, b.cost); S.shells += b.n; ev('gift', { n: b.n }); }
    else if (b.id === 'craft_sg') { payBase(S, b.cost); S.hasSg = 1; S.sgItem = 0; S.sgCond = 1; S.sgAmmo = 0; ev('crafted', { item: 'shotgun' }); }
    else if (b.id.startsWith('up_')) { payBase(S, b.cost); S.wup = S.wup || { gun: 0, sg: 0, bat: 0 }; S.wup[b.wp] = (S.wup[b.wp] || 0) + 1; ev('wupped', { item: b.wp, lv: S.wup[b.wp] }); }
    else if (b.id === 'heal') { const p = LOCS.farm.PLOTS.find((q) => q.id === 'hospital'), sec = blvOf(S, 'hospital') >= 2 ? K.UPG.healSec2 : K.UPG.healSec, miss = 1 - S.hp / maxHP(S);
      S.bleed = 0; S.healJob = { p: 0, dur: Math.max(1, miss * sec / leadK(S) / workK(S, 'doctor')), hp0: S.hp }; S.menu = null; S.ev.push({ k: 'healstart', t, x: S.x, y: S.y - 90 }); }
    else if (b.id === 'medup') { payBase(S, b.cost); S.medLv = (S.medLv || 0) + 1; ev('medupped', { lv: S.medLv }); }
    else if (b.id === 'buy_band') { S.coins -= b.coins; S.band = (S.band || 0) + 1; ev('bought', { item: 'bandage' }); }
    else if (b.id === 'buy_med') { S.coins -= b.coins; S.med++; ev('bought', { item: 'medkit' }); } };
  const upCtx = (S, p) => { const lv = blvOf(S, p.id), cost = upCost(p.id, lv), busy = S.buildT.some((b) => b.id === p.id), other = !busy && S.buildT.length > 0;
    return lv >= upCap(S) || !cost ? { up: 0, lv } : { up: 1, lv, ucost: cost, uok: canPay(baseHave(S), cost) && !busy && !other, ubusy: busy ? 1 : 0, uother: other ? 1 : 0 }; };
  const startUp = (S, p, t) => { const c = upCtx(S, p); if (!c.up || c.ubusy) return;
    if (!c.uok) { S.ev.push({ k: c.uother ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); return; }
    payBase(S, c.ucost); S.buildT.push({ id: p.id, t0: t, x: p.x, y: p.y, dur: K.UPG.time / buildK(S), up: c.lv + 1 }); S.ev.push({ k: 'build', t, x: p.x, y: p.y }); };
  const say = (S, t, who, key) => { S.lines = S.lines.filter((l) => l.who !== who); S.lines.push({ who, key, t }); S.ev.push({ k: 'say', t, who, key, x: S.x, y: S.y }); };
  function hurtZ(S, z, dmg, dx, dy, kb, t, crit) {
    if (!alive(z) || hidden(z)) return; if (z.meltT > t && THR) dmg *= 1 + THR.T.acid.melt;   // eaten by acid: takes more from everything (willy.md §13y)
    if (crit) { dmg *= 2; S.ev.push({ k: 'crit', t, x: z.x, y: z.y - 120 }); } z.hp -= dmg; z.hitT = t; const d = Math.hypot(dx, dy) || 1, kz = z.boss ? 0.15 : z.m === 'windup' && t - z.t0 >= 0.5 * ztT(z.t).windup ? 0.2 : 1; z.kx += dx / d * kb * kz; z.ky += dy / d * kb * kz;
    if (z.m === 'windup' && !z.boss && t - z.t0 < 0.5 * ztT(z.t).windup) { z.m = 'chase'; z.t0 = t; }   // a hit interrupts the swing only early on: past half-way it lands anyway (willy.md §13ac; not a boss's)
    if (z.boss && (z.m === 'idle' || (z.m === 'home' && Math.hypot(z.hx - z.x, z.hy - z.y) < ztT(z.t).leash * 0.8))) { z.m = 'chase';   // going home doesn't make it deaf (willy.md §13aa)
       z.t0 = t; z.gcd = t + 0.6; S.ev.push({ k: 'bossup', t, x: z.x, y: z.y - 160, i: z.i }); }   // shot from afar: it comes
    S.ev.push({ k: 'hit', t, x: z.x, y: z.y - 60, dx: dx / d, dy: dy / d });
    if (z.hp <= 0) { z.deadT = t; S.kills++; if (S.loc !== 'farm') { cnt(S, 'k_' + S.loc); if (z.night || nightF(S, t) > 0) cnt(S, 'k_night'); } gainXP(S, K.HERO.xpZ * (1 + 0.5 * (LV.tier || 0)), t); S.ev.push({ k: 'zdie', t, x: z.x, y: z.y, dx: dx / d, dy: dy / d, i: z.i });
      if (ztT(z.t).cloud) { (S.clouds = S.clouds || []).push({ x: z.x, y: z.y, t0: t, lt: -9 }); S.ev.push({ k: 'cloud', t, x: z.x, y: z.y }); }   // the fatty bursts
      S.splats.push([z.x + dx / d * 20, z.y, t, z.i]); if (S.splats.length > 80) S.splats.shift();
      if (z.boss) bossDown(S, z, t);
      if (!LV.home) { const c = clearedOf(S, S.loc); S.best = S.best || {}; if (c > (S.best[S.loc] || 0)) S.best[S.loc] = c; }   // the best clearing ever: map locks never close again (§13j 6e)
      if (z.minion) return;                                                 // a boss's crawlers drop nothing (no farming them)
      const n = 1 + (h1(z.i * 5.1) > 0.6 ? 1 : 0);
      const salt = S.loc === 'farm' ? 0 : S.loc.length * 7.3 + (S.trip || 0) * 3.17;   // raids: a returning zombie's drop changes with the trip (willy.md §13aa)
      /* materials (~50 %) and a medkit / food: LOOT.zombie (willy.md §13h numbers, location focus §13j) */
      const drops = LOOT ? LOOT.zombie(h1, z.i, salt, S.loc) : [];
      if (h1(z.i * 3.7 + salt + 0.5) < K.HERO.per.luckMat * stat(S, 'luck')) drops.push(MATS[Math.floor(h1(z.i * 5.9 + salt) * 4)]);   // Luck: a bonus material
      drops.forEach((k) => { const m = MATS.includes(k), a = h1(z.i + (m ? 7.7 : 4.4)) * 6.283;
        S.loot.push(landOut({ id: S.lid++, k, x: z.x, y: z.y, x1: z.x + Math.cos(a) * (m ? 64 : 60), y1: z.y + Math.sin(a) * (m ? 38 : 36), t0: t, got: -1, by: 0 })); });
      if (THR && THR.WEIGHTS[S.loc]) { const shooter = !!ztT(z.t).shoot;   // a throwable now and then; the guard's grenade (willy.md §13y)
        if (h1(z.i * 8.3 + salt + 0.27) < (shooter ? THR.SHOOTER : THR.ZOMBIE)) dropThr(S, z.x, z.y, t, shooter ? 'grenade' : THR.pick(S.loc, h1(z.i * 4.1 + salt + 0.61)), z.i * 2.3); }
      for (let j = 0; j < n; j++) { const a = h1(z.i + j * 9.3) * 6.283; S.loot.push(landOut({ id: S.lid++, k: 'coin', x: z.x, y: z.y, x1: z.x + Math.cos(a) * 70, y1: z.y + Math.sin(a) * 40, t0: t, got: -1, by: 0 })); }
      showRule(S, 'rule3', t, S.x, S.y + 200); }   // under the hero's feet, never across him
  }
  const roomFor = (S, l) => l.k === 'gear' ? (S.pocket || []).length < (GEAR ? GEAR.POCKET : 3) : l.k === 'thr' ? thrRoom(S, l.tk) > 0 : MATS.includes(l.k) ? bagRoom(S, l.k) > 0 : true;
  const take = (S, l) => { const n = l.n || 1; if (l.k === 'gear') { (S.pocket = S.pocket || []).push(l.item); return; }
    if (l.k === 'thr') { S.thr = S.thr || {}; S.thr[l.tk] = Math.min(THR.T[l.tk].max, (S.thr[l.tk] || 0) + 1); if (!(S.thr[S.thrSel] > 0)) S.thrSel = l.tk; return; } if (l.k === 'med') S.med += n; else if (l.k === 'food') { S.food += n; cnt(S, 'st_food', n); } else if (l.k === 'water') { S.water = (S.water || 0) + n; cnt(S, 'st_water', n); } else if (l.k === 'battery') { S.battery = 1; S.ev.push({ k: 'gotbattery', t: S.t, x: S.x, y: S.y - 200 }); } else if (l.k === 'shells') S.shells += n;
    else if (MATS.includes(l.k)) S.bag[l.k] += Math.min(n, bagRoom(S, l.k)); else { S.coins += n; if (h1(l.id * 1.37 + 0.3) < K.HERO.per.luck * stat(S, 'luck') * n) S.coins++; } };   // Luck: sometimes a coin more
  const CAR_BODY = [[0, -78, 80], [-88, -46, 56], [88, -46, 56]];   // extra circles behind the car's ground point (its body in 3/4 view)
  const carNear = (S, cx, cy, R) => Math.hypot(S.x - cx, (S.y - cy) * 1.2) < R || CAR_BODY.some(([dx, dy, r]) => Math.hypot(S.x - cx - dx, (S.y - cy - dy) * 1.2) < r + 80);
  /* the fog of war (willy.md §13z): raid maps open where the hero has been. A bit per 100 px cell, rows of 32-bit words */
  const FOG = { cell: 100, rx: 900, ry: 560 };
  const fogDims = (V) => { const W = V.WORLD; return { cols: Math.ceil((W.x1 - W.x0) / FOG.cell), rows: Math.ceil((W.y1 - W.y0) / FOG.cell) }; };
  const fogOn = (V) => !(V.home || V === FARM);
  function fogStep(S) { if (!fogOn(LV)) return; const W = LV.WORLD, c = Math.floor((S.x - W.x0) / FOG.cell), r = Math.floor((S.y - W.y0) / FOG.cell), key = c + ',' + r;
    S.fog = S.fog || {}; const { cols, rows } = fogDims(LV), wpr = Math.ceil(cols / 32); let F = S.fog[S.loc];
    if (!F || F.length !== wpr * rows) { F = S.fog[S.loc] = new Array(wpr * rows).fill(0); S.fogK = null; }
    if (S.fogK === S.loc + key) return; S.fogK = S.loc + key;
    const cr = Math.ceil(FOG.rx / FOG.cell), rr = Math.ceil(FOG.ry / FOG.cell);
    for (let j = Math.max(0, r - rr); j <= Math.min(rows - 1, r + rr); j++) for (let i = Math.max(0, c - cr); i <= Math.min(cols - 1, c + cr); i++) {
      const dx = (i + 0.5) * FOG.cell + W.x0 - S.x, dy = (j + 0.5) * FOG.cell + W.y0 - S.y; if ((dx / FOG.rx) ** 2 + (dy / FOG.ry) ** 2 > 1) continue;
      F[j * wpr + (i >> 5)] |= 1 << (i & 31); } }
  /* is the world point x, y explored on this location's map? */
  const fogSeen = (S, loc, x, y) => { const V = LOCS[loc]; if (!V || !fogOn(V)) return true; const F = (S.fog || {})[loc]; if (!F) return false;
    const W = V.WORLD, { cols } = fogDims(V), wpr = Math.ceil(cols / 32), i = Math.floor((x - W.x0) / FOG.cell), j = Math.floor((y - W.y0) / FOG.cell);
    if (i < 0 || j < 0 || i >= cols) return false; return !!(F[j * wpr + (i >> 5)] & (1 << (i & 31))); };
  /* throwables (willy.md §13y): one on the ground; room on the belt for one more of a kind */
  const thrRoom = (S, k) => THR && THR.T[k] ? THR.T[k].max - ((S.thr || {})[k] || 0) : 0;
  const dropThr = (S, x, y, t, k, seed) => { if (!k) return; const a = h1(seed * 1.7 + 0.43) * 6.283, d = 60 + 40 * h1(seed + 0.9);
    S.loot.push(landOut({ id: S.lid++, k: 'thr', tk: k, x, y: y - 20, x1: x + Math.cos(a) * d, y1: y + Math.sin(a) * d * 0.6, t0: t, got: -1, by: 0 })); };
  /* containers (willy.md §13j): hit by bullets / the bat until they break, cars are searched; the loot pops out in arcs */
  /* raid loot never lands inside a building or a prop (willy.md §13j плейтест): pushed out like the hero, kept on the map */
  const landOut = (l) => { if (LV === FARM) return l; const o = { x: l.x1, y: l.y1 }; collide(o, 18); collide(o, 18); const W = LV.WORLD;
    l.x1 = Math.max(W.x0 + 40, Math.min(W.x1 - 40, o.x)); l.y1 = Math.max(W.y0 + 40, Math.min(W.y1 - 40, o.y)); return l; };
  function breakCont(S, ci, t) {
    const c = S.cont[ci], [type, x, y] = LV.CONT[ci]; if (!c || c.brokeT >= 0) return; c.brokeT = t; c.srch = 0; gainXP(S, K.HERO.xpCont, t); if (S.qc) S.qc.cont++; cnt(S, 'cont');
    const items = LOOT ? LOOT.roll(type, { loc: S.loc, tier: LV.tier, i: ci, trip: S.trip, mul: (c.rs ? LOOT.K.RESTOCK_MUL : 1) * (nightF(S, t) >= 1 ? LOOT.K.NIGHT : 1) }) : [];   // night: ×1.5
    let p = 0; const R = CT(type).r;
    for (const { k, n } of items) { const pieces = k === 'shells' ? 1 : Math.min(n, LOOT.K.MAXPIECES);
      for (let j = 0; j < pieces; j++, p++) { const fu = CT(type).furn, a = fu ? Math.atan2(S.y - y, S.x - x) + (h1(ci * 3.3 + p * 1.7 + S.trip) - 0.5) * 1.6 : h1(ci * 3.3 + p * 1.7 + S.trip) * 6.283, d = R + 30 + 50 * h1(ci + p * 2.9);   // furniture: spills towards the hero, not through a wall
        S.loot.push(landOut({ id: S.lid++, k, n: k === 'shells' ? n : j === pieces - 1 ? n - j : 1, x, y: y - 20, x1: x + Math.cos(a) * d, y1: y + Math.sin(a) * d * 0.6, t0: t, got: -1, by: 0 })); } }
    if (type === 'car' && S.loc === 'suburb' && S.built && S.built.radio && !S.battery && !S.loot.some((l) => l.k === 'battery' && l.got < 0))   // Mitch's car battery (willy.md §14.4а)
      S.loot.push(landOut({ id: S.lid++, k: 'battery', n: 1, x, y: y - 20, x1: x + 120, y1: y + 60, t0: t, got: -1, by: 0, noDog: 1 }));
    if (GEAR && !CT(type).furn && h1(ci * 5.17 + S.trip * 2.3 + 0.91) < (GEAR.CHANCE[type] || 0)) dropGear(S, x, y, t, ci * 31.7 + S.trip * 7.9 + 3.3, 0);   // sometimes gear (willy.md §13w)
    if (THR && THR.WEIGHTS[S.loc] && h1(ci * 6.71 + S.trip * 3.7 + 0.29) < (THR.CHANCE[type] || 0))   // sometimes a throwable (willy.md §13y)
      for (let j = 0; j < (THR.COUNT[type] || 1); j++) dropThr(S, x, y, t, THR.pick(S.loc, h1(ci * 2.93 + S.trip * 1.3 + j * 5.1 + 0.17)), ci * 3.1 + j * 7.7 + S.trip);
    S.ev.push({ k: 'cbreak', t, x, y, type, n: p });
    if (CT(type).hp) noise(S, x, y, NOISE && NOISE.cont, t);   // smashing is loud, a car search is quiet
  }
  function hitCont(S, ci, dmg, t) { const c = S.cont[ci]; if (!c || c.brokeT >= 0 || !CT(LV.CONT[ci][0]).hp) return;
    c.hp -= dmg; c.hitT = t; S.ev.push({ k: 'chit', t, x: LV.CONT[ci][1], y: LV.CONT[ci][2] - CT(LV.CONT[ci][0]).h * 0.5 }); if (c.hp <= 0) breakCont(S, ci, t); }
  // the nearest intact breakable container (not a car) within R of x, y
  function nearestC(S, x, y, R) { let best = -1, bd = R; LV.CONT.forEach(([type, cx, cy], i) => { const c = S.cont[i];
    if (!c || c.brokeT >= 0 || !CT(type).hp) return; const d = Math.hypot(cx - x, (cy - y) * 1.15) - CT(type).r; if (d < bd) { bd = d; best = i; } }); return best; }
  function explode(S, gi, t) {
    if (S.gas[gi] >= 0) return; S.gas[gi] = t; const [gx, gy] = LV.GAS[gi];
    S.ev.push({ k: 'boom', t, x: gx, y: gy }); S.freeze = Math.max(S.freeze, 0.06); noise(S, gx, gy, NOISE && NOISE.boom, t);
    const clear = (x, y) => !wallBetween(S, gx, gy, x, y, 1);   // a wall shields from the blast (willy.md §13ac)
    for (const z of S.z) { const d = Math.hypot(z.x - gx, z.y - gy); if (d < K.GAS.r && (z.fl || 1) === 1 && clear(z.x, z.y)) hurtZ(S, z, K.GAS.dmg, z.x - gx, z.y - gy, K.GAS.kb * (1 - d / K.GAS.r), t); }
    LV.GAS.forEach(([x, y], j) => { if (j !== gi && S.gas[j] < 0 && Math.hypot(x - gx, y - gy) < K.GAS.r) S.ev.push({ k: 'chain', t: t + 0.18, j }); });
    if (Math.hypot(S.x - gx, S.y - gy) < K.GAS.r * 0.6 && (S.fl || 1) === 1 && clear(S.x, S.y)) hurtHero(S, 10 * (SFX(S).blastK || 1), t, gx, gy);   // the Firefighter set halves blasts
  }
  /* a grenade / dynamite goes off (willy.md §13y): zombies, containers, gas cans and the hero (if too close) in the circle */
  function blastThr(S, k, x, y, t, down, fl) { const TT = THR.T[k], R = TT.r; fl = fl || 1; const clear = (px, py, f) => (f || 1) === fl && !wallBetween(S, x, y, px, py, fl);   // walls and floors shield (willy.md §13ac)
    S.ev.push({ k: 'tboom', t, x, y, tk: k, r: R }); S.freeze = Math.max(S.freeze, k === 'dynamite' ? 0.1 : 0.06); noise(S, x, y, NOISE && NOISE[TT.noise] * TT.nk, t);
    for (const z of S.z) { if (!alive(z) || hidden(z)) continue; const d = Math.hypot(z.x - x, (z.y - y) * 1.15), f = THR.falloff(d, R); if (f > 0 && clear(z.x, z.y, z.fl)) hurtZ(S, z, TT.dmg * f * (SFX(S).throwK || 1), z.x - x, z.y - y, TT.kb * f, t, 0); }
    LV.CONT.forEach(([ty, cx, cy, , o], ci) => { if (CT(ty).hp && Math.hypot(cx - x, (cy - y) * 1.15) < R && clear(cx, cy - 8, o && o.fl)) hitCont(S, ci, TT.cont, t); });
    LV.GAS.forEach(([gx, gy], g) => { if (S.gas[g] < 0 && Math.hypot(gx - x, gy - y) < R && clear(gx, gy, 1)) S.ev.push({ k: 'chain', t: t + 0.12, j: g }); });
    if (!down && Math.hypot(S.x - x, (S.y - y) * 1.15) < R * 0.5 && clear(S.x, S.y, S.fl)) hurtHero(S, TT.self * (SFX(S).blastK || 1), t, x, y); }
  const accK = (S, j) => 1 + K.HERO.per.accuracy * stat(S, 'accuracy');
  const critOf = (S, j) => h1(S.shots * 7.3 + j * 1.9 + S.steps * 0.013) < K.HERO.per.headshot * stat(S, 'headshot') ? 1 : 0;
  function hurtHero(S, dmg, t, fx, fy, cut) {
    if (S.hp <= 0 || t - S.hurtT < K.IFRAME || (S.floor || 1) > 1 || S.climb) return;   // upstairs at home: out of reach
    if (h1(t * 13.1 + S.steps * 0.37) < K.HERO.per.evasion * stat(S, 'evasion')) { S.hurtT = t; if (SFX(S).dodgeRun) S.dodgeT = t + 2; S.ev.push({ k: 'miss', t, x: S.x, y: S.y - 140 }); return; }   // Evasion; the Runner set: a burst of speed after it
    dmg *= 1 - K.HERO.per.tough * stat(S, 'toughness');   // Toughness
    S.hp = Math.max(0, S.hp - dmg); S.hurtT = t;
    if (cut && S.hp > 0 && h1(t * 5.3 + S.steps * 0.71) < K.BLEED.chance) { if (!(S.bleed > t)) S.ev.push({ k: 'bleed', t, x: S.x, y: S.y - 150 }); S.bleed = t + K.BLEED.dur; }   // a zombie's blow can open a wound
    const dx = S.x - fx, dy = S.y - fy, d = Math.hypot(dx, dy) || 1; S.vx += dx / d * 260; S.vy += dy / d * 260;
    S.ev.push({ k: 'hurt', t, x: S.x, y: S.y - 60, dmg }); if (S.hp <= 0) { S.downT = t; S.ev.push({ k: 'down', t, x: S.x, y: S.y }); }
  }
  // FIRE: a key, or any held finger on the FIRE button (multitouch: inp.touches), but not one on a small button
  const onFire = (x, y) => Math.hypot(x - FIRE_BTN.x, y - FIRE_BTN.y) < FIRE_BTN.hit && !inSmall(x, y);
  const firePressed = (inp) => !!(inp.fire || inp.jump || inp.act ||
    (inp.touches ? inp.touches.some(([x, y]) => onFire(x, y)) : (inp.press && onFire(inp.px ?? -1e4, inp.py ?? -1e4))));

  // map cards (screen space) and the travel between locations: truck → map → loading screen → the other location (willy.md §13d, §13h)
  /* one row of cards: the farm, then the raid locations in LOOT.ORDER (willy.md §13j), then any other location file */
  const mapIds = () => { const ord = (LOOT && LOOT.ORDER) || [], ids = Object.keys(LOCS).filter((id) => id !== 'farm');
    return ['farm', ...ids.sort((a, b) => ((ord.indexOf(a) + 1) || 99) - ((ord.indexOf(b) + 1) || 99))]; };
  /* the painted county map (willy.md §13j, step 5a): when every location has a pin in RAID.PINS, the map screen is the picture
     fitted to the screen with a pin per location; otherwise the old row of cards */
  const RAID = root.RAID || (typeof require === 'function' ? (() => { try { return require('./raid.js'); } catch (e) { return null; } })() : null);
  const pinMode = !!(RAID && mapIds().every((id) => RAID.PINS[id]));
  // time passes in a raid (willy.md §13j 6b): day → dusk → night; NIGHT numbers in live/raid.js
  const NIGHT = (RAID && RAID.NIGHT) || null;
  /* noise draws zombies (willy.md §13j 6c): an idle zombie inside the circle walks over to check; raids only, the farm is as in main */
  const NOISE = (RAID && RAID.NOISE) || null;
  function noise(S, x, y, r, t) { if (!NOISE || !r || (LOCS[S.loc] || {}).home) return; S.ev.push({ k: 'noise', t, x, y, r });
    for (const z of S.z) { if (!alive(z) || z.boss || (z.m !== 'idle' && z.m !== 'inv') || Math.hypot(z.x - x, (z.y - y) * 1.15) > r) continue;
      if (z.m === 'idle') S.ev.push({ k: 'heard', t, x: z.x, y: z.y - 120, i: z.i });
      Object.assign(z, { m: 'inv', t0: t, nx: x, ny: y, lt: 0 }); } }

  /* ---- mini-bosses (willy.md §13j 6d): guard the stash, chase, pick an attack by distance and cooldown, telegraph it on the ground ---- */
  const BOSSR = (RAID && RAID.BOSS) || { xp: 150, rolls: 2, coins: 4 };
  const inStrip = (S, z, a, len, w) => { const rx = S.x - z.x, ry = S.y - z.y, al = rx * Math.cos(a) + ry * Math.sin(a), pp = Math.abs(-rx * Math.sin(a) + ry * Math.cos(a));
    return al > -30 && al < len + 30 && pp < w / 2 + 30; };
  const circleAt = (z, A) => [z.x + Math.cos(z.atk.a) * A.off, z.y + Math.sin(z.atk.a) * A.off / 1.15];   // where a circle attack lands
  function bossStep(S, z, T, t, d, dx, dy, down, NSP) {
    let vx = 0, vy = 0; const u = d || 1, hd = Math.hypot(z.hx - z.x, z.hy - z.y), A = z.atk ? T.atk[z.atk.j] : null, ZM = bzmul(); z.cd = z.cd || {};
    const notice = () => { z.m = 'chase'; z.t0 = t; z.gcd = Math.max(z.gcd || 0, t + 0.8); S.ev.push({ k: 'bossup', t, x: z.x, y: z.y - 160, i: z.i }); };
    if (z.m === 'idle') { const w = t * 0.5 + z.i; vx = Math.cos(w) * 10; if (!down && d < T.aggro) notice(); }
    else if (z.m === 'home') { if (z.hp0 && !z.horde) z.hp = Math.min(z.hp0, z.hp + z.hp0 * 0.04 * DT);   // back by its stash it licks its wounds: no free kiting past the leash (willy.md §13aa)
      if (hd > 30) { vx = (z.hx - z.x) / hd * T.speed; vy = (z.hy - z.y) / hd * T.speed; z.face = Math.sign(vx) || z.face; } else z.m = 'idle';
      if (!down && d < T.aggro && hd < T.leash * 0.8) notice(); }
    else if (z.m === 'chase') {
      if (down || d > T.aggro * 2 || hd > T.leash) { z.m = 'home'; z.atk = null; }   // lost the hero or too far from the stash: back home (the HP stays)
      else { if (t >= (z.gcd || 0)) { const mins = S.z.filter((q) => q.minion && alive(q)).length;
          for (let j = 0; j < T.atk.length; j++) { const B = T.atk[j]; if ((z.cd[j] || 0) > t || d < B.min || d > B.max || (B.k === 'call' && mins + B.n > B.cap)) continue;
            z.m = 'windup'; z.t0 = t; z.atk = { j, a: Math.atan2(dy, dx), x: S.x, y: S.y, hit: 0 };
            if (B.k === 'call') { const a0 = h1(t * 3.7 + z.i) * 6.283, W = LV.WORLD; z.atk.pts = [];
              for (let k = 0; k < B.n; k++) { const a = a0 + k * 6.283 / B.n; z.atk.pts.push([Math.max(W.x0 + 60, Math.min(W.x1 - 60, S.x + Math.cos(a) * B.r)), Math.max(W.y0 + 200, Math.min(W.y1 - 40, S.y + Math.sin(a) * B.r / 1.15))]); } }
            S.ev.push({ k: 'bwind', t, x: z.x, y: z.y - 150, i: z.i, a: B.k }); break; } }
        if (z.m === 'chase' && d > T.reach * 0.9) { const sp = T.speed * NSP, [wx, wy] = via(S, z.x, z.y, S.x, S.y), wd = Math.hypot(wx - z.x, wy - z.y) || 1; vx = (wx - z.x) / wd * sp; vy = (wy - z.y) / wd * sp; } } }   // round buildings
    else if (z.m === 'windup') {
      if (A.k !== 'lob' && A.k !== 'call' && t - z.t0 < A.windup * 0.4) z.atk.a = Math.atan2(dy, dx);   // aims during the first 40 %, then it is locked: dodge
      if (t - z.t0 >= A.windup) { z.m = 'strike'; z.t0 = t; z.cd[z.atk.j] = t + A.cd; const a = z.atk.a, dmg = A.dmg * ZM.dmg;
        if (A.k === 'swipe' && inStrip(S, z, a, A.len, A.w)) hurtHero(S, dmg, t, z.x, z.y, 1);
        if (A.k === 'circle') { const [cx, cy] = circleAt(z, A); if (Math.hypot(S.x - cx, (S.y - cy) * 1.15) < A.r + 20) hurtHero(S, dmg, t, cx, cy, 1); }
        if (A.k === 'lob') (S.lobs = S.lobs || []).push({ x0: z.x, y0: z.y, x1: z.atk.x, y1: z.atk.y, t0: t, dur: A.fly, r: A.r, dmg, i: z.i });
        if (A.k === 'shot') for (let k = 0; k < A.n; k++) { const an = a + (A.n > 1 ? (k / (A.n - 1) - 0.5) * 2 * A.spread : 0);
          (S.spit = S.spit || []).push({ x: z.x + Math.cos(an) * 40, y: z.y + Math.sin(an) * 40, vx: Math.cos(an) * A.speed, vy: Math.sin(an) * A.speed, d: 0, r: A.r, rg: A.range, dmg, t0: t, kind: A.kind, fl: z.fl || 1 }); }
        if (A.k === 'call') for (const [x, y] of z.atk.pts) { const m = Object.assign(mkZ({ x, y, kind: Math.floor(h1(x * 0.37 + t) * 5), zone: -1, t: 'crawler' }, S.z.length), { minion: 1, m: 'rise', t0: t });
          S.z.push(m); S.ev.push({ k: 'rise', t, x, y, i: m.i }); }
        const [cx, cy] = A.k === 'circle' ? circleAt(z, A) : [z.x, z.y];
        S.ev.push({ k: 'bstrike', t, x: z.x, y: z.y, a, at: A.k, i: z.i, len: A.len || 0, w: A.w || 0, r: A.r || 0, cx, cy }); } }
    else if (z.m === 'strike') { const dur = A && A.k === 'charge' ? A.len / A.speed : T.strike;
      if (A && A.k === 'charge') { if (t - z.t0 > 0.12 && (z.mv || 0) < A.speed * 0.3) z.t0 = t - dur;   // ran into something: the charge ends
        else { vx = Math.cos(z.atk.a) * A.speed; vy = Math.sin(z.atk.a) * A.speed;
          if (!z.atk.hit && Math.hypot(S.x - z.x, S.y - z.y) < A.w / 2 + 25) {   // as wide as the strip it drew
            z.atk.hit = 1; hurtHero(S, A.dmg * ZM.dmg, t, z.x, z.y, 1); } } }
      if (t - z.t0 >= dur) { z.m = 'recover'; z.t0 = t; z.rec = A && A.stuck ? A.stuck : 0; } }
    else if (z.m === 'recover') { if (t - z.t0 > (z.rec || T.recover)) { z.m = 'chase'; z.t0 = t; z.atk = null; z.gcd = t + 0.35; } }
    else z.m = 'chase';
    if (z.m === 'chase' || z.m === 'windup' || z.m === 'idle') z.face = (z.m === 'windup' ? Math.sign(Math.cos(z.atk.a)) : Math.sign(dx)) || z.face;
    return [vx, vy];
  }
  /* ---- the "rescue a survivor" event (willy.md §13j step 7) ---- */
  const RES = (RAID && RAID.RESCUE) || null;
  function startRescue(S, V) {
    const B = V.BOSS, zs = V.ZONES.filter(([x, y]) => Math.hypot(x - V.START[0], y - V.START[1]) > 900 && (!B || Math.hypot(x - B.x, y - B.y) > 700));
    if (!zs.length) return; const [x, y] = zs[Math.floor(h1(S.trip * 3.7 + V.id.length * 1.3 + 0.21) * zs.length) % zs.length];
    const have = new Set((S.rescued || []).map((q) => q.role)), order = RES.roles.slice().sort((a, b) => h1(a.length * 1.7 + S.trip) - h1(b.length * 1.7 + S.trip));
    const role = V.id === 'gas' && !have.has('seller') ? 'seller' : order.find((r) => !have.has(r)) || order[0];   // the seller first at the gas station (§9a)
    const n = RES.guards + (V.tier || 1), W = V.WORLD;
    for (let k = 0; k < n; k++) { const a = k * 6.283 / n + h1(S.trip + k) * 0.5; let ty = ZT ? ZT.pickType(V.MIX, h1(S.trip * 1.9 + k * 4.1)) : 'shambler'; if (ty === 'crawler') ty = 'shambler';
      const z = Object.assign(mkZ({ x: Math.max(W.x0 + 60, Math.min(W.x1 - 60, x + Math.cos(a) * RES.ring)), y: Math.max(W.y0 + 200, Math.min(W.y1 - 40, y + Math.sin(a) * RES.ring / 1.15)), kind: k % 5, zone: -1, t: ty }, S.z.length), { evz: 1 });
      collide(z, ztT(ty).r); S.z.push(z); }
    S.resc = { loc: V.id, trip: S.trip, role, x, y, st: 'wait', t0: S.t, callT: -9, face: 1, dist: 0, mv: 0 };
    S.ev.push({ k: 'helpcall', t: S.t + 0.4, x, y, role }); }
  function rescueStep(S, t, down) { const RS = S.resc; if (!RS || RS.loc !== S.loc) return;
    const dh = Math.hypot(S.x - RS.x, (S.y - RS.y) * 1.15);
    if (RS.st === 'wait') { RS.face = Math.sign(S.x - RS.x) || RS.face;
      if (!down && dh < RES.call && t - RS.callT > 3.5) { RS.callT = t; S.ev.push({ k: 'help', t, x: RS.x, y: RS.y, role: RS.role }); }
      const near = S.z.some((z) => alive(z) && !hidden(z) && Math.hypot(z.x - RS.x, (z.y - RS.y) * 1.15) < RES.clear);
      if (!down && !near && dh < RES.join) { RS.st = 'follow'; S.ev.push({ k: 'joined', t, x: RS.x, y: RS.y, role: RS.role }); dropGear(S, RS.x, RS.y, t, S.trip * 13.7 + RS.x * 0.01, 1); } }   // a thank-you: Uncommon or better
    else if (RS.st === 'follow' && !down) { const [tx, ty] = via(S, RS.x, RS.y, S.x - (S.faceX || 1) * 110, S.y + 30), dx = tx - RS.x, dy = ty - RS.y, d = Math.hypot(dx, dy);   // round buildings   // follows like the dog
      const run = K.RUN * (1 + K.HERO.per.agility * stat(S, 'agility')) * (t < S.buffT ? K.FOOD.run : 1) * 1.1;   // as fast as the hero, a bit more: never left behind (willy.md §13aa)
      if (d > 40) { const sp = Math.min(run, d * 3); RS.x += dx / d * sp * DT; RS.y += dy / d * sp * DT; RS.dist += sp * DT; RS.face = Math.sign(dx) || RS.face; RS.mv = 1; } else RS.mv = 0;
      collide(RS, 22, true); clampW(RS); } }
  // leaving a location: a survivor following close by comes along (rescued); one still waiting is lost
  function rescueLeave(S) { const RS = S.resc; S.resc = null; if (!RS || RS.loc !== S.loc || RS.st !== 'follow') return;   // one following the hero comes along, however far behind (willy.md §13aa)
    (S.rescued = S.rescued || []).push({ id: S.rescued.reduce((m, r) => Math.max(m, r.id + 1), 0), role: RS.role, nm: S.rescued.filter((r) => r.role === RS.role).length % 3, loc: RS.loc, trip: RS.trip }); gainXP(S, RES.xp, S.t);
    cnt(S, 'resc'); S.ev.push({ k: 'rescued', t: S.t + 0.3, x: S.x, y: S.y, role: RS.role }); if (S.sos && S.sos.loc === RS.loc) S.sos = null; }
  function bossDown(S, z, t) { if (!z.horde) (S.bossK = S.bossK || {})[S.loc] = 1;
    if (!z.horde && RAID6().includes(S.loc) && !(S.parts || {})[S.loc]) { (S.parts = S.parts || {})[S.loc] = 1; S.ev.push({ k: 'part', t: t + 1.6, x: z.x, y: z.y - 200, loc: S.loc }); tip(S, 'part'); }   // a radio part (willy.md §14.5а)
    gainXP(S, BOSSR.xp, t); z.atk = null; dropGear(S, z.x, z.y, t, (LV.tier || 1) * 97.3 + S.trip * 3.1, 2, GEAR && GEAR.BOSS_SET[z.t]);   // a boss always drops Rare or better
    S.ev.push({ k: 'bossdown', t, x: z.x, y: z.y - 160, ty: z.t });
    if (THR && THR.WEIGHTS[S.loc]) for (let j = 0; j < THR.BOSS; j++) dropThr(S, z.x, z.y, t, THR.pick(S.loc, h1(z.i * 3.9 + j * 2.71 + S.trip * 0.7)), z.i + j * 5.3);   // and two throwables (willy.md §13y)
    const items = LOOT ? [].concat(...Array.from({ length: BOSSR.rolls }, (_, r) => LOOT.roll('stash', { loc: S.loc, tier: LV.tier, i: 900 + r, trip: S.trip, mul: 1, full: 1 }))) : [];
    items.push({ k: 'coin', n: BOSSR.coins * Math.max(1, LV.tier || 1) }); let p = 0;
    for (const { k, n } of items) { const pieces = k === 'shells' ? 1 : Math.min(n, LOOT ? LOOT.K.MAXPIECES : 8);
      for (let j = 0; j < pieces; j++, p++) { const a = h1(z.i * 1.3 + p * 1.7) * 6.283, dd = 70 + 80 * h1(z.i + p * 2.9);
        S.loot.push(landOut({ id: S.lid++, k, n: k === 'shells' ? n : j === pieces - 1 ? n - j : 1, x: z.x, y: z.y - 20, x1: z.x + Math.cos(a) * dd, y1: z.y + Math.sin(a) * dd * 0.6, t0: t, got: -1, by: 0 })); } } }
  const raidT = (S, t) => (S.rt0 === null || S.rt0 === undefined || (LOCS[S.loc] || {}).home ? null : (t ?? S.t) - S.rt0);
  /* the clock on the HUD (willy.md §13r): a raid's day runs 08:00 → 18:00, its dusk 18:00 → 21:00, then night at the dusk's pace till 05:00;
     the farm is Home and paused between raids (§9b), so it shows the morning a trip starts from */
  /* the farm's own day (willy.md §9b, §13s): S.fT counts seconds spent at Home (paused in raids); one day = FDAY.len s.
     Only the light changes for now: the night waves (§13e) are the friend's part and will hang on farmNightF / the 'fnight' event */
  const FDAY = { day: 360, dusk: 60, night: 150, dawn: 30, len: 600 };
  const farmClock = (S) => { const u = ((S.fT || 0) % FDAY.len + FDAY.len) % FDAY.len, D = FDAY;
    if (u < D.day) return 7 * 60 + u / D.day * 720; if (u < D.day + D.dusk) return 19 * 60 + (u - D.day) / D.dusk * 120;
    if (u < D.day + D.dusk + D.night) return (21 * 60 + (u - D.day - D.dusk) / D.night * 480) % 1440; return 5 * 60 + (u - D.len + D.dawn) / D.dawn * 120; };
  const farmNightF = (S) => { if (S.loc !== 'farm') return 0; const u = ((S.fT || 0) % FDAY.len + FDAY.len) % FDAY.len, D = FDAY;
    return u < D.day ? 0 : u < D.day + D.dusk ? (u - D.day) / D.dusk : u < D.len - D.dawn ? 1 : (D.len - u) / D.dawn; };
  const farmPhase = (S) => { const u = ((S.fT || 0) % FDAY.len + FDAY.len) % FDAY.len; return u < FDAY.day ? 'day' : u < FDAY.day + FDAY.dusk ? 'dusk' : u < FDAY.len - FDAY.dawn ? 'night' : 'dawn'; };
  const dayClock = (S, t) => { const r = raidT(S, t); if (S.loc === 'farm' || (LOCS[S.loc] || {}).home) return farmClock(S); if (r === null || !NIGHT) return 8 * 60;
    if (r <= NIGHT.day) return 8 * 60 + r / NIGHT.day * 600; const n = (r - NIGHT.day) / NIGHT.dusk * 180; return (18 * 60 + Math.min(n, 660)) % 1440; };
  const nightF = (S, t) => { const r = raidT(S, t); return r === null || !NIGHT ? 0 : Math.max(0, Math.min(1, (r - NIGHT.day) / NIGHT.dusk)); };
  const MAP_RECT = (() => { const AR = (RAID && RAID.MAP_AR) || 16 / 9, mw = Math.min(VIEW.W, VIEW.H * AR), mh = mw / AR; return { x: (VIEW.W - mw) / 2, y: (VIEW.H - mh) / 2, w: mw, h: mh }; })();
  const mapCards = () => { const ids = mapIds(), n = ids.length;
    if (pinMode) return ids.map((id) => { const P = RAID.PINS[id]; return { id, name: LOCS[id].name, pin: 1, label: P.label || 'down',
      x: MAP_RECT.x + P.u * MAP_RECT.w, y: MAP_RECT.y + P.v * MAP_RECT.h, w: 300, h: 120, r: 46, hit: 95 }; });
    const cw = Math.min(380, (VIEW.W - 220 - 24 * (n - 1)) / Math.max(1, n)), ch = Math.min(400, cw * 1.25), gap = cw + 24;
    return ids.map((id, i) => ({ id, name: LOCS[id].name, x: VIEW.W / 2 + (i - (n - 1) / 2) * gap, y: VIEW.H / 2 + 40, w: cw, h: ch, r: cw / 2, hit: cw / 2 + 10 })); };
  const MAP_CLOSE = pinMode ? { x: MAP_RECT.x + MAP_RECT.w - 80, y: MAP_RECT.y + 80, r: 56, hit: 80 } : { x: VIEW.W / 2, y: VIEW.H - 120, r: 70, hit: 90 };
  // the pre-raid briefing (step 5b): a panel over the map with GO and BACK
  const BRIEF = { panel: { x: VIEW.W / 2, y: VIEW.H / 2, w: 1060, h: 760 }, go: { x: VIEW.W / 2 + 200, y: VIEW.H / 2 + 290, w: 340, h: 116 }, back: { x: VIEW.W / 2 - 200, y: VIEW.H / 2 + 290, w: 340, h: 116 } };
  // pause menu, big map, new game (willy.md §4, §13c): the world is frozen while a menu is open
  const PAUSE_BTN = { x: VIEW.W - 110 - 360 - 62, y: 70, r: 44, hit: 66 };
  // hero levels (willy.md §13m): tap the LV badge → the HERO menu, one row per stat with a [+]
  const LV_BTN = { x: 166, y: 76, r: 56, hit: 70 };
  const STATS = ['health', 'regen', 'agility', 'accuracy', 'headshot', 'luck', 'toughness', 'evasion', 'leadership'];
  const HERO_VIEW = { y0: 256, y1: VIEW.H - 150 }, HERO_STEP = 92;   // the scrolling window of the HERO list
  const heroMaxScroll = () => Math.max(0, STATS.length * HERO_STEP - (HERO_VIEW.y1 - HERO_VIEW.y0));
  const HERO_ROWS = (S) => STATS.map((id, i) => ({ id, x: VIEW.W / 2 + 330, y: HERO_VIEW.y0 + 46 + i * HERO_STEP - ((S && S.heroScroll) || 0), w: 92, h: 80 }))
    .map((b) => Object.assign(b, { vis: b.y - 40 >= HERO_VIEW.y0 - 1 && b.y + 40 <= HERO_VIEW.y1 + 1 }));
  const HERO_CLOSE = { id: 'close', x: VIEW.W / 2, y: VIEW.H - 90, w: 360, h: 86 };
  /* the backpack (willy.md §13p): a button under the coins → a window with the slots; tap a slot, DROP throws that stack down */
  const BAG_BTN = { x: VIEW.W - 384, y: 328, r: 48, hit: 65 };
  const BAG_SLOT = (i, n = 6) => { const c = Math.ceil(n / 2), sp = c <= 3 ? 250 : 230;   // two rows: 3, 4 or 5 columns
    return { i, x: VIEW.W / 2 - sp * (c - 1) / 2 + (i % c) * sp, y: VIEW.H / 2 - 170 + Math.floor(i / c) * 210, w: sp - 40, h: 180 }; };
  /* build menu (willy.md §13p): a BUILD button opens a list; pick a building, move its ghost with the stick, PLACE where it fits */
  const BUILD_BTN = { x: 110, y: 330, r: 54, hit: 72 }, PLACE_BTN = { x: VIEW.W / 2 - 150, y: VIEW.H - 130, r: 72, hit: 90 }, CANCEL_BTN = { x: VIEW.W / 2 + 150, y: VIEW.H - 130, r: 62, hit: 80 };
  const BUILD_CLOSE = { id: 'close', x: VIEW.W / 2, y: VIEW.H - 100, w: 360, h: 86 };
  const buildList = (S) => LOCS.farm.PLOTS.filter((p) => (p.lv || 1) <= (S.baseLv || 1) && !(S.built || {})[p.id] && (!p.need || (S.built || {})[p.need]));   // need: the radio room after the ladder
  const BUILD_ROWS = (S) => buildList(S).map((p, i) => ({ id: p.id, p, x: VIEW.W / 2, y: 250 + i * 128, w: 940, h: 112 }));
  /* the build quest's building (willy.md §13ud): the BUILD button and its card are pointed out until it stands */
  const GOAL = { ws: 'workshop', hosp: 'hospital', garden: 'garden', house: 'house', radio: 'radio' };
  const buildGoal = (S) => { const q = S.loc === 'farm' && activeQ(S)[0], id = q && GOAL[q.id]; return id && !(S.built || {})[id] && !(S.buildT || []).some((b) => b.id === id) ? id : null; };
  const buildOn = (S) => S.loc === 'farm' && S.clearT >= 0 && !S.place && buildList(S).length > 0;
  /* does a building fit here? not on another building, a plot, a solid, the fence, a path, nor on the hero; inside the farm */
  /* where buildings may stand (willy.md §13u): inside the base fence, the whole footprint; S.zoneLv will grow it later by K.BASE.zoneStep */
  const buildZone = (S, x, y, R) => { const g = ((S && S.zoneLv) || 0) * ((K.BASE && K.BASE.zoneStep) || 0), inZ = (px, py) => px > 20 - g && py > 305 - g && py < 1640 + g && px < 1800 + g + 300 * (py - 300) / 1340;
    return inZ(x - R * 0.8, y) && inZ(x + R * 0.8, y) && inZ(x, y - R * 0.6) && inZ(x, y + R * 0.35); };
  /* where a new building's ghost starts (willy.md §13ac): on its own roped plot, where the hint arrow points; else the nearest free spot to it */
  const ghostAt = (S, p) => { const P = (S.plotPos || {})[p.id], x0 = P ? P[0] : p.x, y0 = P ? P[1] : p.y;
    for (let r = 0; r <= 600; r += 40) for (let k = 0; k < (r ? 16 : 1); k++) { const a = k / 16 * 2 * Math.PI, x = x0 + Math.cos(a) * r, y = y0 + Math.sin(a) * r * 0.8; if (placeOk(S, p.id, x, y)) return { x, y }; }
    const a = Math.atan2(S.y - 1300, S.x - 900), d = 330; return { x: S.x - Math.cos(a) * d, y: S.y - Math.sin(a) * d * 0.8 }; };
  const placeOk = (S, id, x, y) => { const V = LOCS.farm, W = V.WORLD, me = V.PLOTS.find((q) => q.id === id), RR = (q) => q.flat ? 110 : q.r ? 80 : 125, R = RR(me);
    if (x < W.x0 + 250 || x > W.x1 - 250 || y < W.y0 + 350 || y > W.y1 - 150) return false;
    if (!buildZone(S, x, y, R)) return false;   // only inside the base fence (willy.md §13u)
    const pd = (P, px, py) => { let ins = true, d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; d = Math.min(d, segDist({ a, b: c }, px, py)); } let pos = 0, neg = 0;
      for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], cr = (c[0] - a[0]) * (py - a[1]) - (c[1] - a[1]) * (px - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; } ins = !pos || !neg; return ins ? -d : d; };
    const edge = (P) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 40);
      for (let k = 0; k < n; k++) o.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); } return o; };
    const near = (A, B, m) => edge(A).some(([px, py]) => pd(B, px, py) < m) || edge(B).some(([px, py]) => pd(A, px, py) < m);   // two footprints closer than m
    for (const P of [HOME.poly, STOREH.poly, ...BGEO.filter((g) => g.x < 2200 && g.y < 1700 && !(g.dyn && g.plot === id)).map((g) => [g.L, g.F, g.R, g.B])]) if (pd(P, x, y) < R * 0.75) return false;   // not on Willy's home, the storehouse or a walk-in building
    if (Math.hypot(S.x - x, (S.y - y) * 1.2) < R + 50) return false;
    if (Math.hypot(730 - x, (1000 - y) * 1.2) < R + 60) return false;   // where Willy wakes up after a death stays free (editor 'spawn')
    for (const q of V.PLOTS) if (q.id !== id && (S.built[q.id] || (S.buildT || []).some((bb) => bb.id === q.id)) && Math.hypot(q.x - x, (q.y - y) * 1.3) < R + RR(q) + 20) return false;
    const o = { x, y }; collide(o, R); if (Math.hypot(o.x - x, o.y - y) > 1) return false;
    if (V.FENCE.some((f) => segDist(f, x, y) < R)) return false;
    const HF = homeFeet(); if (HF.some((h) => Math.hypot(h.out[0] - x, (h.out[1] - y) * 1.2) < R + 230)) return false;   // the porch of any home level / view stays free: UPGRADE and TURN live there
    const P2 = foot2(id, x, y);
    if (P2) {   // the level-2 walk-in: inside the base, off the fence, off the home (every level and view), the storehouse, the other buildings and the porch
      if (P2.some(([px, py]) => !buildZone(S, px, py, 30))) return false;
      if (V.FENCE.some((f) => edge(P2).some(([px, py]) => segDist(f, px, py) < 40) || pd(P2, f.a[0], f.a[1]) < 40 || pd(P2, f.b[0], f.b[1]) < 40)) return false;
      if (HF.some((h) => near(P2, h.P, 40) || pd(P2, h.out[0], h.out[1]) < 160) || near(P2, STOREH.poly, 40)) return false;
      if (pd(P2, 730, 1000) < 80 || pd(P2, S.x, S.y) < 60) return false;
      for (const q of V.PLOTS) if (q.id !== id && (S.built[q.id] || (S.buildT || []).some((bb) => bb.id === q.id))) { const Q2 = foot2(q.id, q.x, q.y);
        if (Q2 ? near(P2, Q2, 50) : pd(P2, q.x, q.y) < RR(q) + 30) return false; } }
    for (const q of V.PLOTS) if (q.id !== id && (S.built[q.id] || (S.buildT || []).some((bb) => bb.id === q.id))) { const Q2 = foot2(q.id, q.x, q.y); if (Q2 && pd(Q2, x, y) < R + 30) return false; }   // a neighbour's level-2 room
    return (V.BLDS || []).every((g) => Math.hypot((g.L[0] + g.R[0]) / 2 - x, (g.F[1] + g.B[1]) / 2 - y) > R + 260); };
  /* a finger that lands on a HUD button or in an open menu is a tap, not the floating stick (index.html; game critic r3: BUILD, EDIT,
     LV and TASKS on the left half failed to real taps) */
  /* after UPGRADE / TURN: Willy and the dog stand in front of the new home's porch (not under it: the porch is drawn over the door step) —
     190 px out from the door along its outward normal, nudged off any solid (game critic r3) */
  const outFront = (S, g) => { const nx = (g.out[0] - g.door[0]) / 70, ny = (g.out[1] - g.door[1]) / 70;
    for (const k of [190, 160, 130, 100, 70]) { const o = { x: g.door[0] + nx * k, y: g.door[1] + ny * k }; collide(o, 24); if (inBld(o.x, o.y) < 0) { S.x = o.x; S.y = o.y; break; } }
    S.vx = S.vy = 0; if (S.dog) { const d = { x: S.x + 70, y: S.y + 25 }; collide(d, 20); S.dog.x = d.x; S.dog.y = d.y; } };
  const hudHit = (S, x, y) => { if (!S) return false; if (S.menu || S.mapOpen || S.brief || S.edit) return true;
    const b = controlsFor(S);
    if (onBtn(b.band, x, y) || onBtn(b.med, x, y) || onBtn(b.food, x, y) || onBtn(b.gear, x, y) || onBtn(b.bag, x, y)) return true;
    const near = (b) => Math.hypot(x - b.x, y - b.y) < b.hit; if ((S.loc === 'farm' && (near(BUILD_BTN) || near(WORK_BTN))) || (S.dev && near(EDIT_BTN)) || near(LV_BTN)) return true;
    return Math.abs(x - QUEST_PANEL.x) < QUEST_PANEL.w / 2 && Math.abs(y - QUEST_PANEL.y) < QUEST_PANEL.h / 2; };
  /* ---- equipment (willy.md §13w): worn slots, a pocket of 3, a chest of 12 at the base ---- */
  const GEAR_BTN = { x: VIEW.W - 526, y: 328, r: 48, hit: 65 };
  const hud = { ...BTN, bag: BAG_BTN, gear: GEAR_BTN };
  const controlsFor = () => hud;
  const GEAR_UI = (() => { const W2 = VIEW.W / 2, worn = {}, pocket = [], stash = [];
    (GEAR ? GEAR.SLOTS : []).forEach((sl, i) => { worn[sl] = { w: 'worn', s: sl, x: W2 - 560, y: 200 + i * 104, w: 300, h: 92 }; });   // x: room on the left for the slot names on 4:3 screens
    for (let j = 0; j < 3; j++) pocket.push({ w: 'pocket', i: j, x: W2 - 200 + j * 190, y: 290, w: 170, h: 150 });
    for (let i = 0; i < 12; i++) stash.push({ w: 'stash', i, x: W2 - 255 + (i % 4) * 160, y: 520 + Math.floor(i / 4) * 140, w: 146, h: 126 });
    const by = VIEW.H - 110, btn = (id, x) => ({ id, x, y: by, w: 330, h: 84 });
    return { worn, pocket, stash, detail: { x: VIEW.W - 300, y: 505, w: 470, h: 700 }, wear: btn('wear', W2 - 560), move: btn('move', W2 - 200), scrap: btn('scrap', W2 + 160), close: btn('close', W2 + 560) }; })();
  const gearAt = (S, sel) => !sel ? null : sel.w === 'worn' ? S.gear[sel.s] : sel.w === 'pocket' ? S.pocket[sel.i] : S.stash[sel.i];
  const atBase = (S) => S.loc === 'farm';
  /* the magazine stays in each weapon (willy.md §13aa): swapping guns in the EQUIPMENT window is no free reload */
  const wearItem = (S, it) => { if (it.slot === 'weapon') { const old = S.gear.weapon; if (old) { old.cond = S.cond; old.ammo = S.ammo; } else { S.cond0 = S.cond; S.ammo0 = S.ammo; }
      S.cond = it.cond ?? 1; } const prev = S.gear[it.slot]; S.gear[it.slot] = it; if (it.slot === 'weapon') { const mag = GK('gun', S).mag; S.ammo = Math.min(mag, it.ammo ?? mag); S.relT = 0; } return prev; };
  const takeOff = (S, slot) => { const it = S.gear[slot]; if (!it) return null; if (slot === 'weapon') { it.cond = S.cond; it.ammo = S.ammo; S.cond = S.cond0 ?? 1; } S.gear[slot] = null;
    if (slot === 'weapon') { const mag = GK('gun', S).mag; S.ammo = Math.min(mag, S.ammo0 ?? mag); S.relT = 0; } return it; };
  const gearDo = (S, b, t) => { const it = gearAt(S, S.gsel), sel = S.gsel, ev = (k, o) => S.ev.push(Object.assign({ k, t, x: S.x, y: S.y - 170 }, o || {}));
    if (!it) return;
    if (b.id === 'wear') { if (sel.w === 'worn') { const room = S.pocket.length < GEAR.POCKET ? 'pocket' : atBase(S) && S.stash.length < GEAR.STASH ? 'stash' : null;   // take it off
          if (!room) { ev('pocketfull'); return; } S[room].push(takeOff(S, sel.s)); S.gsel = { w: room, i: S[room].length - 1 }; ev('gearoff'); }
      else { const list = S[sel.w]; list.splice(sel.i, 1); const prev = wearItem(S, it); if (prev) list.splice(sel.i, 0, prev); S.gsel = { w: 'worn', s: it.slot }; ev('gearon', { item: it.kind, rar: it.rar }); } }
    else if (b.id === 'move' && atBase(S) && sel.w !== 'worn') { const to = sel.w === 'pocket' ? 'stash' : 'pocket', cap = to === 'stash' ? GEAR.STASH : GEAR.POCKET;   // chest ↔ pocket
      if (S[to].length >= cap) { ev(to === 'pocket' ? 'pocketfull' : 'chestfull'); return; } S[sel.w].splice(sel.i, 1); S[to].push(it); S.gsel = { w: to, i: S[to].length - 1 }; }
    else if (b.id === 'scrap' && atBase(S) && sel.w !== 'worn') { const m = GEAR.dismantle(it); for (const k in m) S.store[k] = (S.store[k] || 0) + m[k];   // Mac takes it apart
      S[sel.w].splice(sel.i, 1); S.gsel = null; ev('scrapped', { m }); }
    S.ammo = Math.min(S.ammo, GK('gun', S).mag); };
  /* a piece of gear on the ground: from a container, a boss or a rescued survivor (willy.md §13w) */
  const dropGear = (S, x, y, t, seed, minRar, set) => { if (!GEAR) return; const it = GEAR.roll(seed, { tier: LV.tier || 0, heroLv: S.lvl || 1, minRar, set, loc: S.loc || 'farm' });   // the location's sets (willy.md §13ah)
    const a = h1(seed * 0.7) * 6.283; S.loot.push(landOut({ id: S.lid++, k: 'gear', item: it, x, y: y - 20, x1: x + Math.cos(a) * 80, y1: y + Math.sin(a) * 48, t0: t, got: -1, by: 0 })); };
  const BAG_UP = { id: 'bagup', x: VIEW.W / 2 + 620, y: VIEW.H - 120, w: 400, h: 86 };   // a bigger bag (at the base only; willy.md §13j)
  const BAG_DROP = { id: 'drop', x: VIEW.W / 2 - 200, y: VIEW.H - 120, w: 320, h: 86 }, BAG_CLOSE = { id: 'close', x: VIEW.W / 2 + 200, y: VIEW.H - 120, w: 320, h: 86 };
  /* tasks (willy.md §13n): a chain; the first two not done are active; progress comes from the state (prog → [have, need]) */
  const QUESTS = [
    { id: 'clear', xp: 50, prog: (S) => [farmKills(S), LOCS.farm.ZS.filter((z) => !z.outer).length] },
    { id: 'meet', xp: 20, prog: (S) => [S.intro != null && S.intro >= INTRO.length ? 1 : 0, 1] },
    { id: 'stock', xp: 30, prog: (S) => [Math.min(5, (S.qc || {}).stored || 0), 5] },
    { id: 'ws', xp: 30, prog: (S) => [S.built.workshop ? 1 : 0, 1] }, { id: 'hosp', xp: 30, prog: (S) => [S.built.hospital ? 1 : 0, 1] },
    { id: 'garden', xp: 30, prog: (S) => [S.built.garden ? 1 : 0, 1] }, { id: 'barrel', xp: 30, prog: (S) => [S.built.barrel ? 1 : 0, 1] }, { id: 'sg', xp: 40, prog: (S) => [S.hasSg ? 1 : 0, 1] },
    { id: 'fence3', xp: 40, mats: { plank: 2 }, prog: (S) => [Math.min(3, (S.fence || []).filter((f) => f && f.hp > 0).length), 3] },
    { id: 'raid', xp: 50, prog: (S) => [S.trip > 0 || S.loc !== 'farm' ? 1 : 0, 1] },
    { id: 'mitch', xp: 40, prog: (S) => [S.mitch ? 1 : 0, 1] }, { id: 'ladder', xp: 40, prog: (S) => [S.built.ladder ? 1 : 0, 1] },   // Mitch's chain (willy.md §14.4а)
    { id: 'radio', xp: 50, prog: (S) => [S.built.radio ? 1 : 0, 1] }, { id: 'battery', xp: 40, prog: (S) => [S.battery ? 1 : 0, 1] },
    { id: 'pump', xp: 50, prog: (S) => [S.built.pump ? 1 : 0, 1] }, { id: 'onair', xp: 60, prog: (S) => [S.radio ? 1 : 0, 1] },
    { id: 'cont', xp: 40, coins: 10, prog: (S) => [Math.min(5, (S.qc || {}).cont || 0), 5] },
    { id: 'lvl5', xp: 60, prog: (S) => [Math.min(3, S.lvl || 1), 3] },
    { id: 'base2', xp: 80, prog: (S) => [S.baseLv >= 2 ? 1 : 0, 1] }, { id: 'house', xp: 50, prog: (S) => [S.built.house ? 1 : 0, 1] },
    { id: 'upg', xp: 60, prog: (S) => [Object.values(S.blv || {}).some((v) => v >= 2) ? 1 : 0, 1] },
    { id: 'fence', xp: 100, prog: (S) => [(S.fence || []).filter((f) => f && f.hp > 0).length, LOCS.farm.FENCE.length] }];
  const farmKills = (S) => { const zs = S.loc === 'farm' ? S.z : (S.away.farm || {}).z; return zs ? zs.filter((z) => !z.outer && z.deadT >= 0).length : 0; };   // the 39 (the new fields' zombies are extra)
  const QAVAIL = { clear: () => true, fence3: (S) => S.clearT >= 0 && !!S.built.workshop, cont: (S) => S.trip > 0 || S.loc !== 'farm', fence: (S) => !!(S.qdone || {}).fence3 };   // the rest: once the farm is cleared
  const activeQ = (S) => { const q = QUESTS.find((q2) => !(S.qdone || {})[q2.id]); return q && (QAVAIL[q.id] || ((S2) => S2.clearT >= 0))(S) ? [q] : []; };   // one at a time, in order (willy.md §13n)
  const qReady = (S) => { const q = activeQ(S)[0]; return q && (S.qready || {})[q.id] ? q : null; };
  const claimQ = (S, t) => { const q = qReady(S); if (!q) return false; S.qdone[q.id] = 1; delete S.qready[q.id];   // the player takes the reward by hand
    if (q.xp) gainXP(S, q.xp, t); if (q.coins) S.coins += q.coins; if (q.mats) for (const k in q.mats) S.store[k] += q.mats[k];
    S.toasts = (S.toasts || []).filter((o) => o.k !== 'ready'); toast(S, 'done', q.id, t); S.ev.push({ k: 'qdone', t, x: S.x, y: S.y }); quests(S, t); return true; };
  const QUEST_PANEL = { x: 234 + 250, y: 200, w: 520, h: 110 }, QCLAIM = { x: VIEW.W / 2 + 400, y: 260, w: 240, h: 90 };   // QCLAIM: in the TASKS journal
  const toast = (S, k, id, t) => { S.toasts = (S.toasts || []).filter((q) => t - q.t < 4); const last = S.toasts[S.toasts.length - 1]; S.toasts.push({ k, id, t: Math.max(t, last ? last.t + 3.6 : t) }); };
  function quests(S, t) { if (S.statsV !== K.HERO.ver) { S.statsV = K.HERO.ver; S.stats = {}; S.pts = K.HERO.ptsPer * ((S.lvl || 1) - 1); S.hp = Math.min(S.hp, maxHP(S)); }   // old saves: refund the points under the new numbers (willy.md §13m)
  const silent = !S.qdone; if (silent) { S.qdone = {}; S.qc = S.qc || { stored: 0, cont: 0 }; S.qseen = {}; }
    S.qready = S.qready || {};
    if (silent) { for (let guard = 0; guard < QUESTS.length; guard++) { const q = activeQ(S)[0]; if (!q) break; const [h, n] = q.prog(S); if (h < n) break; S.qdone[q.id] = 1; } }   // a fresh tracker on an old save: done ones stay done
    for (const q of activeQ(S)) { const [h, n] = q.prog(S);
      if (!S.qseen[q.id]) { S.qseen[q.id] = 1; if (!silent) toast(S, 'new', q.id, t); }
      if (h >= n && !S.qready[q.id]) { S.qready[q.id] = 1; if (!silent) { toast(S, 'ready', q.id, t); S.ev.push({ k: 'qready', t, x: S.x, y: S.y }); } } } }
  const xpNeed = (L) => Math.floor(K.HERO.base * Math.pow(L, K.HERO.pow));
  const gearPts = (S) => GEAR && S.gear ? GEAR.sum(S.gear) : {};
  const stat = (S, k) => { const v = ((S.stats && S.stats[k]) || 0) + (gearPts(S)[k] || 0); return GEAR && GEAR.CAP[k] ? Math.min(GEAR.CAP[k], v) : v; };   // skills + worn gear (willy.md §13w)
  const maxHP = (S) => K.HP + K.HERO.per.health * stat(S, 'health');
  const leadK = (S) => 1 + K.HERO.per.lead * stat(S, 'leadership');
  /* ---- the shelter (willy.md §14.2а): who eats at the farm, breakfast every morning, hunger slows their work ---- */
  const people = (S) => (S.npc || []).map((n) => n.k).concat((S.rescued || []).map((r) => 'r' + r.id));   // Doc and Mac first, then the rescued
  const workK = (S, who) => ((S.hun || {})[who] || 0) >= 1 ? K.SHELTER.hungry : 1;   // hungry: half speed; longer only makes them unhappy (Denis 2026-12-14)
  const unhappy = (S, who) => ((S.hun || {})[who] || 0) >= K.SHELTER.unhappy;
  const daysLeft = (S) => { const n = people(S).length; return n ? { food: Math.floor((S.food || 0) / (n * K.SHELTER.eat)), water: Math.floor((S.water || 0) / (n * K.SHELTER.drink)) } : null; };
  const breakfast = (S, t) => { const P = people(S); if (!P.length) return; S.hun = S.hun || {}; let ate = 0, drank = 0, hungry = 0;
    for (const who of P) { const f = Math.min(K.SHELTER.eat, S.food || 0), w = Math.min(K.SHELTER.drink, S.water || 0); S.food -= f; S.water -= w; ate += f; drank += w;
      if (f < K.SHELTER.eat || w < K.SHELTER.drink) { S.hun[who] = (S.hun[who] || 0) + 1; hungry++; } else S.hun[who] = 0; }
    S.grumble = {};   // each unhappy one grumbles once a day
    for (const r of S.rescued || []) if ((S.work || {})['r' + r.id]) { r.days = (r.days || 0) + 1; const lv = K.JOBS.lvDays.filter((d) => r.days >= d).length;   // a day at work: levels 1–5 (willy.md §14.3а)
      if (lv > (r.lv || 1)) { r.lv = lv; cnt(S, 'plv'); S.ev.push({ k: 'plv', t: t + 6.5, x: S.x, y: S.y - 200, role: r.role, lv }); } }
    tip(S, 'food'); if (hungry) tip(S, 'hungry');
    S.ev.push({ k: 'meal', t: t + 3.4, x: S.x, y: S.y - 200, ate, drank, hungry, sad: P.filter((w) => unhappy(S, w)).length, n: P.length }); };   // after the morning banner
  /* ---- people at work (willy.md §14.3а): places in the buildings, the WORKERS panel, output straight into the storehouse ---- */
  const JOBS = ['garden', 'workshop', 'hospital', 'post', 'pump', 'sortie'];
  const PIN = { workshop: 'mechanic', hospital: 'doctor' };   // Mac and Doc never leave their buildings
  const OWN = { garden: ['garden'], builder: ['workshop', 'pump'], medic: ['hospital'], guard: ['post', 'sortie'] };   // a survivor's own trade
  const slotsOf = (S, id) => id === 'sortie' ? ((S.radio || 0) >= 7 ? 2 : (S.radio || 0) >= K.SORTIE.radio ? 1 : 0) : !(S.built || {})[id] ? 0 : id === 'pump' ? 2 : Math.min(3, ((S.blv || {})[id] || 1));   // the pump: 2 places (willy.md §14.4а)
  const crew = (S, id) => { const out = [], pin = PIN[id]; if (pin && (S.npc || []).some((n) => n.k === pin)) out.push(pin);
    for (const r of S.rescued || []) if ((S.work || {})['r' + r.id] === id) out.push('r' + r.id); return out.slice(0, slotsOf(S, id)); };
  const idle = (S) => (S.rescued || []).filter((r) => !(S.work || {})['r' + r.id]).map((r) => 'r' + r.id);
  const resOf = (S, who) => (S.rescued || []).find((r) => 'r' + r.id === who) || null;
  const ownJob = (S, who, id) => { const r = resOf(S, who); return r ? (OWN[r.role] || []).includes(id) : PIN[id] === who; };
  const power = (S, who, id) => { const r = resOf(S, who); return (ownJob(S, who, id) ? K.JOBS.own : 1) * (1 + K.JOBS.perLv * (((r && r.lv) || 1) - 1)) * workK(S, who); };
  const yieldOf = (S, id) => { if (!(S.built || {})[id]) return {}; const J = K.JOBS[id], P = crew(S, id).reduce((a, w) => a + power(S, w, id), 0), m = (1 + K.JOBS.bldLv * (((S.blv || {})[id] || 1) - 1)) * leadK(S);   // per game day
    if (id === 'garden') return { food: (J.self + J.food * P) * m }; if (id === 'workshop') return P ? { shells: J.shells * P * m, scrap: J.scrap * P * m } : {};
    if (id === 'hospital') return P ? { med: J.med * P * m } : {}; if (id === 'pump') return P ? { water: K.JOBS.pump.water * P * leadK(S) } : {}; return {}; };
  const yields = (S) => { const o = {}; for (const id of JOBS) { const y = yieldOf(S, id); for (const k in y) o[k] = (o[k] || 0) + y[k]; }
    if ((S.built || {}).barrel) o.water = (o.water || 0) + FDAY.len / K.SHELTER.barrelEvery; return o; };
  const PUT = { food: (S, n) => { S.food = (S.food || 0) + n; }, water: (S, n) => { S.water = (S.water || 0) + n; }, shells: (S, n) => { S.shells = (S.shells || 0) + n; },
    med: (S, n) => { S.med = (S.med || 0) + n; }, scrap: (S, n) => { S.store.scrap = (S.store.scrap || 0) + n; } };
  const FROM = { food: 'garden', water: 'barrel', shells: 'workshop', scrap: 'workshop', med: 'hospital' };
  const TOWER_FOOT = () => [WATER_TOWER[0] - 60, WATER_TOWER[1] + 150];   // in front of the water tower's legs
  /* sec seconds of work: whole units go to the storehouse, the rest waits in S.prod; quiet: no popups (offline) */
  const produce = (S, sec, t, quiet) => { S.prod = S.prod || {}; const y = yields(S), got = {};
    for (const k in y) { const v = (S.prod[k] || 0) + y[k] * sec / FDAY.len, n = Math.floor(v); S.prod[k] = v - n; if (n > 0) { PUT[k](S, n); got[k] = n;
      if (!quiet && S.loc === 'farm') { const p = k === 'water' && !(S.built || {}).barrel ? { x: TOWER_FOOT()[0], y: TOWER_FOOT()[1] - 200 } : LOCS.farm.PLOTS.find((q) => q.id === FROM[k]); if (p) S.ev.push({ k: 'made', t, x: p.x, y: p.y - 190, it: k, n }); } } } return got; };
  /* the farm while the game was closed (willy.md §14.3а): the page passes the seconds; up to 2 days per storehouse level; nobody goes hungry */
  const offline = (S, sec) => { if (!(sec > 30) || !S || S.clearT == null || S.clearT < 0) return null; const cap = K.JOBS.awayDays * Math.max(1, S.baseLv || 1) * FDAY.len, T = Math.min(sec, cap);
    const f0 = S.food || 0, w0 = S.water || 0, sh0 = S.shells || 0, sc0 = S.store.scrap || 0, m0 = S.med || 0, got = produce(S, T, S.t, 1), so = sortieStep(S, T, S.t, 1), P = people(S).length;
    const e = (S.offEat || 0) + P * T / FDAY.len, d = Math.floor(e); S.offEat = e - d;   // whole meals; a part waits for the next time
    S.food = Math.max(0, (S.food || 0) - d * K.SHELTER.eat); S.water = Math.max(0, (S.water || 0) - d * K.SHELTER.drink);
    const o = { k: 'away', t: S.t + 0.5, x: S.x, y: S.y - 200, sec: T, food: (S.food || 0) - f0, water: (S.water || 0) - w0, shells: (S.shells || 0) - sh0, scrap: (S.store.scrap || 0) - sc0, med: (S.med || 0) - m0, sorties: so.n, plank: so.sum.plank || 0, nail: so.sum.nail || 0, cloth: so.sum.cloth || 0, coin: so.sum.coin || 0 };
    (S.ev = S.ev || []).push(o); return o; };
  /* where a worker stands: by the building (inside a walk-in one, at its furniture) or, off work, by the survivors' house */
  const spotOf = (id, k) => { const p = LOCS.farm.PLOTS.find((q) => q.id === id), g = id === 'pump' ? null : BGEO.find((b) => b.plot === id);
    if (g && g.furn && g.furn.length) { const f = g.furn[(k + 1) % g.furn.length]; return [f.x + 30, f.y + 40]; }
    if (id === 'garden') return [p.x - 110 + k * 110, p.y + 80]; if (id === 'workshop') return [p.x + 100 + k * 90, p.y + 60 + k * 20];
    if (id === 'hospital') return [p.x - 150 + k * 100, p.y + 70]; if (id === 'pump') { const [fx, fy] = TOWER_FOOT(); return [fx - 140 + k * 280, fy + 30]; } return [p.x, p.y + 50]; };
  const homeSpot = (S, i) => { const h = (S.built || {}).house && LOCS.farm.PLOTS.find((q) => q.id === 'house'); return h ? [h.x - 160 + i * 90, h.y + 90 + (i % 2) * 30] : [1350 + i * 115, 1250 + (i % 2) * 50]; };
  const workers = (S, t, down) => { const ph = farmPhase(S), night = ph === 'night' || ph === 'dusk';
    (S.rescued || []).forEach((r, i) => { const who = 'r' + r.id, id = S.work[who], k = id ? crew(S, id).indexOf(who) : -1, on = k >= 0 && (!night || id === 'post' || id === 'sortie');   // at night home, the guard stays
      if (r.out && id !== 'sortie') { r.out = 0; [r.x, r.y] = sortieSpot(); }   // back from a sortie: by the truck (willy.md §14.6б)
      if (r.out) return;
      const tg = on ? (id === 'sortie' ? sortieSpot() : spotOf(id, k)) : homeSpot(S, i); if (r.x == null) { r.x = tg[0]; r.y = tg[1]; r.face = 1; r.dist = 0; }
      const d = Math.hypot(tg[0] - r.x, tg[1] - r.y);
      if (d > 4) { const [wx, wy] = via(S, r.x, r.y, tg[0], tg[1]), dx = wx - r.x, dy = wy - r.y, dw = Math.hypot(dx, dy) || 1, v = Math.min(dw / DT, K.NPC.walk);
        r.x += dx / dw * v * DT; r.y += dy / dw * v * DT; r.dist = (r.dist || 0) + v * DT; r.sp = v; r.face = Math.sign(dx) || r.face || 1; } else r.sp = 0;
      r.at = on && d <= 4 ? id : null; if (r.at === 'sortie') { r.out = 1; r.at = null; } });
    const pp = (S.built || {}).post && LOCS.farm.PLOTS.find((q) => q.id === 'post'), g = pp && crew(S, 'post')[0], gr = g && resOf(S, g);   // the defender shoots from the post
    if (gr && gr.at === 'post' && S.clearT >= 0) { S.postT = (S.postT || 0) + DT * power(S, g, 'post') * leadK(S);
      const PL = blvOf(S, 'post') - 1, every = K.JOBS.post.every / (1 + K.HORDE.post.every * PL);
      if (S.postT >= every) { let best = null, bd = K.JOBS.post.R * (1 + K.HORDE.post.R * PL);
        for (const z of S.z) { if (!alive(z) || hidden(z) || (z.fl || 1) !== 1) continue; const dd = Math.hypot(z.x - pp.x, (z.y - pp.y) * 1.15); if (dd < bd) { bd = dd; best = z; } }
        if (best) { S.postT = 0; hurtZ(S, best, K.GUN.dmg, best.x - pp.x, best.y - pp.y, K.JOBS.post.kb, t); gr.face = Math.sign(best.x - gr.x) || gr.face; S.ev.push({ k: 'postshot', t, x: pp.x, y: pp.y - 150, tx: best.x, ty: best.y - 60 }); }
        else S.postT = every; } } };
  /* ---- sorties without the hero (willy.md §14.6б): a survivor in the SORTIE row goes to a cleared location and brings loot ---- */
  const sortieSpot = () => { const T0 = LOCS.farm.TRUCK || [330, 1380]; return [T0[0] + 150, T0[1] + 60]; };
  const sortieLocs = (S) => ((LOOT && LOOT.ORDER) || []).filter((id) => LOCS[id] && !LOCS[id].home && (S.clr || {})[id]);
  const sortiePick = (S, j = 0) => { const L0 = sortieLocs(S); if (!L0.length) return null; const d = daysLeft(S);
    if (d && d.food < 1 && L0.includes('supermarket')) return 'supermarket'; if (d && d.water < 1 && L0.includes('gas')) return 'gas'; return L0[((S.sortN || 0) + j) % L0.length]; };   // two people: two places
  const SORTIE_IT = ['plank', 'nail', 'scrap', 'cloth', 'food', 'water', 'med', 'shells', 'coin'];
  const sortieHaul = (S, who, loc) => { const V = LOCS[loc], E = LOOT ? LOOT.expected(loc, V.tier, V.CONT, V.ZS.length) : {}, P = power(S, who, 'sortie'), n = (S.sortN = (S.sortN || 0) + 1), got = {};
    SORTIE_IT.forEach((k, j) => { const q = Math.floor((E[k] || 0) * K.SORTIE.share * P + h1(n * 3.71 + j * 1.37)); if (q <= 0) return; got[k] = q;
      if (k === 'coin') S.coins += q; else if (PUT[k]) PUT[k](S, q); else S.store[k] = (S.store[k] || 0) + q; });
    cnt(S, 'sortie'); return got; };
  const sortieStep = (S, sec, t, quiet) => { const C = crew(S, 'sortie'), T = (S.trips = S.trips || {}); let n = 0; const sum = {};
    for (const w of Object.keys(T)) if (!C.includes(w)) delete T[w];
    C.forEach((w, j) => { const tr = T[w] || (T[w] = { loc: null, left: K.SORTIE.dur }); if (!tr.loc) tr.loc = sortiePick(S, j); if (!tr.loc) return; 
      tr.left -= sec; for (let g = 0; tr.left <= 0 && g < 200; g++) { const got = sortieHaul(S, w, tr.loc); n++; for (const k in got) sum[k] = (sum[k] || 0) + got[k];
        if (!quiet) { const r = resOf(S, w); S.ev.push({ k: 'back', t, x: S.x, y: S.y - 200, role: r && r.role, nm: r && r.nm, loc: tr.loc, got }); }
        tr.left += K.SORTIE.dur; tr.loc = sortiePick(S, j) || tr.loc; } });
    return { n, sum }; };
  const sortieDay = (S) => { const L0 = sortieLocs(S); if (!L0.length) return null; let v = 0; for (const w of crew(S, 'sortie')) { const tr = (S.trips || {})[w], loc = (tr && tr.loc) || L0[0], V = LOCS[loc];
      v += (LOOT ? LOOT.expected(loc, V.tier, V.CONT, V.ZS.length).plank || 0 : 0) * K.SORTIE.share * power(S, w, 'sortie') * FDAY.len / K.SORTIE.dur; } return v; };
  /* the farm's needs point at a raid (willy.md §14.3а): under a day of food → the supermarket, of water → the gas station */
  const farmNeed = (S, id) => { const d = daysLeft(S); if (!d || S.clearT == null || S.clearT < 0) return null; return id === 'supermarket' && d.food < 1 ? 'food' : id === 'gas' && d.water < 1 ? 'water' : null; };
  /* ---- Mitch and the radio (willy.md §14.4а) ---- */
  const MITCH = { k: 'mitch', rig: 'npc_mitch' };
  const mitchOf = (S) => (S.npc || []).find((n) => n.k === 'mitch') || null;
  const radioSpot = (S) => { const p = LOCS.farm.PLOTS.find((q) => q.id === 'radio'); return (S.built || {}).radio ? [p.x - 130, p.y + 70] : TOWER_FOOT(); };
  const callEvery = (S) => K.RADIO.every[Math.min(K.RADIO.every.length - 1, S.radio || 0)];
  const NEWROLES = ['garden', 'guard', 'builder', 'medic', 'seller'];
  const radioMorning = (S, t) => { if (!S.radio) return;   // newcomers and SOS calls, every morning at the farm
    if (S.sos && (S.day || 1) > S.sos.until) S.sos = null;
    if ((S.day || 1) - (S.lastCall || 0) >= callEvery(S) && (S.rescued || []).length < beds(S)) { S.lastCall = S.day || 1;
      const role = NEWROLES[(S.day || 1) % NEWROLES.length], nm = (S.rescued || []).filter((r) => r.role === role).length % 3;
      (S.rescued = S.rescued || []).push({ id: S.rescued.reduce((m, r) => Math.max(m, r.id + 1), 0), role, nm, loc: 'radio', x: 640, y: 1780, face: 1, dist: 0 });
      S.ev.push({ k: 'arrive', t: t + 9.8, x: S.x, y: S.y - 200, role, nm }); }
    if (!S.sos && h1((S.day || 1) * 3.71 + 0.13) < K.RADIO.sos + K.RADIO.sosK * Math.max(0, (S.radio || 1) - 1)) { const open = Object.keys(LOCS).filter((id) => !LOCS[id].home && LOCS[id].ZS && !raidInfo(S, id).locked);
      if (open.length) { const loc = open[Math.floor(h1((S.day || 1) * 5.3 + 0.7) * open.length)]; S.sos = { loc, until: (S.day || 1) + K.RADIO.sosDays + Math.floor((S.radio || 1) / 3) }; tip(S, 'sos'); S.ev.push({ k: 'sos', t: t + 13.2, x: S.x, y: S.y - 200, loc }); } } };
  /* Mitch's chain at the farm: meet him at the tower, the ladder, the pump; the broadcast from the radio room */
  const radioStep = (S, t, down, nearP, act1) => {
    const [tx, ty] = WATER_TOWER, foot = TOWER_FOOT();
    if (!S.mitch && S.clearT >= 0 && Math.hypot(S.x - tx, (S.y - ty) * 1.2) < K.RADIO.meetR) { S.mitch = 1;   // he climbs down from the tower
      S.npc = S.npc || []; S.npc.push({ i: S.npc.length, k: 'mitch', rig: MITCH.rig, x: foot[0], y: foot[1], tx: foot[0], ty: foot[1], face: -1, dist: 0, sp: 0, up: 540, upT: t });
      say(S, t, S.npc.length - 1, 'mitch_hey'); S.ev.push({ k: 'mitchdown', t, x: tx, y: ty - 300 }); }
    const M = mitchOf(S); if (!M) return null; M.i = S.npc.indexOf(M);
    if (M.up > 0) { M.up = Math.max(0, 540 - (t - (M.upT || t)) * 200); if (!M.up && !S.mitchTalk) { S.mitchTalk = 1; say(S, t + 0.5, M.i, 'mitch_intro'); } }
    const sp = radioSpot(S); M.tx = sp[0]; M.ty = sp[1];
    if (down || S.ctx) return null;
    const busy = (id) => (S.buildT || []).some((b) => b.id === id), other = (id) => !busy(id) && (S.buildT || []).length > 0;
    if (nearP(foot[0], foot[1], 260)) {
      if (!S.built.ladder) { const c = K.RADIO.ladder; S.ctx = { k: 'ladder', ok: canPay(baseHave(S), c) && !other('ladder'), busy: busy('ladder') ? 1 : 0, other: other('ladder') ? 1 : 0, cost: c, dur: K.RADIO.ladderT };
        if (act1 && !busy('ladder')) { if (S.ctx.ok) { payBase(S, c); S.buildT.push({ id: 'ladder', t0: t, x: tx, y: ty + 40, dur: K.RADIO.ladderT / buildK(S) }); S.ev.push({ k: 'build', t, x: tx, y: ty }); } else S.ev.push({ k: other('ladder') ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); }
        return S.ctx; }
      if (!S.built.pump && S.battery) { const c = K.RADIO.pump; S.ctx = { k: 'pump', ok: canPay(baseHave(S), c) && !other('pump'), busy: busy('pump') ? 1 : 0, other: other('pump') ? 1 : 0, cost: c, dur: K.RADIO.pumpT };
        if (act1 && !busy('pump')) { if (S.ctx.ok) { payBase(S, c); S.buildT.push({ id: 'pump', t0: t, x: tx, y: ty + 40, dur: K.RADIO.pumpT / buildK(S) }); S.ev.push({ k: 'fixstart', t, x: tx, y: ty }); } else S.ev.push({ k: other('pump') ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); }
        return S.ctx; } }
    if (S.built.radio && !S.radio && Math.hypot(S.x - M.x, (S.y - M.y) * 1.2) < 260) { const ok = !!(S.battery && S.built.pump);
      S.ctx = { k: 'onair', ok: ok ? 1 : 0, why: !S.battery ? 'battery' : !S.built.pump ? 'pump' : null };
      if (act1 && ok) { S.radio = 1; S.lastCall = S.day || 1; say(S, t, M.i, 'mitch_onair'); S.ev.push({ k: 'onair', t, x: M.x, y: M.y - 260 }); }
      return S.ctx; }
    if (S.radio && Math.hypot(S.x - M.x, (S.y - M.y) * 1.2) < 260) {   // radio parts and the Great Broadcast (willy.md §14.5а)
      const id = RAID6ORD().find((q) => (S.parts || {})[q] === 1);
      if (id) { const n = partsIn(S) + 1; S.ctx = { k: 'part', id, n, ok: 1 };
        if (act1) { S.parts[id] = 2; S.radio = 1 + partsIn(S); gainXP(S, K.RADIO.partXP, t); say(S, t, M.i, 'ch_' + n); S.ev.push({ k: 'chapter', t, x: M.x, y: M.y - 260, n, loc: id });
          if (S.radio >= 7) tip(S, 'finale'); }
        return S.ctx; }
      if (S.radio >= 7 && !S.season && !S.finale && !S.horde) { S.ctx = { k: 'finale', ok: 1 };
        if (act1) { S.finale = 1; say(S, t, M.i, 'mitch_great'); S.ev.push({ k: 'finaleset', t, x: M.x, y: M.y - 260 }); }
        return S.ctx; } }
    return null; };
  /* the WORKERS panel (willy.md §14.3а): a row per building, its places; the free people along the bottom */
  const WORK_BTN = { x: 110, y: 470, r: 54, hit: 72 }, WORK_CLOSE = { id: 'close', x: VIEW.W / 2, y: VIEW.H - 92, w: 360, h: 76 };
  const workOn = (S) => S.loc === 'farm' && S.clearT >= 0 && !S.travel && !S.mapOpen && !S.place;
  const workJobs = (S) => JOBS.filter((id) => (id !== 'pump' || S.mitch) && (id !== 'sortie' || (S.radio || 0) >= K.SORTIE.radio));   // the pump row once Mitch is met (willy.md §14.4а)
  const WORK_ROWS = (S) => { const R = [], x0 = VIEW.W / 2 - 40, J = workJobs(S), dy = J.length > 5 ? 96 : J.length > 4 ? 112 : 128, hh = J.length > 5 ? 86 : J.length > 4 ? 100 : 112;
    J.forEach((id, i) => { const y = 236 + i * dy, n = id === 'post' ? 1 : id === 'pump' || id === 'sortie' ? 2 : 3, c = crew(S, id), open = slotsOf(S, id);
      for (let k = 0; k < n; k++) R.push({ id: 'slot', job: id, k, who: c[k] || null, lock: k >= open ? 1 : 0, none: open ? 0 : 1, pin: c[k] && !resOf(S, c[k]) ? 1 : 0, x: x0 + 100 + k * 200, y, w: 184, h: hh }); });
    const fr = idle(S); fr.forEach((who, j) => R.push({ id: 'idle', who, x: VIEW.W / 2 + (j - (fr.length - 1) / 2) * 200, y: 846, w: 184, h: 104 })); return R; };
  /* ---- E6 (willy.md §14.6а): building levels, the Horde every 5th night, daily tasks and radio crates ---- */
  const cnt = (S, k, n = 1) => { if (!(n > 0)) return; (S.cnt = S.cnt || {})[k] = (S.cnt[k] || 0) + n; };   // what the daily tasks count
  const UPB = ['garden', 'house', 'post'];   // upgraded by a button at the building (the workshop and the hospital: in Mac's and Doc's windows)
  const upCap = (S) => Math.min(K.UPG.maxLv, Math.max(2, S.baseLv || 1));   // a building grows up to the base level (level 2 always)
  const upCost = (id, lv) => { const b = K.UPG[id]; if (!b || typeof b !== 'object') return null; const c = {}; for (const k in b) c[k] = Math.ceil(b[k] * Math.pow(K.UPG.g, Math.max(0, lv - 1)) - 1e-9); return c; };
  const hordeIn = (S) => { if (!S || !S.radio) return null; const E = K.HORDE.every, d = S.day || 1; let nx = Math.max(E, Math.ceil(d / E) * E); if (nx === d && (S.hordeLast || 0) >= d) nx += E; return nx - d; };
  const hordeType = (k, u) => { let acc = 0; for (const [k0, ty, p] of [[4, 'fatty', 0.08], [3, 'spitter', 0.12], [2, 'stalker', 0.15], [1, 'runner', 0.2]]) { if (k < k0) continue; acc += p; if (u < acc) return ty; } return 'shambler'; };
  const hordeBosses = (k) => { const B = K.HORDE.bosses; if (k >= 5 && k % 5 === 0) return ['bertha', B[(k - 2) % B.length]];   // every 5th: Big Bertha and one of the season (willy.md §14.6)
    const n = k >= 6 ? 2 : k >= 2 ? 1 : 0; return Array.from({ length: n }, (_, j) => B[(k - 2 + j * 3) % B.length]); };
  const hordeSpot = (S, seed) => { const W = LV.WORLD; let x = W.x0 + 80, y = W.y0 + 220;
    for (let tr = 0; tr < 12; tr++) { const u = h1(seed + tr * 3.3), side = Math.floor(h1(seed * 1.7 + tr * 1.9) * 4);
      x = side === 0 ? W.x0 + 80 : side === 1 ? W.x1 - 80 : W.x0 + 80 + u * (W.x1 - W.x0 - 160);
      y = side === 2 ? W.y0 + 220 : side === 3 ? W.y1 - 60 : W.y0 + 220 + u * (W.y1 - W.y0 - 280); if (Math.hypot(x - S.x, y - S.y) > 900) break; }
    return [x, y]; };
  const hordeStart = (S, t) => { const k = (S.hordeN || 0) + 1, H = K.HORDE, F = K.FINALE; S.hordeLast = S.day || 1;
    if (S.finale === 1) { S.finale = 2; S.horde = { k: F.k, hpk: F.hpk, fin: 1, t0: t, sp: 0, n: F.n, broke: 0 }; S.ev.push({ k: 'horde', t, x: S.x, y: S.y - 200, hk: F.k, fin: 1 }); return; }   // the Great Broadcast (willy.md §14.5а)
    S.horde = { k, t0: t, sp: 0, n: H.n0 + H.nk * k, broke: 0 };
    S.ev.push({ k: 'horde', t, x: S.x, y: S.y - 200, hk: k }); };
  const hordeStep = (S, t, down) => { if (S.loc !== 'farm' || S.clearT == null || S.clearT < 0) return;
    if (!S.horde) { if (!down && farmPhase(S) === 'night' && (S.finale === 1 || hordeIn(S) === 0)) hordeStart(S, t); return; }
    const Hd = S.horde, H = K.HORDE, G = Hd.fin ? K.FINALE.groups : H.groups, HK = Hd.hpk || Hd.k;
    while (Hd.sp < G.length && t - Hd.t0 >= G[Hd.sp]) { const g = Hd.sp++, per = Math.floor(Hd.n / G.length), m = g === G.length - 1 ? Hd.n - per * (G.length - 1) : per, [cx, cy] = hordeSpot(S, Hd.k * 13.7 + g * 5.1);
      for (let j = 0; j < m; j++) { const a = h1(Hd.k * 3.1 + g * 7.3 + j * 1.7) * 6.283, r = 40 + 110 * h1(j * 2.3 + g), ty = hordeType(Hd.k, h1(Hd.k * 9.1 + g * 2.9 + j * 0.61));
        const z = mkZ({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7, kind: Math.floor(h1(j + g * 3.3) * 5), zone: -1, t: ty }, S.z.length);
        Object.assign(z, { night: 1, horde: 1, m: 'chase', t0: t }); z.hp *= 1 + H.hp * (HK - 1); collide(z, ztT(ty).r); S.z.push(z); } Hd.made = (Hd.made || 0) + m;
      if (g === 0) (Hd.fin ? ['bertha'] : hordeBosses(Hd.k)).forEach((bt, j) => { const T = ztT(bt), z = mkZ({ x: cx + (j ? 90 : -90), y: cy, kind: 3, zone: -1, t: bt }, S.z.length), hp = T.hp * bzmul().hp * (1 + H.bhp * (HK - 1));
        Object.assign(z, { boss: 1, horde: 1, night: 1, m: 'chase', t0: t, cd: {}, gcd: t + 1.5, hp, hp0: hp }); collide(z, T.r); S.z.push(z); });
      S.ev.push({ k: 'zcome', t, x: cx, y: cy }); }
    if (Hd.sp >= G.length && !S.z.some((z) => z.horde && alive(z))) hordeWon(S, t); };
  const hordeWon = (S, t) => { if (S.horde.fin) return seasonWon(S, t); const k = S.horde.k, H = K.HORDE, clean = !S.horde.broke; S.horde = null; S.hordeN = k;
    gainXP(S, H.xp0 + H.xpk * k, t); S.coins += H.coins * k; if (clean) cnt(S, 'hclean');
    S.ev.push({ k: 'hordewon', t, x: S.x, y: S.y - 200, hk: k, xp: H.xp0 + H.xpk * k, coins: H.coins * k }); airCrate(S, t + 3, 'horde'); };
  const hordeLost = (S, t) => { const k = S.horde.k, f = K.HORDE.steal, lost = {}, fin = S.horde.fin; S.horde = null; if (fin) S.finale = 0; else S.hordeN = k;
    for (const it of ['food', 'water']) { const q = Math.floor((S[it] || 0) * f); S[it] = (S[it] || 0) - q; lost[it] = q; }
    for (const it of MATS) { const q = Math.floor((S.store[it] || 0) * f); S.store[it] -= q; lost[it] = q; }
    S.z = S.z.filter((z) => !z.horde); return { k: 'hordelost', t, x: S.x, y: S.y - 200, hk: k, lost }; };
  /* season 1 won (willy.md §14.5а): XP, coins, a random Legendary, the full-screen banner; the daily tasks open */
  const seasonWon = (S, t) => { const F = K.FINALE, clean = !S.horde.broke; S.horde = null; S.finale = 0; S.season = 1; gainXP(S, F.xp, t); S.coins += F.coins; if (clean) cnt(S, 'hclean');
    if (GEAR) dropGear(S, S.x + 80, S.y + 10, t, (S.day || 1) * 41.3 + 7, 4, GEAR.SETS[Math.floor(h1((S.day || 1) * 2.9 + 0.31) * GEAR.SETS.length)].id);
    const M = mitchOf(S); if (M) say(S, t + 1, S.npc.indexOf(M), 'mitch_season');
    S.ev.push({ k: 'season', t: t + 1.5, x: S.x, y: S.y - 200, xp: F.xp, coins: F.coins }); S.seasonT = t + 1.5; dailyFill(S); };
  /* first-time tips (willy.md §14.5а): only new mechanics, one card at a time, never blocks */
  const tip = (S, k) => { S.tips = S.tips || {}; if (S.tips[k]) return; S.tips[k] = 1; (S.tipQ = S.tipQ || []).push(k); };
  const tipStep = (S, t) => { if (S.tip && t - S.tip.t < 6.5) return; S.tip = null; if (S.tipQ && S.tipQ.length && !S.menu) S.tip = { k: S.tipQ.shift(), t }; };
  const RAID6ORD = () => ((LOOT && LOOT.ORDER) || []).filter((id) => RAID6().includes(id));
  const partsIn = (S) => Object.values(S.parts || {}).filter((v) => v === 2).length;
  const partsSync = (S) => { for (const id of RAID6()) if ((S.bossK || {})[id] && !(S.parts || {})[id]) (S.parts = S.parts || {})[id] = 1; };   // old saves: a boss already beaten
  /* a radio crate (willy.md §14.6а): two materials straight into the storehouse, coins, maybe a piece of gear on the ground */
  const airCrate = (S, t, why) => { const L = Math.max(1, S.baseLv || 1), n = (S.crates = (S.crates || 0) + 1), r = (j) => h1(n * 7.31 + j * 2.17 + (S.day || 1) * 0.37);
    const AMT = { plank: 3 + L, nail: 2 + Math.floor(L / 2), scrap: 3 + Math.floor(L / 2), cloth: 2 + Math.floor(L / 3) }, ks = MATS.slice(), got = {};
    for (let j = 0; j < 2; j++) { const k = ks.splice(Math.floor(r(j) * ks.length), 1)[0]; S.store[k] += AMT[k]; got[k] = AMT[k]; }
    const coins = 10 + 5 * L; S.coins += coins; let gear = 0;
    if (GEAR && r(5) < K.CRATE.leg) { dropGear(S, S.x + 70, S.y + 10, t, n * 31.7 + 5, 4, GEAR.SETS[Math.floor(r(6) * GEAR.SETS.length)].id); gear = 2; }
    else if (GEAR && r(7) < K.CRATE.gear) { dropGear(S, S.x + 70, S.y + 10, t, n * 31.7 + 9, 1); gear = 1; }
    S.ev.push({ k: 'crate', t: t + 1.2, x: S.x, y: S.y - 200, why, got, coins, gear }); tip(S, 'crate'); return got; };
  /* daily tasks after season 1 (willy.md §14.6а): three at a time, the free places fill every morning, the pick depends on the day */
  const RAID6 = () => Object.keys(LOCS).filter((id) => !LOCS[id].home && LOCS[id].BOSS && ztT(LOCS[id].BOSS.t).boss);
  const seasonDone = (S) => !!(S.season || S.daily);   // the finale won (willy.md §14.5а); a save that already has daily tasks keeps them
  const DAILY = [{ id: 'dkill', n: 40 }, { id: 'dnight', key: 'k_night', n: 25 }, { id: 'dwater', key: 'st_water', n: 20 }, { id: 'dfood', key: 'st_food', n: 20 },
    { id: 'dplank', key: 'st_plank', n: 15 }, { id: 'dnail', key: 'st_nail', n: 10 }, { id: 'dcont', key: 'cont', n: 15 }, { id: 'dupg', key: 'upg', n: 1 },
    { id: 'dplv', key: 'plv', n: 2 }, { id: 'dresc', key: 'resc', n: 1 }, { id: 'dhorde', key: 'hclean', n: 1, when: (S) => { const h = hordeIn(S); return h != null && h <= 2; } }];
  const dailyFill = (S) => { if (!seasonDone(S)) return; const D = S.daily = S.daily || { list: [] }, day = S.day || 1; tip(S, 'daily');
    for (let slot = 0; D.list.length < 3 && slot < 40; slot++) { const q = DAILY[Math.floor(h1(day * 7.13 + slot * 3.71) * DAILY.length)];
      if (D.list.some((o) => o.id === q.id) || (q.when && !q.when(S))) continue;
      let key = q.key, loc = null; if (q.id === 'dkill') { const open = RAID6().filter((id) => !raidInfo(S, id).locked); if (!open.length) continue; loc = open[Math.floor(h1(day * 3.3 + slot) * open.length)]; key = 'k_' + loc; }
      D.list.push({ id: q.id, key, n: q.n, loc, base: (S.cnt || {})[key] || 0 }); } };
  const dailyProg = (S, o) => Math.max(0, Math.min(o.n, ((S.cnt || {})[o.key] || 0) - o.base));
  const DAILY_ROWS = [0, 1, 2].map((i) => ({ x: VIEW.W / 2 + 450, y: 540 + i * 116, w: 220, h: 84 }));
  const dailyTap = (S, inp, t) => { const D = S.daily; if (!D) return false; for (let i = 0; i < D.list.length; i++) { const o = D.list[i];
      if (inRect(inp, DAILY_ROWS[i]) && dailyProg(S, o) >= o.n) { D.list.splice(i, 1); airCrate(S, t, 'daily'); S.ev.push({ k: 'qdone', t, x: S.x, y: S.y }); return true; } } return false; };
  const beds = (S) => K.RADIO.beds0 + K.RADIO.bedsPer * ((S.built || {}).house ? ((S.blv || {}).house || 1) : 0);
  const workDo = (S, b, t) => { S.work = S.work || {};
    if (b.id === 'slot') { if (b.who && !b.pin) { S.work[b.who] = null; S.wsel = null; S.ev.push({ k: 'unassign', t, x: S.x, y: S.y }); return; }
      if (!b.who && !b.lock && !b.none) { if (S.wpick) { S.work[S.wpick] = b.job; S.ev.push({ k: 'assign', t, x: S.x, y: S.y, job: b.job }); S.wpick = null; S.wsel = null; } else S.wsel = S.wsel === b.job ? null : b.job; } return; }
    if (b.id === 'idle') { if (S.wsel && crew(S, S.wsel).length < slotsOf(S, S.wsel)) { S.work[b.who] = S.wsel; S.ev.push({ k: 'assign', t, x: S.x, y: S.y, job: S.wsel }); S.wsel = null; S.wpick = null; }
      else S.wpick = S.wpick === b.who ? null : b.who; } };
  const gainXP = (S, n, t) => { if (!S.lvl) S.lvl = 1; S.xp = (S.xp || 0) + n; S.ev.push({ k: 'xp', t, x: S.x, y: S.y - 200, n: Math.round(n) });
    while (S.lvl < K.HERO.maxLv && S.xp >= xpNeed(S.lvl)) { S.xp -= xpNeed(S.lvl); S.lvl++; S.pts = (S.pts || 0) + K.HERO.ptsPer; S.ev.push({ k: 'lvlup', t, x: S.x, y: S.y - 240, lv: S.lvl }); } };
  const MENU = () => ['resume', 'map', 'sound', 'music', 'blood', 'newgame'].map((id, i) => ({ id, x: VIEW.W / 2, y: VIEW.H / 2 - 230 + i * 102, w: 560, h: 86 }));
  const CONFIRM = [{ id: 'yes', x: VIEW.W / 2 - 220, y: VIEW.H / 2 + 120, w: 400, h: 96 }, { id: 'no', x: VIEW.W / 2 + 220, y: VIEW.H / 2 + 120, w: 400, h: 96 }];
  const inRect = (inp, b) => !!inp.click && Math.abs((inp.cx ?? -1e4) - b.x) < b.w / 2 && Math.abs((inp.cy ?? -1e4) - b.y) < b.h / 2;
  const ROUTES_BTN = { id: 'routes', x: VIEW.W / 2, y: VIEW.H - 116, w: 520, h: 104 };
  const routesOn = (S) => S.loc === 'farm' ? S.clearT >= 0 : S.ctx && S.ctx.k === 'map';
  const miniRect = (V) => { const MW = 360, Wd = V.WORLD, MH = Math.round(MW * (Wd.y1 - Wd.y0) / (Wd.x1 - Wd.x0)); return { x: VIEW.W - 110 - MW / 2, y: 24 + MH / 2, w: MW + 20, h: MH + 20, MW, MH }; };
  /* how much of a location is cleared (0..1), and whether the map lets you go there: the previous raid location ≥ UNLOCK */
  const clearedOf = (S, id) => { const zs0 = id === S.loc ? S.z : (S.away[id] || {}).z; if (!zs0) return 0; const zs = zs0.filter(counts); return zs.length ? zs.filter((z) => z.deadT >= 0).length / zs.length : 1; };
  const lockedBy = (S, id) => { const ord = (LOOT && LOOT.ORDER) || [], k = ord.indexOf(id); if (k <= 0) return null;
    const prev = ord.slice(0, k).reverse().find((q) => LOCS[q]); return prev && Math.max(clearedOf(S, prev), (S.best || {})[prev] || 0) < LOOT.K.UNLOCK ? prev : null; };   // once open, it stays open (§13j 6e)
  /* what the briefing shows about a location: danger tier, zombies left, cleared %, containers not yet searched, loot focus */
  const raidInfo = (S, id) => { const V = LOCS[id], a = id === S.loc ? S : S.away[id], total = V.ZS.length;
    const alive = a && a.z ? a.z.filter((z) => z.deadT < 0 && counts(z)).length : total, cont = a && a.cont && a.cont.length === V.CONT.length ? a.cont : null;
    const f = (LOOT && LOOT.FOCUS[id]) || {}, focus = Object.keys(f).sort((p, q) => f[q] - f[p]).slice(0, 3);
    return { id, name: V.name, tier: V.tier || 0, total, alive, pct: Math.round(clearedOf(S, id) * 100), cont: V.CONT.length,
      contLeft: cont ? cont.filter((c) => c.brokeT < 0).length : V.CONT.length, focus, locked: lockedBy(S, id), visited: !!a,
      boss: V.BOSS && ztT(V.BOSS.t).boss ? { t: V.BOSS.t, dead: !!(S.bossK || {})[id] } : null }; };
  function enterLoc(S, id) {
    const V = LOCS[id]; rescueLeave(S); S.away[S.loc] = { z: S.z.filter((z) => !z.night && !z.minion && !z.evz), loot: S.loot.filter((l) => l.got < 0), gas: S.gas, splats: S.splats, cont: S.cont };
    S.loc = id; LV = V; const a = S.away[id];
    if (!V.home) S.trip = (S.trip || 0) + 1;                               // a new raid: loot seeds and restocks follow the trip number
    Object.assign(S, { rt0: V.home ? null : S.t, duskE: 0, nightE: 0, rfT: 0 });   // the raid clock (willy.md §13j 6b): a new day on every trip
    if (a) { const T0 = S.t - 60, past = (v) => (v > S.t ? T0 : v);   // saves from before the one-clock fix (respawn): stamps from the future go to the past
      for (const c of a.cont || []) if (c) { c.brokeT = past(c.brokeT); c.hitT = past(c.hitT); } for (const l of a.loot || []) l.t0 = past(l.t0);
      for (const sp of a.splats || []) sp[2] = past(sp[2]); if (a.gas) a.gas = a.gas.map(past); Object.assign(S, a); }
    else Object.assign(S, { z: V.ZS.map(mkZ), loot: [], gas: V.GAS.map(() => -1), splats: [], cont: mkCont(V) });
    if (!S.cont || S.cont.length !== V.CONT.length) S.cont = mkCont(V);
    { const B = mkBoss(S, V); if (B) S.z = S.z.concat([B]); }
    /* ~35 % of the killed zombies are back at their spots on a new trip (willy.md §13j 6e): full HP, own type, crawlers under the ground */
    if (a && !V.home && RAID && RAID.RETURN) { const sd = LOOT ? LOOT.sid(id) * 0.017 : id.length;
      S.z.forEach((z) => { if (z.deadT < 0 || z.boss || z.night || z.minion || h1(sd + z.i * 7.7 + S.trip * 13.1 + 0.41) >= RAID.RETURN) return; const T = ztT(z.t);
        Object.assign(z, { x: z.hx, y: z.hy, hp: T.hp * zmul().hp, deadT: -1, m: T.wake ? 'under' : 'idle', t0: 0, kx: 0, ky: 0, hitT: -9, lt: 0, back: 1 }); }); }
    if (a && LOOT) S.cont.forEach((c, i) => { if (c.brokeT >= 0 && LOOT.restocks(id, i, S.trip)) Object.assign(c, { hp: CT(V.CONT[i][0]).hp || 0, brokeT: -1, srch: 0, rs: 1 }); });   // someone left stuff (×0.6)
    delete S.away[id];
    S.thr = S.thr || {}; for (const o of S.thrown || []) if (THR && THR.T[o.k]) S.thr[o.k] = Math.min(THR.T[o.k].max, (S.thr[o.k] || 0) + 1);   // still in the air when the truck left: back on the belt (willy.md §13aa)
    const [x, y] = V.START; Object.assign(S, { x, y, fl: 1, lift: 0, stair: 0, vx: 0, vy: 0, b: [], spit: [], clouds: [], lobs: [], thrown: [], pools: [], rule: null, relT: 0, cam: [x - VIEW.W / 2, y - VIEW.H / 2], camV: [0, 0] });
    Object.assign(S.dog, { x: x - 90, y: y + 40, vx: 0, vy: 0, m: 'follow', fl: 1, lift: 0, stair: 0 });   // the dog too starts on the ground floor (willy.md §13ac)
    if (!V.home && RES && (h1((LOOT ? LOOT.sid(id) : id.length) * 0.013 + S.trip * 7.31 + 0.77) < RES.chance || (S.sos && S.sos.loc === id))) startRescue(S, V); }   // an SOS call: someone is surely there (willy.md §14.4а)
  const canPay = (st, cost) => Object.keys(cost).every((k) => (st[k] || 0) >= cost[k]);
  const pay = (st, cost) => { for (const k in cost) st[k] -= cost[k]; };
  /* what the base can spend (willy.md §13ac): on the farm the storehouse and the backpack together; the storehouse pays first */
  const baseHave = (S) => { if (S.loc !== 'farm') return S.store; const o = Object.assign({}, S.store); for (const k in S.bag || {}) o[k] = (o[k] || 0) + (S.bag[k] || 0); return o; };
  const payBase = (S, cost) => { for (const k in cost) { const a = Math.min(cost[k], S.store[k] || 0); S.store[k] = (S.store[k] || 0) - a; if (cost[k] > a && S.loc === 'farm') S.bag[k] -= cost[k] - a; } };

  /* saves from the build whose death restarted the clock at 0 (willy.md §13ac): stamps lie in the future and never come due
     (the CLEARED banner stays up, zombies freeze mid-swing). Move the clock past the latest stamp once per load. */
  const fixClock = (S) => { let m = -1e9; const f = (v) => { if (typeof v === 'number' && isFinite(v) && v > m) m = v; };
    f(S.clearT); f(S.hurtT); f(S.healT); f(S.shotT); f(S.swingT); f(S.thrT); if (S.fixJob) f(S.fixJob.t0);
    for (const b of Array.isArray(S.buildT) ? S.buildT : []) f(b.t0);
    const zs = (A) => { for (const z of A || []) { f(z.t0); f(z.hitT); f(z.deadT); } }, ls = (A) => { for (const l of A || []) f(l.t0); };
    zs(S.z); ls(S.loot); for (const k in S.away || {}) { zs(S.away[k].z); ls(S.away[k].loot); }
    if (m > S.t + 1) S.t = m + 1; };
  function step(S, inp) {
    if (!S.clk) { fixClock(S); S.clk = 1; }
    const t = S.t + DT;
    if (S.seasonT != null && t > S.seasonT + 1 && inp.click) { S.seasonT = null; inp = {}; }   // SEASON 1 COMPLETE (willy.md §14.5а): a tap closes it, and only that
    if (S.bank > 0) { S.coins += S.bank; S.bank = 0; }   // old saves: the unspendable bank joins the purse (willy.md §13aa)
    LV = LOCS[S.loc] || FARM;
    GONE = S.clean || null;
    if (LV === FARM && S.loc === 'farm') {   // saves from before the bigger farm (willy.md §13p): the new zombies and the furniture join in
      for (let i = S.z.length; i < FARM.ZS.length; i++) S.z.push(mkZ(FARM.ZS[i], i));
      if (S.cont) for (let i = S.cont.length; i < FARM.CONT.length; i++) S.cont.push(mkCont({ CONT: [FARM.CONT[i]] })[0]); }
    if (S.splats && S.splats.length && (t - S.splats[0][2] > K.SPLAT || S.splats.some((q) => q[2] > t))) S.splats = S.splats.filter((q) => q[2] <= t && t - q[2] <= K.SPLAT);
    if (ED && (S.lay || LV.__layK)) ED.apply(S, LV);   // the player's layout (willy.md §13yc)
    if (LV === FARM) for (const p of FARM.PLOTS) { const q = S.plotPos && S.plotPos[p.id]; p.x = q ? q[0] : p.x0; p.y = q ? q[1] : p.y0; }
    if (LV === FARM) syncDyn(S, FARM.PLOTS);
    EXTRA = S.loc === 'farm' ? LV.PLOTS.filter((p) => S.built[p.id] && !p.flat && !BGEO.some((g) => g.plot === p.id)).map((p) => ({ x: p.x, y: p.y - 10, r: p.r || 85 })) : [];
    if (S.loc === 'farm' && S.fence) LV.FENCE.forEach((f, i) => { if (S.fence[i] && S.fence[i].hp > 0) EXTRA.push(fencePoly(f)); });   // standing fence sections block everyone
    if (LV.CONT.length && S.cont) LV.CONT.forEach(([type, x, y], i) => { if (S.cont[i] && !CT(type).furn && (S.cont[i].brokeT < 0 || CT(type).search)) { EXTRA.push({ x, y: y - 8, r: CT(type).r });   // intact containers and cars block the way
      if (type === 'car') for (const [dx, dy, r] of CAR_BODY) EXTRA.push({ x: x + dx, y: y + dy, r }); } });   // a car's whole body, not only its front: nobody stands on the roof (willy.md §13aa)
    if (S.travel) { const a = t - S.travel.t0;                             // loading screen: the world waits
      if (!S.travel.done && a >= 1.0) { S.travel.done = 1; enterLoc(S, S.travel.to); }
      if (a >= 2.4) S.travel = null; S.t = t; S.steps++; return S; }
    if (S.edit && ED) { ED.step(S, inp, t); if (LV === FARM) syncDyn(S, FARM.PLOTS); S.steps++; return S; }   // the editor: the world waits (willy.md §13yc)
    if (S.menu) {                                                           // frozen: time does not move while a menu is open
      if (S.menu === 'pause') { for (const b of MENU()) if (inRect(inp, b)) {
          if (b.id === 'resume') S.menu = null; else if (b.id === 'map') S.menu = 'bigmap'; else if (b.id === 'newgame') S.menu = 'confirm';
          else if (b.id === 'blood') S.blood = S.blood === 'slime' ? 'red' : 'slime';
          else if (b.id === 'sound') S.sound = S.sound === 0 ? 1 : 0; else if (b.id === 'music') S.music = S.music === 0 ? 1 : 0; }
        if (inp.menuKey) S.menu = null; }
      else if (S.menu === 'shop') { let hit = false; for (const b of SHOP_ROWS(S)) if (inRect(inp, b)) { shopDo(S, b, t); hit = true; break; }
        if (!hit && (inRect(inp, SHOP_CLOSE) || inp.menuKey)) S.menu = null; }
      else if (S.menu === 'workers') { let hit = false; for (const b of WORK_ROWS(S)) if (inRect(inp, b)) { workDo(S, b, t); hit = true; break; }
        if (!hit && (inRect(inp, WORK_CLOSE) || inp.menuKey || inp.workKey)) { S.menu = null; S.wsel = S.wpick = null; } }
      else if (S.menu === 'quests') { if (inp.click && qReady(S) && inRect(inp, QCLAIM)) claimQ(S, t); else if (inp.click && dailyTap(S, inp, t)) { /* a radio crate */ } else if (inp.click || inp.menuKey || inp.questKey) S.menu = null; }
      else if (S.menu === 'hero') { S.heroScroll = Math.max(0, Math.min(heroMaxScroll(), (S.heroScroll || 0) + (inp.scroll || 0) + (inp.wheel || 0) * HERO_STEP));
        for (const b of HERO_ROWS(S)) if (b.vis && inRect(inp, b) && (S.pts || 0) > 0 && ((S.stats || {})[b.id] || 0) < K.HERO.cap) {   // own points only: worn gear never gets baked in (willy.md §13aa)
          S.stats = S.stats || {}; S.stats[b.id] = (S.stats[b.id] || 0) + 1; S.pts--; if (b.id === 'health' && S.hp > 0) S.hp += K.HERO.per.health; S.ev.push({ k: 'statup', t, x: S.x, y: S.y, id: b.id }); }
        if (inRect(inp, HERO_CLOSE) || inp.menuKey || inp.heroKey) S.menu = null; }
      else if (S.menu === 'gear') { const U = GEAR_UI;   // the equipment window (willy.md §13w)
        for (const sl in U.worn) if (inRect(inp, U.worn[sl])) S.gsel = S.gear[sl] ? { w: 'worn', s: sl } : null;
        U.pocket.forEach((r, i) => { if (inRect(inp, r)) S.gsel = S.pocket[i] ? { w: 'pocket', i } : null; });
        if (atBase(S)) U.stash.forEach((r, i) => { if (inRect(inp, r)) S.gsel = S.stash[i] ? { w: 'stash', i } : null; });
        for (const b of [U.wear, U.move, U.scrap]) if (inRect(inp, b)) gearDo(S, b, t);
        if (inRect(inp, U.close) || inp.menuKey || inp.gearKey) { S.menu = null; S.gsel = null; } }
      else if (S.menu === 'bag') { const list = bagList(S);
        { const n = bagCap(S).slots; for (let i = 0; i < n; i++) if (inRect(inp, BAG_SLOT(i, n))) S.bagSel = list[i] ? i : -1; }
        const sel = list[S.bagSel];
        if (sel && inRect(inp, BAG_DROP)) { S.bag[sel.k] -= sel.n; S.loot.push({ id: S.lid++, k: sel.k, n: sel.n, x: S.x, y: S.y, x1: S.x + 50 * S.faceX, y1: S.y + 30, t0: t, got: -1, by: 0, hold: 1 });
          S.ev.push({ k: 'dropped', t, x: S.x, y: S.y - 120, item: sel.k, n: sel.n }); S.bagSel = -1; }
        else if (inRect(inp, BAG_UP)) { const nx = bagNext(S);   // sew a bigger bag from the barn's stock
          if (S.loc !== 'farm' || !nx) {} else if (canPay(baseHave(S), nx.cost)) { payBase(S, nx.cost); S.bagLv = (S.bagLv || 0) + 1; S.ev.push({ k: 'bagup', t, x: S.x, y: S.y - 160, lv: S.bagLv + 1 }); }
          else S.ev.push({ k: 'need', t, x: S.x, y: S.y - 160 }); }
        else if (inRect(inp, BAG_CLOSE) || inp.menuKey || inp.bagKey) S.menu = null; }
      else if (S.menu === 'build') { for (const b of BUILD_ROWS(S)) if (inRect(inp, b)) {
          if (!canPay(baseHave(S), b.p.cost) || (S.buildT || []).length) { S.ev.push({ k: (S.buildT || []).length ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); S.menu = null; break; }   // say why (willy.md §13ac)
          S.place = Object.assign({ id: b.id }, ghostAt(S, b.p)); S.menu = null; }
        if (inRect(inp, BUILD_CLOSE) || inp.menuKey) S.menu = null; }
      else if (S.menu === 'bigmap') { if (inRect(inp, ROUTES_BTN) && routesOn(S)) {
        S.menu = null; S.mapOpen = 1; S.brief = null; S.ev.push({ k: 'map', t, x: S.x, y: S.y });
      } else if (inp.click || inp.menuKey || inp.mapKey) S.menu = null; }
      else if (S.menu === 'confirm') { if (inRect(inp, CONFIRM[0])) { S.newGame = 1; S.menu = null; } else if (inRect(inp, CONFIRM[1]) || inp.menuKey) S.menu = 'pause'; }
      return S; }
    if (S.place && inp.menuKey) { S.place = null; return S; }   // Esc cancels placing a building (willy.md §13ac)
    if (!S.mapOpen && !S.travel && (tapped(inp, PAUSE_BTN) || inp.menuKey)) { S.menu = 'pause'; return S; }
    const up = S.hp > 0;   // a fallen hero opens no HERO / BAG / GEAR / TASKS (a Health point would lift him: willy.md §13ac)
    if (up && !S.mapOpen && !S.travel && (tapped(inp, LV_BTN) || inp.heroKey)) { S.menu = 'hero'; S.heroScroll = 0; return S; }
    if (up && !S.mapOpen && !S.travel && (tapped(inp, controlsFor(S).bag) || inp.bagKey)) { S.menu = 'bag'; S.bagSel = -1; return S; }
    if (up && GEAR && !S.mapOpen && !S.travel && (tapped(inp, controlsFor(S).gear) || inp.gearKey)) { S.menu = 'gear'; S.gsel = null; S.pocket = S.pocket || []; S.stash = S.stash || []; S.gear = S.gear || {}; return S; }
    if (up && !S.mapOpen && !S.travel && buildOn(S) && (tapped(inp, BUILD_BTN) || inp.buildKey)) { S.menu = 'build'; return S; }
    if (editOn(S) && (tapped(inp, EDIT_BTN) || inp.editKey)) { ED.enter(S); return S; }
    if (up && workOn(S) && (tapped(inp, WORK_BTN) || inp.workKey)) { S.menu = 'workers'; S.wsel = null; S.wpick = null; S.ev.push({ k: 'menu', t, x: S.x, y: S.y }); return S; }   // WORKERS (willy.md §14.3а)
    if (up && !S.mapOpen && !S.travel && (inRect(inp, QUEST_PANEL) || inp.questKey)) { if (!(inp.click && claimQ(S, t))) S.menu = 'quests'; return S; }   // a finished task: the tap claims it
    if (!S.mapOpen && !S.travel && (inRect(inp, miniRect(LV)) || inp.mapKey)) { S.menu = 'bigmap'; return S; }
    if (S.mapOpen) { const go = (id) => { if (S.horde) { S.mapOpen = 0; S.brief = null; S.ev.push({ k: 'hordeno', t, x: S.x, y: S.y - 200 }); return; } S.mapOpen = 0; S.brief = null; S.travel = { to: id, t0: t }; S.ev.push({ k: 'travel', t, x: S.x, y: S.y, to: id }); };
      if (S.brief) {                                                         // the briefing: GO (key 6) or BACK (key 5)
        if (inRect(inp, BRIEF.go) || inp.slot === 6) { if (lockedBy(S, S.brief)) S.ev.push({ k: 'locked', t, x: S.x, y: S.y, id: S.brief }); else go(S.brief); }
        else if (inRect(inp, BRIEF.back) || inp.slot === 5) S.brief = null; }
      else if (tapped(inp, MAP_CLOSE) || inp.slot === 5) S.mapOpen = 0;
      else for (const c of mapCards()) if (c.id !== S.loc && tapped(inp, c)) {
        if (LOCS[c.id].home) go(c.id);                                        // home: no briefing
        else if (pinMode) { S.brief = c.id; S.ev.push({ k: 'brief', t, x: S.x, y: S.y, id: c.id }); }
        else if (lockedBy(S, c.id)) S.ev.push({ k: 'locked', t, x: S.x, y: S.y, id: c.id });
        else go(c.id);
        break; }
      if (S.mapOpen) return S;   // the county map and the briefing are a menu too: the world waits while you read (willy.md §13aa)
      inp = {}; }
    // delayed chain explosions
    for (const e of S.ev) if (e.k === 'chain' && !e.done && t >= e.t) { e.done = 1; explode(S, e.j, t); }
    if (S.freeze > 0) { S.freeze -= DT; S.t = t; S.steps++; return S; }
    const down = S.hp <= 0;
    // ---- hero: analog stick (or keys at full deflection), slower while firing ----
    let jx = inp.jx, jy = inp.jy;
    if (jx === undefined) { jx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0); jy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0); }
    let jl = Math.hypot(jx, jy); if (jl > 1) { jx /= jl; jy /= jl; jl = 1; } if (jl < 0.15 || down) { jx = jy = 0; jl = 0; }
    const placing = !!S.place;   // placing a building takes the whole input: no hidden context buttons, no fire, no slots (willy.md §13uf)
    if (S.place) { const pl = S.place, p = LOCS.farm.PLOTS.find((q) => q.id === pl.id);   // placing a building: the stick moves its ghost, the hero waits
      if (S.loc !== 'farm' || down || !p || S.built[pl.id]) S.place = null;
      else { pl.x += jx * 760 * DT; pl.y += jy * 760 * DT;
        if (inp.press && inp.px != null) { if (!pl.dr) pl.dr = [pl.x - (S.cam[0] + inp.px), pl.y - (S.cam[1] + inp.py)]; pl.x = S.cam[0] + inp.px + pl.dr[0]; pl.y = S.cam[1] + inp.py + pl.dr[1];
          pl.ex = [inp.px < 140 ? -1 : inp.px > VIEW.W - 140 ? 1 : 0, inp.py < 140 ? -1 : inp.py > VIEW.H - 140 ? 1 : 0]; } else pl.dr = null;   // or drag it with a finger: it stays under the finger while the camera moves
        if (pl.M == null) pl.M = Math.max(700, Math.hypot(pl.x - S.x, pl.y - S.y) + 400);   // the leash reaches past its plot
        const dx = pl.x - S.x, dy = pl.y - S.y, d = Math.hypot(dx, dy), M = pl.M;
        if (d > M) { pl.x = S.x + dx / d * M; pl.y = S.y + dy / d * M; } jx = jy = 0; jl = 0; pl.ok = placeOk(S, pl.id, pl.x, pl.y);
        if (tapped(inp, CANCEL_BTN) || inp.menuKey) S.place = null;
        else if ((tapped(inp, PLACE_BTN) || inp.slot === 5) && pl.ok && canPay(baseHave(S), p.cost) && !(S.buildT || []).length) {
          payBase(S, p.cost); S.plotPos = Object.assign({}, S.plotPos, { [p.id]: [Math.round(pl.x), Math.round(pl.y)] }); p.x = Math.round(pl.x); p.y = Math.round(pl.y);
          S.buildT.push({ id: p.id, t0: t, x: p.x, y: p.y, dur: (p.bt || 3) / buildK(S) }); S.ev.push({ k: 'build', t, x: p.x, y: p.y }); S.place = null; S.camHold = { x: p.x, y: p.y, t1: t + 1.6 }; } } }
    if (placing) inp = { jx: 0, jy: 0 };
    const fire = !down && !((S.floor || 1) > 1 || S.climb) && firePressed(inp); S.firing = fire ? 1 : 0;
    // quick slots and reload: a tap on the button, or keys 1 medkit, 2 food, 3 reload
    if (!down && (tapped(inp, controlsFor(S).med) || inp.slot === 1) && S.med > 0 && S.hp < maxHP(S)) { S.med--; const mh = medHeal(S); S.hp = Math.min(maxHP(S), S.hp + mh); S.healT = t;
      S.ev.push({ k: 'heal', t, x: S.x, y: S.y - 90, n: mh }); }
    if (!down && (tapped(inp, controlsFor(S).band) || inp.slot === 8) && (S.band || 0) > 0 && (S.hp < maxHP(S) || S.bleed > t)) { S.band--; S.hp = Math.min(maxHP(S), S.hp + bandHeal(S)); S.bleed = 0; S.healT = t;   // a bandage: +10 and the bleeding stops (willy.md §13v)
      S.ev.push({ k: 'heal', t, x: S.x, y: S.y - 90, n: bandHeal(S), band: 1 }); }
    if (S.bleed > t && S.hp > 1 && !down) { S.hp = Math.max(1, S.hp - K.BLEED.dps * DT); if (Math.floor(t * 2.5) !== Math.floor((t - DT) * 2.5)) S.ev.push({ k: 'drip', t, x: S.x + (h1(t * 7.7) - 0.5) * 30, y: S.y - 50 }); }   // bleeding: never below 1 HP
    if (!down && (tapped(inp, controlsFor(S).food) || inp.slot === 2) && S.food > 0) { S.food--; const fx = SFX(S), fh = K.FOOD.heal * (fx.foodK || 1); S.hp = Math.min(maxHP(S), S.hp + fh);   // the Farmer set: food heals double, the buff lasts longer
      S.mob = Math.min(K.MOB, S.mob + K.FOOD.mob); S.buffT = t + K.FOOD.buff * (fx.buffK || 1); S.healT = t; S.ev.push({ k: 'eat', t, x: S.x, y: S.y - 90, n: fh }); }
    if (!down && (tapped(inp, BTN.reload) || inp.slot === 3) && S.relT <= 0 && S.wpn !== 'bat' && canReload(S, FA(S))) startReload(S, t, FA(S));
    if (S.relT > 0) { S.relT -= DT; if (S.relT <= 0) { S.relT = 0;
      if (S.relW === 'sg') { const n = Math.min(K.SG.mag - S.sgAmmo, S.shells); S.sgAmmo += n; S.shells -= n; } else S.ammo = GK('gun', S).mag;
      S.ev.push({ k: 'reloaded', t, x: S.x, y: S.y - 80 }); } }
    const sp = K.RUN * (1 + K.HERO.per.agility * stat(S, 'agility')) * (fire ? K.FIRE_SLOW : 1) * (t < S.buffT ? K.FOOD.run : 1) * (t < (S.dodgeT || -9) ? SFX(S).dodgeRun || 1 : 1), tx = jx * sp, ty = jy * sp;
    const app = (v, tgt) => { const a = (Math.abs(tgt) > Math.abs(v) ? K.ACC : K.DEC) * DT; return v < tgt ? Math.min(tgt, v + a) : Math.max(tgt, v - a); };
    S.vx = app(S.vx, tx); S.vy = app(S.vy, ty);
    if (S.climb || (S.floor || 1) > 1) floorStep(S, t); else { S.x += S.vx * DT; S.y += S.vy * DT; collide(S, K.R, 1); clampW(S); if (HOUSE && LV.HOUSES) HOUSE.track(LV, S); }
    if (!S.climb) stairCheck(S, t);
    fogStep(S);
    const moved = Math.hypot(S.vx, S.vy) * DT;
    if (moved > 0.05) { const b = Math.floor(S.dist / 70); S.dist += moved; if (Math.floor(S.dist / 70) !== b) S.ev.push({ k: 'step', t, x: S.x, y: S.y }); }
    /* weapon swap: SWAP button or key 4 (willy.md §8a) */
    if (!down && (tapped(inp, BTN.swap) || inp.slot === 4)) { S.wpn = S.wpn === 'gun' ? (S.hasSg ? 'sg' : 'bat') : S.wpn === 'sg' ? 'bat' : 'gun'; S.relT = 0; S.ev.push({ k: 'swap', t, x: S.x, y: S.y - 150, w: S.wpn }); }
    /* throwables (willy.md §13y): THROW (key T) at the thickest crowd in reach; the arrow (key Q) picks the next kind on the belt */
    if (THR && !down) { const has = (k) => ((S.thr || {})[k] || 0) > 0, ks = THR.KINDS;
      if ((tapped(inp, BTN.tnext) || inp.thrNext) && ks.some(has)) { let i = ks.indexOf(S.thrSel); for (let j = 1; j <= ks.length; j++) { const k = ks[(i + j) % ks.length]; if (has(k)) { S.thrSel = k; break; } }
        S.ev.push({ k: 'thrsel', t, x: S.x, y: S.y - 170, tk: S.thrSel }); }
      if (!has(S.thrSel)) S.thrSel = ks.find(has) || S.thrSel;
      if ((tapped(inp, BTN.throw) || inp.thrKey) && has(S.thrSel) && t - (S.thrT || -9) > 0.35 && !((S.floor || 1) > 1 || S.climb)) { const k = S.thrSel, TT = THR.T[k];
        const zs = S.z.filter((z) => alive(z) && !hidden(z) && z.m !== 'under' && (z.fl || 1) === (S.fl || 1) && !wallBetween(S, S.x, S.y, z.x, z.y)), A = THR.aim(zs, S.x, S.y, TT.r, S.faceX), o = { x: A.x, y: A.y }; collide(o, 12); clampW(o);
        S.thr[k]--; S.thrT = t; const d = Math.hypot(o.x - S.x, o.y - S.y); S.faceX = o.x >= S.x ? 1 : -1;
        S.thrown.push({ k, x0: S.x + S.faceX * 30, y0: S.y, x1: o.x, y1: o.y, t0: t, dur: THR.fly(d), st: 'fly', tf: 0, fl: S.fl || 1 });
        S.ev.push({ k: 'throw', t, x: S.x, y: S.y - 90, tk: k, f: S.faceX }); if (!has(k)) S.thrSel = ks.find(has) || k; } }
    const batMode = S.wpn === 'bat';
    // ---- shooting: only while FIRE is held; auto-aim the nearest zombie in range ----
    S.fireCD = Math.max(0, S.fireCD - DT);
    const fw = FA(S), G = GK(fw, S), fc = condOf(S, fw), am = fw === 'sg' ? S.sgAmmo : S.ammo;
    const tgt = fire && !batMode ? nearestZ(S, S.x, S.y - 50, G.range) : null;
    /* no zombie in range: FIRE aims at the nearest intact container instead (willy.md §13j: break it with a shot) */
    const ctg = fire && !batMode && !tgt && LV.CONT.length ? nearestC(S, S.x, S.y, G.range * 0.7) : -1;
    if (tgt) { S.aim = Math.atan2(tgt.y - 50 - (S.y - 50), tgt.x - S.x); S.faceX = Math.cos(S.aim) >= 0 ? 1 : -1; }
    else if (ctg >= 0) { const [ty, cx, cy] = LV.CONT[ctg]; S.aim = Math.atan2(cy - CT(ty).h * 0.45 - (S.y - 62), cx - S.x); S.faceX = Math.cos(S.aim) >= 0 ? 1 : -1; }
    else if (Math.abs(S.vx) > 30) S.faceX = Math.sign(S.vx);
    if (Math.hypot(S.vx, S.vy) > 30) look8(S, Math.atan2(S.vy, S.vx));   /* where Willy looks (8 directions, willy.md §13uh) */
    /* bat: swings by itself at a zombie in reach; with the bat in hand FIRE swings it (at a zombie a bit further, or into the air) */
    S.batCD = Math.max(0, S.batCD - DT);
    if (!down && S.batCD <= 0 && t - S.swingT > K.BAT.swing) { const z = nearestZ(S, S.x, S.y, K.BAT.reach * (batMode && fire ? 1.4 : 1));
      const ci = !z && batMode && fire && LV.CONT.length ? nearestC(S, S.x, S.y, K.BAT.reach * 1.4) : -1;   // no zombie: smash the container in reach
      if (z || (batMode && fire)) { S.swingT = t; S.swHit = 0; S.swZ = z ? S.z.indexOf(z) : -1; S.swC = ci; S.batCD = K.BAT.cd;
        S.swAim = z ? Math.atan2(z.y - S.y, z.x - S.x) : ci >= 0 ? Math.atan2(LV.CONT[ci][2] - S.y, LV.CONT[ci][1] - S.x) : S.look !== undefined ? S.look : (S.faceX > 0 ? 0 : Math.PI); S.faceX = Math.cos(S.swAim) >= 0 ? 1 : -1; look8(S, S.swAim); } }
    if (!S.swHit && t - S.swingT >= K.BAT.wind) { S.swHit = 1; const z = S.z[S.swZ];
      if (z && alive(z) && Math.hypot(z.x - S.x, (z.y - S.y) * 1.15) < K.BAT.reach * (batMode ? 1.4 : 1) + 25) {
        const fx = SFX(S); hurtZ(S, z, K.BAT.dmg * wK(S, 'bat') * (0.6 + 0.4 * S.batCond) * accK(S, 0) * (fx.batDmg || 1), z.x - S.x, z.y - S.y, K.BAT.kb * (fx.batKb || 1), t, critOf(S, 0));
        if (fx.batHeal) S.hp = Math.min(maxHP(S), S.hp + fx.batHeal); S.batCond = Math.max(0, S.batCond - 1 / K.BAT.wear);
        S.ev.push({ k: 'bat', t, x: (S.x + z.x) / 2, y: (S.y + z.y) / 2 - 70, f: S.faceX }); }
      else if (S.swC >= 0 && S.cont[S.swC] && S.cont[S.swC].brokeT < 0) { const [ty, cx, cy] = LV.CONT[S.swC];
        if (Math.hypot(cx - S.x, (cy - S.y) * 1.15) - CT(ty).r < K.BAT.reach * 1.4 + 25) {
          hitCont(S, S.swC, K.BAT.dmg * wK(S, 'bat') * (0.6 + 0.4 * S.batCond) * (LOOT ? LOOT.K.BAT : 1) * (SFX(S).batDmg || 1), t); S.batCond = Math.max(0, S.batCond - 1 / K.BAT.wear);
          S.ev.push({ k: 'bat', t, x: (S.x + cx) / 2, y: (S.y + cy) / 2 - 60, f: S.faceX }); } } }
    const swinging = t - S.swingT < K.BAT.swing;
    if (swinging) S.faceX = Math.cos(S.swAim) >= 0 ? 1 : -1;
    if (fire && !batMode && S.fireCD <= 0 && S.relT <= 0 && am <= 0) { if (canReload(S, fw)) startReload(S, t, fw);
      else if (t - S.emptyT > 1) { S.emptyT = t; S.ev.push({ k: 'empty', t, x: S.x, y: S.y - 150 }); } }   // shotgun without shells
    const FL = !batMode && fw === 'gun' && G.flame, hot = FL && t < (S.ohT || -9);   // the flamethrower (willy.md §13x): heat builds while it burns
    if (FL) { if (fire && !hot && !swinging) { S.heat = (S.heat || 0) + DT; if (S.heat >= G.flame.heat) { S.heat = 0; S.ohT = t + G.flame.cool; S.ev.push({ k: 'overheat', t, x: S.x, y: S.y - 150 }); } } else S.heat = Math.max(0, (S.heat || 0) - 1.5 * DT); }
    if (FL) { if (fire && !hot && !swinging && S.fireCD <= 0) { const a0 = tgt || ctg >= 0 ? S.aim : S.look !== undefined ? S.look : (S.faceX > 0 ? 0 : Math.PI), F = G.flame; S.aim = a0; look8(S, a0); S.fireCD = 1 / G.rate; S.shotT = t; S.shots++;
        S.cond = Math.max(0, S.cond - 1 / G.wear); const dmg = G.dmg * wK(S, 'gun') * (0.6 + 0.4 * fc) * accK(S, 0);
        for (const z of S.z) { if (!alive(z) || hidden(z)) continue; const ddx = z.x - S.x, ddy = (z.y - S.y) * 1.15, dd = Math.hypot(ddx, ddy); if (dd > G.range + 20) continue;
          let da = Math.atan2(ddy, ddx) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > F.cone && dd > 60) continue;
          if ((z.fl || 1) !== (S.fl || 1) || wallBetween(S, S.x, S.y, z.x, z.y)) continue;   // the flame stops at walls and floors (willy.md §13ac)
          hurtZ(S, z, dmg, ddx, ddy, G.kb, t, 0); z.burnT = t + F.burnDur; }
        for (let ci = 0; ci < LV.CONT.length; ci++) { const [ty, cx, cy] = LV.CONT[ci], c = S.cont[ci]; if (!CT(ty).hp || !c || c.brokeT >= 0) continue; const ddx = cx - S.x, ddy = (cy - S.y) * 1.15, dd = Math.hypot(ddx, ddy);
          let da = Math.atan2(ddy, ddx) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); if (dd < G.range && Math.abs(da) < F.cone && !wallBetween(S, S.x, S.y, cx, cy - 8)) hitCont(S, ci, dmg * 0.6, t); }
        for (let g = 0; g < LV.GAS.length; g++) if (S.gas[g] < 0) { const ddx = LV.GAS[g][0] - S.x, ddy = (LV.GAS[g][1] - S.y) * 1.15, dd = Math.hypot(ddx, ddy); let da = Math.atan2(ddy, ddx) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); if (dd < G.range && Math.abs(da) < F.cone && !wallBetween(S, S.x, S.y, LV.GAS[g][0], LV.GAS[g][1])) explode(S, g, t); }
        S.ev.push({ k: 'flame', t, x: S.x + Math.cos(a0) * 50, y: S.y - 62 + Math.sin(a0) * 26, a: a0 }); noise(S, S.x, S.y, NOISE && NOISE.gun * G.quiet, t); } }
    else if (fire && !batMode && !swinging && S.fireCD <= 0 && S.relT <= 0 && am > 0 && h1(S.shots * 7.7 + 0.3) < 0.25 * (1 - fc) ** 2) {
      S.shots++; S.jamT = t; S.fireCD = 0.6; S.ev.push({ k: 'jam', t, x: S.x, y: S.y - 150 }); }   // jammed: lose a beat, keep the bullet
    else if (fire && !batMode && !swinging && S.fireCD <= 0 && S.relT <= 0 && am > 0) {
      const w = 1 - fc, a0 = tgt || ctg >= 0 ? S.aim : S.look !== undefined ? S.look : (S.faceX > 0 ? 0 : Math.PI), a1 = a0 + (h1(S.shots * 1.3) - 0.5) * 2 * (0.03 + (G.rifle ? GEAR.RIFLE.spread : 0) + 0.3 * w), n = G.pellets || 1;
      S.aim = a0; S.fireCD = 1 / G.rate; S.shotT = t; S.shots++; look8(S, a0);
      if (fw === 'sg') { S.sgCond = Math.max(0, S.sgCond - 1 / G.wear); S.sgAmmo--; } else { S.cond = Math.max(0, S.cond - 1 / G.wear); S.ammo--; }
      if ((fw === 'sg' ? S.sgAmmo : S.ammo) <= 0 && canReload(S, fw)) startReload(S, t, fw);   // empty: reloads by itself
      const mx = S.x + Math.cos(a1) * 58, my = S.y - 62 + Math.sin(a1) * 30;
      for (let j = 0; j < n; j++) { const a = a1 + (n > 1 ? (j / (n - 1) - 0.5) * G.spread + (h1(S.shots * 3.1 + j) - 0.5) * 0.06 : 0), sp = G.speed * (n > 1 ? 0.9 + 0.2 * h1(S.shots + j * 1.7) : 1);
        S.b.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: t, x0: mx, y0: my, dmg: G.dmg * wK(S, fw === 'sg' ? 'sg' : 'gun') * (0.6 + 0.4 * (1 - w)) * accK(S, j), crit: critOf(S, j), kb: G.kb, rg: G.range, sg: n > 1 ? 1 : 0, pierce: G.pierce || 1, bolt: G.pierce ? 1 : 0, fl: S.fl || 1, hit: [] }); }
      S.ev.push({ k: 'shot', t, x: mx, y: my, a: a1, sg: n > 1 ? 1 : 0, bolt: G.pierce ? 1 : 0 }); noise(S, S.x, S.y, NOISE && NOISE[fw === 'sg' ? 'sg' : 'gun'] * (G.quiet || 1), t);   // the bat is quiet
    }
    // ---- bullets: travel, hit the first zombie or gas can on the way ----
    S.b = S.b.filter((b) => {
      const n = 3; for (let s = 0; s < n; s++) {
        b.x += b.vx * DT / n; b.y += b.vy * DT / n;
        if (S.loc === 'farm') { const gi = inBld(b.x, b.y + 55); if (b.bi === undefined) b.bi = inBld(b.x0, b.y0 + 55);   // a building's walls stop bullets (the doorway lets them by)
          if (gi !== b.bi) { const g = BGEO[gi >= 0 ? gi : b.bi]; if (segDist({ a: g.d0, b: g.d1 }, b.x, b.y + 55) > 30) return false; b.bi = gi; } }
        else if (inRaidWall(b.x, b.y + 55)) { S.ev.push({ k: 'wallhit', t, x: b.x, y: b.y }); return false; }   // a raid building stops it (willy.md §13aa)
        else if (LV.HOUSES && HOUSE.blocked(LV, b.x - b.vx * DT / n, b.y + 55 - b.vy * DT / n, b.x, b.y + 55, b.fl || 1)) return false;   // house walls stop bullets (willy.md §13ya)
        for (const z of S.z) { if (!alive(z) || hidden(z) || (b.hit && b.hit.includes(z.i)) || (z.fl || 1) !== (b.fl || 1)) continue; const lk = ztT(z.t).look || 1;
          if (Math.hypot(z.x - b.x, (z.y - 55 * lk) - b.y) < 38 * Math.max(1, lk)) { hurtZ(S, z, b.dmg, b.vx, b.vy, b.kb, t, b.crit); if ((b.pierce || 1) > 1) { b.pierce--; b.hit.push(z.i); continue; } return false; } }   // a crossbow bolt goes on through
        for (let g = 0; g < LV.GAS.length; g++) if (S.gas[g] < 0 && Math.hypot(LV.GAS[g][0] - b.x, LV.GAS[g][1] - 30 - b.y) < 34) { explode(S, g, t); return false; }
        for (let ci = 0; ci < LV.CONT.length; ci++) { const [ty, cx, cy] = LV.CONT[ci], C = CT(ty), c = S.cont[ci];   // breakable containers stop bullets
          if (C.hp && c && c.brokeT < 0 && Math.abs(cx - b.x) < C.r + 8 && Math.abs(cy - C.h * 0.45 - b.y) < C.h * 0.5 + 8) { hitCont(S, ci, b.dmg, t); return false; } } }
      return Math.hypot(b.x - b.x0, b.y - b.y0) < b.rg + 80; });
    // ---- cars: stand still next to one to search it (willy.md §13j) ----
    if (LV.CONT.length) { const still = !down && !fire && Math.hypot(S.vx, S.vy) < 40;
      LV.CONT.forEach(([ty, cx, cy], i) => { const c = S.cont[i], C = CT(ty); if (!C.search || !c || c.brokeT >= 0) return;
        if (still && (ty === 'car' ? carNear(S, cx, cy, C.r + 80) : Math.hypot(S.x - cx, (S.y - cy) * 1.2) < C.r + 80) && !(LV.HOUSES && ((LV.CONT[i][4] && LV.CONT[i][4].fl || 1) !== (S.fl || 1) || HOUSE.blocked(LV, S.x, S.y, cx, cy - 8, S.fl || 1)))) { c.srch += DT; if (c.srch >= C.search) breakCont(S, i, t); }
        else c.srch = Math.max(0, c.srch - 2 * DT); }); }
    // ---- the shotgun on the ground; after the last zombie the survivors leave the barn (willy.md §13g) ----
    if (S.loc === 'farm' && S.sgItem && !down && Math.hypot(S.x - SG_SPOT[0], (S.y - SG_SPOT[1]) * 1.2) < 75) { S.sgItem = 0; S.hasSg = 1; S.ev.push({ k: 'found', t, x: SG_SPOT[0], y: SG_SPOT[1] - 40 }); }
    if (S.clearT < 0 && S.loc === 'farm' && S.z.every((z) => z.outer || !alive(z))) { S.clearT = t;
      S.talk = [{ t: t + 1.5, who: -1, key: 'door' }]; S.intro = 0; S.introT = t + 4.5; S.introF = null; }
    while (S.talk.length && t >= S.talk[0].t) { const e = S.talk.shift();
      if (e.key === 'door') { { const dx = HOME.step[0] - 700, dy = HOME.step[1] - 760; S.npc = NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x + dx, y: n.y + dy, tx: n.tx + dx, ty: n.ty + dy, face: 1, dist: 0, sp: 0 })); S.ev.push({ k: 'door', t, x: HOME.step[0], y: HOME.step[1] - 60 }); } }   // out of the old house, wherever it stands
      else if (e.key === 'sg?') { if (!S.hasSg) say(S, t, 1, 'mec_find'); }
      else say(S, t, e.who, e.key); }
    /* meeting Doc and Mac (willy.md §13l): each line waits for the hero to come close; some point at a plot */
    if (S.loc === 'farm' && S.npc.length && S.intro != null && S.intro < INTRO.length && t >= S.introT && !S.menu) {
      const near = S.npc.some((n) => Math.hypot(S.x - n.x, (S.y - n.y) * 1.2) < 520);
      if (near) { let [who, key, f] = INTRO[S.intro++];
        if (key === 'sg?') { if (!S.hasSg) say(S, t, 1, 'mec_find'); } else say(S, t, who, key);
        S.introF = f || null; S.introT = t + INTRO_GAP; } }
    if (S.introF && t > S.introT + 1.5) S.introF = null;
    const ws = S.built.workshop ? LV.PLOTS.find((p) => p.id === 'workshop') : null;
    const in2 = (id) => BGEO.find((g) => g.plot === id);   // a level-2 building: the NPC works inside it (willy.md §13p)
    if (S.loc === 'farm') for (const n of S.npc) { n.at = null;
      if (n.k === 'mechanic' && ws) { const g = in2('workshop'); if (g) { const f = g.furn[0]; n.tx = f.x - 74; n.ty = f.y + 4; n.at = f;   /* seated at the left end of the bench */ } else { n.tx = ws.x + 190; n.ty = ws.y - 10; } }   // beside the workshop, clear of the doghouse plot
      if (n.k === 'mitch') { const sp = radioSpot(S); n.tx = sp[0]; n.ty = sp[1]; if (n.up > 0) { n.x = n.tx; n.y = n.ty; } }
      if (n.k === 'doctor' && S.built.hospital) { const g = in2('hospital'); if (g) { const f = g.furn[3]; n.tx = f.x + 60; n.ty = f.y + 30; n.at = g.furn[0]; } else { const hp = LV.PLOTS.find((p) => p.id === 'hospital'); n.tx = hp.x - 150; n.ty = hp.y + 50; } }
      const d = Math.hypot(n.tx - n.x, n.ty - n.y), [wx, wy] = d > 4 ? via(S, n.x, n.y, n.tx, n.ty) : [n.tx, n.ty], dx = wx - n.x, dy = wy - n.y, dw = Math.hypot(dx, dy) || 1;   // round the walls, in by the door
      if (d > 4) { const v = Math.min(dw / DT, K.NPC.walk); n.x += dx / dw * v * DT; n.y += dy / dw * v * DT; n.dist += v * DT; n.sp = v; n.face = Math.sign(dx) || n.face; }
      else { n.sp = 0; n.face = n.at && Math.hypot(S.x - n.x, S.y - n.y) > 260 ? Math.sign(n.at.x - n.x) || n.face : Math.sign(S.x - n.x) || n.face; }   // at work: faces the bench / the beds
      const near = !down && d <= 4 && Math.hypot(S.x - n.x, (S.y - n.y) * 1.2) < K.NPC.near;
      if (!near) continue;
      if (unhappy(S, n.k) && !S.talk.length && !(S.grumble || {})[n.k] && (S.intro == null || S.intro >= INTRO.length)) { S.grumble = S.grumble || {}; S.grumble[n.k] = 1; say(S, t, n.i != null ? n.i : NPCS.findIndex((q) => q.k === n.k), 'grumble_' + n.k); }   // unhappy: a grumble once a day (willy.md §14.2а)
      if (n.k === 'doctor' && S.hp < maxHP(S) && !S.built.hospital) {   // before the hospital Doc patches you up on the spot
        S.hp = Math.min(maxHP(S), S.hp + K.NPC.heal * leadK(S) * workK(S, 'doctor') * DT); if (t - S.healT > 0.6) { S.healT = t; S.ev.push({ k: 'docheal', t, x: S.x, y: S.y - 90 }); } }
      if (n.k === 'mechanic' && !S.talk.length) {   /* free shells and repairs only until the workshop stands (willy.md §13g/§13h) */
        if (S.hasSg && !S.sgGift) { S.sgGift = 1; S.shells += K.NPC.gift; S.makeT = t + K.NPC.makeT; say(S, t, 1, 'mec_sg'); S.ev.push({ k: 'gift', t, x: S.x, y: S.y - 160, n: K.NPC.gift }); }
        else if (!S.built.workshop && S.sgGift && S.shells + S.sgAmmo < 4 && t >= S.makeT) { S.shells += K.NPC.make; S.makeT = t + K.NPC.makeT; say(S, t, 1, 'mec_more'); S.ev.push({ k: 'gift', t, x: S.x, y: S.y - 160, n: K.NPC.make }); }
        const r = K.NPC.repair * DT; if (!S.built.workshop && (S.cond < 1 || S.sgCond < 1 || S.batCond < 1)) { S.cond = Math.min(1, S.cond + r); S.sgCond = Math.min(1, S.sgCond + r); S.batCond = Math.min(1, S.batCond + r); S.fixT = t; } } }
    // ---- base and truck: storage at the barn door, build plots, the workshop, the map on the truck's hood (willy.md §13h) ----
    S.ctx = null;
    if (!down) { const V = LV, nearP = (x, y, r) => Math.hypot(S.x - x, (S.y - y) * 1.2) < r, act1 = tapped(inp, BTN.act1) || inp.slot === 5, act2 = tapped(inp, BTN.act2) || inp.slot === 6;
      if (S.loc === 'farm' && V.STORE && nearP(V.STORE[0], V.STORE[1], 190)) { const n = MATS.reduce((a, k) => a + S.bag[k], 0);
        if (n) { for (const k of MATS) { cnt(S, 'st_' + k, S.bag[k]); S.store[k] += S.bag[k]; S.bag[k] = 0; } if (S.qc) S.qc.stored += n; S.ev.push({ k: 'stored', t, x: S.x, y: S.y - 160, n }); } }
      if (!Array.isArray(S.buildT)) S.buildT = S.buildT ? [S.buildT] : [];   // several plots can build at once (old saves held one)
      S.blv = S.blv || {}; S.hospMed = S.hospMed || { n: 0, t: 0 };   // saves from before building levels
      S.buildT = S.buildT.filter((b) => { if (t - b.t0 < (b.dur || 3)) return true;
        if (b.fence != null) { S.fence[b.fence] = { hp: K.FENCE.hp }; S.ev.push({ k: b.fix ? 'ffixed' : 'fbuilt', t, x: b.x, y: b.y - 120 }); }
        else if (b.up) { S.blv[b.id] = b.up; cnt(S, 'upg'); S.ev.push({ k: 'upgraded', t, x: b.x, y: b.y - 120, id: b.id, lv: b.up }); }
        else { S.built[b.id] = 1; S.ev.push({ k: 'built', t, x: b.x, y: b.y - 120, id: b.id }); } return false; });
      if (V.TRUCK && nearP(V.TRUCK[0], V.TRUCK[1], 190)) { S.ctx = { k: S.clearT >= 0 || S.loc !== 'farm' ? 'map' : 'locked' };
        if (S.ctx.k === 'map' && act1) { S.mapOpen = 1; S.brief = null; S.ev.push({ k: 'map', t, x: S.x, y: S.y }); } }
      else if (S.loc === 'farm' && S.clearT >= 0) for (const p of V.PLOTS) { if ((p.lv || 1) > S.baseLv) continue;
        if (false && !S.built[p.id] && nearP(p.x, p.y, 170)) { /* (old: build by walking up to a fixed plot; now the BUILD menu, willy.md §13ud) */ const busy = (S.buildT || []).some((b) => b.id === p.id), other = !busy && S.buildT.length > 0;   // one building at a time (willy.md §13k)
          S.ctx = { k: 'build', id: p.id, ok: canPay(baseHave(S), p.cost) && !other, busy: busy ? 1 : 0, other: other ? 1 : 0 };
          if (act1 && !busy && S.ctx.ok) { payBase(S, p.cost); S.buildT.push({ id: p.id, t0: t, x: p.x, y: p.y, dur: (p.bt || 3) / buildK(S) }); S.ev.push({ k: 'build', t, x: p.x, y: p.y }); }
          else if (act1 && !busy) S.ev.push({ k: other ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); break; }
        if (S.built[p.id] && p.id === 'workshop' && nearP(p.x + 60, p.y + 20, 220)) { const W2 = blvOf(S, 'workshop') >= 2, sc = W2 ? K.WORK.shells2 : K.WORK.shells, sn = W2 ? K.WORK.shellsN2 : K.WORK.shellsN, R = repairOf(S), fc = R.cost;
          S.ctx = Object.assign({ k: 'work', shells: canPay(baseHave(S), sc), fix: R.d > 0 && !S.fixJob && canPay(baseHave(S), fc), sc, sn, fc, fdur: Math.max(1, Math.round(R.dur / leadK(S) / buildK(S) / workK(S, 'mechanic'))), wear: R.d > 0 ? 1 : 0, fleft: S.fixJob ? Math.max(0, S.fixJob.t0 + S.fixJob.dur - t) : 0 }, upCtx(S, p));
          if (act1) { S.menu = 'shop'; S.shop = 'mac'; S.ev.push({ k: 'menu', t, x: S.x, y: S.y }); }   // MAC: the workshop window, its upgrade is inside (willy.md §13v)
          break; }
        if (S.built[p.id] && p.id === 'hospital' && nearP(p.x, p.y, 230)) { const miss = 1 - S.hp / maxHP(S), sec = blvOf(S, 'hospital') >= 2 ? K.UPG.healSec2 : K.UPG.healSec;   // HEAL: a treatment that takes time
          S.ctx = Object.assign({ k: 'hosp', heal: miss > 0.005 && !S.healJob ? 1 : 0, hdur: Math.max(1, miss * sec / leadK(S) / workK(S, 'doctor')), hleft: S.healJob ? S.healJob.dur - S.healJob.p : 0 }, upCtx(S, p));
          if (act1) { S.menu = 'shop'; S.shop = 'doc'; S.ev.push({ k: 'menu', t, x: S.x, y: S.y }); }   // DOC: the hospital window, its upgrade is inside (willy.md §13v)
          break; }
        if (S.built[p.id] && UPB.includes(p.id) && nearP(p.x, p.y, 230) && blvOf(S, p.id) < upCap(S)) {   // UPGRADE at the garden, the survivors' house, the post (willy.md §14.6а)
          S.ctx = Object.assign({ k: 'bup', id: p.id }, upCtx(S, p)); if (act1) startUp(S, p, t); break; } }
      if (S.loc === 'farm') radioStep(S, t, down, nearP, act1);
      if (!S.ctx && S.loc === 'farm' && S.npc && S.npc.length) for (const n of S.npc) { const sh = n.k === 'mechanic' && S.built.workshop ? 'mac' : n.k === 'doctor' && S.built.hospital ? 'doc' : null;   // talk to Mac / Doc anywhere on the farm
        if (sh && Math.hypot(S.x - n.x, (S.y - n.y) * 1.2) < K.NPC.near) { S.ctx = { k: sh }; if (act1) { S.menu = 'shop'; S.shop = sh; S.ev.push({ k: 'menu', t, x: S.x, y: S.y }); } break; } }
      if (!S.ctx && S.loc === 'farm' && S.clearT >= 0 && V.FENCE && inBld(S.x, S.y) < 0) { if (!S.fence) S.fence = [];   // fence sections: BUILD a missing / smashed one, REPAIR a damaged one
        let best = null; for (const f of V.FENCE) { const d = segDist(f, S.x, S.y); if (d < 150 && (!best || d < best.d)) best = { f, d }; }
        if (best) { const f = best.f, sec = S.fence[f.i], busy = S.buildT.some((b) => b.fence === f.i), other = !busy && S.buildT.length > 0;
          const fcost = f.gate ? K.FENCE.gate : K.FENCE.cost;
          if (!sec || sec.hp <= 0) { S.ctx = { k: 'fence', i: f.i, gate: f.gate ? 1 : 0, ok: canPay(baseHave(S), fcost) && !other, busy: busy ? 1 : 0, other: other ? 1 : 0, cost: fcost };
            if (act1 && !busy) { if (S.ctx.ok) { payBase(S, fcost); S.buildT.push({ id: 'f' + f.i, fence: f.i, t0: t, x: f.x, y: f.y, dur: K.FENCE.time / buildK(S) }); S.ev.push({ k: 'build', t, x: f.x, y: f.y }); }
              else S.ev.push({ k: other ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); } }
          else if (sec.hp < K.FENCE.hp) { const miss = 1 - sec.hp / K.FENCE.hp, cost = { plank: Math.max(1, Math.ceil(miss * K.FENCE.hp / K.FENCE.fixPer)) }, dur = Math.max(1, miss * K.FENCE.fixSec / buildK(S));
            S.ctx = { k: 'frep', i: f.i, ok: canPay(baseHave(S), cost) && !other, busy: busy ? 1 : 0, other: other ? 1 : 0, cost, dur, hp: sec.hp };
            if (act1 && !busy) { if (S.ctx.ok) { payBase(S, cost); S.buildT.push({ id: 'f' + f.i, fence: f.i, fix: 1, t0: t, x: f.x, y: f.y, dur }); S.ev.push({ k: 'fixstart', t, x: f.x, y: f.y }); }
              else S.ev.push({ k: other ? 'onebuild' : 'need', t, x: S.x, y: S.y - 160 }); } } } }
      const hg = S.loc === 'farm' ? BGEO.find((g) => g.home) : null, hstep = hg ? hg.out : V.HOME && V.HOME.step, hturn = hg && turns('home' + hg.home) && !S.buildT.length;
      if (!S.ctx && hstep && S.clearT >= 0 && nearP(hstep[0], hstep[1], 190) && inBld(S.x, S.y) < 0 && !(t - (S.upT ?? -9) < 2.5)) {   // at Willy's door: UPGRADE BASE, TURN the house (willy.md §13yb)
        if (S.baseLv < K.BASE.maxLv) S.ctx = { k: 'upgrade', ok: canPay(baseHave(S), baseCost(S.baseLv)), cost: baseCost(S.baseLv), turn: hturn ? 1 : 0 }; else if (hturn) S.ctx = { k: 'hturn' };
        if (S.ctx && hturn && (S.ctx.k === 'hturn' ? act1 : act2)) { S.rot = S.rot || {}; S.rot.home = VIEWS[(VIEWS.indexOf(homeRot(S)) + 1) % VIEWS.length]; syncDyn(S, LV.PLOTS);
          const ng = BGEO.find((g) => g.home); if (ng) outFront(S, ng);   // out by the new door, in front of its porch
          S.ev.push({ k: 'hturn', t, x: S.x, y: S.y - 160, rot: S.rot.home }); }
        else if (S.ctx && S.ctx.k === 'upgrade' && act1) { if (S.ctx.ok) { payBase(S, baseCost(S.baseLv)); S.baseLv++;
          syncDyn(S, LV.PLOTS); S.upT = t; /* the new house has a new door: out in front of it, not in its walls */ const ng = BGEO.find((g) => g.home); if (ng) outFront(S, ng); S.ev.push({ k: 'baseup', t, x: S.x, y: S.y - 300, lv: S.baseLv }); } /* the banner over Willy, mid-screen (not under the HUD) */ else S.ev.push({ k: 'need', t, x: S.x, y: S.y - 160 }); } }
      if (!S.ctx && S.loc === 'farm' && S.clearT >= 0) { let best = null;   // CLEAR clutter at the base: bushes, crates, junk (willy.md §13o)
        for (const i of V.CLEAN) { if ((S.clean || {})[i] || !V.DECOR[i][0]) continue; const [n, x, y] = V.DECOR[i], r = n[0] === 'j' ? 80 : 130, d = Math.hypot(S.x - x, (S.y - y) * 1.2); if (d < r && (!best || d < best.d)) best = { i, d }; }
        if (best) { const [n, x, y] = V.DECOR[best.i], g = CLEAN_GIVES[n]; S.ctx = { k: 'clean', i: best.i, n, x, y, give: g || null };
          if (act1) { S.clean = S.clean || {}; S.clean[best.i] = 1; const gg = g && bagRoom(S, g) > 0 ? g : null; if (gg) S.bag[gg]++; else if (g) S.ev.push({ k: 'bagfull', t, x: S.x, y: S.y - 190 }); S.ev.push({ k: 'cleaned', t, x, y, n, give: gg }); } } }
      if (S.loc === 'farm') for (const p of V.PLOTS) if (S.built[p.id]) {
        if (p.id === 'hospital' && S.healJob && nearP(p.x, p.y, 260)) { const J = S.healJob; J.p += DT * 1;   // stay by the hospital; walking away pauses it
          S.hp = Math.max(S.hp, Math.min(maxHP(S), J.hp0 + (maxHP(S) - J.hp0) * J.p / J.dur)); if (t - S.healT > 0.6) { S.healT = t; S.ev.push({ k: 'docheal', t, x: S.x, y: S.y - 90 }); }
          if (J.p >= J.dur) { S.hp = maxHP(S); S.healJob = null; S.ev.push({ k: 'healed', t, x: S.x, y: S.y - 160 }); } }
      } }
    /* the output goes to the storehouse by itself (willy.md §14.3а); what old saves left lying at the garden, the barrel and the hospital joins it */
    if (S.garden && S.garden.n) { S.food += S.garden.n; S.garden.n = 0; } if (S.barrel && S.barrel.n) { S.water = (S.water || 0) + S.barrel.n; S.barrel.n = 0; } if (S.hospMed && S.hospMed.n) { S.med += S.hospMed.n; S.hospMed.n = 0; }
    if (!S.work) S.work = {}; produce(S, DT, t); sortieStep(S, DT, t);
    if (S.loc === 'farm' && (S.radio || 0) >= K.SORTIE.radio) tip(S, 'sortie');
    if (S.loc === 'farm') workers(S, t, down);
    if (S.fixJob && t - S.fixJob.t0 >= S.fixJob.dur) { const wid = S.fixJob.wid || 0, cur = S.gear && S.gear.weapon; S.fixJob = null; S.sgCond = S.batCond = 1;
      if ((cur ? cur.id : 0) === wid) S.cond = 1; else if (!wid) S.cond0 = 1; else { const it = [...(S.pocket || []), ...(S.stash || [])].find((q) => q && q.id === wid); if (it) it.cond = 1; } const w = LOCS.farm.PLOTS.find((q) => q.id === 'workshop'); S.ev.push({ k: 'repaired', t, x: S.loc === 'farm' ? w.x : S.x, y: S.loc === 'farm' ? w.y - 160 : S.y - 160 }); }   // the gun he took, not the one in hand now (willy.md §13aa)
    if (S.healJob && S.hp <= 0) S.healJob = null;
    quests(S, t);
    if (!down && stat(S, 'regen') && t - Math.max(S.hurtT, S.shotT, S.swingT) > K.HERO.per.regenAfter && S.hp < maxHP(S)) S.hp = Math.min(maxHP(S), S.hp + K.HERO.per.regen * stat(S, 'regen') * DT);   // Regen: only after 2 s without hits, shots or swings
    if (S.z.length && !(S.clr || {})[S.loc] && (LV.home ? S.z.every((z) => z.outer || !alive(z)) : clearedOf(S, S.loc) >= 1)) {   // the bonus when CLEARED shows 100 % (willy.md §13aa)
      S.clr = S.clr || {}; S.clr[S.loc] = 1; gainXP(S, K.HERO.xpClear, t); }   // a location cleared for the first time
    // ---- zombies: idle shuffle → chase when the hero is near → wind-up (telegraph) → strike → recover; numbers per type (willy.md §6, §13j 6a) ----
    if (S.loc === 'farm' && !S.travel) { const ph0 = farmPhase(S); S.fT = (S.fT || 0) + DT; const ph = farmPhase(S);   // the farm's day runs only at Home
      if (ph !== ph0) { if (ph === 'dusk') S.ev.push({ k: 'fdusk', t, x: S.x, y: S.y }); else if (ph === 'night') S.ev.push({ k: 'fnight', t, x: S.x, y: S.y });
        else if (ph === 'day') { S.day = (S.day || 1) + 1; S.ev.push({ k: 'fmorning', t, x: S.x, y: S.y, n: S.day }); breakfast(S, t); radioMorning(S, t); dailyFill(S); } }
      if (!S.daily && seasonDone(S)) dailyFill(S); hordeStep(S, t, down); partsSync(S);
      if ((S.rescued || []).length) tip(S, 'workers'); if (hordeIn(S) === 1) tip(S, 'horde'); }
    else if (S.loc !== 'farm' && !(LOCS[S.loc] || {}).home && nightF(S, t) > 0.3) tip(S, 'night');
    tipStep(S, t); if (S.seasonT != null && t > S.seasonT + 15) S.seasonT = null;
    const ZM = zmul(), NF = nightF(S, t), NSP = NIGHT ? 1 + (NIGHT.speed - 1) * NF : 1;   // zombies are faster at night
    if (NF >= 1 && !S.nightE) { S.nightE = 1; S.duskE = 1; S.ev.push({ k: 'nightfall', t, x: S.x, y: S.y }); }   // straight into the night (a loaded save): no dusk banner
    else if (NF > 0 && !S.duskE) { S.duskE = 1; S.ev.push({ k: 'dusk', t, x: S.x, y: S.y }); }
    for (const z of S.z) {
      if (!alive(z)) continue;
      const T = ztT(z.t);
      if (z.burnT > t && t - (z.burnLt || -9) >= 0.5) { z.burnLt = t; hurtZ(S, z, (GEAR ? GEAR.FLAMER.flame.burn : 2) * 0.5, 0, 0, 0, t, 0); if (!alive(z)) continue; }   // set alight by the flamethrower
      if (T.shoot && z.m === 'windup' && t - z.t0 < T.windup - T.shoot.lock) z.aim = Math.atan2(S.y - 40 - (z.y - 60), S.x - z.x);   // the shooter's laser follows, then locks
      z.x += z.kx * DT; z.y += z.ky * DT; z.kx *= Math.exp(-9 * DT); z.ky *= Math.exp(-9 * DT);
      const dx = S.x - z.x, dy = S.y - z.y, d = Math.hypot(dx, dy * 1.15);
      let vx = 0, vy = 0;
      if (T.boss && z.horde) { z.hx = S.x; z.hy = S.y; } if (T.boss) { const ox = z.x, oy = z.y, v = bossStep(S, z, T, t, d, dx, dy, down, NSP); if (z.slowT > t && THR) { v[0] *= 1 - THR.T.acid.slow; v[1] *= 1 - THR.T.acid.slow; } z.x += v[0] * DT; z.y += v[1] * DT; z.dist += Math.hypot(v[0], v[1]) * DT;
        collide(z, T.r); clampW(z); if (HOUSE && LV.HOUSES) HOUSE.track(LV, z); z.mv = Math.hypot(z.x - ox, z.y - oy) / DT; continue; }
      if (z.m === 'under') { if (!down && d < T.wake) { z.m = 'rise'; z.t0 = t; S.ev.push({ k: 'rise', t, x: z.x, y: z.y, i: z.i }); } continue; }   // a crawler waits under the ground
      if (z.m === 'rise') { if (t - z.t0 > T.rise) { z.m = 'chase'; z.t0 = t; S.ev.push({ k: 'groan', t, x: z.x, y: z.y - 60, i: z.i }); } }   // dust, then it crawls out
      else if (z.m === 'idle') { const w = t * 0.4 + z.i * 1.7; vx = Math.cos(w) * 18; vy = Math.sin(w * 1.3) * 12;
        if (!down && d < T.aggro && (d < 260 || !wallBetween(S, z.x, z.y, S.x, S.y))) { z.m = 'chase'; z.t0 = t; S.ev.push({ k: 'groan', t, x: z.x, y: z.y - 90, i: z.i }); } }   // not through a wall (willy.md §13aa)
      else if (z.m === 'inv') { const ux = z.nx - z.x, uy = z.ny - z.y, u = Math.hypot(ux, uy);   // heard a noise: walk over, look around, stay there
        if (!down && d < T.aggro && (d < 260 || !wallBetween(S, z.x, z.y, S.x, S.y, z.fl)) && (z.fl || 1) === (S.fl || 1)) { z.m = 'chase'; z.t0 = t; S.ev.push({ k: 'groan', t, x: z.x, y: z.y - 90, i: z.i }); }   // no aggro through a wall (willy.md §13ac)
        else if (!z.lt && u > 50 && t - z.t0 < NOISE.give) { const s = T.speed * (0.85 + 0.3 * h1(z.i)) * NOISE.speed * NSP; vx = ux / u * s; vy = uy / u * s; z.face = Math.sign(ux) || z.face; }
        else { if (!z.lt) { z.lt = t; z.lf = z.face || 1; } z.face = (((t - z.lt) / 0.8 | 0) % 2 ? -1 : 1) * z.lf;   // turns its head left, right
          if (t - z.lt > NOISE.look) { z.m = 'idle'; z.lt = 0; } } }
      else if (z.m === 'chase') { let s = T.speed * (0.85 + 0.3 * h1(z.i));
        if (T.burst) { const ph = ((t + z.i * 0.37) / T.burstT) % 1; s *= ph < 0.6 ? T.burst[0] : T.burst[1]; }   // the runner dashes, then slows
        s *= NSP;
        if (T.keep) { const [near, far] = T.keep, ux = dx / (d || 1), uy = dy / (d || 1);   // the spitter keeps its distance, then spits
          if (d < near) { vx = -ux * s; vy = -uy * s; } else if (d > far) { vx = ux * s; vy = uy * s; }
          if (down || (d > T.aggro * 1.8 && !z.night)) z.m = 'idle';   // night reinforcements come all the way (willy.md §13aa)
          else if (d < far + 40 && t - z.t0 > 0.4) { z.m = 'windup'; z.t0 = t; } }
        else { const [wx, wy] = via(S, z.x, z.y, S.x, S.y, z.fl, S.fl), wd = Math.hypot(wx - z.x, wy - z.y) || 1, wall = wx !== S.x || wy !== S.y; vx = (wx - z.x) / wd * s; vy = (wy - z.y) / wd * s;   // around a building's walls (farm)
          if (down || (d > T.aggro * 1.8 && !z.night)) z.m = 'idle';   // night reinforcements come all the way (willy.md §13aa)
          else if (d < T.reach + 10 && !wall && (z.fl || 1) === (S.fl || 1)) { z.m = 'windup'; z.t0 = t; z.fz = -1; showRule(S, 'rule1', t, S.x, S.y + 200); }
          else if (S.loc === 'farm' && S.fence && S.fence.length) { for (const f of LV.FENCE) { const sec = S.fence[f.i];   // the fence is in the way: hit it (willy.md §13m)
              if (sec && sec.hp > 0 && segDist(f, z.x, z.y) < T.reach + 6 && segHit(f.a[0], f.a[1], f.b[0], f.b[1], z.x, z.y, S.x, S.y)) { z.m = 'windup'; z.t0 = t; z.fz = f.i; break; } } } } }
      else if (z.m === 'windup' && t - z.t0 > T.windup) { z.m = 'strike'; z.t0 = t;
        if (T.shoot) { const G = T.shoot, an = z.aim ?? Math.atan2(S.y - z.y, S.x - z.x);   // the shot goes down the locked laser line
          (S.spit = S.spit || []).push({ x: z.x + Math.cos(an) * 40, y: z.y + Math.sin(an) * 40, vx: Math.cos(an) * G.speed, vy: Math.sin(an) * G.speed, d: 0, r: G.r, rg: G.range, dmg: T.dmg * ZM.dmg, t0: t, kind: 'bullet', fl: z.fl || 1 });
          S.ev.push({ k: 'zshot', t, x: z.x + Math.cos(an) * 60, y: z.y - 60 + Math.sin(an) * 60, a: an }); }
        else if (T.spit) { const G = T.spit, an = Math.atan2(S.y - z.y, S.x - z.x);   // a slow, visible glob at where the hero is now: dodge by moving
          (S.spit = S.spit || []).push({ x: z.x + Math.cos(an) * 30, y: z.y + Math.sin(an) * 30, vx: Math.cos(an) * G.speed, vy: Math.sin(an) * G.speed, d: 0, r: G.r, rg: G.range, dmg: T.dmg * ZM.dmg, t0: t, fl: z.fl || 1 });
          S.ev.push({ k: 'spit', t, x: z.x, y: z.y - 80, f: Math.sign(dx) || 1 }); }
        else { if (T.leap) { const u = Math.hypot(dx, dy) || 1; z.kx += dx / u * T.leap; z.ky += dy / u * T.leap; }   // the stalker leaps at the hero
          if (z.fz >= 0 && S.fence && S.fence[z.fz] && S.fence[z.fz].hp > 0) { const sec = S.fence[z.fz]; sec.hp = Math.max(0, sec.hp - T.dmg * ZM.dmg);
            if (sec.hp <= 0 && S.horde) S.horde.broke++; S.ev.push({ k: sec.hp > 0 ? 'fhit' : 'fbreak', t, x: z.x, y: z.y - 50, i: z.fz }); }
          else if (!(z.fz >= 0) && d < T.reach + 24 && (z.fl || 1) === (S.fl || 1) && !wallBetween(S, z.x, z.y, S.x, S.y)) hurtHero(S, T.dmg * ZM.dmg, t, z.x, z.y, 1);
          z.fz = -1; S.ev.push({ k: 'swipe', t, x: z.x, y: z.y - 60, f: Math.sign(dx) || 1 }); } }
      else if (z.m === 'strike' && t - z.t0 > T.strike) { z.m = 'recover'; z.t0 = t; }
      else if (z.m === 'recover' && t - z.t0 > T.recover) { z.m = 'chase'; z.t0 = t; }
      if (z.m === 'windup' || z.m === 'chase') z.face = Math.sign(dx) || z.face;
      // zombies push each other apart so the horde stays readable
      if (z.slowT > t && THR) { vx *= 1 - THR.T.acid.slow; vy *= 1 - THR.T.acid.slow; }   // wading through acid (willy.md §13y)
      z.x += vx * DT; z.y += vy * DT; z.dist += Math.hypot(vx, vy) * DT;
      collide(z, T.r); clampW(z); if (HOUSE && LV.HOUSES) HOUSE.track(LV, z);
    }
    for (let i = 0; i < S.z.length; i++) { const a = S.z[i]; if (!alive(a) || hidden(a)) continue;
      for (let j = i + 1; j < S.z.length; j++) { const b = S.z[j]; if (!alive(b) || hidden(b)) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = Math.max(46, ztT(a.t).r + ztT(b.t).r - 2);
        if (d < m && d > 0) { const p = (m - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; } } }
    // ---- night (willy.md §13j 6b): 1–2 zombies come from the world edge every few seconds, some of them stalkers ----
    if (NF >= 1 && !down) { S.rfT = (S.rfT || 0) + DT;
      if (S.rfT >= NIGHT.every) { S.rfT = 0; const W = LV.WORLD, live = S.z.filter((z) => alive(z) && z.night).length, n = 1 + (h1(t * 3.1 + S.z.length) > 0.5 ? 1 : 0);   // the cap counts the night's own (willy.md §13aa)
        for (let k = 0; k < n && live + k < NIGHT.cap; k++) { let x = 0, y = 0, ok = false;
          for (let tr = 0; tr < 8 && !ok; tr++) { const u = h1(t * 7.7 + k * 13.1 + tr * 3.3), side = Math.floor(h1(t * 5.3 + k + tr * 1.9) * 4);
            x = side === 0 ? W.x0 + 80 : side === 1 ? W.x1 - 80 : W.x0 + 80 + u * (W.x1 - W.x0 - 160);
            y = side === 2 ? W.y0 + 220 : side === 3 ? W.y1 - 60 : W.y0 + 220 + u * (W.y1 - W.y0 - 280); ok = Math.hypot(x - S.x, y - S.y) > NIGHT.far; }
          if (!ok) continue; let ty = h1(t * 9.1 + k) < NIGHT.stalk ? 'stalker' : ZT ? ZT.pickType(LV.MIX, h1(t * 4.4 + k)) : 'shambler'; if (ty === 'crawler') ty = 'shambler';   // they walk in
          const z = mkZ({ x, y, kind: Math.floor(h1(t + k * 2.2) * 5), zone: -1, t: ty }, S.z.length); Object.assign(z, { night: 1, m: 'chase', t0: t }); collide(z, ztT(ty).r);
          S.z.push(z); S.ev.push({ k: 'zcome', t, x, y }); } } }
    rescueStep(S, t, down);
    // ---- spitter globs fly slowly and visibly; a fatty's cloud hurts while you stand in it (willy.md §6) ----
    if (S.spit && S.spit.length) S.spit = S.spit.filter((g) => { g.x += g.vx * DT; g.y += g.vy * DT; g.d += Math.hypot(g.vx, g.vy) * DT;
      if (inRaidWall(g.x, g.y) || (LV.HOUSES && HOUSE && HOUSE.blocked(LV, g.x - g.vx * DT, g.y - g.vy * DT, g.x, g.y, g.fl || 1))) { S.ev.push({ k: 'splat', t, x: g.x, y: g.y, kind: g.kind }); return false; }   // walls stop spit and shots (willy.md §13aa, house walls §13ac)
      if (!down && (g.fl || 1) === (S.fl || 1) && Math.hypot(S.x - g.x, (S.y - g.y) * 1.2) < g.r + K.R * 0.6) { hurtHero(S, g.dmg, t, g.x - g.vx * 0.05, g.y - g.vy * 0.05); S.ev.push({ k: 'splat', t, x: g.x, y: g.y, kind: g.kind }); return false; }
      if (g.d > g.rg) { S.ev.push({ k: 'splat', t, x: g.x, y: g.y, kind: g.kind }); return false; } return true; });
    if (S.clouds && S.clouds.length) S.clouds = S.clouds.filter((c) => { const C = ztT('fatty').cloud, a = t - c.t0; if (!C || a > C.life) return false;
      const R = C.r * Math.min(1, a / C.grow); if (!down && Math.hypot(S.x - c.x, (S.y - c.y) * 1.2) < R && t - c.lt >= C.every) { c.lt = t; hurtHero(S, C.dmg * ZM.dmg, t, c.x, c.y); } return true; });
    // a boss's thrown gas can lands where the hero stood and blows up: hurts the hero and any zombie in the circle (willy.md §13j 6d)
    if (S.lobs && S.lobs.length) S.lobs = S.lobs.filter((l) => { if (t - l.t0 < l.dur) return true;
      S.ev.push({ k: 'bboom', t, x: l.x1, y: l.y1, r: l.r }); S.freeze = Math.max(S.freeze, 0.05);
      if (!down && Math.hypot(S.x - l.x1, (S.y - l.y1) * 1.15) < l.r + 20) hurtHero(S, l.dmg, t, l.x1, l.y1);
      for (const z of S.z) if (alive(z) && !z.boss && !hidden(z) && Math.hypot(z.x - l.x1, (z.y - l.y1) * 1.15) < l.r) hurtZ(S, z, l.dmg, z.x - l.x1, z.y - l.y1, 260, t);
      return false; });
    // ---- throwables in the air, on a fuse, and their fire / acid pools (willy.md §13y) ----
    if (THR && S.thrown && S.thrown.length) S.thrown = S.thrown.filter((o) => { const TT = THR.T[o.k];
      if (o.st === 'fly') { if (t - o.t0 < o.dur) return true;
        if (TT.fuse > 0) { o.st = 'fuse'; o.tf = t + TT.fuse; S.ev.push({ k: 'tland', t, x: o.x1, y: o.y1, tk: o.k }); return true; }
        (S.pools = S.pools || []).push({ k: o.k, x: o.x1, y: o.y1, t0: t, lt: -9, ht: -9, fl: o.fl || 1 }); S.ev.push({ k: 'shatter', t, x: o.x1, y: o.y1, tk: o.k, r: TT.r });
        noise(S, o.x1, o.y1, NOISE && NOISE[TT.noise] * TT.nk, t); return false; }
      if (t < o.tf) return true;
      blastThr(S, o.k, o.x1, o.y1, t, down, o.fl); return false; });
    if (THR && S.pools && S.pools.length) S.pools = S.pools.filter((p) => { const TT = THR.T[p.k]; if (t - p.t0 > TT.life) return false;
      const R = TT.r * Math.min(1, (t - p.t0) / 0.25), inR = (x, y, f) => Math.hypot(x - p.x, (y - p.y) * 1.15) < R && (f || 1) === (p.fl || 1) && !wallBetween(S, p.x, p.y, x, y, p.fl || 1);   // not through walls or floors (willy.md §13ac)
      if (t - p.lt >= 0.25) { p.lt = t;
        for (const z of S.z) { if (!alive(z) || hidden(z) || !inR(z.x, z.y, z.fl)) continue; hurtZ(S, z, TT.dps * 0.25 * (SFX(S).throwK || 1), 0, 0, 0, t, 0);
          if (p.k === 'molotov') z.burnT = Math.max(z.burnT || 0, t + TT.burn); else { z.meltT = t + TT.meltDur; z.slowT = t + 0.35; } }
        if (TT.cont) LV.CONT.forEach(([ty, cx, cy], ci) => { if (CT(ty).hp && inR(cx, cy)) hitCont(S, ci, TT.cont * 0.25, t); });
        if (p.k === 'molotov') LV.GAS.forEach(([gx, gy], g) => { if (S.gas[g] < 0 && inR(gx, gy)) explode(S, g, t); }); }
      if (!down && inR(S.x, S.y, S.fl) && t - p.ht >= 0.5) { p.ht = t; hurtHero(S, TT.self, t, p.x, p.y); }
      return true; });
    // ---- loot: pops out in an arc, then the dog fetches it or the hero walks over it ----
    const D = S.dog;
    for (const l of S.loot) { if (l.got >= 0 || t - l.t0 < 0.45) continue;
      const dl = Math.hypot(l.x1 - S.x, l.y1 - S.y); if (l.hold) { if (dl > 140) l.hold = 0; continue; }   // a dropped stack waits until the hero walks away
      if (dl < 70 && l.k === 'thr' && thrRoom(S, l.tk) <= 0) { if (t - (S.fullT || -9) > 1.5) { S.fullT = t; S.ev.push({ k: 'beltfull', t, x: S.x, y: S.y - 190, tk: l.tk }); } continue; }   // the belt holds no more of these
      if (dl < 70 && l.k === 'gear' && (S.pocket || []).length >= (GEAR ? GEAR.POCKET : 3)) { if (t - (S.fullT || -9) > 1.5) { S.fullT = t; S.ev.push({ k: 'pocketfull', t, x: S.x, y: S.y - 190 }); } continue; }
      if (dl < 70) { const m = MATS.includes(l.k), room = m ? bagRoom(S, l.k) : 1e9, n = l.n || 1;
        if (m && room <= 0) { if (t - (S.fullT || -9) > 1.5) { S.fullT = t; S.ev.push({ k: 'bagfull', t, x: S.x, y: S.y - 190 }); } continue; }
        if (m && room < n) { l.n = n - room; S.bag[l.k] += room; S.ev.push({ k: 'collect', t, x: l.x1, y: l.y1 - 20, item: l.k, n: room }); continue; }   // part of a stack: the rest stays
        l.got = t; l.by = 0; take(S, l); S.ev.push(Object.assign({ k: 'collect', t, x: l.x1, y: l.y1 - 20, item: l.k, n }, l.item ? { gear: l.item } : {}, l.tk ? { tk: l.tk } : {})); } }
    // ---- dog: follows on a spring, fetches loot near the hero, barks at close zombies ----
    { let gx, gy, spd = K.DOG.run;
      if (D.m === 'follow') { const back = S.faceX > 0 ? -1 : 1; gx = S.x + back * K.DOG.follow; gy = S.y + 40;
        const cand = S.loot.find((l) => l.got < 0 && !l.hold && !l.noDog && t - l.t0 > 0.45 && (!MATS.includes(l.k) || bagRoom(S, l.k) > 0) && (l.k !== 'gear' || (S.pocket || []).length < 3) && (l.k !== 'thr' || thrRoom(S, l.tk) > 0) && Math.hypot(l.x1 - S.x, l.y1 - S.y) < K.DOG.fetchR * (S.built && S.built.doghouse ? K.BASE.dogFetch : 1));
        if (cand && !down) { D.m = 'fetch'; D.tgt = cand.id; D.ft0 = t; } }
      if (D.m === 'fetch') { const l = S.loot.find((q) => q.id === D.tgt);
        if (!l || l.got >= 0) D.m = 'follow'; else if (t - (D.ft0 ?? t) > 4) { l.noDog = 1; D.m = 'follow'; }   // can't get to it (in a wall, behind furniture): leave it to the hero
        else { gx = l.x1; gy = l.y1; if (Math.hypot(D.x - gx, D.y - gy) < 30) { l.got = -2; D.m = 'carry'; D.t0 = t; S.ev.push({ k: 'grab', t, x: gx, y: gy }); } } }
      if (D.m === 'carry') { gx = S.x - S.faceX * 50; gy = S.y + 20;
        if (Math.hypot(D.x - gx, D.y - gy) < 60) { const l = S.loot.find((q) => q.id === D.tgt);
          if (l && !roomFor(S, l)) { Object.assign(l, { got: -1, x: D.x, y: D.y, x1: S.x + S.faceX * 40, y1: S.y + 30, t0: t, hold: 1 }); D.m = 'follow';   // full since the dog picked it up: it drops it at the hero's feet (willy.md §13aa)
            S.ev.push({ k: l.k === 'gear' ? 'pocketfull' : l.k === 'thr' ? 'beltfull' : 'bagfull', t, x: S.x, y: S.y - 190 }); }
          else if (l && MATS.includes(l.k) && bagRoom(S, l.k) < (l.n || 1)) { const room = bagRoom(S, l.k); S.bag[l.k] += room; l.n = (l.n || 1) - room;   // part of a stack: the rest drops
            Object.assign(l, { got: -1, x: D.x, y: D.y, x1: S.x + S.faceX * 40, y1: S.y + 30, t0: t, hold: 1 }); S.ev.push({ k: 'collect', t, x: D.x, y: D.y - 30, dog: 1, item: l.k, n: room }); D.m = 'follow'; }
          else { if (l) { l.got = t; l.by = 1; take(S, l); }
            S.ev.push({ k: 'collect', t, x: D.x, y: D.y - 30, dog: 1, item: l ? l.k : null, n: l ? l.n || 1 : 0, tk: l && l.tk }); showRule(S, 'rule2', t, S.x, S.y + 200); D.m = 'follow'; } } }
      if (D.m === 'follow') { const near = nearestZ(S, D.x, D.y, 260); if (near && t - D.barkT > 1.4) { D.barkT = t; S.ev.push({ k: 'bark', t, x: D.x, y: D.y - 60 }); } }
      if (D.m === 'follow' && S.loc === 'farm') { const hb = inBld(S.x, S.y); if (hb >= 0 && inBld(gx, gy) !== hb) { gx = (S.x * 2 + BGEO[hb].inn[0]) / 3; gy = (S.y * 2 + BGEO[hb].inn[1]) / 3; } }   // inside with the hero
      const inH = D.m === 'follow' && HOUSE && LV.HOUSES && (HOUSE.at(LV, S.x, S.y, S.fl || 1) || HOUSE.at(LV, D.x, D.y, D.fl || 1));
      if (inH) { gx = S.x; gy = S.y; }   // in a house: straight to the hero (a spot beside him is often in a wall or a table), stopping short
      { const w = via(S, D.x, D.y, gx, gy, D.fl, S.fl); if (w[0] !== gx || w[1] !== gy) { gx = w[0]; gy = w[1]; spd = K.DOG.run; } }   // round the walls, through the door
      const dx = gx - D.x, dy = gy - D.y, d = Math.hypot(dx, dy);
      const want = D.m === 'follow' ? Math.min(spd, Math.max(0, d - (inH && gx === S.x && gy === S.y ? 75 : 20)) * 4) : spd;
      const tvx = d > 1 ? dx / d * want : 0, tvy = d > 1 ? dy / d * want : 0;
      D.vx += (tvx - D.vx) * Math.min(1, 10 * DT); D.vy += (tvy - D.vy) * Math.min(1, 10 * DT);
      D.x += D.vx * DT; D.y += D.vy * DT; D.dist += Math.hypot(D.vx, D.vy) * DT; collide(D, 18, 1); clampW(D); if (HOUSE && LV.HOUSES) HOUSE.track(LV, D);
      if (Math.abs(D.vx) > 20) D.face = Math.sign(D.vx);
      // stuck (furniture, a doorway jam): far from the hero and not getting anywhere for 2 s → hops to a free spot just behind him
      const far = Math.hypot(D.x - S.x, D.y - S.y) > 140 || (D.fl || 1) !== (S.fl || 1);
      D.stk = far && Math.hypot(D.x - (D.sx0 ?? D.x), D.y - (D.sy0 ?? D.y)) < 30 ? (D.stk || 0) + DT : 0; if (!D.stk) { D.sx0 = D.x; D.sy0 = D.y; }
      if (D.stk > 1.5) { for (const [ox, oy] of [[-S.faceX * 60, 20], [S.faceX * 60, 20], [0, 50], [0, -40]]) { const nx = S.x + ox, ny = S.y + oy;
          if (!wallBetween(S, S.x, S.y, nx, ny, S.fl) && !(HOUSE && LV.HOUSES && !HOUSE.pass(LV, S.x, S.y, nx, ny, S.fl || 1, 0.25, 1))) { Object.assign(D, { x: nx, y: ny, vx: 0, vy: 0, fl: S.fl || 1, lift: S.lift || 0, stair: 0 }); break; } }
        D.stk = 0; D.sx0 = D.x; D.sy0 = D.y; } }
    // ---- camera: follow with look-ahead, clamped to the world ----
    if (S.place) S.ctx = null;   // no context buttons while placing a building
    const ch = S.camHold && t < S.camHold.t1 ? S.camHold : null;   // just PLACEd: the camera stays on the new site for a moment (game critic r3)
    const fx = S.place ? (S.x + S.place.x * 2) / 3 : ch ? (S.x + ch.x * 2) / 3 : S.x, fy = S.place ? (S.y + S.place.y * 2) / 3 - 80 : ch ? (S.y + ch.y * 2) / 3 - 80 : S.y - (S.lift || 0);   // placing: look at the ghost
    const WW = LV.WORLD, tgx = Math.max(WW.x0, Math.min(WW.x1 - VIEW.W, fx - VIEW.W / 2 + S.vx * 0.35));
    const tgy = Math.max(WW.y0 - (S.lift || 0), Math.min(WW.y1 - VIEW.H, fy - VIEW.H / 2 + S.vy * 0.3));
    if (S.place && S.place.dr) { const ex = S.place.ex || [0, 0];   // dragging the ghost: the camera holds still (the ghost stays under the finger); a finger at the screen edge pans it
      S.camV[0] = S.camV[1] = 0; if (ex[0]) S.cam[0] = Math.max(WW.x0, Math.min(WW.x1 - VIEW.W, S.cam[0] + ex[0] * 700 * DT)); if (ex[1]) S.cam[1] = Math.max(WW.y0, Math.min(WW.y1 - VIEW.H, S.cam[1] + ex[1] * 700 * DT)); }
    else { S.camV[0] += (30 * (tgx - S.cam[0]) - 11 * S.camV[0]) * DT; S.cam[0] += S.camV[0] * DT;
      S.camV[1] += (30 * (tgy - S.cam[1]) - 11 * S.camV[1]) * DT; S.cam[1] += S.camV[1] * DT; }
    if (S.loot.length > 120) S.loot = S.loot.filter((l) => l.got < 0 || t - l.got < 1);
    if (S.ev.length > 96) S.ev.splice(0, S.ev.length - 96);
    S.t = t; S.steps++; return S;
  }

  // attract: walk toward zone 0 then 1 while holding FIRE; kite back a little when a zombie gets close
  const ROUTE = [[0, 1150, 1450], [3.5, 1500, 1250], [6.5, 1900, 1150], [9.5, 2150, 1300], [12.5, 1500, 1500]];
  const scriptInput = (t, S) => { let w = ROUTE[0]; for (const r of ROUTE) if (r[0] <= t + 1e-9) w = r;
    let dx = w[1] - S.x, dy = w[2] - S.y; const d = Math.hypot(dx, dy);
    const z = nearestZ(S, S.x, S.y, 150); if (z) { dx = S.x - z.x; dy = S.y - z.y; }
    const n = Math.hypot(dx, dy) || 1, go = z || d > 30;
    return { jx: go ? dx / n : 0, jy: go ? dy / n : 0, fire: 1 }; };
  let cache = null;
  function at(t) {
    const loop = Math.floor(t / L), q = t - loop * L, n = Math.round(q / DT);
    if (!cache || cache.loop !== loop || cache.S.steps > n) cache = { loop, S: Object.assign(create(), { wt0: loop * L }) };
    const S = cache.S; while (S.steps < n) step(S, scriptInput(S.t, S));
    return Object.assign({}, S, { loop, q });
  }
  const demoCheck = (S) => S.kills >= 3;
  const selfCheck = () => { const f = []; for (const V of Object.values(LOCS)) for (const z of V.ZS) for (const s of V.SOLIDS) if (s.poly ? false : s.rect ? (z.x > s.x0 && z.x < s.x1 && z.y > s.y0 && z.y < s.y1) : Math.hypot(z.x - s.x, (z.y - s.y) * 1.4) < s.r + K.Z.r) f.push(`zombie spawn inside a solid at ${z.x | 0},${z.y | 0}`); return f; };
  root.SIM = { sortieStep, sortiePick, sortieLocs, sortieDay, sortieSpot, tip, tipStep, partsSync, partsIn, RAID6ORD, seasonWon, hurtZ, upCap, upCost, hordeIn, hordeType, hordeBosses, hordeStart, airCrate, seasonDone, DAILY, dailyFill, dailyProg, DAILY_ROWS, UPB, buildList, beds, mitchOf, radioSpot, callEvery, TOWER_FOOT, workJobs, radioMorning, farmNeed, JOBS, crew, idle, yieldOf, yields, produce, offline, slotsOf, power, WORK_BTN, WORK_CLOSE, WORK_ROWS, workOn, resOf, ownJob, DT, L, K, VIEW, WORLD, PATHS0, HINT, FIRE_BTN, BTN, controlsFor, START, BARN, HOME, STOREH, homeLv, storeLv, baseCost, BALES, TRACTOR, ROCKS, TREES, GAS, SOLIDS, DIRT, DECOR, ZONES, ZS, TUFTS,
    SG_SPOT, NPCS, FA, buildGoal, baseHave, LOCS, circleAt, startRescue, counts, MATS, mapCards, MAP_CLOSE, MAP_RECT, RAID, BRIEF, raidInfo, pinMode, ZT, ztOf: (z) => ztT(z.t), NIGHT, nightF, raidT, dayClock, farmNightF, farmPhase, FDAY, PAUSE_BTN, BUILD_BTN, PLACE_BTN, CANCEL_BTN, BUILD_CLOSE, BUILD_ROWS, buildOn, placeOk, foot2, hudHit, buildZone, MENU, CONFIRM, ROUTES_BTN, routesOn, miniRect, goal, INTRO, blvOf, repairOf, segDist, LV_BTN, ED, EDIT_BTN, editOn, BLD_ART, VIEWS, viewOf, homeRot, inBld, WATER_TOWER, BAG_BTN, BAG_SLOT, BAG_DROP, BAG_CLOSE, bagList, bagSlots, bagRoom, bagCap, bagNext, BAG_UP, GEAR, GEAR_BTN, GEAR_UI, gearAt, gunOf: (S) => GK('gun', S), wearItem, takeOff, THR, thrRoom, breakCont, CAR_BODY, FOG, fogDims, fogOn, fogSeen, dropGear, STATS, QUESTS, activeQ, qReady, QCLAIM, SHOP_ROWS, SHOP_PANEL, SHOP_CLOSE, medHeal, bandHeal, people, workK, unhappy, daysLeft, breakfast, wK, wUpCost, QUEST_PANEL, HERO_ROWS, HERO_CLOSE, heroMaxScroll, xpNeed, maxHP, stat, LOOT, CT, clearedOf, lockedBy, lv: (S) => LOCS[S.loc] || FARM, create, spawn, respawn, outOfPlay, step, at, scriptInput, demoCheck, selfCheck, firePressed };
  if (typeof module !== 'undefined') module.exports = root.SIM;
})(typeof window !== 'undefined' ? window : globalThis);
