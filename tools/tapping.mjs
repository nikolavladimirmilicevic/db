/* Two questions about the things you tap. Is the target big enough to hit
   with a thumb, and does the link go anywhere.

   The size rule is the one the standard settles on: 24 by 24 at least,
   measured on the target itself or on the clear space around it. A link
   sitting inside a run of text is exempt, because making it taller would
   break the sentence it is in; so are things that are off the page.

   Run: node tools/tapping.mjs                                            */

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
const PORT = 8895;
const WHERE = ['', '#season', '#tournaments', '#squad', '#bestxi', '#alltime',
  '#h2h', '#history', '#gallery', '#draw', '#tactics', '#player-Mili', '#season-2024'];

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

export const REACH = () => {
  const shown = [...document.querySelectorAll('.page')]
    .find(p => p.style.display !== 'none' && !p.hidden);
  if (!shown) return { small: [], nowhere: [], seen: 0 };

  const name = el => el.id ? '#' + el.id
    : (typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : el.tagName);
  const say = el => (el.textContent || el.getAttribute('aria-label') || '')
    .replace(/\s+/g, ' ').trim().slice(0, 24);

  /* Where the page can actually go, decided the way the router decides it:
     a player by name, a season by year if there is a sheet for it, a draw,
     a game plan, or one of the keys in the map. Anything else lands on the
     overview, which is right for the back link and wrong for a link that
     meant to go somewhere. */
  const goes = href => {
    const h = href.replace(/^#/, '');
    if (!h || h === 'top') return true;                 /* deliberately home */
    const pm = h.match(/^player-(.+)$/);
    if (pm) {
      const who = decodeURIComponent(pm[1]);
      return (typeof KNOWN_NICKS !== 'undefined' && KNOWN_NICKS.size)
        ? KNOWN_NICKS.has(who) : true;
    }
    const sm = h.match(/season-(\d{4})/);
    if (sm) return !!((typeof SEASON_GIDS !== 'undefined' && SEASON_GIDS[sm[1]])
      || (typeof LEGACY_GID !== 'undefined' && LEGACY_GID[sm[1]]));
    if (/^(who|team)-./.test(h)) return true;            /* the finder, which says so if it knows nobody */
    const key = h.split('/')[0];
    if (key === 'draw' || key === 'tactics') return true;
    /* The season being played is a season page, not a page of its own, and
       the two addresses its old pages had still lead to it. */
    if (key === 'season' || key === 'tournaments' || key === 'bestxi') return true;
    return !!(typeof PAGE_OF === 'object' && PAGE_OF && PAGE_OF[key]);
  };

  const small = [], nowhere = [];
  let seen = 0;
  const targets = shown.querySelectorAll(
    'a[href],button,[role="button"],input,select,summary,[tabindex]:not([tabindex="-1"])');

  /* The standard lets a small target off when another control on the same
     page does the same thing and is big enough. A name on the race chart
     is a case of that: the ranking above it links to the same man with a
     target the right size. So gather what each link leads to first. */
  const bigEnough = new Set();
  targets.forEach(el => {
    const r = el.getBoundingClientRect();
    const h = el.getAttribute && el.getAttribute('href');
    if (h && r.width >= 23.5 && r.height >= 23.5) bigEnough.add(h);
  });

  targets.forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0' || el.hidden) return;
    seen++;

    /* A link inside a run of text is exempt: the sentence decides its
       height, and padding it out would break the line. */
    const inProse = cs.display.startsWith('inline')
      && el.parentElement
      && [...el.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    /* A name inside a row that is itself a link is reached by tapping the
       row, which is as big as a row. The small word is a second way in,
       not the only one. */
    const bigger = el.parentElement && el.parentElement.closest(
      'a[href],button,[role="button"],tr.clickable,[onclick]');
    const covered = bigger && bigger !== el
      && bigger.getBoundingClientRect().height >= 23.5;
    const same = el.getAttribute && el.getAttribute('href');
    const elsewhere = same && bigEnough.has(same);
    if (!inProse && !covered && !elsewhere
        && (r.width < 23.5 || r.height < 23.5)) {
      small.push({ at: name(el), t: say(el),
                   w: Math.round(r.width), h: Math.round(r.height) });
    }

    const href = el.getAttribute && el.getAttribute('href');
    if (href && href.startsWith('#') && !goes(href)) {
      nowhere.push({ at: name(el), t: say(el), href });
    }
  });
  /* Something you can tab to, inside a part of the page a screen reader is
     told to ignore. Focus lands there and nothing is said about it. */
  const lost = [];
  shown.querySelectorAll('[aria-hidden="true"] a[href],[aria-hidden="true"] button,' +
    '[aria-hidden="true"] input,[aria-hidden="true"] select,' +
    '[aria-hidden="true"] [tabindex]:not([tabindex="-1"])').forEach(el => {
      if (el.getAttribute('tabindex') === '-1') return;
      lost.push({ at: name(el), t: say(el) });
    });
  return { small, nowhere, lost, seen };
};

const run = async () => {
  await new Promise(r => server.listen(PORT, r));
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  let total = 0;
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 },
                                    serviceWorkers: 'block' });
  await serveFakeSheet(ctx);
  const pg = await ctx.newPage();
  await pg.goto('http://127.0.0.1:' + PORT + '/index.html');
  await pg.waitForTimeout(7000);
  for (const h of WHERE) {
    await pg.evaluate(x => { location.hash = x; window.scrollTo(0, 0); }, h);
    await pg.waitForTimeout(1500);
    const r = await pg.evaluate(REACH);
    const label = (h || '#home').padEnd(14);
    const n = r.small.length + r.nowhere.length + r.lost.length;
    total += n;
    if (!n) { console.log('  ok   ' + label + r.seen + ' things to tap, all reachable'); continue; }
    console.log('  LOOK ' + label + r.small.length + ' too small, ' +
      r.nowhere.length + ' going nowhere, ' + r.lost.length + ' focusable but unspoken');
    const once = new Map();
    r.small.forEach(s => { const k = s.at + s.w + s.h; if (!once.has(k)) once.set(k, s); });
    [...once.values()].slice(0, 5).forEach(s =>
      console.log('         small ' + s.at + '  "' + s.t + '"  ' + s.w + '\u00d7' + s.h));
    r.nowhere.slice(0, 5).forEach(s =>
      console.log('         gone  ' + s.at + '  "' + s.t + '"  ' + s.href));
    r.lost.slice(0, 5).forEach(s =>
      console.log('         lost  ' + s.at + '  "' + s.t + '"'));
  }
  await br.close();
  server.close();
  console.log('\n' + total + ' to look at');
};

if (process.argv[1] && process.argv[1].endsWith('tapping.mjs')) run();
