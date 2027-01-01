// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// Builds the public web version in dist/: only the game files, not the Flutter project.
// Usage: node tools/build-web.js (Cloudflare Pages runs it at every push)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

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
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

// English page and manifest: /en/, made from the Italian ones with the dictionary in js/i18n.js.
const Zen = {};
vm.runInNewContext(read('js/i18n.js'), { Zen, navigator: {}, location: { protocol: 'http:' }, document: { documentElement: { lang: 'en' }, querySelectorAll: () => [] } });
const html = read('index.html');
const used = [
  ...files.filter((f) => f.endsWith('.js')).flatMap((f) => [...read(f).matchAll(/Zen\.t\('([^']+)'/g)].map((m) => m[1])),
  ...[...html.matchAll(/ data-t>([^<]+)</g), ...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1])
];
const untranslated = [...new Set(used)].filter((t) => !Zen.dict[t]);
const unused = Object.keys(Zen.dict).filter((t) => !used.includes(t));
if (untranslated.length || unused.length) {
  console.error('js/i18n.js is out of date.', { untranslated, unused });
  process.exit(1);
}
function replaceAll(text, pairs) {
  for (const [from, to] of pairs) {
    if (!text.includes(from)) { console.error('Not found while writing /en/:', from); process.exit(1); }
    text = text.split(from).join(to);
  }
  return text;
}
const DESCRIPTION = 'Free and open source stress relief game: bubble wrap, zen garden, musical drops, test tubes, mandala, soap cutting, koi pond, tower, guided breathing and things to smash. Works offline too.';
const generated = {
  'en/index.html': replaceAll(html
    .replace(/ data-t>([^<]+)</g, (m, t) => ` data-t>${Zen.dict[t]}<`)
    .replace(/aria-label="([^"]+)"/g, (m, t) => `aria-label="${Zen.dict[t]}"`)
    .replace(/(name="description" content=")[^"]+/, (m, a) => a + DESCRIPTION)
    .replace(/("description":")[^"]+/, (m, a) => a + DESCRIPTION)
    .replace(/(href|src)="(css|js|icons|icon\.svg)/g, '$1="../$2'), [
    ['<html lang="it">', '<html lang="en">'],
    ['ZenBox - gioco anti-stress gratuito', 'ZenBox - free stress relief game'],
    ['Dieci modi per staccare la spina. Gratis, open source e anche offline.', 'Ten ways to unwind. Free, open source, and offline too.'],
    ['rel="canonical" href="https://zenbox.mircoso.com/"', 'rel="canonical" href="https://zenbox.mircoso.com/en/"'],
    ['property="og:url" content="https://zenbox.mircoso.com/"', 'property="og:url" content="https://zenbox.mircoso.com/en/"'],
    ['"url":"https://zenbox.mircoso.com/"', '"url":"https://zenbox.mircoso.com/en/"'],
    ['"inLanguage":"it"', '"inLanguage":"en"'],
    ['href="privacy/"', 'href="../privacy/#en"'],
    ['<b lang="it">Italiano</b> · <a href="en/" lang="en" hreflang="en">English</a>', '<a href="../" lang="it" hreflang="it">Italiano</a> · <b lang="en">English</b>']
  ]),
  'en/manifest.webmanifest': JSON.stringify((() => {
    const m = JSON.parse(read('manifest.webmanifest'));
    return { ...m, id: '/en/', description: DESCRIPTION, lang: 'en', scope: '../', icons: m.icons.map((i) => ({ ...i, src: '../' + i.src })) };
  })(), null, 2) + '\n'
};
const offline = [...files, ...Object.keys(generated)];

// The offline list in sw.js must match the published files exactly.
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)]
  .map((m) => m[1] === './' ? 'index.html' : m[1].endsWith('/') ? m[1] + 'index.html' : m[1]);
const missing = offline.filter((f) => !listed.includes(f));
const stale = listed.filter((f) => !offline.includes(f));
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

// Visit counter, on the site only: index.html in the repo is also the page inside the store apps, which have no statistics.
// Its two hosts are allowed in _headers.
const COUNTER = `<script data-goatcounter="https://zenbox.goatcounter.com/count"
        async src="//gc.zgo.at/count.js"></script>`;

function transform(f, text) {
  if (f.endsWith('.html')) {
    // Cloudflare and browsers keep .js and .css for hours: a new address for each version avoids mixing old and new files.
    text = text.replace('<span id="version">dev<', `<span id="version">${appVersion} (${version.slice(0, 7)})<`);
    text = text.replace(/((?:src|href)="[./]*(?:css|js)\/[^"?]+\.(?:css|js))"/g, `$1?v=${version}"`);
    text = text.replace('</body>', `  ${COUNTER}\n</body>`);
    return adsOn
      ? text.replace(/[ \t]*<!--ads:off-->[\s\S]*?<!--\/ads:off-->\r?\n/g, '').replace(/[ \t]*<!--ads:on\r?\n([\s\S]*?)[ \t]*\/ads:on-->\r?\n/g, '$1')
      : text.replace(/[ \t]*<!--ads:on[\s\S]*?\/ads:on-->\r?\n/g, '').replace(/[ \t]*<!--\/?ads:off-->\r?\n/g, '');
  }
  if (f === '_headers' && adsOn) return text.replace(/Content-Security-Policy: .*/, () => 'Content-Security-Policy: ' + ADS_CSP);
  if (f === 'sw.js') return text.replace("const VERSION = 'dev';", `const VERSION = '${version}';`);
  return null; // copied as is
}

const hash = crypto.createHash('sha256');
for (const f of [...files, 'sw.js', 'tools/build-web.js']) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const version = hash.digest('hex').slice(0, 12);

const appVersion = read('pubspec.yaml').match(/^version: *([\d.]+)/m)[1];

fs.rmSync(dist, { recursive: true, force: true });
for (const f of [...files, ...SITE_ONLY]) {
  fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
  const data = fs.readFileSync(path.join(root, f));
  const text = transform(f, data.toString('utf8'));
  fs.writeFileSync(path.join(dist, f), text === null ? data : text);
}
for (const [f, text] of Object.entries(generated)) {
  fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
  fs.writeFileSync(path.join(dist, f), transform(f, text) ?? text);
}
if (!fs.readFileSync(path.join(dist, 'sw.js'), 'utf8').includes(version)) { console.error('VERSION not found in sw.js'); process.exit(1); }
for (const f of offline.filter((f) => f.endsWith('.html'))) {
  if (!fs.readFileSync(path.join(dist, f), 'utf8').includes(COUNTER)) { console.error('Visit counter missing in', f); process.exit(1); }
}
console.log(`dist/ ready: ${offline.length + SITE_ONLY.length} files, version ${version}, ads ${adsOn ? 'on' : 'off'}`);
