// tools/tests/jobs.cjs — people at work (willy.md §14.3а): places, the WORKERS panel, output into the storehouse, levels,
//   the defender's post, the farm while the game was closed, old saves.
//   cd game && node tools/tests/jobs.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, J = K.JOBS, DAY = SIM.FDAY.len, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, inp || {}); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99;
  if (!S.npc.length) S.npc = SIM.NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, dist: 0, sp: 0, face: 1 }));
  return S; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);
const tapAt = (S, x, y) => { SIM.step(S, { click: 1, cx: x, cy: y, px: x, py: y }); };

// places and who stands there
const S = clearFarm(); S.built = { workshop: 1, hospital: 1, garden: 1, barrel: 1 }; S.blv = {};
S.rescued = [{ id: 0, role: 'garden' }, { id: 1, role: 'guard' }, { id: 2, role: 'medic' }];
ok(SIM.slotsOf(S, 'garden') === 1 && SIM.slotsOf(S, 'post') === 0, 'level 1: one place; no post yet');
S.blv.garden = 2; ok(SIM.slotsOf(S, 'garden') === 2, 'level 2: two places'); S.blv.garden = 1;
ok(SIM.crew(S, 'workshop').join() === 'mechanic' && SIM.crew(S, 'hospital').join() === 'doctor', 'Mac and Doc stand in their buildings');
ok(SIM.idle(S).length === 3, 'three survivors free');
// the panel: tap the garden's empty place, then Granny Rose
S.menu = 'workers'; let R = SIM.WORK_ROWS(S);
const g0 = R.find((b) => b.id === 'slot' && b.job === 'garden' && b.k === 0); tapAt(S, g0.x, g0.y);
ok(S.wsel === 'garden', 'tap an empty place: it is picked');
R = SIM.WORK_ROWS(S); const rose = R.find((b) => b.id === 'idle' && b.who === 'r0'); tapAt(S, rose.x, rose.y);
ok(S.work.r0 === 'garden' && SIM.crew(S, 'garden').join() === 'r0', 'then a free person: she goes to the garden');
R = SIM.WORK_ROWS(S); const hk = R.find((b) => b.id === 'slot' && b.job === 'hospital' && b.k === 1);
ok(hk && hk.lock === 1, 'the hospital\'s second place is locked at level 1');
const mac = R.find((b) => b.id === 'slot' && b.job === 'workshop' && b.k === 0); tapAt(S, mac.x, mac.y);
ok(SIM.crew(S, 'workshop').join() === 'mechanic', 'Mac cannot be taken off');
R = SIM.WORK_ROWS(S); const g1 = R.find((b) => b.id === 'slot' && b.job === 'garden' && b.k === 0); tapAt(S, g1.x, g1.y);
ok(!S.work.r0 && SIM.idle(S).includes('r0'), 'tap a worker: free again');
// the other order: a person first, then the place
R = SIM.WORK_ROWS(S); tapAt(S, R.find((b) => b.id === 'idle' && b.who === 'r0').x, R.find((b) => b.id === 'idle' && b.who === 'r0').y);
ok(S.wpick === 'r0', 'tap a free person: picked');
R = SIM.WORK_ROWS(S); { const b = R.find((q) => q.id === 'slot' && q.job === 'garden' && q.k === 0); tapAt(S, b.x, b.y); }
ok(S.work.r0 === 'garden', 'then the place: she works there');
tapAt(S, SIM.WORK_CLOSE.x, SIM.WORK_CLOSE.y); ok(!S.menu, 'CLOSE');
// output per day
const y0 = SIM.yieldOf(S, 'garden'); ok(near(y0.food, J.garden.self + J.garden.food * J.own), 'garden: ' + J.garden.self + ' by itself + ' + J.garden.food + ' × 1.5 for a gardener (' + y0.food + ')');
S.rescued[0].role = 'seller'; ok(near(SIM.yieldOf(S, 'garden').food, J.garden.self + J.garden.food), 'not her trade: ×1'); S.rescued[0].role = 'garden';
S.rescued[0].lv = 3; ok(near(SIM.yieldOf(S, 'garden').food, J.garden.self + J.garden.food * J.own * 1.4), 'level 3: +40 %'); S.rescued[0].lv = 1;
S.blv.garden = 2; ok(near(SIM.yieldOf(S, 'garden').food, (J.garden.self + J.garden.food * J.own) * 1.5), 'garden level 2: +50 %'); S.blv.garden = 1;
S.hun = { r0: 1 }; ok(near(SIM.yieldOf(S, 'garden').food, J.garden.self + J.garden.food * J.own * 0.5), 'hungry: half'); S.hun = {};
const ws = SIM.yieldOf(S, 'workshop'); ok(near(ws.shells, J.workshop.shells * J.own) && near(ws.scrap, J.workshop.scrap * J.own), 'Mac makes shells and scrap (' + JSON.stringify(ws) + ')');
ok(near(SIM.yieldOf(S, 'hospital').med, J.hospital.med * J.own), 'Doc makes medkits');
ok(near(SIM.yields(S).water, DAY / K.SHELTER.barrelEvery), 'the barrel: ' + DAY / K.SHELTER.barrelEvery + ' water a day');
// it all goes to the storehouse by itself, over a day
{ const T = clearFarm(); Object.assign(T, { built: { workshop: 1, hospital: 1, garden: 1, barrel: 1 }, blv: {}, rescued: [{ id: 0, role: 'garden' }], work: { r0: 'garden' }, food: 0, water: 0, shells: 0, med: 0, prod: {} });
  T.store.scrap = 0; T.fT = 10; T.x = 300; T.y = 300; const Y = SIM.yields(T); run(T, DAY * 0.5);
  ok(near(T.food, Math.floor(Y.food / 2), 1) && near(T.water, Math.floor(Y.water / 2), 1), 'half a day: food ' + T.food + ', water ' + T.water + ' in the storehouse by themselves');
  ok(T.shells >= Math.floor(Y.shells / 2) - 1 && T.med + T.prod.med > Y.med / 2 - 0.01 && T.store.scrap + T.prod.scrap > Y.scrap / 2 - 0.01, 'shells ' + T.shells + ', medkits ' + T.med + ', scrap ' + T.store.scrap);
  ok(T.ev.some((e) => e.k === 'made'), 'a "+1" pops over the building');
  ok(!(T.garden && T.garden.n) && !(T.barrel && T.barrel.n), 'nothing to pick up by hand any more');
  const r = T.rescued[0]; ok(r.at === 'garden' && Math.hypot(r.x - SIM.LOCS.farm.PLOTS.find((p) => p.id === 'garden').x, r.y - SIM.LOCS.farm.PLOTS.find((p) => p.id === 'garden').y) < 200, 'Granny Rose works at the garden');
  T.fT = SIM.FDAY.day + SIM.FDAY.dusk + 5; run(T, 20); ok(!r.at, 'at night she goes home'); }
