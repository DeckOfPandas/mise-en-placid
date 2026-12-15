import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
