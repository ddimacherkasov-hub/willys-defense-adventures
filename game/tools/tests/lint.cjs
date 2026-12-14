// tools/tests/lint.cjs — a line comment must not swallow code: "...;   // note const x = ..." silently comments the code out
// (it broke every raid's ground once). Flags a // comment whose text looks like code.  cd game && node tools/tests/lint.cjs
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', '..', 'live');
let bad = 0;
for (const f of fs.readdirSync(dir).filter((n) => /\.(js|html)$/.test(n))) fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, i) => {
  const m = l.match(/(?<![:"'\/\\])\/\/(?!\/)(.*)$/); if (!m || /https?:/.test(m[1])) return;
  if (!/^\s*=====/.test(m[1]) && /\b(const|let) [A-Za-z_$][\w$]* = |\bS\.\w+ = |\bif \(.*\) \{|; \}|\)\);/.test(m[1])) { bad++; console.log(`FAIL ${f}:${i + 1} code after a // comment: ${m[1].trim().slice(0, 100)}`); } });
console.log(bad ? `lint: ${bad} fail` : 'lint: 0 fail'); if (bad) process.exitCode = 1;
