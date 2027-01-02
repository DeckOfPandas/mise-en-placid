// Keeps the app working offline once it has loaded. Network first, so a new version shows as soon as
// the iPad is online; the cache when it isn't, or when the network is too slow. SHELL is every file the app needs, and
// tests/sw.test.js holds it to the files on disk. Change CACHE's number when SHELL changes.
const CACHE = 'mise-en-placid-v17';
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
  "js/model/adding.js",
  "js/model/compute.js",
  "js/model/copy.js",
  "js/model/damage.js",
  "js/model/device.js",
  "js/model/early.js",
  "js/model/edit.js",
  "js/model/estimate.js",
  "js/model/events.js",
  "js/model/fix.js",
  "js/model/geometry.js",
  "js/model/hands.js",
  "js/model/hob.js",
  "js/model/kitchens.js",
  "js/model/lanes.js",
  "js/model/moving.js",
  "js/model/ovens.js",
  "js/model/planner.js",
  "js/model/progress.js",
  "js/model/saving.js",
  "js/model/schedule.js",
  "js/model/stake.js",
  "js/model/store.js",
  "js/model/time.js",
  "js/model/undo.js",
  "js/strings.js",
  "js/version.js",
  "js/views/backup.js",
  "js/views/cook.js",
  "js/views/food.js",
  "js/views/kitchen.js",
  "js/views/lanes.js",
  "js/views/patch.js",
  "js/views/plan.js",
  "js/views/sheet.js",
  "js/views/welcome.js"
];

// GitHub Pages lets a browser reuse a file for 10 minutes without asking. Always asking keeps one opening from mixing
// files of two versions. A file that hasn't changed isn't sent again.
const FRESH = { cache: 'no-cache' };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((path) => new Request(path, FRESH)))).then(() => self.skipWaiting()));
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
  e.respondWith(answer(req));
});

// How long the network gets before the cached copy is used instead: a weak signal can hang for a minute.
const LIMIT = 3000;
let fromCache = false; // this opening of the app has found the network too slow, or gone

async function answer(req) {
  const opening = req.mode === 'navigate';
  if (opening) fromCache = false;
  const cache = await caches.open(CACHE);
  const kept = await cache.match(req, { ignoreSearch: true }) || (opening ? await cache.match('./') : undefined);
  if (kept && fromCache) return kept;
  const load = async () => {
    const res = await fetch(req, FRESH);
    await res.clone().blob(); // the whole of it: a weak signal can stall partway through a file
    return res;
  };
  let timer;
  const tooSlow = new Promise((_, no) => { if (kept) timer = setTimeout(() => no(new Error('slow')), LIMIT); });
  try {
    const res = await Promise.race([load(), tooSlow]);
    if (res.ok) await cache.put(req, res.clone()).catch(() => {}); // full: the copy already kept still works
    return res;
  } catch {
    fromCache = true;
    return kept || Response.error();
  } finally { clearTimeout(timer); }
}
