/* Bác Hơi — Service Worker */
const SHELL_CACHE = 'biahoi-shell-v170';
const CDN_CACHE   = 'biahoi-cdn-v2';
// The saved copy of the spots (data/spots-copy.json), shown when the database
// can't be reached. Its own cache, so it outlives app updates.
const DATA_CACHE  = 'biahoi-data-v1';
const SAVED_COPY  = '/data/spots-copy.json';

const SHELL_URLS = [
  '/',
  '/index.html',
  '/styles.css',
  '/assets/map-pins.css',
  '/app.js',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/og-card.png',
  '/404.html',
];

const CDN_HOSTS = [
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

/* ── Install: pre-cache app shell ── */
// An update waits here until the user taps Refresh in the app (see below),
// so a page never switches versions underneath someone.
// {cache: 'reload'} skips the browser's HTTP cache, so a new version caches
// the files actually on the server, not older copies the browser kept.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL_CACHE)
      .then(c => c.addAll(SHELL_URLS.map(u => new Request(u, { cache: 'reload' }))))
  );
});

/* ── "A new version is ready" → Refresh: take over now ── */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* ── Activate: purge old caches ── */
self.addEventListener('activate', e => {
  const keep = [SHELL_CACHE, CDN_CACHE, DATA_CACHE];
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ── Fetch strategy ── */
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Never intercept Supabase API or auth calls
  if (url.hostname.includes('supabase.co') || url.hostname.includes('supabase.io')) return;

  // The public pages (each spot, place, all spots, the guides) are rebuilt every
  // night: always straight from the network, never precached or cached here.
  if (url.hostname === self.location.hostname && /^\/(spot|place|area|spots|guide)\//.test(url.pathname)) return;

  // Table sticker addresses (/s/, /s/gold/...): always from the network, never
  // cached, so every scan reaches the page that counts it. Offline, the app.
  if (url.hostname === self.location.hostname && /^\/s(\/|$)/i.test(url.pathname)) {
    if (e.request.mode === 'navigate')
      e.respondWith(fetch(e.request).catch(() => Response.redirect('/', 302)));
    return;
  }

  // The saved copy: from the network when it answers (and kept), else the kept one.
  if (url.hostname === self.location.hostname && url.pathname === SAVED_COPY && e.request.method === 'GET') {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(DATA_CACHE).then(c => c.put(SAVED_COPY, copy));
          }
          return res;
        })
        .catch(() =>
          caches.open(DATA_CACHE)
            .then(c => c.match(SAVED_COPY))
            .then(hit => hit || new Response('', { status: 504 }))
        )
    );
    return;
  }

  // CDN assets (Leaflet, fonts) — cache-first
  if (CDN_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.open(CDN_CACHE).then(c =>
        c.match(e.request).then(hit => {
          if (hit) return hit;
          return fetch(e.request).then(res => {
            if (res.ok) c.put(e.request, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  // App shell — network-first, fall back to cache when offline
  if (url.hostname === self.location.hostname && e.request.method === 'GET') {
    e.respondWith(
      // 'no-cache' checks with the server every time (a small "not modified"
      // reply when nothing changed), so a refresh after a deploy gets the new
      // files rather than a copy the browser may keep for up to 10 minutes.
      fetch(e.request, { cache: 'no-cache' })
        .then(res => {
          if (res.ok) {
            // Copy now: the browser starts reading res as soon as it's returned.
            const copy = res.clone();
            caches.open(SHELL_CACHE).then(c => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then(hit => hit || caches.match('/')))
    );
  }
});
