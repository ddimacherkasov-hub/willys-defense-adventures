// tools/tests/shelter.cjs — food and water at the farm (willy.md §14.2а): breakfast, hunger, the rain barrel, water in raids.
//   cd game && node tools/tests/shelter.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, SH = K.SHELTER, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, inp || {}); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99;
  if (!S.npc.length) S.npc = SIM.NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, dist: 0, sp: 0, face: 1 }));
  return S; };
const toMorning = (S) => { const L = SIM.FDAY.len, u = ((S.fT % L) + L) % L; S.fT += L - u - 0.5; run(S, 1); };   // just past dawn → a new day

// who eats
const S = clearFarm();
ok(S.water === SH.water0, 'a new game starts with ' + SH.water0 + ' water');
ok(SIM.people(S).join() === 'doctor,mechanic', 'Doc and Mac eat at the farm (' + SIM.people(S).join() + ')');
S.rescued = [{ id: 0, role: 'garden' }]; ok(SIM.people(S).length === 3, 'a rescued survivor eats too');
S.rescued = [];
// breakfast: 2 food + 2 water each
S.food = 10; S.water = 10; const d0 = S.day; toMorning(S);
ok(S.day === d0 + 1, 'a new day at the farm');
ok(S.food === 6 && S.water === 6, 'breakfast: −4 food −4 water for Doc and Mac (food ' + S.food + ', water ' + S.water + ')');
ok(S.ev.some((e) => e.k === 'meal' && e.hungry === 0 && e.ate === 4), 'a breakfast event, nobody hungry');
ok(SIM.workK(S, 'doctor') === 1 && SIM.workK(S, 'mechanic') === 1, 'fed people work at full speed');
// shortage: one goes hungry, then weak, then fed again
S.food = 2; S.water = 10; toMorning(S);
ok((S.hun.doctor || 0) === 0 && S.hun.mechanic === 1, 'only 2 food: Doc eats, Mac goes hungry');
ok(SIM.workK(S, 'mechanic') === SH.hungry, 'hungry Mac works ×' + SH.hungry);
ok(S.ev.some((e) => e.k === 'meal' && e.hungry === 1), 'the breakfast banner says one went hungry');
S.food = 0; S.water = 0; toMorning(S);
ok(S.hun.mechanic === 2 && S.hun.doctor === 1 && SIM.unhappy(S, 'mechanic') && !SIM.unhappy(S, 'doctor'), 'two days without: Mac is unhappy, Doc only hungry');
ok(SIM.workK(S, 'mechanic') === SH.hungry, 'unhappy has no worse penalty than hungry (×' + SH.hungry + ')');
ok(S.ev.some((e) => e.k === 'meal' && e.sad === 1), 'the breakfast banner counts the unhappy');
{ const m = S.npc.find((q) => q.k === 'mechanic'); m.x = m.tx; m.y = m.ty; S.x = m.x + 40; S.y = m.y + 10; S.z = []; S.talk = []; run(S, 0.5);
  ok(S.lines.some((l) => l.key === 'grumble_mechanic'), 'unhappy Mac grumbles when you come up');
  const n0 = S.ev.filter((e) => e.k === 'say' && e.key === 'grumble_mechanic').length; S.x += 400; run(S, 0.3); S.x -= 400; run(S, 0.5);
  ok(S.ev.filter((e) => e.k === 'say' && e.key === 'grumble_mechanic').length === n0, 'only once a day'); }
