// live/strings.js — every in-game string, per language (willy.md §4). English first; add STR.uk etc. later.
// Use T('key', { n: 5 }) in the scene; never write UI text directly in scene.js.
window.STR = window.STR || {};
STR.en = {
  hint: 'Left thumb: move. Right thumb: hold FIRE. Keys: WASD move, Space fire, 1 medkit, 2 food, 3 reload, 4 swap gun/bat.',
  fire: 'FIRE',
  jammed: 'JAMMED!', hit: 'HIT', swap: 'SWAP', gun_s: 'GUN', bat_s: 'BAT',
  cleared: 'CLEARED {n}/{m}',
  rule1: 'RULE #1: MOVE TO DODGE',
  rule2: 'RULE #2: THE DOG IS ALWAYS RIGHT',
  rule3: 'RULE #3: LOOT DOESN\'T PICK ITSELF UP',
  farm_done: 'FARM CLEARED!',
  down: 'YOU GOT BITTEN. AGAIN.',
  lv: 'LV',
  mob: 'MOBILITY',
  reload: 'RELOAD',
  reloading: 'RELOADING',
};
window.LANG = (() => { try { return localStorage.getItem('wda.lang') || 'en'; } catch (e) { return 'en'; } })();
window.T = (k, v = {}) => String((STR[LANG] || {})[k] ?? STR.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => (v[n] ?? ''));
