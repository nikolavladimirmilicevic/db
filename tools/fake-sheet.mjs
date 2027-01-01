/* A sheet that is not there.

   The site reads everything it shows from a published Google Sheet, and
   nothing in this workspace can reach docs.google.com. For months that meant
   the only state anybody here could see was the one where the sheet is down:
   a page of "could not load" notices. Half the stylesheet and most of the
   interesting rendering had never once been looked at.

   This answers those requests with a season made up here. It is not the real
   league and is not meant to be: it is a season shaped exactly like a real
   one, so every renderer runs, every table fills, and the parts of the site
   that only exist when the feed answers can be seen and checked.

   The CSV layouts below are reverse-engineered from the parsers in
   index.html, which is the only specification of them there is: parse26ta
   for the table, parse26tu for the tournaments, parse26i for performances.
   If a parser changes, this has to change with it, and the checks that use
   it will say so by failing.                                               */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/* Papaparse, to stand in for the copy the page fetches from a CDN. It
   sits in a sibling folder on the machine this was written on and
   wherever PAPA_PATH says on a machine that does not have that folder,
   such as a GitHub runner, where the job npm installs it. */
function papaPath(...fallback) {
  return process.env.PAPA_PATH || join(...fallback);
}
const PAPA = papaPath(HERE, '..', '..', 'work', 'node_modules', 'papaparse', 'papaparse.min.js');

export const CREW = ['Mili', 'Nino', 'Golranče', 'Peđa'];

const CLUBS = [
  ['Real Madrid', 'ESP'], ['Inter', 'ITA'], ['Arsenal', 'ENG'], ['Bayern', 'GER'],
  ['Porto', 'POR'], ['Napoli', 'ITA'], ['Chelsea', 'ENG'], ['Sevilla', 'ESP'],
];
/* enough men, and enough of each position, that a full eleven can be
   picked: the first draft had twelve and the site could only field ten,
   which is a fault of the made-up season and not of the picking */
const MEN = [
  ['Erling Haaland', 'FW'], ['Kylian Mbappé', 'FW'], ['Vinícius Júnior', 'FW'],
  ['Bukayo Saka', 'FW'], ['Lautaro Martínez', 'FW'], ['Rafael Leão', 'FW'],
  ['Jude Bellingham', 'MF'], ['Rodri', 'MF'], ['Kevin De Bruyne', 'MF'],
  ['Federico Valverde', 'MF'], ['Declan Rice', 'MF'], ['Pedri', 'MF'],
  ['Achraf Hakimi', 'DF'], ['Virgil van Dijk', 'DF'], ['Alphonso Davies', 'DF'],
  ['Rúben Dias', 'DF'], ['Antonio Rüdiger', 'DF'], ['Theo Hernández', 'DF'],
  ['Alisson', 'GK'], ['Gianluigi Donnarumma', 'GK'],
];

/* Ten tournaments across the season with a finishing order that moves
   about, so the table, the form and the all-time counters all have
   something to chew on.

   Two of them are short of a man, which is ordinary in a league of
   friends and is also the only way to tell whether the "all players"
   filter on the tournaments page filters anything: while everybody was in
   everything, picking a name and picking nobody gave the same ten cards
   and a filter that did nothing would have looked exactly the same. */
export const TOURNAMENTS = [
  { name: 'Septembarski kup',date: '14.09.2026.', cat: 'M', code: 'M9',  order: [0, 1, 2, 3] },
  { name: 'Oktobarski kup',  date: '12.10.2026.', cat: 'M', code: 'M10', order: [1, 0, 3, 2] },
  { name: 'Jesenji turnir',  date: '23.11.2026.', cat: 'Q', code: 'Q4',  order: [0, 2, 1, 3] },
  { name: 'Mali turnir',     date: '28.12.2026.', cat: 'D', code: 'D12', order: [2, 3, 0] },
  { name: 'Januarski kup',   date: '18.01.2027.', cat: 'M', code: 'M1',  order: [0, 3, 2, 1] },
  { name: 'Februarski kup',  date: '15.02.2027.', cat: 'M', code: 'M2',  order: [1, 2, 0, 3] },
  { name: 'Prolećni turnir', date: '21.03.2027.', cat: 'Q', code: 'Q1',  order: [0, 1, 3, 2] },
  { name: 'Aprilski kup',    date: '19.04.2027.', cat: 'M', code: 'M4',  order: [2, 0, 1] },
  { name: 'Letnji turnir',   date: '20.06.2027.', cat: 'Q', code: 'Q2',  order: [3, 0, 1, 2] },
  { name: 'Prvenstvo 2027',  date: '11.07.2027.', cat: 'Y', code: 'Y',   order: [0, 2, 3, 1] },
];

