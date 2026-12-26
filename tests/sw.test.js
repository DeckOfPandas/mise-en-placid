import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

test('the service worker caches every file the app needs, and nothing that has gone', () => {
  const src = readFileSync('sw.js', 'utf8');
  const shell = JSON.parse(src.match(/const SHELL = (\[[^\]]*\]);/)[1]);
  const onDisk = ['./', 'index.html', 'manifest.webmanifest',
    ...['css', 'fonts', 'icons', 'js'].flatMap(walk).filter((p) => !p.endsWith('.txt'))];
  const missing = onDisk.filter((p) => !shell.includes(p)), gone = shell.filter((p) => !onDisk.includes(p));
  assert.deepEqual({ missing, gone }, { missing: [], gone: [] },
    'expected SHELL in sw.js to list exactly the app\'s files; change CACHE\'s number when it changes');
});

test('the manifest names only icons that exist', () => {
  const manifest = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  for (const icon of manifest.icons) assert.ok(statSync(icon.src).isFile(), `expected ${icon.src}`);
});

test('the Home Screen app starts at the app\'s folder with no page, which the service worker keeps', () => {
  const manifest = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  // No page in the address: a fresh app opens on the first visit, wherever it was added from.
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  const shell = JSON.parse(readFileSync('sw.js', 'utf8').match(/const SHELL = (\[[^\]]*\]);/)[1]);
  assert.ok(shell.includes(manifest.start_url));
});

// sw.js run on its own, with a network and a cache to play with. `wait` fires every timer at once.
function worker(network) {
  const kept = new Map(), handlers = {}, asked = [], timers = new Set();
  const key = (r) => (typeof r === 'string' ? r : r.url.replace('https://x.test/', '').split('?')[0] || './');
  const cache = { match: async (r) => kept.get(key(r))?.clone(), put: async (r, res) => { kept.set(key(r), res); }, addAll: async () => {} };
  const ctx = {
    self: { addEventListener: (k, f) => { handlers[k] = f; }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: async () => cache, keys: async () => [] }, location: { origin: 'https://x.test' },
    fetch: (r) => { asked.push(key(r)); return network(key(r)); }, Response, URL, Promise, Error,
    setTimeout: (f, ms) => { const x = { f, ms }; timers.add(x); return x; }, clearTimeout: (x) => timers.delete(x),
  };
  vm.runInNewContext(readFileSync('sw.js', 'utf8'), ctx);
  const get = (path, mode = 'no-cors') => {
    let answer;
    handlers.fetch({ request: { url: 'https://x.test/' + path, method: 'GET', mode }, respondWith: (p) => { answer = p; } });
    return answer;
  };
  const wait = async () => {
    await new Promise((r) => setTimeout(r, 5));
    const longest = Math.max(0, ...[...timers].map((x) => x.ms));
    for (const x of [...timers]) { timers.delete(x); x.f(); }
    return longest;
  };
  return { kept, asked, get, wait };
}
const never = () => new Promise(() => {});
const text = async (p) => (await p).text();

test('a newer version is used, and kept, when the network answers', async () => {
  const w = worker(async (k) => new Response('new ' + k));
  w.kept.set('js/app.js', new Response('old'));
  assert.equal(await text(w.get('js/app.js')), 'new js/app.js');
  assert.equal(await w.kept.get('js/app.js').clone().text(), 'new js/app.js');
});

test('a network that hangs is given a few seconds once, then the whole opening comes from the cache', async () => {
  const w = worker(never);
  for (const k of ['./', 'js/app.js', 'css/app.css']) w.kept.set(k, new Response('old ' + k));
  const page = w.get('', 'navigate');
  const ms = await w.wait();
  assert.ok(ms > 0 && ms <= 5000, `expected a short limit, got ${ms}ms`);
  assert.equal(await text(page), 'old ./');
  assert.equal(await text(w.get('js/app.js')), 'old js/app.js', 'expected no second wait');
  assert.equal(await text(w.get('css/app.css')), 'old css/app.css');
  assert.deepEqual(w.asked, ['./']);
});

test('a file that stalls partway counts as slow', async () => {
  const w = worker(async () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('half')); } })));
  w.kept.set('js/app.js', new Response('old'));
  const file = w.get('js/app.js');
  await w.wait();
  assert.equal(await text(file), 'old');
  assert.equal(await w.kept.get('js/app.js').clone().text(), 'old');
});

test('the next opening tries the network again', async () => {
  let up = false;
  const w = worker((k) => (up ? Promise.resolve(new Response('new ' + k)) : never()));
  w.kept.set('./', new Response('old'));
  const first = w.get('', 'navigate');
  await w.wait();
  assert.equal(await text(first), 'old');
  up = true;
  assert.equal(await text(w.get('', 'navigate')), 'new ./');
});

test('a file that isn\'t kept waits for the network, however slow', async () => {
  let arrive;
  const w = worker(() => new Promise((r) => { arrive = () => r(new Response('late')); }));
  const file = w.get('js/new.js');
  assert.equal(await w.wait(), 0, 'expected no time limit with nothing to fall back on');
  arrive();
  assert.equal(await text(file), 'late');
});

test('offline, the app still opens', async () => {
  const w = worker(() => Promise.reject(new TypeError('offline')));
  w.kept.set('./', new Response('old'));
  assert.equal(await text(w.get('?x=1', 'navigate')), 'old');
});
