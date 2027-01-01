// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// Builds the public web version in dist/: only the game files, not the Flutter project.
// Usage: node tools/build-web.js (Cloudflare Pages runs it at every push)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
// Needed on the site but not by the game when offline.
const SITE_ONLY = ['404.html', '_headers', 'robots.txt', 'LICENSE', 'sw.js'];
const GAME = ['index.html', 'manifest.webmanifest', 'icon.svg', 'css', 'icons', 'js', 'privacy'];

const walk = (rel) => fs.statSync(path.join(root, rel)).isDirectory()
  ? fs.readdirSync(path.join(root, rel)).flatMap((name) => walk(`${rel}/${name}`))
  : [rel];
const files = GAME.flatMap(walk).sort();

// The offline list in sw.js must match the published files exactly.
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)]
  .map((m) => m[1] === './' ? 'index.html' : m[1].endsWith('/') ? m[1] + 'index.html' : m[1]);
const missing = files.filter((f) => !listed.includes(f));
const stale = listed.filter((f) => !files.includes(f));
if (missing.length || stale.length) {
  console.error('sw.js ASSETS is out of date.', { missing, stale });
  process.exit(1);
}

const hash = crypto.createHash('sha256');
for (const f of [...files, 'sw.js']) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const version = hash.digest('hex').slice(0, 12);

fs.rmSync(dist, { recursive: true, force: true });
for (const f of [...files, ...SITE_ONLY]) {
  fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
  fs.copyFileSync(path.join(root, f), path.join(dist, f));
}
const stamped = sw.replace("const VERSION = 'dev';", `const VERSION = '${version}';`);
if (stamped === sw) { console.error('VERSION not found in sw.js'); process.exit(1); }
fs.writeFileSync(path.join(dist, 'sw.js'), stamped);
console.log(`dist/ ready: ${files.length + SITE_ONLY.length} files, version ${version}`);