// levels: a day at work every morning
{ const T = clearFarm(); Object.assign(T, { built: { garden: 1 }, rescued: [{ id: 0, role: 'garden' }, { id: 1, role: 'medic' }], work: { r0: 'garden' }, food: 99, water: 99 });
  const toMorning = () => { const L = DAY, u = ((T.fT % L) + L) % L; T.fT += L - u - 0.5; run(T, 1); };
  toMorning(); toMorning(); ok(T.rescued[0].lv === 2 && !T.rescued[1].lv, 'two days at work: level 2; the free one stays level 1');
  ok(T.ev.some((e) => e.k === 'plv' && e.lv === 2), 'a LEVEL 2 banner');
  for (let d = 0; d < 12; d++) toMorning(); ok(T.rescued[0].lv === 5, 'fourteen days: level 5, the top'); }
// the defender's post
{ const P = SIM.LOCS.farm.PLOTS.find((p) => p.id === 'post'); ok(P && P.lv === 1 && P.cost.plank === 4, 'the post is in the BUILD list (4 planks, 2 nails, 1 scrap)');
  const T = clearFarm(); Object.assign(T, { built: { post: 1 }, rescued: [{ id: 0, role: 'guard' }], work: { r0: 'post' } }); T.x = 300; T.y = 300; T.fT = 10;
  run(T, 25); ok(T.rescued[0].at === 'post', 'Officer Dale on the post');
  const z = T.z.find((q) => q.deadT >= 0) || T.z[0]; Object.assign(z, { deadT: -1, hp: 20, x: P.x + 300, y: P.y + 60, m: 'idle', outer: 1 }); const hp0 = z.hp;
  run(T, 3); ok(T.ev.some((e) => e.k === 'postshot') && (z.hp < hp0 || z.deadT >= 0), 'he shoots a zombie near the post');
  T.fT = SIM.FDAY.day + SIM.FDAY.dusk + 5; run(T, 5); ok(T.rescued[0].at === 'post', 'and stays there at night'); }
