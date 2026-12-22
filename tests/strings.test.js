import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { t, within } from '../js/strings.js';

// In an object literal the later of two keys wins, in silence.
test('no string is defined twice', () => {
  const keys = [...readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => m[1]);
  assert.ok(keys.length > 200);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test('a kit, shelf or setup name inside a line loses its first capital, unless its first word is in capitals', () => {
  assert.deepEqual(['Large roasting tin', 'Tall below', 'Blue Le Creuset', 'A big tin', 'upper'].map(within), ['large roasting tin', 'tall below', 'blue Le Creuset', 'a big tin', 'upper']);
  assert.deepEqual(['MC 42 deep', 'LC 33 deep', 'A4 tray', 'USA Pan loaf tin', '42 cm tray'].map(within), ['MC 42 deep', 'LC 33 deep', 'A4 tray', 'USA Pan loaf tin', '42 cm tray']);
  // In the lines themselves: a kit, a shelf and a setup of each sort.
  const where = (shelf) => t('where.shelf', { oven: 'Top oven', shelf });
  assert.equal(t('cook.grillDetail', { where: where('Upper shelf'), kit: 'MC 42 shallow (1)' }), 'Top oven, upper shelf · grill · MC 42 shallow (1)');
  assert.equal(t('cook.ovenDetail', { where: where('LC shelf'), temp: '180°C', kit: 'Large roasting tin' }), 'Top oven, LC shelf · 180°C · large roasting tin');
  assert.equal(t('event.wash', { kit: 'LC 33 deep' }), 'Wash the LC 33 deep');
  assert.equal(t('event.setupMove', { oven: 'Double oven', setup: 'Tall below' }), 'Move the Double oven shelves to tall below');
  assert.equal(t('day.setupSet', { setup: 'XL roast' }), 'Set the shelves to XL roast');
});

test('no kit, shelf or setup name is lower-cased whole: every one in a line goes through within', () => {
  const src = readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8');
  const filtered = [...src.matchAll(/\{(kit|shelf|setup)\|(\w+)\}/g)];
  assert.ok(filtered.length > 15, `expected to find the lines that take a name, got ${filtered.length}`);
  assert.deepEqual(filtered.filter((m) => m[2] !== 'within').map((m) => m[0]), []);
});
