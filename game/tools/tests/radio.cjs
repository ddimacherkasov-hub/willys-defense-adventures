// tools/tests/radio.cjs — Mitch and the radio (willy.md §14.4а): meeting him at the water tower, the ladder, the radio room,
//   the car battery, the pump, the first broadcast, newcomers by radio, SOS calls, beds, saves.
//   cd game && node tools/tests/radio.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, R = K.RADIO, DAY = SIM.FDAY.len, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, inp || {}); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99;
  if (!S.npc.length) S.npc = SIM.NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, dist: 0, sp: 0, face: 1 }));
  S.z = S.z.filter((z) => !z.outer); return S; };
const toMorning = (S) => { const u = ((S.fT % DAY) + DAY) % DAY; S.fT += DAY - u - 0.5; run(S, 1); };
const act = { click: 1, cx: SIM.BTN.act1.x, cy: SIM.BTN.act1.y };
const rich = (S) => { Object.assign(S.store, { plank: 50, nail: 50, scrap: 50, cloth: 50 }); };

const S = clearFarm(); rich(S); const [tx, ty] = SIM.WATER_TOWER, F = SIM.TOWER_FOOT();
ok(!SIM.mitchOf(S) && !S.mitch, 'Mitch is not at the farm yet (up on the tower)');
ok(SIM.people(S).length === 2, 'he does not eat before he comes down');
// 1. meet him
S.x = tx - 300; S.y = ty + 300; run(S, 0.2);
ok(S.mitch === 1 && SIM.mitchOf(S), 'walk up to the tower: Mitch calls down and joins');
ok(S.lines.some((l) => l.key === 'mitch_hey'), '"Hey! Down there! Is it over?"');
ok(SIM.people(S).includes('mitch'), 'now he eats with the others');
run(S, 3.5); ok(SIM.mitchOf(S).up === 0, 'he climbs down to the foot of the tower');
// 2. the ladder
S.x = F[0]; S.y = F[1] + 40; run(S, 0.1); ok(S.ctx && S.ctx.k === 'ladder', 'at the tower: FIX LADDER');
const p0 = S.store.plank; SIM.step(S, act); ok(S.store.plank === p0 - R.ladder.plank, 'it takes ' + R.ladder.plank + ' planks');
run(S, R.ladderT + 0.5); ok(S.built.ladder, 'the ladder is fixed');
// 3. the radio room
ok(SIM.buildList(S).some((p) => p.id === 'radio'), 'the radio room is in the BUILD list after the ladder');
{ const T = clearFarm(); ok(!SIM.buildList(T).some((p) => p.id === 'radio'), '…and not before'); }
S.built.radio = 1; run(S, 30); const M = SIM.mitchOf(S), sp = SIM.radioSpot(S);
ok(Math.hypot(M.x - sp[0], M.y - sp[1]) < 10, 'Mitch moves into the radio room');
S.x = M.x; S.y = M.y + 30; run(S, 0.1); ok(S.ctx && S.ctx.k === 'onair' && !S.ctx.ok && S.ctx.why === 'battery', 'BROADCAST waits for a car battery');
// 4. the battery: the first car searched in the suburb
S.travel = null; const sub = SIM.LOCS.suburb, ci = sub.CONT.findIndex((c) => c[0] === 'car');
ok(ci >= 0, 'the suburb has cars');
{ const T = Object.assign(clearFarm(), {}); T.built.radio = 1; T.travel = { to: 'suburb', t0: T.t - 99 }; run(T, 3); ok(T.loc === 'suburb', 'off to the suburb');
  const c = T.cont[ci]; c.srch = 99; T.x = sub.CONT[ci][1]; T.y = sub.CONT[ci][2] + 60; T.z = []; run(T, 4);
  const bat = T.loot.find((l) => l.k === 'battery'); ok(!!bat, 'a car battery drops from the car');
  if (bat) { T.x = bat.x1; T.y = bat.y1; run(T, 1.5); } ok(T.battery === 1, 'picked up: S.battery'); }
