/* Who the site will name as each season's player of the season.

   The history card used to show whoever had the most goals and assists.
   It shows the captain of that season's eleven now, which is a different
   reading and often a different man, so this runs the page's own
   elevenOf() over tabs fetched from the real sheet and prints both answers
   side by side. The stand-in sheet serves one season's data for every
   year, so the checks cannot tell these apart: only the real sheet can.

     node tools/pots.mjs            every season the sheet has
     node tools/pots.mjs 2026 2025  just those

   It needs the sheet to be reachable from here. */

import { createServer } from 'http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, extname } from 'path';
import { execFileSync } from 'child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PW = process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const PUB = '2PACX-1vRcuN1Z2cgPC9e4sx3j-8eR1wu0_SCIkJMXT8ysHhK2p3moGSD5tpYIuX6rZRgleylELTmRryB6pIsI';
const SEASONS = {
  2027: ['528457305', '1812145198', '160889214', '493895695'],
  2026: ['1388852135', '1786756482', '2032154872', '2091593950'],
  2025: ['524448624', '1951291892', '158409025', '222006103'],
  2024: ['1653159394', '594423722', '1748337977', '357683424'],
  2023: ['888824251', '1833206681', '267862956', '20642164'],
  2022: ['66499520', '1395917262', '934274190', '285537155'],
  2021: ['1513973413', '1005506799', '1401607330', '969172742'],
  2020: ['1895303171', '0', '176368166', '606585396'],
};

const want = process.argv.slice(2).filter(a => /^\d{4}$/.test(a));
const years = (want.length ? want : Object.keys(SEASONS)).map(Number)
  .filter(y => SEASONS[y]).sort((a, b) => b - a);

/* curl, because this workspace's proxy is what can reach the sheet and the
   browser cannot be made to go through it. */
const CACHE = '/tmp/sheets';
mkdirSync(CACHE, { recursive: true });
function tab(gid) {
  const f = join(CACHE, gid + '.csv');
  if (!existsSync(f)) {
    const url = `https://docs.google.com/spreadsheets/d/e/${PUB}/pub?gid=${gid}&single=true&output=csv`;
    try {
      const body = execFileSync('curl', ['-sL', '--max-time', '60', url],
        { maxBuffer: 64 * 1024 * 1024 });
      writeFileSync(f, body);
    } catch (e) { return ''; }
  }
  return readFileSync(f, 'utf8');
}

const TYPES = { '.html': 'text/html', '.txt': 'text/plain', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript' };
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
  s.listen(8141, () => r(s));
});

const br = await chromium.launch({ args: ['--no-sandbox'] });
const pg = await br.newPage();
/* the parser the page loads from a CDN nothing here can reach */
/* As in fake-sheet.mjs: PAPA_PATH for a machine without the sibling
   folder this was written beside. */
const PAPA = process.env.PAPA_PATH ||
  join(ROOT, '..', 'work', 'node_modules', 'papaparse', 'papaparse.min.js');
await pg.route('**/cdnjs.cloudflare.com/**', route => route.fulfill({
  status: 200, contentType: 'application/javascript',
  body: existsSync(PAPA) ? readFileSync(PAPA, 'utf8') : '' }));
await pg.route('**/fonts.googleapis.com/**', route =>
  route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await pg.route('**/docs.google.com/**', route =>
  route.fulfill({ status: 404, contentType: 'text/plain', body: '' }));
await pg.goto('http://127.0.0.1:8141/index.html', { waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => typeof elevenOf === 'function' && typeof classifyTab === 'function');

console.log('season  player of the season (the eleven\'s captain)   was (most goals and assists)');
for (const y of years) {
  const texts = SEASONS[y].map(tab).filter(Boolean);
  if (!texts.length) { console.log(`${y}    nothing came back from the sheet`); continue; }
  const r = await pg.evaluate(ts => {
    const data = { scorers: [], tournaments: [] };
    ts.forEach(text => {
      const kind = classifyTab(text);
      if (kind === 'scorers') data.scorers = parse26i(text);
      else if (kind === 'tournaments') data.tournaments = parse26tu(text);
    });
    const played = (data.tournaments || []).filter(t => !t.upcoming);
    const top = (data.scorers || [])[0];
    return {
      now: played.length ? elevenOf(played, data.scorers || []).potsLine : '',
      was: top ? (top.by ? `${top.player} (${top.by})` : top.player) : '',
      tourns: played.length, perf: (data.scorers || []).length,
    };
  }, texts);
  console.log(`${y}    ${(r.now || '-').padEnd(44)} ${r.was || '-'}` +
    `   [${r.tourns} tournaments, ${r.perf} performances]`);
}

await br.close();
srv.close();