const PTS = { M: [1000, 600, 360, 180], Q: [2000, 1200, 720, 360],
              D: [300, 180, 110, 60], Y: [4000, 2400, 1440, 720] };

const csv = rows => rows.map(r => r.map(c => {
  const s = c == null ? '' : String(c);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}).join(',')).join('\r\n');

/* ---- the standings tab -------------------------------------------------
   Three header rows: a month row carrying Rang, Takmičar and Σ, a sub row
   carrying M/Q markers over each tournament column, then a row per man. */
/* The Σ column goes after the tournaments, not before them. It sat before
   them here for a while and nothing complained, because the parser that
   reads the standings finds every column by its name; but the breakdown
   under a season builds its month columns as everything between the man
   and the Σ, so with Σ second it had no months to show and a quarter of
   that page was quietly missing from every test. */
function tableCsv() {
  const month = ['', 'Rang', 'Takmičar'];
  const sub = ['', '', ''];
  /* The sub-row code is the category and the month, or the quarter for a
     quarterly: M9 is September's monthly, Q4 the autumn quarter. It used
     to be the day of the month here, which is not a thing the page can
     read: it works out whether a tournament is still to come by taking
     those digits as a month, so M18 became a date in the following July
     and the italics on the breakdown never settled. */
  TOURNAMENTS.forEach(t => { month.push(t.date.slice(3, 10)); sub.push(t.code); });
  month.push('Σ'); sub.push('');
  const total = {};
  CREW.forEach(n => (total[n] = { pts: 0, cells: [] }));
  TOURNAMENTS.forEach(t => {
    CREW.forEach((n, ci) => {
      const place = t.order.indexOf(ci);
      const p = place >= 0 ? PTS[t.cat][place] : 0;
      total[n].pts += p;
      total[n].cells.push(p || '');
    });
  });
  const ranked = [...CREW].sort((a, b) => total[b].pts - total[a].pts);
  const rows = [
    ['Tabela 2027'], [], month, sub,
    ...ranked.map((n, i) => ['', i + 1, n, ...total[n].cells, total[n].pts]),
  ];
  return csv(rows);
}

/* ---- the tournaments tab ----------------------------------------------
   One block per tournament: a label row with Naziv, an info row under it,
   a team header row, then one row per team. */
/* A season in progress: the tournaments tab holds only what has been
   played, while the table keeps last season's points in the columns that
   are still to come. That is the real mid-season state, and without it
   the italics on the breakdown can never be reached, because a season
   where everything has been played has nothing left to come. */
let PLAYED_UNTIL = null;
function playedSoFar() {
  if (!PLAYED_UNTIL) return TOURNAMENTS;
  const key = d => { const [dd, mm, yy] = String(d).split('.'); return yy + mm + dd; };
  return TOURNAMENTS.filter(t => key(t.date) <= PLAYED_UNTIL);
}
/* The one after the cutoff goes in with its teams listed and no places
   against them, which is how the sheet says a tournament is arranged but
   not yet played. Nothing in the harness produced one of those before, so
   the whole upcoming path on the page had never run. */
