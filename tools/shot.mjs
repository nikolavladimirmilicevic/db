/* A picture of the page, for looking at what the checks cannot see.

     node tools/shot.mjs home            the front page, full height
     node tools/shot.mjs season 390      the current season on a phone
     node tools/shot.mjs player          somebody's own page

   Writes /tmp/shot-<what>.png and says where. The real badge index and the
   real face shards are served, and the photo host is stood in for, so what
   comes out is what a visitor sees. */

import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, extname } from 'path';
import { serveFakeSheet } from './fake-sheet.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PW = process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const TYPES = { '.html': 'text/html', '.txt': 'text/plain', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.js': 'text/javascript', '.css': 'text/css', '.ico': 'image/x-icon' };

/* A real photograph rather than one pixel: the point of these pictures is
   to see whether a face sits where it should, and a 1x1 image scaled into
   a 44px circle tells you nothing about that. */
const FACE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAXklEQVR4nO3PMQ0AIBDAwAeBf8t8Y' +
  'IAESO6U9Ox2z6Jmdbuf3wNfMyDNgDQD0gxIMyDNgDQD0gxIMyDNgDQD0gxIMyDNgDQD0gxIMyDN' +
  'gDQD0gxIMyDNgDQD0i6bAwQ0z6ZQ2wAAAABJRU5ErkJggg==', 'base64');

const WHAT = {
  home:    { go: () => { location.hash = ''; if (typeof routeSeason === 'function') routeSeason(); } },
  season:  { go: () => showPage('p-season') },
  tourns:  { go: () => showPage('p-tournaments') },
  bestxi:  { go: () => showPage('p-bestxi') },
  squad:   { go: () => showPage('p-squad') },
  alltime: { go: () => showPage('p-alltime') },
  history: { go: () => showPage('p-history') },
  player:  { go: () => showPlayer('Mili') },
  year:    { go: () => showSeason(2026) },
};

const what = process.argv[2] || 'home';
const width = parseInt(process.argv[3], 10) || 1180;
if (!WHAT[what]) { console.log('one of: ' + Object.keys(WHAT).join(', ')); process.exit(1); }

const srv = await new Promise(r => {
  const s = createServer((rq, rs) => {
    let p = rq.url.split('?')[0];
    try { p = decodeURIComponent(p); } catch (e) { /* as it came */ }
    if (/^\/face\//.test(p)) {
      rs.writeHead(200, { 'content-type': 'image/png' });
      return rs.end(FACE_PNG);
    }
    if (p === '/') p = '/index.html';
    const f = join(ROOT, p);
    if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream',
      'cache-control': 'no-store' });
    rs.end(readFileSync(f));
  });
  s.listen(8131, () => r(s));
});

/* The sheet is answered from the same stand-in the checks use. Chromium
   will not go through this workspace's proxy, and a picture of a page
   saying "not loaded" shows nothing about where a photograph sits. */
const br = await chromium.launch({ args: ['--no-sandbox'] });
const pg = await br.newPage({ viewport: { width, height: 1000 }, ignoreHTTPSErrors: true,
  serviceWorkers: 'block', deviceScaleFactor: 1 });
pg.on('pageerror', e => console.log('page error: ' + e.message));
await serveFakeSheet(pg);
await pg.goto('http://127.0.0.1:8131/index.html', { waitUntil: 'domcontentloaded' });
await pg.waitForTimeout(5000);
await pg.evaluate(WHAT[what].go);
await pg.waitForTimeout(5000);
const out = `/tmp/shot-${what}-${width}.png`;
await pg.screenshot({ path: out, fullPage: true });
console.log(out);
await br.close();
srv.close();