// the farm while the game was closed
{ const T = clearFarm(); Object.assign(T, { built: { garden: 1, barrel: 1 }, blv: {}, rescued: [], work: {}, food: 20, water: 20, prod: {}, offEat: 0 });
  const Y = SIM.yields(T), o = SIM.offline(T, DAY);
  ok(o && near(o.sec, DAY), 'a day away counts');
  ok(T.food === 20 + Math.floor(Y.food) - 2 * K.SHELTER.eat && T.water === 20 + Math.floor(Y.water) - 2 * K.SHELTER.drink, 'grown and eaten: food ' + T.food + ', water ' + T.water);
  ok(T.ev.some((e) => e.k === 'away'), 'a WHILE YOU WERE AWAY banner');
  const T2 = clearFarm(); Object.assign(T2, { built: {}, food: 100, water: 100, prod: {}, offEat: 0, baseLv: 1 }); SIM.offline(T2, DAY * 10);
  ok(T2.food === 100 - 2 * J.awayDays * K.SHELTER.eat, 'storehouse 1: at most ' + J.awayDays + ' days (food ' + T2.food + ')');
  const T3 = clearFarm(); Object.assign(T3, { built: {}, food: 100, water: 100, prod: {}, offEat: 0, baseLv: 2 }); SIM.offline(T3, DAY * 10);
  ok(T3.food === 100 - 2 * 4 * K.SHELTER.eat, 'storehouse 2: 4 days (food ' + T3.food + ')');
  const T4 = clearFarm(); Object.assign(T4, { built: {}, food: 1, water: 0, prod: {}, offEat: 0, hun: {} }); SIM.offline(T4, DAY * 2);
  ok(T4.food === 0 && T4.water === 0 && !Object.values(T4.hun).some((v) => v > 0), 'short while away: stocks stop at zero, nobody goes hungry');
  const T5 = clearFarm(); Object.assign(T5, { food: 50, water: 50 }); ok(SIM.offline(T5, 10) === null && T5.food === 50, 'a few seconds: nothing');
  const day0 = T.day, fT0 = T.fT; SIM.offline(T, DAY); ok(T.day === day0 && T.fT === fT0, 'the farm clock does not run while away');
  const F = SIM.spawn(0); ok(SIM.offline(F, DAY) === null, 'before the farm is cleared: nothing'); }
// old saves and death
{ const T = clearFarm(); delete T.work; delete T.prod; T.built = { garden: 1, hospital: 1 }; T.garden = { n: 2, t: 0 }; T.hospMed = { n: 1, t: 0 }; const f0 = T.food, m0 = T.med;
  run(T, 0.1); ok(T.work && T.prod && T.food >= f0 + 2 && T.med >= m0 + 1, 'an old save: what lay at the garden and the hospital joins the storehouse');
  Object.assign(T, { water: 3, hun: { doctor: 2 }, rescued: [{ id: 0, role: 'garden', lv: 2 }], work: { r0: 'garden' } }); T.hp = 0; T.downT = T.t - 5;
  const N = SIM.respawn(T, 0); ok(N.water === 3 && N.hun.doctor === 2 && N.work.r0 === 'garden' && N.rescued[0].lv === 2, 'after a death water, hunger, jobs and levels stay'); }

console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