function nextUp() {
  if (!PLAYED_UNTIL) return null;
  const done = playedSoFar();
  return TOURNAMENTS[done.length] || null;
}
function tournamentsCsv(whole) {
  const rows = [];
  const soon = whole ? null : nextUp();
  if (soon) {
    rows.push(['Naziv', 'Datum', 'Kategorija']);
    rows.push([soon.name, soon.date, soon.cat]);
    rows.push(['Mesto', 'Bodovi', 'Tim', 'Zvezdice', 'Prosek', 'FW', 'MF', 'DF',
      'Takmičar 1', 'Takmičar 2']);
    soon.order.forEach((ci, k) => {
      const [club] = CLUBS[k % CLUBS.length];
      rows.push(['', '', club, '', '', '', '', '', CREW[ci], '']);
    });
    rows.push([]);
  }
  [...(whole ? TOURNAMENTS : playedSoFar())].reverse().forEach((t, ti) => {
    rows.push(['Naziv', 'Datum', 'Kategorija']);
    rows.push([t.name, t.date, t.cat]);
    rows.push(['Mesto', 'Bodovi', 'Tim', 'Zvezdice', 'Prosek', 'FW', 'MF', 'DF',
      'Takmičar 1', 'Takmičar 2',
      'Najbolji FW', '', 'Najbolji MF', '', 'Najbolji DF', '', 'Najbolji GK', '']);
    t.order.forEach((ci, place) => {
      const [club, nat] = CLUBS[(ti * 2 + place) % CLUBS.length];
      /* over the whole list for each position, not the first few of it:
         cycling over a window left the picker with three defenders in the
         entire season and an eleven that could only reach ten */
      const of = p => MEN.filter(m => m[1] === p);
      const nth = (p, n) => of(p)[(ti * 2 + place + n) % of(p).length];
      const fw = nth('FW', 0), mf = nth('MF', 1), df = nth('DF', 2), gk = nth('GK', 0);
      rows.push([place + 1, PTS[t.cat][place], club, (4.5 + place * 0.1).toFixed(1),
        (82 - place).toString(), fw[0], mf[0], df[0],
        CREW[ci], '',
        fw[0], (8.6 - place * 0.2).toFixed(1), mf[0], (8.3 - place * 0.1).toFixed(1),
        df[0], (8.1 - place * 0.1).toFixed(1), gk[0], (7.9 + place * 0.1).toFixed(1)]);
    });
    rows.push([]);
  });
  return csv(rows);
}

/* ---- the performances tab --------------------------------------------- */
/* The goals have to stop at the cutoff too. They did not, so a season with
   nothing played still had a top performer, and the empty state on the
   history and Best XI pages was only half-tested. The cutoff is about this
   season only: a finished season keeps all of its goals, so the tabs for
   past years ask for the whole thing. */
function scorersCsv(whole) {
  const rows = [['Igrač', 'Datum', 'Tim', 'Takmičar 1', 'Takmičar 2', 'Golovi', 'Asistencije', 'Ukupno']];
  const done = new Set((whole ? TOURNAMENTS : playedSoFar()).map(t => t.name));
  TOURNAMENTS.filter(t => done.has(t.name)).forEach((t, ti) => {
    t.order.forEach((ci, place) => {
      const [club] = CLUBS[(ti * 2 + place) % CLUBS.length];
      for (let k = 0; k < 3; k++) {
        const m = MEN[(ti * 4 + place * 2 + k) % MEN.length];
        const g = Math.max(0, 4 - place - k);
        const a = Math.max(0, 3 - k);
        if (!g && !a) continue;
        rows.push([m[0], t.date, club, CREW[ci], '', g, a, g + a]);
      }
    });
  });
  return csv(rows);
}


/* ---- the scoring tab, and the month's mini tournaments ----------------- */
function scoringCsv() {
  return csv([
    ['Bodovanje 2027'], [],
    ['Mesto', 'Mesečni (M)', 'Kvartalni (Q)', 'Ad hoc (D)', 'Godišnji (Y)'],
    ['1', 1000, 2000, 300, 4000],
    ['2', 600, 1200, 180, 2400],
    ['3', 360, 720, 110, 1440],
    ['4', 180, 360, 60, 720],
  ]);
}
function adhocCsv() {
  return csv([
    ['Ad hoc - Oktobar 2027'], [],
    ['Takmičar', 'Odigrano', 'Pobede', 'Bodovi'],
    ['Ukupno', 12, 12, 1200],
    ...CREW.map((n, i) => [n, 3, 3 - i > 0 ? 3 - i : 0, 300 - i * 60]),
  ]);
}

/* ---- the per-season tabs ----------------------------------------------
   Every completed season's page asks for four tabs and works out which is
   which by reading them, so the same four shapes serve every year. The
   gids come out of index.html, which is where the site keeps them. */
