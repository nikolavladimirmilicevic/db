/* A one-off audit, not a check: which of the selectors in the page's own
   stylesheet never match anything, in any state the site can be put into.
   It drives every page, every tab, every plan, the menu, the submenu and
   the lightbox, and asks after each one which selectors matched. What it
   prints is a list to read and judge, not a list to delete: a selector
   can be there for a state this cannot reach (a printer, a phone held
   sideways, a browser that does not do something). */
/* Playwright lives in a different place on a GitHub runner, which is
   what PLAYWRIGHT_PATH is for. The checks have always asked for it;
   these did not, and the nightly job died on the first one of them. */
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ||
  '/opt/npm-tools/node_modules/playwright/index.mjs');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { serveFakeSheet } from './fake-sheet.mjs';

const ROOT = '/home/claude/db';
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.html': 'text/html',
  '.js': 'text/javascript', '.txt': 'text/plain' };

const srv = createServer((rq, rs) => {
  let p = rq.url.split('?')[0];
  try { p = decodeURIComponent(p); } catch (e) {}
  if (p === '/') p = '/index.html';
  const f = join(ROOT, p);
  if (!existsSync(f)) { rs.writeHead(404); return rs.end(); }
  rs.writeHead(200, { 'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream' });
  rs.end(readFileSync(f));
}).listen(8301);

const br = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
await serveFakeSheet(ctx);
const pg = await ctx.newPage();
await pg.goto('http://127.0.0.1:8301/index.html');
await pg.waitForTimeout(6000);

/* Every selector in the page's own stylesheet, with what cannot be asked of
   querySelector taken off the end: a pseudo-element, and the pseudo-classes
   that describe a state rather than a place in the tree. */
const STRIP = /::?(before|after|first-line|first-letter|selection|placeholder|backdrop|marker|hover|active|focus|focus-visible|focus-within|visited|target|disabled|checked|-webkit-[a-z-]+|-moz-[a-z-]+)\b(\([^)]*\))?/g;

const collect = async () => pg.evaluate((stripSrc) => {
  const STRIP = new RegExp(stripSrc.slice(1, stripSrc.lastIndexOf('/')), 'g');
  const hit = [];
  /* A style rule carries an empty cssRules of its own now that nesting
     exists, so asking "has children?" before "has a selector?" sent every
     single rule down the wrapper branch and the audit found nothing at all
     while reporting a clean sheet. The selector is asked about first. */
  const walk = (rules, media) => {
    for (const r of rules) {
      if (!r.selectorText) {
        if (r.cssRules) {
          const cond = r.conditionText || (r.media && r.media.mediaText) || '';
          walk(r.cssRules, cond ? (media ? media + ' and ' : '') + cond : media);
        }
        continue;
      }
      for (const one of r.selectorText.split(',')) {
        const sel = one.trim();
        const probe = sel.replace(STRIP, '').trim();
        let matched = false;
        if (probe) { try { matched = !!document.querySelector(probe); } catch (e) { matched = true; } }
        else matched = true;
        hit.push([sel, media || '', matched]);
      }
    }
  };
  for (const sh of document.styleSheets) {
    try { walk(sh.cssRules, ''); } catch (e) {}
  }
  return hit;
}, String(STRIP));

const everMatched = new Map();   // selector -> matched anywhere
const mediaOf = new Map();
const note = rows => rows.forEach(([sel, media, m]) => {
  if (!everMatched.has(sel)) { everMatched.set(sel, false); mediaOf.set(sel, media); }
  if (m) everMatched.set(sel, true);
});

const states = [
  ['home', async () => { await pg.evaluate(() => { location.hash = ''; }); }],
  ['season', async () => { await pg.evaluate(() => { location.hash = '#season'; }); }],
  ['tournaments', async () => { await pg.evaluate(() => { location.hash = '#tournaments'; }); }],
  ['bestxi', async () => { await pg.evaluate(() => { location.hash = '#bestxi'; }); }],
  ['squad', async () => { await pg.evaluate(() => { location.hash = '#squad'; }); }],
  ['h2h', async () => { await pg.evaluate(() => { location.hash = '#h2h'; }); }],
  ['history', async () => { await pg.evaluate(() => { location.hash = '#history'; }); }],
  ['alltime', async () => { await pg.evaluate(() => { location.hash = '#alltime'; }); }],
  ['gallery', async () => { await pg.evaluate(() => { location.hash = '#gallery'; }); }],
  ['player', async () => { await pg.evaluate(() => { location.hash = '#player-Mili'; }); }],
  ['season-2022', async () => { await pg.evaluate(() => { location.hash = '#season-2022'; }); }],
  ['season-2019', async () => { await pg.evaluate(() => { location.hash = '#season-2019'; }); }],
  ['draw', async () => { await pg.evaluate(() => { location.hash = '#draw'; }); }],
  ['tactics', async () => { await pg.evaluate(() => { location.hash = '#tactics'; }); }],
];

