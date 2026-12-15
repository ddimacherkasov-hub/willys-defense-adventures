// tools/tests/run.cjs — every raid test in one go (willy.md §13j). Run before each commit:
//   cd game && node tools/tests/run.cjs [--no-main]
// Runs each test file in its own node process (raids, briefing, zombies, night), then the farm-vs-main check (skip it with
// --no-main, e.g. offline) and the loot / layout report. Prints a summary; exit code 1 if anything failed.
const { spawnSync } = require('child_process');
const path = require('path');
const here = __dirname, game = path.join(here, '..', '..');
const files = ['raids.cjs', 'briefing.cjs', 'zombies.cjs', 'night.cjs', 'noise.cjs', 'bosses.cjs', 'returns.cjs', 'rescue.cjs', 'balance.cjs', 'landing.cjs', 'respawn.cjs', 'bag.cjs', 'gear.cjs', 'shelter.cjs', 'jobs.cjs', 'radio.cjs', 'economy.cjs', 'season.cjs', 'sortie.cjs', 'throw.cjs', 'fog.cjs', 'critic.cjs', 'critic2.cjs', 'weapons2.cjs', 'houses.cjs', 'hturn.cjs', 'editor.cjs', 'furn.cjs', 'baseup.cjs', 'place.cjs', 'lint.cjs', ...(process.argv.includes('--no-main') ? [] : ['farm_vs_main.cjs'])];
files.push('textures.cjs', 'raid_hud.cjs');
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(here, f)], { cwd: game, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || ''), pass = (out.match(/^PASS/gm) || []).length, fail = (out.match(/^FAIL/gm) || []).length;
  const broke = r.status !== 0 && !fail;   // crashed without a FAIL line
  console.log(`${fail || broke ? 'FAIL' : 'ok  '} ${f.padEnd(18)} ${pass} pass, ${fail} fail${broke ? ' (crashed)' : ''}`);
  if (fail || broke) { bad++; for (const line of out.split('\n')) if (/^FAIL|Error/.test(line)) console.log('     ' + line); }
}
const rep = spawnSync(process.execPath, [path.join(here, '..', 'loot_report.cjs')], { cwd: game, encoding: 'utf8' });
const last = (rep.stdout || '').trim().split('\n').pop();
console.log(`${rep.status ? 'FAIL' : 'ok  '} loot_report.cjs    ${last}`); if (rep.status) bad++;
console.log(bad ? `\n${bad} check(s) failed` : '\nall raid checks passed');
process.exitCode = bad ? 1 : 0;
