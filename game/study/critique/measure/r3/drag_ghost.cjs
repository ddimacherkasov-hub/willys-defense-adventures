// Finger drag of the BUILD ghost (pl.dr): world shift = finger shift, but the camera follows 2/3 of the ghost's move
// ((S.x + 2·ghost)/3), so on screen the ghost travels a third of the finger's way and slides out from under it.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const S = rich(clearFarm()); Object.assign(S, { x: 900, y: 1300, vx: 0, vy: 0 }); run(S, 60);
S.menu = 'build'; const row = SIM.BUILD_ROWS(S).find((b) => b.id === 'garden'); SIM.step(S, { click: 1, cx: row.x, cy: row.y }); run(S, 240);
const scr = () => [S.place.x - S.cam[0], S.place.y - S.cam[1]];
const s0 = scr(); const fx0 = s0[0], fy0 = s0[1];   // the finger lands right on the ghost
console.log('ghost on screen at', s0.map(r), '— finger lands on it');
for (let i = 0; i <= 120; i++) SIM.step(S, { press: 1, px: fx0 + 400 * i / 120, py: fy0, click: i === 0 ? 1 : 0, cx: fx0, cy: fy0 });
for (let i = 0; i < 120; i++) SIM.step(S, { press: 1, px: fx0 + 400, py: fy0 });
const s1 = scr(); console.log('finger moved 400 px right and held 1 s: ghost on screen at', s1.map(r), '| finger at', r(fx0 + 400), r(fy0), '| gap', r(fx0 + 400 - s1[0]), 'px');
