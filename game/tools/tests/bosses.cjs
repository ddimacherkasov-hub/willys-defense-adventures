// mini-bosses (willy.md §13j 6d) — cd game && node tools/tests/bosses.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const go = (S, id) => { S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); return S; };
const at = (id) => go(SIM.spawn(0), id);
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
const WHO = { suburb: 'neighbor', gas: 'trucker', industrial: 'foreman', park: 'bongo' };
// the boss alone (every other zombie dead), the hero at (dx, dy) from it; hp kept high so tests don't kill the hero by accident
const solo = (id, dx, dy) => { const S = at(id), b = S.z.find((z) => z.boss); S.z.forEach((z) => { if (z !== b) z.deadT = 0; });
  Object.assign(S, { x: b.x - dx, y: b.y + dy, vx: 0, vy: 0, hp: 100 }); return [S, b]; };
const tier = (id) => SIM.LOCS[id].tier;

// one boss per raid location, the right one, HP = 15 shamblers × the tier
for (const id of Object.keys(WHO)) { const S = at(id), bs = S.z.filter((z) => z.boss);
  ok(bs.length === 1 && bs[0].t === WHO[id], id + ': one boss, ' + (bs[0] || {}).t);
  const hp = 360 * (1 + 0.25 * (tier(id) - 1)); ok(Math.abs(bs[0].hp - hp) < 1e-6, id + ': boss HP ' + bs[0].hp.toFixed(0) + ' (15 shamblers, +25 % per tier)'); }
// it doesn't change the CLEARED numbers or the map locks
{ const S = at('suburb'), info = SIM.raidInfo(S, 'suburb');
  ok(info.total === SIM.LOCS.suburb.ZS.length && info.alive === SIM.LOCS.suburb.ZS.length, 'the boss is not in the zombie count (' + info.alive + ' / ' + info.total + ')');
  S.z.forEach((z) => { if (!z.boss) z.deadT = 0; }); ok(SIM.clearedOf(S, 'suburb') === 1, 'every zombie but the boss dead: 100 % cleared');
  ok(info.boss && info.boss.t === 'neighbor' && !info.boss.dead, 'the briefing knows the boss'); }
// the farm has none
{ const S = SIM.spawn(0); run(S, 1); ok(!S.z.some((z) => z.boss), 'no boss on the farm'); }
// it waits by the stash, notices the hero within 560
{ const [S, b] = solo('suburb', 700, 0); run(S, 1); ok(b.m === 'idle', 'hero 700 away: the boss waits (' + b.m + ')');
  S.x = b.x - 450; run(S, 0.1); ok(b.m !== 'idle', 'hero 450 away: it comes (' + b.m + ')'); }
// noise doesn't pull it away from the stash
{ const [S, b] = solo('suburb', 590, 0); const x0 = b.x; SIM.step(S, { fire: 1 }); S.b = []; run(S, 2); ok(b.m === 'idle' && Math.abs(b.x - x0) < 40, 'a shot 590 away: the boss stays by the stash (' + b.m + ')'); }
// a standing hero gets hurt by every boss
for (const id of Object.keys(WHO)) { const [S, b] = solo(id, 160, 0); const hp0 = S.hp; run(S, 6); ok(S.hp < hp0, id + ': a hero who stands still gets hurt (' + hp0 + ' → ' + S.hp.toFixed(0) + ')'); }
// shots don't break its wind-up
{ const [S, b] = solo('industrial', 160, 0); run(S, 3, (S) => (b.m === 'windup' ? { fire: 1 } : {})); let seen = 0, kept = 1;
  for (let i = 0; i < 120 * 3; i++) { const w = b.m === 'windup'; SIM.step(S, { fire: 1 }); if (w) seen = 1; if (w && b.m === 'chase') kept = 0; }
  ok(seen && kept, 'shooting the boss does not interrupt its wind-up'); }
// the Trucker's charge: hits a hero who stays in the strip, misses one who steps aside during the wind-up
{ const charge = (dodge) => { const [S, b] = solo('gas', 450, 0); const hp0 = S.hp; let side = 0;
    for (let i = 0; i < 120 * 3; i++) { const inp = dodge && b.m === 'windup' && b.atk && SIM.ZT.T.trucker.atk[b.atk.j].k === 'charge' && S.t - b.t0 > 0.38 ? { jx: 0, jy: 1 } : {}; if (inp.jy) side = 1; SIM.step(S, inp); }
    return [hp0 - S.hp, side]; };
  const [hit] = charge(false), [miss, side] = charge(true);
  ok(hit > 0, 'the charge hits a hero who stays in the strip (−' + hit.toFixed(0) + ')'); ok(side && miss < hit, 'stepping aside during the wind-up dodges it (−' + miss.toFixed(0) + ')'); }
