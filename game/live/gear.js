// live/gear.js — equipment with rarity (willy.md §13w). Pure data + rolls: the sim decides when, this decides what.
// An item: { id, slot, kind, rar 0..4, lv 1..10, main: { stat: n }, bon: [{ k, v }], cond? (weapons) }.
// Item bonuses are hero skill points (§13m): they add to the same stats, so every effect already exists in the sim.
(function (root) {
  const SLOTS = ['weapon', 'head', 'body', 'gloves', 'pants', 'shoes', 'amulet'];   // gloves and pants: willy.md §13af
  const SLOT_W = { weapon: 2 };   // a drop picks the weapon slot twice as often, so guns stay as common as with 5 slots
  const RAR = [   // name, colour (§8), stat multiplier, extra bonuses
    { id: 'common', col: [0.72, 0.72, 0.7], k: 1.0, n: 0 }, { id: 'uncommon', col: [0.45, 0.85, 0.35], k: 1.25, n: 1 },
    { id: 'rare', col: [0.35, 0.6, 1.0], k: 1.5, n: 1 }, { id: 'epic', col: [0.75, 0.42, 1.0], k: 1.85, n: 2 },
    { id: 'legendary', col: [1.0, 0.78, 0.25], k: 2.25, n: 3 }];
  // what each slot can be (icon = sprite name) and its main bonus. K('id id:tier …'): ':n' = the lowest location tier it drops at.
  // Per clothing slot: 8 set pieces (one per set) + 6 plain items (willy.md §13ah)
  const K = (str) => str.split(' ').map((w) => { const [id, t] = w.split(':'); return t ? { id, icon: 'g_' + id, minTier: +t } : { id, icon: 'g_' + id }; });
  const KINDS = {
    weapon: [{ id: 'pistol', icon: 'g_pistol' }, { id: 'rifle', icon: 'g_rifle', minTier: 2 }, { id: 'crossbow', icon: 'g_crossbow', minTier: 3 }, { id: 'flamer', icon: 'g_flamer', minTier: 3, minRar: 2 }],
    head: K('cap bikehelm hardhat armyhelm:3 strawhat surgcap:1 firehelm:2 clownwig:3 beanie cowboyhat bandana headlamp weldmask:2 gasmask:3'),
    body: K('hoodie leather workvest kevlar:3 flannel labcoat:1 turnout:2 polkashirt:3 tshirt denimjacket puffer raincoat varsity riotvest:3'),
    gloves: K('fingerless bikergloves workgloves tactical:3 ranchgloves latex:1 firegloves:2 clowngloves:3 mittens rubbergloves boxing skigloves battinggloves chainglove:3'),
    pants: K('jeans leatherpants overalls armypants:3 patchpants scrubpants:1 firepants:2 clownpants:3 sweatpants shorts khakis pajamas skipants kneepants:2'),
    shoes: K('sneakers hikers workboots combat:3 rubberboots clogs:1 fireboots:2 clownshoes:3 slippers flipflops cowboyboots rollerskates basketball snowboots'),
    amulet: K('dogtag coin rabbit watch horseshoe stethoscope:1 firebadge:2 clownnose:3 ring locket compass keychain zippo dice') };
  const MAIN = { weapon: ['dmg', 10], head: ['toughness', 4], body: ['toughness', 8], gloves: ['accuracy', 6], pants: ['health', 4], shoes: ['agility', 6], amulet: ['luck', 6] };
  /* sets (willy.md §13af): every non-weapon kind belongs to exactly one set; 2, 4 and 6 worn pieces switch on a tier.
     A tier gives skill points (pts, the same stats as §13m) or an effect (fx) the sim reads through setFx(). */
  const SETS = [
    { id: 'runner', col: [0.35, 0.8, 1.0], kinds: ['cap', 'hoodie', 'fingerless', 'jeans', 'sneakers', 'coin'],
      tiers: [{ n: 2, pts: { agility: 6 } }, { n: 4, pts: { evasion: 8 } }, { n: 6, fx: { dodgeRun: 1.3 } }] },
    { id: 'biker', col: [1.0, 0.5, 0.3], kinds: ['bikehelm', 'leather', 'bikergloves', 'leatherpants', 'hikers', 'rabbit'],
      tiers: [{ n: 2, pts: { toughness: 6 } }, { n: 4, fx: { batDmg: 1.3 } }, { n: 6, fx: { batKb: 1.5, batHeal: 2 } }] },
    { id: 'worker', col: [1.0, 0.8, 0.2], kinds: ['hardhat', 'workvest', 'workgloves', 'overalls', 'workboots', 'watch'],
      tiers: [{ n: 2, pts: { health: 6 } }, { n: 4, fx: { buildK: 1.25 } }, { n: 6, pts: { leadership: 15 } }] },
    { id: 'soldier', col: [0.55, 0.75, 0.35], kinds: ['armyhelm', 'kevlar', 'tactical', 'armypants', 'combat', 'dogtag'],
      tiers: [{ n: 2, pts: { accuracy: 8 } }, { n: 4, pts: { headshot: 8 } }, { n: 6, fx: { relK: 0.7, magK: 1.25 } }], tier: 3 },
    // willy.md §13ah
    { id: 'farmer', col: [0.85, 0.65, 0.3], kinds: ['strawhat', 'flannel', 'ranchgloves', 'patchpants', 'rubberboots', 'horseshoe'],
      tiers: [{ n: 2, pts: { regen: 6 } }, { n: 4, pts: { luck: 10 } }, { n: 6, fx: { foodK: 2, buffK: 1.5 } }] },
    { id: 'medic', col: [0.45, 0.9, 0.85], kinds: ['surgcap', 'labcoat', 'latex', 'scrubpants', 'clogs', 'stethoscope'],
      tiers: [{ n: 2, pts: { health: 6 } }, { n: 4, pts: { regen: 10 } }, { n: 6, fx: { medK: 1.5 } }], tier: 1 },
    { id: 'firefighter', col: [1.0, 0.35, 0.25], kinds: ['firehelm', 'turnout', 'firegloves', 'firepants', 'fireboots', 'firebadge'],
      tiers: [{ n: 2, pts: { toughness: 6 } }, { n: 4, fx: { blastK: 0.5 } }, { n: 6, fx: { throwK: 1.3 } }], tier: 2 },
    { id: 'clown', col: [1.0, 0.45, 0.85], kinds: ['clownwig', 'polkashirt', 'clowngloves', 'clownpants', 'clownshoes', 'clownnose'],
      tiers: [{ n: 2, pts: { luck: 8 } }, { n: 4, pts: { evasion: 8 } }, { n: 6, pts: { headshot: 10, luck: 10 } }], tier: 3 }];
  const BOSS_SET = { neighbor: ['runner', 'farmer'], manager: ['runner', 'medic'], trucker: ['biker'], foreman: ['worker', 'firefighter'], janitor: ['worker', 'medic'], bongo: ['clown', 'soldier'], bertha: ['farmer', 'soldier'] };   // half of a boss's drops
  // the sets a location's containers lean to (willy.md §13ah); a set too high for the tier is skipped
  const LOC_SETS = { farm: ['farmer', 'worker', 'runner'], suburb: ['runner', 'farmer', 'medic'], gas: ['biker', 'worker', 'firefighter'], supermarket: ['runner', 'medic', 'farmer'],
    industrial: ['worker', 'firefighter', 'soldier'], school: ['runner', 'medic', 'worker'], park: ['clown', 'biker', 'soldier'] };
  const SET_CHANCE = 0.3;   // a clothing drop is a set piece 30 % of the time, else a plain item
  const POOL = ['health', 'agility', 'accuracy', 'headshot', 'luck', 'toughness', 'regen', 'evasion'];
  const CAP = { toughness: 80, evasion: 60 };   // skills + gear together
  // how rare by tier: weights for common … legendary (index = location tier 0..4)
  const ODDS = [[70, 25, 5, 0, 0], [60, 30, 9, 1, 0], [45, 35, 15, 4, 1], [30, 35, 25, 8, 2], [20, 30, 32, 14, 4]];
  // a container's chance to hold an item (§13w)
  const CHANCE = { stash: 0.35, car: 0.10, cabinet: 0.06, toolbox: 0.06, crate: 0.05, arcade: 0.04, box: 0.02, trash: 0.01 };
  const RIFLE = { dmg: 7, rate: 7, range: 560, speed: 1900, kb: 90, mag: 30, reload: 2.0, wear: 900, spread: 0.06 };
  // willy.md §13x: the crossbow pierces up to 3 zombies; the flamethrower burns a cone and overheats after 4 s of fire
  const CROSSBOW = { dmg: 32, rate: 1.25, range: 680, speed: 1500, kb: 260, mag: 1, reload: 0.55, wear: 500, pierce: 3, quiet: 0.3 };
  const FLAMER = { dmg: 3, rate: 10, range: 260, speed: 0, kb: 30, mag: 99, reload: 0.5, wear: 1600, quiet: 0.5, flame: { cone: 0.35, burn: 2, burnDur: 3, heat: 4, cool: 2.5 } };
  const BASE = { rifle: RIFLE, crossbow: CROSSBOW, flamer: FLAMER };
  const hh = (a) => { const v = Math.sin(a * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  /* roll(seed, { tier, heroLv, minRar, slot, set, loc }) → an item. The same seed gives the same item (saves, tests). */
  const roll = (seed, o = {}) => { const tier = Math.max(0, Math.min(4, o.tier || 0)), r = (k) => hh(seed * 1.618 + k * 7.31);
    let rar = 0; { const w = ODDS[tier], tot = w.reduce((a, b) => a + b, 0); let x = r(1) * tot; for (let i = 0; i < 5; i++) { x -= w[i]; if (x < 0) { rar = i; break; } } }
    rar = Math.max(rar, o.minRar || 0);
    const reach = Math.max(tier, rar >= 3 ? 3 : 0), bossSets = o.set ? [].concat(o.set) : null;   // Epic and better can be anything
    const SET = bossSets && !o.slot && r(5) < 0.5 ? setById(bossSets[Math.floor(r(9) * bossSets.length)]) : null;   // a boss: half the time a piece of its own set
    let slot = o.slot, kind = null;
    if (SET) { kind = SET.kinds[Math.floor(r(6) * SET.kinds.length)]; slot = slotOfKind(kind); }
    if (!slot) { const tot = SLOTS.reduce((a, q) => a + (SLOT_W[q] || 1), 0); let x = r(2) * tot; slot = SLOTS.find((q) => (x -= SLOT_W[q] || 1) < 0) || SLOTS[0]; }
    if (!kind && slot !== 'weapon' && r(7) < SET_CHANCE) {   // a set piece: one of the location's sets the tier allows, else any allowed
      const ok = (q) => q && (q.tier || 0) <= reach, mine = (LOC_SETS[o.loc] || []).map(setById).filter(ok), pool = mine.length ? mine : SETS.filter(ok);
      const q = pool[Math.floor(r(8) * pool.length)]; kind = q.kinds.find((k) => slotOfKind(k) === slot); }
    if (!kind) { const kinds = KINDS[slot].filter((k) => (k.minTier || 0) <= reach && (k.minRar || 0) <= rar && (slot === 'weapon' || !setOf(k.id))); kind = kinds[Math.floor(r(3) * kinds.length)].id; }
    const lv = Math.max(1, Math.min(10, Math.round(2 * tier + (r(4) - 0.5) * 2.4 + Math.floor((o.heroLv || 1) / 3))));
    const R = RAR[rar], [mk, mb] = MAIN[slot], grow = 1 + 0.1 * (lv - 1), main = { [mk]: Math.max(1, Math.round(mb * R.k * grow)) };
    const bon = [], pool = POOL.filter((k) => k !== mk);
    for (let i = 0; i < R.n; i++) { const k = pool.splice(Math.floor(r(10 + i) * pool.length), 1)[0]; bon.push({ k, v: Math.max(1, Math.round((2 + 0.6 * lv) * R.k * (k === 'regen' ? 0.5 : 1))) }); }
    if (slot === 'weapon' && rar >= 2) bon.push({ k: 'dur', v: Math.round(15 * R.k) });   // sturdier: wears slower (%)
    const it = { id: Math.floor(hh(seed + 0.37) * 1e9), slot, kind, rar, lv, main, bon };
    if (slot === 'weapon') it.cond = 1;
    return it; };
  function slotOfKind(kind) { for (const sl in KINDS) if (KINDS[sl].some((k) => k.id === kind)) return sl; return null; }
  const setById = (id) => SETS.find((q) => q.id === id) || null;
  const setOf = (kind) => SETS.find((q) => q.kinds.includes(kind)) || null;
  /* how many pieces of each set are worn: { runner: 3, … } */
  const setCount = (gear) => { const o = {}; for (const s of SLOTS) { const it = gear && gear[s], q = it && setOf(it.kind); if (q) o[q.id] = (o[q.id] || 0) + 1; } return o; };
  /* the switched-on tiers of every worn set, as a list of { set, tier } */
  const setTiers = (gear) => { const c = setCount(gear), out = []; for (const q of SETS) for (const tr of q.tiers) if ((c[q.id] || 0) >= tr.n) out.push({ set: q, tier: tr }); return out; };
  /* the effects of worn sets: dodgeRun, batDmg, batKb, batHeal, buildK, relK, magK (missing = no effect) */
  const setFx = (gear) => { const o = {}; for (const { tier } of setTiers(gear)) Object.assign(o, tier.fx || {}); return o; };
  const kindOf = (it) => KINDS[it.slot].find((k) => k.id === it.kind) || KINDS[it.slot][0];
  /* all the skill points an item gives (main + bonuses), as { stat: n }; 'dmg' and 'dur' are weapon-only percents */
  const pts = (it) => { const o = Object.assign({}, it.main); for (const b of it.bon) o[b.k] = (o[b.k] || 0) + b.v; return o; };
  /* the whole outfit's skill points (worn items only) */
  const sum = (gear) => { const o = {}; for (const s of SLOTS) { const it = gear && gear[s]; if (!it) continue; const p = pts(it); for (const k in p) o[k] = (o[k] || 0) + p[k]; }
    for (const { tier } of setTiers(gear)) for (const k in tier.pts || {}) o[k] = (o[k] || 0) + tier.pts[k];   // set bonuses count as gear points
    return o; };
  /* Mac takes it apart (§13w): rarer and higher level gives more */
  const dismantle = (it) => { const k = 1 + it.rar * 0.8 + (it.lv - 1) * 0.15, o = { scrap: Math.round(2 * k), nail: Math.round(1.2 * k) };
    if (it.rar >= 2 || it.slot === 'body' || it.slot === 'shoes' || it.slot === 'gloves' || it.slot === 'pants') o.cloth = Math.round(1 * k); return o; };
  /* a weapon item's numbers on top of the base pistol / the rifle */
  const weapon = (it, GUN) => { const B = it && BASE[it.kind], base = B ? Object.assign({ spread: 0 }, GUN, B) : GUN; if (!it) return base; const p = pts(it);
    return Object.assign({}, base, { dmg: base.dmg * (1 + (p.dmg || 0) / 100), wear: base.wear * (1 + (p.dur || 0) / 100), rifle: it.kind === 'rifle' ? 1 : 0, kind: it.kind }); };
  root.GEAR = { SLOTS, RAR, KINDS, MAIN, SETS, BOSS_SET, LOC_SETS, SET_CHANCE, setById, setOf, setCount, setTiers, setFx, slotOfKind, POOL, CAP, ODDS, CHANCE, RIFLE, CROSSBOW, FLAMER, POCKET: 3, STASH: 12, roll, kindOf, pts, sum, dismantle, weapon };
  if (typeof module !== 'undefined') module.exports = root.GEAR;
})(typeof window !== 'undefined' ? window : globalThis);
