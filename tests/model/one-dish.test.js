// One dish through a part: food stays in its dish from one step to the next, and using a dish again within one part
// is no wash-up. Between two foods, using kit again costs what it always has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { load, SCHEMA } from '../../js/model/store.js';
import { toMin } from '../../js/model/time.js';
import { plainOven, OFF_DAY } from '../helpers.js';

const piece = (id, kind, size, heightCm) => ({ id, name: id, kind, size, widthCm: 30, depthCm: 20, heightCm });
const TINS = [piece('tin1', 'roastingTin', 'small', 6), piece('tin2', 'roastingTin', 'small', 6)];
const PANS = [{ id: 'saucepan', name: 'saucepan', kind: 'pan', size: 'medium' }, piece('pot', 'casserole', 'small', 12)];

// A step: [label, kind, mins, more]. An oven or grill step is left to Placido, and takes any tin or tray.
const step = ([label, kind, mins, more = {}]) => ({
  id: label, kind, label, mins, earliestFrom: null, reminders: [],
  ...((kind === 'oven' || kind === 'grill') && { ovenId: 'auto', kitId: 'auto', needs: 'tinOrTray', minSize: 'small' }),
  ...(kind === 'oven' && { tempC: 180, wantsCrisping: false }),
  ...(kind === 'hob' && { hobZoneId: 'h1', kitId: null }),
  ...more,
});

// Foods: [name, servedAt, steps, { cm, finish }], each of one part. finish: its finishing steps.
export function meal(foods, { ovens = [plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]], { grills: true })], kit = TINS } = {}) {
  const times = [...new Set(foods.map((f) => f[1]))];
  const plan = {
    id: 'p', name: 'Meal', date: '2026-12-25', kitchenId: 'k', cooks: 1, rehearsalTime: null, progress: {}, rehearsalProgress: {}, jobs: [],
    courses: times.map((at) => ({ id: 'c' + at, name: 'Course at ' + at, servedAt: at })),
    items: foods.map(([name, at, steps, o = {}]) => ({
      id: 'i-' + name, name, courseId: 'c' + at, serveIn: '', recipeUrl: '', notes: '',
      finish: o.finish ? { holdMins: 0, readyEarlyMins: 0, steps: o.finish.map(step) } : null,
      parts: [{ id: 'part-' + name, name: '', holdMins: 0, readyEarlyMins: 0, heightCm: o.cm ?? null, whereToFind: '', madeAheadAs: '', steps: steps.map(step) }],
    })),
  };
  const doc = load({ app: 'mise-en-placid', schema: SCHEMA, currentPlanId: 'p', kit, plans: [plan],
    kitchens: [{ id: 'k', name: 'Kitchen', ovens, hobZones: [{ id: 'h1', name: 'Front left', note: '' }] }],
    ui: { planOrder: 'time', planWindow: 'all', openItems: {}, kitchenShown: 'k' } });
  return { doc, plan: doc.plans[0] };
}

const planned = (foods, kitchen) => { const { doc, plan } = meal(foods, kitchen); return compute(doc, plan, OFF_DAY); };
const kitOf = (P, id) => P.place.get(id)?.kit.id ?? null;
const washes = (P) => P.extras.filter((x) => x.type === 'wash').map((x) => x.text);
const worth = (P) => P.issues.map((i) => i.msg);

const GRATIN = ['Gratin', '13:00', [['Slice', 'handsOn', 10], ['Bake', 'oven', 30], ['Brown', 'grill', 6]], { cm: 5 }];

test('baked then grilled, both left to Placido, a gratin stays in its dish: no second tin, no wash-up, nothing to pay', () => {
  const P = planned([GRATIN]);
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown')], ['tin1', 'tin1']);
  assert.deepEqual([washes(P), worth(P)], [[], []]);
  // Nothing for the dish: what's left is the closeness of the grill, 13 cm above a food 5 cm tall.
  assert.equal(P.solution.soft, 8.05);
});

test('the same in a food\'s finishing steps', () => {
  const P = planned([['Pie', '13:00', [['Fill', 'handsOn', 10]], { finish: [['Bake', 'oven', 30], ['Rest', 'rest', 5], ['Brown', 'grill', 6]] }]]);
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown')], ['tin1', 'tin1']);
  assert.deepEqual(washes(P), []);
});

test('leaving the dish costs 2: with the same dish free, a second one never ties with it', () => {
  // The bake is kept to tin2. Free of charge, tin1 would tie with it for the grill and, listed first, win.
  const kept = planned([['Gratin', '13:00', [['Bake', 'oven', 30, { kitId: 'tin2' }], ['Brown', 'grill', 6]], { cm: 5 }]]);
  assert.deepEqual([kitOf(kept, 'Bake'), kitOf(kept, 'Brown')], ['tin2', 'tin2']);
  // Kept to one dish each, the two steps pay for the change.
  const moved = planned([['Gratin', '13:00', [['Bake', 'oven', 30, { kitId: 'tin2' }], ['Brown', 'grill', 6, { kitId: 'tin1' }]], { cm: 5 }]]);
  assert.equal(moved.solution.soft - kept.solution.soft, 2);
  assert.deepEqual(washes(moved), [], 'expected no wash-up: neither dish is used again');
});

