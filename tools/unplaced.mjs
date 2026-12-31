/* Which names the site cannot put a picture to.

   tools/unplaced.py reads every tab of the sheet and writes
   tools/sheet_names.json. This opens the real page, with the real crest
   index and the real face shards, and asks the page's own crestSrc() and
   faceId() about every one of those names. Nothing is guessed: what comes
   out is exactly what a visitor would see a hole for.

     node tools/unplaced.mjs

   Writes tools/unplaced_men.txt (one "name|club" a line) and
   tools/unplaced_clubs.txt, which tools/faces_fetch.py then looks up. */

import { createServer } from 'http';
import { readFileSync, existsSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PW = process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const TYPES = { '.html': 'text/html', '.txt': 'text/plain', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.js': 'text/javascript', '.css': 'text/css' };

function serve(port) {
  const s = createServer((rq, rs) => {
    let p = rq.url.split('?')[0];
    try { p = decodeURIComponent(p); } catch (e) { /* as it came */ }
    if (/^\/face\//.test(p)) { rs.writeHead(200, { 'content-type': 'image/png' }); return rs.end(); }
    if (p === '/') p = '/index.html';
    const f = join(ROOT, p);
    if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, { 'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream',
      'cache-control': 'no-store' });
    rs.end(readFileSync(f));
  });
  return new Promise(r => s.listen(port, () => r(s)));
}

const names = JSON.parse(readFileSync(join(HERE, 'sheet_names.json'), 'utf8'));
console.log(`asking the site about ${names.men.length} men and ${names.clubs.length} clubs`);

const srv = await serve(8129);
const br = await chromium.launch({ args: ['--no-sandbox'] });
const pg = await br.newPage();
await pg.addInitScript(() => { window.FACE_HOST_OVERRIDE = '/face/'; });
await pg.goto('http://127.0.0.1:8129/index.html', { waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => typeof crestSrc === 'function' && typeof faceId === 'function');

/* Which badge each club actually resolves to, so the ones nothing on the
   site asks for can be dropped from the repository. */
const clubSeen = await pg.evaluate(async (clubs) => {
  await clubCrestLoad();
  const used = {}, pairs = {}, lost = [];
  clubs.forEach(c => {
    const src = crestSrc(c);
    if (src) {
      const id = src.replace(/^crests\/|\.webp$/g, '');
      used[id] = 1;
      /* the name as the sheet writes it, folded the way the page folds it */
      pairs[clubKey(c)] = id;
    } else lost.push(c);
  });
  return { used: Object.keys(used), pairs, lost };
}, names.clubs);
const lostClubs = clubSeen.lost;

/* faceId fetches a shard a letter-pair at a time, so this runs in batches
   rather than 1,889 at once. */
const lostMen = [];
const facesUsed = new Set();
for (let i = 0; i < names.men.length; i += 120) {
  const slice = names.men.slice(i, i + 120);
  const got = await pg.evaluate(async (pairs) => {
    const out = [], used = {};
    for (const [name, club, year] of pairs) {
      const id = await faceId(name, club);
      if (!id) out.push(name + '|' + club + '|' + year);
      else used[id] = 1;
    }
    return { out, used: Object.keys(used) };
  }, slice);
  lostMen.push(...got.out);
  got.used.forEach(id => facesUsed.add(id));
  process.stdout.write(`\r  ${Math.min(i + 120, names.men.length)}/${names.men.length}`);
}
process.stdout.write('\n');

await br.close(); srv.close();

writeFileSync(join(HERE, 'used.json'), JSON.stringify(
  { crests: clubSeen.used.sort(), faces: [...facesUsed].sort(),
    clubs: clubSeen.pairs }));
writeFileSync(join(HERE, 'unplaced_men.txt'), lostMen.join('\n') + '\n');
writeFileSync(join(HERE, 'unplaced_clubs.txt'), lostClubs.join('\n') + '\n');

console.log(`\n${lostMen.length} men with no photo, ${lostClubs.length} clubs with no badge`);
console.log(lostMen.slice(0, 25).map(s => '   ' + s).join('\n'));
if (lostClubs.length) console.log(lostClubs.map(s => '   ' + s).join('\n'));
console.log('\nwritten to tools/unplaced_men.txt and tools/unplaced_clubs.txt');
