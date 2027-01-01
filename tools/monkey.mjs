/* Click through the site the way somebody actually would, in a long
   sequence, and watch for anything thrown and for a page that stops
   making sense. A hunt, not a check: the check suite runs a short
   version of this, and this is the one to run for hundreds of clicks
   when something feels wrong.

     node tools/monkey.mjs 390 200
     node tools/monkey.mjs 1280 200

   The seed is fixed, so the same run twice gives the same clicks. */
/* Playwright lives in a different place on a GitHub runner, which is
   what PLAYWRIGHT_PATH is for. The checks have always asked for it;
   these did not, and the nightly job died on the first one of them. */
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ||
  '/opt/npm-tools/node_modules/playwright/index.mjs');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
const { serveFakeSheet } = await import('/home/claude/db/tools/fake-sheet.mjs');
const MISSED = [];
const ROOT = '/home/claude/db';
const TYPES = {'.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.html':'text/html','.js':'text/javascript','.txt':'text/plain'};
const s = createServer((rq, rs) => {
  let p = rq.url.split('?')[0]; try { p = decodeURIComponent(p); } catch (e) {}
  if (!existsSync(join(ROOT, p === '/' ? '/index.html' : p))) MISSED.push(p);
  if (p === '/') p = '/index.html';
  const f = join(ROOT, p); if (!existsSync(f)) { rs.writeHead(404); return rs.end(); }
  rs.writeHead(200, {'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream'});
  rs.end(readFileSync(f));
}).listen(8561);
const br = await chromium.launch({ args: ['--no-sandbox'] });
const W = Number(process.argv[2] || 390);
const ctx = await br.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 500, serviceWorkers: 'block' });
await serveFakeSheet(ctx);
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', e => errs.push('THROW ' + String(e).split('\n')[0].slice(0, 90)));
pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 80)); });
await pg.goto('http://127.0.0.1:8561/index.html');
await pg.waitForTimeout(6000);

let rng = 20260101;
const rand = n => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng % n; };
const clickable = () => pg.evaluate(() => [...document.querySelectorAll(
  '.page:not([hidden]) a[href], .page:not([hidden]) button, .top a, .top button')]
  .filter(e => { const r = e.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && !e.disabled; })
  .map((e, i) => i).length);

const steps = Number(process.argv[3] || 120);
let clicks = 0, bad = [];
for (let k = 0; k < steps; k++) {
  const n = await clickable();
  if (!n) { await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(400); continue; }
  const idx = rand(n);
  const what = await pg.evaluate(i => {
    const all = [...document.querySelectorAll(
      '.page:not([hidden]) a[href], .page:not([hidden]) button, .top a, .top button')]
      .filter(e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && !e.disabled; });
    const e = all[i]; if (!e) return null;
    const label = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24);
    /* The race chart's own links are SVG anchors, and an SVG element has
       no click() to call: they take a dispatched event instead. */
    if (typeof e.click === 'function') e.click();
    else e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return label || e.tagName;
  }, idx);
  clicks++;
  await pg.waitForTimeout(260);
  /* after every click the page must still have exactly one page showing,
     with something in it */
  const state = await pg.evaluate(() => {
    const shown = [...document.querySelectorAll('.page')].filter(e => !e.hidden);
    const txt = shown[0] ? (shown[0].textContent || '').trim().length : 0;
    return { showing: shown.length, id: shown[0] ? shown[0].id : '(none)', len: txt,
             hash: location.hash };
  });
  if (state.showing !== 1 || state.len < 40)
    bad.push('after "' + what + '" -> ' + JSON.stringify(state));
  if (bad.length > 4) break;
}
console.log(W + 'px: ' + clicks + ' clicks');
console.log('thrown:', errs.length ? [...new Set(errs)].slice(0, 5).join(' | ') : 'nothing');
console.log('asked for and not there:', MISSED.length ? [...new Set(MISSED)].slice(0,6).join(', ') : 'nothing');
console.log('broken states:', bad.length ? bad.slice(0, 4).join('\n  ') : 'none');
await br.close(); s.close();
