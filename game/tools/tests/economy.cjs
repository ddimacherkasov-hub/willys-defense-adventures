// tools/tests/economy.cjs — E6 (willy.md §14.6а): base levels to 10, building levels, the Horde every 5th night,
//   daily tasks after season 1, radio crates, saves.
//   cd game && node tools/tests/economy.cjs
const SIM = require('../../live/sim.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const K = SIM.K, H = K.HORDE, DAY = SIM.FDAY.len, run = (S, sec, inp) => { for (let i = 0; i < Math.round(sec * 120); i++) SIM.step(S, inp || {}); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { if (!z.outer) z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99;
  if (!S.npc.length) S.npc = SIM.NPCS.map((n, i) => ({ i, k: n.k, rig: n.rig, x: n.x, y: n.y, tx: n.tx, ty: n.ty, dist: 0, sp: 0, face: 1 }));
  S.z = S.z.filter((z) => !z.outer); return S; };
const toPhase = (S, ph) => { const D = SIM.FDAY, u = ((S.fT % DAY) + DAY) % DAY, at = { day: 0, night: D.day + D.dusk }[ph]; S.fT += ((at - 0.5 - u + 2 * DAY) % DAY); run(S, 1); };   // cross the phase line inside a step
const toMorning = (S) => toPhase(S, 'day');
const act = { click: 1, cx: SIM.BTN.act1.x, cy: SIM.BTN.act1.y };
const killHorde = (S) => S.z.forEach((z) => { if (z.horde && z.deadT < 0) z.deadT = S.t; });

// ---- base levels
ok(JSON.stringify(SIM.baseCost(1)) === JSON.stringify(K.BASE.up), 'base level 1 → 2 costs as before');
const pl = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => SIM.baseCost(l).plank); ok(pl.every((v, i) => !i || v > pl[i - 1]), 'every base level costs more: ' + pl.join(' '));
ok(pl.reduce((a, b) => a + b, 0) < 200, 'all base levels to 10: ' + pl.reduce((a, b) => a + b, 0) + ' planks (two weeks of raids)');
ok(K.BASE.maxLv === 10, 'the base grows to level 10');
{ const S = clearFarm(); S.baseLv = 9; Object.assign(S.store, { plank: 99, scrap: 99, nail: 99, cloth: 99 }); const V = SIM.LOCS.farm, P = V.HOME ? V.HOME.step : null;
  ok(SIM.upCap(S) === 9, 'buildings grow up to the base level (9)'); S.baseLv = 1; ok(SIM.upCap(S) === 2, '…and to level 2 always'); S.baseLv = 10; ok(SIM.upCap(S) === 10, '…10 at most'); }
// ---- building levels
ok(JSON.stringify(SIM.upCost('garden', 1)) === JSON.stringify(K.UPG.garden), 'garden level 1 → 2 costs as before');
ok(SIM.upCost('garden', 5).plank > SIM.upCost('garden', 4).plank, 'higher levels cost more');
ok(SIM.upCost('house', 1) && SIM.upCost('post', 1), 'the survivors\' house and the post have levels now');
{ const S = clearFarm(); Object.assign(S.store, { plank: 99, scrap: 99, nail: 99, cloth: 99 }); S.built.house = 1; S.blv = S.blv || {}; S.blv.house = 1; S.baseLv = 3;
  const p = SIM.LOCS.farm.PLOTS.find((q) => q.id === 'house'), b0 = SIM.beds(S); S.x = p.x; S.y = p.y + 40; run(S, 0.1);
  ok(S.ctx && S.ctx.k === 'bup' && S.ctx.id === 'house' && S.ctx.up, 'UPGRADE by the survivors\' house');
  SIM.step(S, act); run(S, K.UPG.time + 1); ok(S.blv.house === 2 && SIM.beds(S) === b0 + K.RADIO.bedsPer, 'house level 2: +' + K.RADIO.bedsPer + ' beds');
  ok((S.cnt || {}).upg === 1, 'the upgrade is counted for the daily tasks');
  S.blv.house = 3; run(S, 0.1); ok(!S.ctx || S.ctx.k !== 'bup', 'not past the base level (3)'); }
