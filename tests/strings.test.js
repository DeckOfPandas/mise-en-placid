import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS, t, within } from '../js/strings.js';

// In an object literal the later of two keys wins, in silence.
test('no string is defined twice', () => {
  const keys = [...readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => m[1]);
  assert.ok(keys.length > 200);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

// The interface names the thing, or Placido says "I": it never addresses whoever is reading.
test('no interface string says "you" or "your"', () => {
  const YOU = /\byou(r|rs|rself)?\b/i;
  assert.deepEqual(['you have 24 mins', 'Your kitchen', 'if you’re late', 'the youth of today', 'a layout'].map((s) => YOU.test(s)), [true, true, true, false, false]);
  const texts = Object.entries(STRINGS).flatMap(([key, s]) => (typeof s === 'string' ? [[key, s]] : Object.entries(s).map(([form, x]) => [`${key}.${form}`, x])));
  assert.ok(texts.length > 200, `expected every string, got ${texts.length}`);
  assert.deepEqual(texts.filter(([, s]) => YOU.test(s)).map(([key, s]) => `${key}: ${s}`), []);
});

test('a kit, shelf or setup name inside a line loses its first capital, unless its first word is in capitals', () => {
  assert.deepEqual(['Large roasting tin', 'Tall below', 'Blue Le Creuset', 'A big tin', 'upper'].map(within), ['large roasting tin', 'tall below', 'blue Le Creuset', 'a big tin', 'upper']);
  assert.deepEqual(['QZ 90 deep', 'WX 30 deep', 'A4 tray', 'USA Pan loaf tin', '42 cm tray'].map(within), ['QZ 90 deep', 'WX 30 deep', 'A4 tray', 'USA Pan loaf tin', '42 cm tray']);
  // In the lines themselves: a kit, a shelf and a setup of each sort.
  const where = (shelf) => t('where.shelf', { oven: 'Top oven', shelf });
  assert.equal(t('cook.grillDetail', { where: where('Upper shelf'), kit: 'QZ 90 shallow (1)' }), 'Top oven, upper shelf · grill · QZ 90 shallow (1)');
  assert.equal(t('cook.ovenDetail', { where: where('WX shelf'), temp: '180°C', kit: 'Large roasting tin' }), 'Top oven, WX shelf · 180°C · large roasting tin');
  assert.equal(t('event.wash', { kit: 'WX 30 deep' }), 'Wash the WX 30 deep');
  assert.equal(t('event.setupMove', { oven: 'Double oven', setup: 'Tall below' }), 'Move the Double oven shelves to tall below');
  assert.equal(t('day.setupSet', { setup: 'XL roast' }), 'Set the shelves to XL roast');
});

test('no kit, shelf or setup name is lower-cased whole: every one in a line goes through within', () => {
  const src = readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8');
  const filtered = [...src.matchAll(/\{(kit|shelf|setup)\|(\w+)\}/g)];
  assert.ok(filtered.length > 15, `expected to find the lines that take a name, got ${filtered.length}`);
  assert.deepEqual(filtered.filter((m) => m[2] !== 'within').map((m) => m[0]), []);
});

test('a { one, other } entry picks by {n}, and one with "none" has words of its own for 0', () => {
  const wash = (n) => t('issue.washShort', { n, kit: 'Tray', a: 'Ham', b: 'Pie' });
  assert.deepEqual([0, 1, 2, 9].map(wash), ['No time to wash the tray between Ham and Pie', 'Only 1 min to wash the tray between Ham and Pie', 'Only 2 mins to wash the tray between Ham and Pie', 'Only 9 mins to wash the tray between Ham and Pie']);
  const move = (n) => t('issue.setupShort', { n, oven: 'Top oven', a: 'Ham', b: 'Pie' });
  assert.deepEqual([0, 1, 2].map(move), ['No time to move the Top oven shelves between Ham and Pie', 'Only 1 min to move the Top oven shelves between Ham and Pie', 'Only 2 mins to move the Top oven shelves between Ham and Pie']);
  const heat = (n) => t('issue.heatShort', { n, oven: 'Top oven', a: 'Toast' });
  assert.deepEqual([0, 1, 2].map(heat), ['No time to heat the Top oven after Toast', 'Only 1 min to heat the Top oven after Toast', 'Only 2 mins to heat the Top oven after Toast']);
  // With no "none", 0 reads as any other number.
  assert.equal(t('next.mins', { n: 0 }), '0 mins');
});
