/* Every man the sheet names for his country, and the face the site gives him.

   A wrong face is the one fault nothing catches: the picture is there, the
   page is happy, and only a person who knows the player can see that the
   Alexis Sánchez on the screen is an Argentine of the same name rather than
   the Chilean. Where the sheet names a country, though, the man's
   nationality is a fact, and the API knows it.

   So this resolves every such row through the page's own faceId() and
   writes tools/nationality.json: the name, the country the sheet gave, and
   the id the site resolved to. tools/nationality.py then asks the API what
   nationality each of those ids has and reports the ones that disagree.

     node tools/nationality.mjs && python3 -I tools/nationality.py
*/

import { createServer } from 'http';
import { readFileSync, existsSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, extname } from 'path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PW = process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const TYPES = { '.html': 'text/html', '.txt': 'text/plain', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript' };

const names = JSON.parse(readFileSync(join(HERE, 'sheet_names.json'), 'utf8'));
const nations = new Set(
  (existsSync(join(ROOT, 'crests', 'nations.txt'))
    ? readFileSync(join(ROOT, 'crests', 'nations.txt'), 'utf8') : '')
    .trim().split(';').filter(r => r.includes('|')).map(r => r.split('|')[0]));

const srv = await new Promise(r => {
  const s = createServer((rq, rs) => {
    let p = rq.url.split('?')[0];
    try { p = decodeURIComponent(p); } catch (e) { /* as it came */ }
    if (p === '/') p = '/index.html';
    const f = join(ROOT, p);
    if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    rs.end(readFileSync(f));
  });
  s.listen(8147, () => r(s));
});

const br = await chromium.launch({ args: ['--no-sandbox'] });
const pg = await br.newPage();
await pg.goto('http://127.0.0.1:8147/index.html', { waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => typeof faceId === 'function' && typeof clubKey === 'function');

const rows = names.men.filter(m => nations.has(
  String(m[1] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()));
console.log(`${rows.length} of the sheet's ${names.men.length} men are named for a country`);

const out = [];
for (let i = 0; i < rows.length; i += 100) {
  const got = await pg.evaluate(async slice => {
    const r = [];
    for (const [name, country] of slice) {
      const id = await faceId(name, country);
      if (id) r.push([name, country, id]);
    }
    return r;
  }, rows.slice(i, i + 100));
  out.push(...got);
  process.stdout.write(`\r  ${Math.min(i + 100, rows.length)}/${rows.length}`);
}
process.stdout.write('\n');

await br.close();
srv.close();
writeFileSync(join(HERE, 'nationality.json'), JSON.stringify(out));
console.log(`${out.length} of them have a face; written to tools/nationality.json`);
console.log('now: python3 -I tools/nationality.py');
