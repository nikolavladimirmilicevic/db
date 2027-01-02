/* Every check the site has, in one command.

   These grew one at a time as throwaway scripts in a scratch folder, which
   meant each new session reinvented them and nothing was ever run as a set.
   They live here now and run together:

     node tools/check.mjs            everything
     node tools/check.mjs tactics    one group

   Groups: page, layout, a11y, states, offline, tactics.

   It needs playwright. On this machine that is /opt/npm-tools; set
   PLAYWRIGHT_PATH to point somewhere else.

   Nothing here writes to the repo. The site is served from a throwaway local
   server rather than opened as a file, because a service worker will not run
   on file:// and the offline check is the whole point of having one. */

import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { SWEEP } from './clipping.mjs';
import { READ_COLOURS } from './contrast.mjs';
import { REACH } from './tapping.mjs';
import { serveFakeSheet, VECNA_YEARS, VECNA_WHO, vecnaPlace } from './fake-sheet.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PW = process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);

const WIDTHS = [[1180, 1400, 'desktop'], [390, 844, 'phone']];
/* Each page says which element must be on screen once it is open. A check
   that runs against a page that never appeared passes while looking at
   nothing, which is how Team of the Season stayed broken under a green
   tick, so every visit is now made to prove itself. */
const PAGES = [
  /* clearing the hash does not fire a hashchange when it was already empty,
     so the router has to be asked directly or home stays hidden and every
     check on it quietly passes */
  ['home', () => { location.hash = ''; if (typeof routeSeason === 'function') routeSeason(); }, '#home'],
  ['season', () => showSeason(2026), '#season-page'],
  /* The season being played is the same page as any other season now:
     Current Season, Tournaments and Best XI were three pages about one
     season, and a visitor had to know which of them held what. */
  ['current season', () => showSeason(2027), '#season-page'],
  ['draws', () => showDraws(), '#draw-page'],
  ['tactics', () => showTactics(), '#tactics-page'],
  ['player', () => showPlayer('Mili'), '#player-page'],
  /* and the ones that used to be anchors down the home page */
  ['squad', () => showPage('p-squad'), '#p-squad'],
  ['all-time', () => showPage('p-alltime'), '#p-alltime'],
  ['head to head', () => showPage('p-h2h'), '#p-h2h'],
  ['history', () => showPage('p-history'), '#p-history'],
  ['gallery', () => showPage('p-gallery'), '#p-gallery'],
];

/* open a page and refuse to go on if it did not actually open */
async function open(pg, entry) {
  const [name, fn, sel] = entry;
  await pg.evaluate(fn).catch(() => {});
  await pg.waitForTimeout(400);
  const shown = await pg.evaluate(s => {
    const e = document.querySelector(s);
    return !!e && !e.hidden && getComputedStyle(e).display !== 'none'
      && e.getBoundingClientRect().height > 50;
  }, sel);
  if (!shown) ok(`the ${name} page actually opens`, false, `${sel} never appeared`);
  return shown;
}
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.txt': 'text/plain',
};

let fails = 0, checks = 0;
const ok = (name, good, detail = '') => {
  checks++; if (!good) fails++;
  console.log(`${good ? '  ok  ' : '  FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};
const group = n => console.log(`\n${n}`);

function serve(port) {
  const s = createServer((rq, rs) => {
    /* a picture named "Designer (4).png" arrives percent-encoded, and a
       server that does not decode it answers 404 to a file that is there */
    let p = rq.url.split('?')[0];
    try { p = decodeURIComponent(p); } catch (e) { /* leave it as it came */ }
    /* A stand-in for API-Football's photo server, which nothing in this
       workspace can reach. The page takes that host from a global, so a
       check can point it here and watch what the page does with a photo
       that arrives. */
    if (/^\/face\//.test(p)) {
      rs.writeHead(200, { 'content-type': 'image/png' });
      return rs.end(Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8' +
        'BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    }
    if (p === '/') p = '/index.html';
    const f = join(ROOT, p);
    if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, {
      'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    rs.end(readFileSync(f));
  });
  return new Promise(r => s.listen(port, () => r(s)));
}

/* ---- page: does every script block parse, and does anything throw ---- */
async function checkPage(ctx) {
  group('page');
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const blocks = html.match(/<script>[\s\S]*?<\/script>/g) || [];
  let bad = 0;
  for (const b of blocks) {
    try { new Function(b.slice(8, -9)); } catch (e) { bad++; }
  }
  ok('every script block parses', bad === 0, `${blocks.length} blocks`);
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await pg.goto(ctx.base);
  await pg.waitForTimeout(4500);
  for (const entry of PAGES) await open(pg, entry);
  ok('no uncaught error on any page', errs.length === 0, errs[0] || '');

  /* Eight of the ten things in the menu used to be anchors down one long
     home page while the last two were pages of their own. Every one of them
     is a page now, the first page is an overview of them, and showing one
     page hides the rest. */
  const nav = await pg.evaluate(() => [...document.querySelectorAll('.top nav a[data-page]')]
    .map(a => ({ href: a.getAttribute('href'), page: a.dataset.page, text: a.textContent.trim() })));
  ok('every item in the menu names a page', nav.length === 8 && nav.every(n => n.page), nav.length + ' items');
  const ovLinks = await pg.evaluate(() =>
    [...document.querySelectorAll('#home .ov-board a[href]')].map(a => a.getAttribute('href')));
  /* The menu reads in four runs: the seasons, this one and then the rest,
     side by side because they are one kind of page; then the people, then
     the two tools, then the pictures. Tournaments and Best XI were
     two more ways into the season being played, which is one page now, so
     the first run is one item. */
  const MENU = ['#season', '#history', '#alltime',
                '#squad', '#h2h', '#draw', '#tactics', '#gallery'];
  ok('the menu runs seasons, people, tools, pictures',
     nav.map(n => n.href).join() === MENU.join(), nav.map(n => n.href).join(' '));

  ok('and the first page leads to every one of them',
     nav.every(n => ovLinks.includes(n.href)),
     nav.filter(n => !ovLinks.includes(n.href)).map(n => n.href).join() || ovLinks.length + ' links');

  /* The menu carries the pages that live under a page. Both lists are known
     before the sheet answers, so an empty one is a fault, not a wait. */
  const subs = await pg.evaluate(() => ({
    squad: [...document.querySelectorAll('#sub-squad a')].map(a => a.getAttribute('href')),
    hist: [...document.querySelectorAll('#sub-history a')].map(a => a.getAttribute('href')),
    crew: (typeof activeNicks === 'function') ? activeNicks().length : -1,
    years: Object.keys(SEASON_GIDS).concat(Object.keys(LEGACY_GID))
      .filter((v, i, a) => a.indexOf(v) === i).length,
    roll: (typeof HONOURS !== 'undefined') ? HONOURS.length : -1,
    now: (typeof CURRENT_YEAR !== 'undefined') ? CURRENT_YEAR : -1,
  }));
  ok('the squad in the menu holds every competitor',
     subs.squad.length === subs.crew && subs.squad.every(h => h.startsWith('#player-')),
     subs.squad.length + ' of ' + subs.crew);
  /* History is the seasons that are over. The one being played is the
     first thing in the menu and the whole of the front page, so listing it
     here as well would be the same page under two names. */
  ok('and the history every season that is over',
     subs.hist.length === subs.years - 1 && subs.hist.every(h => /^#season-\d{4}$/.test(h)) &&
     !subs.hist.includes('#season-' + subs.now),
     subs.hist.length + ' of ' + (subs.years - 1));
  const hidden = await pg.evaluate(() => getComputedStyle(document.getElementById('sub-squad')).visibility);
  ok('and neither of them hangs open in the bar', hidden === 'hidden', hidden);
  const walk = [];
  for (const n of nav) {
    await pg.goto(ctx.base + n.href);
    await pg.waitForTimeout(700);
    walk.push(await pg.evaluate(p => ({
      shown: [...document.querySelectorAll('.page')].filter(e => !e.hidden).map(e => e.id),
      marked: [...document.querySelectorAll('.top nav a.on')].map(a => a.dataset.page),
      want: p,
    }), n.page));
  }
  ok('each one opens its own page and hides the rest',
     walk.every(w => w.shown.length === 1 && w.shown[0] === w.want),
     JSON.stringify(walk.filter(w => w.shown.length !== 1 || w.shown[0] !== w.want).slice(0, 2)));
  ok('and the menu marks the page you are on',
     walk.every(w => w.marked.length === 1 && w.marked[0] === w.want),
     JSON.stringify(walk.filter(w => w.marked.length !== 1).slice(0, 2)));
  await pg.goto(ctx.base);
  await pg.waitForTimeout(700);
  const first = await pg.evaluate(() => ({
    shown: [...document.querySelectorAll('.page')].filter(e => !e.hidden).map(e => e.id),
    head: (document.querySelector('#home .ov h2') || {}).textContent || '',
    years: [...document.querySelectorAll('.ov-year')].length,
    champs: [...document.querySelectorAll('.ov-year .yc')].filter(e => e.textContent.trim()).length,
    tiles: [...document.querySelectorAll('.ov-tile span')].filter(e => e.textContent.trim()).length,
  }));
  ok('the address with no page on it opens the overview',
     first.shown.join() === 'home' && /glance/i.test(first.head), JSON.stringify(first.shown));
  /* The board was ten cards of title and sentence. It draws the league now,
     and everything on it that does not need the sheet has to be there before
     the sheet answers, which in here it never does. */
  /* The board holds every season there has been; the menu holds the ones
     with a page to send anybody to, which is one fewer. Comparing the two
     counts to each other was a proxy that went wrong the day the board
     started showing the season that has a champion and no sheet. */
  ok('which draws every season, each with its champion',
     first.years === subs.roll && first.champs === first.years,
     first.years + ' tiles of ' + subs.roll + ' seasons, ' + first.champs + ' named');
  /* Five, since the tournaments stopped being a page: they are part of
     the season page, which the table above links to. */
  ok('and says something under every tile', first.tiles === 5, first.tiles + ' tiles');
  const tileOrder = await pg.evaluate(() =>
    [...document.querySelectorAll('.ov-tile')].map(a => a.getAttribute('href')));
  ok('and its tiles are in the menu\u2019s own order',
     tileOrder.join() === MENU.filter(h => tileOrder.includes(h)).join(), tileOrder.join(' '));

  /* The tournaments still to play are a pool the draw picks from, not a
     calendar: one with no date is not scheduled, and the site has no way
     of knowing which will be next. Still to play must not name it. */
  const tourn = await pg.evaluate(() => {
    const was = UPCOMING_TOURNAMENTS;
    UPCOMING_TOURNAMENTS = [{ name: "KUP ZAMISLJENI", date: "", idx: 0, upcoming: true }];
    fillOverview();
    const sec = document.getElementById("home-next-sec");
    const said = (sec && !sec.hidden)
      ? (document.getElementById("home-next").textContent || "") : "(not shown)";
    UPCOMING_TOURNAMENTS = was; fillOverview();
    return said;
  });
  ok('nothing names a tournament nobody has drawn a date for',
     !/ZAMISLJENI/i.test(tourn), tourn);

  /* Everything above is the board with nothing in it, which is how it
     looks in here and never how it looks on the site. With a season and an
     eleven in place the blocks have to sit together: the pitch is the one
     tall thing on it, and when it stood in a row of its own it left the
     table beside it with close to four hundred pixels of nothing under
     four rows of bars. */
  const full = await pg.evaluate(() => {
    LAST_STANDINGS = ["Mili","Nino","Golranče","Peđa"].map((nick,i)=>({nick, pts:148-i*27}));
    CUR_TOURNAMENTS = [
      { name:"Zimski kup", date:"14.12.2026.", idx:3, catCode:"M",
        teams:[{place:1,club:"Real Madrid",by:"Nino"},{place:2,club:"Inter",by:"Mili"}] },
      { name:"Jesenji kup", date:"09.11.2026.", idx:2, catCode:"M",
        teams:[{place:1,club:"Bayern",by:"Mili"},{place:2,club:"Napoli",by:"Nino"}] }];
    const men = [["Alisson","GK"],["Achraf Hakimi","DF"],["V. van Dijk","DF"],["A. Rüdiger","DF"],
      ["Alphonso Davies","DF"],["Rodri","MF"],["Jude Bellingham","MF"],["Kevin De Bruyne","MF"],
      ["Vinícius Júnior","FW"],["Erling Haaland","FW"],["Bukayo Saka","FW"]];
    const xi = men.map(([name,slot],i)=>({name, slot, points:200-i*7, apps:9-(i%3),
      rating:8.4-i*0.08, g:[3,2,1,0,0,0,0,0], tp:i+1, club:"", cl:{}}));
    const XR = xiRows(xi, (a,b)=>b.points-a.points);
    /* The board draws the eleven itself now: the Best XI page it used to
       be copied from is gone, since the season being played has one page
       like every season before it. */
    document.getElementById("ov-pitch").innerHTML =
      `<div class="tots-form">Formation ${XR.formation}</div>` +
      xiPitchHtml(XR, p => xiDotHtml(p, false, p.name));
    fillOverview();
    const voids = [];
    document.querySelectorAll(".ov-block").forEach(b => {
      const link = b.querySelector(".ov-more-link");
      const kids = [...b.children].filter(e => e !== link);
      const low = Math.max(...kids.map(e => e.getBoundingClientRect().bottom));
      const floor = link ? link.getBoundingClientRect().top : b.getBoundingClientRect().bottom - 20;
      voids.push({ b: b.className.replace("ov-block ",""), gap: Math.round(floor - low) });
    });
    const sec = document.getElementById("home-latest-sec");
    return { voids, bars: document.querySelectorAll(".ov-bar i").length,
             pitch: !!document.querySelector("#ov-pitch .xi-pitch"),
             last: (sec && !sec.hidden)
               ? (document.getElementById("home-latest").textContent || "").trim() : "" };
  });
  ok('with a season in it the board draws the table and the eleven',
     full.bars === 4 && full.pitch, full.bars + ' bars, pitch ' + full.pitch);
  /* A table says where the season stands and never what just happened. The
     newest tournament is the one anybody opens the site for, so the block
     names it, who won it and when. */
  /* The bars say where a man stands, the pips how he got there: his place
     in each of the last five tournaments, oldest on the left. A man who
     missed one has fewer pips, never a gap. */
  const pips = await pg.evaluate(() => [...document.querySelectorAll('.ov-row')].map(r => ({
    who: (r.querySelector('.ov-who b') || {}).textContent,
    past: (r.querySelector('.ov-nm small') || {}).textContent || '',
    form: [...r.querySelectorAll('.fp')].map(f => f.textContent).join(''),
    to: r.getAttribute('href'),
  })));
  ok('each man carries his last finishes, newest on the right',
     pips.length === 4 && pips[0].form === '12' && pips[1].form === '21' && pips[3].form === '',
     JSON.stringify(pips.map(p => p.who + ':' + p.form)));
  /* The squad had a block of its own beside the table, the same four men
     twice over. What it said about each is under his name here. */
  ok('and under each name, what he has won and how long he has played',
     pips.every(p => /season/.test(p.past)), pips.map(p => p.past).join(' | '));
  ok('and every row opens the man it names',
     pips.every(p => p.to === '#player-' + encodeURIComponent(p.who)),
     pips.map(p => p.to).join(' '));

  /* What was played last was a line at the foot of the table, the
     smallest thing on a page most people open for exactly that. It is a
     block of its own above the board now, the same one the season page
     shows: the tournament, its kind, the podium and the date. */
  ok('and says what was played last, who was on the podium and when',
     /Zimski kup/.test(full.last) && /Nino/.test(full.last) && /Real Madrid/.test(full.last) &&
     /14 Dec 2026/.test(full.last),
     full.last || '(nothing)');
  ok('and no block is left with a hole under its contents',
     full.voids.every(v => v.gap <= 60),
     full.voids.filter(v => v.gap > 60).map(v => v.b + ' ' + v.gap + 'px').join(', '));
  await pg.goto(ctx.base);
  await pg.waitForTimeout(1500);

  /* The blocks come in one after another, held back by an animation that
     fills backwards. Where motion is turned down the sheet takes animation
     off altogether, and anything held back by one would then never arrive. */
  const still = await ctx.newPage({ reducedMotion: 'reduce' });
  await still.goto(ctx.base);
  await still.waitForTimeout(2500);
  const calm = await still.evaluate(() => {
    const all = [...document.querySelectorAll('.ov-board > *')];
    return { n: all.length, faded: all.filter(e => +getComputedStyle(e).opacity < .99).length };
  });
  await still.close();
  ok('with motion turned down every block is there from the start',
     calm.n >= 7 && calm.faded === 0, calm.n + ' blocks, ' + calm.faded + ' faded');

  /* The year tile has room for the champion and no more, so the rest of
     the podium rides on the tile itself. */
  const pods = await pg.evaluate(() => [...document.querySelectorAll('.ov-year')]
    .map(a => [a.querySelector('.yv').textContent, a.getAttribute('title') || '']));
  const p2025 = (pods.find(p => p[0] === '2025') || [])[1] || '';
  ok('a completed season carries its whole podium',
     /1\. Mili/.test(p2025) && /2\. Golranče/.test(p2025) && /3\. Nino/.test(p2025), p2025);
  ok('and a season still being played carries none',
     ((pods.find(p => p[0] === '2027') || [])[1] || '') === '', 'current');

  /* Every section used to show five of a thing and offer a See all. The
     sections are pages now, with a page each to themselves, so nothing is
     held back: a list shows what it has. */
  const held = await pg.evaluate(() => ({
    buttons: document.querySelectorAll('.see-all').length,
    cut: document.querySelectorAll('.collapsed').length,
    fn: typeof setupCollapse,
  }));
  ok('nothing on the site is held back behind a See all',
     held.buttons === 0 && held.cut === 0 && held.fn === 'undefined', JSON.stringify(held));
  /* The head to head writes its own lists when you pick two men, so the
     page in front of us cannot prove the rest of the site. The source can. */
  const leftovers = ['see-all', 'setupCollapse', 'collapsed', 'See all ']
    .filter(s => html.includes(s));
  ok('and nothing in the source can bring one back', leftovers.length === 0, leftovers.join(', '));

  /* Who holds the title is in the file. The front page said who leads this
     season, which it often cannot know, and never said who holds it. */
  const champ = await pg.evaluate(() => {
    const e = document.getElementById('hero-champ');
    return { hidden: !!e.hidden, text: (e.innerText || '').replace(/\s+/g, ' ').trim(),
             to: e.getAttribute('href'), pic: !!e.querySelector('img') };
  });
  ok('the front page names the man who holds the title',
     !champ.hidden && /Nino/.test(champ.text) && /2026/.test(champ.text) && champ.pic,
     champ.text);
  ok('and opens his page', champ.to === '#player-Nino', champ.to);

  /* Numbering made sense while the sections were one numbered run down a
     single page. They are ten pages now, so the eyebrows carry a label and
     no number, and every page wears the same hat: a back link, then that
     label. The last two pages to become pages kept an older one for a while. */
  const heads = await pg.evaluate(() => ({
    numbered: [...document.querySelectorAll('.idx')].filter(e => /^\d/.test(e.textContent.trim()))
      .map(e => e.textContent.trim()),
    oddEyebrow: [...document.querySelectorAll('.page .eyebrow')].filter(e => !e.closest('.hero')).length,
    backs: [...document.querySelectorAll('.page .back-link')].map(a => a.textContent.trim()),
    backTargets: [...document.querySelectorAll('.page .back-link')].map(a => a.getAttribute('href')),
  }));
  ok('no eyebrow is numbered any more', heads.numbered.length === 0, heads.numbered.slice(0, 3).join(' | '));
  ok('no page wears the older eyebrow', heads.oddEyebrow === 0, heads.oddEyebrow + ' left');
  /* Every page off the overview goes back to it. A player's page is the one
     page that hangs off another: it is reached from the squad, so that is
     where its back link says it goes and where it goes. */
  const backPairs = heads.backs.map((label, i) => label + ' ' + heads.backTargets[i]);
  ok('and every page goes back where it says it does',
     heads.backs.length >= 7 &&
     backPairs.every(s => s === '\u2190 Overview #top' || s === '\u2190 Squad #squad') &&
     backPairs.filter(s => /Squad/.test(s)).length === 1,
     [...new Set(backPairs)].join(' | '));

  /* The career table draws the field a man finished in: one rung for every
     man who played that season, his own lit. The picture has to agree with
     the number in the Finish cell beside it, or it is worse than nothing. */
  await pg.goto(ctx.base + '#player-Mili');
  await pg.waitForTimeout(2200);
  const career = await pg.evaluate(() => [...document.querySelectorAll('#pp-career tr')].map(tr => {
    const rung = tr.querySelector('.pp-rung');
    const fin = tr.querySelector('.rk, .pp-career-fin');
    if (!rung || !fin) return null;
    const slots = [...rung.children];
    const lit = slots.filter(s => s.classList.contains('on'));
    return { n: slots.length, at: slots.indexOf(lit[0]) + 1, lit: lit.length,
             says: parseInt(fin.textContent, 10) };
  }).filter(Boolean));
  ok('every season in the career draws its field', career.length > 0, career.length + ' seasons');
  ok('exactly one rung is lit in each', career.every(r => r.lit === 1));
  ok('and it is the place the row claims', career.every(r => r.at === r.says),
     (career.find(r => r.at !== r.says) || {}).says + '');
  ok('the field is never smaller than the place', career.every(r => r.n >= r.says));
  await pg.close();
}

/* ---- layout: nothing escapes the viewport that is not meant to ---- */
async function checkLayout(ctx) {
  group('layout');
  /* The bar becomes a stack at 820px. The pages under a page used to leave
     the flow at 860, so between the two widths the lists hung inside a bar
     that was still a row and pushed it off the screen. */
  for (const w of [840, 800]) {
    const n = await ctx.newPage({ viewport: { width: w, height: 900 } });
    await n.goto(ctx.base);
    await n.waitForTimeout(3200);
    const r = await n.evaluate(() => {
      const nav = document.querySelector('.top nav'), sub = document.getElementById('sub-squad');
      return { doc: document.documentElement.scrollWidth,
               stacked: getComputedStyle(nav).position === 'absolute',
               loose: getComputedStyle(sub).position === 'static' };
    });
    ok(`at ${w}px the bar and the lists under it agree`,
       r.doc <= w && r.stacked === r.loose, `doc ${r.doc}, bar ${r.stacked}, lists ${r.loose}`);
    await n.close();
  }

  for (const [w, h, label] of WIDTHS) {
    const pg = await ctx.newPage({ viewport: { width: w, height: h } });
    await pg.goto(ctx.base);
    await pg.waitForTimeout(4200);
    for (const entry of PAGES) {
      const [name] = entry;
      await open(pg, entry);
      const r = await pg.evaluate(W => {
        const esc = [];
        document.querySelectorAll('body *').forEach(e => {
          const c = getComputedStyle(e);
          if (c.display === 'none' || c.visibility === 'hidden') return;
          const x = e.getBoundingClientRect();
          if (!(x.width > 0 && x.right > W + 2)) return;
          /* a box that scrolls sideways on purpose is not an escape */
          let p = e.parentElement;
          while (p && p !== document.body) {
            if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return;
            p = p.parentElement;
          }
          esc.push(e.id || (typeof e.className === 'string' ? e.className : e.tagName));
        });
        return { doc: document.documentElement.scrollWidth, esc: [...new Set(esc)].slice(0, 3) };
      }, w);
      ok(`${label} ${name}: stays inside ${w}px`, r.doc <= w && r.esc.length === 0,
         r.esc.join(', '));
    }
    /* The menu reads as a list, so everything in it is one item under
       another: the pages under a page too, which a grid of them across the
       width would break. */
    const col = await pg.evaluate(() => {
      const open = document.querySelector('.top nav');
      if (open) open.classList.add('open');
      /* on a phone the lists sit behind a chevron, so one has to be asked
         for before it can be measured */
      const item = document.getElementById('sub-history').closest('.nav-item');
      item.classList.add('open');
      const rows = [...document.querySelectorAll('#sub-history a')]
        .map(a => Math.round(a.getBoundingClientRect().top));
      const sideBySide = rows.length - new Set(rows).size;
      item.classList.remove('open');
      if (open) open.classList.remove('open');
      return { n: rows.length, sideBySide };
    });
    ok(`${label}: every item in the menu is one under another`,
       col.n > 0 && col.sideBySide === 0, col.sideBySide + ' sharing a row');
    /* the loop above leaves the browser on the last page it opened, and
       the column these are measured against lives on the first */
    await pg.goto(ctx.base);
    await pg.waitForTimeout(1200);

    /* All three logos are drawn with empty space inside the artwork, a
       tenth of the width each side of the wordmark and a fifth around the
       footer badge. Each is pulled back by its own share so the ink starts
       on the text column, which is what the eye reads as the left edge of
       the page. The hero one is sized in vw, so its share has to hold at
       any width. */
    const inks = await pg.evaluate(() => {
      const col = document.querySelector('.ov .sec-head').getBoundingClientRect().left;
      const one = (sel, frac) => {
        const e = document.querySelector(sel);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { sel, off: Math.round((col - (r.left + r.width * frac)) * 10) / 10 };
      };
      return [one('.brand-logo', .102), one('.hero-logo', .102), one('.foot-pic', .18)].filter(Boolean);
    });
    ok(`${label}: every logo starts on the text column`,
       inks.length === 3 && inks.every(i => Math.abs(i.off) <= 1.5),
       inks.map(i => i.sel + ' ' + i.off + 'px').join(', '));

    /* Long enough to run off the bottom of a phone, the menu has to carry
       its own scroll: without one the page behind moves and the last
       items cannot be reached at all. */
    const panel = await pg.evaluate(() => {
      const n = document.querySelector('.top nav');
      n.classList.add('open');
      const cs = getComputedStyle(n), r = n.getBoundingClientRect();
      const last = [...n.querySelectorAll('a')].pop().getBoundingClientRect();
      const out = { floats: cs.position === 'absolute', over: Math.round(r.bottom - innerHeight),
                    scrolls: /auto|scroll/.test(cs.overflowY), tall: n.scrollHeight > n.clientHeight + 1,
                    lastIn: false };
      if (out.floats) { n.scrollTop = n.scrollHeight; out.lastIn = last.height > 0; }
      n.classList.remove('open');
      return out;
    });
    if (panel.floats) {
      ok(`${label}: the open menu stays on the screen`, panel.over <= 1, panel.over + 'px past the bottom');
      ok(`${label}: and scrolls itself when it is too long`,
         !panel.tall || panel.scrolls, panel.tall ? 'overflow ' + panel.scrolls : 'fits');
      ok(`${label}: so the last thing in it can be reached`, panel.lastIn, 'last item');
    }

    /* Fourteen pages under two items made a menu twice the height of a
       phone, so it opened on a list you had to scroll to read. The lists
       stay shut behind a chevron and the ten pages fit on one screen. */
    if (panel.floats) {
      const shut = await pg.evaluate(() => {
        const n = document.querySelector('.top nav');
        n.classList.add('open');
        document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open'));
        const vis = el => el.getClientRects().length > 0;
        const out = {
          items: [...n.querySelectorAll('a[data-page]')].filter(vis).length,
          subs: [...n.querySelectorAll('.submenu a')].filter(vis).length,
          scrolls: n.scrollHeight > n.clientHeight + 1,
          toggles: [...n.querySelectorAll('.sub-toggle')].filter(vis).length,
        };
        const b = document.getElementById('sub-squad').parentElement.querySelector('.sub-toggle');
        if (b) b.click();
        out.after = [...n.querySelectorAll('#sub-squad a')].filter(vis).length;
        out.aria = b ? b.getAttribute('aria-expanded') : null;
        if (b) b.click();
        n.classList.remove('open');
        return out;
      });
      ok(`${label}: the menu opens on its eight pages and nothing else`,
         shut.items === 8 && shut.subs === 0 && shut.toggles === 2, JSON.stringify(shut));
      ok(`${label}: and all eight fit without scrolling it`, !shut.scrolls, 'scrolls');
      ok(`${label}: a chevron brings out the pages under an item`,
         shut.after === 4 && shut.aria === 'true', shut.after + ' shown, aria ' + shut.aria);

      /* Tapping the chevron puts focus inside the item, and the hover rule
         that pulls the list back under its item on a desktop is not in a
         media query: :focus-within was dragging the list 171px off the left
         of the screen. Toggling the class by hand never showed it, so this
         one taps the chevron the way a thumb does. */
      await pg.evaluate(() => document.querySelector('.top nav').classList.add('open'));
      await pg.click('.nav-item:has(#sub-squad) .sub-toggle');
      await pg.waitForTimeout(260);
      const mid = await pg.evaluate(() => {
        const sm = document.getElementById('sub-squad');
        const off = [...sm.querySelectorAll('a')]
          .map(a => { const r = a.getBoundingClientRect(); return Math.round(r.left + r.width / 2 - innerWidth / 2); });
        return { off, worst: Math.max(...off.map(Math.abs)) };
      });
      ok(`${label}: and they sit in the middle of the screen when they do`,
         mid.off.length === 4 && mid.worst <= 1, mid.off.join(', '));
      await pg.click('.nav-item:has(#sub-squad) .sub-toggle');
      await pg.evaluate(() => document.querySelector('.top nav').classList.remove('open'));
    }
    await pg.close();
  }
}

/* ---- a11y: can every control be named out loud ---- */
async function checkA11y(ctx) {
  group('accessibility');

  /* Three things a keyboard finds that a reading of the markup does not.
     The skip link set the address and left the keyboard at the top of the
     page, which is the one thing a skip link exists to avoid. Escape did
     nothing to the phone menu, so the only way out of it was to tab
     through every page of the site and every season under them. And the
     picture, which covers the page, let Tab walk straight out of itself
     into the gallery behind and dropped the keyboard on the body when it
     closed, which in a grid of seventy-seven is losing your place. */
  {
    const kb = await ctx.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
                                   serviceWorkers: 'block' });
    await serveFakeSheet(kb);
    const who = () => kb.evaluate(() => {
      const e = document.activeElement;
      return e ? e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className || '').split(' ')[0] : 'none';
    });
    await kb.goto(ctx.base);
    await kb.waitForTimeout(4500);

    await kb.keyboard.press('Tab');
    const firstStop = await who();
    await kb.keyboard.press('Enter');
    await kb.waitForTimeout(400);
    const afterSkip = await who();
    ok('the skip link puts the keyboard in the content, not back on the body',
       /skip-link/.test(firstStop) && /^DIV#/.test(afterSkip), firstStop + ' then ' + afterSkip);

    await kb.click('.menu-toggle');
    await kb.waitForTimeout(400);
    const opened = await kb.evaluate(() => document.querySelector('.menu-toggle').getAttribute('aria-expanded'));
    await kb.keyboard.press('Escape');
    await kb.waitForTimeout(400);
    const shut = await kb.evaluate(() => ({
      aria: document.querySelector('.menu-toggle').getAttribute('aria-expanded'),
      open: document.querySelector('.top nav').classList.contains('open'),
      focus: (document.activeElement || {}).className || '' }));
    ok('Escape closes the menu and hands the keyboard back to the button',
       opened === 'true' && shut.aria === 'false' && !shut.open && /menu-toggle/.test(shut.focus),
       JSON.stringify(shut));

    await kb.evaluate(() => { location.hash = '#gallery'; });
    await kb.waitForTimeout(2500);
    await kb.evaluate(() => document.querySelectorAll('.gallery-item')[2].focus());
    const tile = await who();
    await kb.keyboard.press('Enter');
    await kb.waitForTimeout(600);
    const inside = [];
    for (let i = 0; i < 5; i++) { await kb.keyboard.press('Tab'); await kb.waitForTimeout(120);
      inside.push(await kb.evaluate(() => {
        const lb = document.getElementById('img-lightbox');
        return lb.contains(document.activeElement); })); }
    await kb.keyboard.press('Escape');
    await kb.waitForTimeout(500);
    const back = await who();
    await kb.close();
    ok('the open picture keeps the keyboard and gives it back to the tile',
       inside.every(Boolean) && back === tile && /gallery-item/.test(back),
       'inside ' + inside.filter(Boolean).length + '/5, back on ' + back);
  }

  const pg = await ctx.newPage();
  await pg.goto(ctx.base);
  await pg.waitForTimeout(4200);
  const r = await pg.evaluate(() => {
    const vis = e => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden'; };
    const name = e => (e.getAttribute('aria-label') || e.textContent || e.title || '').trim();
    const hs = [...document.querySelectorAll('h1,h2,h3,h4')].filter(vis);
    return {
      lang: document.documentElement.lang,
      /* every page carries its own now, and only one page is ever shown */
      h1: [...document.querySelectorAll('h1')].filter(e => e.getClientRects().length).length,
      firstHeading: hs[0] ? hs[0].tagName : '',
      imgNoAlt: [...document.querySelectorAll('img')].filter(e => !e.hasAttribute('alt')).length,
      btnNoName: [...document.querySelectorAll('button')].filter(e => !name(e)).length,
      ctlNoLabel: [...document.querySelectorAll('select,input')].filter(e => vis(e)
        && !e.getAttribute('aria-label')
        && !(e.id && document.querySelector(`label[for="${e.id}"]`))).length,
      svgBare: [...document.querySelectorAll('svg')].filter(e => !e.getAttribute('aria-hidden')
        && !e.getAttribute('role') && !e.getAttribute('aria-label')).length,
      /* a decorative drawing must never swallow a control */
      hiddenWithControl: [...document.querySelectorAll('svg[aria-hidden="true"]')]
        .filter(e => e.querySelector('[role="button"],a,button')).length,
      og: ['og:image', 'og:url'].filter(p => !document.querySelector(`meta[property="${p}"]`)),
      /* a new tab handed the opener is an old and avoidable hole */
      blankNoRel: [...document.querySelectorAll('a[target="_blank"]')]
        .filter(a => !/noopener|noreferrer/.test(a.rel || '')).length,
    };
  });
  ok('html has a language', !!r.lang, r.lang);
  ok('exactly one h1 on the screen, and it comes first', r.h1 === 1 && r.firstHeading === 'H1', r.h1 + ', first ' + r.firstHeading);
  ok('every image has alt text', r.imgNoAlt === 0);
  ok('every button has a name', r.btnNoName === 0);
  ok('every control has a label', r.ctlNoLabel === 0);
  ok('every icon is marked', r.svgBare === 0);
  ok('no decorative drawing hides a control', r.hiddenWithControl === 0);
  ok('the link carries a picture when shared', r.og.length === 0, r.og.join(', '));
  /* focused separately, because it slides into view and reading the rect in
     the same breath catches it still off screen */
  const skip = await (async () => {
    const a = await pg.$('.skip-link');
    if (!a) return 'missing';
    await a.focus();
    await pg.waitForTimeout(400);
    const top = await pg.evaluate(() => Math.round(document.querySelector('.skip-link').getBoundingClientRect().top));
    return top >= 0 ? '' : `stays off screen at ${top}`;
  })();
  ok('a keyboard can skip the navigation', skip === '', skip);
  ok('no new-tab link hands over the opener', r.blankNoRel === 0, String(r.blankNoRel));
  await pg.close();
}

/* ---- states: nothing claims the league is empty when the sheet is down ---- */
async function checkStates(ctx) {
  group('empty states');
  /* No service worker here. This group's whole subject is what the site
     does when the sheet will not answer, and another group's worker,
     registered in this same browser earlier in the run, will happily
     answer out of its cache instead: the checks then watch a page full of
     real data and report the failure handling as broken. It only started
     mattering once this workspace could reach the real sheet at all. */
  const pg = await ctx.newPage({ serviceWorkers: 'block' });
  /* and the sheet is refused outright, by both the name it is asked for
     and the one it redirects to */
  await pg.route('**docs.google.com**', r => r.abort());
  await pg.route('**googleusercontent.com**', r => r.abort());
  await pg.goto(ctx.base);
  await pg.waitForTimeout(4600);
  const home = await pg.evaluate(() => {
    /* The table, the performances and the tournaments moved to the
       season's own page, which says so in its own banner. What is left on
       the front page has to say it here. */
    const ids = ['home-latest', 'home-adhoc', 'ov-ladder'];
    const o = {};
    ids.forEach(i => { const e = document.getElementById(i); o[i] = e ? e.innerText.trim() : ''; });
    return o;
  });
  for (const [id, text] of Object.entries(home)) {
    ok(`home #${id} admits the failure`,
       /could not load/i.test(text) && /try again/i.test(text),
       text.slice(0, 46));
  }
  /* A wheel turning says something is on its way. The spinner used to be
     what every one of these cells had by default, so a cell saying there is
     nothing scheduled yet, which is a settled and perfectly ordinary answer,
     sat under a wheel turning for as long as the page was open. Nothing may
     spin unless it says it is loading, and anything that says it is loading
     must spin. Every page is swept, in the state each one is in. */
  const spin = [];
  for (const entry of PAGES) {
    await open(pg, entry);
    await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => [...document.querySelectorAll('.loading-cell, .comp-loading')]
      .filter(e => e.offsetParent || e.closest('table'))
      .map(e => {
        const b = getComputedStyle(e, '::before');
        return { txt: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
                 spins: b.content !== 'none' && b.animationName !== 'none' };
      }));
    spin.push(...r);
  }
  /* and one that is genuinely empty rather than broken */
  spin.push(...await pg.evaluate(() => {
    const el = document.getElementById('home-next');
    el.innerHTML = '<div class="loading-cell">Nothing is scheduled yet.</div>';
    const b = getComputedStyle(el.querySelector('.loading-cell'), '::before');
    return [{ txt: 'Nothing is scheduled yet.', spins: b.content !== 'none' && b.animationName !== 'none' }];
  }));
  const wrongSpin = spin.filter(c => c.spins && !/^loading/i.test(c.txt));
  const wrongStill = spin.filter(c => !c.spins && /^loading/i.test(c.txt));
  ok('nothing spins unless it says it is loading',
     wrongSpin.length === 0, wrongSpin.map(c => c.txt).join(' | '));
  /* The other direction cannot be swept for, because by the time a page has
     settled nothing says it is loading any more. It is read out of the page
     source instead: every cell whose words begin with Loading has to carry
     the class that turns the wheel on, and nothing else may carry it. */
  const src2 = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const cells = [...src2.matchAll(/class="((?:loading-cell|comp-loading)[^"]*)">\s*([^<$`]{0,30})/g)]
    .map(m => ({ cls: m[1], txt: m[2].trim() }));
  const says = c => /^loading/i.test(c.txt);
  const missing = cells.filter(c => says(c) && !/\bwait\b/.test(c.cls));
  const spare = cells.filter(c => !says(c) && /\bwait\b/.test(c.cls));
  ok('every cell that says it is loading asks for the wheel',
     missing.length === 0 && cells.filter(says).length >= 8,
     missing.map(c => c.txt).join(' | ') || cells.filter(says).length + ' of them');
  ok('and no other cell asks for it', spare.length === 0, spare.map(c => c.txt).join(' | '));
  ok('the sweep actually saw some of these cells', spin.length >= 6, spin.length + ' cells');

  /* The three cells at the top of the page are the first thing anybody sees
     and they sat at a dash whatever happened, which reads as nobody has
     scored yet rather than as the sheet never answered. */
  const hero = await pg.evaluate(() => ['sb-leader', 'sb-scorer', 'sb-assist']
    .map(i => ((document.getElementById(i) || {}).innerText || '').trim()));
  ok('the top of the page admits the failure too',
     hero.every(v => /not loaded/i.test(v)), JSON.stringify(hero));

  /* The season being played is not in the history any more: it has a page
     of its own, reached from the first thing in the menu, and the whole
     front page is about it. The history is the seasons that are over. */
  const live = await pg.evaluate(() => ({
    inHistory: [...document.querySelectorAll('#honours .year')]
      .some(e => e.classList.contains('live')),
    years: [...document.querySelectorAll('#honours .year')].length,
    roll: (typeof HONOURS !== 'undefined') ? HONOURS.length : -1,
  }));
  ok('the history holds the seasons that are over and not the one being played',
     !live.inHistory && live.years === live.roll - 1,
     live.years + ' cards of ' + live.roll + ' seasons, live card ' + live.inHistory);

  await pg.evaluate(() => showSeason(2026));
  /* Wait for the page to give up on the sheet, not for a number of
     seconds. A fixed wait passed on a quiet machine and failed when four
     other groups had run first, which is a flaky check reporting a bug
     that is not there. */
  await pg.waitForFunction(() => {
    const b = document.getElementById('sp-fail');
    return b && !b.hidden && /try again/i.test(b.innerText);
  }, null, { timeout: 30000 }).catch(() => {});
  /* A season comes off one sheet, so one outage is one failure: the page
     says it once at the top with one Try again, and puts the sections it
     cannot fill away rather than repeating the same message in each. */
  const seas = await pg.evaluate(() => {
    const b = document.getElementById('sp-fail');
    return {
      says: b && !b.hidden ? b.innerText : '',
      buttons: [...document.querySelectorAll('#season-page .retry-live')].filter(x => x.offsetParent).length,
      open: ['sec-standings', 'sec-scorers', 'sec-tots', 'sec-tourns', 'sec-scoring']
        .filter(i => { const e = document.getElementById(i); return e && !e.hidden; }).length,
    };
  });
  ok('the season admits the failure once, at the top',
     /could not load/i.test(seas.says) && /try again/i.test(seas.says), seas.says.slice(0, 48));
  ok('with one Try again and not six', seas.buttons === 1, seas.buttons + ' buttons');
  ok('and the sections it cannot fill are put away', seas.open === 0, seas.open + ' left open');

  /* Who won a season, and where everybody finished in it, are in the file:
     the sheet is asked only for the points behind them. The failure path
     used to wipe both and say the champion was "-", which is not something
     this site does not know. The season open here is the current one, whose
     champion is named but whose final table is not on record yet. */
  const cur = await pg.evaluate(() => ({
    champ: document.getElementById('sp-champ').textContent.trim(),
    hidden: !!document.getElementById('sp-known').hidden,
  }));
  ok('but still names the champion it knew all along', cur.champ === 'Nino', cur.champ);
  ok('and offers no final table for a season with none on record', cur.hidden, 'shown');

  await pg.evaluate(() => showSeason(2024));
  await pg.waitForTimeout(4200);
  const knew = await pg.evaluate(() => ({
    champ: document.getElementById('sp-champ').textContent.trim(),
    rows: [...document.querySelectorAll('.sk-row')].map(a => [
      a.querySelector('.sk-p').textContent, a.querySelector('b').textContent, a.getAttribute('href')]),
  }));
  ok('a season that is on record keeps its champion too', knew.champ === 'Mili', knew.champ);
  ok('and lists where everybody finished, each opening his own page',
     knew.rows.length === 6 && knew.rows[0][0] === '1' && knew.rows[0][1] === 'Mili'
       && knew.rows.every(r => r[2] === '#player-' + encodeURIComponent(r[1])),
     JSON.stringify(knew.rows.map(r => r[0] + r[1])));
  await pg.evaluate(() => showDraws());
  await pg.waitForTimeout(4200);
  const draw = await pg.evaluate(() => ['orderSelect', 'tournPool']
    .map(i => (document.querySelector('#' + i + ' .comp-loading') || {}).textContent || ''));
  ok('the draws page admits the failure', draw.every(t => /could not load/i.test(t)));

  /* A draw button with nothing to draw from was a live gold button that did
     nothing a reader could see, and pressing it answered "Select at least
     two competitors", which blames him for an outage and asks for something
     he cannot do. The three draws that need the sheet are turned off while
     their pool is empty; the group draw needs no sheet and stays on. */
  const buttons = await pg.evaluate(() => {
    const st = i => { const b = document.getElementById(i); return b ? !!b.disabled : null; };
    return { ord: st('ordDraw'), pair: st('pairDraw'), tourn: st('tournDraw'), group: st('drawBtn') };
  });
  ok('a draw with nothing to draw from is turned off',
     buttons.ord === true && buttons.pair === true && buttons.tourn === true,
     JSON.stringify(buttons));
  ok('and the draw that needs no sheet stays on', buttons.group === false);
  const said = await pg.evaluate(() => {
    const b = document.getElementById('ordDraw');
    b.disabled = false; b.click();
    return (document.getElementById('ordResult') || {}).innerText || '';
  });
  ok('and pressing it anyway blames the sheet, not the reader',
     /did not load/i.test(said) && !/select at least/i.test(said), said.slice(0, 54));


  /* and a retry must ask again without throwing the page away */
  let navs = 0;
  pg.on('framenavigated', () => navs++);
  const before = navs;
  /* the first one in the document may well be on a page that is hidden */
  const clicked = await pg.evaluate(() => {
    const b = [...document.querySelectorAll('.retry-live')]
      .find(e => e.getBoundingClientRect().width > 0);
    if (!b) return false;
    b.click();
    return true;
  });
  await pg.waitForTimeout(600);
  ok('a retry asks again in place', clicked && navs === before);

  /* The draws page has four panels and only the first was ever looked at.
     Each one is opened and asked the same question: does it say anything at
     all, or is it another heading over nothing. */
  const panels = await pg.evaluate(async () => {
    const out = [];
    const tabs = [...document.querySelectorAll('.draw-tab')];
    for (const tb of tabs) {
      tb.click();
      await new Promise(r => setTimeout(r, 350));
      const name = tb.dataset.panel;
      /* the panel itself, not the page around it: measuring the page would
         let an empty panel pass on its neighbours' words */
      const pane = document.getElementById('panel-' + name);
      out.push({ name,
        open: !!pane && !pane.hidden,
        words: pane ? (pane.innerText || '').trim().length : -1 });
    }
    return out;
  });
  ok('every draws panel opens and says something',
     panels.length === 4 && panels.every(p => p.open && p.words > 20),
     panels.map(p => `${p.name}:${p.words}`).join(' '));

  /* Pressing a draw button with nothing to draw must neither throw nor
     contradict the panel it sits in. */
  const pressed = await pg.evaluate(async () => {
    const out = [];
    for (const [tab, btn] of [['order', 'ordDraw'], ['pairs', 'pairDraw'], ['tourn', 'tournDraw']]) {
      const tb = document.querySelector(`.draw-tab[data-panel="${tab}"]`);
      if (tb) tb.click();
      await new Promise(r => setTimeout(r, 250));
      const b = document.getElementById(btn);
      if (b && !b.disabled) b.click();
      await new Promise(r => setTimeout(r, 300));
      out.push((document.getElementById('panel-' + tab).innerText || '').toLowerCase());
    }
    return out;
  });
  ok('no draw button claims the league is empty when nothing loaded',
     pressed.every(txt => !/no unplayed/.test(txt)));

  /* The ones above were found one at a time by looking. This finds the rest
     on its own: every container the code fills, checked for being left as a
     hole with nothing in it, on the page it belongs to. A block with no words
     tells the visitor nothing at all, which is the fault this whole group is
     about. */
  /* The list of containers is read out of the page rather than written here,
     because a hand-kept list is the thing that lets the next hole through:
     Team of the Season was missed for exactly that reason. */
  const src = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const FILLED = [...new Set([
    ...[...src.matchAll(/getElementById\("([a-z0-9-]+)"\)\s*\.(?:innerHTML|textContent)/g)].map(m => m[1]),
    ...[...src.matchAll(/\b(?:put|fail)\("([a-z0-9-]+)"/g)].map(m => m[1]),
    ...[...src.matchAll(/,\s*"([a-z0-9-]+)"\s*(?:,\s*\{[^)]*\})?\)/g)].map(m => m[1]),
    /* some are filled through a local, const el = getElementById("latest") */
    ...[...src.matchAll(/getElementById\("([a-z0-9-]+)"\)/g)].map(m => m[1]),
  ])].filter(id => new RegExp('id="' + id + '"').test(src));

  const holes = [];
  for (const entry of PAGES) {
    const [name] = entry;
    await open(pg, entry);
    const found = await pg.evaluate(fills => {
      return fills.filter(id => {
        const e = document.getElementById(id);
        if (!e || e.tagName === 'INPUT') return false;   /* a box to type in starts empty */
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        if (e.hidden || cs.display === 'none' || cs.visibility === 'hidden') return false;
        if (!(r.width > 0 || e.offsetParent)) return false;   /* on a hidden page */
        if ((e.innerText || '').trim()) return false;
        return !e.querySelector('img,svg,canvas');            /* a picture is content */
      });
    }, FILLED);
    found.forEach(id => holes.push(`${name}/${id}`));
  }
  ok('no container is left as a silent hole', holes.length === 0, holes.join(', '));
  await pg.close();
}