test('it is a tie-break and no more: under a grill 6 cm closer, a shallow food still moves to a tray', () => {
  // The upper rack has two positions: 11.5 cm under the grill, or 5.5. A tin 6 cm deep only fits the first.
  const shelves = (id, upper, lower) => ({ id, name: id, how: '', shelves: [{ id: id + '-up', name: 'Upper', headroomCm: upper, crisps: true }, { id: id + '-low', name: 'Lower', headroomCm: lower, crisps: true }] });
  const oven = { ...plainOven('top', 'Top oven', [], { grills: true }), setups: [shelves('far', 11.5, 20), shelves('near', 5.5, 26)] };
  const kit = [...TINS, piece('tray', 'bakingTray', 'small', 2), piece('tray4', 'bakingTray', 'small', 4)];
  // The bake is kept to a tin. The tray saves 6 cm of closeness, which is more than the 2 it costs to change.
  for (const cm of [2, 4]) {
    const P = planned([['Flatbread', '13:00', [['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown', 'grill', 6]], { cm }]], { ovens: [oven], kit });
    const grill = P.place.get('Brown');
    assert.deepEqual([kitOf(P, 'Bake'), grill.kit.kind, grill.shelf.id], ['tin1', 'bakingTray', 'near-up'], `${cm} cm tall`);
  }
});

test('only a dish that can go in an oven counts: a saucepan then a tin is no change, a casserole then a tin is', () => {
  const stew = (pan) => [['Stew', '13:00', [['Brown', 'hob', 10, { kitId: pan }], ['Stir', 'handsOn', 5], ['Braise', 'oven', 60, { needs: 'any' }]], { cm: 8 }]];
  const kit = [...TINS, ...PANS];
  const inPan = planned(stew('saucepan'), { kit }), inPot = planned(stew('pot'), { kit });
  // From a saucepan the stew goes in the first tin, and pays nothing for it.
  assert.deepEqual([kitOf(inPan, 'Braise'), inPan.solution.soft], ['tin1', 0]);
  // From the casserole it stays in the casserole, though a tin is the same size and listed first.
  assert.deepEqual([kitOf(inPot, 'Braise'), inPot.solution.soft, washes(inPot)], ['pot', 0, []]);
});

test('a change is measured from the nearest step before with a dish, whatever is between', () => {
  const steps = [['Bake', 'oven', 30, { kitId: 'tin2' }], ['Cool', 'rest', 10], ['Glaze', 'handsOn', 5], ['Zap', 'microwave', 2], ['Simmer', 'hob', 5, { kitId: 'saucepan' }], ['Brown', 'grill', 6]];
  const oven = plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]], { grills: true, microwaves: true });
  const P = planned([['Ham', '13:00', steps, { cm: 5 }]], { ovens: [oven], kit: [...TINS, ...PANS] });
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown')], ['tin2', 'tin2']);
});

test('between two foods, using kit again costs what it did: 2, and 5 more with under 10 mins to wash it', () => {
  // One tin between them, and then two.
  const foods = (gap) => [['Ham', '12:00', [['Roast ham', 'oven', 60]], { cm: 5 }], ['Pie', toMin('12:00') + gap + 30, [['Bake pie', 'oven', 30]], { cm: 5 }]]
    .map(([name, at, ...rest]) => [name, typeof at === 'number' ? `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` : at, ...rest]);
  for (const [gap, cost, said] of [[30, 2, []], [5, 7, ['Only 5 mins to wash the tin1 between Ham and Pie']]]) {
    const one = planned(foods(gap), { kit: TINS.slice(0, 1) }), two = planned(foods(gap), { kit: TINS });
    assert.deepEqual([kitOf(one, 'Roast ham'), kitOf(one, 'Bake pie')], ['tin1', 'tin1']);
    assert.equal(one.solution.soft - two.solution.soft, cost, `${gap} mins apart`);
    assert.deepEqual([washes(one), worth(one)], [['Wash the tin1'], said], `${gap} mins apart`);
    assert.deepEqual([kitOf(two, 'Roast ham'), kitOf(two, 'Bake pie'), washes(two)], ['tin1', 'tin2', []], 'expected a tin each, with two');
  }
});

test('a part and its food\'s finishing steps are two: the same dish in both is used again, with a wash-up', () => {
  const P = planned([['Gratin', '13:00', [['Bake', 'oven', 30]], { cm: 5, finish: [['Brown', 'grill', 6]] }]], { kit: TINS.slice(0, 1) });
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown'), washes(P)], ['tin1', 'tin1', ['Wash the tin1']]);
});
