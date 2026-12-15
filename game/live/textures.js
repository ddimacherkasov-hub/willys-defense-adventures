// Level art is derived from the live layouts. Unclassified sprites stay shared.
(function (root) {
  function groups(levels, assets, pins = {}) {
    const local = new Map(), shared = new Set(Object.keys(assets));
    const always = new Set(levels.farm.DECOR.map(d => d[0]));
    // County map overlays must render before the destination loads.
    for (const pin of Object.values(pins)) if (pin.art) always.add(pin.art);
    for (const [id, level] of Object.entries(levels)) {
      const names = new Set();
      if (id !== 'farm') {
        const add = n => {
          if (assets[n] && !always.has(n)) { names.add(n); shared.delete(n); }
        };
        add('bg_mm_' + id);
        for (const d of level.DECOR) add(d[0]);
        for (const n of level.TUFTSET || []) add(n);
        for (const n of ['sand_track_tex', 'gravel_tex']) if (level.GROUND2?.tex === n) add(n);
      }
      local.set(id, names);
    }
    return { shared, local };
  }

  function create(levels, assets, load, release, progress, eager = false, pins = {}) {
    const { shared, local } = groups(levels, assets, pins);
    const loaded = new Set();
    let current = '';
    const key = (id, next) => eager ? '*' : id + '/' + (next || id);
    async function prepare(id, next) {
      const wanted = new Set(eager ? Object.keys(assets) : shared);
      for (const loc of [id, next]) for (const n of local.get(loc) || []) wanted.add(n);
      const pending = [...wanted].filter(n => !loaded.has(n));
      let done = 0, cursor = 0, error;
      // Keep the previous scene until every new texture is ready, including retries.
      if (pending.length) progress(0, pending.length);
      async function worker() {
        while (!error && cursor < pending.length) {
          const n = pending[cursor++];
          try {
            await load(n);
            loaded.add(n);
            progress(++done, pending.length);
          } catch (e) { error = e; }
        }
      }
      await Promise.all(Array.from({ length: Math.min(12, pending.length) }, worker));
      if (error) { current = ''; throw error; }
      for (const n of loaded) if (!wanted.has(n)) { release(n); loaded.delete(n); }
      current = key(id, next);
    }
    return { prepare, ready: (id, next) => current === key(id, next), count: () => loaded.size };
  }
  root.TextureSets = { groups, create };
})(typeof window === 'undefined' ? module.exports : window);
