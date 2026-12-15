// briefing / county map behaviour — cd game && node tools/tests/briefing.cjs [path to sim.js]
// Part of the raid tests (willy.md §13j); all of them: node tools/tests/run.cjs. Exit code 1 on any FAIL.
const SIM = require(process.argv[2] || require('path').join(__dirname, '..', '..', 'live', 'sim.js'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const tap = (S, x, y) => SIM.step(S, { click: 1, cx: x, cy: y, px: x, py: y });
const idle = (S, n) => { for (let i = 0; i < n; i++) SIM.step(S, {}); };
const pin = (id) => SIM.mapCards().find((c) => c.id === id);
ok(SIM.pinMode, 'pin mode on (every location has a pin in raid.js)');
let S = SIM.spawn(0);
const mini = SIM.miniRect(SIM.lv(S)), routes = SIM.ROUTES_BTN;
tap(S, mini.x, mini.y); tap(S, routes.x, routes.y);
ok(!S.mapOpen && !S.travel, 'farm must be cleared before departure');
S.clearT = 0;
tap(S, mini.x, mini.y);
ok(S.menu === 'bigmap', 'minimap opens local map');
tap(S, routes.x, routes.y);
ok(S.mapOpen && !S.menu, 'local map opens county destinations');
// tap the suburb pin → briefing, no travel yet
tap(S, pin('suburb').x, pin('suburb').y);
ok(S.brief === 'suburb' && S.mapOpen && !S.travel, 'suburb pin opens the briefing');
const info = SIM.raidInfo(S, 'suburb');
ok(info.tier === 1 && info.total === 31 && info.alive === 31 && info.contLeft === info.cont && !info.visited && info.focus.length === 3, 'briefing info: ' + JSON.stringify(info));
// taps on other pins are ignored while the briefing is open
tap(S, pin('gas').x, pin('gas').y); ok(S.brief === 'suburb', 'other pins ignored under the briefing');
// BACK closes the briefing, the map stays
tap(S, SIM.BRIEF.back.x, SIM.BRIEF.back.y); ok(!S.brief && S.mapOpen, 'BACK returns to the map');
// a locked location: briefing opens, GO is refused
tap(S, pin('gas').x, pin('gas').y); ok(S.brief === 'gas' && SIM.raidInfo(S, 'gas').locked === 'suburb', 'locked gas station: briefing shows the lock');
tap(S, SIM.BRIEF.go.x, SIM.BRIEF.go.y); ok(S.brief === 'gas' && !S.travel && S.ev.some((e) => e.k === 'locked' && e.id === 'gas'), 'GO on a locked place is refused');
tap(S, SIM.BRIEF.back.x, SIM.BRIEF.back.y);
// GO travels
tap(S, pin('suburb').x, pin('suburb').y); tap(S, SIM.BRIEF.go.x, SIM.BRIEF.go.y);
ok(S.travel && S.travel.to === 'suburb' && !S.mapOpen && !S.brief, 'GO starts the drive to the suburb');
idle(S, 120 * 2.6); ok(S.loc === 'suburb', 'arrived');
// home goes straight, no briefing
S.mapOpen = 1; tap(S, pin('farm').x, pin('farm').y);
ok(S.travel && S.travel.to === 'farm' && !S.brief, 'home pin: straight back, no briefing');
idle(S, 120 * 2.6);
// keys: 6 = GO, 5 = BACK / close
S.mapOpen = 1; tap(S, pin('suburb').x, pin('suburb').y); SIM.step(S, { slot: 5 }); ok(!S.brief && S.mapOpen, 'key 5 = BACK');
SIM.step(S, { slot: 5 }); ok(!S.mapOpen, 'key 5 again closes the map');
// the close button sits on the map, top right
S.mapOpen = 1; tap(S, SIM.MAP_CLOSE.x, SIM.MAP_CLOSE.y); ok(!S.mapOpen, 'the × button closes the map');
// after a visit the briefing knows the location
const after = SIM.raidInfo(S, 'suburb'); ok(after.visited, 'suburb now visited: ' + after.pct + '% cleared, ' + after.contLeft + '/' + after.cont + ' containers left');
