// live/zombies.js — zombie types as data (willy.md §6 numbers, §13j step 6a). Owned by Denis + Vasily.
// sim.js reads ZTYPES.T for every zombie's numbers by its type (z.t), ZTYPES.mul(tier) for the location's strength and
// ZTYPES.pickType(mix, u) to give each spawn a type from the location's MIX (loc_<id>.js). The shambler equals the old K.Z,
// so the farm (no MIX: all shamblers) plays exactly as before.
// Speeds are view px/s (Willy runs 330): §6 gives them as × Willy.
(function (root) {
  const T = {
    // the slow walker: swing with a clear 0.6 s telegraph
    shambler: { hp: 24, speed: 100, dmg: 4, reach: 66, windup: 0.6, strike: 0.15, recover: 0.9, r: 24, aggro: 460, look: 1.0 },
    // low and slow, waits under the ground and rises (0.8 s, dust: the telegraph) when the hero comes within `wake`
    crawler: { hp: 14, speed: 73, dmg: 3, reach: 54, windup: 0.5, strike: 0.15, recover: 0.9, r: 20, aggro: 460, look: 0.6, wake: 300, rise: 0.8 },
    // runs in bursts (fast / slow phases), still stops to wind up before the hit
    runner: { hp: 30, speed: 215, dmg: 6, reach: 66, windup: 0.55, strike: 0.15, recover: 1.0, r: 22, aggro: 560, look: 1.04, burst: [1.25, 0.45], burstT: 0.9 },
    // big and slow, hits hard; dying, it bursts into a green cloud that hurts while you stand in it
    fatty: { hp: 120, speed: 83, dmg: 12, reach: 84, windup: 0.8, strike: 0.2, recover: 1.2, r: 34, aggro: 420, look: 1.3,
      cloud: { r: 160, grow: 0.4, life: 3.0, dmg: 6, every: 0.5 } },
    // night only (willy.md §13j 6b): a thin hunter with glowing eyes; crouches 0.6 s (the telegraph), then leaps at the hero
    stalker: { hp: 35, speed: 250, dmg: 8, reach: 120, windup: 0.6, strike: 0.3, recover: 1.2, r: 22, aggro: 1400, look: 1.02, leap: 720 },
    // keeps its distance and spits a slow, visible glob (dodge by moving)
    spitter: { hp: 40, speed: 116, dmg: 8, reach: 0, windup: 0.7, strike: 0.15, recover: 1.6, r: 22, aggro: 620, look: 1.0,
      keep: [280, 470], spit: { speed: 430, r: 26, range: 680 } },
    // a former guard with a rifle (willy.md §13x): keeps far back, aims a red laser for 0.9 s (locked for the last 0.3 s), then a
    // visible bullet flies straight along the laser — step out of the line
    shooter: { hp: 45, speed: 100, dmg: 10, reach: 0, windup: 0.9, strike: 0.1, recover: 2.2, r: 22, aggro: 720, look: 1.02,
      keep: [380, 560], shoot: { speed: 720, r: 14, range: 950, lock: 0.3 } },
    // ---- mini-bosses (willy.md §13j 6d): one per location, guards the gold stash, never comes back once dead ----
    // hp = 15 shamblers (× the location tier like everyone); `leash`: how far from home it follows; `atk`: its attacks in
    // priority order, each with its own cooldown `cd`, distance window [min, max] and wind-up (the telegraph on the ground):
    //   swipe { len, w }: a strip towards the hero      circle { off, r }: a circle `off` ahead (0: around itself)
    //   charge { len, w, speed }: a strip, then it runs along it      lob { r, fly }: a thrown can lands where the hero stood
    //   shot { n, spread, speed, r, range, kind }: visible projectiles      call { n, r }: crawlers rise around the hero
    neighbor: { boss: 1, hp: 360, speed: 125, dmg: 10, reach: 120, strike: 0.2, recover: 0.8, r: 46, aggro: 560, look: 2.2, leash: 1200,
      atk: [{ k: 'lob', min: 260, max: 720, windup: 0.6, fly: 1.0, r: 150, dmg: 14, cd: 4.5 },
        { k: 'swipe', min: 0, max: 210, windup: 0.75, len: 230, w: 110, dmg: 10, cd: 1.6 }] },
    trucker: { boss: 1, hp: 360, speed: 110, dmg: 12, reach: 120, strike: 0.25, recover: 1.0, r: 50, aggro: 560, look: 2.3, leash: 1200,
      atk: [{ k: 'charge', min: 250, max: 650, windup: 0.9, len: 700, w: 110, speed: 1000, dmg: 16, cd: 5 },
        { k: 'circle', min: 0, max: 200, windup: 0.85, off: 0, r: 230, dmg: 12, cd: 2.2 }] },
    foreman: { boss: 1, hp: 360, speed: 115, dmg: 16, reach: 140, strike: 0.2, recover: 0.9, r: 48, aggro: 560, look: 2.2, leash: 1200,
      atk: [{ k: 'shot', min: 250, max: 700, windup: 0.6, n: 1, spread: 0, speed: 600, r: 24, range: 760, dmg: 9, kind: 'brick', cd: 2.6 },
        { k: 'circle', min: 0, max: 220, windup: 0.8, off: 120, r: 150, dmg: 13, cd: 1.8 }] },
    bongo: { boss: 1, hp: 360, speed: 120, dmg: 10, reach: 110, strike: 0.2, recover: 0.8, r: 46, aggro: 560, look: 2.2, leash: 1200,
      atk: [{ k: 'call', min: 0, max: 700, windup: 1.0, n: 2, r: 230, cap: 3, cd: 9 },
        { k: 'shot', min: 220, max: 680, windup: 0.7, n: 3, spread: 0.32, speed: 430, r: 26, range: 700, dmg: 8, kind: 'goo', cd: 2.8 },
        { k: 'swipe', min: 0, max: 190, windup: 0.6, len: 200, w: 120, dmg: 10, cd: 1.4 }] },
    // willy.md §13x: the supermarket's Store Manager rams with his cart and throws cans; the school's Janitor sweeps the mop
    // round him, throws slime and calls the kids (crawlers)
    manager: { boss: 1, hp: 360, speed: 115, dmg: 12, reach: 120, strike: 0.2, recover: 0.9, r: 48, aggro: 560, look: 2.2, leash: 1200,
      atk: [{ k: 'charge', min: 240, max: 640, windup: 0.85, len: 640, w: 120, speed: 980, dmg: 15, cd: 5 },
        { k: 'shot', min: 200, max: 680, windup: 0.6, n: 3, spread: 0.25, speed: 560, r: 22, range: 720, dmg: 8, kind: 'can', cd: 3 },
        { k: 'swipe', min: 0, max: 200, windup: 0.7, len: 220, w: 110, dmg: 11, cd: 1.6 }] },
    janitor: { boss: 1, hp: 360, speed: 110, dmg: 12, reach: 130, strike: 0.2, recover: 0.9, r: 48, aggro: 560, look: 2.25, leash: 1200,
      atk: [{ k: 'circle', min: 0, max: 230, windup: 0.8, off: 0, r: 240, dmg: 12, cd: 2.2 },
        { k: 'shot', min: 220, max: 700, windup: 0.7, n: 1, spread: 0, speed: 460, r: 30, range: 720, dmg: 11, kind: 'slime', cd: 2.8 },
        { k: 'call', min: 0, max: 700, windup: 1.0, n: 2, r: 230, cap: 3, cd: 10 }] },
    // willy.md §13f, §14.5а: Big Bertha leads the Great Broadcast and every 5th Horde; a farm woman twice a man's height with a
    // pitchfork: a slam round her and a long thrust, and after each blow she is stuck for 2 s (`stuck`): the window to hurt her
    bertha: { boss: 1, hp: 900, speed: 95, dmg: 14, reach: 150, strike: 0.25, recover: 1.0, r: 70, aggro: 900, look: 3.2, leash: 2400,
      atk: [{ k: 'circle', min: 0, max: 240, windup: 1.1, off: 0, r: 280, dmg: 16, cd: 4, stuck: 2 },
        { k: 'swipe', min: 0, max: 480, windup: 0.95, len: 460, w: 110, dmg: 18, cd: 2.6, stuck: 2 }] },
  };
  // strength per location tier (§6: HP ×1.35, damage ×1.25 per location after the first raid location, tier 1)
  const TIER = { hp: 1.35, dmg: 1.25 };
  // bosses grow with the tier linearly (balance pass, willy.md §13j): HP +25 %, damage +15 % per tier after the first
  const BOSS_TIER = { hp: 0.25, dmg: 0.15 };
  const bmul = (tier) => { const n = Math.max(0, (tier || 1) - 1); return { hp: 1 + BOSS_TIER.hp * n, dmg: 1 + BOSS_TIER.dmg * n }; };
  const mul = (tier) => { const n = Math.max(0, (tier || 1) - 1); return { hp: Math.pow(TIER.hp, n), dmg: Math.pow(TIER.dmg, n) }; };
  // a weighted pick from a location's mix { type: percent }; no mix → shamblers only
  const pickType = (mix, u) => { if (!mix) return 'shambler'; const ks = Object.keys(mix).filter((k) => T[k]), tot = ks.reduce((a, k) => a + mix[k], 0);
    let x = u * tot; for (const k of ks) if ((x -= mix[k]) < 0) return k; return ks[ks.length - 1] || 'shambler'; };
  root.ZTYPES = { T, TIER, mul, pickType, BOSS_TIER, bmul };
  if (typeof module !== 'undefined') module.exports = root.ZTYPES;
})(typeof window !== 'undefined' ? window : globalThis);