// ---- the storehouse keeps 2 days per base level
{ const S = clearFarm(); S.baseLv = 3; S.food = S.water = 999; const o = SIM.offline(S, 30 * DAY); ok(Math.abs(o.sec - 2 * 3 * DAY) < 1, 'offline: base 3 keeps ' + o.sec / DAY + ' days (2 × level)'); }
// ---- the Horde
{ const S = clearFarm(); S.food = S.water = 999; S.day = 4; ok(SIM.hordeIn(S) === null, 'no radio: no Horde'); toPhase(S, 'night'); run(S, 2); ok(!S.horde, '…not even on night 5');
  S.radio = 1; S.day = 4; ok(SIM.hordeIn(S) === 1, 'after the broadcast: HORDE IN 1 DAY on day 4');
  toMorning(S); ok(S.day === 5 && SIM.hordeIn(S) === 0, 'day 5: HORDE TONIGHT');
  toPhase(S, 'night'); ok(!!S.horde && S.horde.k === 1 && S.ev.some((e) => e.k === 'horde'), 'night 5: the Horde #1 starts');
  run(S, 1); const n1 = S.z.filter((z) => z.horde).length; ok(n1 > 0 && n1 < H.n0 + H.nk, 'it comes in groups (' + n1 + ' first)');
  run(S, H.groups[H.groups.length - 1] + 1); const all = S.z.filter((z) => z.horde); ok(all.length === H.n0 + H.nk, 'Horde #1: ' + (H.n0 + H.nk) + ' zombies');
  ok(!all.some((z) => z.boss), 'the first Horde has no boss'); ok(all.every((z) => z.m === 'chase' || z.m === 'windup' || z.m === 'strike' || z.m === 'recover'), 'they all come for the hero');
  ok(all.every((z) => ['shambler', 'runner'].includes(z.t)), 'Horde #1: shamblers and runners');
  S.mapOpen = 1; S.brief = 'suburb'; SIM.step(S, { click: 1, slot: 6 }); ok(!S.travel && S.ev.some((e) => e.k === 'hordeno'), 'the truck does not leave during the Horde');
  const xp0 = S.xp, lv0 = S.lvl, c0 = S.coins, st0 = Object.values(S.store).reduce((a, b) => a + b, 0); killHorde(S); run(S, 0.2);
  ok(!S.horde && S.hordeN === 1 && S.ev.some((e) => e.k === 'hordewon'), 'all dead: the Horde is beaten');
  ok(S.coins >= c0 + H.coins && (S.xp > xp0 || S.lvl > lv0), 'reward: XP and ' + H.coins + ' coins');
  ok(Object.values(S.store).reduce((a, b) => a + b, 0) > st0 && S.ev.some((e) => e.k === 'crate'), 'and a radio crate: materials in the storehouse');
  ok((S.cnt || {}).hclean === 1, 'no fence broken: counted for "beat the Horde with no broken fence"');
  ok(SIM.hordeIn(S) === 5, 'the next Horde: in 5 days'); run(S, 3); ok(!S.horde, 'it does not start again the same night'); }
{ ok(SIM.hordeBosses(1).length === 0 && SIM.hordeBosses(2).join() === 'neighbor' && SIM.hordeBosses(3).join() === 'trucker', 'leaders: from Horde #2, season bosses in turn');
  ok(SIM.hordeBosses(5).join() === 'bertha,foreman' && SIM.hordeBosses(10)[0] === 'bertha' && SIM.hordeBosses(6).length === 2, 'Big Bertha and a season boss lead every 5th Horde; two from #6');
  ok(SIM.hordeType(1, 0.1) === 'runner' && SIM.hordeType(1, 0.5) === 'shambler' && SIM.hordeType(2, 0.05) === 'stalker' && SIM.hordeType(4, 0.02) === 'fatty', 'new zombie types with every Horde');
  const S = clearFarm(); Object.assign(S, { radio: 1, hordeN: 1, food: 999, water: 999, day: 10, hordeLast: 5 }); toPhase(S, 'night'); run(S, 0.5);
  const B = S.z.find((z) => z.horde && z.boss); ok(S.horde && S.horde.k === 2 && B && B.t === 'neighbor', 'Horde #2 is led by Mister Neighbor');
  ok(S.z.filter((z) => z.horde && !z.boss).length > 0 && B.hp > require('../../live/zombies.js').T.neighbor.hp, 'stronger with every Horde (boss HP ' + Math.round(B.hp) + ')');
  B.hp = 1; SIM.hurtZ(S, B, 99, 1, 0, 0, S.t); run(S, 0.2); ok(!(S.bossK || {}).farm, 'a Horde boss does not count as the farm\'s boss');
  // death during the Horde: it takes 15 %
  Object.assign(S.store, { plank: 40, nail: 20, scrap: 20, cloth: 20 }); S.food = 100; S.water = 100; S.hp = 0; S.downT = S.t - 5;
  const N = SIM.respawn(S, 0); ok(!N.horde && N.hordeN === 2 && N.food === 85 && N.water === 85 && N.store.plank === 34, 'the hero fell: the Horde takes 15 % (food 85, planks 34)');
  ok(!N.z.some((z) => z.horde) && N.ev.some((e) => e.k === 'hordelost'), '…and leaves'); }
{ const S = clearFarm(); Object.assign(S, { radio: 1, food: 999, water: 999, day: 5 }); S.fence = SIM.LOCS.farm.FENCE.map(() => ({ hp: K.FENCE.hp })); toPhase(S, 'night'); run(S, 50);
  S.x = 730; S.y = 1000; run(S, 40); const br = S.horde ? S.horde.broke : -1; killHorde(S); run(S, 0.2);
  ok(br >= 0, 'fence sections broken by the Horde are counted (' + br + ')'); }
