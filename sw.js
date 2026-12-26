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

const CACHE = 'db-shell-v5';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-512-maskable.png',
  'apple-touch-icon.png', 'share.jpg', 'pes-players.txt', 'pics.txt'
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

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  /* Anything that is not ours is left entirely alone: the sheet, fonts, any
     third party. Not touching it is also what keeps the live data live. */
  if (url.origin !== self.location.origin) return;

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
});