function seasonGids() {
  const src = readFileSync(join(HERE, '..', 'index.html'), 'utf8');
  const block = src.slice(src.indexOf('const SEASON_GIDS'), src.indexOf('const LEGACY_GID'));
  const out = {};
  const found = [...block.matchAll(/(\d{4}):\s*\[([^\]]+)\]/g)];
  /* A cutoff is about the season being played, not the ones already in the
     books. The newest year's tabs stop at it; every earlier year hands over
     its whole season, goals and tournaments alike. */
  const now = Math.max(...found.map(m => Number(m[1])));
  for (const m of found) {
    const whole = Number(m[1]) !== now;
    const gids = m[2].match(/"(\d+)"/g).map(s => s.replace(/"/g, ''));
    gids.forEach((g, i) => { out[g] = [tableCsv, () => scorersCsv(whole),
      () => tournamentsCsv(whole), scoringCsv][i]; });
  }
  const legacy = src.slice(src.indexOf('const LEGACY_GID'), src.indexOf('\n', src.indexOf('const LEGACY_GID')));
  for (const m of legacy.matchAll(/"(\d+)"/g)) out[m[1]] = scoringCsv;
  return out;
}

/* The all-time table and the list of champions both come off one tab that
   nothing here served, so the page fell back on the copy baked into it and
   the live path was never run once. The shape is a header row with a year
   per column, newest first, and a row per competitor holding where he
   finished, blank for a season he was not in.

   The league keeps its retired men on this list and nowhere else, which is
   how you can still look up a head to head against one. So the fake list
   holds ten names like the real one: the four who play now and six who
   used to, each over the years he was actually around for. */
export const VECNA_YEARS =
  [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017];
export const VECNA_WHO = [
  { name: 'Mili',     from: 2017, to: 2026 },
  { name: 'Nino',     from: 2018, to: 2026 },
  { name: 'Golranče', from: 2018, to: 2026 },
  { name: 'Peđa',     from: 2023, to: 2026 },
  { name: 'Srki',     from: 2017, to: 2025 },
  { name: 'Bogi',     from: 2018, to: 2024 },
  { name: 'Rajče',    from: 2017, to: 2020 },
  { name: 'Paša',     from: 2017, to: 2020 },
  { name: 'Laki',     from: 2017, to: 2019 },
  { name: 'Duca',     from: 2018, to: 2019 },
];
/* One place per man per season and no two the same, which is what a table
   of final standings is. Who was there decides the length of the column and
   the year decides the order, so the winner changes and everybody on the
   list has finished first at least once across ten seasons. */
export const vecnaYear = year => {
  const there = VECNA_WHO.filter(w => year >= w.from && year <= w.to).map(w => w.name);
  const turn = ((year % there.length) + there.length) % there.length;
  const order = there.slice(turn).concat(there.slice(0, turn));
  const out = {};
  order.forEach((n, k) => { out[n] = k + 1; });
  return out;
};
export const vecnaPlace = (who, year) => {
  const y = vecnaYear(year);
  return y[who] == null ? null : y[who];
};
function vecnaCsv() {
  const rows = [];
  rows.push(['Večna lista']);
  rows.push([]);
  rows.push(['Takmičar', ...VECNA_YEARS.map(String)]);
  VECNA_WHO.forEach(w => {
    rows.push([w.name, ...VECNA_YEARS.map(y => {
      const p = vecnaPlace(w.name, y);
      return p == null ? '' : String(p);
    })]);
  });
  return csv(rows);
}

const TABS = {
  '528457305': tableCsv,      // the table
  '160889214': tournamentsCsv,// the tournaments
  '1812145198': scorersCsv,   // the performances
  '493895695': scoringCsv,    // how points are awarded
  '279143934': adhocCsv,      // this month's mini tournaments
  '644950156': vecnaCsv,      // the all-time list, and who won each season
  ...seasonGids(),            // every completed season's four tabs
};

/* Put this on a Playwright page or context and the site believes it has a
   sheet. Tabs that are not faked answer 404, which is what the site already
   knows how to survive, and the fonts and the CSV parser come from here
   rather than from a network this workspace does not have. */
export async function serveFakeSheet(target, mangle, opts) {
  /* until: 'YYYYMMDD', the day the season has been played up to. */
  PLAYED_UNTIL = (opts && opts.until) || null;
  await target.route('**/cdnjs.cloudflare.com/**', route => {
    if (/papaparse/i.test(route.request().url())) {
      return route.fulfill({ status: 200, contentType: 'application/javascript',
                             body: readFileSync(PAPA, 'utf8') });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await target.route('**/fonts.googleapis.com/**', route =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await target.route('**/fonts.gstatic.com/**', route =>
    route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }));
  await target.route('**/docs.google.com/**', route => {
    const gid = (route.request().url().match(/[?&]gid=(\d+)/) || [])[1];
    const make = TABS[gid];
    if (!make) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'no such tab' });
    /* A sheet that is gone is the failure every loader is written for. A
       sheet that answers two hundred with the wrong thing in it is the one
       nobody writes for, so pass a mangle(gid, csv) and find out. */
    const body = mangle ? mangle(gid, make()) : make();
    return route.fulfill({ status: 200, contentType: 'text/csv', body: String(body) });
  });
}

export const FAKE = { TOURNAMENTS, CREW, tableCsv, tournamentsCsv, scorersCsv };
