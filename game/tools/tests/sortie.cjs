// tools/tests/sortie.cjs — E7 (willy.md §14.6б): sorties without the hero. A survivor in the SORTIE row of WORKERS goes to a
//   cleared location and brings back loot every 300 s of game time; offline too; saves.
//   cd game && node tools/tests/sortie.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, SO = K.SORTIE, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, inp || {}); };
const farm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99; S.z = S.z.filter((z) => !z.outer);
  Object.assign(S, { food: 999, water: 999, radio: 6 }); S.rescued = [{ id: 0, role: 'garden', nm: 0, loc: 'radio' }, { id: 1, role: 'guard', nm: 0, loc: 'radio' }]; S.clr = Object.assign(S.clr || {}, { suburb: 1 }); return S; };
const total = (S) => ['plank', 'nail', 'scrap', 'cloth'].reduce((a, k) => a + (S.store[k] || 0), 0);

// ---- when the row opens
{ const S = farm(); S.radio = 5; ok(!SIM.workJobs(S).includes('sortie') && SIM.slotsOf(S, 'sortie') === 0, 'no SORTIE row before chapter 5 (radio 5)');
  S.radio = 6; ok(SIM.workJobs(S).includes('sortie') && SIM.slotsOf(S, 'sortie') === 1, 'radio 6: the SORTIE row, one place');
  S.radio = 7; ok(SIM.slotsOf(S, 'sortie') === 2, 'radio 7: two places');
  const R = SIM.WORK_ROWS(S), sl = R.filter((b) => b.id === 'slot'), fr = R.filter((b) => b.id === 'idle');
  ok(sl.every((b) => b.y + b.h / 2 <= Math.min(...fr.map((q) => q.y - q.h / 2)) - 30), 'six rows fit above the free people');
  run(S, 0.2); ok(S.tips && S.tips.sortie, 'a first-time tip about sorties'); }
// ---- a trip
{ const S = farm(); ok(SIM.sortiePick(S) === 'suburb', 'only cleared locations: the suburb');
  S.clr = {}; ok(SIM.sortiePick(S) === null, 'nothing cleared: nowhere to go'); S.clr = { suburb: 1, gas: 1, supermarket: 1 };
  S.food = 1; ok(SIM.sortiePick(S) === 'supermarket', 'under a day of food: the supermarket'); S.food = 999; S.water = 1; ok(SIM.sortiePick(S) === 'gas', 'under a day of water: the gas station'); S.water = 999;
  S.work.r0 = 'sortie'; run(S, 20); const r = S.rescued[0]; ok(r.out === 1, 'she walks to the truck and leaves the farm');
  ok(S.trips.r0 && S.trips.r0.loc && S.trips.r0.left < SO.dur, 'a trip is on (' + S.trips.r0.loc + ', ' + Math.round(S.trips.r0.left) + ' s left)');
  ok(!SIM.crew(S, 'garden').includes('r0'), 'away: she works nowhere else');
  const m0 = total(S), c0 = S.coins; run(S, SO.dur); const e = S.ev.filter((q) => q.k === 'back');
  ok(e.length === 1 && e[0].got && Object.keys(e[0].got).length >= 3, 'back after ' + SO.dur + ' s with loot: ' + JSON.stringify(e[0] && e[0].got));
  ok(total(S) > m0 && S.coins >= c0, 'the loot goes into the storehouse'); ok(S.trips.r0 && S.trips.r0.left > SO.dur - 30, 'and she goes again');
  ok((S.cnt || {}).sortie >= 1, 'counted');
  S.work.r0 = null; run(S, 1); ok(!r.out && Math.hypot(r.x - SIM.sortieSpot()[0], r.y - SIM.sortieSpot()[1]) < 400, 'taken off the row: back by the truck'); ok(!S.trips.r0, 'the trip is over'); }
// ---- the guard is better at it
{ const A = farm(), B = farm(); A.work.r0 = 'sortie'; B.rescued.reverse(); B.work.r1 = 'sortie';
  let a = 0, b = 0; for (let i = 0; i < 6; i++) { a += Object.values(SIM.sortieStep(A, SO.dur, 0, 1).sum).reduce((x, y) => x + y, 0); b += Object.values(SIM.sortieStep(B, SO.dur, 0, 1).sum).reduce((x, y) => x + y, 0); }
  ok(b > a * 1.2, 'a defender brings ~×1.5 (' + a + ' → ' + b + ' items in 6 trips)'); }
// ---- a day's worth
{ const S = farm(); S.work.r1 = 'sortie'; const d = SIM.sortieDay(S); ok(d > 1 && d < 8, 'about ' + d.toFixed(1) + ' planks a day from one defender'); }
// ---- offline
{ const S = farm(); S.work.r0 = 'sortie'; run(S, 1); const o = SIM.offline(S, 1200); ok(o && o.sorties === 4, 'offline 20 min: 4 sorties in the summary (' + (o && o.sorties) + ')');
  ok(o.plank + o.nail + o.cloth + o.scrap > 0, 'their loot is in WHILE YOU WERE AWAY'); }
// ---- saves
{ const S = farm(); S.work.r0 = 'sortie'; run(S, 30); S.hp = 0; S.downT = S.t - 5; const N = SIM.respawn(S, 0);
  ok(N.trips && N.trips.r0 && N.sortN === S.sortN && N.work.r0 === 'sortie', 'the trip survives a death and a save'); }

console.log(`\n${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
