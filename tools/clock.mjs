/* The site makes decisions from the clock. Run it at several dates and
   read what it says; a tool, not a check.

     node tools/clock.mjs

   The site makes decisions from the clock: which tournaments are still to
   come, which months are yet to be played, what "this season" means. Run
   it at several dates and see what it says. */
/* Playwright lives in a different place on a GitHub runner, which is
   what PLAYWRIGHT_PATH is for. The checks have always asked for it;
   these did not, and the nightly job died on the first one of them. */
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ||
  '/opt/npm-tools/node_modules/playwright/index.mjs');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
const { serveFakeSheet } = await import('/home/claude/db/tools/fake-sheet.mjs');
const ROOT = '/home/claude/db';
const TYPES = {'.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.html':'text/html','.js':'text/javascript','.txt':'text/plain'};
const s = createServer((rq, rs) => {
  let p = rq.url.split('?')[0]; try { p = decodeURIComponent(p); } catch (e) {}
  if (p === '/') p = '/index.html';
  const f = join(ROOT, p); if (!existsSync(f)) { rs.writeHead(404); return rs.end(); }
  rs.writeHead(200, {'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream'});
  rs.end(readFileSync(f));
}).listen(8571);
const br = await chromium.launch({ args: ['--no-sandbox'] });
for (const when of ['2026-12-27', '2027-02-20', '2027-07-01', '2027-12-05', '2028-03-14']) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await serveFakeSheet(ctx);
  await ctx.addInitScript(`{
    const fixed = new Date('${when}T12:00:00Z').getTime();
    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...a) { if (!a.length) super(fixed); else super(...a); }
      static now() { return fixed; }
    }
    window.Date = FakeDate;
  }`);
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).split('\n')[0].slice(0, 70)));
  await pg.goto('http://127.0.0.1:8571/index.html#season');
  await pg.waitForTimeout(6000);
  const r = await pg.evaluate(() => {
    const strip = s => (s || '').replace(/\s+/g, ' ').trim();
    return {
      leader: (document.querySelector('#standings .nm') || {}).textContent,
      rows: document.querySelectorAll('#standings tr').length,
      upcoming: strip((document.getElementById('upcoming') || {}).textContent).slice(0, 48),
      board: strip((document.getElementById('sb-leader') || {}).textContent),
      race: strip((document.getElementById('race-chart') || {}).textContent).slice(0, 40),
    };
  });
  await pg.evaluate(() => { location.hash = '#season-2027'; });
  await pg.waitForTimeout(2500);
  const past = await pg.evaluate(() => ({
    italics: document.querySelectorAll('#sp-breakdown .bd-it').length,
    rows: document.querySelectorAll('#sp-breakdown tbody tr').length,
    cols: document.querySelectorAll('#sp-breakdown thead tr:first-child th').length,
    champ: ((document.getElementById('sp-champ')||{}).textContent||'').trim().slice(0,14),
  }));
  await ctx.close();
  console.log(when, JSON.stringify({ ...r, past }), errs.length ? 'ERR ' + errs[0] : '');
}
await br.close(); s.close();
