// Keeps the app working offline once it has loaded. Network first, so a new version shows as soon as
// the iPad is online; the cache when it isn't. SHELL is every file the app needs, and
// tests/sw.test.js holds it to the files on disk. Change CACHE's number when SHELL changes.
const CACHE = 'mise-en-placid-v4';
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "css/fonts.css",
  "css/tokens.css",
  "fonts/Anton-Regular.ttf",
  "fonts/AtkinsonHyperlegibleNext-Italic-wght.ttf",
  "fonts/AtkinsonHyperlegibleNext-wght.ttf",
  "fonts/IBMPlexMono-Medium.ttf",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "js/app.js",
  "js/data/christmas-example.json",
  "js/model/compute.js",
  "js/model/damage.js",
  "js/model/edit.js",
  "js/model/events.js",
  "js/model/fix.js",
  "js/model/geometry.js",
  "js/model/hands.js",
  "js/model/kitchens.js",
  "js/model/planner.js",
  "js/model/progress.js",
  "js/model/saving.js",
  "js/model/schedule.js",
  "js/model/store.js",
  "js/model/time.js",
  "js/strings.js",
  "js/views/food.js",
  "js/views/kitchen.js",
  "js/views/patch.js",
  "js/views/plan.js",
  "js/views/sheet.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mise-en-placid-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  // kitchen-sink.html is a dev page: never cached, so it never works offline by accident.
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/kitchen-sink.html')) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true }))
    || (req.mode === 'navigate' ? caches.match('./') : Response.error())));
});