S.battery = 1;
// 5. the pump
S.x = F[0]; S.y = F[1] + 40; run(S, 0.1); ok(S.ctx && S.ctx.k === 'pump', 'with the battery: REPAIR PUMP at the tower');
const sc0 = S.store.scrap; SIM.step(S, act); ok(S.store.scrap === sc0 - R.pump.scrap, 'scrap paid'); run(S, R.pumpT + 0.5); ok(S.built.pump, 'the pump works');
ok(SIM.slotsOf(S, 'pump') === 2 && SIM.workJobs(S).includes('pump'), 'two places at the pump in WORKERS');
S.rescued = [{ id: 0, role: 'builder' }]; S.work = { r0: 'pump' };
ok(Math.abs(SIM.yieldOf(S, 'pump').water - K.JOBS.pump.water * K.JOBS.own) < 1e-6, 'a builder pumps ' + K.JOBS.pump.water * K.JOBS.own + ' water a day (own trade)');
run(S, 40); ok(S.rescued[0].at === 'pump', 'he walks to the tower and works the pump');
// 6. on the air
S.x = SIM.mitchOf(S).x; S.y = SIM.mitchOf(S).y + 30; run(S, 0.1); ok(S.ctx && S.ctx.k === 'onair' && S.ctx.ok, 'BROADCAST is ready');
SIM.step(S, act); ok(S.radio === 1 && S.ev.some((e) => e.k === 'onair'), 'Willy\'s Farm is on the air');
ok(S.lines.some((l) => l.key === 'mitch_onair'), 'Mitch: "This is Willy\'s Farm…"');
ok(['mitch', 'ladder', 'radio', 'battery', 'pump', 'onair'].every((id) => SIM.QUESTS.some((q) => q.id === id)), 'six tasks in Mitch\'s chain');
// newcomers: every 3 days while there is a bed
S.food = S.water = 999; const n0 = S.rescued.length, bd = SIM.beds(S);
ok(bd === R.beds0, 'beds: ' + R.beds0 + ' without the survivors\' house');
for (let d = 0; d < SIM.callEvery(S); d++) toMorning(S);
ok(S.rescued.length === n0 + 1 && S.ev.some((e) => e.k === 'arrive'), 'after ' + SIM.callEvery(S) + ' days a newcomer arrives');
for (let d = 0; d < 9; d++) toMorning(S); ok(S.rescued.length === bd, 'no more than the beds (' + S.rescued.length + ' / ' + bd + ')');
S.built.house = 1; S.blv.house = 1; ok(SIM.beds(S) === R.beds0 + R.bedsPer, 'the survivors\' house: +' + R.bedsPer + ' beds');
// SOS
{ const T = clearFarm(); Object.assign(T, { radio: 1, food: 999, water: 999, lastCall: 99 }); T.away.suburb = { z: [], loot: [], gas: [], splats: [], cont: [] };
  for (let d = 0; d < 12 && !T.sos; d++) toMorning(T); ok(!!T.sos && SIM.LOCS[T.sos.loc] && !SIM.LOCS[T.sos.loc].home, 'the radio catches an SOS call (' + (T.sos && T.sos.loc) + ')');
  ok(T.ev.some((e) => e.k === 'sos'), 'an SOS banner');
  const loc = T.sos.loc; T.travel = { to: loc, t0: T.t - 99 }; run(T, 3); ok(T.loc === loc && T.resc && T.resc.loc === loc, 'going there: a survivor surely calls for help');
}
{ const T = clearFarm(); Object.assign(T, { radio: 1, food: 999, water: 999, lastCall: 99 }); T.sos = { loc: 'x', until: T.day }; toMorning(T); toMorning(T); ok(!T.sos || T.sos.loc !== 'x', 'an old call fades after ' + R.sosDays + ' days'); }
{ const T = clearFarm(); for (let d = 0; d < 8; d++) toMorning(T); ok(!T.sos && !(T.rescued || []).length, 'no radio: no calls, nobody comes'); }
// saves and death
{ const T = clearFarm(); Object.assign(T, { mitch: 1, battery: 1, radio: 1, sos: { loc: 'gas', until: 9 }, lastCall: 4 }); T.npc.push({ i: 2, k: 'mitch', rig: 'npc_mitch', x: 1, y: 1, tx: 1, ty: 1, up: 0 });
  T.hp = 0; T.downT = T.t - 5; const N = SIM.respawn(T, 0); ok(N.mitch === 1 && N.radio === 1 && N.battery === 1 && N.sos.loc === 'gas' && SIM.mitchOf(N), 'after a death Mitch and the radio stay');
  const O = clearFarm(); delete O.mitch; run(O, 0.2); ok(!SIM.mitchOf(O) && SIM.activeQ, 'an old save: Mitch is still up on the tower'); }

console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
