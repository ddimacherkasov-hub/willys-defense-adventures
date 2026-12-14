// tools/playtest/serve.cjs — tiny static server: node tools/playtest/serve.cjs . (from game/); serves on :8931.
// A static server with a big backlog (python's http.server drops connections when the page loads ~600 images at once)
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2], T = { '.js': 'text/javascript', '.png': 'image/png', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };
http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); });
}).listen(8931, '127.0.0.1', 4096, () => console.log('serving on 8931'));