ok(S.food === 0 && S.water === 0, 'stocks never go below zero');
S.food = 10; S.water = 10; toMorning(S);
ok(!S.hun.mechanic && !S.hun.doctor && !SIM.unhappy(S, 'mechanic'), 'fed again: happy and back to work');
// days left on the HUD
S.food = 9; S.water = 3; const dl = SIM.daysLeft(S); ok(dl.food === 2 && dl.water === 0, 'days left: food 2, water 0 (' + JSON.stringify(dl) + ')');
// hunger slows Doc's healing
{ const A = clearFarm(), B = clearFarm(); for (const X of [A, B]) { X.built.hospital = 0; X.hp = 20; X.z = []; } B.hun = { doctor: 1 };
  const n = A.npc[0]; for (const X of [A, B]) { const m = X.npc.find((q) => q.k === 'doctor'); m.x = m.tx; m.y = m.ty; X.x = m.x + 40; X.y = m.y + 10; }
  run(A, 1); run(B, 1); ok(A.hp - 20 > (B.hp - 20) * 1.6, 'hungry Doc heals slower (' + Math.round(A.hp - 20) + ' vs ' + Math.round(B.hp - 20) + ' HP in 1 s)'); }
// no breakfast in a raid: the farm's day stands still
{ const R = clearFarm(); R.food = 10; R.water = 10; R.travel = { to: 'suburb', t0: R.t }; run(R, 3); const f0 = R.food, day0 = R.day; run(R, SIM.FDAY.len / 4);
  ok(R.loc === 'suburb' && R.day === day0 && R.food === f0, 'in a raid nobody eats'); }
// the rain barrel
const P = SIM.LOCS.farm.PLOTS.find((p) => p.id === 'barrel');
ok(P && P.lv === 1 && P.cost.plank === 2 && P.cost.nail === 1, 'the rain barrel plot: base level 1, 2 planks + 1 nail');
{ const B = clearFarm(); B.built.barrel = 1; B.water = 0; B.x = 4000; B.y = 2000; B.z = []; run(B, SH.barrelEvery * SH.barrelMax + 5);
  ok(B.barrel.n === SH.barrelMax, 'the barrel fills to ' + SH.barrelMax);
  const pos = (B.plotPos || {}).barrel || [P.x, P.y]; B.x = pos[0]; B.y = pos[1] + 60; run(B, 0.5);
  ok(B.water === SH.barrelMax && B.barrel.n === 0 && B.ev.some((e) => e.k === 'drawwater'), 'walking up to it takes the water (' + B.water + ')'); }
ok(SIM.QUESTS.some((q) => q.id === 'barrel'), 'a task: build a rain barrel');
// water in raids
{ const L = SIM.LOOT; ok(['box', 'trash', 'cabinet', 'car'].every((c) => L.C[c].t.water > 0), 'boxes, bins, cabinets and cars can hold water');
  ok(['box', 'trash', 'cabinet', 'car', 'crate'].every((c) => Object.values(L.C[c].t).reduce((a, b) => a + b, 0) === 100), 'drop tables still add up to 100');
  ok(!SIM.LOCS.farm.CONT.some(([ty]) => (L.C[ty].t.water || 0) > 0), 'nothing on the farm drops water (the farm is unchanged)');
  ok(L.FOCUS.supermarket.water > 1.5 && L.FOCUS.gas.water > 1.2, 'the supermarket and the gas station are the places for water');
  let got = 0; for (let trip = 0; trip < 4; trip++) { const Q = SIM.spawn(0); Q.clearT = 0; Q.trip = trip; Q.travel = { to: 'supermarket', t0: Q.t }; run(Q, 3); Q.z.forEach((z) => { z.deadT = 0; });
    const V = SIM.LOCS.supermarket; V.CONT.forEach(([t, x, y], i) => { if (SIM.CT(t).search) return; Object.assign(Q, { x, y: y + 200, vx: 0, vy: 0 }); for (let k = 0; k < 120 * 5 && Q.cont[i].brokeT < 0; k++) SIM.step(Q, { fire: 1 }); });
    const w0 = Q.water; for (const l of Q.loot) if (l.k === 'water' && l.got < 0) { Q.x = l.x1; Q.y = l.y1; run(Q, 0.4); } got += Q.water - w0; }
  ok(got > 0, 'raids at the supermarket bring water home (' + got + ' bottles in 4 trips)'); }
console.log(`shelter: ${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