/* ---- offline: the installed app opens, and never serves a stale page ---- */
async function checkOffline(ctx) {
  group('offline');
  const c = await ctx.browser.newContext();
  const pg = await c.newPage();
  await pg.goto(ctx.base);
  await pg.waitForTimeout(3000);
  const active = await pg.evaluate(async () =>
    !!(await navigator.serviceWorker.getRegistration())?.active);
  ok('the service worker takes over', active);
  await c.setOffline(true);
  let opened = true;
  try { await pg.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }); }
  catch (e) { opened = false; }
  const hero = opened && await pg.evaluate(() => !!document.querySelector('.hero-logo'));
  ok('it opens with no network at all', opened && hero);
  await c.setOffline(false);
  /* the counterpart: a published change must still arrive at once */
  ctx.marker = 'CHECK-MARKER-' + Date.now();
  ctx.swap = true;
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await pg.waitForTimeout(400);
  const served = await pg.evaluate(() => document.documentElement.dataset.check || '');
  ok('a published change is not served stale', served === ctx.marker, served || '(the old page)');
  ctx.swap = false;

  /* Everything of ours that is not the page is a file that changes only
     when the site is published, and under network first every one of them
     was asked for again on every visit: a third of a megabyte of player
     positions, every time, on a phone. The page stays network first. */
  ctx.count = true;
  ctx.counted = {};
  await pg.reload({ waitUntil: 'load' });
  await pg.waitForTimeout(5000);
  ctx.counted = {};
  await pg.reload({ waitUntil: 'load' });
  await pg.waitForTimeout(5000);
  const again = Object.assign({}, ctx.counted);
  ctx.count = false;
  const bytes = o => Object.values(o).reduce((n, v) => n + v, 0);
  const asked = Object.keys(again).filter(k => k !== '/index.html' && k !== '/sw.js' &&
    /* asked for first on purpose: see sw.js, and Pascal Groß */
    !/^\/(faces\/|crests\/(index|nations)\.txt)/.test(k));
  ok('a visit after the first asks for the page and nothing else',
     asked.length === 0,
     (asked.join(', ') || 'only the page') + ', ' + Math.round(bytes(again) / 1024) + 'KB');
  ctx.swap = false;
  await c.close();
}

/* ---- tactics: the grid rules the game itself imposes ---- */
/* The dropdown is gone: a plan is opened by its card, the way a visitor
   opens one, and the checks go the same way. */
async function pickPlan(pg, id) {
  await pg.evaluate(i => {
    const c = document.querySelector('.tc-card[data-id="' + i + '"]');
    if (c) c.click(); else if (window.tacticsIndex) window.tacticsIndex();
  }, id);
  await pg.waitForTimeout(60);
}

