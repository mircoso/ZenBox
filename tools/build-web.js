// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// Builds the public web version in dist/: only the game files, not the Flutter project.
// Usage: node tools/build-web.js (Cloudflare Pages runs it at every push)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
// Needed on the site but not by the game when offline.
const SITE_ONLY = ['404.html', '_headers', 'robots.txt', 'LICENSE', 'sw.js', 'sitemap.xml',
  // Ownership checks for Google Search Console, Bing Webmaster Tools and IndexNow: public by design, do not remove.
  'google0a542a5f73da1614.html', 'BingSiteAuth.xml', '7e4377b2e72dbd528cda31521c67b380.txt'];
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

// Ads are on when js/ads.js has an ad slot: only then Google's scripts are allowed and the privacy texts change.
const adSlot = fs.readFileSync(path.join(root, 'js/ads.js'), 'utf8').match(/const AD_SLOT = '(\d*)';/);
if (!adSlot) { console.error('AD_SLOT not found in js/ads.js (digits only)'); process.exit(1); }
const adsOn = adSlot[1] !== '';
// AdSense does not support a list of allowed hosts, and a static site cannot use nonces: any https source must be allowed.
const ADS_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https:; font-src 'self' data: https:; connect-src 'self' https:; frame-src https:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function transform(f, text) {
  if (f.endsWith('.html')) {
    return adsOn
      ? text.replace(/[ \t]*<!--ads:off-->[\s\S]*?<!--\/ads:off-->\r?\n/g, '').replace(/[ \t]*<!--ads:on\r?\n([\s\S]*?)[ \t]*\/ads:on-->\r?\n/g, '$1')
      : text.replace(/[ \t]*<!--ads:on[\s\S]*?\/ads:on-->\r?\n/g, '').replace(/[ \t]*<!--\/?ads:off-->\r?\n/g, '');
  }
  if (f === '_headers' && adsOn) return text.replace(/Content-Security-Policy: .*/, () => 'Content-Security-Policy: ' + ADS_CSP);
  if (f === 'sw.js') return text.replace("const VERSION = 'dev';", `const VERSION = '${version}';`);
  return null; // copied as is
}

const hash = crypto.createHash('sha256');
for (const f of [...files, 'sw.js']) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const version = hash.digest('hex').slice(0, 12);

fs.rmSync(dist, { recursive: true, force: true });
for (const f of [...files, ...SITE_ONLY]) {
  fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
  const data = fs.readFileSync(path.join(root, f));
  const text = transform(f, data.toString('utf8'));
  fs.writeFileSync(path.join(dist, f), text === null ? data : text);
}
if (!fs.readFileSync(path.join(dist, 'sw.js'), 'utf8').includes(version)) { console.error('VERSION not found in sw.js'); process.exit(1); }
console.log(`dist/ ready: ${files.length + SITE_ONLY.length} files, version ${version}, ads ${adsOn ? 'on' : 'off'}`);
