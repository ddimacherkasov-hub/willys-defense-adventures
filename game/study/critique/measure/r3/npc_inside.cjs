// Mac stands at workshop.x + 190 and Doc at hospital.x − 150 (sim.js npc targets); NPCs walk without collide.
// placeOk spaces buildings only from each other's middles, so a neighbour can be placed right on top of Mac's / Doc's spot.
const { SIM, run, clearFarm, rich, F, r } = require('./common.cjs');
const S = rich(clearFarm()); S.intro = 99; S.npc = [{ i: 0, k: 'doctor', rig: 'npc_doctor', x: 600, y: 905, tx: 600, ty: 905, face: 1, dist: 0, sp: 0 }, { i: 1, k: 'mechanic', rig: 'npc_mechanic', x: 860, y: 935, tx: 860, ty: 935, face: 1, dist: 0, sp: 0 }]; Object.assign(S, { x: 200, y: 1550 }); S.built = { workshop: 1 }; run(S, 2);
const ws = F.PLOTS.find((p) => p.id === 'workshop'), mac = [ws.x + 190, ws.y - 10]; let best = null;
for (let x = mac[0] - 200; x <= mac[0] + 200; x += 5) for (let y = mac[1] - 200; y <= mac[1] + 200; y += 5) if (SIM.placeOk(S, 'hospital', x, y)) { const d = Math.hypot(x - mac[0], y - 10 - mac[1]); if (!best || d < best.d) best = { x, y, d }; }
console.log('Mac\'s spot', mac, '| closest legal hospital', best.x, best.y, '— its solid (r 85) middle is', r(best.d), 'px from Mac\'s spot');
S.built.hospital = 1; S.plotPos = { hospital: [best.x, best.y] }; run(S, 120 * 8);
const m = S.npc.find((n) => n.k === 'mechanic'); console.log('8 s later Mac stands at', r(m.x), r(m.y), '— distance to the hospital middle', r(Math.hypot(m.x - best.x, m.y - (best.y - 10))), 'px (inside its solid if < 85)');
// can the hero reach Mac to open the shop (ctx 'work' / 'mac')?
let ok = 0; for (let a = 0; a < 24; a++) { Object.assign(S, { x: m.x + Math.cos(a / 24 * 6.28) * 150, y: m.y + Math.sin(a / 24 * 6.28) * 120, vx: 0, vy: 0 }); SIM.step(S, {}); if (S.ctx && (S.ctx.k === 'work' || S.ctx.k === 'mac')) ok++; }
console.log('hero spots round Mac with the MAC prompt:', ok, 'of 24');