async function checkTactics(ctx) {
  group('tactics');
  const pg = await ctx.newPage({ viewport: { width: 1280, height: 1000 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await pg.goto(ctx.base);
  await pg.evaluate(() => showTactics());
  await pg.waitForTimeout(500);
  const ids = await pg.evaluate(() =>
    [...document.querySelectorAll('.tc-card')].map(c => c.dataset.id));
  ok('every plan is listed', ids.length >= 7, `${ids.length} plans`);
  /* There were two ways to pick a plan, a dropdown and the cards, which is
     one way too many: two controls for one choice, each able to disagree
     with the other about what is open. */
  const one = await pg.evaluate(() => document.querySelectorAll('#tc-plan, .tc-top select[id="tc-plan"]').length);
  ok('and there is one way of picking one', one === 0, one + ' dropdowns left');

  /* The page used to open on a sentence telling you to pick one of seven
     plans it would not name, which is a menu with the menu left off. */
  const index = await pg.evaluate(() => {
    const cards = [...document.querySelectorAll('.tc-card')];
    return { n: cards.length,
      named: cards.filter(c => (c.querySelector('b').textContent || '').trim().length > 2).length,
      shaped: cards.filter(c => /\d-\d/.test(c.querySelector('.tcc-shape').textContent || '')).length,
      ids: cards.map(c => c.dataset.id) };
  });
  ok('and the page itself lays them out before you pick one',
     index.n === ids.length && index.named === index.n && index.shaped === index.n,
     `${index.n} cards, ${index.named} named, ${index.shaped} with a shape`);
  ok('in the order the list has them', index.ids.join() === ids.join(),
     index.ids.slice(0, 3).join());
  const picked = await pg.evaluate(async () => {
    document.querySelector('.tc-card').click();
    await new Promise(r => setTimeout(r, 400));
    return { on: (document.querySelector('.tc-card.on') || {}).dataset?.id,
             gone: !!document.getElementById('tc-index').hidden,
             back: !document.getElementById('tc-back').hidden,
             body: !document.querySelector('#tc-body').hidden };
  });
  ok('picking one opens it and marks the card you came from',
     picked.on === index.ids[0] && picked.gone && picked.body && picked.back,
     JSON.stringify(picked));
  const back = await pg.evaluate(async () => {
    document.getElementById('tc-back').click();
    await new Promise(r => setTimeout(r, 300));
    return { shown: !document.getElementById('tc-index').hidden,
             hidden: !!document.getElementById('tc-back').hidden };
  });
  ok('and the way back brings them out again', back.shown && back.hidden, JSON.stringify(back));
  let zoneBad = 0, flankBad = 0, countBad = 0, slots = 0;
  for (const id of ids) {
    await pickPlan(pg, id);
    await pg.waitForTimeout(220);
    const r = await pg.evaluate(() => {
      const chk = document.getElementById('tc-check').innerText;
      const rows = [...document.querySelectorAll('.tc-pl')];
      const F = ['LB', 'RB', 'LMF', 'RMF', 'LWF', 'RWF'];
      const byShape = [{}, {}, {}];
      document.querySelectorAll('#tc-rows>div').forEach(row => {
        [...row.querySelectorAll('.tc-code')].forEach((c, i) => {
          const pos = c.textContent.split(' ')[0];
          if (i < 3) (byShape[i][pos] = byShape[i][pos] || []).push(1);
        });
      });
      const doubled = byShape.some(s => F.some(p => (s[p] || []).length > 1));
      const fluid = document.querySelectorAll('.tc-fig').length;
      return { passed: /passed/i.test(chk), n: rows.length, doubled, fluid };
    });
    if (!r.passed) zoneBad++;
    if (r.doubled) flankBad++;
    /* eleven men on every pitch the plan draws: three for a fluid formation,
       one for the two read off a Game Plan screen */
    if (r.n !== r.fluid * 11) countBad++;
    slots += r.n;
  }
  ok('the zone check passes for every plan', zoneBad === 0, `${zoneBad} failing`);
  ok('no flank position is held twice', flankBad === 0);
  ok('every pitch carries eleven men', countBad === 0, `${slots} badges drawn`);
  ok('the tactics page throws nothing', errs.length === 0, errs[0] || '');

  /* No badge may sit on top of another: two men at the game's own minimum
     distance have less pitch between them than a badge used to want. */
  let over = 0, worst = '';
  for (const id of ids) {
    await pickPlan(pg, id);
    await pg.waitForTimeout(1400);               // let the walk-in finish
    const hit = await pg.evaluate(() => {
      const bad = [];
      document.querySelectorAll('#tc-pitches svg').forEach(svg => {
        const rects = [...svg.querySelectorAll('.tc-pl rect:not([stroke])')];
        for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i].getBoundingClientRect(), b = rects[j].getBoundingClientRect();
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 0.5 && oy > 0.5) bad.push(Math.round(ox));
        }
      });
      return bad;
    });
    if (hit.length) { over += hit.length; worst = `${id}: ${hit.length} pairs`; }
  }
  ok('no position badge covers another', over === 0, worst);

  /* A name has to sit against its own badge, and on nothing else. It used to
     drop a line at a time with a hairline drawn down to it, which cleared the
     other names but not the other badges, and a name that far from its badge
     needs a line to say whose it is. Now it goes under the badge, or beside
     it, and this is the check that nothing lands on anything. */
  let nameHit = 0, nameWorst = '';
  for (const id of ids) {
    await pickPlan(pg, id);
    await pg.waitForTimeout(1400);
    const bad = await pg.evaluate(() => {
      const out = [];
      document.querySelectorAll('#tc-pitches .tc-fig').forEach(f => {
        const items = [];
        f.querySelectorAll('.tc-pl').forEach(g => {
          const r = g.querySelector('rect:not([stroke])'), ts = g.querySelectorAll('text');
          if (r) items.push({ t: 'badge', r: r.getBoundingClientRect(), s: ts[0] ? ts[0].textContent : '' });
          if (ts[1]) items.push({ t: 'name', r: ts[1].getBoundingClientRect(), s: ts[1].textContent });
        });
        for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
          if (items[i].t === 'badge' && items[j].t === 'badge') continue;   // has its own check
          const a = items[i].r, b = items[j].r;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 1 && oy > 1) out.push(items[i].s + ' / ' + items[j].s);
        }
      });
      return out;
    });
    if (bad.length) { nameHit += bad.length; nameWorst = id + ': ' + bad[0]; }
  }
  ok('no name lands on a badge or another name', nameHit === 0, nameWorst);
  ok('no name is joined to its badge by a line',
     (await pg.evaluate(() => document.querySelectorAll('#tc-pitches .tc-pl line').length)) === 0);

  /* The second and third pitches lay their eleven out in the kick-off shape
     and walk them into position the first time they come onto the screen. */
  await pg.setViewportSize({ width: 1180, height: 1400 });
  await pickPlan(pg, 'paunovic-srb');
  await pg.waitForTimeout(250);
  const OUT = g => { const m = getComputedStyle(g).transform;
    return !!m && m !== 'none' && !/matrix\(1, 0, 0, 1, 0, 0\)/.test(m); };
  const moving = await pg.evaluate(t => [...document.querySelectorAll('#tc-pitches .tc-fig')]
    .map(f => [...f.querySelectorAll('.tc-pl')].filter(eval('(' + t + ')')).length), OUT.toString());
  await pg.waitForTimeout(1400);
  const stillMoving = await pg.evaluate(t => [...document.querySelectorAll('#tc-pitches .tc-pl')]
    .filter(eval('(' + t + ')')).length, OUT.toString());
  ok('the kick-off pitch stands still', moving[0] === 0);
  ok('the other two walk their men in', moving[1] > 0 && moving[2] > 0, moving.join(' / '));
  ok('and everybody has arrived a second later', stillMoving === 0, stillMoving + ' still out');
  const lab = await pg.evaluate(() => [...document.querySelectorAll('#tc-pitches .tc-fig')]
    .map(f => [...f.querySelectorAll('.tc-pl')].map(g => g.querySelector('text').textContent).join(' ')));
  ok('they are relettered on arrival', lab[1] !== lab[0], lab[1] === lab[0] ? 'same as the kick-off' : 'ok');
  /* Tapping a man sends that one back to his kick-off spot and walks him in
     again, and leaves the other ten where they are. */
  const whoWalks = async i => {
    await pg.click(`#tc-pitches .tc-fig[data-key="b"] .tc-pl[data-i="${i}"] rect`);
    await pg.waitForTimeout(240);
    const w = await pg.evaluate(t => [...document.querySelectorAll('#tc-pitches .tc-fig')].map(f =>
      [...f.querySelectorAll('.tc-pl')].filter(eval('(' + t + ')'))
        .map(g => g.getAttribute('aria-label').split(',')[0])), OUT.toString());
    await pg.waitForTimeout(1200);
    return w;
  };
  const w4 = await whoWalks(4), w7 = await whoWalks(7);
  const flat = a => a.flat();
  ok('tapping a man walks that one and nobody else',
     flat(w4).length === 1 && flat(w7).length === 1 && flat(w4)[0] !== flat(w7)[0],
     flat(w4).concat(flat(w7)).join(' then '));
  ok('and the kick-off pitch he was tapped on stays put',
     w4[0].length === 0 && w7[0].length === 0);
  ok('and everything settles again',
     (await pg.evaluate(t => [...document.querySelectorAll('#tc-pitches .tc-pl')]
        .filter(eval('(' + t + ')')).length, OUT.toString())) === 0);

  /* On a phone the three pitches are one row you flick through, so a pitch
     waits until it is reached and does it again every time it is flicked
     back to. */
  await pg.setViewportSize({ width: 390, height: 844 });
  await pickPlan(pg, 'flick-433');
  await pg.waitForTimeout(1800);
  const held = () => pg.evaluate(() => [...document.querySelectorAll('#tc-pitches .tc-fig')]
    .map(f => [...f.querySelectorAll('.tc-pl')].some(g => !!g.style.transform)));
  const flick = async n => { await pg.evaluate(i => {
      const b = document.getElementById('tc-pitches'); b.scrollLeft = b.clientWidth * i; }, n);
    await pg.waitForTimeout(1600); };
  const first = await held();
  await flick(1); const seen = await held();
  await flick(0); const rearmed = await held();
  await flick(1); const again = await held();
  ok('on a phone a pitch you have not reached waits',
     first[0] === false && first[1] === true && first[2] === true, JSON.stringify(first));
  ok('and walks its men in once it is flicked to', seen[1] === false, JSON.stringify(seen));
  ok('flicking away arms it again', rearmed[1] === true, JSON.stringify(rearmed));
  ok('and it walks them in every time you flick back', again[1] === false, JSON.stringify(again));
  await pg.setViewportSize({ width: 1180, height: 1400 });
  await pg.close();
  /* On paper. The three formations are a swipe-across carousel on a narrow
     screen, and a sheet of A4 is narrow: the row was wider than the page
     and two of the three were off the edge of it, so a page that says
     three formations printed one. */
  {
    const paper = await ctx.newPage({ viewport: { width: 718, height: 1048 },
                                      serviceWorkers: 'block' });
    await paper.goto(ctx.base + '#tactics');
    await paper.waitForTimeout(3000);
    await paper.evaluate(() => document.querySelectorAll('.tc-card')[0].click());
    await paper.waitForTimeout(1500);
    await paper.emulateMedia({ media: 'print' });
    await paper.waitForTimeout(500);
    const sheet = await paper.evaluate(() => {
      const box = document.getElementById('tc-pitches');
      const r = box.getBoundingClientRect();
      const figs = [...box.children].map(e => {
        const f = e.getBoundingClientRect();
        return { w: Math.round(f.width), h: Math.round(f.height),
                 inside: f.left >= r.left - 1 && f.right <= r.right + 1 };
      });
      return { figs, stacked: Math.round(r.height) > 3 * (figs[0] ? figs[0].h : 0) - 40 };
    });
    await paper.emulateMedia({ media: 'screen' });
    await paper.close();
    ok('all three formations are on the paper, none off the edge of it',
       sheet.figs.length === 3 && sheet.figs.every(f => f.inside && f.w > 300 && f.h > 300) &&
       sheet.stacked, JSON.stringify(sheet.figs));
  }

  /* The column names were given an opaque dark bar so they could stay put
     while a long table is scrolled. On paper that is a block of ink. */
  {
    const paper = await ctx.newPage({ viewport: { width: 718, height: 1048 },
                                      serviceWorkers: 'block' });
    await serveFakeSheet(paper);
    await paper.goto(ctx.base + '#season');
    await paper.waitForTimeout(5000);
    await paper.emulateMedia({ media: 'print' });
    await paper.waitForTimeout(400);
    const ink = await paper.evaluate(() => {
      const lum = c => { const [r, g, b] = (c.match(/\d+/g) || [0, 0, 0]).map(Number);
        const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      return [...document.querySelectorAll('.page:not([hidden]) thead th')].slice(0, 6)
        .map(e => { const cs = getComputedStyle(e);
          return { bg: +lum(cs.backgroundColor).toFixed(2), ink: +lum(cs.color).toFixed(2),
                   pos: cs.position }; });
    });
    await paper.emulateMedia({ media: 'screen' });
    await paper.close();
    ok('and a table prints its column names on white, not on a block of ink',
       ink.length > 0 && ink.every(c => c.bg > 0.7 && c.ink < 0.2 && c.pos === 'static'),
       JSON.stringify(ink.slice(0, 2)));
  }

}

/* ---- code: what only a parser can see ---- */
async function checkCode(ctx) {
  group('code');
  let acorn;
  try { acorn = await import('/opt/npm-tools/node_modules/acorn/dist/acorn.mjs'); }
  catch (e) {
    try { acorn = await import('acorn'); }
    catch (e2) { ok('a parser is available', false, 'install acorn to run this group'); return; }
  }
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const dupes = [];
  for (const src of blocks) {
    let tree;
    try { tree = acorn.parse(src, { ecmaVersion: 'latest' }); }
    catch (e) { ok('every script block parses as a program', false, e.message.slice(0, 70)); continue; }
    /* One pass per scope: a function declared twice where the same scope can
       see both means the later body silently replaces the earlier, and every
       call in the file goes to one of them. Counting braces instead of
       parsing accused three honest pairs that live in scopes of their own. */
    const scan = (body, where) => {
      const here = new Map();
      const walk = (node, top) => {
        if (!node || typeof node.type !== 'string') return;
        if (node.type === 'FunctionDeclaration' && node.id && top) {
          const n = node.id.name;
          if (here.has(n)) dupes.push(n);
          here.set(n, true);
        }
        const nested = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'];
        for (const k of Object.keys(node)) {
          const v = node[k];
          const list = Array.isArray(v) ? v : [v];
          for (const c of list) {
            if (!c || typeof c.type !== 'string') continue;
            if (nested.includes(c.type)) { scan(c.body && c.body.body ? c.body.body : [], n => n); walk(c, false); }
            else walk(c, top);
          }
        }
      };
      for (const st of body) walk(st, true);
    };
    scan(tree.body, 'top');
  }
  ok('no function is declared twice where both can be seen',
     dupes.length === 0, [...new Set(dupes)].slice(0, 4).join(', '));
}

/* ------------------------------------------------------------------ */
const want = process.argv.slice(2).filter(a => !a.startsWith('-'));

/* ---- the ideal eleven: where a man stands across the pitch ---- */
/* The eleven is worked out from the season's tournaments, which come off a
   sheet this harness cannot reach, so the shapes are fed in here by hand.
   That is the better test anyway: it covers the lines a real season may not
   produce for months, and it gives the same answer every time. */
const XI_SHAPES = {
  '4-4-2': [['LWF', 'CF'], ['LMF', 'CMF', 'CMF', 'RMF'], ['LB', 'CB', 'CB', 'RB'], ['GK']],
  '4-3-3': [['LWF', 'CF', 'RWF'], ['CMF', 'CMF', 'DMF'], ['LB', 'CB', 'CB', 'RB'], ['GK']],
  '3-5-2': [['CF', 'SS'], ['LMF', 'CMF', 'DMF', 'CMF', 'RMF'], ['CB', 'CB', 'CB'], ['GK']],
  'all centre': [['CF', 'SS'], ['CMF', 'CMF', 'CMF', 'AMF'], ['CB', 'CB', 'CB', 'CB'], ['GK']],
  'one winger': [['CF', 'SS'], ['LMF', 'CMF', 'CMF'], ['LB', 'CB', 'CB', 'RB'], ['GK']],
  'no right back': [['CF', 'SS'], ['LMF', 'CMF', 'CMF', 'RMF'], ['LB', 'CB', 'CB', 'CB'], ['GK']],
};
const WIDE_L = ['LB', 'LMF', 'LWF'], WIDE_R = ['RB', 'RMF', 'RWF'];

