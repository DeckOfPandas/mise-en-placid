import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { STRINGS, t, within } from '../js/strings.js';

// In an object literal the later of two keys wins, in silence.
test('no string is defined twice', () => {
  const keys = [...readFileSync(new URL('../js/strings.js', import.meta.url), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => m[1]);
  assert.ok(keys.length > 200);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

// Everything that can ask for a string: the modules under js/ but the strings themselves, and the two pages.
const ROOT = new URL('../', import.meta.url);
const MODULES = readdirSync(new URL('js', ROOT), { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'strings.js').map((f) => `js/${f}`);
const SOURCE = [...MODULES, 'index.html', 'kitchen-sink.html'].map((f) => readFileSync(new URL(f, ROOT), 'utf8')).join('\n');
const QUOTES = ['\'', '"', '`'];

// The keys that code puts together, which no search for the whole key finds: what each starts with in the source,
// and every ending the code can give it. Any other key has to be in the source whole, in quotes.
const STATES = ['started', 'done'], KINDS = ['handsOn', 'oven', 'grill', 'microwave', 'hob', 'rest'], SIZES = ['small', 'medium', 'large'];
const KIT = ['roastingTin', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'pan', 'fryingPan'];
const BUILT = {
  'welcome.': ['kitchen', 'kitchenNote', 'menu', 'menuNote', 'plan', 'planNote'],
  'day.assumed.': STATES,
  'status.assumed.': STATES,
  'when.': STATES,
  'next.spare': ['', 'None', 'Later', 'LaterNone'],
  'finish.': ['early', 'late', 'earlyShort', 'lateShort', 'minusLabel', 'plusLabel', 'minusLabelPlural', 'plusLabelPlural'],
  'early.': ['rest', 'sit', 'rests', 'sits', 'longer.rest', 'longer.sit', 'longerIdeal.rest', 'longerIdeal.sit'],
  'step.': KINDS,
  'kind.': KINDS,
  'needs.': ['roastingTin', 'tinOrTray', 'bakingTray', 'ovenproofDish', 'casserole', 'plates', 'any'],
  'size.': SIZES,
  'group.': ['what', 'oven', 'hob', 'kit'],
  'ovenKind.': ['fan', 'conventional', 'none'],
  'kitKind.': KIT,
  'kitGroup.': KIT,
  'kitOne.': KIT,
};

test('every string has a use: it is in the source whole, or it is one of those that code puts together', () => {
  const whole = (key) => QUOTES.some((q) => SOURCE.includes(q + key + q));
  // Built on: in quotes with something added to it, or at the head of a template.
  const builtOn = (start) => QUOTES.some((q) => SOURCE.includes(`${q}${start}${q} +`)) || SOURCE.includes(`\`${start}\${`);
  const built = Object.entries(BUILT).flatMap(([start, ends]) => ends.map((end) => start + end));
  assert.ok(MODULES.length > 30 && Object.keys(STRINGS).length > 200, `expected every module and every string, got ${MODULES.length} and ${Object.keys(STRINGS).length}`);
  // The list is no way round the search: it names only keys that exist, and only starts the source still builds on.
  assert.deepEqual(built.filter((key) => !(key in STRINGS)), [], 'named as put together, and not a string');
  assert.deepEqual(Object.keys(BUILT).filter((start) => !builtOn(start)), [], 'named as the start of keys, and nothing in the source builds on it');
  assert.deepEqual(Object.keys(STRINGS).filter((key) => !whole(key) && !built.includes(key)), [], 'nothing in the source asks for these');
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

// "Put the … into" and "Take the … out of" hold a food's name inside a sentence.
const MOVES = ['moment.ovenIn', 'moment.grillIn', 'moment.microwaveIn', 'moment.ovenOut', 'cook.outName', 'cook.outGrill', 'cook.outMicrowave'];

test('a food’s name inside "Put the …" and "Take the …" loses its first capital, unless it starts with capitals or a number', () => {
  const said = (name) => [t('moment.ovenIn', { unit: name, where: 'Top oven, upper shelf' }), t('moment.ovenOut', { unit: name, oven: 'Top oven' }), t('cook.outName', { name })];
  assert.deepEqual(said('Turkey'), ['Put the turkey into the Top oven, upper shelf', 'Take the turkey out of the Top oven', 'Take the turkey out of the oven']);
  assert.deepEqual(said('Pigs in blankets'), ['Put the pigs in blankets into the Top oven, upper shelf', 'Take the pigs in blankets out of the Top oven', 'Take the pigs in blankets out of the oven']);
  // Initials and a number stay as they are, and so do capitals further in.
  assert.deepEqual(said('BBQ ribs'), ['Put the BBQ ribs into the Top oven, upper shelf', 'Take the BBQ ribs out of the Top oven', 'Take the BBQ ribs out of the oven']);
  assert.deepEqual(said('2 kg ham'), ['Put the 2 kg ham into the Top oven, upper shelf', 'Take the 2 kg ham out of the Top oven', 'Take the 2 kg ham out of the oven']);
  assert.deepEqual(said('Ham with BBQ glaze'), ['Put the ham with BBQ glaze into the Top oven, upper shelf', 'Take the ham with BBQ glaze out of the Top oven', 'Take the ham with BBQ glaze out of the oven']);
  // A first word that is a name loses its capital too, as it does for a tin: within() can't tell.
  assert.equal(said('Yorkshire puddings')[0], 'Put the yorkshire puddings into the Top oven, upper shelf');
  assert.deepEqual([t('moment.grillIn', { unit: 'Cheese on toast', oven: 'Top oven' }), t('moment.microwaveIn', { unit: 'XL peas', oven: 'Combi' }), t('cook.outGrill', { name: 'Cheese on toast' }), t('cook.outMicrowave', { name: 'XL peas' })],
    ['Put the cheese on toast under the Top oven grill', 'Put the XL peas into the Combi to microwave', 'Take the cheese on toast out from under the grill', 'Take the XL peas out of the microwave']);
  // Each takes its food through within(), and says "the" before it.
  for (const key of MOVES) assert.match(STRINGS[key], /^(Put|Take) the \{(unit|name)\|within\} /, key);
});
