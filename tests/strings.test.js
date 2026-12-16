import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// In an object literal the later of two keys wins, in silence.
test('no string is defined twice', () => {
  const keys = [...readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => m[1]);
  assert.ok(keys.length > 200);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});
