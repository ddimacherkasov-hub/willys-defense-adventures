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
  };
  // strength per location tier (§6: HP ×1.35, damage ×1.25 per location after the first raid location, tier 1)
  const TIER = { hp: 1.35, dmg: 1.25 };
  const mul = (tier) => { const n = Math.max(0, (tier || 1) - 1); return { hp: Math.pow(TIER.hp, n), dmg: Math.pow(TIER.dmg, n) }; };
  // a weighted pick from a location's mix { type: percent }; no mix → shamblers only
  const pickType = (mix, u) => { if (!mix) return 'shambler'; const ks = Object.keys(mix).filter((k) => T[k]), tot = ks.reduce((a, k) => a + mix[k], 0);
    let x = u * tot; for (const k of ks) if ((x -= mix[k]) < 0) return k; return ks[ks.length - 1] || 'shambler'; };
  root.ZTYPES = { T, TIER, mul, pickType };
  if (typeof module !== 'undefined') module.exports = root.ZTYPES;
})(typeof window !== 'undefined' ? window : globalThis);
