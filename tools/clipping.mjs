/* A sweep for the thing I kept finding by eye: text cut off, a box wider
   than the page, a bordered card with a visible void in it. Walks every
   page at four widths and reports what it finds, so the next one of these
   turns up without somebody squinting at a screenshot.

   Run: node tools/clipping.mjs            (every page, four widths)
        node tools/clipping.mjs 390        (one width)                    */

import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
/* Playwright lives in a different place on a GitHub runner, which is
   what PLAYWRIGHT_PATH is for. The checks have always asked for it;
   these did not, and the nightly job died on the first one of them. */
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ||
  '/opt/npm-tools/node_modules/playwright/index.mjs');
import { serveFakeSheet } from './fake-sheet.mjs';

const ROOT = '/home/claude/db';
const PORT = 8891;
const WHERE = ['', '#season', '#tournaments', '#squad', '#bestxi', '#alltime',
  '#h2h', '#history', '#gallery', '#draw', '#tactics', '#player-Mili', '#season-2024'];
const WIDTHS = process.argv[2] ? [Number(process.argv[2])] : [390, 760, 1100, 1440];

const server = createServer((rq, rs) => {
  let p = rq.url.split('?')[0];
  try { p = decodeURIComponent(p); } catch (e) { /* leave it */ }
  if (p === '/') p = '/index.html';
  const f = join(ROOT, p);
  if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
  const ct = /\.webp$/.test(f) ? 'image/webp'
    : /\.jpe?g$/.test(f) ? 'image/jpeg'
    : /\.png$/.test(f) ? 'image/png'
    : /\.html$/.test(f) ? 'text/html; charset=utf-8'
    : /\.js$/.test(f) ? 'text/javascript'
    : 'text/plain; charset=utf-8';
  rs.writeHead(200, { 'content-type': ct });
  rs.end(readFileSync(f));
});

/* Runs inside the page. Three questions of everything on the shown page:
   is its text cut off, does it stick out past the document, and is it a
   bordered box with a strip of nothing at the bottom. */
export const SWEEP = () => {
  const shown = [...document.querySelectorAll('.page')]
    .find(p => p.style.display !== 'none' && !p.hidden);
  if (!shown) return { cut: [], wide: [], spill: [], void: [], seen: 0 };
  const where = el => {
    const bits = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      bits.unshift(n.id ? '#' + n.id
        : (n.className && typeof n.className === 'string'
            ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : n.tagName));
      if (n.id) break;
    }
    return bits.slice(-3).join(' ');
  };
  const say = el => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 34);

  const cut = [], wide = [], holes = [], spill = [];
  const all = shown.querySelectorAll('*');
  const docW = document.documentElement.clientWidth;

  all.forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') return;

    /* Text cut off: only where the element itself hides the overflow and
       holds text of its own, measured by a range over that text. */
    const ownText = [...el.childNodes]
      .some(n => n.nodeType === 3 && n.textContent.trim());
    /* Two kinds of clipping are the point rather than a fault: text kept
       for a screen reader and hidden from the eye, and an overlay sized by
       hand to show a fraction of something, which is how a half star is
       drawn. Both say so, one by its class and one by an inline width. */
    const onPurpose = /\b(vh|sr-only|visually-hidden)\b/.test(el.className || '')
      || !!(el.style && el.style.width);
    if (!onPurpose && ownText
        && (cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis')
        && cs.whiteSpace !== 'normal' && cs.whiteSpace !== 'pre-line') {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      const tw = rg.getBoundingClientRect().width;
      const room = r.width
        - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
      if (tw > room + 0.6) {
        cut.push({ at: where(el), t: say(el), by: Math.round((tw - room) * 10) / 10 });
      }
    }

    /* Content painting outside its own box. This is the other half of the
       cut-text question and the half that was missing: there the box hides
       what will not fit, here it does not, and the words simply appear
       over the border and past it. The word "leading" was doing that on
       the current season's tile at nearly every width. */
    if (!onPurpose && cs.overflowX === 'visible' && el.children.length <= 3
        && el.scrollWidth > el.clientWidth + 1 && r.height < 120) {
      const kids = [...el.children];
      const loose = kids.some(k => {
        const kc = getComputedStyle(k);
        return kc.position === 'absolute' || kc.position === 'fixed'
          || parseFloat(kc.marginLeft) < 0 || parseFloat(kc.marginRight) < 0;
      });
      if (!loose) {
        spill.push({ at: where(el), t: say(el),
                     by: el.scrollWidth - el.clientWidth });
      }
    }

    /* Sticking out past the page, which is what makes a phone scroll
       sideways when nothing on it should. */
    if (r.right > docW + 1 && cs.position !== 'fixed') {
      let inScroller = false;
      for (let n = el.parentElement; n && n !== shown; n = n.parentElement) {
        const o = getComputedStyle(n).overflowX;
        if (o === 'auto' || o === 'scroll') { inScroller = true; break; }
      }
      if (!inScroller) {
        wide.push({ at: where(el), t: say(el), by: Math.round(r.right - docW) });
      }
    }

    /* A bordered box with a strip of nothing under its last child: the
       card that looks like something failed to load. Room above and below
       in equal measure is not that, it is content sitting in the middle of
       a box taller than it needs, which is how the board's tiles are
       built. It is only a hole when the space is all at the bottom. */
    if ((parseFloat(cs.borderBottomWidth) > 0 || cs.backgroundColor !== 'rgba(0, 0, 0, 0)')
        && el.children.length >= 2 && r.height > 60
        /* A box that says it is held to the height of its row: the hall of
           fame, where the same line has to sit at the same height in every
           card, so a season with one line fewer ends early on purpose. */
        && !el.hasAttribute('data-level')) {
      const first = el.children[0].getBoundingClientRect();
      const last = el.children[el.children.length - 1].getBoundingClientRect();
      const below = r.bottom - last.bottom - parseFloat(cs.paddingBottom || 0);
      const above = first.top - r.top - parseFloat(cs.paddingTop || 0);
      if (below > 26 && last.height > 0 && below > above * 2 + 8) {
        holes.push({ at: where(el), t: say(el),
                     gap: Math.round(below), over: Math.round(above) });
      }
    }
  });
  return { cut, wide, spill, void: holes, seen: all.length };
};

