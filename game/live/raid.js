// live/raid.js — the county map and the pre-raid briefing, as data (willy.md §13j, steps 5a and 5b). Owned by Denis + Vasily.
// PINS: where each location sits on the painted map art/gen/county_map.png (fractions 0..1 of the picture), and on which
// side of the pin its label goes ('down' / 'up'). MAP_AR: the picture's aspect. sim.js lays the pins out on screen (mapCards),
// scene.js draws the map, the pins and the briefing panel. A location without a pin falls back to the old card row.
(function (root) {
  const RAID = {
    MAP: 'county_map', MAP_AR: 1920 / 1080,
    PINS: {
      farm: { u: 0.140, v: 0.430, label: 'down' },
      suburb: { u: 0.485, v: 0.245, label: 'down' },
      gas: { u: 0.830, v: 0.245, label: 'down' },
      industrial: { u: 0.880, v: 0.690, label: 'down' },
      park: { u: 0.525, v: 0.780, label: 'up' },
      supermarket: { u: 0.640, v: 0.450, label: 'down', art: 'sm_building', aw: 0.115 },   // not on the painted map: drawn on top (willy.md §13x)
      school: { u: 0.700, v: 0.945, label: 'up', art: 'school_building', aw: 0.085 },
    },
    // the briefing: warn when the gun is this worn / the hero this hurt
    WARN: { cond: 0.3, hp: 50 },
    // time passes in a raid (willy.md §13j step 6b): day, then dusk, then night; at night zombies come from the edges
    // day / dusk (s), zombie speed at night, reinforcements every `every` s (1–2), not closer than `far` to the hero, at most
    // `cap` alive (§11), a share `stalk` of them night stalkers; containers broken at night give LOOT.K.NIGHT
    NIGHT: { day: 180, dusk: 60, speed: 1.15, every: 12, far: 900, cap: 40, stalk: 0.25 },
    // noise draws zombies (willy.md §13j step 6c): the radius of each loud sound (the bat and searching a car are quiet);
    // an idle zombie inside walks to the spot at `speed` × its own, looks around `look` s there, gives up after `give` s
    NOISE: { gun: 600, sg: 800, boom: 1000, cont: 450, speed: 0.85, look: 2.5, give: 10 },
    // a mini-boss killed (willy.md §13j 6d): XP, rolls of the gold-stash table, coins × the location tier; it never comes back
    BOSS: { xp: 150, rolls: 2, coins: 4 },
    // a share of the killed zombies stands at its spot again on every new trip to a visited location (willy.md §13j 6e),
    // like the containers' restock; not the boss, the night ones or Bongo's crawlers
    RETURN: 0.35,
    // the "rescue a survivor" event (willy.md §13j step 7): chance per raid, zombies around them (guards + tier) in a ring,
    // no zombie within `clear` and the hero within `join` → they follow; leave with them within `keep` → rescued (+xp);
    // they call for help when the hero is within `call`. Roles: who they are at the base (the base work is the partner's part)
    RESCUE: { chance: 0.25, guards: 4, ring: 230, clear: 400, join: 160, keep: 600, call: 1100, xp: 80, roles: ['guard', 'garden', 'medic', 'builder', 'seller'] },
  };
  root.RAID = RAID;
  if (typeof module !== 'undefined') module.exports = RAID;
})(typeof window !== 'undefined' ? window : globalThis);
