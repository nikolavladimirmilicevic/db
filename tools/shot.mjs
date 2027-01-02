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
  season:  { go: () => showSeason(CURRENT_YEAR) },
  squad:   { go: () => showPage('p-squad') },
  alltime: { go: () => showPage('p-alltime') },
  h2h:     { go: () => showPage('p-h2h') },
  gallery: { go: () => showPage('p-gallery') },
  tactics: { go: () => { location.hash = '#tactics'; } },
  old:     { go: () => showSeason(2019) },
  history: { go: () => showPage('p-history') },
  player:  { go: () => showPlayer('Mili') },
  year:    { go: () => showSeason(2026) },
  find:    { go: () => { showPage("p-alltime"); setTimeout(() => { const i = document.getElementById("fd-in"); findShow("c:" + clubOne("AC Milan")); i.value = "mar"; findType(); }, 4500); } },
  draws:   { go: () => showDraws() },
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
/* SHEET_DIR=folder of <gid>.csv photographs the page with the league's real
   sheet in it. The stand-in is tidier than the truth: it had a four-column
   ad hoc table where the real one has five, and English names where the
   real ones are sometimes Serbian. FACES=1 fetches the real photographs. */
if (process.env.SHEET_DIR) await pg.route('**/docs.google.com/**', r => {
  const f = join(process.env.SHEET_DIR, (r.request().url().match(/[?&]gid=(\d+)/) || [])[1] + '.csv');
  return existsSync(f) ? r.fulfill({ status: 200, contentType: 'text/csv', body: readFileSync(f, 'utf8') })
                       : r.fulfill({ status: 404, body: 'no' });
});
if (process.env.FACES) await pg.route('**/media.api-sports.io/**', async r => {
  try { const a = await fetch(r.request().url());
        return r.fulfill({ status: a.status, contentType: 'image/png', body: Buffer.from(await a.arrayBuffer()) }); }
  catch (e) { return r.abort(); }
});
await pg.goto('http://127.0.0.1:8131/index.html', { waitUntil: 'domcontentloaded' });
await pg.waitForTimeout(5000);
await pg.evaluate(WHAT[what].go);
await pg.waitForTimeout(5000);
const out = `/tmp/shot-${what}-${width}.png`;
/* A third argument names one element to photograph, for looking closely at
   a block that sits a long way down a tall page. */
const only = process.argv[4];
if (only) {
  /* Scrolled to and photographed through the window rather than captured
     as an element: a tall block times out on its own screenshot, and what
     is wanted here is how it looks on screen anyway. */
  const there = await pg.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -80);
    return true;
  }, only);
  if (!there) { console.log('nothing matches ' + only); await br.close(); srv.close(); process.exit(1); }
  await pg.waitForTimeout(900);
  /* Again: the page goes on filling itself in after the first scroll, and
     what was at the top of the window is a long way down it by then. */
  await pg.evaluate(sel => {
    const el = document.querySelector(sel);
    el.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -80);
  }, only);
  await pg.waitForTimeout(500);
  /* Say where it ended up: a block inside something that scrolls on its own
     does not come to the top of the window, and the picture then shows
     whatever did. */
  console.log('scrolled to ' + only + ', now at y=' + await pg.evaluate(
    sel => Math.round(document.querySelector(sel).getBoundingClientRect().top), only));
  await pg.screenshot({ path: out });
} else {
  await pg.screenshot({ path: out, fullPage: true });
}
console.log(out);
await br.close();
srv.close();