const run = async () => {
  await new Promise(r => server.listen(PORT, r));
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  let bad = 0;
  for (const w of WIDTHS) {
    const ctx = await br.newContext({ viewport: { width: w, height: 1000 },
                                      serviceWorkers: 'block' });
    await serveFakeSheet(ctx);
    const pg = await ctx.newPage();
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html');
    await pg.waitForTimeout(7000);
    for (const h of WHERE) {
      await pg.evaluate(x => { location.hash = x; window.scrollTo(0, 0); }, h);
      await pg.waitForTimeout(1500);
      const r = await pg.evaluate(SWEEP);
      const n = r.cut.length + r.wide.length + r.spill.length + r.void.length;
      bad += n;
      const name = (h || '#home').padEnd(14);
      if (!n) { console.log('  ok   ' + w + 'px ' + name + r.seen + ' things, all whole'); continue; }
      console.log('  LOOK ' + w + 'px ' + name + r.cut.length + ' cut, ' +
        r.spill.length + ' spilling out, ' + r.wide.length + ' over the edge, ' +
        r.void.length + ' with a hole');
      r.cut.slice(0, 4).forEach(c =>
        console.log('         cut  ' + c.at + '  "' + c.t + '"  by ' + c.by + 'px'));
      r.spill.slice(0, 4).forEach(c =>
        console.log('         out  ' + c.at + '  "' + c.t + '"  by ' + c.by + 'px'));
      r.wide.slice(0, 4).forEach(c =>
        console.log('         over ' + c.at + '  "' + c.t + '"  by ' + c.by + 'px'));
      r.void.slice(0, 4).forEach(c =>
        console.log('         hole ' + c.at + '  "' + c.t + '"  ' + c.gap + 'px'));
    }
    await ctx.close();
  }
  await br.close();
  server.close();
  console.log('\n' + bad + ' to look at');
};

/* Only when run on its own. The check suite imports SWEEP and asks the
   same three questions as part of its own pass. */
if (process.argv[1] && process.argv[1].endsWith('clipping.mjs')) run();
