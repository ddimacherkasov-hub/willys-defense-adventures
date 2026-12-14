// live/gear.js — equipment with rarity (willy.md §13w). Pure data + rolls: the sim decides when, this decides what.
// An item: { id, slot, kind, rar 0..4, lv 1..10, main: { stat: n }, bon: [{ k, v }], cond? (weapons) }.
// Item bonuses are hero skill points (§13m): they add to the same stats, so every effect already exists in the sim.
(function (root) {
  const SLOTS = ['weapon', 'head', 'body', 'shoes', 'amulet'];
  const RAR = [   // name, colour (§8), stat multiplier, extra bonuses
    { id: 'common', col: [0.72, 0.72, 0.7], k: 1.0, n: 0 }, { id: 'uncommon', col: [0.45, 0.85, 0.35], k: 1.25, n: 1 },
    { id: 'rare', col: [0.35, 0.6, 1.0], k: 1.5, n: 1 }, { id: 'epic', col: [0.75, 0.42, 1.0], k: 1.85, n: 2 },
    { id: 'legendary', col: [1.0, 0.78, 0.25], k: 2.25, n: 3 }];
  // what each slot can be (icon = sprite name) and its main bonus
  const KINDS = {
    weapon: [{ id: 'pistol', icon: 'g_pistol' }, { id: 'rifle', icon: 'g_rifle', minTier: 2 }, { id: 'crossbow', icon: 'g_crossbow', minTier: 3 }, { id: 'flamer', icon: 'g_flamer', minTier: 3, minRar: 2 }],
    head: [{ id: 'cap', icon: 'g_cap' }, { id: 'bikehelm', icon: 'g_bikehelm' }, { id: 'hardhat', icon: 'g_hardhat' }, { id: 'armyhelm', icon: 'g_armyhelm', minTier: 3 }],
    body: [{ id: 'hoodie', icon: 'g_hoodie' }, { id: 'leather', icon: 'g_leather' }, { id: 'workvest', icon: 'g_workvest' }, { id: 'kevlar', icon: 'g_kevlar', minTier: 3 }],
    shoes: [{ id: 'sneakers', icon: 'g_sneakers' }, { id: 'hikers', icon: 'g_hikers' }, { id: 'workboots', icon: 'g_workboots' }, { id: 'combat', icon: 'g_combat', minTier: 3 }],
    amulet: [{ id: 'dogtag', icon: 'g_dogtag' }, { id: 'coin', icon: 'g_coin' }, { id: 'rabbit', icon: 'g_rabbit' }, { id: 'watch', icon: 'g_watch' }] };
  const MAIN = { weapon: ['dmg', 10], head: ['toughness', 4], body: ['toughness', 8], shoes: ['agility', 6], amulet: ['luck', 6] };
  const POOL = ['health', 'agility', 'accuracy', 'headshot', 'luck', 'toughness', 'regen', 'evasion'];
  const CAP = { toughness: 80, evasion: 60 };   // skills + gear together
  // how rare by tier: weights for common … legendary (index = location tier 0..4)
  const ODDS = [[70, 25, 5, 0, 0], [60, 30, 9, 1, 0], [45, 35, 15, 4, 1], [30, 35, 25, 8, 2], [20, 30, 32, 14, 4]];
  // a container's chance to hold an item (§13w)
  const CHANCE = { stash: 0.35, car: 0.10, cabinet: 0.06, toolbox: 0.06, crate: 0.05, arcade: 0.04, box: 0.02, trash: 0.01 };
  const RIFLE = { dmg: 7, rate: 7, range: 560, speed: 1900, kb: 90, mag: 30, reload: 2.0, wear: 900, spread: 0.06 };
  // willy.md §13x: the crossbow pierces up to 3 zombies; the flamethrower burns a cone and overheats after 4 s of fire
  const CROSSBOW = { dmg: 32, rate: 1.25, range: 760, speed: 1500, kb: 260, mag: 1, reload: 0.55, wear: 500, pierce: 3, quiet: 0.3 };
  const FLAMER = { dmg: 3, rate: 10, range: 260, speed: 0, kb: 30, mag: 99, reload: 0.5, wear: 1600, quiet: 0.5, flame: { cone: 0.35, burn: 2, burnDur: 3, heat: 4, cool: 2.5 } };
  const BASE = { rifle: RIFLE, crossbow: CROSSBOW, flamer: FLAMER };
  const hh = (a) => { const v = Math.sin(a * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  /* roll(seed, { tier, heroLv, minRar, slot }) → an item. The same seed gives the same item (saves, tests). */
  const roll = (seed, o = {}) => { const tier = Math.max(0, Math.min(4, o.tier || 0)), r = (k) => hh(seed * 1.618 + k * 7.31);
    let rar = 0; { const w = ODDS[tier], tot = w.reduce((a, b) => a + b, 0); let x = r(1) * tot; for (let i = 0; i < 5; i++) { x -= w[i]; if (x < 0) { rar = i; break; } } }
    rar = Math.max(rar, o.minRar || 0);
    const slot = o.slot || SLOTS[Math.floor(r(2) * SLOTS.length)], kinds = KINDS[slot].filter((k) => (k.minTier || 0) <= Math.max(tier, rar >= 3 ? 3 : 0) && (k.minRar || 0) <= rar);
    const kind = kinds[Math.floor(r(3) * kinds.length)].id;
    const lv = Math.max(1, Math.min(10, Math.round(2 * tier + (r(4) - 0.5) * 2.4 + Math.floor((o.heroLv || 1) / 3))));
    const R = RAR[rar], [mk, mb] = MAIN[slot], grow = 1 + 0.1 * (lv - 1), main = { [mk]: Math.max(1, Math.round(mb * R.k * grow)) };
    const bon = [], pool = POOL.filter((k) => k !== mk);
    for (let i = 0; i < R.n; i++) { const k = pool.splice(Math.floor(r(10 + i) * pool.length), 1)[0]; bon.push({ k, v: Math.max(1, Math.round((2 + 0.6 * lv) * R.k * (k === 'regen' ? 0.5 : 1))) }); }
    if (slot === 'weapon' && rar >= 2) bon.push({ k: 'dur', v: Math.round(15 * R.k) });   // sturdier: wears slower (%)
    const it = { id: Math.floor(hh(seed + 0.37) * 1e9), slot, kind, rar, lv, main, bon };
    if (slot === 'weapon') it.cond = 1;
    return it; };
  const kindOf = (it) => KINDS[it.slot].find((k) => k.id === it.kind) || KINDS[it.slot][0];
  /* all the skill points an item gives (main + bonuses), as { stat: n }; 'dmg' and 'dur' are weapon-only percents */
  const pts = (it) => { const o = Object.assign({}, it.main); for (const b of it.bon) o[b.k] = (o[b.k] || 0) + b.v; return o; };
  /* the whole outfit's skill points (worn items only) */
  const sum = (gear) => { const o = {}; for (const s of SLOTS) { const it = gear && gear[s]; if (!it) continue; const p = pts(it); for (const k in p) o[k] = (o[k] || 0) + p[k]; } return o; };
  /* Mac takes it apart (§13w): rarer and higher level gives more */
  const dismantle = (it) => { const k = 1 + it.rar * 0.8 + (it.lv - 1) * 0.15, o = { scrap: Math.round(2 * k), nail: Math.round(1.2 * k) };
    if (it.rar >= 2 || it.slot === 'body' || it.slot === 'shoes') o.cloth = Math.round(1 * k); return o; };
  /* a weapon item's numbers on top of the base pistol / the rifle */
  const weapon = (it, GUN) => { const B = it && BASE[it.kind], base = B ? Object.assign({ spread: 0 }, GUN, B) : GUN; if (!it) return base; const p = pts(it);
    return Object.assign({}, base, { dmg: base.dmg * (1 + (p.dmg || 0) / 100), wear: base.wear * (1 + (p.dur || 0) / 100), rifle: it.kind === 'rifle' ? 1 : 0, kind: it.kind }); };
  root.GEAR = { SLOTS, RAR, KINDS, MAIN, POOL, CAP, ODDS, CHANCE, RIFLE, CROSSBOW, FLAMER, POCKET: 3, STASH: 12, roll, kindOf, pts, sum, dismantle, weapon };
  if (typeof module !== 'undefined') module.exports = root.GEAR;
})(typeof window !== 'undefined' ? window : globalThis);