async function checkEleven(ctx) {
  group('ideal eleven');
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  const measure = async (shapes, wideL, wideR) => pg.evaluate(([SH, WL, WR]) => {
    const LINE = { GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF', DMF: 'MF', CMF: 'MF', LMF: 'MF',
                   RMF: 'MF', AMF: 'MF', LWF: 'FW', RWF: 'FW', SS: 'FW', CF: 'FW' };
    const NM = ['Kostić', 'Mitrović', 'Tadić', 'Gudelj', 'Lučić', 'Ilić',
                'Terzić', 'Pavlović', 'Milenković', 'Živković', 'Vanja'];
    const host = document.getElementById('sp-tots');
    const out = {};
    for (const [name, lines] of Object.entries(SH)) {
      let i = 0;
      const mk = pes => ({ name: NM[i++ % NM.length], slot: LINE[pes], pes,
                           g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7.8 });
      const rows = lines.map(l => l.map(mk));
      /* the two ends come out of xiRows itself, through a shape with only
         two lines in it, so this harness cannot drift from the page */
      const ends = xiRows(['GK', 'DF', 'DF'].map(s => ({ name: 'E' + Math.random(), slot: s,
        g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 })), () => 0).depths;
      const TOP = ends[0], BOT = ends[ends.length - 1];
      const n = rows.length;
      const depths = rows.map((r, k) => n < 2 ? 50 : TOP - (TOP - BOT) * k / (n - 1));
      host.innerHTML = xiPitchHtml({ rows, depths, formation: '' }, p => xiDotHtml(p, false, ''));
      const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
      const men = [...document.querySelectorAll('.xi-player')].map(e => {
        const b = e.getBoundingClientRect(), n = e.querySelector('.xi-nm').getBoundingClientRect();
        return { pes: e.dataset.pes, box: b, name: n,
                 at: ((b.left + b.width / 2) - pit.left) / pit.width * 100 };
      });
      /* the pes is not on the element, so read the order back off the shape */
      let k = 0;
      lines.forEach(l => l.forEach(pes => { if (men[k]) men[k].pes = pes; k++; }));
      let overlap = 0;
      for (let a = 0; a < men.length; a++) for (let b = a + 1; b < men.length; b++) {
        const A = men[a].name, B = men[b].name;
        if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 &&
            Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) overlap++;
      }
      const off = men.filter(m => m.box.left < pit.left - 2 || m.box.right > pit.right + 2 ||
                                  m.name.bottom > pit.bottom + 1 || m.box.top < pit.top - 2).length;
      out[name] = {
        overlap, off,
        wide: men.filter(m => WL.includes(m.pes)).map(m => Math.round(m.at))
          .concat(men.filter(m => WR.includes(m.pes)).map(m => Math.round(m.at))),
        middle: men.filter(m => m.pes !== 'GK' && !WL.includes(m.pes) && !WR.includes(m.pes))
          .map(m => Math.round(m.at)),
        gk: men.filter(m => m.pes === 'GK').map(m => Math.round(m.at)),
      };
    }
    return out;
  }, [shapes, wideL, wideR]);

  for (const [w, h, tag] of [[1180, 1400, 'desktop'], [390, 844, 'phone']]) {
    await pg.setViewportSize({ width: w, height: h });
    await pg.goto(ctx.base + '#bestxi');   // the pitch lives on its own page now
    await pg.waitForTimeout(w > 800 ? 1200 : 1200);
    /* The pitch measured below is the first on the page, and the front page
       draws one of its own, hidden here, as soon as the sheet is read. */
    await pg.evaluate(() => { const e = document.getElementById('ov-pitch'); if (e) e.remove();
      window.seasonSections = () => {};
      document.getElementById('season-page').classList.remove('busy');
      document.getElementById('sec-tots').hidden = false; });
    const r = await measure(XI_SHAPES, WIDE_L, WIDE_R);
    const all = Object.entries(r);
    ok(`${tag}: no two names on the eleven overlap`,
       all.every(([, v]) => v.overlap === 0),
       (all.find(([, v]) => v.overlap) || [''])[0]);
    ok(`${tag}: nobody is drawn off the pitch`,
       all.every(([, v]) => v.off === 0),
       (all.find(([, v]) => v.off) || [''])[0]);
    /* Whatever a line is made of, it is the same width either side of the
       halfway line. Two tries at this hung a line off to one side: first by
       giving it a width counted off its central men only, then by stretching
       one end of it out to a touchline the other end had no man for. */
    const mirror = await pg.evaluate(() => {
      const mk = pes => ({ name: 'X', slot: 'DF', pes, g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
      const out = {};
      [['LB','CB','CB','CB'], ['CB','CB','CB','RB'], ['LB','CB','CB','RB'],
       ['LWF','CF'], ['LMF','CMF','CMF'], ['CMF','CMF','CMF'],
       ['LMF','CMF','DMF','CMF','RMF'], ['CB','CB','CB']].forEach(l => {
        out[l.join('-')] = xiSpread(l.map(mk)).map(x => Math.round(x * 10) / 10);
      });
      return out;
    });
    const off = Object.entries(mirror).filter(([, v]) =>
      v.some((x, i) => Math.abs(x + v[v.length - 1 - i] - 100) > 0.6));
    ok(`${tag}: every line is the same width either side of the middle`,
       off.length === 0, off.map(([k, v]) => k + ':' + v.join('/')).join(' '));
    /* A flank man is the outermost man of his line on his side. How far out
       that is depends on the width the line is given, so this is an order
       and not a number: the point is that nobody stands outside him. */
    const ends = Object.entries(mirror).filter(([k, v]) => {
      const pos = k.split('-');
      return pos.some((p, i) =>
        (/^L/.test(p) && v.some((x, j) => j !== i && x < v[i])) ||
        (/^R/.test(p) && v.some((x, j) => j !== i && x > v[i])));
    });
    ok(`${tag}: a flank man stands at the end of his line`,
       ends.length === 0, ends.map(([k, v]) => k + ':' + v.join('/')).join(' '));
    ok(`${tag}: a line held on both flanks reaches both touchlines`,
       mirror['LB-CB-CB-RB'][0] <= 12 && mirror['LB-CB-CB-RB'][3] >= 88,
       mirror['LB-CB-CB-RB'].join('/'));
    ok(`${tag}: the keeper stands in his goal`, all.every(([, v]) => v.gk.every(x => x > 44 && x < 56)));
    /* A midfield three is three central midfielders, not a winger on each
       side of one: the old layout spread every line over a width that grew
       with the number of men in it and put the outer two on the touchlines. */
    const three = await pg.evaluate(() => {
      const mk = pes => ({ name: 'X', slot: 'MF', pes, g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
      const sp = n => xiSpread(Array.from({length: n}, () => mk('CMF'))).map(x => Math.round(x));
      return { two: sp(2), three: sp(3), four: sp(4) };
    });
    ok(`${tag}: a midfield three keeps off the touchlines`,
       three.three[0] >= 20 && three.three[2] <= 80, three.three.join('/'));
    ok(`${tag}: and a pair stays near the middle`,
       three.two[0] >= 28 && three.two[1] <= 72, three.two.join('/'));
    /* and a line of four is a line of four even when nobody in it is a right
       back, which is what left the right of the pitch empty */
    ok(`${tag}: a back four spans the pitch with no right back`,
       Math.max(...r['no right back'].wide.concat(r['no right back'].middle)) >= 84,
       JSON.stringify(r['no right back'].middle));
  }
  /* Up the pitch: the attack as high as it goes, the keeper as deep, and
     equal distances between whatever lines a formation has. The depths used
     to be fixed numbers with the gap from midfield to defence almost twice
     the one from the attack to midfield. These come out of xiRows itself. */
  const depth = await pg.evaluate(() => {
    const mk = slot => ({ name: 'Nobody' + Math.random(), slot, g: [0,0,0,0,0,0,0,0],
                          apps: 1, points: 0, cl: {}, rating: 7 });
    const xi = ['GK'].concat(Array(4).fill('DF'), Array(4).fill('MF'), Array(2).fill('FW')).map(mk);
    const d = xiRows(xi, () => 0).depths;
    return { d, gaps: d.slice(1).map((v, i) => Math.round((d[i] - v) * 10) / 10) };
  });
  ok('the lines are evenly spaced up the pitch',
     depth.gaps.every(g => Math.abs(g - depth.gaps[0]) < 0.6), depth.gaps.join(' / '));
  ok('the attack stands at the top of the pitch', depth.d[0] >= 88, String(depth.d[0]));
  /* as deep as his own name allows: it hangs under his shirt like everyone
     else's, and the pitch has to hold it */
  ok('and the keeper at the bottom of it',
     depth.d[depth.d.length - 1] <= 13, String(depth.d[depth.d.length - 1]));

  /* Every name hangs under its own badge. The keeper's sat above his shirt
     for a while so that he could stand on his goal line, and one man
     labelled the other way round reads as a mistake; he comes up by exactly
     the room his name needs instead. A name long enough to wrap was the one
     thing that could still push a badge past the goal line, so the deepest
     line keeps its name on one line. */
  for (const [w, h, tag] of [[1180, 1400, 'desktop'], [390, 844, 'phone']]) {
    await pg.setViewportSize({ width: w, height: h });
    const r = await pg.evaluate(() => {
      const NM = ['Đorđević Petrović', 'Terzić', 'Pavlović', 'Milenković', 'Živković',
                  'Gudelj', 'Lučić', 'Ilić', 'Kostić', 'Mitrović', 'Tadić'];
      let i = 0;
      const mk = slot => ({ name: NM[i++], slot, g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7.8 });
      const xi = ['GK'].concat(Array(4).fill('DF'), Array(4).fill('MF'), Array(2).fill('FW')).map(mk);
      const XR = xiRows(xi, () => 0);
      document.getElementById('sp-tots').innerHTML = xiPitchHtml(XR, p => xiDotHtml(p, false, ''));
      const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
      const men = [...document.querySelectorAll('.xi-player')].map(e => {
        const n = e.querySelector('.xi-nm').getBoundingClientRect();
        const d = e.querySelector('.xi-dot').getBoundingClientRect();
        return { under: n.top > d.top, over: Math.round(Math.max(n.bottom - pit.bottom,
                 pit.left - n.left, n.right - pit.right, pit.top - d.top)) };
      });
      return { under: men.every(m => m.under), worst: Math.max(...men.map(m => m.over)) };
    });
    ok(`${tag}: every name hangs under its own badge`, r.under);
    ok(`${tag}: and a name long enough to wrap still stays on the pitch`,
       r.worst <= 0, r.worst + 'px over');
  }

  /* Which side a man plays on is his own, and does not stop being true
     because the eleven picked him in another line. The lookup used to ask
     only for a position belonging to the line he was picked in, so a left
     midfielder among the defenders came back empty and stood in the middle
     of the back four as a plain centre back. */
  const across = await pg.evaluate(() => {
    loadPesPositions();
    const mk = (n, slot) => ({ name: n, slot, g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
    const xi = [mk('Vanja', 'GK'),
      mk('Cucurella', 'DF'), mk('Pavlović', 'DF'), mk('Milenković', 'DF'), mk('Veljković', 'DF'),
      mk('Gudelj', 'MF'), mk('Lučić', 'MF'), mk('Ilić', 'MF'),
      mk('Kostić', 'FW'), mk('Mitrović', 'FW'), mk('Tadić', 'FW')];
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML = xiPitchHtml(XR, p => xiDotHtml(p, false, p.pes || '?'));
    const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
    const him = [...document.querySelectorAll('.xi-player')]
      .find(e => e.querySelector('.xi-nm').textContent === 'Cucurella');
    const b = him.getBoundingClientRect();
    return { inList: pesPos('Cucurella', null), byLine: pesPos('Cucurella', 'DF'),
             at: Math.round((b.left + b.width / 2 - pit.left) / pit.width * 100),
             says: him.getAttribute('title') };
  });
  /* Five hundred of the men in the list are under one name only, with no
     initial, so every form of theirs that carries one used to miss. And the
     whole list is read back in the form a sheet would write it. */
  /* Surname first, "Cucurella M.", is not supported and cannot be: reaching
     it means dropping the last token of a name, which is the forename trap.
     A name that leads with its surname is left unmatched on purpose. */
  /* The list holds every player in the game under the name the game gives
     him, so the name as written lands straight on him. The two older forms
     stay behind it for a sheet that writes a name its own way. */
  const forms = await pg.evaluate(() => ['CUCURELLA', 'Cucurella', 'M. Cucurella', 'Marc Cucurella']
    .map(f => pesPos(f, null)));
  ok('a man the game keeps under one name is found with an initial too',
     forms.every(f => f === 'LMF'), JSON.stringify(forms));

  /* Every player in the file is read back in the form a sheet would write
     him. A name shared by several men is asked for with the club he plays
     for, which is the only other thing the page knows about him. */
  const bulk = await pg.evaluate(() => {
    let n = 0, bad = 0, first = '';
    Object.keys(PES_DB).forEach(k => {
      PES_DB[k].forEach(r => {
        n++;
        /* two men of one name at one club cannot be parted, and are not
           counted against the lookup for refusing to guess */
        const twinAtOne = PES_DB[k].filter(o => o.c === r.c).length > 1;
        if (twinAtOne) { n--; return; }
        const got = PES_DB[k].length === 1 ? pesPos(k, null) : pesPos(k, null, r.c);
        if (got !== r.p) { bad++; if (!first) first = k + ' (' + r.c + ') ' + r.p + ' -> ' + got; }
      });
    });
    return { n, bad, first };
  });
  ok('every player in the file is found again by his own name',
     bulk.bad === 0, `${bulk.n - bulk.bad}/${bulk.n} ${bulk.first}`);

  /* Six hundred and ninety-three names belong to more than one man. The club
     parts them; without it the answer is refused rather than guessed. */
  const twins = await pg.evaluate(() => ({
    rows: (PES_DB['L MARTINEZ'] || []).map(r => r.p + '@' + r.c),
    inter: pesPos('L. MARTINEZ', null, 'Lombardia NA'),
    ajax: pesPos('L. MARTINEZ', null, 'Ajax'),
    blind: pesPos('L. MARTINEZ', null),
    wrong: pesPos('L. MARTINEZ', null, 'Red Star Belgrade'),
  }));
  ok('two men of one name are both in the file', twins.rows.length === 2, twins.rows.join(' | '));
  ok('and the club tells them apart',
     twins.inter === 'CF' && twins.ajax === 'DMF', twins.inter + ' / ' + twins.ajax);
  ok('with no club, or the wrong one, the answer is refused',
     twins.blind === null && twins.wrong === null,
     String(twins.blind) + ' / ' + String(twins.wrong));

  /* A man the game has never heard of is the plain middle of his own line.
     Michael Kayode and Igor Thiago are not in the 2021 database at all. */
  const unknown = await pg.evaluate(() =>
    ['Michael Kayode', 'Igor Thiago', 'Nobody At All'].map(n => pesPos(n, null)));
  ok('a man the game does not have is left alone',
     unknown.every(u => u === null), JSON.stringify(unknown));

  /* Two men after one flank: the better season wins it, and the one who
     loses it crosses over if the game marks him for the other side. */
  const cross = (a, b) => pg.evaluate(([A, B]) => {
    const mk = (n, slot) => ({ name: n, slot, club: '', g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
    /* listed best first, which is the order the table would have put them in */
    const xi = [mk('Vanja', 'GK'), mk(A, 'DF'), mk(B, 'DF'), mk('V. VAN DIJK', 'DF'), mk('DAVID LUIZ', 'DF'),
      mk('Gudelj', 'MF'), mk('Lučić', 'MF'), mk('Ilić', 'MF'),
      mk('Kostić', 'FW'), mk('Mitrović', 'FW'), mk('Tadić', 'FW')];
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML =
      xiPitchHtml(XR, p => xiDotHtml(p, false, p.pes || PES_PLAIN[p.slot]));
    const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
    const of = n => { const e = [...document.querySelectorAll('.xi-player')]
      .find(x => x.querySelector('.xi-nm').textContent === n);
      const b = e.getBoundingClientRect();
      return { says: e.getAttribute('title'), at: Math.round((b.left + b.width / 2 - pit.left) / pit.width * 100) }; };
    const rb = n => (pesAlt(n, '').find(x => x.p === 'RB') || {}).r || 0;
    return { a: of(A), b: of(B), ra: rb(A), rb: rb(B) };
  }, [a, b]);
  const one = await cross('A. ROBERTSON', 'R. GUERREIRO');
  const two = await cross('R. GUERREIRO', 'A. ROBERTSON');
  ok('two left backs, and only one of them marked for the right',
     one.ra === 0 && one.rb > 0, one.ra + ' / ' + one.rb);
  ok('the better of them keeps the left',
     one.a.says === 'LB' && one.a.at <= 14 && two.a.says === 'LB' && two.a.at <= 14,
     one.a.says + ' ' + one.a.at + '% / ' + two.a.says + ' ' + two.a.at + '%');
  ok('and the other crosses over when the game marks him for it',
     one.b.says === 'RB' && one.b.at >= 86, one.b.says + ' ' + one.b.at + '%');
  ok('or stands in the middle when it does not',
     two.b.says === 'CB' && two.b.at > 20 && two.b.at < 80, two.b.says + ' ' + two.b.at + '%');

  /* Men with no side to them are not after anything of each other's, so
     which way each leans decides the order they stand in, not the table. */
  const leanRun = list => pg.evaluate(L => {
    const mk = (n, slot) => ({ name: n, slot, club: '', g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
    const xi = [mk('Vanja', 'GK')].concat(L.map(n => mk(n, 'DF')),
      [mk('Gudelj', 'MF'), mk('Lučić', 'MF'), mk('Ilić', 'MF'),
       mk('Kostić', 'FW'), mk('Mitrović', 'FW'), mk('Tadić', 'FW')]);
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML =
      xiPitchHtml(XR, p => xiDotHtml(p, false, p.pes || PES_PLAIN[p.slot]));
    const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
    const at = {};
    L.forEach(n => { const e = [...document.querySelectorAll('.xi-player')]
      .find(x => x.querySelector('.xi-nm').textContent === n);
      const b = e.getBoundingClientRect();
      at[n] = Math.round((b.left + b.width / 2 - pit.left) / pit.width * 100); });
    return at;
  }, list);
  const lf = await leanRun(['AYMERIC LAPORTE', 'D. ALABA', 'V. VAN DIJK', 'DAVID LUIZ']);
  const rf = await leanRun(['D. ALABA', 'AYMERIC LAPORTE', 'V. VAN DIJK', 'DAVID LUIZ']);
  ok('four centre backs: the one the game also marks at left back stands left',
     lf['AYMERIC LAPORTE'] <= 14 && rf['AYMERIC LAPORTE'] <= 14,
     lf['AYMERIC LAPORTE'] + '% / ' + rf['AYMERIC LAPORTE'] + '%');
  ok('and the one it marks at right back stands right',
     lf['D. ALABA'] >= 86 && rf['D. ALABA'] >= 86,
     lf['D. ALABA'] + '% / ' + rf['D. ALABA'] + '%');
  ok('with the ones that lean nowhere left inside them',
     lf['V. VAN DIJK'] > 20 && lf['V. VAN DIJK'] < 80 && lf['DAVID LUIZ'] > 20 && lf['DAVID LUIZ'] < 80,
     lf['V. VAN DIJK'] + '% / ' + lf['DAVID LUIZ'] + '%');
  const flat = o => Object.keys(o).sort().map(k => k + ':' + o[k]).join(' ');
  ok('and the order they were listed in does not come into it',
     flat(lf) === flat(rf), flat(lf) + '  vs  ' + flat(rf));

  /* An answer from another line is taken only when it has a side to it.
     A sided one is the whole reason to look outside his line. One with no
     side moves nobody, so the only thing it can do is write a position on a
     badge, and that is the one thing it is most likely to get wrong: the
     list holds an M SANGARE and he is a centre forward, while ours is
     somebody else of that name the game has never heard of. */
  const outside = await pg.evaluate(() => {
    const mk = (n, slot) => ({ name: n, slot, club: '', g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
    const withClub = (n, slot, c) => Object.assign(mk(n, slot), { club: c });
    const xi = [mk('Vanja', 'GK'), mk('M. CUCURELLA', 'DF'), mk('V. VAN DIJK', 'DF'),
      withClub('L. MARTINEZ', 'DF', 'AJAX'), mk('D. ALABA', 'DF'),
      mk('M. SANGARE', 'MF'), mk('Gudelj', 'MF'), mk('Lučić', 'MF'),
      mk('H. EKITIKE', 'FW'), mk('IAGO ASPAS', 'FW'), mk('Tadić', 'FW')];
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML = xiPitchHtml(XR, p => xiDotHtml(p, false,
      (p.prim || PES_PLAIN[p.slot]) + ((p.pes && p.prim && p.pes !== p.prim) ? ' drawn at ' + p.pes : '')));
    const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
    const of = n => { const e = [...document.querySelectorAll('.xi-player')]
      .find(x => x.querySelector('.xi-nm').textContent === n);
      const b = e.getBoundingClientRect();
      return { says: e.getAttribute('title'), at: Math.round((b.left + b.width / 2 - pit.left) / pit.width * 100) }; };
    return { inList: pesPos('M. SANGARE', null), mid: of('M. SANGARE'), wing: of('M. CUCURELLA'),
             byClub: of('L. MARTINEZ'), twins: (PES_DB['L MARTINEZ'] || []).length,
             alone: (PES_DB['M SANGARE'] || []).length };
  });
  ok('the list has a centre forward of that name', outside.inList === 'CF', String(outside.inList));
  ok('but a position from another line with no side to it is refused',
     outside.mid.says === 'CMF', outside.mid.says);
  ok('while a sided one is still what puts a man out on his flank',
     outside.wing.says === 'LMF' && outside.wing.at <= 14,
     outside.wing.says + ' ' + outside.wing.at + '%');
  /* and a sideless one is taken after all when the club had to agree before
     the man was accepted, which is a good deal more than a name that
     happened to be the only one of its kind in the file */
  ok('one of them is alone in the file, the other had to be picked out by club',
     outside.alone === 1 && outside.twins === 2,
     outside.alone + ' / ' + outside.twins);
  ok('so a man his club identified keeps the game\'s word across lines',
     outside.byClub.says === 'DMF', outside.byClub.says);

  /* The midfield has always been drawn as two lines when it holds an
     attacking midfielder. The attack had no such split, so a second striker
     stood level with the man he plays behind. */
  const front = list => pg.evaluate(F => {
    const mk = (n, slot) => ({ name: n, slot, club: '', g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7 });
    const xi = [mk('Vanja', 'GK'), mk('A. ROBERTSON', 'DF'), mk('V. VAN DIJK', 'DF'),
      mk('AYMERIC LAPORTE', 'DF'), mk('D. ALABA', 'DF'),
      mk('Gudelj', 'MF'), mk('Lučić', 'MF'), mk('Ilić', 'MF')].concat(F.map(n => mk(n, 'FW')));
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML =
      xiPitchHtml(XR, p => xiDotHtml(p, false, p.pes || PES_PLAIN[p.slot]));
    const pit = document.querySelector('.xi-pitch').getBoundingClientRect();
    const at = {};
    F.forEach(n => { const e = [...document.querySelectorAll('.xi-player')]
      .find(x => x.querySelector('.xi-nm').textContent === n);
      const b = e.getBoundingClientRect();
      at[n] = { down: Math.round((b.top - pit.top) / pit.height * 100), says: e.getAttribute('title') }; });
    return { f: XR.formation, lines: XR.rows.length, at };
  }, list);
  const withSS = await front(['H. EKITIKE', 'P. DYBALA']);
  const noSS = await front(['H. EKITIKE', 'IAGO ASPAS']);
  const wings = await front(['L. MESSI', 'H. EKITIKE', 'CRISTIANO RONALDO']);
  ok('a second striker stands behind the man he plays off',
     withSS.at['P. DYBALA'].down > withSS.at['H. EKITIKE'].down + 10,
     JSON.stringify(withSS.at));
  ok('and the formation says so', withSS.f === '4-3-1-1' && withSS.lines === 5, withSS.f);
  ok('two plain forwards still stand level',
     noSS.at['IAGO ASPAS'].down === noSS.at['H. EKITIKE'].down && noSS.f === '4-3-2', noSS.f);
  ok('and so do wingers either side of a centre forward',
     wings.at['L. MESSI'].down === wings.at['H. EKITIKE'].down && wings.f === '4-3-3', wings.f);

  /* Hovering a man says what the game calls him, whatever the drawing did
     with him. A man who crossed to the other flank is still a left back; the
     tooltip says so and then says where he is standing. */
  const hover = await pg.evaluate(() => {
    const mk = (n, slot) => ({ name: n, slot, club: '', g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 7, tp: Infinity });
    const xi = [mk('Vanja', 'GK'), mk('A. ROBERTSON', 'DF'), mk('R. GUERREIRO', 'DF'),
      mk('V. VAN DIJK', 'DF'), mk('M. CUCURELLA', 'DF'),
      mk('Gudelj', 'MF'), mk('Lučić', 'MF'), mk('Ilić', 'MF'),
      mk('Kostić', 'FW'), mk('Mitrović', 'FW'), mk('Tadić', 'FW')];
    const XR = xiRows(xi, () => 0);
    document.getElementById('sp-tots').innerHTML = xiPitchHtml(XR, p => xiDotHtml(p, false,
      (p.prim || PES_PLAIN[p.slot]) + ((p.pes && p.prim && p.pes !== p.prim) ? ' \u00b7 drawn at ' + p.pes : '')));
    const of = n => { const e = [...document.querySelectorAll('.xi-player')]
      .find(x => x.querySelector('.xi-nm').textContent === n); return e.getAttribute('title'); };
    return { moved: of('R. GUERREIRO'), still: of('A. ROBERTSON'), plain: of('Gudelj'),
             keeper: of('Vanja'), dijk: of('V. VAN DIJK') };
  });
  ok('hovering a man says the position the game gives him',
     hover.still === 'LB' && hover.dijk === 'CB' && hover.keeper === 'GK' && hover.plain === 'CMF',
     JSON.stringify(hover));
  ok('and a man who crossed over is still what the game calls him',
     hover.moved === 'LB \u00b7 drawn at RB', hover.moved);
  /* the check above builds the line itself, to prove the primary survives
     the crossover; this one makes sure the page builds it the same way */
  const tipSrc = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const tips = [...tipSrc.matchAll(/const tip=`[^`]*`/g)].map(m => m[0]);
  ok('every tooltip on a pitch is built from the primary',
     tips.length >= 1 && tips.every(s => s.includes('p.prim') && s.includes('drawn at')
       && !/\$\{p\.pes\|\|/.test(s)),
     tips.length + ' tooltips');

  /* The file holds all thirteen positions now, so a man it has is called by
     his own, and only a man it does not have falls back to the plain middle
     of his line. */
  const named = await pg.evaluate(() => {
    const mk = slot => ({ name: 'Nobody' + Math.random(), slot, club: '',
                          g: [0,0,0,0,0,0,0,0], apps: 1, points: 0, cl: {}, rating: 0 });
    return ['GK', 'DF', 'MF', 'FW'].map(s => {
      const d = document.createElement('div');
      d.innerHTML = xiDotHtml(mk(s), false, PES_PLAIN[s]);
      return d.querySelector('.xi-dot').textContent.trim();
    });
  });
  ok('a man the game does not have is called by his plain position',
     named.join(',') === 'GK,CB,CMF,CF', named.join(','));
  const spread = await pg.evaluate(() => {
    const seen = {};
    Object.values(PES_DB).forEach(v => v.forEach(r => { seen[r.p] = (seen[r.p] || 0) + 1; }));
    return seen;
  });
  ok('and the file carries all thirteen positions',
     Object.keys(spread).length === 13 && spread.CB > 1000 && spread.GK > 1000,
     Object.keys(spread).length + ' positions');

  /* a line with a flank in it keeps the rest of it off the touchline */
  const r = await measure({ wing: XI_SHAPES['4-4-2'] }, WIDE_L, WIDE_R);
  ok('a centre man in a line with wingers stays inside them',
     r.wing.middle.every(x => x > 20 && x < 80), r.wing.middle.join('/'));
  ok('the ideal eleven throws nothing', errs.length === 0, errs[0] || '');
  await pg.close();
}


/* ---- the group draw's picture ------------------------------------------
   It used to be a photograph of the page taken by a screenshot library
   fetched from a CDN when the Share was tapped. The library is gone: the
   picture is painted from the draw itself. */
async function checkDraw(ctx) {
  group('draw');
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  ok('no screenshot library is fetched to make the picture',
     !/html2canvas|dom-to-image|htmltoimage/i.test(html), 'library');

  const pg = await ctx.newPage({ viewport: { width: 1180, height: 1100 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await pg.goto(ctx.base + '#draw');
  await pg.waitForTimeout(2500);
  await pg.click('[data-panel="groups"]');
  await pg.waitForTimeout(300);
  await pg.click('#drawBtn');
  await pg.waitForTimeout(2600);

  /* The draw is a backtracking search with a node budget and a restart, so
     it is not obvious that it always comes out legal. Run it enough times
     to notice. Sixty is about ten seconds and has caught nothing in a long
     while; the study that ran it thousands of times lives in the notes. */
  const legal = await pg.evaluate(n => {
    const bad = [];
    for (let k = 0; k < n; k++) {
      const g = window.drawSolve();
      if (!g) { bad.push('no solution at all'); continue; }
      if (g.length !== 8) bad.push('groups: ' + g.length);
      let mixed = 0, pairs = { };
      for (const grp of g) {
        if (grp.map(t => t.pot).sort().join() !== '1,2,3,4') bad.push('pots: ' + grp.map(t => t.pot));
        const c = {}; for (const t of grp) c[t.nat] = (c[t.nat] || 0) + 1;
        const v = Object.values(c).sort((a, b) => b - a);
        if (v[0] >= 3) bad.push('three of ' + Object.keys(c).find(k2 => c[k2] >= 3));
        if (v.filter(x => x === 2).length >= 2) bad.push('two pairs');
        if (v.join('') === '1111') mixed++;
        else if (v.join('') === '211') {
          const n2 = Object.keys(c).find(k2 => c[k2] === 2); pairs[n2] = (pairs[n2] || 0) + 1;
        } else bad.push('shape ' + v.join(''));
      }
      if (mixed !== 2) bad.push('mixed groups: ' + mixed);
      /* Twelve English, nine Spanish, nine Italian clubs in eight groups of
         four leaves exactly one arrangement of shapes: four English pairs,
         one Spanish, one Italian, two groups all different. */
      if (pairs.Eng !== 4 || pairs.Esp !== 1 || pairs.Ita !== 1)
        bad.push('pairs ' + JSON.stringify(pairs));
      if (bad.length > 3) break;
    }
    return bad;
  }, 60);
  ok('sixty draws in a row and every one of them legal', legal.length === 0,
     legal.slice(0, 3).join(' | '));

  /* The pool is a list in the file. Change the clubs and the rules can stop
     fitting it, and the solver gives up: the button used to do nothing at
     all when pressed, which is the worst way to find that out. Four
     all-different groups is impossible with any pool of this shape. */
  ctx.patch = ['const MIXED = 2;', 'const MIXED = 4;'];
  const stuck = await ctx.newPage({ viewport: { width: 1180, height: 1100 },
                                    serviceWorkers: 'block' });
  const stuckErrs = [];
  stuck.on('pageerror', e => stuckErrs.push(String(e).split('\n')[0].slice(0, 70)));
  await stuck.goto(ctx.base + '#draw');
  await stuck.waitForTimeout(2500);
  await stuck.click('[data-panel="groups"]');
  await stuck.waitForTimeout(300);
  await stuck.click('#drawBtn');
  await stuck.waitForTimeout(4000);
  const told = await stuck.evaluate(() => ({
    says: (document.getElementById('grid').textContent || '').replace(/\s+/g, ' ').trim(),
    groups: document.querySelectorAll('#grid .group').length,
    btn: (document.getElementById('btnLabel') || {}).textContent,
    disabled: document.getElementById('drawBtn').disabled,
  }));
  await stuck.close();
  ctx.patch = null;
  ok('a pool the rules cannot fit says so instead of doing nothing',
     /cannot be drawn/.test(told.says) && told.groups === 0 && !told.disabled &&
     stuckErrs.length === 0,
     JSON.stringify(told).slice(0, 100) + (stuckErrs.length ? ' errors: ' + stuckErrs[0] : ''));


  const shot = await pg.evaluate(() => {
    const cv = window.drawPaint();
    if (!cv) return null;
    const c = cv.getContext('2d');
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4000) seen.add(d[i] + ',' + d[i+1] + ',' + d[i+2]);
    return { w: cv.width, h: cv.height, colours: seen.size,
             groups: document.querySelectorAll('#grid .group').length };
  });
  ok('the picture is painted from the draw', shot && shot.groups === 8 && shot.w > 1000 && shot.h > 1400,
     shot ? `${shot.w}x${shot.h}, ${shot.groups} groups` : 'nothing painted');
  ok('and it has something on it', shot && shot.colours > 12, shot ? shot.colours + ' colours' : '');
  ok('painting it throws nothing', errs.length === 0, errs[0] || '');
  await pg.close();

  /* Every browser on iOS ignores a download attribute, Chrome included, so
     the link does nothing and the tap looks broken. The picture is opened
     to be held and saved instead. */
  const ios = await ctx.newPage({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 '
      + '(KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1',
  });
  await ios.goto(ctx.base + '#draw');
  await ios.waitForTimeout(2500);
  await ios.click('[data-panel="groups"]');
  await ios.waitForTimeout(300);
  await ios.click('#drawBtn');
  await ios.waitForTimeout(2600);
  /* the picture is painted as soon as the groups are drawn, so the first
     tap has nothing left to wait for */
  await ios.click('#shareGroups');
  await ios.waitForTimeout(1500);
  const saved = await ios.evaluate(() => {
    const lb = document.getElementById('img-lightbox');
    const im = document.getElementById('lightbox-img');
    return { open: !!lb && !lb.hidden, blob: !!im && /^blob:/.test(im.src),
             said: (document.getElementById('shareGroups').textContent || '').trim() };
  });
  ok('on a phone that will not download, the picture is opened to be saved',
     saved.open && saved.blob, JSON.stringify(saved));
  ok('and it says what to do with it', /hold/i.test(saved.said), saved.said);
  await ios.close();
}


/* ---- the site with a season in it --------------------------------------
   Everything above this runs against a site whose sheet never answers,
   which is the one state this workspace can reach by itself and the one
   state a visitor almost never sees. These run against a season made up in
   tools/fake-sheet.mjs, so the renderers that only exist when the feed
   answers are looked at too. */
async function checkLive(ctx) {
  group('live');
  const pg = await ctx.newPage({ viewport: { width: 1180, height: 1400 } });
  await serveFakeSheet(pg);
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  await pg.goto(ctx.base);
  await pg.waitForTimeout(6500);

  /* The front page is about the season being played: the board, what was
     played last, what is coming and the race. The table itself is on the
     season's own page, which this group opens further down. */
  const home = await pg.evaluate(() => ({
    bars: document.querySelectorAll('.ov-bar i').length,
    pips: document.querySelectorAll('.ov-form .fp').length,
    last: (document.getElementById('home-latest').textContent || '').trim(),
    pitch: !!document.querySelector('#ov-pitch .xi-pitch'),
    leader: (document.getElementById('sb-leader') || {}).textContent || '',
    race: !!document.querySelector('#home-race svg'),
    leaderTo: (document.querySelector('#sb-leader a') || {}).getAttribute
      ? document.querySelector('#sb-leader a').getAttribute('href') : '',
  }));
  ok('the leader in the strip opens the man it names',
     home.leaderTo === '#player-' + encodeURIComponent(home.leader.trim().split(/\s+/)[0]),
     home.leaderTo + ' for ' + home.leader.trim());
  ok('and the race is on the season page and not here as well', !home.race, 'a second chart');
  ok('and the board draws it', home.bars === 4 && home.pitch && home.pips > 0,
     JSON.stringify({ bars: home.bars, pips: home.pips, pitch: home.pitch }));
  ok('and names the tournament last played',
     /Prvenstvo 2027/.test(home.last) && /11 Jul 2027/.test(home.last), home.last.replace(/\s+/g, ' '));

  /* The live table writes the leader of the unfinished season into that
     year's champion, which the hall of fame prints under "Leader". The
     board's tile was printing him exactly like a man who had won it. */
  const tile = await pg.evaluate(() => {
    const e = document.querySelector('.ov-year.live');
    return { text: (e.textContent || '').trim(), em: (e.querySelector('em') || {}).textContent || '' };
  });
  ok('the season being played says its man is leading, not that he won',
     /leading/i.test(tile.em), tile.text);

  /* The all-time table stops at the last season in it; the roll of honour
     runs to this one. A man's titles were counted from the table alone. */
  await pg.goto(ctx.base + '#squad');
  await pg.waitForTimeout(2500);
  const nino = await pg.evaluate(() => {
    const s = (typeof squadStats === 'function') ? squadStats('Nino') : null;
    return s ? { titles: s.titles, best: s.best } : null;
  });
  ok('a man who won the last completed season is shown with that title',
     nino && nino.titles >= 1 && nino.best === 1, JSON.stringify(nino));

  /* Every list shows all of itself now, and a hundred rows of numbers with
     the column names scrolled off the top is a puzzle. A head that follows
     the bar has to be opaque, and the card has to clip rather than hide:
     an overflow of hidden makes a scrolling box of the card, and a head
     inside one sticks to the box instead of to the screen. */
  await pg.goto(ctx.base + '#season');
  await pg.waitForTimeout(6500);   // the season page fetches its own tabs
  const head = await pg.evaluate(async () => {
    const tb = document.querySelector('#sp-scorers table');
    scrollTo({ top: tb.getBoundingClientRect().top + scrollY + 250, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 900));
    const th = document.querySelector('#sp-scorers thead th');
    const cs = getComputedStyle(th), r = th.getBoundingClientRect();
    const rows = document.querySelectorAll('#sp-scorers tbody tr').length;
    return { top: Math.round(r.top), bg: cs.backgroundColor, z: cs.zIndex, rows,
             clipped: getComputedStyle(document.getElementById('sp-scorers')).overflow };
  });
  ok('the head of a long table follows the bar down the page',
     head.rows === 10 && Math.abs(head.top - 64) <= 2 && !/rgba/.test(head.bg) && head.clipped !== 'hidden',
     JSON.stringify(head));

  /* The narrowest phone still in use is 320 across, and the eleven's rows
     gave their names sixty pixels of it: every one of them came out as
     "Vinciu...". A box that hides its own overflow and has more in it than
     fits is cutting something off, wherever it is. The two that do it on
     purpose are the visually-hidden text and the star that fills by width. */
  const narrow320 = await ctx.newPage({ viewport: { width: 320, height: 800 }, isMobile: true,
                                        serviceWorkers: 'block' });
  await serveFakeSheet(narrow320);
  await narrow320.goto(ctx.base);
  await narrow320.waitForTimeout(4500);
  const cut = [];
  for (const h of ['', '#season', '#tournaments', '#bestxi', '#squad', '#h2h', '#history',
                   '#alltime', '#gallery', '#draw', '#tactics', '#player-Mili']) {
    await narrow320.evaluate(x => { location.hash = x; }, h);
    await narrow320.waitForTimeout(1100);
    const bad = await narrow320.evaluate(() => [...document.querySelectorAll('.page:not([hidden]) *')]
      .filter(e => {
        const cls = String(e.className && e.className.baseVal !== undefined
                           ? e.className.baseVal : e.className || '');
        if (/\bvh\b|\bst-on\b/.test(cls)) return false;
        if (!/hidden|clip/.test(getComputedStyle(e).overflowX)) return false;
        return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1;
      })
      .map(e => (e.textContent || '').trim().slice(0, 18) || e.tagName).slice(0, 3));
    if (bad.length) cut.push((h || 'home') + ': ' + bad.join(', '));
  }
  await narrow320.close();
  ok('nothing on a 320 phone is cut off by the box it is in',
     cut.length === 0, cut.slice(0, 2).join(' | '));

  /* The board says "every season" and was built from the sheets the site
     has, so it quietly left out the one season that has a champion and no
     sheet. The hall of fame has always had it. */
  await pg.evaluate(() => { location.hash = ''; });
  await pg.waitForTimeout(900);
  const everySeason = await pg.evaluate(() => {
    const roll = (typeof HONOURS !== 'undefined') ? HONOURS.map(h => String(h.yr)) : [];
    const tiles = [...document.querySelectorAll('#ov-years .ov-year')]
      .map(e => (e.querySelector('.yv') || {}).textContent);
    const flat = [...document.querySelectorAll('#ov-years .ov-year')]
      .filter(e => e.tagName === 'SPAN').map(e => (e.querySelector('.yv') || {}).textContent);
    const sheeted = y => !!(SEASON_GIDS[y] || LEGACY_GID[y]);
    return { roll: roll.length, tiles: tiles.length,
             missing: roll.filter(y => tiles.indexOf(y) < 0),
             flatAreSheetless: flat.every(y => !sheeted(y)),
             linkedAllHaveSheets: [...document.querySelectorAll('#ov-years a.ov-year')]
               .every(a => sheeted(a.getAttribute('href').replace('#season-', ''))) };
  });
  ok('the board holds every season the roll of honour does',
     everySeason.tiles >= everySeason.roll && everySeason.missing.length === 0,
     JSON.stringify(everySeason));
  ok('and only the ones with a sheet behind them are a way in',
     everySeason.flatAreSheetless && everySeason.linkedAllHaveSheets,
     JSON.stringify(everySeason));

  /* The shell opens with no signal, and used to open empty: the sheet was
     deliberately never kept, on the grounds that a man reading last week's
     table without being told is worse off than one reading none. He is
     kept and told now. */
  const kept = await ctx.newPage();
  await serveFakeSheet(kept);
  /* On the season's own page, which is where the table is: the front page
     shows the board, the strip and what was played last. */
  await kept.goto(ctx.base + '#season');
  await kept.waitForTimeout(6000);
  const fresh = await kept.evaluate(() => ({
    rows: document.querySelectorAll('#sp-standings tr').length,
    bar: document.getElementById('stale-bar').hidden,
    live: (document.getElementById('sb-tag-word') || {}).textContent,
    hero: (document.getElementById('hero-live') || {}).textContent,
    season: (document.getElementById('hero-season') || {}).textContent,
    put: Object.keys(localStorage).filter(k => k.indexOf('db-csv-') === 0).length }));
  await kept.route('**/docs.google.com/**', r => r.abort());
  await kept.reload();
  await kept.waitForTimeout(6000);
  const cold = await kept.evaluate(() => ({
    rows: document.querySelectorAll('#sp-standings tr').length,
    bar: document.getElementById('stale-bar').hidden,
    says: (document.getElementById('stale-bar').textContent || '').trim(),
    live: (document.getElementById('sb-tag-word') || {}).textContent,
    hero: (document.getElementById('hero-live') || {}).textContent,
    season: (document.getElementById('hero-season') || {}).textContent,
    leader: (document.querySelector('#sp-standings .nm') || {}).textContent }));
  /* A two hundred is not an answer. When a published sheet is unpublished,
     renamed or throttled, Google serves its own sign-in page with a two
     hundred, and the site used to read that as a table with nothing in it:
     every loader sat on "Loading..." for good and the race chart said no
     tournaments had been played yet. */
  for (const [what, body] of [['a sign-in page', '<!DOCTYPE html><html><body>Sign in</body></html>'],
                              ['nothing at all', '']]) {
    /* A context of its own: with the cupboard from an earlier check in it,
       the last good copy stands in and the failure never shows, which is
       right behaviour and the wrong thing to be testing here. */
    const lying = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                      serviceWorkers: 'block' });
    await serveFakeSheet(lying, () => body);
    await lying.goto(ctx.base + '#season');
    await lying.waitForTimeout(6000);
    /* The table, the performances and the race are all on the season's
       own page now, and a season that will not load says so once, at the
       top, rather than section by section. */
    const said = await lying.evaluate(() => {
      const b = document.getElementById('sp-fail');
      return { banner: (b && !b.hidden) ? (b.textContent || '').replace(/\s+/g, ' ').trim() : '',
               open: [...document.querySelectorAll('#season-page section.wrap')]
                 .filter(s => !s.hidden).length };
    });
    await lying.close();
    ok('a sheet that answers with ' + what + ' is a sheet that did not answer',
       /could not load season/i.test(said.banner) && /try again/i.test(said.banner) &&
       said.open === 0,
       JSON.stringify(said).slice(0, 120));
  }

  /* And a body that is shaped like a sheet but has nothing readable in it:
     the flags that tell the watchdog a load went fine used to be set the
     moment the response arrived rather than once something had been read
     out of it, which left the same "Loading..." on the screen for good. */
  const halfRead = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                       serviceWorkers: 'block' });
  await serveFakeSheet(halfRead, (gid, csv) => csv.split('\n')[0]);
  await halfRead.goto(ctx.base + '#season');
  await halfRead.waitForTimeout(6000);
  const nothingIn = await halfRead.evaluate(() => {
    const t = id => { const e = document.getElementById(id);
      return e ? (e.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
    return { standings: t('standings'), scorers: t('scorers') };
  });
  await halfRead.close();
  ok('a sheet with a heading and nothing under it does not hang on Loading',
     !/Loading/.test(nothingIn.standings) && !/Loading/.test(nothingIn.scorers),
     JSON.stringify(nothingIn).slice(0, 100));

  /* And when there is a copy from earlier, that is what it falls back to:
     Google having a bad minute should not take the table off the screen. */
  const rescued = await ctx.newPage();
  await serveFakeSheet(rescued);
  await rescued.goto(ctx.base + '#season');
  await rescued.waitForTimeout(5500);
  const before = await rescued.evaluate(() => document.querySelectorAll('#sp-standings tr').length);
  await rescued.unroute('**/docs.google.com/**');
  await rescued.route('**/docs.google.com/**', r =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<html>Sign in</html>' }));
  await rescued.reload();
  await rescued.waitForTimeout(6000);
  const after = await rescued.evaluate(() => ({
    rows: document.querySelectorAll('#sp-standings tr').length,
    stale: !document.getElementById('stale-bar').hidden,
    leader: (document.querySelector('#sp-standings .nm') || {}).textContent }));
  await rescued.close();
  ok('and the last good copy stands in for it, with the warning up',
     before > 2 && after.rows === before && after.stale && !!after.leader,
     before + ' rows before, ' + JSON.stringify(after));

  /* The warning bar sits under the header, and a long table's column names
     stick under the header too: they stuck straight behind the very bar
     that was put there to be read. */
  await kept.setViewportSize({ width: 390, height: 844 });
  await kept.evaluate(() => { location.hash = '#season'; });
  await kept.waitForTimeout(1500);
  await kept.evaluate(() => window.scrollTo(0,
    document.querySelector('#sp-scorers table').getBoundingClientRect().top + scrollY + 150));
  await kept.waitForTimeout(600);
  const clears = await kept.evaluate(() => {
    const top = document.querySelector('.top').getBoundingClientRect();
    const bar = document.getElementById('stale-bar').getBoundingClientRect();
    const th = [...document.querySelectorAll('.page:not([hidden]) thead th')]
      .map(e => e.getBoundingClientRect())
      .filter(r => r.height > 0 && r.y > -10 && r.y < 400)[0];
    return { headerBottom: Math.round(top.bottom), barTop: Math.round(bar.y),
             barBottom: Math.round(bar.y + bar.height),
             head: th ? Math.round(th.y) : null };
  });
  await kept.setViewportSize({ width: 1280, height: 900 });
  /* Exactly adjacent, not merely clear of it: the header is a pixel taller
     than the round number anybody would write down, and a sticky offset
     short by one leaves a sliver of the table sliding behind its own
     column names. Nothing here is a number typed by hand any more. */
  ok('and a long table\u2019s column names stick below the warning, not behind it',
     clears.head !== null && clears.barTop === clears.headerBottom &&
     clears.head === clears.barBottom, JSON.stringify(clears));

  /* A season's four feeds, every older season anybody opens, the ad hoc
     table: left alone the cupboard grows until the browser refuses every
     write, which means nothing is ever kept at all. */
  const pruned = await kept.evaluate(() => {
    const big = 'x'.repeat(200 * 1024);
    for (let i = 0; i < 14; i++) keepCsv('probe' + i, big);
    const keys = Object.keys(localStorage).filter(k => k.indexOf('db-csv-') === 0);
    const total = keys.reduce((n, k) => n + localStorage.getItem(k).length, 0);
    const newest = !!localStorage.getItem('db-csv-probe13');
    keys.forEach(k => localStorage.removeItem(k));
    return { mb: +(total / 1048576).toFixed(2), newest };
  });
  await kept.close();
  ok('and the cupboard throws out the oldest rather than filling up',
     pruned.mb < 2.1 && pruned.newest, JSON.stringify(pruned));
  ok('a sheet that answers is put by and nothing is served from the cupboard',
     fresh.rows > 2 && fresh.bar === true && fresh.live === 'LIVE' &&
     fresh.hero === 'live' && fresh.put > 3, JSON.stringify(fresh));
  /* The season over the logo was two numbers typed into the markup, and so
     were the seasons and rivals in the line under it and the year in the
     footer. Each of them goes wrong on its own schedule. */
  const typed = await pg.evaluate(() => ({
    season: (document.getElementById('hero-season') || {}).textContent,
    kicker: (document.getElementById('hero-kicker') || {}).textContent,
    foot: (document.getElementById('foot-year') || {}).textContent,
    seasons: (typeof HONOURS !== 'undefined') ? HONOURS.length : -1,
    rivals: (typeof activeNicks === 'function') ? activeNicks().length : -1,
    year: (typeof CURRENT_YEAR !== 'undefined') ? CURRENT_YEAR : -1,
  }));
  const W = ['no','one','two','three','four','five','six','seven','eight','nine','ten',
             'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen',
             'eighteen','nineteen','twenty'];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const sub = await pg.evaluate(() => (document.getElementById('ov-sub') || {}).textContent);
  ok('and the overview counts the seasons behind rather than being told',
     (sub || '').trim() === 'The race as it stands, and the ' +
       W[typed.seasons - 1] + ' seasons before it.',
     (sub || '') + ' | ' + typed.seasons + ' in the roll of honour');
  ok('and nothing over the logo is a number somebody typed',
     /^\d{4}\/\d{2} Season$/.test(typed.season || '') &&
     typed.season === String(typed.year - 1) + '/' + String(typed.year).slice(2) + ' Season' &&
     (typed.kicker || '').startsWith(cap(W[typed.seasons]) + ' seasons, ' + W[typed.rivals] + ' rivals') &&
     typed.foot === String(new Date().getFullYear()),
     typed.season + ' | ' + (typed.kicker || '').slice(0, 34) + ' | \u00a9 to ' + typed.foot);
  ok('and with the sheet gone the last table is there instead of nothing',
     cold.rows === fresh.rows && !!cold.leader, JSON.stringify(cold).slice(0, 90));
  ok('and the page says so, with the hour, rather than calling it live',
     cold.bar === false && /as it was on \d/.test(cold.says) && /Try again/.test(cold.says)
       && cold.live === 'LAST SEEN' && cold.hero === 'last seen',
     cold.says.slice(0, 60) + ' | board ' + cold.live + ' | hero ' + cold.hero);

  /* The page that settles an argument could not be passed to the man you
     were having it with: the address said #h2h whoever was in the boxes. */
  const h2hPage = await ctx.newPage();
  await serveFakeSheet(h2hPage);
  await h2hPage.goto(ctx.base + '#h2h/Srki/Laki');
  await h2hPage.waitForTimeout(4500);
  const opened = await h2hPage.evaluate(() => ({
    a: document.getElementById('h2h-a').value, b: document.getElementById('h2h-b').value }));
  await h2hPage.selectOption('#h2h-b', 'Nino');
  await h2hPage.waitForTimeout(500);
  const afterPick = await h2hPage.evaluate(() => location.hash);
  /* A name nobody in the league has falls back rather than showing nothing.
     The query is there to force a real load: changing only the fragment
     navigates nothing and the page would answer with what it already had. */
  await h2hPage.goto(ctx.base + '?cold=1#h2h/Nobody/Laki');
  await h2hPage.waitForTimeout(3500);
  const unknown = await h2hPage.evaluate(() => ({
    a: document.getElementById('h2h-a').value, b: document.getElementById('h2h-b').value,
    rows: document.querySelectorAll('#h2h-result tr').length }));
  await h2hPage.close();
  ok('a head to head opens on the two men its address names',
     opened.a === 'Srki' && opened.b === 'Laki', JSON.stringify(opened));
  ok('and picking two puts them in the address',
     afterPick === '#h2h/Srki/Nino', afterPick);
  /* Writing the address from a page nobody is looking at threw a man off
     whatever he was reading when the all-time feed landed. */
  const elsewhere = await ctx.newPage();
  await serveFakeSheet(elsewhere);
  await elsewhere.goto(ctx.base + '#player-Nino');
  await elsewhere.waitForTimeout(5000);
  const stillThere = await elsewhere.evaluate(() => ({
    hash: location.hash, on: (document.querySelector('.page:not([hidden])') || {}).id }));
  await elsewhere.close();
  ok('and no other page is thrown off its own address by it',
     stillThere.hash === '#player-Nino' && stillThere.on === 'player-page',
     JSON.stringify(stillThere));
  ok('a name nobody in the league has falls back to somebody who does',
     unknown.a && unknown.a !== 'Nobody' && unknown.b === 'Laki' && unknown.rows > 0,
     JSON.stringify(unknown));

  /* Two ways of heading a block, and the rule between them kept slipping:
     a section head starts a subject, an inline head names a block inside
     one. Every inline head has to sit in a section that opened with a
     section head, or it is a subject wearing the smaller hat. */
  const headRule = await pg.evaluate(() => {
    const bad = [];
    document.querySelectorAll('.perf-head').forEach(ph => {
      const sec = ph.closest('section, .page');
      const sh = sec && sec.querySelector('.sec-head');
      if (!sh || !(sh.compareDocumentPosition(ph) & Node.DOCUMENT_POSITION_FOLLOWING))
        bad.push((ph.childNodes[0] || {}).textContent || '?');
    });
    return bad;
  });
  ok('an inline heading only ever names a block inside a section',
     headRule.length === 0, headRule.join(' | '));

  /* Ten pages all called the same thing in the tab, in the back button's
     list and in whatever a man names a bookmark after. */
  const titles = [];
  for (const h of ['', '#season', '#squad', '#alltime', '#tactics', '#draw',
                   '#player-Mili', '#season-2022', '#gallery', '#h2h']) {
    await pg.evaluate(x => { location.hash = x; }, h);
    await pg.waitForTimeout(400);
    titles.push(await pg.title());
  }
  await pg.evaluate(() => { location.hash = ''; });
  await pg.waitForTimeout(300);
  ok('every page says in the tab which page it is',
     titles[0] === 'Deaf Boys League' &&
     new Set(titles).size === titles.length &&
     titles.slice(1).every(s => / \u00b7 Deaf Boys League$/.test(s)),
     titles.slice(5, 8).join(' | '));

  /* The full points breakdown took the rank from the first column and the
     man from the second. The sheet puts an empty column in front of both,
     so the heading read Rank, Rank, Player and every row sat one column to
     the left of the heading above it. */
  const past = await ctx.newPage();
  await serveFakeSheet(past);
  await past.goto(ctx.base + '#season-2022');
  await past.waitForTimeout(6500);
  const bd = await past.evaluate(() => {
    const el = document.getElementById('sp-breakdown');
    const heads = [...el.querySelectorAll('thead th')].slice(0, 3).map(e => e.textContent.trim());
    const first = [...el.querySelectorAll('tbody tr')][0];
    const cells = first ? [...first.children].slice(0, 2).map(e => e.textContent.trim()) : [];
    const lead = (document.querySelector('#sp-standings .nm') || {}).textContent;
    return { heads, cells, lead,
             kicker: (document.getElementById('sp-year') || {}).textContent,
             title: (document.getElementById('sp-title') || {}).textContent };
  });
  await past.close();
  ok('the points breakdown names its first two columns once each',
     bd.heads.length >= 2 && bd.heads[0] !== bd.heads[1] && /rank/i.test(bd.heads[0]) &&
     /player/i.test(bd.heads[1]), JSON.stringify(bd.heads));
  ok('and the man in the first row of it is the man who won the season',
     bd.cells.length === 2 && bd.cells[1] === bd.lead && !!bd.lead,
     JSON.stringify(bd.cells) + ' vs ' + bd.lead);
  ok('and the kicker over a season is a category, not the title again',
     bd.kicker === 'Season' && /^\d{4}$/.test(bd.title || ''),
     bd.kicker + ' / ' + bd.title);

  /* A tournament the sheet has arranged but nobody has played yet: teams
     listed, no places against them. It belongs in the upcoming block and
     nowhere near the points. Nothing in the harness produced one of these
     before, so this whole path had never run. */
  const soon = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                   serviceWorkers: 'block' });
  await serveFakeSheet(soon, null, { until: '20270425' });
  await soon.goto(ctx.base + '#tournaments');
  await soon.waitForTimeout(6500);
  const ahead = await soon.evaluate(() => {
    const strip = s => (s || '').replace(/\s+/g, ' ').trim();
    return {
      /* Still to Play, on the season's own page, and on the front page
         under Coming up: both are fed the same list. */
      block: strip((document.getElementById('sp-upcoming') || {}).textContent) +
             ' ' + strip((document.getElementById('home-next') || {}).textContent),
      named: (typeof UPCOMING_TOURNAMENTS !== 'undefined')
        ? UPCOMING_TOURNAMENTS.map(t => t.name) : [],
      played: (typeof CUR_TOURNAMENTS !== 'undefined')
        ? CUR_TOURNAMENTS.map(t => t.name) : [],
      cards: document.querySelectorAll('#season-page .tourn').length,
    };
  });
  await soon.evaluate(() => { location.hash = '#season'; });
  await soon.waitForTimeout(1800);
  const counted = await soon.evaluate(() => {
    const num = s => Number(String(s || '').replace(/[^\d.-]/g, '')) || 0;
    let pts = 0, played = 0;
    document.querySelectorAll('#sp-standings tr').forEach(tr => {
      const p = tr.querySelector('.pts'); if (p) pts += num(p.textContent);
      const cells = [...tr.children];
      if (cells[2]) played = Math.max(played, num(cells[2].textContent));
    });
    return { pts, mostPlayed: played };
  });
  await soon.close();
  /* The sheet is written in Serbian and the site is written in English, so
     every heading that comes out of a sheet goes through tr(). Two of the ad
     hoc table's four did not: the page said ODIGRANO and POBEDE. A heading
     is the one piece of a table the reader has to understand. */
  const sheetHeads = await pg.evaluate(() => {
    const out = [];
    document.querySelectorAll('.page').forEach(pane => {
      pane.querySelectorAll('th').forEach(th => {
        const s = (th.textContent || '').trim();
        if (s) out.push(s);
      });
    });
    return [...new Set(out)];
  });
  const serbian = /[čćžšđČĆŽŠĐ]|^(odigrano|pobede|poraz[i]?|bodovi|poeni|igrac|rang|datum|naziv|mesto|golovi|ukupno|tim|zvezdice|prosek|kategorija|termin)$/i;
  const leaked = sheetHeads.filter(h => serbian.test(h));
  ok('every heading that came out of the sheet is in English',
     leaked.length === 0, leaked.slice(0, 4).join(', ') || sheetHeads.length + ' headings');

  /* The word "leading" on the current season's tile was painting outside
     the tile's own border, at nearly every width, because the dot, the
     name and that word do not fit on one line in a tile eighty-eight
     pixels wide. Both halves are checked here, every ten pixels across
     the whole range: nothing out of the box, and no name cut short. */
  const tiles = await ctx.newPage({ serviceWorkers: 'block' });
  await serveFakeSheet(tiles);
  await tiles.goto(ctx.base + '/index.html');
  await tiles.waitForTimeout(6500);
  const badAt = [];
  for (let w = 320; w <= 1700; w += 10) {
    await tiles.setViewportSize({ width: w, height: 900 });
    await tiles.waitForTimeout(60);
    const r = await tiles.evaluate(() => {
      const out = [];
      document.querySelectorAll('.ov-year').forEach(y => {
        const yc = y.querySelector('.yc'), yn = y.querySelector('.yn');
        if (!yc || !yn) return;
        if (yc.scrollWidth > yc.clientWidth + 0.5) out.push('out of the box');
        const rg = document.createRange(); rg.selectNodeContents(yn);
        if (rg.getBoundingClientRect().width > yn.getBoundingClientRect().width + 0.4) {
          out.push('cut: ' + yn.textContent.trim());
        }
      });
      return [...new Set(out)];
    });
    if (r.length) badAt.push(w + 'px ' + r.join(', '));
  }
  await tiles.close();
  ok('every season tile holds its own words, at every width there is',
     badAt.length === 0,
     badAt.slice(0, 3).join(' | ') || '139 widths from 320 to 1700');

  /* Every club wears its own badge now rather than two colours and a three
     letter code. The badges sit in crests/ named by API-Football's team id
     and were taken from the cache Nikola's other project already keeps, so
     nothing is fetched at run time. Three things to hold: a club the sheet
     names in its own short way still finds one, nothing asks for a badge
     that is not there, and the picture people pass around carries them. */
  const cr = await ctx.newPage({ viewport: { width: 1440, height: 1100 },
                                 serviceWorkers: 'block' });
  const noCrest = [];
  cr.on('response', r => {
    if (r.status() >= 400 && /\/crests\//.test(r.url())) {
      noCrest.push(decodeURIComponent(r.url().split('/').pop()));
    }
  });
  await serveFakeSheet(cr);
  await cr.goto(ctx.base + '#tournaments');
  await cr.waitForTimeout(6500);
  const worn = await cr.evaluate(() => {
    const rows = [...document.querySelectorAll('#season-page .tr-club')];
    const bare = rows.filter(r => !r.querySelector('.crest'))
      .map(r => r.textContent.replace(/[\u2605\u2606].*/, '').trim());
    return { rows: rows.length, bare: [...new Set(bare)] };
  });
  const shortNames = await cr.evaluate(() =>
    ['Bayern', 'PSG', 'Inter', 'Real Madrid', 'Napoli', 'Ajax']
      .map(n => n + '=' + (crestSrc(n) ? 'yes' : 'no')));
  ok('a club wears its own badge, however briefly the sheet names it',
     worn.rows > 20 && worn.bare.length === 0 &&
     shortNames.every(s => s.endsWith('=yes')),
     worn.bare.length ? 'bare: ' + worn.bare.join(', ') : shortNames.join(' '));
  ok('and nothing asks for a badge that is not there',
     noCrest.length === 0, noCrest.slice(0, 4).join(', ') || 'none missing');

  await cr.goto(ctx.base + '#draw');
  await cr.waitForTimeout(5500);
  await cr.evaluate(() => {
    const b = [...document.querySelectorAll('#draw-page .chip,#draw-page button')]
      .find(x => /group draw/i.test(x.textContent));
    if (b) b.click();
  });
  await cr.waitForTimeout(900);
  await cr.evaluate(() => {
    const b = [...document.querySelectorAll('#draw-page button')]
      .find(x => /draw groups/i.test(x.textContent));
    if (b) b.click();
  });
  await cr.waitForTimeout(4000);
  const inGroups = await cr.evaluate(() =>
    document.querySelectorAll('#grid .row .crest').length);
  /* The picture is painted on a canvas, so the badges have to be loaded
     before it is drawn or they are silently left out. Counting the ink
     in the strip the badge is drawn into is the only way to see it. */
  const painted = await cr.evaluate(async () => {
    const url = await window.buildShareImage();
    if (!url) return 'no picture';
    const im = new Image();
    await new Promise(r => { im.onload = im.onerror = r; im.src = url; });
    const cv = document.createElement('canvas');
    cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0);
    /* The badge of the first club in the first group, in the picture's own
       pixels. Counting ink proves nothing, because the coloured chip it
       replaced inks the same strip: what tells them apart is that a badge
       is many colours and a chip is two. */
    const d = g.getImageData(155, 340, 90, 80).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 40) continue;
      seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
    }
    return seen.size;
  });
  await cr.close();
  ok('the groups and the picture people pass around carry them too',
     inGroups === 32 && typeof painted === 'number' && painted >= 25,
     inGroups + ' in the groups, ' + painted + ' colours where the badge goes');

  /* The men's faces. The photo itself comes from API-Football's own server
     at the time it is shown, and nothing here can reach that server, so
     the page takes its host from a global and the harness points it at a
     stand-in. What is checked is everything around the photo: that the
     right id is found for the name PES gives a man, that the row keeps
     its shape when a face goes into it, and that a man with no photo
     leaves no hole behind. */
  const fc = await ctx.newPage({ viewport: { width: 1440, height: 1100 },
                                 serviceWorkers: 'block' });
  await serveFakeSheet(fc);
  const shardsAsked = [];
  fc.on('request', r => {
    const u = r.url();
    if (/\/faces\//.test(u)) shardsAsked.push(u.split('/').pop());
  });
  await fc.goto(ctx.base + '#bestxi');
  await fc.waitForTimeout(8000);
  const faces = await fc.evaluate(async () => {
    const want = {
      'Erling Haaland': true, 'Kevin De Bruyne': true, 'Vinicius Junior': true,
      'Nobody Atallfake': false,
    };
    const got = {};
    for (const n of Object.keys(want)) got[n] = !!(await faceId(n));
    return {
      got, want,
      shown: document.querySelectorAll('.face.on').length,
      /* The list under the pitch carries no pictures at all now. The
         pitch above it is the picture of the eleven; the list is the
         reading of it, and the faces repeated beside the numbers made it
         a second graphic. So: no slot in any row, and the names still
         down one edge, which is what the rest of this measures. */
      slots: [...document.querySelectorAll('.xl-row')]
        .map(r => r.querySelectorAll('.face, .crest-slot').length),
      edges: [...new Set([...document.querySelectorAll('.xl-txt b')]
        .map(b => Math.round(b.getBoundingClientRect().left)))],
      heights: [...new Set([...document.querySelectorAll('.xl-row')]
        .map(r => Math.round(r.getBoundingClientRect().height)))],
    };
  });
  /* The men and the clubs Nikola found with nothing beside them. Each
     broke for its own reason: the badge list held only the clubs that
     play in Europe, so half of England was missing; and the face list
     took the last word of a name as the surname, which makes Mbappé
     Lottin, Solanke Mitchell and Richarlison Andrade. */
  const reported = await fc.evaluate(async () => {
    const men = {
      'Richarlison': '', 'Raphinha': '', 'Rodri': 'Manchester City',
      'Andrew Robertson': 'Liverpool', 'Alisson': 'Liverpool',
      'Borja Iglesias': 'Celta de Vigo', 'Kylian Mbapp\u00e9': 'Real Madrid',
      'Dominic Solanke': 'Tottenham', 'Mohamed Salah': 'Liverpool',
    };
    const lost = [];
    for (const n of Object.keys(men)) {
      if (!(await faceId(n, men[n]))) lost.push(n);
    }
    /* And the right man, not merely a man: these three are shared names
       and the wrong one would be worse than none. */
    const wrong = [];
    const sure = { 'Alisson|Liverpool': '280', 'Rodri|Manchester City': '44',
                   'Andrew Robertson|Liverpool': '289' };
    for (const k of Object.keys(sure)) {
      const [n, c] = k.split('|');
      if (await faceId(n, c) !== sure[k]) wrong.push(n);
    }
    await clubCrestLoad();
    const clubs = ['Brentford', 'Newcastle', 'Newcastle United', 'Coventry',
      'Southampton', 'Everton', 'Ipswich', 'Everton FC', 'Nottingham Forest'];
    return { lost, wrong, bare: clubs.filter(c => !crestSrc(c)) };
  });
  await fc.close();
  ok('the men and the clubs that had nothing beside them have it now',
     reported.lost.length === 0 && reported.bare.length === 0,
     [...reported.lost, ...reported.bare].join(', ') || 'all nine and all nine');
  ok('and a name two men answer to finds the right one',
     reported.wrong.length === 0, reported.wrong.join(', ') || 'three of three');

  const wrongName = Object.keys(faces.want)
    .filter(n => faces.got[n] !== faces.want[n]);
  ok('a man is found by the name PES gives him, in one small file',
     wrongName.length === 0 && shardsAsked.includes('index.txt') &&
     shardsAsked.length < 40,
     wrongName.join(', ') || Object.keys(faces.want).length +
     ' asked after, ' + shardsAsked.length + ' files fetched');
  ok('his face is on the pitch, and the list under it carries none',
     faces.shown > 8 && faces.heights.length === 1 &&
     faces.slots.length > 8 && faces.slots.every(n => n === 0) &&
     faces.edges.length === 1,
     faces.shown + ' shown on the pitch, rows carrying a picture ' +
     faces.slots.filter(n => n > 0).length + ' of ' + faces.slots.length +
     ', name edges ' + faces.edges.join('/') + ', heights ' +
     faces.heights.join('/'));

  /* The all-time table and the list of champions come off one tab the fake
     sheet never served, so the page fell back on the copy baked into it
     and the live path had never run. It runs now, and what it draws has to
     be what the sheet said: a column per season newest first, a row per
     man including the six who have stopped playing, his place in each, and
     blanks for the seasons he was not in. */
  const vp = await ctx.newPage({ serviceWorkers: 'block' });
  await serveFakeSheet(vp);
  await vp.goto(ctx.base + '#alltime');
  await vp.waitForTimeout(6500);
  const live = await vp.evaluate(() => ({
    head: [...document.querySelectorAll('#alltime-table thead th')]
      .map(t => t.textContent.trim()),
    rows: [...document.querySelectorAll('#alltime-table tbody tr')]
      .map(r => [...r.children].map(c => c.textContent.trim())),
    seasons: (typeof VECNA !== 'undefined') ? VECNA.seasons : null,
  }));
  await vp.close();
  /* A man with no titles gets an empty cell rather than a nought, which is
     how the rest of the site writes nothing. */
  const wantRows = VECNA_WHO.map(w =>
    [w.name, (n => n ? String(n) : '')(VECNA_YEARS.filter(y => vecnaPlace(w.name, y) === 1).length)]
      .concat(VECNA_YEARS.map(y => {
        const p = vecnaPlace(w.name, y);
        return p == null ? '' : String(p);
      })));
  /* By name, not by position: the page puts the table in all-time order
     and the sheet is in whatever order it was typed. */
  const byName = {};
  live.rows.forEach(r => { byName[r[0]] = r; });
  const wrong = wantRows.filter(w =>
    JSON.stringify(byName[w[0]]) !== JSON.stringify(w));
  ok('the all-time table is the one the sheet sent, not the one built in',
     JSON.stringify(live.seasons) === JSON.stringify(VECNA_YEARS) &&
     live.rows.length === wantRows.length && wrong.length === 0,
     wrong.length
       ? wrong.slice(0, 2).map(w => w[0] + ' wanted ' + w.join('|') +
           ' got ' + (byName[w[0]] || []).join('|')).join(' ; ')
       : live.rows.length + ' rows, ' + (live.seasons || []).length + ' seasons');
  ok('and the men who have stopped playing are still on it',
     ['Srki', 'Laki', 'Rajče', 'Paša', 'Duca', 'Bogi']
       .every(n => live.rows.some(r => r[0] === n)),
     live.rows.map(r => r[0]).join(' '));

  /* The sweep that found the last few of these by itself: every page at a
     phone width and a desktop one, asking three questions of everything on
     it. Is its text cut off. Does it stick out past the page. Is it a
     bordered box with a strip of nothing at the bottom. Clipping meant on
     purpose says so, by a screen-reader class or an inline width. */
  const sweepPg = await ctx.newPage({ serviceWorkers: 'block' });
  await serveFakeSheet(sweepPg);
  const found = [], faint = [], tap = [];
  let seenText = 0, seenTap = 0;
  /* Three widths, not two. The Best XI placings were whole on a phone,
     where that column is not shown at all, and whole on a wide screen,
     where it has the room; they were cut in between. The middle is where
     a layout runs out of room, so the middle has to be looked at. */
  for (const w of [390, 760, 1440]) {
    await sweepPg.setViewportSize({ width: w, height: 1000 });
    await sweepPg.goto(ctx.base + '/index.html');
    await sweepPg.waitForTimeout(6500);
    for (const h of ['', '#season', '#tournaments', '#squad', '#bestxi', '#alltime',
                     '#h2h', '#history', '#gallery', '#draw', '#tactics',
                     '#player-Mili', '#season-2024']) {
      await sweepPg.evaluate(x => { location.hash = x; window.scrollTo(0, 0); }, h);
      await sweepPg.waitForTimeout(1400);
      const r = await sweepPg.evaluate(SWEEP);
      [['cut', r.cut], ['spilling out of its box', r.spill],
       ['over the edge', r.wide], ['a hole in it', r.void]]
        .forEach(([what, list]) => list.slice(0, 2).forEach(c =>
          found.push(w + 'px ' + (h || '#home') + ' ' + what + ': ' + c.at +
                     ' "' + c.t + '"')));
      /* The same walk answers a second question while it is there: can the
         words be read. 4.5 to 1 for text, 3 to 1 for large or bold text
         and for a glyph hidden from a screen reader, which is a graphic
         however it is spelt. */
      const col = await sweepPg.evaluate(READ_COLOURS);
      const once = new Map();
      col.bad.forEach(b => { if (!once.has(b.at + b.got)) once.set(b.at + b.got, b); });
      [...once.values()].slice(0, 2).forEach(b =>
        faint.push(w + 'px ' + (h || '#home') + ' ' + b.at + ' "' + b.t +
                   '" ' + b.got + ':1 wants ' + b.want));
      seenText += col.seen;
      /* And a third, on a phone only, where a thumb is what you have: is
         every target twenty-four pixels, does every link go somewhere, and
         is anything focusable sitting inside a part of the page a screen
         reader has been told to ignore. */
      if (w === 390) {
        const t3 = await sweepPg.evaluate(REACH);
        t3.small.slice(0, 2).forEach(s =>
          tap.push((h || '#home') + ' small ' + s.at + ' "' + s.t + '" ' + s.w + 'x' + s.h));
        t3.nowhere.slice(0, 2).forEach(s =>
          tap.push((h || '#home') + ' nowhere ' + s.at + ' ' + s.href));
        t3.lost.slice(0, 2).forEach(s =>
          tap.push((h || '#home') + ' focusable but unspoken ' + s.at + ' "' + s.t + '"'));
        seenTap += t3.seen;
      }
    }
  }
  await sweepPg.close();
  ok('nothing on any page is cut, spilling out, over the edge, or holed',
     found.length === 0, found.slice(0, 5).join(' | ') || 'thirteen pages, three widths');
  ok('and every word on them has the contrast to be read',
     faint.length === 0, faint.slice(0, 4).join(' | ') || seenText + ' pieces of text');
  ok('and everything you tap is big enough, goes somewhere and can be spoken',
     tap.length === 0, tap.slice(0, 4).join(' | ') || seenTap + ' things to tap');

  /* The button offering to share the draw as a picture sat under the empty
     state, where there is no draw to share. */
  const dr = await ctx.newPage({ viewport: { width: 1440, height: 1100 },
                                 serviceWorkers: 'block' });
  await serveFakeSheet(dr);
  await dr.goto(ctx.base + '#draw');
  await dr.waitForTimeout(5500);
  const shareSeen = () => dr.evaluate(() => {
    const b = document.getElementById('shareGroups');
    return b ? b.offsetParent !== null : 'no button';
  });
  await dr.evaluate(() => {
    const b = [...document.querySelectorAll('#draw-page .chip,#draw-page button')]
      .find(x => /group draw/i.test(x.textContent));
    if (b) b.click();
  });
  await dr.waitForTimeout(1200);
  const beforeDraw = await shareSeen();
  await dr.evaluate(() => {
    const b = [...document.querySelectorAll('#draw-page button')]
      .find(x => /draw groups/i.test(x.textContent));
    if (b) b.click();
  });
  await dr.waitForTimeout(5000);
  const afterDraw = await shareSeen();
  const drawn = await dr.evaluate(() => document.querySelectorAll('#grid .g-head').length);
  /* Four of the thirty-two clubs are long enough to be cut off in the
     picture people pass around: Real Sociedad came out "Real Socied...".
     They are set a step smaller until they fit. Measured by a range over
     the text, because scrollWidth rounds to a whole pixel and a name a
     fraction too wide measures the same as the box it does not fit in. */
  const clubNames = {};
  for (const w of [1440, 1100, 760, 390]) {
    await dr.setViewportSize({ width: w, height: 1100 });
    await dr.waitForTimeout(500);
    clubNames[w] = await dr.evaluate(() => {
      const cut = [];
      document.querySelectorAll('#grid .row .name').forEach(el => {
        const r = document.createRange(); r.selectNodeContents(el);
        if (r.getBoundingClientRect().width > el.getBoundingClientRect().width - 0.4) {
          cut.push(el.textContent);
        }
      });
      return { total: document.querySelectorAll('#grid .row .name').length, cut };
    });
  }
  await dr.close();
  ok('and no club in the drawn groups is cut short of its name',
     Object.values(clubNames).every(v => v.total === 32 && v.cut.length === 0),
     Object.entries(clubNames).map(([w, v]) =>
       w + 'px ' + v.total + (v.cut.length ? ' cut ' + v.cut.join('/') : ' whole')).join(', '));
  ok('nothing offers to share a draw that has not happened',
     beforeDraw === false && afterDraw === true && drawn === 8,
     'before ' + beforeDraw + ', after ' + afterDraw + ', ' + drawn + ' groups');

  /* Every card the same size and every row in them the same height, which
     is how Nikola wants them. A tournament three men played has a row
     fewer, so its card runs out of results early and the room left over
     stays at the bottom rather than being shared between the rows. */
  const wide = await ctx.newPage({ viewport: { width: 1440, height: 900 },
                                   serviceWorkers: 'block' });
  await serveFakeSheet(wide);
  await wide.goto(ctx.base + '#tournaments');
  await wide.waitForTimeout(6500);
  const cards = await wide.evaluate(() =>
    [...document.querySelectorAll('#season-page .tourn:not([hidden])')].map(c => ({
      n: ((c.querySelector('.tourn-name') || {}).textContent || '').trim(),
      rows: c.querySelectorAll('.tr').length,
      h: Math.round(c.getBoundingClientRect().height),
      rowH: [...c.querySelectorAll('.tr')]
        .map(r => Math.round(r.getBoundingClientRect().height)),
      /* The gap between one result and the next, which is where a card
         that spreads its rows to fill the height puts the difference. */
      gaps: (() => {
        const rs = [...c.querySelectorAll('.tr')].map(r => r.getBoundingClientRect());
        const g = [];
        for (let i = 1; i < rs.length; i++) g.push(Math.round(rs[i].top - rs[i - 1].bottom));
        return g;
      })(),
    })));
  await wide.close();
  const byRows = {};
  cards.forEach(c => { (byRows[c.rows] = byRows[c.rows] || []).push(c.h); });
  const sizes = Object.keys(byRows).map(Number).sort((a, b) => a - b);
  ok('every tournament card is the same size, however many played',
     cards.length > 6 && sizes.length > 1 &&
     new Set(cards.map(c => c.h)).size === 1,
     sizes.map(k => k + ' played \u2192 ' + [...new Set(byRows[k])].join('/') + 'px').join(', '));
  /* And a row is a row wherever you look at it: a card short of a man does
     not spread its results to fill the height, it runs out early and the
     room left over stays at the bottom. */
  const everyRow = cards.flatMap(c => c.rowH);
  const everyGap = cards.flatMap(c => c.gaps);
  ok('and every row in them stands the same height, the space between them too',
     everyRow.length > 20 && everyGap.length > 14 &&
     Math.max(...everyRow) - Math.min(...everyRow) <= 1 &&
     Math.max(...everyGap) - Math.min(...everyGap) <= 1,
     'rows ' + [...new Set(everyRow)].sort((a, b) => a - b).join('/') +
     'px, gaps ' + [...new Set(everyGap)].sort((a, b) => a - b).join('/') + 'px');

  /* Two game plans rest on no logged matches and their card left that line
     blank, and one author's name was typed without its diacritic, so the
     same man was Golranče everywhere else and Golrance here. Names that
     belong to the crew come from the sheet; a hand-typed one drifts. */
  await pg.evaluate(() => { location.hash = '#tactics'; });
  await pg.waitForTimeout(2200);
  const plans = await pg.evaluate(() => {
    const cards = [...document.querySelectorAll('.tc-card')];
    return {
      cards: cards.map(c => ({
        stat: ((c.querySelector('.tcc-stat') || {}).textContent || '').trim(),
        by: ((c.querySelector('.tcc-by') || {}).textContent || '').replace(/^by\s+/, '').trim(),
        h: Math.round(c.getBoundingClientRect().height),
      })),
      known: (typeof KNOWN_NICKS !== 'undefined') ? [...KNOWN_NICKS] : [],
    };
  });
  ok('every game plan card says what it rests on, and they are one height',
     plans.cards.length > 4 && plans.cards.every(c => c.stat) &&
     new Set(plans.cards.map(c => c.h)).size === 1,
     plans.cards.filter(c => !c.stat).length + ' blank, heights ' +
     [...new Set(plans.cards.map(c => c.h))].join(', '));
  const strangers = [...new Set(plans.cards.map(c => c.by))]
    .filter(a => a && plans.known.length && !plans.known.includes(a));
  ok('and every name on one is spelt the way the sheet spells it',
     strangers.length === 0,
     strangers.join(', ') || plans.known.length + ' names from the sheet');

  /* A card names the champion, and the player of the season where one is
     recorded. The early seasons have nobody down, so they say nothing at
     all: no label, no empty line, and the card is simply shorter. */
  await pg.evaluate(() => { location.hash = '#history'; });
  await pg.waitForTimeout(2200);
  const hof = await pg.evaluate(() => {
    const cards = [...document.querySelectorAll('#p-history .year')];
    return cards.map(c => ({
      yr: (c.querySelector('.yr') || {}).textContent,
      rows: c.querySelectorAll('.row').length,
      blank: [...c.querySelectorAll('.row')].some(r =>
        !((r.querySelector('.v') || {}).textContent || '').trim()),
      labels: c.querySelectorAll('.row .k').length,
      h: Math.round(c.getBoundingClientRect().height),
    }));
  });
  ok('every season in the hall of fame names a champion',
     hof.length > 8 && hof.every(c => c.rows >= 1 && c.rows <= 2 && !c.blank),
     hof.filter(c => c.rows < 1 || c.rows > 2 || c.blank).map(c => c.yr).join(', ') ||
     hof.length + ' seasons');
  ok('and a card with no player of the season leaves the line out entirely',
     hof.some(c => c.rows === 2) && hof.every(c => c.labels === c.rows),
     hof.filter(c => c.labels !== c.rows).map(c => c.yr).join(', ') ||
     hof.filter(c => c.rows === 1).length + ' of ' + hof.length + ' name only a champion');

  /* The ratings in the ideal teams are whole numbers, so they are written
     as whole numbers: a rating of eight is "8" and never "8.0". One that
     does carry a decimal keeps it. */
  await pg.evaluate(() => { location.hash = '#bestxi'; });
  await pg.waitForTimeout(2200);
  const rats = await pg.evaluate(() => {
    const out = [];
    /* The number used to be the circle's only child; it is in a tab of
       its own now, because the man's face fills the circle. */
    document.querySelectorAll('#season-page .xi-dot.has-rt').forEach(d => {
      const v = d.querySelector('.xi-val');
      out.push((v ? v.textContent : '').trim());
    });
    document.querySelectorAll('#season-page .xl-num').forEach(x => {
      const s = (x.textContent || '').trim();
      if (/rating$/.test(s)) out.push(s.replace(/rating$/, ''));
    });
    return out.filter(s => s && s !== '\u2014');
  });
  ok('a whole rating is written whole, with nothing after the point',
     rats.length >= 11 && rats.every(s => /^\d{1,2}(\.[1-9])?$/.test(s)),
     rats.filter(s => !/^\d{1,2}(\.[1-9])?$/.test(s)).join(', ') || rats.join(' '));

  /* A table wider than the phone gave no sign there was more of it to the
     right, and a shadow painted on the scroller itself hid behind the rows,
     which are opaque. The edge that still has table behind it is shaded. */
  const edges = await ctx.newPage({ viewport: { width: 390, height: 844 },
                                    serviceWorkers: 'block' });
  await serveFakeSheet(edges);
  await edges.goto(ctx.base + '#alltime');
  await edges.waitForTimeout(6500);
  const edgeAt = () => edges.evaluate(() => {
    const w = document.querySelector('#p-alltime .alltime-wrap');
    const sx = w && w.parentElement;
    if (!sx || !sx.classList.contains('sx')) return null;
    const on = c => sx.querySelector('.sx-edge.' + c).classList.contains('on');
    return { l: on('l'), r: on('r'), room: w.scrollWidth - w.clientWidth };
  });
  const atStart = await edgeAt();
  await edges.evaluate(() => {
    const w = document.querySelector('#p-alltime .alltime-wrap');
    w.scrollLeft = w.scrollWidth;
  });
  await edges.waitForTimeout(500);
  const atEnd = await edgeAt();
  /* The ad hoc table is on the front page now, under the board: it is the
     month being played, which is what the front page is about. */
  await edges.evaluate(() => { location.hash = ''; routeSeason(); });
  await edges.waitForTimeout(2500);
  const fits = await edges.evaluate(() => {
    const w = document.getElementById('home-adhoc');
    const sx = w && w.parentElement;
    if (!sx || !sx.classList.contains('sx')) return null;
    const on = c => sx.querySelector('.sx-edge.' + c).classList.contains('on');
    return { l: on('l'), r: on('r') };
  });
  await edges.close();
  ok('a table with more of it off the side says so at that edge',
     !!atStart && atStart.room > 1 && atStart.r === true && atStart.l === false &&
     !!atEnd && atEnd.r === false && atEnd.l === true,
     JSON.stringify(atStart) + ' then ' + JSON.stringify(atEnd));
  ok('and a table that fits says nothing at either edge',
     !!fits && fits.l === false && fits.r === false, JSON.stringify(fits));

  /* A table of three or four columns was being held open to 520px, so the
     ad hoc standings scrolled sideways on a phone with room to spare. */
  const slimPg = await ctx.newPage({ viewport: { width: 390, height: 844 },
                                     serviceWorkers: 'block' });
  await serveFakeSheet(slimPg);
  await slimPg.goto(ctx.base + '#tournaments');
  await slimPg.waitForTimeout(6500);
  const slim = await slimPg.evaluate(() => {
    const out = [];
    document.querySelectorAll('.raw-wrap').forEach(w => {
      const tb = w.querySelector('table');
      if (!tb) return;
      out.push({ cols: tb.querySelectorAll('thead th').length,
                 over: w.scrollWidth > w.clientWidth + 1 });
    });
    return out;
  });
  await slimPg.close();
  ok('and a table of four columns fits a phone instead of scrolling sideways',
     slim.length > 0 && slim.every(x => x.cols > 4 || !x.over),
     JSON.stringify(slim));

  ok('a tournament arranged but not played is named as upcoming',
     ahead.named.length === 1 && ahead.block.includes(ahead.named[0]) &&
     !ahead.played.includes(ahead.named[0]),
     ahead.named.join(', ') + ' | played ' + ahead.played.length);
  ok('and it counts for nothing until it is',
     ahead.cards === ahead.played.length && counted.mostPlayed <= ahead.played.length &&
     counted.pts > 0,
     ahead.cards + ' cards, ' + ahead.played.length + ' played, most games ' +
     counted.mostPlayed);

  /* This is an ATP-style table: points are held from last season until
     the tournament that won them is played again, and a column still to
     come shows them in italics to say they are not defended yet. Which
     columns those are depends on the date, so the date is fixed here.
     The codes in the sheet are months, and the season runs September to
     August, which is the arithmetic this rests on. */
  for (const [when, until, played, pending] of [
        ['2026-10-20', '20261020', ['M9', 'M10'], ['M1', 'Q1', 'Y']],
        ['2027-04-25', '20270425', ['M9', 'M10', 'Q4', 'M1', 'M2', 'Q1', 'M4'], ['Q2', 'Y']]]) {
    const clock = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                      serviceWorkers: 'block' });
    await serveFakeSheet(clock, null, { until });
    await clock.addInitScript(`{
      const fixed = new Date('${when}T12:00:00Z').getTime();
      const Real = Date;
      class Fixed extends Real {
        constructor(...a) { if (!a.length) super(fixed); else super(...a); }
        static now() { return fixed; }
      }
      window.Date = Fixed;
    }`);
    await clock.goto(ctx.base + '#season-2027');
    await clock.waitForTimeout(6500);
    const cols = await clock.evaluate(() => {
      const head = [...document.querySelectorAll('#sp-breakdown thead tr')][1];
      const codes = head ? [...head.children].map(e => e.textContent.trim()) : [];
      const body = [...document.querySelectorAll('#sp-breakdown tbody tr')];
      const italic = codes.map((c, i) => body.some(r => {
        const cell = r.children[i + 2];
        return cell && cell.classList.contains('bd-it');
      }));
      return codes.map((c, i) => ({ code: c, italic: italic[i] }));
    });
    await clock.close();
    const toCome = cols.filter(c => c.italic).map(c => c.code);
    const done = cols.filter(c => !c.italic).map(c => c.code);
    ok('on ' + when + ' the breakdown italicises only what is still to come',
       cols.length > 6 && played.every(c => done.includes(c)) &&
       pending.every(c => toCome.includes(c)),
       'to come ' + JSON.stringify(toCome) + ', played ' + JSON.stringify(done));
  }

  /* Forty clicks taken at random across whatever is on the screen. After
     every one of them exactly one page has to be showing and it has to
     have something in it. The long version of this lives in
     tools/monkey.mjs and takes hundreds. */
  const mk = await ctx.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
                                 serviceWorkers: 'block' });
  await serveFakeSheet(mk);
  const thrown = [];
  mk.on('pageerror', e => thrown.push(String(e).split('\n')[0].slice(0, 70)));
  await mk.goto(ctx.base);
  await mk.waitForTimeout(5000);
  let seed = 20260101;
  const broke = [];
  /* Left to itself on a phone, forty clicks stay in the small
     neighbourhood the collapsed menu reaches, and a page that breaks is
     never visited. Every fifth click starts somewhere else. */
  const WHERE = ['', '#season', '#tournaments', '#bestxi', '#squad', '#h2h',
                 '#history', '#alltime', '#gallery', '#draw', '#tactics'];
  /* Taken at random the jumps missed pages, and a page that breaks when
     you arrive at it is only found by arriving at it. They go round the
     list in order, so every page is visited; the clicking inside each
     one stays random. */
  for (let k = 0; k < WHERE.length * 5; k++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    if (k % 5 === 0) {
      await mk.evaluate(h => { location.hash = h; }, WHERE[k / 5]);
      await mk.waitForTimeout(320);
    }
    const what = await mk.evaluate(r => {
      const all = [...document.querySelectorAll(
        '.page:not([hidden]) a[href], .page:not([hidden]) button, .top a, .top button')]
        .filter(e => { const b = e.getBoundingClientRect();
          return b.width > 4 && b.height > 4 && !e.disabled; });
      if (!all.length) { location.hash = ''; return '(nothing to click)'; }
      const e = all[r % all.length];
      const label = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 22);
      /* The race chart's own links are SVG anchors, and an SVG element has
         no click() to call: they take a dispatched event instead. */
      if (typeof e.click === 'function') e.click();
      else e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return label || e.tagName;
    }, seed);
    await mk.waitForTimeout(240);
    const state = await mk.evaluate(() => {
      const on = [...document.querySelectorAll('.page')].filter(e => !e.hidden);
      return { showing: on.length, id: on[0] ? on[0].id : '(none)',
               len: on[0] ? (on[0].textContent || '').trim().length : 0 };
    });
    if (state.showing !== 1 || state.len < 40)
      broke.push('after "' + what + '": ' + JSON.stringify(state));
    if (broke.length > 2) break;
  }
  await mk.close();
  ok('a clicking tour of every page leaves one page showing, every time',
     broke.length === 0, broke.slice(0, 2).join(' | '));
  ok('and none of them throws', thrown.length === 0, [...new Set(thrown)].slice(0, 2).join(' | '));

  /* The squad cards and the table are two views of the same season, and
     the number that has to agree is the one the card calls Current Pts. */
  const sq = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                 serviceWorkers: 'block' });
  await serveFakeSheet(sq);
  await sq.goto(ctx.base + '#season');
  await sq.waitForTimeout(6500);
  const inTable = await sq.evaluate(() => {
    const o = {};
    document.querySelectorAll('#sp-standings tr').forEach(tr => {
      const n = (tr.querySelector('.nm') || {}).textContent;
      const p = tr.querySelector('.pts');
      if (n && p) o[n.trim()] = p.textContent.trim();
    });
    return o;
  });
  await sq.evaluate(() => { location.hash = '#squad'; });
  await sq.waitForTimeout(1800);
  const onCards = await sq.evaluate(() => {
    const o = {};
    document.querySelectorAll('#p-squad .card').forEach(c => {
      const nick = (c.querySelector('.nick') || {}).textContent;
      const cells = [...c.querySelectorAll('.squad-stats > *')];
      const pts = cells.find(e => /points/i.test(e.textContent));
      if (nick && pts) o[nick.trim()] =
        pts.textContent.replace(/points/i, '').replace(/\s+/g, ' ').trim();
    });
    return o;
  });
  await sq.close();
  const whoTable = Object.keys(inTable);
  const disagree = whoTable.filter(n => onCards[n] !== inTable[n]);
  ok('every squad card carries the points the table gives that man',
     whoTable.length > 2 && Object.keys(onCards).length >= whoTable.length &&
     disagree.length === 0,
     disagree.map(n => n + ': card ' + onCards[n] + ' vs table ' + inTable[n]).join(', ') ||
     JSON.stringify(inTable));

  /* The team of the season is picked by an algorithm, so a check that
     runs the algorithm proves nothing. What can be asked is that the
     eleven it picks are eleven men who actually played: every name on
     that pitch has to appear in the season's own list of performances,
     and the list written under the pitch has to be the same eleven. */
  const bestXi = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                     serviceWorkers: 'block' });
  await serveFakeSheet(bestXi);
  await bestXi.goto(ctx.base + '#bestxi');
  await bestXi.waitForTimeout(6500);
  const eleven = await bestXi.evaluate(() => {
    const strip = s => (s || '').replace(/\s+/g, ' ').trim();
    const onPitch = [...document.querySelectorAll('#season-page .xi-nm')].map(e => strip(e.textContent));
    const listed = [...document.querySelectorAll('#season-page .xl-who b')].map(e => {
      const em = e.querySelector('em');
      const c = em ? strip(em.textContent) : '';
      return strip(e.textContent).replace(new RegExp(c + '$'), '').trim();
    });
    /* The eleven is picked from the best players recorded against each
       tournament, not from the list of performances: that list only ranks
       them. Checking against the wrong one passes whatever happens. */
    const named = new Set();
    (typeof CUR_TOURNAMENTS !== 'undefined' ? CUR_TOURNAMENTS : []).forEach(t => {
      const all = (t.allBest && t.allBest.length)
        ? t.allBest : [].concat(...(t.teams || []).map(tm => tm.best || []));
      all.forEach(b => { if (b && b.name) named.add(strip(b.name)); });
    });
    return { onPitch, listed, played: named.size,
             strangers: listed.filter(n => !named.has(n)) };
  });
  await bestXi.close();
  /* the pitch shows surnames, the list shows full names, so they are
     matched by the pitch name being the tail of the listed one */
  const sameMen = eleven.onPitch.length === 11 && eleven.listed.length === 11 &&
    eleven.onPitch.every(short =>
      eleven.listed.some(full => full === short || full.endsWith(' ' + short) ||
                                 full.split(' ').pop() === short.split(' ').pop()));
  ok('the eleven on the pitch is the eleven written under it',
     sameMen, eleven.onPitch.slice(0, 3) + ' vs ' + eleven.listed.slice(0, 3));
  ok('and every one of them was named best in a tournament this season',
     eleven.played > 10 && eleven.strangers.length === 0,
     eleven.strangers.slice(0, 3).join(', ') || (eleven.played + ' men named'));

  /* The tournaments page filters by kind and by man. */
  const filt = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                   serviceWorkers: 'block' });
  await serveFakeSheet(filt);
  await filt.goto(ctx.base + '#tournaments');
  await filt.waitForTimeout(6500);
  const listed = () => filt.evaluate(() => {
    const cards = [...document.querySelectorAll('#season-page .tourn')]
      .filter(e => e.offsetParent !== null);
    return { n: cards.length,
             cats: [...new Set(cards.map(c => {
               const t = c.querySelector('.tourn-cat'); return t ? t.textContent.trim() : '?'; }))],
             texts: cards.map(c => c.textContent) };
  });
  /* Both filters are menus on the season page now. They used to be a row
     of chips and a menu on a page of their own. */
  const byKind = {};
  for (const [label, code] of [['All', 'all'], ['Monthly', 'M'], ['Quarterly', 'Q'],
                               ['Ad hoc', 'D'], ['Annual', 'Y']]) {
    await filt.selectOption('#sp-tf-cat', code);
    await filt.waitForTimeout(450);
    const r = await listed();
    byKind[label] = { n: r.n, cats: r.cats };
  }
  ok('each kind of tournament shows only its own, and together they are all of them',
     byKind.All.n > 6 && byKind.All.n ===
       byKind.Monthly.n + byKind.Quarterly.n + byKind['Ad hoc'].n + byKind.Annual.n &&
     ['Monthly', 'Quarterly', 'Ad hoc', 'Annual'].every(k =>
       byKind[k].cats.length === 1 && byKind[k].cats[0] === k),
     JSON.stringify(byKind));

  /* And by man. Two of the ten are short of somebody, which is the only
     reason this can be told apart from no filter at all. */
  await filt.selectOption('#sp-tf-cat', 'all');
  await filt.waitForTimeout(400);
  const all = await listed();
  const byMan = {};
  const names = await filt.evaluate(() =>
    [...document.querySelectorAll('#sp-tf-player option')].map(o => o.value).filter(v => v !== 'all'));
  for (const n of names) {
    await filt.selectOption('#sp-tf-player', n);
    await filt.waitForTimeout(400);
    const r = await listed();
    byMan[n] = { n: r.n, missingHim: r.texts.filter(x => !x.includes(n)).length };
  }
  await filt.close();
  const counts = names.map(n => byMan[n].n);
  ok('picking a man shows the tournaments he was in and no others',
     names.length > 2 &&
     names.every(n => byMan[n].missingHim === 0 && byMan[n].n <= all.n) &&
     Math.min(...counts) < all.n,
     JSON.stringify(byMan));

  /* The race chart is the one place the season is drawn rather than
     written, and a drawing can disagree with the table above it without
     anybody noticing. Each man's name is painted at the end of his own
     line, in his own colour, so the two can be matched up and the order
     down the chart compared with the order down the table. */
  const race = await ctx.newPage({ viewport: { width: 1280, height: 900 },
                                   serviceWorkers: 'block' });
  await serveFakeSheet(race);
  await race.goto(ctx.base + '#season');
  await race.waitForTimeout(6500);
  const chart = await race.evaluate(() => {
    const num = s => Number(String(s || '').replace(/[^\d.-]/g, '')) || 0;
    const order = [];
    document.querySelectorAll('#sp-standings tr').forEach(tr => {
      const nm = (tr.querySelector('.nm') || {}).textContent;
      const p = tr.querySelector('.pts');
      if (nm && p) order.push({ name: nm.trim(), pts: num(p.textContent) });
    });
    const svg = document.querySelector('#sp-race svg');
    if (!svg) return { order, lines: [], labels: [] };
    const key = c => String(c || '').replace(/\s/g, '').toLowerCase();
    const lines = [...svg.querySelectorAll('polyline')].map(e => {
      const pts = (e.getAttribute('points') || '').trim().split(/\s+/);
      return { col: key(e.getAttribute('stroke') || getComputedStyle(e).stroke),
               y: +((pts[pts.length - 1] || '0,0').split(',')[1]), n: pts.length };
    });
    const names = order.map(o => o.name);
    const labels = [...svg.querySelectorAll('text')]
      .filter(e => names.includes(e.textContent.trim()))
      .map(e => ({ name: e.textContent.trim(), y: +(e.getAttribute('y') || 0),
                   col: key(e.getAttribute('fill') || getComputedStyle(e).fill) }));
    return { order, lines, labels };
  });
  await race.close();
  const matched = chart.labels.map(l => {
    const mine = chart.lines.find(x => x.col === l.col);
    return { name: l.name, y: mine ? mine.y : null, near: mine ? Math.abs(mine.y - l.y) < 12 : false };
  });
  const byChart = matched.filter(m => m.y != null).sort((a, b) => a.y - b.y).map(m => m.name);
  const byTable = chart.order.map(o => o.name);
  /* And the name opens him. It never had: the hover zones were drawn after
     the names, so the last column's zone lay over the strip the names sit
     in and swallowed every tap on one. */
  const opens = [];
  for (const who of ['Mili', 'Golran', 'Nino', 'Pe\u0111']) {
    await pg.evaluate(() => { location.hash = '#season'; });
    /* The season page fetches its own tabs and draws the chart when they
       land, so a fixed wait clicked where a label had been a moment
       earlier and opened whoever was there now. */
    await pg.waitForFunction(() => document.querySelectorAll('#sp-race a').length > 3,
      null, { timeout: 15000 }).catch(() => {});
    const box = await pg.evaluate(w => {
      const a = [...document.querySelectorAll('#sp-race a')]
        .find(x => x.textContent.startsWith(w));
      if (!a) return null;
      a.scrollIntoView({ block: 'center' });
      window.__raceY = null;
      return true;
    }, who);
    if (!box) { opens.push(who + ': no label'); continue; }
    /* And then it has to settle. The faces below arrive, the rows they
       sit in grow, the chart moves, and a label measured before that is
       eight pixels from where the thumb lands: which is another man's
       name, since the thinnest of these targets is eighteen pixels tall.
       A fixed wait was enough here and not on a slower machine, so this
       waits for the label to be found in the same place twice. */
    await pg.waitForFunction(w => {
      const a = [...document.querySelectorAll('#sp-race a')]
        .find(x => x.textContent.startsWith(w));
      if (!a) return false;
      const y = Math.round(a.getBoundingClientRect().top);
      const was = window.__raceY;
      window.__raceY = y;
      return was === y;
    }, who, { timeout: 20000, polling: 400 }).catch(() => {});
    const at = await pg.evaluate(w => {
      const a = [...document.querySelectorAll('#sp-race a')]
        .find(x => x.textContent.startsWith(w));
      /* Where a person aims: at the name, not at the middle of the clear
         rectangle behind it, which on the longest line is forty pixels
         above the word. */
      const r = (a.querySelector('text') || a).getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }, who);
    await pg.mouse.click(at.x, at.y);
    await pg.waitForTimeout(1400);
    const got = decodeURIComponent(await pg.evaluate(() => location.hash));
    if (!got.startsWith('#player-' + who)) opens.push(who + ' \u2192 ' + got);
  }
  await pg.evaluate(() => { location.hash = '#season'; });
  await pg.waitForTimeout(1300);
  ok('and tapping one of those names opens that man',
     opens.length === 0, opens.join(', ') || 'all four');

  ok('every man on the race chart has his name at the end of his own line',
     matched.length === byTable.length && matched.every(m => m.near) &&
     chart.lines.every(l => l.n > 3),
     JSON.stringify(matched));
  ok('and the chart finishes in the order the table does',
     byChart.length > 2 && byChart.join() === byTable.join(),
     byChart.join(' > ') + '  vs table  ' + byTable.join(' > '));

  /* The head to head is arithmetic over the all-time table and nothing
     else: who finished ahead in each season they both played, and what
     each of them averaged across those. Counted again here. */
  const duel = await ctx.newPage();
  await serveFakeSheet(duel);
  await duel.goto(ctx.base + '#h2h/Mili/Nino');
  await duel.waitForTimeout(6500);
  const d = await duel.evaluate(() => {
    const rows = (typeof VECNA !== 'undefined' ? VECNA.rows : []);
    const a = rows.find(r => r.name === 'Mili'), b = rows.find(r => r.name === 'Nino');
    let aw = 0, bw = 0, shared = 0, asum = 0, bsum = 0;
    (VECNA.seasons || []).forEach((y, i) => {
      const x = a.places[i], z = b.places[i];
      if (x == null || z == null || x === '' || z === '') return;
      shared++; asum += Number(x); bsum += Number(z);
      if (Number(x) < Number(z)) aw++; else if (Number(z) < Number(x)) bw++;
    });
    const txt = (document.getElementById('h2h-result').textContent || '')
      .replace(/\s+/g, ' ').trim();
    return { txt, aw, bw, shared,
             aavg: (asum / shared).toFixed(1), bavg: (bsum / shared).toFixed(1) };
  });
  await duel.close();
  ok('the head to head score is what the all-time table says it is',
     d.shared > 4 && d.txt.includes(d.aw + '-' + d.bw) &&
     d.txt.includes('across ' + d.shared + ' shared seasons'),
     d.aw + '-' + d.bw + ' over ' + d.shared + ' :: ' + d.txt.slice(0, 60));
  ok('and so are the two average finishes',
     d.txt.includes(d.aavg + 'Avg finish' + d.bavg),
     d.aavg + ' / ' + d.bavg);

  /* The records strip over the all-time table makes four claims about
     who has the most of something. They are worked out by the same
     function the squad cards use, so a check that calls that function
     proves nothing. These are counted again here, from the places in the
     all-time table, by hand. */
  const recs = await ctx.newPage();
  await serveFakeSheet(recs);
  await recs.goto(ctx.base + '#alltime');
  await recs.waitForTimeout(6500);
  const claim = await recs.evaluate(() => {
    const rows = (typeof VECNA !== 'undefined' ? VECNA.rows : []).map(r => ({
      name: r.name,
      seasons: r.places.filter(p => p != null && p !== '').length,
      titles: r.places.filter(p => Number(p) === 1).length,
      podiums: r.places.filter(p => Number(p) >= 1 && Number(p) <= 3).length,
    }));
    const top = key => rows.reduce((a, b) => (b[key] > a[key] ? b : a), rows[0]);
    const strip = [...document.querySelectorAll('#records > *')]
      .map(e => (e.textContent || '').replace(/\s+/g, ' ').trim());
    return {
      strip,
      titles: top('titles'), podiums: top('podiums'), seasons: top('seasons'),
      rows: rows.length,
    };
  });
  await recs.close();
  const said = (label, who, n, unit) =>
    (claim.strip.find(s => s.startsWith(label)) || '') ===
    label + who + n + ' ' + unit;
  ok('the records over the all-time table are what the table itself says',
     claim.rows > 3 &&
     said('Most Titles', claim.titles.name, claim.titles.titles, 'titles') &&
     said('Most Podiums', claim.podiums.name, claim.podiums.podiums, 'podiums') &&
     said('Most Seasons', claim.seasons.name, claim.seasons.seasons, 'seasons'),
     claim.strip.slice(0, 3).join(' | '));

  /* The breakdown is the table's own arithmetic shown term by term, so the
     terms have to add up to the total beside them, and that total has to
     be the number in the table above. Anything else and one of the two is
     lying to whoever is reading it. */
  const adds = await ctx.newPage();
  await serveFakeSheet(adds);
  await adds.goto(ctx.base + '#season-2022');
  await adds.waitForTimeout(6500);
  const sums = await adds.evaluate(() => {
    const num = s => Number(String(s || '').replace(/[^\d.-]/g, '')) || 0;
    const table = {};
    document.querySelectorAll('#sp-standings tr').forEach(tr => {
      const nm = (tr.querySelector('.nm') || {}).textContent;
      const pts = tr.querySelector('.pts');
      if (nm && pts) table[nm.trim()] = num(pts.textContent);
    });
    return [...document.querySelectorAll('#sp-breakdown tbody tr')].map(tr => {
      const c = [...tr.children];
      return { name: c[1].textContent.trim(),
               total: num(c[c.length - 1].textContent),
               cells: c.slice(2, -1).reduce((n, e) => n + num(e.textContent), 0),
               table: table[c[1].textContent.trim()],
               months: c.length - 3 };
    });
  });
  await adds.close();
  ok('every row of the breakdown adds up, and agrees with the table above it',
     sums.length > 2 && sums.every(r => r.months > 3 && r.cells === r.total && r.total === r.table),
     JSON.stringify(sums.slice(0, 2)));

  /* A man in the all-time record who is not in the squad any more still
     has a page, and it is the page where every empty state shows at once.
     Nothing on it should say the same thing twice. */
  const leftPg = await ctx.newPage();
  await serveFakeSheet(leftPg);
  await leftPg.goto(ctx.base + '#player-Duca');
  await leftPg.waitForTimeout(6000);
  const old = await leftPg.evaluate(() => {
    const txt = [...document.querySelectorAll('#player-page p, #player-page span, #player-page div')]
      .filter(e => !e.children.length)
      .map(e => (e.textContent || '').trim())
      .filter(s => s.length > 12);
    const seen = {}, twice = [];
    txt.forEach(s => { seen[s] = (seen[s] || 0) + 1; if (seen[s] === 2) twice.push(s); });
    return { on: (document.querySelector('.page:not([hidden])') || {}).id,
             nick: (document.getElementById('pp-nick') || {}).textContent,
             rows: document.querySelectorAll('#pp-career tr').length, twice };
  });
  await leftPg.close();
  ok('a man who has left the squad still has his record',
     old.on === 'player-page' && old.nick === 'Duca' && old.rows > 0, JSON.stringify(old).slice(0, 80));
  ok('and nothing on his page says the same thing twice',
     old.twice.length === 0, old.twice.slice(0, 2).join(' | '));

  /* A player's address opened cold draws before the season has arrived.
     It used to say the season could not be loaded and then sit there
     saying it while the season landed behind it. */
  const ppp = await ctx.newPage();
  await serveFakeSheet(ppp);
  /* Held back a second so the season certainly lands after the page has
     drawn, which is the case the redraw exists for. */
  await ppp.route('**/pub?gid=160889214*', async r => {
    await new Promise(res => setTimeout(res, 1200)); await r.fallback();
  });
  await ppp.goto(ctx.base + '#player-Mili');
  await ppp.waitForTimeout(6000);
  const pls = await ppp.evaluate(() => {
    const el = document.getElementById('pp-season');
    return { txt: (el.textContent || '').trim(),
             heads: [...document.querySelectorAll('#player-page .sec-head .idx')].map(e => e.textContent),
             perfHeads: document.querySelectorAll('#player-page .perf-head').length,
             back: (document.querySelector('#player-page .back-link') || {}).hash };
  });
  await ppp.close();
  ok('a player page opened cold catches up when the season lands',
     !/Could not load his seasons/.test(pls.txt) && /Winning Eleven/.test(pls.txt), pls.txt.slice(0, 70));
  ok('every block of the player page is headed like every other page',
     pls.heads.length === 5 && pls.perfHeads === 0, JSON.stringify(pls.heads) + ' perf:' + pls.perfHeads);
  ok('a player page points back at the squad it came from',
     pls.back === '#squad', String(pls.back));

  /* Ten seasons across and four hundred pixels of phone: scrolled right,
     the all-time table was a grid of medals with no way of telling whose
     row was whose. */
  const narrow = await ctx.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
                                     serviceWorkers: 'block' });
  await serveFakeSheet(narrow);
  await narrow.goto(ctx.base + '#alltime');
  await narrow.waitForTimeout(1500);
  await narrow.waitForSelector('.alltime tbody td.pl', { timeout: 15000 });
  const frozen = await narrow.evaluate(async () => {
    const w = document.querySelector('.alltime-wrap');
    w.scrollLeft = 300;
    await new Promise(r => setTimeout(r, 300));
    const cells = [...document.querySelectorAll('.alltime tbody td.pl')].slice(0, 6);
    const cell = cells[0];
    const cs = getComputedStyle(cell);
    /* Painted exactly what the row beside it is painted, or the frozen
       column reads as a stripe of highlight down the left of the table. */
    const painted = el => {
      for (let e = el; e; e = e.parentElement) {
        const bg = getComputedStyle(e).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
      }
      return '';
    };
    const same = cells.every(c => {
      const sib = c.parentElement.querySelector('td:not(.pl)');
      return sib && painted(c) === painted(sib);
    });
    return { scrolled: w.scrollLeft, same,
             held: Math.abs(cell.getBoundingClientRect().left - w.getBoundingClientRect().left) < 2,
             opaque: !/rgba/.test(cs.backgroundColor),
             name: (cell.textContent || '').trim() };
  });
  await narrow.close();
  ok('the name stays at the edge when the all-time table is scrolled across',
     frozen.scrolled > 100 && frozen.held && frozen.opaque && frozen.same && frozen.name.length > 1,
     JSON.stringify(frozen));

  /* An address nobody can reach by clicking is still an address somebody
     can be sent. Every one of them has to land somewhere real. */
  const strays = {};
  for (const h of ['#rubbish', '#player-Nobody', '#player-', '#season-1999', '#season-abc']) {
    await pg.goto(ctx.base + h);
    await pg.waitForTimeout(1800);
    strays[h] = await pg.evaluate(() => {
      const on = [...document.querySelectorAll('.page')].filter(e => !e.hidden).map(e => e.id);
      const main = document.querySelector('.page:not([hidden])');
      return { on, words: (main ? main.innerText : '').trim().split(/\s+/).length };
    });
  }
  ok('an address that means nothing lands on a page that means something',
     Object.values(strays).every(s => s.on.length === 1 && s.words > 20),
     JSON.stringify(strays));
  ok('and a man the league has never heard of lands on the squad',
     strays['#player-Nobody'].on[0] === 'p-squad', strays['#player-Nobody'].on.join());

  /* The same count, in the third place it is shown. The head to head had
     its own, straight off the all-time row, so a man's title from a season
     after that table ends was missing from his name and from the row that
     compares the two of them. */
  await pg.goto(ctx.base + '#h2h');
  await pg.waitForTimeout(2500);
  const h2h = await pg.evaluate(() => {
    const a = document.getElementById('h2h-a'), b = document.getElementById('h2h-b');
    a.value = 'Mili'; a.dispatchEvent(new Event('change'));
    b.value = 'Nino'; b.dispatchEvent(new Event('change'));
    const el = document.getElementById('h2h-result');
    const subs = [...el.querySelectorAll('.h2h-team .sub')].map(e => e.textContent.trim());
    const rows = [...el.querySelectorAll('.h2h-stat, .h2h-compare .row, .h2h-mid div')]
      .map(e => e.textContent.replace(/\s+/g, ' ').trim());
    return { subs, titles: rows.filter(r => /title/i.test(r)) };
  });
  /* Read off the same two men's own pages rather than written down here,
     so the check is about the two counts agreeing and not about what the
     sheet happens to say this week. */
  const cabinet = {};
  for (const who of ['Mili', 'Nino']) {
    await pg.goto(ctx.base + '#player-' + encodeURIComponent(who));
    await pg.waitForTimeout(2500);
    cabinet[who] = await pg.evaluate(() => {
      const s = (document.getElementById('pp-trophy-sub') || {}).textContent || '';
      if (/^No league titles/i.test(s)) return 0;
      if (/^One league title/i.test(s)) return 1;
      const m = s.match(/(\d+)/);
      return m ? Number(m[1]) : null;
    });
  }
  const shelf = {};
  for (const who of ['Mili', 'Pe\u0111a']) {
    await pg.evaluate(w => showPlayer(w), who);
    await pg.waitForTimeout(300);
    shelf[who] = await pg.evaluate(() => ({
      shown: document.getElementById('pp-trophies').getClientRects().length > 0,
      cups: document.querySelectorAll('#pp-trophies svg').length }));
  }
  ok('a man with no titles has no trophy cabinet, and a champion has his',
     Object.values(shelf).every(b => b.shown === b.cups > 0) && shelf.Mili.shown && !shelf['Pe\u0111a'].shown,
     JSON.stringify(shelf));
  const saidIn = s => {
    const m = (s || '').match(/(\d+)\s+titles?/);
    return m ? Number(m[1]) : null;
  };
  ok('the head to head counts titles the same way the rest of the site does',
     h2h.subs.length === 2 && cabinet.Mili != null &&
     saidIn(h2h.subs[0]) === cabinet.Mili && saidIn(h2h.subs[1]) === cabinet.Nino,
     JSON.stringify(h2h.subs) + ' against cabinets ' + JSON.stringify(cabinet));

  /* The eleven was a pitch and nothing else: the only way to learn why a
     man was on it was to hover his badge, which a phone cannot do. */
  await pg.goto(ctx.base + '#bestxi');
  await pg.waitForTimeout(3000);
  const xi = await pg.evaluate(() => ({
    dots: document.querySelectorAll('#sp-tots .xi-dot').length,
    rows: document.querySelectorAll('#sp-tots-list .xl-row').length,
    caps: document.querySelectorAll('#sp-tots-list .xl-who b em').length,
    numbered: [...document.querySelectorAll('#sp-tots-list .xl-n')].map(e => +e.textContent).join(),
  }));
  ok('the eleven is written out under the pitch, a row a man',
     xi.rows === xi.dots && xi.rows >= 10, xi.rows + ' rows, ' + xi.dots + ' on the pitch');
  ok('in picking order, with one captain',
     xi.caps === 1 && xi.numbered === [...Array(xi.rows)].map((_, i) => i + 1).join(),
     xi.caps + ' captains, ' + xi.numbered);

  /* A tab that answers 404 used to return quietly here, leaving a heading
     with a rule under it and nothing else. */
  await pg.goto(ctx.base + '#season');
  await pg.waitForTimeout(6000);   // the season page fetches its own tabs
  /* Counted across the whole document this found the season page's cards
     too, once anything in the run had opened a season. The page it is
     about is the one to count. */
  const tourn = await pg.evaluate(() => ({
    cards: document.querySelectorAll('#season-page .tourn').length,
    cats: [...new Set([...document.querySelectorAll('#season-page .tourn-cat')].map(e => e.textContent.trim()))].sort().join(),
  }));
  ok('every tournament of the season is on its page, of every kind',
     tourn.cards === 10 && tourn.cats === 'Ad hoc,Annual,Monthly,Quarterly',
     tourn.cards + ' cards: ' + tourn.cats);
/* The month's mini tournaments are on the front page and nowhere else. */
  await pg.goto(ctx.base);
  await pg.waitForTimeout(4500);
  const mini = await pg.evaluate(() => {
    const cells = [...document.querySelectorAll('#home-adhoc thead th')].map(e => e.getBoundingClientRect().width);
    return { rows: document.querySelectorAll('#home-adhoc tr').length, onSeason: !!document.getElementById('sp-adhoc'),
             spread: Math.max(...cells) - Math.min(...cells),
             month: document.getElementById('home-adhoc-month').textContent };
  });
  ok('this month\u2019s mini tournaments are on the front page, in even columns',
     mini.rows >= 5 && !mini.onSeason && mini.spread < 1.5, JSON.stringify(mini));
  ok('and the month is named in English',
     /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/.test(mini.month), mini.month);
  await pg.goto(ctx.base + '#alltime');
  await pg.waitForTimeout(6000);
  const tens = await pg.evaluate(() => ({
    cards: document.querySelectorAll('.ten').length,
    rows: [...document.querySelectorAll('.ten')].filter(c => c.querySelector('h2').textContent !== 'National teams')
      .map(c => c.querySelectorAll('li').length),
    pics: [...document.querySelectorAll('.ten')].every(c => c.querySelectorAll('li:nth-child(n+4) img').length === 0),
    eleven: document.querySelectorAll('#at-xi .xi-dot').length,
    serbian: normTr(document.body.innerText).match(/\b(septembar|oktobar|januar|februar|avgust|ucesnika|takmicar|poeni|bodovi)\b/),
  }));
  ok('all time has its tens, and an eleven picked from every season',
     tens.cards >= 5 && tens.rows.every(n => n >= 5) && tens.pics && tens.eleven === 11, JSON.stringify(tens));
  /* A man who did it with several clubs opens to show them, and what they
     show has to add up to the number beside his name. */
  const spreadOut = await pg.evaluate(() => {
    const num = e => parseInt(e.textContent.replace(/\D/g, ''), 10), bad = []; let n = 0;
    const high = [...document.querySelectorAll('.ten li:not(.lead)')].map(l => l.getBoundingClientRect().height);
    document.querySelectorAll('.ten li').forEach(li => {
      const b = li.querySelector('button'); if (!b) return;
      n++; b.click();
      const sum = [...li.querySelectorAll('.tn-more b')].reduce((t, e) => t + num(e), 0);
      if (sum !== num(li.querySelector('.tn-v')) || b.getAttribute('aria-expanded') !== 'true' || !li.querySelector('.tn-more').offsetHeight) bad.push(b.textContent);
      b.click();
    });
    return { n, bad, uneven: Math.max(...high) - Math.min(...high) };
  });
  ok('a row of a ten opens to the clubs behind it, and they add up', spreadOut.n > 5 && !spreadOut.bad.length, JSON.stringify(spreadOut));
  ok('and every plain row of the tens is as high as the next', spreadOut.uneven < 2, JSON.stringify(spreadOut.uneven));
  const twins = await pg.evaluate(() => ({
    suarez: manKey('Luis Su\u00e1rez', 'UD Almer\u00eda') !== manKey('Luis Su\u00e1rez', 'Uruguay'),
    willian: manKey('Willian', 'Sociedade Esportiva Palmeiras') !== manKey('Willian', 'Chelsea FC'),
    one: clubOne('Atl\u00e9tico Madrid') === clubOne('Atl\u00e9tico de Madrid') && clubOne('Galatasaray') === clubOne('Galatasaray SK')
      && clubOne('SCO Angers') === clubOne('Angers SCO') && clubOne('Real Sociedad') !== clubOne('Real Sociedad B'),
    cards: document.querySelectorAll('#records-t .rec-card').length,
  }));
  ok('two men of one name stay two, and one club spelt two ways is one', twins.suarez && twins.willian && twins.one, JSON.stringify(twins));
  ok('the tournaments have their records beside the seasons', twins.cards === 4, String(twins.cards));
  /* Look anyone up: typing finds, Enter opens, a row leads on, and the
     numbers by team add up to the man's own. */
  await pg.fill('#fd-in', 'zzzz'); const nobody = await pg.evaluate(() => document.getElementById('fd-sug').textContent);
  const firstMan = await pg.evaluate(() => FIND.list.find(o => o.kind === 'footballer' && Object.keys(o.cl).length > 1).name);
  await pg.fill('#fd-in', firstMan.slice(0, 4)); await pg.press('#fd-in', 'Enter');
  await pg.waitForTimeout(300);
  const looked = await pg.evaluate(() => {
    const bad = FIND.list.filter(o => { const over = o.kind === 'footballer' ? Object.values(o.cl) : null;
      return over && ['apps', 'wins', 'pods'].some(k => over.reduce((t, x) => t + x[k], 0) !== o[k]); }).map(o => o.name);
    const shown = (document.querySelector('.fd-name') || {}).textContent, go = document.querySelector('.fd-row[href^="#team-"]');
    const pics = document.querySelectorAll('#finder .crew-pic').length;
    go.click();
    return { bad, shown, pics, shut: document.getElementById('fd-sug').hidden };
  });
  await pg.waitForTimeout(400);
  Object.assign(looked, await pg.evaluate(() => ({ next: document.querySelector('.fd-name').textContent,
    at: Math.round(document.getElementById('finder').getBoundingClientRect().top), hash: location.hash })));
  ok('anybody can be looked up, and his teams add up to him',
     !looked.bad.length && /Nobody/.test(nobody) && !!looked.shown && looked.next !== looked.shown && looked.shut, JSON.stringify(looked));
  ok('a row leads to an address of its own, and stays at the finder', /^#team-/.test(looked.hash) && looked.at > 0 && looked.at < 200, JSON.stringify(looked));
  ok('the finder shows no competitor a picture', looked.pics === 0, String(looked.pics));
  await pg.goBack(); await pg.waitForTimeout(400);
  ok('and back is the man before', await pg.evaluate(n => document.querySelector('.fd-name').textContent === n, looked.shown));
  /* Every name that is a link has to lead to somebody the finder knows. */
  const nowhere = await pg.evaluate(() => [...document.querySelectorAll('#p-alltime a[href^="#who-"],#p-alltime a[href^="#team-"]')].filter(a => {
    const m = a.getAttribute('href').match(/^#(who|team)-([^/]+)(?:\/(.+))?$/); const n = decodeURIComponent(m[2]), c = decodeURIComponent(m[3] || '');
    return !FIND.by[m[1] === 'who' ? 'm:' + manKey(n, c) : 'c:' + (clubOne(n) || normTr(n))]; }).map(a => a.textContent));
  ok('no name leads to nobody', !nowhere.length, nowhere.slice(0, 5).join(', '));
  const owned = await pg.evaluate(() => [...document.querySelectorAll('.cp-row')].map(r => (r.querySelector('.cp-n small').textContent.match(/\d+/g) || []).map(Number)));
  const acc = await pg.evaluate(async () => { const all = await allSeasons(), nick = SQUAD[0].nick, other = SQUAD[1].nick;
    const d = document.createElement('div'); d.innerHTML = rivalsOf(all, nick);
    const e = document.createElement('div'); e.innerHTML = rivalsOf(all, other);
    const read = (box, who) => { const a = [...box.querySelectorAll('.rv-box:first-child .cp-row')].find(x => x.querySelector('a').textContent === who);
      return a ? a.querySelector('.cp-n b').textContent.split(' - ').map(Number) : null; };
    const boxes = [...d.querySelectorAll('.rv-box')].map(b => b.querySelectorAll('.cp-row').length);
    return { one: read(d, other), two: read(e, nick), boxes, pics: d.querySelectorAll('.crew-pic').length }; });
  ok('two men keep the same account of each other, the other way round',
     acc.one && acc.two && acc.one[0] === acc.two[1] && acc.one[1] === acc.two[0] && acc.boxes[0] === acc.boxes[1] && !acc.pics, JSON.stringify(acc));
  ok('č, ć and đ come in the heading letters too', await pg.evaluate(async () =>
     (await document.fonts.load('600 20px Fredoka', 'čćđ')).length > 0));
  ok('and no competitor is pictured there', await pg.evaluate(() => !document.querySelector('.comps .crew-pic')));
  ok('each competition has an owner who won no more than were played', owned.length > 0 && owned.every(c => c[0] >= 1 && c[0] <= c[1]), JSON.stringify(owned));
  /* One name on the last line of a pitch, inside the pitch, on a phone. */
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(400);
  const keeper = await pg.evaluate(() => { const p = document.querySelector('#at-xi .xi-pitch').getBoundingClientRect();
    return Math.min(...[...document.querySelectorAll('#at-xi .xi-nm')].map(n => p.bottom - n.getBoundingClientRect().bottom)); });
  ok('the keeper keeps his name on a phone', keeper >= 4, keeper.toFixed(1) + 'px to spare');
  await pg.setViewportSize({ width: 1280, height: 900 });
  const walked = [];
  for (const y of [2018, 2023, 2027]) {
    await pg.goto(ctx.base + '#season-' + y); await pg.waitForTimeout(600);
    walked.push(await pg.evaluate(() => [...document.querySelectorAll('#sp-nav a')].map(a => a.getAttribute('href')).join(' ')));
  }
  ok('a season leads to the one before it and the one after',
     walked.join('|') === '#season-2019|#season-2022 #season-2024|#season-2026', walked.join('|'));
  await pg.goto(ctx.base);

  /* That section used to return quietly on a bad answer, leaving a heading
     with a rule under it and nothing else, which is the one shape this
     site does not allow. */
  await pg.route('**/docs.google.com/**gid=279143934**', r => r.fulfill({ status: 404, body: 'no' }));
  /* the page is already here, and a goto to the same address only moves
     the fragment: the tab is asked for again on a reload */
  await pg.reload();
  await pg.waitForTimeout(3500);
  const gone = await pg.evaluate(() => (document.getElementById('home-adhoc').textContent || '').trim());
  ok('and when that tab does not answer, it says so instead of leaving a hole',
     /could not load/i.test(gone) && /try again/i.test(gone), gone.slice(0, 50));
  await pg.unroute('**/docs.google.com/**gid=279143934**');

  /* The gallery used to learn its own contents from the GitHub API, which
     answers nothing at all anywhere but github.io and runs out sixty calls
     an hour where it does. */
  await pg.goto(ctx.base + '#gallery');
  await pg.waitForTimeout(2500);
  const pics = readFileSync(join(ROOT, 'pics.txt'), 'utf8').split('\n').filter(Boolean).length;
  const shown = await pg.evaluate(() => document.querySelectorAll('#gallery-grid .gallery-item img').length);
  ok('the gallery shows every picture in the repository without asking anybody',
     shown === pics && shown > 0, shown + ' of ' + pics);

  /* The grid was serving the originals, seventy-six megabytes of
     photographs straight off a phone, for tiles a few hundred pixels
     wide. It serves thumbnails; the original is what opens.

     Read straight after a repaint, before any picture has had the chance
     to fall back. A handful of requests whose names carry a space used to
     fail here, and the note in this place blamed route interception for
     it. That was wrong: the server below was not decoding the names, and
     it decodes now. The check under this one holds it. */
  const weigh = await pg.evaluate(() => {
    paintGallery(GALLERY.slice());
    const tiles = [...document.querySelectorAll('#gallery-grid img')];
    return { n: tiles.length,
             thumbs: tiles.filter(i => /^thumbs\//.test(i.getAttribute('src'))).length,
             fulls: tiles.filter(i => /^pics\//.test(i.dataset.full || '')).length,
             first: tiles[0].getAttribute('src') };
  });
  ok('the grid is thumbnails and the original is what opens',
     weigh.n === pics && weigh.thumbs === pics && weigh.fulls === pics,
     JSON.stringify(weigh));

  /* The note above is an excuse until somebody checks it, so here it is
     checked: a page with no route interception on it at all, every tile
     told to load now rather than when it scrolls into view, and the whole
     grid walked to the bottom. All seventy-seven have to arrive. Three of
     the names carry a space, which is the thing that goes wrong, and it
     goes wrong in servers that forget to decode rather than in the page. */
  const plain = await ctx.newPage({ viewport: { width: 1440, height: 2400 },
                                    serviceWorkers: 'block' });
  const refused = [];
  plain.on('response', r => { if (r.status() >= 400) refused.push(r.status() + ' ' + r.url()); });
  await plain.goto(ctx.base + '#gallery');
  await plain.waitForTimeout(3500);
  await plain.evaluate(() => {
    document.querySelectorAll('#gallery-grid img').forEach(i => { i.loading = 'eager'; });
  });
  for (let y = 0; y < 14; y++) {
    await plain.evaluate(k => window.scrollTo(0, k * 1800), y);
    await plain.waitForTimeout(320);
  }
  await plain.waitForTimeout(2200);
  const every = await plain.evaluate(() => {
    const im = [...document.querySelectorAll('#gallery-grid img')];
    return {
      total: im.length,
      loaded: im.filter(i => i.complete && i.naturalWidth > 0).length,
      broken: im.filter(i => i.complete && i.naturalWidth === 0)
                .map(i => decodeURIComponent(i.getAttribute('src'))).slice(0, 4),
    };
  });
  await plain.close();
  const lost = refused.filter(u => /thumbs\/|pics\//.test(u));
  ok('and every one of them arrives, spaces in the name and all',
     every.total === pics && every.loaded === pics && lost.length === 0,
     every.loaded + ' of ' + every.total +
     (every.broken.length ? ' | ' + every.broken.join(', ') : '') +
     (lost.length ? ' | ' + lost.slice(0, 2).join(', ') : ''));

  /* A tile whose thumbnail is missing falls back to its own original. If
     that is missing too the handler has to stop, and the first version of
     it compared an absolute src with a relative path, which never matched:
     it asked the server for the same picture for as long as the page was
     open. The worker is turned off for this one, because a request it
     answers never reaches the route that is counting. */
  const bare = await ctx.newPage({ viewport: { width: 1180, height: 1400 }, serviceWorkers: 'block' });
  await serveFakeSheet(bare);
  let asked = 0;
  await bare.route(/\/(pics|thumbs)\//, r => { asked++; return r.fulfill({ status: 404, body: '' }); });
  await bare.goto(ctx.base + '#gallery');
  await bare.waitForTimeout(3500);
  const first = asked;
  await bare.waitForTimeout(2500);
  ok('a picture that is not there is asked for twice at most, not for ever',
     first > 0 && asked - first < 5, first + ' then ' + asked);
  await bare.close();

  await pg.goto(ctx.base + '#draw');
  await pg.waitForTimeout(3000);
  /* The pairs panel starts with everybody in it. The pick order panel
     started with nobody, so pressing its button told you off for not
     choosing enough people before you had chosen anybody. */
  const ready = await pg.evaluate(async () => {
    const out = {};
    for (const [panel, btn, res] of [['order', 'ordDraw', 'ordResult'], ['pairs', 'pairDraw', 'pairResult']]) {
      document.querySelector('[data-panel="' + panel + '"]').click();
      await new Promise(r => setTimeout(r, 200));
      out[panel + 'Picked'] = document.querySelectorAll('.comp-chip.sel').length;
      document.getElementById(btn).click();
      await new Promise(r => setTimeout(r, 2600));
      const e = document.getElementById(res);
      out[panel] = e ? (e.textContent || '').trim().slice(0, 40) : '(none)';
    }
    return out;
  });
  ok('both draws start with everybody in them and draw at the first press',
     ready.orderPicked > 1 && !/select at least/i.test(ready.order)
       && !/select at least|pick four/i.test(ready.pairs),
     JSON.stringify(ready));

  /* The tiles were divs with the click handled on the grid, so not one of
     seventy-seven pictures could be reached without a mouse. */
  await pg.goto(ctx.base + '#gallery');
  await pg.waitForTimeout(2500);
  const keys = await pg.evaluate(async () => {
    const tiles = [...document.querySelectorAll('#gallery-grid .gallery-item')];
    const named = tiles.filter(b => /picture \d+ of \d+/i.test(b.getAttribute('aria-label') || '')).length;
    closeLightbox();
    tiles[0].focus();
    const got = document.activeElement === tiles[0];
    tiles[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    const open = !document.getElementById('img-lightbox').hidden;
    closeLightbox();
    return { n: tiles.length, buttons: tiles.filter(b => b.tagName === 'BUTTON').length, named, got, open };
  });
  ok('a keyboard can reach every picture and open one',
     keys.buttons === keys.n && keys.named === keys.n && keys.got && keys.open,
     JSON.stringify(keys));

  /* Seventy-seven pictures, and the only way to the next one was to close
     this one and find it in the grid behind. */
  const walk = await pg.evaluate(async () => {
    const wait = () => new Promise(r => setTimeout(r, 120));
    closeLightbox();
    const at = () => ({ count: document.getElementById('lb-count').textContent,
                        src: (document.getElementById('lightbox-img').src || '').split('/').pop(),
                        open: !document.getElementById('img-lightbox').hidden });
    document.querySelector('#gallery-grid img').click(); await wait();
    const first = at();
    document.getElementById('lb-next').click(); await wait();
    const second = at();
    document.getElementById('lb-prev').click();
    document.getElementById('lb-prev').click(); await wait();
    const wrapped = at();
    return { first, second, wrapped };
  });
  ok('and the lightbox walks it, with a count and a way round the end',
     walk.first.count === '1 / ' + pics && walk.second.count === '2 / ' + pics
       && walk.wrapped.count === pics + ' / ' + pics
       && walk.second.src !== walk.first.src,
     JSON.stringify(walk));
  /* the draw hands it one picture and no set, and then there is nowhere
     to walk to */
  const alone = await pg.evaluate(async () => {
    closeLightbox();
    openLightbox('pics/' + document.querySelector('#gallery-grid img').src.split('/').pop());
    await new Promise(r => setTimeout(r, 120));
    const out = { arrows: !document.getElementById('lb-next').hidden,
                  count: !document.getElementById('lb-count').hidden };
    closeLightbox();
    return out;
  });
  ok('one picture on its own gets no arrows and no count',
     !alone.arrows && !alone.count, JSON.stringify(alone));

  /* A rule that sets display beats the hidden attribute. The season page
     carried an empty bordered bar under its champion on every season that
     loaded, because the failure box was hidden and flex at once. */
  const ghosts = new Set();
  for (const h of ['', '#season', '#tournaments', '#bestxi', '#squad', '#h2h', '#history',
                   '#alltime', '#gallery', '#draw', '#tactics', '#season-2024', '#player-Mili']) {
    await pg.goto(ctx.base + h);
    await pg.waitForTimeout(h ? 1800 : 5000);
    (await pg.evaluate(() => [...document.querySelectorAll('[hidden]')]
      .filter(e => getComputedStyle(e).display !== 'none')
      .map(e => e.id || e.className || e.tagName))).forEach(g => ghosts.add(g));
  }
  ok('nothing the page has put away is still on the screen',
     ghosts.size === 0, [...ghosts].slice(0, 4).join(', '));

  /* There were no print styles at all, and a browser drops background
     colours when it prints: every page came out as pale grey text on
     white, which is to say blank. A game plan beside the console is the
     one thing here somebody would actually print. */
  await pg.goto(ctx.base + '#tactics');
  await pg.waitForTimeout(2200);
  await pg.click('.tc-card');
  await pg.waitForTimeout(900);
  await pg.emulateMedia({ media: 'print' });
  const paper = await pg.evaluate(() => {
    const lum = c => { const m = c.match(/\d+/g); return m ? (+m[0] * .299 + +m[1] * .587 + +m[2] * .114) : null; };
    const body = getComputedStyle(document.body);
    const text = [...document.querySelectorAll('#tc-rows td, .tc-set b, .sec-title h2')]
      .slice(0, 12).map(e => lum(getComputedStyle(e).color)).filter(v => v != null);
    const names = [...document.querySelectorAll('.tc-pl, .xi-nm')].slice(0, 6)
      .map(e => lum(getComputedStyle(e).color)).filter(v => v != null);
    const furniture = ['.top', 'footer', '.tc-mode', '#tc-reset']
      .map(s => document.querySelector(s)).filter(Boolean)
      .filter(e => getComputedStyle(e).display !== 'none').length;
    return { page: lum(body.backgroundColor), text, names, furniture };
  });
  await pg.emulateMedia({ media: 'screen' });
  ok('on paper the page is dark on white, not pale on white',
     paper.page > 240 && paper.text.length > 2 && paper.text.every(v => v < 120),
     `page ${paper.page}, text ${paper.text.slice(0, 4).join()}`);
  ok('and the names on the pitch stay light, because the pitch stays green',
     paper.names.length > 0 && paper.names.every(v => v > 200), paper.names.slice(0, 3).join());
  ok('and nothing you cannot use on paper is printed', paper.furniture === 0,
     paper.furniture + ' left');

  /* Text has to be readable against what is behind it. Measured on every
     page with a season in it, not on a stylesheet: what matters is the
     pair that ends up on the screen. The badges on the pitch are left out
     of the sweep because their colours come from the clubs rather than
     from this palette, and they are checked on their own terms below. */
  const dim = {};
  for (const h of ['', '#season', '#tournaments', '#bestxi', '#squad', '#h2h', '#history',
                   '#alltime', '#gallery', '#draw', '#tactics', '#player-Mili', '#season-2024']) {
    await pg.goto(ctx.base + h);
    await pg.waitForTimeout(h ? 1800 : 5000);
    const bad = await pg.evaluate(() => {
      const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const lum = s => { const m = s.match(/[\d.]+/g); if (!m) return null;
        if (m.length > 3 && parseFloat(m[3]) < 0.9) return null;
        return 0.2126 * lin(+m[0]) + 0.7152 * lin(+m[1]) + 0.0722 * lin(+m[2]); };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
          const l = lum(cs.backgroundColor); if (l != null) return l; } return null; };
      const out = [];
      document.querySelectorAll('.page:not([hidden]) *').forEach(el => {
        if (el.closest('.xi-dot')) return;
        if (el.children.length && ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
        const txt = (el.textContent || '').trim(); if (!txt || txt.length > 300) return;
        const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || +cs.opacity < 0.6) return;
        const fg = lum(cs.color), bg = bgOf(el); if (fg == null || bg == null) return;
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        const px = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 600;
        const need = (px >= 24 || (px >= 18.66 && bold)) ? 3 : 4.5;
        if (ratio < need) out.push((el.className || el.tagName) + ' ' + Math.round(ratio * 100) / 100
                                   + ' "' + txt.slice(0, 14) + '"');
      });
      return out;
    });
    bad.forEach(b => { dim[b.split(' "')[0]] = (dim[b.split(' "')[0]] || 0) + 1; });
  }
  ok('every word on the site clears the contrast it needs',
     Object.keys(dim).length === 0, Object.keys(dim).slice(0, 3).join(', '));

  /* A club's badge is coloured by the club, so the page cannot choose the
     background: it can only choose the better of ink and white to write
     on it, and for a while it chose by a luminance threshold instead. */
  const kits = await pg.evaluate(() => {
    const worse = [];
    const names = Object.keys(clubKitMap()).slice(0, 400);
    names.forEach(n => {
      const k = clubKit(n);
      const mine = kitContrast(k.bg, k.fg);
      const best = Math.max(kitContrast(k.bg, '#17132e'), kitContrast(k.bg, '#ffffff'));
      if (mine < 4.5 && mine < best - 0.01) worse.push(n + ' ' + Math.round(mine * 100) / 100
                                                       + ' < ' + Math.round(best * 100) / 100);
    });
    return { n: names.length, worse: worse.slice(0, 3) };
  });
  ok('and a club badge is written in the better of ink and white',
     kits.n > 0 && kits.worse.length === 0, kits.n + ' clubs: ' + kits.worse.join('; '));

  /* A country must wear its own flag. The lookup has a last resort where a
     club owns any word no other club uses, and Chile fell into it and wore
     the crest of Universidad de Chile: a badge was shown, so nothing
     complained, and only a person looking at the page could tell it was the
     wrong one. tools/flags.py writes down which id belongs to which
     country, and this holds the page to it. */
  const nationsTxt = existsSync(join(ROOT, 'crests', 'nations.txt'))
    ? readFileSync(join(ROOT, 'crests', 'nations.txt'), 'utf8').trim() : '';
  const nations = nationsTxt.split(';').filter(r => r.includes('|'))
    .map(r => r.split('|'));
  const strayFlag = await pg.evaluate(async (list) => {
    await clubCrestLoad();
    const bad = [];
    for (const [name, id] of list) {
      const got = crestSrc(name);
      if (got !== 'crests/' + id + '.webp') bad.push(name + ' -> ' + (got || 'nothing'));
    }
    return bad;
  }, nations);
  ok('every country wears its own flag and not some club crest',
     nations.length > 50 && strayFlag.length === 0,
     nations.length + ' countries: ' + strayFlag.slice(0, 4).join('; '));

  /* and they are all the same shape, so twenty of them in a column do not
     look like twenty different kinds of thing */
  const flagShape = await pg.evaluate(async (list) => {
    const sizes = {};
    await Promise.all(list.slice(0, 24).map(([, id]) => new Promise(done => {
      const im = new Image();
      im.onload = () => { sizes[im.naturalWidth + 'x' + im.naturalHeight] = 1; done(); };
      im.onerror = () => { sizes.missing = 1; done(); };
      im.src = 'crests/' + id + '.webp';
    })));
    return Object.keys(sizes);
  }, nations);
  ok('and every flag is cut to the same shape', flagShape.length === 1,
     flagShape.join(', '));

  /* A page shown on its own used to start at h2, so somebody moving by
     heading found no top level at all: twelve of the thirteen pages had
     no h1 between them, because the only one was the logo on the first. */
  const heads = {};
  for (const h of ['', '#season', '#tournaments', '#bestxi', '#squad', '#h2h', '#history',
                   '#alltime', '#gallery', '#draw', '#tactics', '#player-Mili', '#season-2024']) {
    await pg.goto(ctx.base + h);
    await pg.waitForTimeout(h ? 1500 : 4500);
    heads[h || 'home'] = await pg.evaluate(() => {
      const vis = el => el.getClientRects().length > 0;
      const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis)
        .map(e => +e.tagName[1]);
      let jump = 0;
      for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) jump++;
      return { ones: hs.filter(n => n === 1).length, first: hs[0], jump };
    });
  }
  const pages = Object.entries(heads);
  ok('every page carries one heading of its own at the top',
     pages.every(([, v]) => v.ones === 1 && v.first === 1),
     pages.filter(([, v]) => v.ones !== 1 || v.first !== 1).map(([k, v]) => k + ' ' + JSON.stringify(v)).join(' '));
  ok('and no page skips a heading level',
     pages.every(([, v]) => v.jump === 0),
     pages.filter(([, v]) => v.jump).map(([k]) => k).join(' '));

  ok('and none of it throws', errs.length === 0, errs[0] || '');
  await pg.close();
}


/* ---- pics: where the photographs and badges actually sit ----

   Every picture on this site stands beside words, and the eye notices a
   picture half a line out long before anybody can say why the page looks
   wrong. Nikola had to point out several of these one at a time, so they
   are measured now: a picture's middle against the middle of the words it
   stands with, and the left edge of a column of names against itself.    */
async function checkPics(ctx) {
  group('pictures');
  const pg = await ctx.newPage({ viewport: { width: 1180, height: 1200 } });
  await serveFakeSheet(pg);
  await pg.goto(ctx.base);
  await pg.waitForTimeout(4200);

  for (const entry of PAGES) {
    const [name] = entry;
    await open(pg, entry);
    await pg.waitForTimeout(600);

    const r = await pg.evaluate(() => {
      const seen = (el) => {
        const c = getComputedStyle(el);
        if (c.display === 'none' || c.visibility === 'hidden') return false;
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.height > 0;
      };
      /* the words beside a picture, as the browser lays them out */
      const textBox = (el) => {
        const rg = document.createRange();
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && n.textContent.trim()) {
            rg.selectNodeContents(n);
            const b = rg.getBoundingClientRect();
            if (b.height > 0) return b;
          } else if (n.nodeType === 1 && seen(n)) {
            /* Words only. A picture at the head of the cell is not where
               the name starts, and measuring to it reported every column
               with a photograph in its first rows as ragged when it was
               not. */
            const b = textBox(n);
            if (b) return b;
          }
        }
        return null;
      };

      const off = [];
      document.querySelectorAll('.face.on, .crest-slot, .crew-pic, .sb-pic.on')
        .forEach(pic => {
          if (!seen(pic)) return;
          const row = pic.parentElement;
          if (!row) return;
          const pb = pic.getBoundingClientRect();
          /* the words that share the line with it */
          let words = null;
          for (const sib of row.childNodes) {
            if (sib === pic) continue;
            if (sib.nodeType === 3 && sib.textContent.trim()) {
              const rg = document.createRange();
              rg.selectNodeContents(row);
              words = null;    // bare text in a row: measured below instead
            } else if (sib.nodeType === 1 && seen(sib)) {
              /* A badge pinned to the edge of its parent is not standing
                 beside the picture: the rating tab under a man's face on
                 the pitch is drawn below it on purpose. */
              if (getComputedStyle(sib).position === 'absolute') continue;
              /* The whole block, not its first line. A picture beside a
                 name and a club below it belongs on the middle of the
                 pair, which is what a row that centres its items does. */
              words = sib.getBoundingClientRect();
              if (words && words.height > 0) break;
            }
          }
          if (!words || !words.height) return;
          /* only things actually on one line together */
          if (words.height > pb.height * 2.4) return;
          const d = Math.abs((pb.top + pb.height / 2) - (words.top + words.height / 2));
          if (d > 2.5) {
            const what = (pic.className || '').split(' ')[0] + ' in ' +
              (row.className || row.tagName);
            off.push(what + ' out by ' + Math.round(d * 10) / 10);
          }
        });

      /* The space between a picture and the words beside it is a third of
         the picture, give or take. It had been set a place at a time:
         twelve pixels beside a 44px photograph, ten beside a 26px one, so
         the small ones looked loose and the big ones tight. */
      const gaps = [];
      document.querySelectorAll('.face.on, .crest-slot, .crew-pic, .sb-pic.on')
        .forEach(pic => {
          if (!seen(pic)) return;
          const row = pic.parentElement;
          if (!row || getComputedStyle(row).display.indexOf('flex') < 0) return;
          const pb = pic.getBoundingClientRect();
          /* The next thing along the row, so long as it really is next:
             where bare words sit between the picture and the next element
             the gap measured would be the words, which is not a gap. */
          let n = pic.nextSibling;
          while (n && n.nodeType === 3 && !n.textContent.trim()) n = n.nextSibling;
          if (!n || n.nodeType !== 1) return;
          let sib = n;
          while (sib && !seen(sib)) sib = sib.nextElementSibling;
          if (!sib) return;
          const sb = sib.getBoundingClientRect();
          const gap = Math.round((sb.left - pb.right) * 10) / 10;
          if (gap < 0 || gap > 40) return;          /* wrapped, or not a row */
          const share = gap / pb.width;
          if (share < 0.22 || share > 0.42)
            gaps.push((pic.className || '').split(' ')[0] + ' in ' +
              (row.className || row.tagName) + ': ' + gap + ' beside ' +
              Math.round(pb.width));
        });

      /* a column of names reads down one edge, whatever is in the cells */
      const ragged = [];
      document.querySelectorAll('table').forEach(tb => {
        const rows = [...tb.querySelectorAll('tbody tr')].filter(seen);
        if (rows.length < 3) return;
        const lefts = [];
        rows.forEach(tr => {
          const cell = tr.querySelector('td.perf-name, td.pl, td.name-cell');
          if (!cell || !seen(cell)) return;
          const b = textBox(cell);
          if (b && b.width > 0) lefts.push(Math.round(b.left));
        });
        if (lefts.length < 3) return;
        const lo = Math.min(...lefts), hi = Math.max(...lefts);
        if (hi - lo > 1.5) ragged.push((tb.className || tb.id ||
          (tb.closest('[id]') || {}).id || 'table') + ' spread ' + (hi - lo) + 'px');
      });
      return { off: [...new Set(off)], ragged: [...new Set(ragged)],
               gaps: [...new Set(gaps)] };
    });

    if (name === 'home') {
      /* The board copies the eleven's pitch rather than drawing its own,
         and a copy taken a moment too early holds eleven empty circles.
         It did, for as long as it took Nikola to notice. */
      const xi = await pg.evaluate(() => ({
        slots: document.querySelectorAll('#ov-pitch .face').length,
        shown: document.querySelectorAll('#ov-pitch .face.on').length,
      }));
      ok('the eleven on the board carries the same faces as its own page',
         xi.slots > 8 && xi.shown === xi.slots,
         xi.shown + ' of ' + xi.slots + ' circles have their man in them');
    }

    ok(`${name}: every picture sits on the middle of its words`,
       r.off.length === 0, r.off.slice(0, 4).join('; '));
    ok(`${name}: the space beside a picture is a third of it`,
       r.gaps.length === 0, r.gaps.slice(0, 4).join('; '));
    ok(`${name}: a column of names reads down one edge`,
       r.ragged.length === 0, r.ragged.slice(0, 3).join('; '));
  }
  await pg.close();
}

const run = {
  page: checkPage, code: checkCode, layout: checkLayout, a11y: checkA11y,
  states: checkStates, offline: checkOffline, tactics: checkTactics,
  eleven: checkEleven, draw: checkDraw, live: checkLive, pics: checkPics,
};
const chosen = want.length ? want : Object.keys(run);

const ctx0 = { swap: false, marker: '', count: false, counted: {}, patch: null };
const srv = await (async () => {
  const s = createServer((rq, rs) => {
    let p = rq.url.split('?')[0];
    /* Three pictures are named with a space in them, and the browser asks
       for those names percent-encoded. The other server in this file
       decodes; this one did not, so every live check has been running
       against a page with three broken tiles in its gallery. */
    try { p = decodeURIComponent(p); } catch (e) { /* leave it as it came */ }
    /* A stand-in for API-Football's photo server, which nothing in this
       workspace can reach. The page takes that host from a global, so a
       check can point it here and watch what the page does with a photo
       that arrives. */
    if (/^\/face\//.test(p)) {
      rs.writeHead(200, { 'content-type': 'image/png' });
      return rs.end(Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8' +
        'BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    }
    if (p === '/') p = '/index.html';
    const f = join(ROOT, p);
    if (!existsSync(f) || !f.startsWith(ROOT)) { rs.writeHead(404); return rs.end(); }
    let body = readFileSync(f);
    /* the staleness check needs a changed page without touching the repo */
    if (ctx0.swap && p === '/index.html') {
      /* The marker used to go in the title, until the page started naming
         itself in the tab and overwrote it a moment after load. It goes
         somewhere nothing on the page rewrites. */
      body = Buffer.from(String(body).replace('<html lang="en">',
        `<html lang="en" data-check="${ctx0.marker}">`));
    }
    /* Serve the page with one string swapped for another, so a check can
       put the site in a state the file itself is never left in. */
    if (ctx0.patch && p === '/index.html') {
      const [from, to] = ctx0.patch;
      const s0 = String(body);
      if (!s0.includes(from)) throw new Error('patch not found: ' + from.slice(0, 40));
      body = Buffer.from(s0.replace(from, to));
    }
    if (ctx0.count) ctx0.counted[p] = (ctx0.counted[p] || 0) + body.length;
    rs.writeHead(200, {
      'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    rs.end(body);
  });
  return new Promise(r => s.listen(8077, () => r(s)));
})();

const browser = await chromium.launch();
const base = 'http://localhost:8077/';
const context = await browser.newContext();
const ctx = {
  browser, base,
  newPage: async opts => {
    const c = opts ? await browser.newContext(opts) : context;
    const p = await c.newPage();
    /* Every page gets the stand-in photo server. The faces come from
       API-Football's own server when the site is live, and nothing in
       this workspace can reach it: left alone, every check that opens a
       page with footballers on it would sit waiting on twenty refused
       connections. */
    await p.addInitScript(() => { window.FACE_HOST_OVERRIDE = '/face/'; });
    p.on('close', () => { if (opts) c.close().catch(() => {}); });
    return p;
  },
  get swap() { return ctx0.swap; }, set swap(v) { ctx0.swap = v; },
  get marker() { return ctx0.marker; }, set marker(v) { ctx0.marker = v; },
  get count() { return ctx0.count; }, set count(v) { ctx0.count = v; },
  get patch() { return ctx0.patch; }, set patch(v) { ctx0.patch = v; },
  get counted() { return ctx0.counted; }, set counted(v) { ctx0.counted = v; },
};

for (const name of chosen) {
  if (!run[name]) { console.log(`no such group: ${name}`); continue; }
  await run[name](ctx);
}

await browser.close();
srv.close();
console.log(`\n${checks} checks, ${fails} failing`);
process.exit(fails ? 1 : 0);
