/* Deaf Boys League service worker.

   It used to cache nothing and answer every request with a bare fetch, which
   kept the data perfectly fresh and made the installed app WORSE than no app
   at all: with no signal the fetch rejects, respondWith hands back a network
   error, and the page will not open. Without a worker the browser would at
   least have served its own copy.

   Network first, then the cupboard. Online, every answer comes from the
   network and is what it always was. Offline, the shell opens from a copy
   kept here and the page says for itself that the table could not be loaded,
   which it now does properly.

   The sheet is still never cached here, and nothing cross-origin is: the
   worker does not touch it, so a sheet that answers always answers for
   itself. Keeping the last answer is the page's own business, in
   localStorage, where it can say at the top of the screen which hour it is
   showing and offer to try again. A visitor reading last week's table
   without being told is worse off than one reading no table at all; a
   visitor reading last week's table and told so is better off than both. */

const CACHE = 'db-shell-v10';
/* './' used to be in here next to 'index.html'. They are the same half
   megabyte under two names, so a first visit fetched the page three times:
   once to open it and once for each of these. The fetch handler already
   answers a navigation with the cached index.html, so one name is enough. */
const SHELL = [
  'index.html', 'tactics.js', 'vendor/papaparse.min.js',
  'fonts/inter.woff2', 'fonts/inter-ext.woff2', 'fonts/nunito.woff2', 'fonts/nunito-ext.woff2',
  'fonts/fredoka.woff2', 'fonts/fredoka-ext.woff2', 'fonts/fredoka-sr.woff2', 'manifest.webmanifest',
  /* The masthead and the mark used to be inside the page, which cost their
     bytes on every visit; out here they cost them once. The photo behind
     the hero is out here too and deliberately not in this list: it is
     decorative, at a twentieth of its strength, and nobody misses it. */
  'logo.png', 'mark.png',
  'icon-192.png', 'icon-512.png', 'icon-512-maskable.png',
  'apple-touch-icon.png', 'share.jpg', 'pes-players.txt', 'pics.txt',
  'flags/Esp.png', 'flags/Eng.png', 'flags/Ita.png', 'flags/Fra.png', 'flags/Ned.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      /* one missing file must not sink the install, so they go in one by one */
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* The page is network first, because it is the app: a change published
   has to arrive the next time somebody opens it, not the time after.

   Everything else of ours is a file that changes only when the site is
   published, and under network first every one of them was fetched again
   on every visit, which on a phone meant a third of a megabyte of player
   positions each time. Those come from the cupboard at once and are
   fetched in the background for next time, so a second visit paints
   immediately and is at worst one publish behind on a reference file. */
function isPage(req, url) {
  return req.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.endsWith('/');
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  /* Anything that is not ours is left entirely alone: the sheet, fonts, any
     third party. Not touching it is also what keeps the live data live. */
  if (url.origin !== self.location.origin) return;

  if (isPage(req, url)) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(hit =>
            hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined)
          )
        )
    );
    return;
  }

  /* The lists that say which picture belongs to whom are a different kind
     of file from the rest. They are tiny, a hundred bytes or so each, and
     they change whenever a new footballer or club turns up in the sheet.
     Served from the cupboard first, a man whose photograph was added this
     morning has none until the second visit after it, which is exactly how
     Pascal Groß came to be missing a face that was sitting right there in
     the file. Asked for first, found second. */
  if (/^\/?(.*\/)?(faces\/|crests\/index\.txt|crests\/nations\.txt)/.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => {
      /* Asking again for a file that has not changed costs the same bytes
         whether it is on the critical path or behind it, and on a phone on
         mobile data that is most of a megabyte a visit. A copy taken in the
         last six hours is taken as current and nothing is asked. */
      if (hit && fresher(hit, 6 * 60 * 60 * 1000)) return hit;
      const fresh = fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});

function fresher(res, ms) {
  const d = res.headers.get('date');
  if (!d) return false;
  const at = Date.parse(d);
  return !!at && (Date.now() - at) < ms;
}
