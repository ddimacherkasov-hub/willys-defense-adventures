// The editor still lists every unbuilt plot ('plot:hospital' …) as a thing: since §13ue the plots are invisible
// (no rope square, no arrow), but in the editor they are pickable, get a marker dot, and block whatever is dropped on them.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const S = rich(clearFarm()); Object.assign(S, { x: 200, y: 1550 }); run(S, 2); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2);
console.log('built:', JSON.stringify(S.built), '| editOn', SIM.editOn(S)); SIM.ED.enter(S);
const T = SIM.ED.things(S, F).filter((o) => o.key.startsWith('plot:')); console.log('editor things for plots:', T.map((o) => `${o.key}@${o.x},${o.y} fr${o.fr}`).join('  '));
const hp = F.PLOTS.find((p) => p.id === 'hospital');
const pk = SIM.ED.pick(S, F, hp.x, hp.y - 80); console.log('tap on the empty grass at the hospital\'s old plot picks:', pk && pk.key);
// drag the storehouse onto that empty grass
S.lay = { farm: { mv: { store: [hp.x, hp.y + 20] } } }; SIM.ED.apply(S, F); const c = SIM.ED.clash(S, F, 'store');
console.log('storehouse dropped on the empty grass where the hospital plot used to be: clash with', c && c.key, '| fits?', SIM.ED.fits(S, F, 'store'));
// a tree too
S.lay = { farm: { add: [{ t: 'tree', x: hp.x, y: hp.y, s: 1, f: 0 }] } }; SIM.ED.apply(S, F); console.log('a new tree there: clash with', (SIM.ED.clash(S, F, 'add:0') || {}).key);
// the BUILD ghost, by contrast, is happy there
S.lay = {}; SIM.ED.apply(S, F); S.edit = null; console.log('BUILD placeOk(workshop) on the same grass:', SIM.placeOk(S, 'workshop', hp.x, hp.y));
// the level-2 plots at base level 1 (house, doghouse) are not in the editor; at base level 2 they are, though unbuilt
S.baseLv = 2; SIM.ED.enter(S); console.log('base level 2: editor things', SIM.ED.things(S, F).filter((o) => o.key.startsWith('plot:')).map((o) => o.key).join(' '));
