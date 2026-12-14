// DONE in the editor puts Willy out by the door whenever anything was moved (e.moved), even a tree at the far end of the farm
// while he stood inside his own (unmoved) home: (bi !== e.inB || e.moved) in editor.js DONE.
const { SIM, run, clearFarm, F, r } = require('./common.cjs');
const S = clearFarm(); S.baseLv = 2; run(S, 2); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2);
const g = F.BLDS.find((q) => q.home); Object.assign(S, { x: g.inn[0], y: g.inn[1] - 40, vx: 0, vy: 0 }); run(S, 2);
console.log('Willy inside his home?', SIM.inBld(S.x, S.y) >= 0, 'at', r(S.x), r(S.y), '| editOn', SIM.editOn(S));
SIM.step(S, { editKey: 1 }); console.log('editor open', !!S.edit);
// drag tree 0 a little (far from the home)
const T0 = SIM.ED.things(S, F).find((o) => o.key === 'tree:0'); const cam = S.edit.cam, sx = T0.cx - cam[0], sy = T0.cy - cam[1];
console.log('tree:0 at', T0.x, T0.y, r(Math.hypot(T0.x - S.x, T0.y - S.y)), 'px from Willy');
S.edit.cam[0] = T0.x - 960; S.edit.cam[1] = T0.y - 540; const px = T0.cx - S.edit.cam[0], py = T0.cy - S.edit.cam[1];
SIM.step(S, { click: 1, cx: px, cy: py, press: 1, px, py }); for (let i = 1; i <= 20; i++) SIM.step(S, { press: 1, px: px + i * 3, py }); SIM.step(S, {});
console.log('tree moved?', JSON.stringify((S.lay.farm || {}).mv), '| e.moved', S.edit.moved);
const done = SIM.ED.ui(S).find((b) => b.id === 'done'); SIM.step(S, { click: 1, cx: done.x, cy: done.y });
console.log('after DONE: editor', !!S.edit, '| Willy at', r(S.x), r(S.y), 'inside his home?', SIM.inBld(S.x, S.y) >= 0);
