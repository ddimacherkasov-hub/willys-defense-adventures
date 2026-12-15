// tools/tests/season.cjs — E5 (willy.md §14.5а): radio parts from the bosses, chapters and radio levels, the Great Broadcast
//   with Big Bertha, SEASON 1 COMPLETE, first-time tips, saves.
//   cd game && node tools/tests/season.cjs
const SIM = require('../../live/sim.js'), ZT = require('../../live/zombies.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, F = K.FINALE, DAY = SIM.FDAY.len, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99;
  if (!S.npc.length) S.npc = SIM.NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, dist: 0, sp: 0, face: 1 }));
  S.z = S.z.filter((z) => !z.outer); return S; };
const withMitch = (S) => { Object.assign(S, { mitch: 1, battery: 1, radio: 1, food: 999, water: 999 }); S.built.radio = S.built.pump = S.built.ladder = 1;
  S.npc.push({ i: S.npc.length, k: 'mitch', rig: 'npc_mitch', x: 1, y: 1, tx: 1, ty: 1, up: 0, dist: 0, sp: 0, face: 1 }); run(S, 30); return S; };
const toMitch = (S) => { const M = SIM.mitchOf(S); S.x = M.x; S.y = M.y + 30; run(S, 0.1); };
const toPhase = (S, ph) => { const D = SIM.FDAY, u = ((S.fT % DAY) + DAY) % DAY, at = { day: 0, night: D.day + D.dusk }[ph]; S.fT += ((at - 0.5 - u + 2 * DAY) % DAY); run(S, 1); };
const act = { click: 1, cx: SIM.BTN.act1.x, cy: SIM.BTN.act1.y };
const ORD = SIM.RAID6ORD();

// ---- a radio part from the boss
ok(ORD.length === 6 && ORD[0] === 'suburb' && ORD[5] === 'park', 'six parts, in the order of the locations: ' + ORD.join(' → '));
{ const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: 'suburb', t0: S.t }; run(S, 2.6); const b = S.z.find((z) => z.boss); S.z.forEach((z) => { if (z !== b) z.deadT = 0; });
  Object.assign(S, { x: b.x - 300, y: b.y, hp: 100 }); b.hp = 1; run(S, 2, { fire: 1 });
  ok(S.parts && S.parts.suburb === 1, 'Mister Neighbor drops the antenna cable: it flies into the backpack');
  ok(S.ev.some((e) => e.k === 'part' && e.loc === 'suburb'), 'a RADIO PART banner'); ok(S.tips && S.tips.part, 'the first-time tip about parts');
  S.hp = 0; S.downT = S.t - 5; const N = SIM.respawn(S, 0); ok(N.parts && N.parts.suburb === 1, 'a death does not take the part'); }
// ---- an old save: bosses beaten before E5 get their parts
{ const S = clearFarm(); S.bossK = { suburb: 1, gas: 1 }; run(S, 0.1); ok(S.parts && S.parts.suburb === 1 && S.parts.gas === 1 && !S.parts.park, 'an old save: two bosses beaten, two parts in the backpack'); }
// ---- INSTALL by Mitch: chapters and radio levels
{ const S = withMitch(clearFarm()); S.parts = { gas: 1, suburb: 1 }; toMitch(S);
  ok(S.ctx && S.ctx.k === 'part' && S.ctx.id === 'suburb' && S.ctx.n === 1, 'INSTALL by Mitch: the first location\'s part first');
  const xp = S.xp, lv = S.lvl; SIM.step(S, act); ok(S.radio === 2 && S.parts.suburb === 2, 'chapter 1: the radio is level 2');
  ok(S.xp > xp || S.lvl > lv, 'XP for the part'); ok(S.ev.some((e) => e.k === 'chapter' && e.n === 1) && S.lines.some((l) => l.key === 'ch_1'), 'the CHAPTER 1 banner and Mitch\'s line');
  run(S, 0.2); ok(S.ctx && S.ctx.k === 'part' && S.ctx.id === 'gas' && S.ctx.n === 2, 'then the next one'); SIM.step(S, act); ok(S.radio === 3, 'chapter 2: level 3');
  run(S, 0.2); ok(!S.ctx || S.ctx.k !== 'part', 'nothing more to install');
  ok(SIM.callEvery(S) === K.RADIO.every[3], 'newcomers come as often as level 3 says (' + SIM.callEvery(S) + ' days)'); }
{ const S = withMitch(clearFarm()); S.radio = 0; S.parts = { suburb: 1 }; S.radio = 0; toMitch(S); ok(!S.ctx || S.ctx.k !== 'part', 'no INSTALL before the radio is on the air'); }
// ---- SOS: more often and longer with the radio level
{ const S = clearFarm(); let n1 = 0, n7 = 0, d1 = 0, d7 = 0; for (let d = 1; d <= 400; d++) for (const lv of [1, 7]) { Object.assign(S, { radio: lv, day: d, sos: null, lastCall: d });
    SIM.radioMorning(S, 0); if (S.sos) { if (lv === 1) { n1++; d1 = S.sos.until - d; } else { n7++; d7 = S.sos.until - d; } } }
  ok(d7 > d1, 'and they last longer (' + d1 + ' → ' + d7 + ' days)');
  ok(n7 > n1 * 1.4, 'SOS calls are more frequent on a full radio (' + n1 + ' → ' + n7 + ' in 400 mornings)'); }
