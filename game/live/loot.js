// live/loot.js — raid loot: containers, drop tables, location focus, zombie drops (willy.md §13j). DATA + pure functions.
// Every roll is deterministic: a hash of (location, container, trip, roll) — never Math.random() (engine.md: the sim is a
// function of time and input). sim.js calls LOOT.roll / LOOT.zombie; scene.js reads LOOT.C for sizes; tools/loot_report.cjs
// prints the expected haul of every location from the same numbers.
(function (root) {
  // item: quantity per roll [min, max] (before the tier multiplier) and weight (willy.md §5c, used later)
  const ITEMS = {
    coin: { q: [2, 6], wt: 0 }, plank: { q: [1, 3], wt: 2 }, scrap: { q: [1, 2], wt: 1.5 }, nail: { q: [1, 2], wt: 0.2 },
    cloth: { q: [1, 2], wt: 0.5 }, food: { q: [1, 1], wt: 0.5 }, water: { q: [1, 1], wt: 1 }, med: { q: [1, 1], wt: 1 }, shells: { q: [4, 4], wt: 0.4 } };
  // containers: hp (break with bat / bullets), search (seconds standing next to it; cars), rolls, r = collision radius,
  // h = hit height (world px above the ground point). t = drop table, chances in % (each column sums to 100)
  // hp a little under a whole number of hits, so a slightly worn bat or gun still needs the same count (willy.md §13aa)
  const C = {
    box:     { hp: 10,  rolls: 1, r: 26, h: 60,  t: { coin: 20, nail: 10, cloth: 25, food: 20, water: 8, med: 5, shells: 5, none: 7 } },
    trash:   { hp: 22,  rolls: 1, r: 28, h: 95,  t: { coin: 15, scrap: 30, nail: 5, cloth: 20, food: 15, water: 8, none: 7 } },
    crate:   { hp: 34,  rolls: 2, r: 40, h: 120, t: { coin: 10, plank: 35, scrap: 15, nail: 15, food: 10, med: 5, shells: 10 } },
    cabinet: { hp: 44,  rolls: 2, r: 44, h: 150, t: { coin: 15, nail: 10, cloth: 20, food: 20, water: 10, med: 15, shells: 10 } },
    toolbox: { hp: 56,  rolls: 2, r: 32, h: 70,  t: { coin: 10, scrap: 35, nail: 40, shells: 15 } },
    arcade:  { hp: 66,  rolls: 2, r: 40, h: 190, t: { coin: 85, scrap: 15 } },
    car:     { search: 2, rolls: 3, r: 95, h: 150, t: { coin: 15, scrap: 25, cloth: 15, food: 10, water: 10, med: 10, shells: 15 } },
    stash:   { hp: 110, rolls: 4, r: 40, h: 100, t: { coin: 15, plank: 15, scrap: 15, nail: 20, cloth: 10, med: 15, shells: 10 } },
    // furniture inside walk-in buildings (willy.md §13p): drawn as part of the building art, searched by standing next to it
    f_table:    { furn: 1, search: 1.2, rolls: 1, r: 40, h: 90,  t: { food: 55, coin: 15, med: 5, none: 25 } },
    f_cupboard: { furn: 1, search: 1.6, rolls: 2, r: 34, h: 170, t: { food: 40, med: 15, cloth: 10, coin: 10, none: 25 } },
    f_shelf:    { furn: 1, search: 1.6, rolls: 2, r: 30, h: 170, t: { nail: 30, scrap: 20, coin: 15, cloth: 10, shells: 5, none: 20 } },
    f_bed:      { furn: 1, search: 1.4, rolls: 1, r: 50, h: 70,  t: { cloth: 40, coin: 30, med: 10, none: 20 } },
    f_bench:    { furn: 1, search: 1.6, rolls: 2, r: 40, h: 100, t: { nail: 30, scrap: 30, plank: 20, shells: 5, none: 15 } },
    f_hay:      { furn: 1, search: 1.2, rolls: 1, r: 40, h: 80,  t: { food: 45, cloth: 15, coin: 10, none: 30 } } };
  // what each location has more of: multiplies the item's weight before the roll
  // (balance pass 2026-12-13, willy.md §13j: fitted to the full-clear targets table; `empty` = share of rolls that find nothing)
  const FOCUS = { farm: {},
    suburb: { plank: 1.8, scrap: 1.01, nail: 0.96, cloth: 1.75, food: 1.23, water: 1.2, med: 0.82, shells: 0.37, coin: 0.86, empty: 0.4 },
    gas: { plank: 0.93, scrap: 1.33, nail: 0.75, cloth: 1.06, food: 0.97, water: 1.5, med: 0.81, shells: 0.96, coin: 1.34, empty: 0.41 },
    industrial: { plank: 1.4, scrap: 1.49, nail: 1.37, cloth: 0.93, food: 0.86, water: 0.8, med: 0.69, shells: 0.65, coin: 0.98, empty: 0.39 },
    supermarket: { plank: 0.8, scrap: 0.9, nail: 0.8, cloth: 1.3, food: 1.9, water: 1.8, med: 1.3, shells: 0.7, coin: 1.2, empty: 0.4 },   // food and medicine (willy.md §13x)
    school: { plank: 1.2, scrap: 1.0, nail: 1.1, cloth: 1.3, food: 1.0, water: 1.1, med: 1.1, shells: 0.8, coin: 1.0, empty: 0.38 },
    park: { plank: 0.84, scrap: 0.82, nail: 0.89, cloth: 1.27, food: 0.95, water: 1.0, med: 0.83, shells: 0.97, coin: 1.7, empty: 0.27 } };
  // raid order on the map; the next one opens when the previous is cleared to UNLOCK
  const ORDER = ['suburb', 'gas', 'supermarket', 'industrial', 'school', 'park'];   // willy.md §13x: the supermarket after the gas station, the school after the industrial zone
  const K = { BAT: 1.5, RESTOCK: 0.35, RESTOCK_MUL: 0.6, UNLOCK: 0.6, NIGHT: 1.5, MAXPIECES: 8 };
  // zombie drops (willy.md §13h numbers; the farm keeps exactly its old results)
  const ZMAT = { plank: 35, scrap: 30, nail: 20, cloth: 15 }, ZMED = 0.08, ZFOOD = 0.14, ZMATP = 0.5;

  const h = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const sid = (s) => { let v = 7; for (const ch of String(s)) v = (v * 31 + ch.charCodeAt(0)) % 100003; return v; };
  const weights = (table, focus) => Object.keys(table).map((k) => [k, table[k] * (k === 'none' ? 1 : ((focus || {})[k] || 1))]);
  const pick = (ws, u) => { const tot = ws.reduce((a, [, w]) => a + w, 0); let x = u * tot; for (const [k, w] of ws) if ((x -= w) < 0) return k; return ws[ws.length - 1][0]; };
  const qmul = (tier) => 1 + 0.2 * (Math.max(1, tier || 1) - 1);

  // one container's loot: [{ k, n }]. o = { loc, tier, i (container index), trip, mul (restock 0.6, night 1.5) }
  function roll(type, o) {
    const c = C[type]; if (!c) return [];
    const ws = weights(c.t, FOCUS[o.loc]), m = qmul(o.tier) * (o.mul || 1), base = sid(o.loc) * 0.013 + (o.i || 0) * 3.17 + (o.trip || 0) * 11.3, out = [];
    for (let j = 0; j < c.rolls; j++) {
      const k = pick(ws, h(base + j * 1.91)); if (k === 'none') continue;
      if (!o.full && FOCUS[o.loc] && FOCUS[o.loc].empty && h(base + j * 4.77 + 0.9) < FOCUS[o.loc].empty) continue;   // a location's share of empty rolls (balance, willy.md §13j)
      const I = ITEMS[k], b = I.q[0] + Math.floor(h(base + j * 2.37 + 0.5) * (I.q[1] - I.q[0] + 1));
      const n = k === 'shells' ? I.q[0] : Math.floor(b * m + h(base + j * 5.13 + 0.25));    // stochastic rounding: unbiased
      if (n > 0) out.push({ k, n }); }
    return out;
  }
  // a dead zombie's extras besides coins: material (50 %), medkit / food. h1 and salt come from the sim (same hashes as before)
  function zombie(h1, i, salt, loc) {
    const f = FOCUS[loc] || {}, out = [], pm = ZMED * (f.med || 1), pf = ZFOOD * (f.food || 1), r = h1(i * 3.7 + 0.5 + salt);
    if (h1(i * 6.1 + 0.7 + salt) < ZMATP) out.push(pick(weights(ZMAT, f), h1(i * 2.9 + 0.3 + salt)));
    if (r < pm) out.push('med'); else if (r < pm + pf) out.push('food');
    return out;
  }
  // restock on a new visit: does broken container i come back this trip?
  const restocks = (loc, i, trip) => h(sid(loc) * 0.017 + i * 7.7 + trip * 13.1) < K.RESTOCK;

  // expected haul (for the balance report): per item, a full sweep of the containers + the zombies
  function expected(loc, tier, cont, zombies) {
    const E = {}; const add = (k, v) => { E[k] = (E[k] || 0) + v; }, keep = 1 - ((FOCUS[loc] || {}).empty || 0);
    for (const [type] of cont) { const c = C[type], ws = weights(c.t, FOCUS[loc]), tot = ws.reduce((a, [, w]) => a + w, 0);
      for (const [k, w] of ws) { if (k === 'none') continue; const I = ITEMS[k], en = k === 'shells' ? I.q[0] : (I.q[0] + I.q[1]) / 2 * qmul(tier); add(k, keep * c.rolls * w / tot * en); } }
    const f = FOCUS[loc] || {}, zw = weights(ZMAT, f), zt = zw.reduce((a, [, w]) => a + w, 0);
    add('coin', zombies * 1.4); for (const [k, w] of zw) add(k, zombies * ZMATP * w / zt);
    add('med', zombies * ZMED * (f.med || 1)); add('food', zombies * ZFOOD * (f.food || 1));
    return E;
  }

  root.LOOT = { ITEMS, C, FOCUS, ORDER, K, roll, zombie, restocks, expected, sid };
  if (typeof module !== 'undefined') module.exports = root.LOOT;
})(typeof window !== 'undefined' ? window : globalThis);
