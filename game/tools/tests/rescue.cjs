// the "rescue a survivor" event (willy.md §13j step 7) — cd game && node tools/tests/rescue.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const R = SIM.RAID.RESCUE;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const go = (S, id) => { S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 120 * 2.6; i++) SIM.step(S, {}); return S; };
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
// arrive with the event on (forced when the trip's roll didn't give one); the hero kept alive by the test where noted
const withEvent = (S, id) => { go(S, id); if (!S.resc) SIM.startRescue(S, SIM.LOCS[id]); return S; };
const guards = (S) => S.z.filter((z) => z.evz);
// the player's job: no zombie within RESCUE.clear of them (the guards and the zone's own zombies around the spot)
const clearGuards = (S) => { const RS = S.resc; S.z.forEach((z) => { if (z.evz || Math.hypot(z.x - RS.x, z.y - RS.y) < R.clear + 300) z.deadT = 0; }); };

ok(R && R.chance === 0.25, 'chance per raid: 25 %');
// the roll: about a quarter of the trips
{ const S = SIM.spawn(0); let n = 0, k = 0; for (; k < 60; k++) { go(S, k % 2 ? 'suburb' : 'gas'); if (S.resc) n++; go(S, 'farm'); }
  ok(n >= k * 0.12 && n <= k * 0.4, 'the event came on ' + n + ' of ' + k + ' raids'); }
// the setup: away from the start and the boss, a ring of guards that don't count
{ const S = withEvent(SIM.spawn(0), 'industrial'), V = SIM.LOCS.industrial, RS = S.resc;
  ok(Math.hypot(RS.x - V.START[0], RS.y - V.START[1]) > 900 && Math.hypot(RS.x - V.BOSS.x, RS.y - V.BOSS.y) > 700, 'the survivor is away from the start and the boss');
  ok(guards(S).length >= R.guards + V.tier, (R.guards + V.tier) + ' guards around (tier ' + V.tier + ')');
  ok(guards(S).every((z) => Math.hypot(z.x - RS.x, z.y - RS.y) < R.ring + 80), 'in a ring around them');
  ok(SIM.raidInfo(S, 'industrial').total === V.ZS.length && SIM.ZT.T, 'the guards are not in the zombie count');
  ok(S.ev.some((e) => e.k === 'helpcall'), 'a "someone is calling for help" banner'); }
// calls for help when the hero is near; won't come while zombies are around them
{ const S = withEvent(SIM.spawn(0), 'gas'), RS = S.resc; Object.assign(S, { x: RS.x - 700, y: RS.y, vx: 0, vy: 0 }); S.z.forEach((z) => { if (!z.evz) z.deadT = 0; });
  guards(S).forEach((z) => { z.m = 'idle'; }); run(S, 0.2, () => { S.hp = 100; return {}; }); ok(S.ev.some((e) => e.k === 'help'), 'calls HELP! when the hero is 700 away');
  Object.assign(S, { x: RS.x - 100, y: RS.y }); run(S, 0.5, () => { S.hp = 100; return {}; }); ok(RS.st === 'wait', 'zombies still around: the survivor stays put (' + RS.st + ')');
  clearGuards(S); Object.assign(S, { x: RS.x - 100, y: RS.y }); run(S, 0.2); ok(RS.st === 'follow' && S.ev.some((e) => e.k === 'joined'), 'guards dead, hero close: they follow (' + RS.st + ')');
  // they keep up with the hero
  for (let i = 0; i < 120 * 2; i++) SIM.step(S, { jx: -1, jy: 0 }); run(S, 1); const d = Math.hypot(RS.x - S.x, RS.y - S.y);
  ok(d < 250, 'they keep up with the hero (' + d.toFixed(0) + ' px behind)');
  // leave together: rescued, XP, banner; the seller first at the gas station
  const xp0 = S.xp, lv0 = S.lvl; go(S, 'farm');
  ok((S.rescued || []).length === 1 && S.rescued[0].role === 'seller', 'rescued: ' + JSON.stringify(S.rescued));
  ok(S.xp - xp0 >= R.xp || S.lvl > lv0, '+' + R.xp + ' XP'); ok(S.ev.some((e) => e.k === 'rescued'), 'a "RESCUED!" banner'); ok(!S.resc, 'the event is over');
  ok(S.z.every((z) => !z.evz), 'the guards are not on the farm');
  // a second survivor is someone else
  withEvent(S, 'suburb'); const RS2 = S.resc; clearGuards(S); Object.assign(S, { x: RS2.x - 100, y: RS2.y }); run(S, 0.3); go(S, 'farm');
  ok(S.rescued.length === 2 && S.rescued[1].role !== 'seller', 'the second one has another role: ' + S.rescued[1].role);
  // and they stay after the hero dies
  S.hp = 0; S.downT = S.t - 9; const n = SIM.respawn(S, 0); ok((n.rescued || []).length === 2, 'the hero died: the rescued stay at the base'); }
// leaving without them: lost
{ const S = withEvent(SIM.spawn(0), 'suburb'); go(S, 'farm'); ok(!S.resc && !(S.rescued || []).length, 'left without them: the event is lost, nobody rescued'); }
{ const S = withEvent(SIM.spawn(0), 'suburb'), RS = S.resc; clearGuards(S); Object.assign(S, { x: RS.x - 100, y: RS.y }); run(S, 0.3); Object.assign(S, { x: RS.x - 1500, y: RS.y }); go(S, 'farm');
  ok((S.rescued || []).length === 1, 'they followed, even 1500 behind: they still come along (willy.md §13aa)'); }
// all five roles before any repeats
{ const S = SIM.spawn(0), ids = ['gas', 'suburb', 'industrial', 'park', 'suburb'];
  for (const id of ids) { withEvent(S, id); const RS = S.resc; clearGuards(S); Object.assign(S, { x: RS.x - 100, y: RS.y, hp: 100 }); run(S, 0.3); go(S, 'farm'); }
  const roles = S.rescued.map((q) => q.role); ok(new Set(roles).size === 5, 'five rescues, five different roles: ' + roles.join(', ')); }
// the hero's death keeps the bosses killed and the best clearing too (a fix for 6d/6e)
{ const S = go(SIM.spawn(0), 'suburb'); S.bossK = { suburb: 1 }; S.best = { suburb: 0.8 }; S.hp = 0; S.downT = S.t - 9; const n = SIM.respawn(S, 0);
  ok(n.bossK && n.bossK.suburb && n.best && n.best.suburb === 0.8, 'after a death: bosses killed and best clearing are kept'); }