// ---- daily tasks after season 1
{ const S = clearFarm(); S.food = S.water = 999; toMorning(S); ok(!S.daily, 'no daily tasks before season 1');
  S.bossK = {}; for (const id of Object.keys(SIM.LOCS)) if (!SIM.LOCS[id].home && SIM.LOCS[id].BOSS) S.bossK[id] = 1;
  ok(!SIM.seasonDone(S), 'six bosses beaten is not enough: the Great Broadcast ends season 1 (E5)'); S.season = 1;
  ok(SIM.seasonDone(S), 'the finale won: season 1 is done'); run(S, 0.1);
  ok(S.daily && S.daily.list.length === 3 && new Set(S.daily.list.map((o) => o.id)).size === 3, 'three daily tasks appear at once: ' + S.daily.list.map((o) => o.id).join(', '));
  const o = S.daily.list[0]; S.cnt = S.cnt || {}; S.cnt[o.key] = (S.cnt[o.key] || 0) + o.n; ok(SIM.dailyProg(S, o) === o.n, 'progress counts from the moment it was given');
  const st0 = Object.values(S.store).reduce((a, b) => a + b, 0); S.menu = 'quests'; const B = SIM.DAILY_ROWS[0]; SIM.step(S, { click: 1, cx: B.x, cy: B.y });
  ok(S.daily.list.length === 2 && Object.values(S.store).reduce((a, b) => a + b, 0) > st0, 'CLAIM: a radio crate, the place stays free');
  S.menu = null; toMorning(S); ok(S.daily.list.length === 3, 'next morning a new task fills the free place');
  const a = SIM.spawn(0), b = SIM.spawn(0); Object.assign(a, { bossK: S.bossK, day: 7 }); Object.assign(b, { bossK: S.bossK, day: 7 }); SIM.dailyFill(a); SIM.dailyFill(b);
  ok(JSON.stringify(a.daily) === JSON.stringify(b.daily), 'the pick depends only on the day');
  // counters
  const T = clearFarm(); T.bag.plank = 5; const st = SIM.LOCS.farm.STORE; T.x = st[0]; T.y = st[1]; run(T, 0.1); ok((T.cnt || {}).st_plank === 5, 'storing planks is counted'); }
// ---- radio crate
{ const S = clearFarm(); S.baseLv = 4; const c0 = S.coins, got = SIM.airCrate(S, S.t, 'daily'); ok(Object.keys(got).length === 2 && S.coins === c0 + 10 + 5 * 4, 'a crate: two materials and ' + (10 + 5 * 4) + ' coins at base 4');
  let g = 0; for (let i = 0; i < 40; i++) { const n0 = S.loot.filter((l) => l.k === 'gear').length; SIM.airCrate(S, S.t, 'daily'); if (S.loot.filter((l) => l.k === 'gear').length > n0) g++; }
  ok(g > 12 && g < 36, 'gear in about 60 % of crates (' + g + ' / 40)'); }
// ---- saves
{ const S = clearFarm(); Object.assign(S, { hordeN: 3, hordeLast: 15, daily: { list: [{ id: 'dupg', key: 'upg', n: 1, base: 0 }] }, cnt: { upg: 2 }, crates: 4 }); S.hp = 0; S.downT = S.t - 5;
  const N = SIM.respawn(S, 0); ok(N.hordeN === 3 && N.hordeLast === 15 && N.daily.list.length === 1 && N.cnt.upg === 2 && N.crates === 4, 'after a death the Horde count, the daily tasks and counters stay');
  const O = clearFarm(); delete O.hordeN; delete O.daily; delete O.cnt; O.radio = 1; O.day = 12; run(O, 0.2); ok(SIM.hordeIn(O) === 3 && !O.daily, 'an old save: the next Horde on day 15, no tasks yet'); }

console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