for (const [name, go] of states) {
  await go();
  await pg.waitForTimeout(1600);
  note(await collect());
  process.stdout.write(name + ' ');
}
process.stdout.write('\n');

/* the states inside those pages */
await pg.evaluate(() => { location.hash = '#draw'; });
await pg.waitForTimeout(1200);
for (const panel of ['order', 'pairs', 'tourn', 'groups']) {
  await pg.evaluate(p => {
    const b = document.querySelector(`.draw-tab[data-panel="${p}"]`);
    if (b) b.click();
  }, panel);
  await pg.waitForTimeout(900);
  note(await collect());
}
/* every draw actually drawn */
for (const id of ['draw-run', 'pairs-run', 'tourn-run', 'groups-run']) {
  await pg.evaluate(i => { const b = document.getElementById(i); if (b) b.click(); }, id);
  await pg.waitForTimeout(1500);
  note(await collect());
}
process.stdout.write('draw panels ');

await pg.evaluate(() => { location.hash = '#tactics'; });
await pg.waitForTimeout(1500);
const plans = await pg.evaluate(() => document.querySelectorAll('.plan-pick, .plan-card').length);
for (let i = 0; i < Math.min(plans, 8); i++) {
  await pg.evaluate(n => {
    const b = document.querySelectorAll('.plan-pick, .plan-card')[n];
    if (b) b.click();
  }, i);
  await pg.waitForTimeout(700);
  note(await collect());
}
process.stdout.write('plans:' + plans + ' ');

/* the menu, a submenu, and the lightbox */
await pg.setViewportSize({ width: 390, height: 844 });
await pg.waitForTimeout(600);
await pg.evaluate(() => {
  const b = document.querySelector('.menu-btn, .burger, [aria-label*="enu"]');
  if (b) b.click();
});
await pg.waitForTimeout(700);
note(await collect());
await pg.evaluate(() => {
  const c = document.querySelector('.nav-item .sub-toggle, .nav-item button');
  if (c) c.click();
});
await pg.waitForTimeout(700);
note(await collect());
process.stdout.write('menu ');

await pg.setViewportSize({ width: 1280, height: 900 });
await pg.evaluate(() => { location.hash = '#gallery'; });
await pg.waitForTimeout(2500);
await pg.evaluate(() => { const t = document.querySelector('.gallery-item'); if (t) t.click(); });
await pg.waitForTimeout(1200);
note(await collect());
process.stdout.write('lightbox ');

/* the failure states: no sheet at all */
const dead = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const dpg = await dead.newPage();
await dead.route('**/docs.google.com/**', r => r.abort());
await dead.route('**/cdnjs.cloudflare.com/**', r => r.abort());
await dead.route('**/fonts.*/**', r => r.abort());
await dpg.goto('http://127.0.0.1:8301/index.html');
await dpg.waitForTimeout(5000);
for (const h of ['#season', '#tournaments', '#bestxi', '#h2h', '#player-Mili', '#season-2024']) {
  await dpg.evaluate(x => { location.hash = x; }, h);
  await dpg.waitForTimeout(900);
  const rows = await dpg.evaluate((stripSrc) => {
    const STRIP = new RegExp(stripSrc.slice(1, stripSrc.lastIndexOf('/')), 'g');
    const hit = [];
    const walk = (rules, media) => {
      for (const r of rules) {
        if (!r.selectorText) {
          if (r.cssRules) {
            const cond = r.conditionText || (r.media && r.media.mediaText) || '';
            walk(r.cssRules, cond ? (media ? media + ' and ' : '') + cond : media);
          }
          continue;
        }
        for (const one of r.selectorText.split(',')) {
          const sel = one.trim();
          const probe = sel.replace(STRIP, '').trim();
          let matched = false;
          if (probe) { try { matched = !!document.querySelector(probe); } catch (e) { matched = true; } }
          else matched = true;
          hit.push([sel, media || '', matched]);
        }
      }
    };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules, ''); } catch (e) {} }
    return hit;
  }, String(STRIP));
  note(rows);
}
process.stdout.write('offline\n\n');

const never = [...everMatched.entries()].filter(([, m]) => !m).map(([s]) => s);
console.log(everMatched.size + ' selectors, ' + never.length + ' never matched anything\n');
for (const s of never) console.log('  ' + s + (mediaOf.get(s) ? '      @ ' + mediaOf.get(s) : ''));

await br.close();
srv.close();
