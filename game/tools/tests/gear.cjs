// tools/tests/gear.cjs — equipment with rarity (willy.md §13w).   cd game && node tools/tests/gear.cjs [path to sim.js]
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = SIM.GEAR; ok(!!G, 'gear.js is loaded');
// rolls: deterministic, rarer and higher with the tier
ok(JSON.stringify(G.roll(42, { tier: 2 })) === JSON.stringify(G.roll(42, { tier: 2 })), 'the same seed gives the same item');
const avg = (tier, f) => { let s = 0; for (let i = 0; i < 400; i++) s += f(G.roll(i * 3.7 + 1, { tier })); return s / 400; };
const r1 = avg(1, (it) => it.rar), r4 = avg(4, (it) => it.rar), l1 = avg(1, (it) => it.lv), l4 = avg(4, (it) => it.lv);
ok(r4 > r1 + 0.6 && l4 > l1 + 4, 'tier 4 is rarer and higher than tier 1 (rarity ' + r1.toFixed(2) + ' → ' + r4.toFixed(2) + ', level ' + l1.toFixed(1) + ' → ' + l4.toFixed(1) + ')');
ok([...Array(300)].every((_, i) => { const it = G.roll(i, { tier: 2, minRar: 2 }); return it.rar >= 2 && it.bon.length >= G.RAR[it.rar].n; }), 'minRar holds; every item has its bonuses');
ok([...Array(300)].every((_, i) => G.roll(i, { tier: 0, slot: 'weapon' }).kind !== 'rifle'), 'no rifle in the suburb tier');
// a fresh hero at the base
let S = SIM.spawn(0); S.clearT = 0; S.z.forEach((z) => { z.deadT = 0; }); SIM.step(S, {});
const helm = G.roll(7, { tier: 3, slot: 'head', minRar: 3 }); S.pocket = [helm]; S.menu = 'gear'; S.gsel = { w: 'pocket', i: 0 };
const U = SIM.GEAR_UI, tap = (b) => SIM.step(S, { click: 1, cx: b.x, cy: b.y });
tap(U.wear); ok(S.gear.head === helm && S.pocket.length === 0, 'EQUIP puts the helmet on');
const pts = G.pts(helm); ok(Object.keys(pts).length >= 2 && (pts.toughness || 0) > 0, 'the helmet gives Toughness and a bonus (' + JSON.stringify(pts) + ')');
// agility: running is faster with sneakers
const shoes = G.roll(11, { tier: 4, slot: 'shoes', minRar: 4 }); S.pocket.push(shoes); S.gsel = { w: 'pocket', i: 0 }; tap(U.wear);
S.menu = null; Object.assign(S, { x: 900, y: 1200, vx: 0, vy: 0 }); for (let i = 0; i < 120; i++) SIM.step(S, { jx: 1, jy: 0 }); const vFast = S.vx;
const T = JSON.parse(JSON.stringify(S)); T.gear.shoes = null; Object.assign(T, { x: 900, y: 1200, vx: 0, vy: 0 }); for (let i = 0; i < 120; i++) SIM.step(T, { jx: 1, jy: 0 });
ok(vFast > T.vx * 1.03, 'sneakers make the hero faster (' + Math.round(T.vx) + ' → ' + Math.round(vFast) + ')');
// the rifle: 30 rounds, own condition
const rifle = G.roll(5, { tier: 3, slot: 'weapon', minRar: 2 }); rifle.kind = 'rifle'; S.cond = 0.4; S.pocket.push(rifle); S.menu = 'gear'; S.gsel = { w: 'pocket', i: S.pocket.length - 1 }; tap(U.wear);
ok(SIM.gunOf(S).mag === 30 && SIM.gunOf(S).rate === 7 && S.ammo === 30 && S.cond === 1, 'the rifle: 30 rounds, 7 shots/s, its own condition (1)');
S.gsel = { w: 'worn', s: 'weapon' }; tap(U.wear); ok(!S.gear.weapon && S.cond === 0.4 && SIM.gunOf(S).mag === 12, 'taking it off: the pistol back with its own wear');
// dismantle at the base
const st0 = Object.assign({}, S.store); S.gsel = { w: 'pocket', i: S.pocket.length - 1 }; const it = S.pocket[S.gsel.i], m = G.dismantle(it); tap(U.scrap);
ok(Object.keys(m).every((k) => S.store[k] - (st0[k] || 0) === m[k]) && !S.pocket.includes(it), 'DISMANTLE: Mac turns it into ' + JSON.stringify(m));
// the chest
const c0 = G.roll(99, { tier: 1 }); S.pocket = [c0]; S.gsel = { w: 'pocket', i: 0 }; tap(U.move); ok(S.stash.includes(c0) && !S.pocket.length, 'into the chest at the base');
// pocket full in a raid: the item stays on the ground
let R = JSON.parse(JSON.stringify(S)); R.menu = null; R.pocket = [G.roll(1), G.roll(2), G.roll(3)]; R.travel = { to: 'suburb', t0: R.t }; for (let i = 0; i < 360; i++) SIM.step(R, {});
SIM.dropGear(R, R.x + 30, R.y + 10, R.t, 77, 0); const l = R.loot[R.loot.length - 1]; for (let i = 0; i < 240; i++) SIM.step(R, {});
ok(l.got < 0 && R.pocket.length === 3, 'pocket full: the item stays on the ground');
R.pocket.pop(); for (let i = 0; i < 120; i++) SIM.step(R, {}); ok(l.got >= 0 && R.pocket.length === 3, 'room again: picked up');
// a boss always drops Rare+
const n0 = R.loot.length; const bz = R.z.find((z) => z.boss); if (bz) { bz.hp = 1; R.x = bz.x - 200; R.y = bz.y; for (let i = 0; i < 120 * 4 && bz.hp > 0; i++) SIM.step(R, { fire: 1 }); }
const bg = R.loot.slice(n0).find((q) => q.k === 'gear'); ok(bz && bg && bg.item.rar >= 2, 'the boss drops ' + (bg ? G.RAR[bg.item.rar].id : 'nothing'));
// containers sometimes hold gear
let drops = 0; for (let trip = 0; trip < 6; trip++) { const Q = SIM.spawn(0); Q.clearT = 0; Q.trip = trip * 5; Q.travel = { to: 'park', t0: Q.t }; for (let i = 0; i < 360; i++) SIM.step(Q, {}); Q.z.forEach((z) => { z.deadT = 0; });
  const V = SIM.LOCS.park; V.CONT.forEach(([t, x, y], i) => { if (SIM.CT(t).search) return; Object.assign(Q, { x, y: y + 200, vx: 0, vy: 0 }); for (let k = 0; k < 120 * 6 && Q.cont[i].brokeT < 0; k++) SIM.step(Q, { fire: 1 }); });
  drops += Q.loot.filter((q) => q.k === 'gear').length; }
