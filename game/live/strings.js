// live/strings.js — every in-game string, per language (willy.md §4). English first; add STR.uk etc. later.
// Use T('key', { n: 5 }) in the scene; never write UI text directly in scene.js.
window.STR = window.STR || {};
STR.en = {
  hint: 'Left thumb: move. Right thumb: hold FIRE. Keys: WASD move, Space fire, 1 medkit, 2 food, 3 reload, 4 swap gun/bat.',
  fire: 'FIRE',
  jammed: 'JAMMED!',
  plot_hospital: 'BUILD A HOSPITAL', plot_garden: 'PLANT A GARDEN', plot_house: 'BUILD A HOUSE', plot_doghouse: 'BUILD A DOGHOUSE',
  built_hospital: 'HOSPITAL BUILT!', built_garden: 'GARDEN PLANTED!', built_house: 'HOUSE BUILT!', built_doghouse: 'DOGHOUSE BUILT!',
  upgrade: 'UPGRADE', base_lv: 'BASE LEVEL', up_hint: 'Unlocks a house and a doghouse', food_n: 'FOOD', free: 'FREE',
  paused: 'PAUSED', m_resume: 'RESUME', m_map: 'MAP', m_newgame: 'NEW GAME', blood: 'BLOOD', red: 'RED', slime: 'GREEN SLIME',
  new_q: 'START A NEW GAME?', new_sub: 'All progress on this phone will be lost.', yes: 'YES, START OVER', no: 'NO', tap_close: 'Tap anywhere to close', continue: 'Tap to continue',
  stored: 'STORED', need: 'NOT ENOUGH MATERIALS', mint: 'NOTHING TO FIX', repaired: 'ALL FIXED!', built_workshop: 'WORKSHOP BUILT!',
  map: 'MAP', build: 'BUILD', make_shells: 'SHELLS ×6', repair: 'REPAIR', workshop: 'WORKSHOP', plot_workshop: 'BUILD A WORKSHOP',
  truck_locked: 'Clear the farm first: the truck can wait.', m_plank: 'planks', m_scrap: 'scrap', m_nail: 'nails', m_cloth: 'cloth',
  danger: 'DANGER', b_zombies: 'ZOMBIES: {n} / {m}', b_new: 'NEVER BEEN HERE', b_cont: 'TO SEARCH: {n} / {m}', b_more: 'MORE OF:', b_with: 'YOU CARRY',
  w_worn: 'Your gun is worn: it will jam.', w_noshells: 'No shotgun shells.', w_hp: 'You are hurt. Heal first?', go: 'GO!', back: 'BACK',
  locked: 'LOCKED', need_clear: 'CLEAR {n}% OF', cleared_pct: 'CLEARED {n}%', searching: 'SEARCHING',
  map_title: 'WHERE TO?', you_are_here: 'YOU ARE HERE', home: 'HOME', zombies: 'zombies', driving_to: 'DRIVING TO',
  tips: 'The dog fetches loot. Let him!|Drop materials at the barn door: they go to storage.|A worn gun jams. Mac fixes it at the workshop.|Shotgun: get close, then pull.|Food also restores mobility.|Bat swings by itself when they get too close.|Smash crates with the bat: no bullets wasted.|Stand still next to a car to search it.|Gold stashes hold the best loot. Zombies guard them.',
  no_shells: 'NO SHELLS', shells: 'SHELLS', sg_found: 'SHOTGUN FOUND!', sg_found2: 'No shells... yet. Maybe someone can make some?',
  doc1: 'Thank you! We hid in that barn for days.', mec1: 'Name\'s Mac. I fix things. Guns too.',
  doc2: 'I\'m Doc. Hurt? Stand by me, I\'ll patch you up.', mec_find: 'There\'s an old shotgun on this farm. Find it!',
  mec_sg: 'That old shotgun? Here, I made you shells!', mec_more: 'Fresh shells, kid. Don\'t waste \'em.', hit: 'HIT', swap: 'SWAP', gun_s: 'GUN', bat_s: 'BAT',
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
