// tools/tests/farm_vs_main.cjs — the farm must play exactly as on main (willy.md §13j: raid work never changes the farm).
//   cd game && node tools/tests/farm_vs_main.cjs [git ref, default origin/main]
// Extracts game/live of the ref into a temp folder (git archive | tar), runs 40 s of the attract demo on the farm with both
// sims and compares kills, HP, backpack, medkits, food, coins and every loot piece. Run `git fetch` first for a fresh main.
// Exit code 1 if they differ.
const { execSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ref = process.argv[2] || 'origin/main';
const repo = execSync('git rev-parse --show-toplevel', { cwd: __dirname }).toString().trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wda-main-'));
execSync(`git archive ${ref} game/live | tar -x -C "${tmp}"`, { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] });
const G0 = new Set(Object.keys(globalThis));   // live modules park themselves on globalThis (GEAR, LOOT…): clear them between the two sims
const run = (p) => { for (const k of Object.keys(globalThis)) if (!G0.has(k)) delete globalThis[k];
  for (const k of Object.keys(require.cache)) if (k.includes(path.sep + 'live' + path.sep)) delete require.cache[k];
  const SIM = require(p); const S = SIM.spawn(0);
  for (let i = 0; i < 120 * 40; i++) SIM.step(S, SIM.scriptInput(S.t, S));
  return JSON.stringify({ k: S.kills, hp: S.hp, bag: S.bag, med: S.med, food: S.food, coins: S.coins,
    loot: S.loot.map((l) => l.k + Math.round(l.x1) + ',' + Math.round(l.y1)).join(' ') }); };
const a = run(path.join(tmp, 'game', 'live', 'sim.js')), b = run(path.join(repo, 'game', 'live', 'sim.js'));
fs.rmSync(tmp, { recursive: true, force: true });
if (a === b) console.log(`PASS farm run identical to ${ref} (40 s attract)`);
else { console.log(`FAIL farm run differs from ${ref}\n  ${ref}: ${a}\n  here: ${b}`); process.exitCode = 1; }