// Mister Neighbor's gas can lands where the hero stood: walking out of the circle saves you
{ const lob = (move) => { const [S, b] = solo('suburb', 450, 0); const hp0 = S.hp; let thrown = 0;
    for (let i = 0; i < 120 * 2.5; i++) { if ((S.lobs || []).length) thrown = 1; SIM.step(S, move && (thrown || b.m === 'windup') ? { jx: -1, jy: 0 } : {}); } return [hp0 - S.hp, thrown]; };
  const [h1v, th] = lob(false), [h2] = lob(true);
  ok(th, 'Mister Neighbor throws a gas can at a hero 450 away'); ok(h1v >= 14 && h2 === 0, 'it hurts a hero who stays (−' + h1v + '), not one who walks off (−' + h2 + ')'); }
// Bongo calls crawlers: they rise around the hero, don't count, drop nothing; at most 4 alive
{ const [S, b] = solo('park', 400, 0); run(S, 3); const ms = S.z.filter((z) => z.minion);
  ok(ms.length === 2 && ms.every((z) => z.t === 'crawler'), 'Bongo calls 2 crawlers (' + ms.length + ')');
  ok(SIM.raidInfo(S, 'park').total === SIM.LOCS.park.ZS.length, 'they are not in the zombie count');
  const n0 = S.loot.length; ms.forEach((z) => { z.hp = 0.5; }); for (let i = 0; i < 120 * 3 && ms.some((z) => z.deadT < 0); i++) SIM.step(S, { fire: 1 });
  ok(ms.every((z) => z.deadT >= 0) && S.loot.filter((l) => l.k !== 'coin' || true).length === n0, 'shot dead, they drop nothing (' + (S.loot.length - n0) + ' items)');
  S.hp = 100; run(S, 20, (S) => { S.hp = 100; return {}; }); ok(S.z.filter((z) => z.minion && z.deadT < 0).length <= 3, 'never more than 3 alive (' + S.z.filter((z) => z.minion && z.deadT < 0).length + ')'); }
// the leash: the hero runs far, the boss walks back home and licks its wounds (willy.md §13aa: no free kiting past the leash)
{ const [S, b] = solo('suburb', 300, 0); run(S, 0.5); b.hp -= 100; const hp = b.hp; S.x -= 2200; run(S, 15, (S) => { S.hp = 100; return {}; });
  ok(Math.hypot(b.x - b.hx, b.y - b.hy) < 60 && b.m === 'idle', 'the hero ran off: the boss is back by the stash (' + b.m + ')'); ok(b.hp > hp, 'it healed by its stash (' + hp.toFixed(0) + ' → ' + b.hp.toFixed(0) + ')'); }
// killed: XP, a pile of loot, never back
{ const [S, b] = solo('suburb', 300, 0); const xp0 = S.xp, n0 = S.loot.length; b.hp = 1; run(S, 2, { fire: 1 });
  ok(b.deadT >= 0 && S.bossK && S.bossK.suburb, 'the boss is dead and remembered'); ok(S.loot.length - n0 >= 6, 'it drops a pile of loot (' + (S.loot.length - n0) + ' pieces)');
  ok(S.xp - xp0 >= 150 || S.lvl > 1, 'XP for the boss (+' + (S.xp - xp0) + ')'); ok(S.ev.some((e) => e.k === 'bossdown'), 'a "DOWN!" banner event');
  go(S, 'farm'); go(S, 'suburb'); ok(!S.z.some((z) => z.boss && z.deadT < 0), 'back in the suburb: no boss again'); ok(SIM.raidInfo(S, 'suburb').boss.dead, 'the briefing says it is defeated'); }
// an old save (the suburb already visited before bosses existed): the boss is added on the next arrival
{ const S = at('suburb'); S.z = S.z.filter((z) => !z.boss); go(S, 'farm'); go(S, 'suburb'); ok(S.z.filter((z) => z.boss).length === 1, 'an old save gets its boss on the next raid'); }
