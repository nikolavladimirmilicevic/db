/* Can the words be read. Walks every page at two widths, works out what
   colour each piece of text actually is and what it actually sits on, and
   reports anything under the contrast the standard asks for: 4.5 to 1 for
   ordinary text, 3 to 1 for large or bold text.

   The badges in the draw were fixed by hand once, two to one, because
   somebody looked. This asks the question of everything at once.

   Run: node tools/contrast.mjs            (every page, two widths)
        node tools/contrast.mjs 390        (one width)                    */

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
const PORT = 8893;
const WHERE = ['', '#season', '#tournaments', '#squad', '#bestxi', '#alltime',
  '#h2h', '#history', '#gallery', '#draw', '#tactics', '#player-Mili', '#season-2024'];
const WIDTHS = process.argv[2] ? [Number(process.argv[2])] : [390, 1440];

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
    : 'text/plain; charset=utf-8';
  rs.writeHead(200, { 'content-type': ct });
  rs.end(readFileSync(f));
});

export const READ_COLOURS = () => {
  const shown = [...document.querySelectorAll('.page')]
    .find(p => p.style.display !== 'none' && !p.hidden);
  if (!shown) return { bad: [], seen: 0 };

  const num = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const over = (fg, bg, a) => [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a));

  /* What the text actually sits on: walk up until something paints. A
     picture or a gradient behind the words cannot be read off like this,
     so those are left alone rather than guessed at. */
  const behind = el => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = num(cs.backgroundColor);
      if (c.length >= 3 && (c.length === 3 || c[3] > 0.92)) return c.slice(0, 3);
      if (c.length === 4 && c[3] > 0) {
        const under = behind(n.parentElement);
        if (!under) return null;
        return over(c.slice(0, 3), under, c[3]);
      }
    }
    return [255, 255, 255];
  };

  const bad = [];
  let seen = 0;
  shown.querySelectorAll('*').forEach(el => {
    const text = [...el.childNodes]
      .filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!text) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') return;
    if (/\b(vh|sr-only|visually-hidden)\b/.test(el.className || '')) return;
    /* Text hidden from a screen reader is not being read, it is being
       looked at: the unfilled half of a star, an arrow, a bullet. The
       standard asks 3 to 1 of a graphic that carries meaning, not the 4.5
       it asks of words. */
    const asGraphic = !!el.closest('[aria-hidden="true"]');
    if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)') return;  /* gradient text */

    const bg = behind(el);
    if (!bg) return;                       /* over a picture: not measurable */
    let fg = num(cs.color);
    if (fg.length === 4 && fg[3] < 1) fg = over(fg.slice(0, 3), bg, fg[3]);
    else fg = fg.slice(0, 3);

    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const px = parseFloat(cs.fontSize);
    const heavy = Number(cs.fontWeight) >= 700;
    const want = (asGraphic || px >= 24 || (px >= 18.66 && heavy)) ? 3 : 4.5;
    seen++;
    if (ratio < want - 0.02) {
      const at = el.id ? '#' + el.id
        : (typeof el.className === 'string' && el.className.trim()
            ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : el.tagName);
      bad.push({ at, t: text.slice(0, 26), got: Math.round(ratio * 100) / 100,
                 want, px: Math.round(px), fg: fg.map(Math.round).join(','),
                 bg: bg.map(Math.round).join(',') });
    }
  });
  return { bad, seen };
};

const run = async () => {
  await new Promise(r => server.listen(PORT, r));
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  let total = 0;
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
      const r = await pg.evaluate(READ_COLOURS);
      const name = (h || '#home').padEnd(14);
      total += r.bad.length;
      if (!r.bad.length) { console.log('  ok   ' + w + 'px ' + name + r.seen + ' readable'); continue; }
      console.log('  LOOK ' + w + 'px ' + name + r.bad.length + ' of ' + r.seen + ' too faint');
      const once = new Map();
      r.bad.forEach(b => { const k = b.at + b.got; if (!once.has(k)) once.set(k, b); });
      [...once.values()].slice(0, 6).forEach(b =>
        console.log('         ' + b.at + '  "' + b.t + '"  ' + b.got + ':1 (wants ' +
          b.want + ') ' + b.px + 'px  ' + b.fg + ' on ' + b.bg));
    }
    await ctx.close();
  }
  await br.close();
  server.close();
  console.log('\n' + total + ' too faint');
};

if (process.argv[1] && process.argv[1].endsWith('contrast.mjs')) run();