ok(drops >= 3 && drops <= 40, 'funfair containers: ' + drops + ' items in 6 trips');
// survives death
S.hp = 0; S.downT = S.t; for (let i = 0; i < 300; i++) SIM.step(S, {}); const N = SIM.respawn(S, 0);
ok(N.gear.head && N.gear.shoes && N.stash.length === 1, 'gear, chest and pocket survive death');
// gloves, pants and sets (willy.md §13af)
ok(G.SLOTS.length === 7 && G.SLOTS.includes('gloves') && G.SLOTS.includes('pants'), '7 slots: gloves and pants added');
const gl = G.roll(21, { tier: 2, slot: 'gloves' }), pa = G.roll(22, { tier: 2, slot: 'pants' });
ok(G.pts(gl).accuracy > 0 && G.pts(pa).health > 0 && G.KINDS.gloves.some((k) => k.id === gl.kind) && G.KINDS.pants.some((k) => k.id === pa.kind), 'gloves give Accuracy, pants give Health');
ok(G.SETS.length === 8 && G.SETS.every((q) => q.kinds.length === 6 && new Set(q.kinds.map(G.slotOfKind)).size === 6), '8 sets, 6 pieces each, one per slot');
ok(G.SETS.every((q) => q.kinds.every((k) => G.SETS.filter((o) => o.kinds.includes(k)).length === 1)), 'every set piece is in exactly one set');
ok(G.SLOTS.filter((sl) => sl !== 'weapon').every((sl) => G.KINDS[sl].filter((k) => !G.setOf(k.id)).length === 6 && G.KINDS[sl].length === 14), 'every clothing slot: 8 set pieces + 6 plain items (willy.md §13ah)');
{ let w = 0; for (let i = 0; i < 800; i++) if (G.roll(i * 1.3 + 5, { tier: 2 }).slot === 'weapon') w++; ok(w > 800 * 0.18 && w < 800 * 0.32, 'drops: weapons stay about 1 in 4 (' + w + '/800)'); }
const piece = (kind, seed) => { const it = G.roll(seed, { tier: 3, slot: G.slotOfKind(kind) }); it.kind = kind; return it; };
const H = SIM.spawn(0); H.gear = { weapon: null, head: null, body: null, shoes: null, amulet: null };   // an old save: no gloves or pants keys
const ag0 = SIM.stat(H, 'agility'); H.gear.head = piece('cap', 1); const ag1 = SIM.stat(H, 'agility'); H.gear.body = piece('hoodie', 2); const ag2 = SIM.stat(H, 'agility');
ok(ag2 - ag1 - (G.pts(H.gear.body).agility || 0) === 6, 'Runner 2/6: +6 Agility on top of the items (' + ag0 + ' → ' + ag1 + ' → ' + ag2 + ')');
H.gear.gloves = piece('fingerless', 3); H.gear.pants = piece('jeans', 4);
ok(G.setCount(H.gear).runner === 4 && SIM.stat(H, 'evasion') >= 8, 'Runner 4/6: Evasion +8 (old save with new slots filled)');
ok(!G.setFx(H.gear).dodgeRun, 'Runner 6 not yet on with 4 pieces');
H.gear.shoes = piece('sneakers', 5); H.gear.amulet = piece('coin', 6); ok(G.setFx(H.gear).dodgeRun === 1.3, 'Runner 6/6: speed after a dodge');
const Sd = SIM.spawn(0); for (const k of G.SETS.find((q) => q.id === 'soldier').kinds) Sd.gear[G.slotOfKind(k)] = piece(k, k.length);
ok(SIM.gunOf(Sd).mag === 15, 'Soldier 6/6: the pistol holds 15 (' + SIM.gunOf(Sd).mag + ')');
const Wk = SIM.spawn(0); for (const k of G.SETS.find((q) => q.id === 'worker').kinds) Wk.gear[G.slotOfKind(k)] = piece(k, k.length + 9);
ok(G.setFx(Wk.gear).buildK === 1.25 && SIM.stat(Wk, 'leadership') >= 15, 'Worker 6/6: faster building, Leadership +15');
const Bk = SIM.spawn(0); for (const k of G.SETS.find((q) => q.id === 'biker').kinds) Bk.gear[G.slotOfKind(k)] = piece(k, k.length + 3);
{ const fx = G.setFx(Bk.gear); ok(fx.batDmg === 1.3 && fx.batKb === 1.5 && fx.batHeal === 2, 'Biker 6/6: bat damage, knockback, heal'); }
{ let n = 0; for (let i = 0; i < 300; i++) if (G.SETS[1].kinds.includes(G.roll(i * 2.1 + 3, { tier: 2, minRar: 2, set: 'biker' }).kind)) n++; ok(n > 300 * 0.45 && n < 300 * 0.75, 'a Trucker drop is a Biker piece about half the time+ (' + n + '/300)'); }
ok(Object.keys(G.BOSS_SET).length === 7 && Object.values(G.BOSS_SET).every((a) => a.length && a.every(G.setById)) && G.BOSS_SET.trucker.includes('biker'), 'all 6 bosses and Big Bertha have their sets');
// more sets, plain items and the new drops (willy.md §13ah)
{ const ids = new Set(); let bad = 0; for (const sl of G.SLOTS) for (const k of G.KINDS[sl]) { if (ids.has(k.id)) bad++; ids.add(k.id); } ok(!bad, 'no kind id twice'); }
const share = (o, f) => { let n = 0, m = 0; for (let i = 0; i < 3000; i++) { const it = G.roll(i * 1.37 + 11, o); if (it.slot === 'weapon') continue; n++; if (f(it)) m++; } return m / n; };
{ const sh = share({ tier: 2, loc: 'gas' }, (it) => G.setOf(it.kind)); ok(sh > 0.25 && sh < 0.35, 'clothing drops: ~30% set pieces (' + sh.toFixed(2) + ')'); }
{ const sh = share({ tier: 4, loc: 'park' }, (it) => G.setOf(it.kind) && !['clown', 'biker', 'soldier'].includes(G.setOf(it.kind).id)); ok(sh === 0, 'the funfair drops only its own sets (clown, biker, soldier)'); }
{ const sh = share({ tier: 1, loc: 'suburb' }, (it) => it.rar < 3 && (G.kindOf(it).minTier || 0) > 1); ok(sh === 0, 'tier 1: nothing above its tier below Epic'); }
{ const sh = share({ tier: 0, loc: 'farm' }, (it) => G.setOf(it.kind) && G.setOf(it.kind).id === 'farmer'); ok(sh > 0.05, 'the farm drops Farmer pieces (' + sh.toFixed(2) + ')'); }
{ let n = 0; for (let i = 0; i < 300; i++) { const it = G.roll(i * 2.3 + 1, { tier: 4, minRar: 2, set: G.BOSS_SET.bongo }); if (['clown', 'soldier'].includes((G.setOf(it.kind) || {}).id)) n++; } ok(n > 300 * 0.45, 'Bongo drops Clown or Soldier pieces about half the time+ (' + n + '/300)'); }
const fill = (id) => { const P = SIM.spawn(0); P.clearT = 0; P.z.forEach((z) => { z.deadT = 0; }); SIM.step(P, {}); for (const k of G.setById(id).kinds) P.gear[G.slotOfKind(k)] = piece(k, k.length + 5); return P; };
{ const P = fill('farmer'), Q = SIM.spawn(0); for (const X of [P, Q]) { X.clearT = 0; X.z.forEach((z) => { z.deadT = 0; }); SIM.step(X, {}); X.hp = 20; X.food = 1; X.menu = null; SIM.step(X, { slot: 2 }); }
  ok(P.hp - 20 >= 2 * (Q.hp - 20) - 0.01 && P.buffT > Q.buffT, 'Farmer 6/6: food heals ' + Math.round(P.hp - 20) + ' instead of ' + Math.round(Q.hp - 20) + ', longer buff'); }
{ const P = fill('medic'), Q = SIM.spawn(0); ok(Math.abs(SIM.medHeal(P) - 1.5 * SIM.medHeal(Q)) < 0.01 && SIM.stat(P, 'regen') >= 10, 'Medic 6/6: medkits heal ' + SIM.medHeal(P) + ' (×1.5), Regen +10'); }
{ const P = fill('firefighter'), fx = G.setFx(P.gear); ok(fx.blastK === 0.5 && fx.throwK === 1.3, 'Firefighter: blasts ×0.5 on you, thrown weapons ×1.3'); }
{ const P = fill('clown'); ok(SIM.stat(P, 'headshot') >= 10 && SIM.stat(P, 'luck') >= 18, 'Clown 6/6: Headshot +10, Luck +18 with the 2-piece bonus'); }
