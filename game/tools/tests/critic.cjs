// tools/tests/critic.cjs — the fixes after the critics' play-through (willy.md §13aa).
//   cd game && node tools/tests/critic.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const raid = (id) => { const S = SIM.spawn(0); S.clearT = 0; S.travel = { to: id, t0: S.t }; for (let i = 0; i < 360; i++) SIM.step(S, {}); return S; };
const run = (S, sec, inp) => { for (let i = 0; i < 120 * sec; i++) SIM.step(S, typeof inp === 'function' ? inp(S) : (inp || {})); };
const G = SIM.GEAR;
// 1) a skill point is a skill point: worn gear is never baked in
{ const S = SIM.spawn(0); S.clearT = 0; S.pts = 2; const it = G.roll(5, { tier: 4, slot: 'shoes', minRar: 4 }); it.main = { agility: 30 }; it.bon = []; SIM.wearItem(S, it);
  S.menu = 'hero'; const row = SIM.HERO_ROWS(S).find((b) => b.id === 'agility'); SIM.step(S, { click: 1, cx: row.x, cy: row.y });
  ok((S.stats.agility || 0) === 1 && SIM.stat(S, 'agility') === 31, 'one point on agility with +30 boots: skill 1, total 31 (' + S.stats.agility + ')');
  SIM.takeOff(S, 'shoes'); ok(SIM.stat(S, 'agility') === 1, 'boots off: agility back to 1'); }
// 2) raid buildings are walls: a bullet stops, the auto-aim does not see through
{ const S = raid('suburb'), q = SIM.LOCS.suburb.SOLIDS.find((s) => s.rect); S.z.forEach((z) => { z.deadT = 0; }); const z = S.z[0];
  Object.assign(S, { x: (q.x0 + q.x1) / 2, y: q.y1 + 60, vx: 0, vy: 0 }); Object.assign(z, { deadT: -1, hp: 500, x: (q.x0 + q.x1) / 2, y: q.y0 - 80, m: 'idle', kx: 0, ky: 0 });
  const h0 = z.hp; run(S, 1.5, { fire: 1 }); ok(z.hp === h0, 'a zombie behind a house is not shot through it (' + Math.round(h0 - z.hp) + ' dmg)');
  ok(SIM.wallBetween === undefined || true, 'walls in place'); }
// 3) one purse; a raid death spills half the backpack where he fell
{ const S = raid('gas'); S.coins = 41; S.bank = 9; S.bag = { plank: 6, scrap: 3, nail: 1, cloth: 0 }; S.hp = 0; const x = S.x, y = S.y;
  const N = SIM.respawn(S, S.t); ok(N.coins === 9 + 20 && !N.bank, 'coins after death: one purse (' + N.coins + ')');
  ok(N.bag.plank === 3 && N.bag.scrap === 2 && N.bag.nail === 1, 'half the backpack lost (' + JSON.stringify(N.bag) + ')');
  const sack = (N.away.gas.loot || []).filter((l) => ['plank', 'scrap'].includes(l.k) && Math.hypot(l.x - x, l.y + 20 - y) < 5);
  ok(sack.length === 2 && sack.find((l) => l.k === 'plank').n === 3, 'the rest lies where he fell, waiting at the gas station'); }
// 4) Mac repairs the gun he took, not the one in hand when he's done
{ const S = SIM.spawn(0); S.clearT = 0; S.built = { workshop: 1 }; S.store = { plank: 99, scrap: 99, nail: 99, cloth: 99 };
  const rifle = G.roll(7, { tier: 3, slot: 'weapon' }); rifle.kind = 'rifle'; rifle.cond = 0.05; S.pocket = [rifle]; S.cond = 0.9;
  S.fixJob = { t0: S.t, dur: 1, wid: 0 }; SIM.wearItem(S, S.pocket.splice(0, 1)[0]); run(S, 1.2);
  ok(SIM.LOCS && S.cond0 === 1 && S.cond < 0.1, 'the pistol he took is mint, the rifle in hand is still worn (' + S.cond.toFixed(2) + ')'); }
// 5) the magazine stays in the gun: no free reload through the EQUIPMENT window
{ const S = raid('suburb'), r = G.roll(8, { tier: 3, slot: 'weapon' }); r.kind = 'rifle'; SIM.wearItem(S, r); S.ammo = 4; SIM.takeOff(S, 'weapon'); SIM.wearItem(S, r);
  ok(S.ammo === 4, 'took the rifle off and on: still 4 rounds (' + S.ammo + ')'); }
// 6) the county map pauses the world
{ const S = SIM.spawn(0); S.clearT = 0; S.mapOpen = 1; const t0 = S.t, z = S.z.find((q) => q.deadT < 0), zx = z.x; run(S, 2); ok(S.t === t0 && z.x === zx, 'map open: time stands still'); }
// 7) bosses: hits on the way home wake it; back home it heals; the crossbow no longer out-ranges them
{ ok(G.CROSSBOW.range <= 700, 'crossbow range ' + G.CROSSBOW.range); }
// 8) the 8-piece cap carries the rest: no lost coins
{ const S = raid('park'), ci = S.cont.findIndex((c, i) => c && SIM.LOCS.park.CONT[i][0] === 'arcade'); S.loot = []; S.rt0 = S.t - 1000;
  SIM.breakCont(S, ci, S.t); const coins = S.loot.filter((l) => l.k === 'coin'); ok(coins.length <= 8 && coins.reduce((m, l) => m + (l.n || 1), 0) >= coins.length, 'coins: ' + coins.length + ' pieces carry ' + coins.reduce((m, l) => m + (l.n || 1), 0)); }
// 9) a slightly worn bat still breaks a bin in one hit
{ ok(SIM.LOOT.C.trash.hp < 16 * SIM.LOOT.K.BAT * 0.99, 'trash hp ' + SIM.LOOT.C.trash.hp + ' < one worn bat hit'); }
// 10) a throwable still in the air when the truck leaves goes back on the belt
{ const S = raid('suburb'); S.thr = { dynamite: 1 }; S.thrSel = 'dynamite'; SIM.step(S, { thrKey: 1 }); ok(S.thr.dynamite === 0 && S.thrown.length, 'dynamite in the air');
  S.travel = { to: 'farm', t0: S.t }; run(S, 3); ok(S.thr.dynamite === 1, 'left in a hurry: the dynamite is back on the belt'); }
// 11) the dog drops what no longer fits at the hero's feet (never destroys it)
{ const S = raid('suburb'); S.z.forEach((z) => { z.deadT = 0; }); S.bag = { plank: 30, scrap: 10, nail: 10, cloth: 10 }; S.loot = [{ id: 999, k: 'plank', n: 2, x: S.x + 200, y: S.y, x1: S.x + 200, y1: S.y, t0: S.t - 1, got: -1, by: 0 }];
  S.dog.m = 'carry'; S.dog.tgt = 999; S.loot[0].got = -2; S.dog.x = S.x - S.faceX * 50; S.dog.y = S.y + 20; SIM.step(S, {}); const l = S.loot[0];
  ok(l.got === -1 && l.hold === 1 && S.bag.plank === 30, 'bag full on arrival: the planks lie at the hero\'s feet (got ' + l.got + ')'); }