// ---- Big Bertha
{ const B = ZT.T.bertha; ok(B && B.boss && B.look >= 3 && B.hp >= 2.5 * 360, 'Big Bertha: twice a man\'s height, 2.5 bosses of HP');
  ok(B.atk.length === 2 && B.atk.every((a) => a.stuck === 2) && B.atk.some((a) => a.k === 'swipe' && a.len >= 400) && B.atk.some((a) => a.k === 'circle' && a.r >= 250), 'a long pitchfork thrust and a slam, stuck for 2 s after each'); }
// ---- the Great Broadcast
{ const S = withMitch(clearFarm()); for (const id of ORD) S.parts = Object.assign(S.parts || {}, { [id]: 1 }); toMitch(S);
  for (let i = 0; i < 6; i++) { SIM.step(S, act); run(S, 0.2); } ok(S.radio === 7, 'all six parts in: the radio is complete (7)'); ok(S.tips.finale, 'the tip about the Great Broadcast');
  ok(S.ctx && S.ctx.k === 'finale', 'GO ON AIR by Mitch'); SIM.step(S, act); ok(S.finale === 1 && S.lines.some((l) => l.key === 'mitch_great'), 'pressed: tonight is the Great Broadcast');
  run(S, 0.2); ok(!S.ctx || S.ctx.k !== 'finale', 'the button is gone while it waits');
  S.day = 2; toPhase(S, 'night'); ok(S.horde && S.horde.fin && S.finale === 2, 'at night the siege starts (on a day with no Horde)');
  run(S, F.groups[F.groups.length - 1] + 1); const zs = S.z.filter((z) => z.horde);
  ok(zs.filter((z) => !z.boss).length === F.n, F.n + ' zombies in ' + F.groups.length + ' groups'); ok(zs.some((z) => z.boss && z.t === 'bertha'), 'Big Bertha leads them');
  const hn = S.hordeN || 0, xp = S.xp, lv = S.lvl, c = S.coins, g = (S.loot || []).length; zs.forEach((z) => { z.deadT = S.t; }); run(S, 0.2);
  ok(S.season === 1 && !S.horde && !S.finale, 'held: SEASON 1 is complete'); ok(S.coins === c + F.coins && (S.xp > xp || S.lvl > lv), '+' + F.xp + ' XP, +' + F.coins + ' coins');
  ok((S.loot || []).some((l) => l.k === 'gear' && l.item && l.item.rar === 4) || (S.loot || []).length > g, 'a Legendary item on the ground');
  ok(S.ev.some((e) => e.k === 'season') && S.seasonT != null, 'the SEASON 1 COMPLETE screen'); ok((S.hordeN || 0) === hn, 'the Horde count does not change');
  ok(SIM.seasonDone(S) && S.daily && S.daily.list.length === 3, 'the daily tasks open');
  run(S, 3); SIM.step(S, { click: 1, cx: 10, cy: 10 }); ok(S.seasonT == null, 'a tap closes the screen');
  run(S, 0.2); ok(!S.ctx || S.ctx.k !== 'finale', 'no second Great Broadcast'); }
// ---- falling in the siege: like a lost Horde, the button comes back
{ const S = withMitch(clearFarm()); S.radio = 7; for (const id of ORD) S.parts = Object.assign(S.parts || {}, { [id]: 2 }); S.finale = 1; S.day = 2; toPhase(S, 'night'); run(S, 2);
  ok(S.horde && S.horde.fin, 'the siege is on'); S.hp = 0; S.downT = S.t - 5; const N = SIM.respawn(S, 0);
  ok(!N.horde && !N.finale && !N.season, 'fell: the siege is lost, no season'); ok(N.ev.some((e) => e.k === 'hordelost'), '…and it takes 15 % like a Horde');
  run(N, 0.5); toMitch(N); ok(N.ctx && N.ctx.k === 'finale', 'GO ON AIR is back'); }
// ---- every 5th Horde: Big Bertha
ok(SIM.hordeBosses(5)[0] === 'bertha' && SIM.hordeBosses(10)[0] === 'bertha' && !SIM.hordeBosses(4).includes('bertha'), 'Big Bertha leads every 5th Horde');
// ---- first-time tips: one at a time, once each
{ const S = clearFarm(); SIM.tip(S, 'food'); SIM.tip(S, 'sos'); SIM.tip(S, 'food'); run(S, 0.1);
  ok(S.tip && S.tip.k === 'food' && S.tipQ.length === 1, 'one tip at a time, the next waits'); run(S, 7); ok(S.tip && S.tip.k === 'sos', 'then the next'); run(S, 7);
  ok(!S.tip && S.tipQ.length === 0, 'each once'); }
{ const S = withMitch(clearFarm()); S.day = 1; S.rescued = [{ id: 0, role: 'garden', nm: 0, loc: 'radio' }]; run(S, 0.1); ok(S.tips.workers, 'a newcomer: the tip about WORKERS');
  S.day = 4; run(S, 0.1); ok(S.tips.horde, 'the Horde tomorrow: a tip'); }
// ---- saves
{ const S = withMitch(clearFarm()); Object.assign(S, { parts: { suburb: 2, gas: 1 }, season: 1, tips: { food: 1 } }); S.hp = 0; S.downT = S.t - 5; const N = SIM.respawn(S, 0);
  ok(N.parts.suburb === 2 && N.parts.gas === 1 && N.season === 1 && N.tips.food, 'parts, the season and the tips are saved'); }

console.log(`\n${pass} pass, ${fail} fail`); if (fail) process.exitCode = 1;
