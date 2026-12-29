// "Same dish as step 3": an oven or grill step whose kitId is 'previous' is in the dish of the nearest step before it,
// in its part, that has one. Placido keeps the two in one dish, the editor starts new steps that way, and schema 4's
// migration says it for steps that could already have shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, applyPicks, pin } from '../../js/model/compute.js';
import { load, serialize, MIGRATIONS, SCHEMA } from '../../js/model/store.js';
import { addFrom } from '../../js/model/adding.js';
import { addStep, copyPlan, letPlacidoChoose, move, remove, setField, settleDishes } from '../../js/model/edit.js';
import { tick } from '../../js/model/progress.js';
import { toMin } from '../../js/model/time.js';
import { fixtureText, meal, piece, plainOven, oldSnapshot, PANS, TINS, OFF_DAY } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const SAME = { kitId: 'previous' };
const planned = (foods, kitchen) => { const { doc, plan } = meal(foods, kitchen); return compute(doc, plan, OFF_DAY); };
const kitOf = (P, id) => P.place.get(id)?.kit.id ?? null;
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);
const steps = (plan, n = 0) => plan.items[n].parts[0].steps;
const kitIds = (plan, n = 0) => steps(plan, n).map((s) => s.kitId ?? null);

// The upper rack has two positions: 11.5 cm under the grill, or 5.5. A tin 6 cm deep only fits the first.
const shelves = (id, upper, lower) => ({ id, name: id, how: '', shelves: [{ id: id + '-up', name: 'Upper', headroomCm: upper, crisps: true }, { id: id + '-low', name: 'Lower', headroomCm: lower, crisps: true }] });
const twoRacks = () => ({ ...plainOven('top', 'Top oven', [], { grills: true }), setups: [shelves('far', 11.5, 20), shelves('near', 5.5, 26)] });
const TRAYS = [piece('tray', 'bakingTray', 'small', 2), piece('tray4', 'bakingTray', 'small', 4)];

test('a shallow food, baked in a tin and then grilled in the same dish, stays in the tin: closeness no longer moves it to a tray', () => {
  for (const cm of [2, 4]) {
    const foods = (grill) => [['Flatbread', '13:00', [['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown', 'grill', 6, grill]], { cm }]];
    const kitchen = { ovens: [twoRacks()], kit: [...TINS, ...TRAYS] };
    const left = planned(foods({}), kitchen), same = planned(foods(SAME), kitchen);
    assert.deepEqual([kitOf(left, 'Brown') === 'tin1', left.place.get('Brown').shelf.id], [false, 'near-up'], `${cm} cm: left to Placido, it moves to a tray under the nearer grill`);
    assert.deepEqual([kitOf(same, 'Bake'), kitOf(same, 'Brown'), same.place.get('Brown').shelf.id, bad(same)], ['tin1', 'tin1', 'far-up', []], `${cm} cm tall`);
  }
});

test('with both steps left to him, Placido chooses one dish for the two: the one that is best for both together', () => {
  // A tray gets the food under the nearer grill; the bake is as well off on it. The tins are listed first.
  const P = planned([['Flatbread', '13:00', [['Bake', 'oven', 30], ['Brown', 'grill', 6, SAME]], { cm: 2 }]], { ovens: [twoRacks()], kit: [...TINS, ...TRAYS] });
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown'), P.place.get('Brown').shelf.id], ['tray', 'tray', 'near-up']);
  // What the first step asks for still counts: kept to a roasting tin, both are in a tin.
  const tin = planned([['Flatbread', '13:00', [['Bake', 'oven', 30, { needs: 'roastingTin' }], ['Brown', 'grill', 6, SAME]], { cm: 2 }]], { ovens: [twoRacks()], kit: [...TRAYS, ...TINS] });
  assert.deepEqual([kitOf(tin, 'Bake'), kitOf(tin, 'Brown')], ['tin1', 'tin1']);
});

test('what the same-dish step itself asked for, when it was left to Placido, no longer counts: the dish before decides', () => {
  const P = planned([['Stew', '13:00', [['Brown', 'hob', 10, { kitId: 'pot' }], ['Braise', 'oven', 60, { ...SAME, needs: 'bakingTray', minSize: 'large' }]], { cm: 8 }]], { kit: [...TINS, ...TRAYS, ...PANS] });
  assert.deepEqual([kitOf(P, 'Braise'), bad(P)], ['pot', []]);
});

test('three steps in one dish, past a rest and a microwave step: one choice for all three', () => {
  const oven = { ...twoRacks(), microwaves: true };
  const P = planned([['Gratin', '13:00', [['Par-bake', 'oven', 20], ['Rest', 'rest', 5], ['Zap', 'microwave', 2, { ovenId: 'top' }], ['Bake', 'oven', 20, SAME], ['Brown', 'grill', 6, SAME]], { cm: 2 }]], { ovens: [oven], kit: [...TINS, ...TRAYS] });
  assert.deepEqual(['Par-bake', 'Bake', 'Brown'].map((id) => kitOf(P, id)), ['tray', 'tray', 'tray']);
  assert.deepEqual([P.extras.filter((x) => x.type === 'wash'), bad(P)], [[], []]);
});

test('if no dish suits both steps, that is broken, and the message names both', () => {
  // Kept to a tin 6 cm deep, under a grill whose shelf has 5.5 cm: the tin suits the bake but not the grill.
  const near = plainOven('top', 'Top oven', [['Upper', 5.5], ['Lower', 26]], { grills: true });
  const one = planned([['Gratin', '13:00', [['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown the top', 'grill', 6, SAME]], { cm: 4 }]], { ovens: [near], kit: [...TINS, ...TRAYS] });
  assert.deepEqual(bad(one), ['Nowhere fits Gratin: the tin1 suits bake but not brown the top']);
  assert.deepEqual([kitOf(one, 'Bake'), kitOf(one, 'Brown the top'), one.issues[0].ids], ['tin1', null, ['part-Gratin/Bake', 'part-Gratin/Brown the top']]);
  // Left to Placido but needing a roasting tin, no tin suits both.
  const none = planned([['Gratin', '13:00', [['Bake', 'oven', 30, { needs: 'roastingTin' }], ['Brown the top', 'grill', 6, SAME]], { cm: 4 }]], { ovens: [near], kit: [...TINS, ...TRAYS] });
  assert.deepEqual(bad(none), ['Nowhere fits Gratin: no dish suits both bake and brown the top']);
  assert.equal(kitOf(none, 'Bake'), 'tin1', 'expected the first step to go where it would alone');
  // A step that would fit nowhere in any dish says so as it always did, with "dish" for its kit.
  const tall = planned([['Gratin', '13:00', [['Bake', 'oven', 30], ['Brown the top', 'grill', 6, SAME]], { cm: 9 }]], { ovens: [near], kit: [...TINS, ...TRAYS] });
  assert.deepEqual(bad(tall), ['Nowhere to grill Gratin: no oven top shelf has room for a dish and 9cm of headroom']);
});

test('with no dish before it, a same-dish step is placed as one left to Placido, and the editor says so again', () => {
  const { doc, plan } = meal([['Toast', '13:00', [['Butter', 'handsOn', 5], ['Simmer', 'hob', 5, { kitId: 'saucepan' }], ['Brown', 'grill', 6, SAME]], { cm: 2 }]], { kit: [...TINS, ...PANS] });
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual([kitOf(P, 'Brown'), bad(P)], ['tin1', []]);
  settleDishes(plan, doc.kit);
  assert.deepEqual(kitIds(plan), [null, 'saucepan', 'auto']);
});

test('a new oven or grill step starts in the dish before it, and so does a step whose kind changes to one', () => {
  const { doc, plan } = meal([['Gratin', '13:00', [['Bake', 'oven', 30]], { cm: 4 }], ['Peas', '13:00', [['Shell', 'handsOn', 5]]], ['Stew', '13:00', [['Brown', 'hob', 10, { kitId: 'pot' }], ['Boil', 'hob', 10, { kitId: 'saucepan' }]]]],
    { kit: [...TINS, ...PANS] });
  const kitchen = doc.kitchens[0], kind = (step, to) => setField(plan, 'step', step.id, 'kind', to, null, kitchen, doc.kit);
  const added = addStep(plan, 'part-Gratin');
  kind(added, 'grill');
  assert.deepEqual([added.kitId, added.ovenId, added.needs, added.minSize], ['previous', 'auto', 'tinOrTray', 'small']);
  // With nothing before it that has a dish, it's left to Placido.
  kind(steps(plan, 1)[0], 'oven');
  assert.equal(steps(plan, 1)[0].kitId, 'auto');
  // After a casserole on the hob, yes; a saucepan between them is passed over. Made a hob step, straight after a hob
  // step, it is in that step's pan.
  const braise = addStep(plan, 'part-Stew');
  kind(braise, 'oven');
  assert.equal(braise.kitId, 'previous');
  kind(braise, 'hob');
  assert.equal(braise.kitId, 'saucepan');
  // From oven to grill it keeps what it had.
  steps(plan, 0)[0].kitId = 'tin2';
  kind(steps(plan, 0)[0], 'grill');
  assert.equal(steps(plan, 0)[0].kitId, 'tin2');
});

test('a reorder or a removal that leaves it with no dish before it puts it back to "Placido decides"', () => {
  const make = () => meal([['Gratin', '13:00', [['Slice', 'handsOn', 10], ['Bake', 'oven', 30], ['Brown', 'grill', 6, SAME]], { cm: 4 }]]);
  const moved = make();
  assert.equal(move(moved.plan, 'step', 'Brown', -1), true);
  settleDishes(moved.plan, moved.doc.kit);
  assert.deepEqual([steps(moved.plan).map((s) => s.id), kitIds(moved.plan)], [['Slice', 'Brown', 'Bake'], [null, 'auto', 'auto']]);
  const gone = make();
  remove(gone.plan, 'step', 'Bake');
  settleDishes(gone.plan, gone.doc.kit);
  assert.deepEqual(kitIds(gone.plan), [null, 'auto']);
  // With a dish still before it, it stays as it is.
  const kept = make();
  move(kept.plan, 'step', 'Slice', 1);
  settleDishes(kept.plan, kept.doc.kit);
  assert.deepEqual([steps(kept.plan).map((s) => s.id), kitIds(kept.plan)], [['Bake', 'Slice', 'Brown'], ['auto', null, 'previous']]);
});

test('it does not count as pinned: "let Placido choose" leaves it, his choice is remembered, and "Keep it here" keeps it', () => {
  const { doc, plan } = meal([['Gratin', '13:00', [['Bake', 'oven', 30], ['Brown', 'grill', 6, SAME]], { cm: 4 }]]);
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual(Object.keys(P.picks), ['Bake', 'Brown']);
  applyPicks(plan, P.picks);
  assert.equal(steps(plan)[1].lastPlacement, 'main|main-upper|tin1');
  pin(plan, P, 'Brown');
  assert.deepEqual([steps(plan)[1].ovenId, steps(plan)[1].kitId], ['main', 'previous']);
  letPlacidoChoose(doc, plan);
  assert.deepEqual([steps(plan)[1].ovenId, steps(plan)[1].kitId], ['auto', 'previous']);
});

test('a step that has begun keeps its dish, and the step after it follows', () => {
  const { doc, plan } = meal([['Gratin', '13:00', [['Bake', 'oven', 30], ['Brown', 'grill', 6, SAME]], { cm: 4 }]]);
  const clock = { today: plan.date, minutes: toMin('12:30') };
  steps(plan)[0].lastPlacement = 'main|main-lower|tin2';
  tick(plan, compute(doc, plan, clock), 'Bake');
  const P = compute(doc, plan, clock);
  assert.deepEqual([P.blocks[0].state, kitOf(P, 'Bake'), kitOf(P, 'Brown')], ['started', 'tin2', 'tin2']);
});

/* ---------- schema 4 ---------- */

// A schema 3 document of one food, with its steps as [label, kind, mins, more].
function older(stepsOf, { kit = [...TINS, ...TRAYS, ...PANS], finish = null, more = () => {} } = {}) {
  const { doc } = meal([['Food', '13:00', stepsOf, { cm: 4, finish }]], { kit });
  const was = plain(doc);
  was.schema = 3;
  more(was);
  return was;
}
const migrated = (was) => { const doc = MIGRATIONS[3](was); return [...doc.plans[0].items[0].parts[0].steps, ...(doc.plans[0].items[0].finish?.steps || [])].map((s) => s.kitId ?? null); };

test('schema 4: a step left to Placido follows the dish before it where that dish can suit it too', () => {
  const BAKE = ['Bake', 'oven', 30], GRILL = ['Brown', 'grill', 6];
  // Both left to Placido, and some piece of kit suits both.
  assert.deepEqual(migrated(older([BAKE, GRILL])), ['auto', 'previous']);
  // The dish before is pinned, and suits by kind and size.
  assert.deepEqual(migrated(older([['Bake', 'oven', 30, { kitId: 'tin1' }], GRILL])), ['tin1', 'previous']);
  // ...and doesn't: the grill wants a tray, or something medium.
  assert.deepEqual(migrated(older([['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown', 'grill', 6, { needs: 'bakingTray' }]])), ['tin1', 'auto']);
  assert.deepEqual(migrated(older([['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown', 'grill', 6, { minSize: 'medium' }]])), ['tin1', 'auto']);
  // Both left to him, but nothing is both a roasting tin and a baking tray.
  assert.deepEqual(migrated(older([['Bake', 'oven', 30, { needs: 'roastingTin' }], ['Brown', 'grill', 6, { needs: 'bakingTray' }]])), ['auto', 'auto']);
  // A casserole on the hob counts as a dish; a saucepan doesn't, and nor does a hob step in nothing.
  assert.deepEqual(migrated(older([['Brown', 'hob', 10, { kitId: 'pot' }], ['Braise', 'oven', 60, { needs: 'any' }]])), ['pot', 'previous']);
  assert.deepEqual(migrated(older([['Brown', 'hob', 10, { kitId: 'pot' }], ['Braise', 'oven', 60]])), ['pot', 'auto'], 'a casserole is no tin or tray');
  assert.deepEqual(migrated(older([['Boil', 'hob', 10, { kitId: 'saucepan' }], BAKE])), ['saucepan', 'auto']);
  assert.deepEqual(migrated(older([['Boil', 'hob', 10], BAKE])), [null, 'auto']);
  // By-hand, resting and microwave steps are passed over, and a pan between two dishes is too.
  assert.deepEqual(migrated(older([BAKE, ['Rest', 'rest', 5], ['Zap', 'microwave', 2], ['Glaze', 'handsOn', 5], ['Boil', 'hob', 5, { kitId: 'saucepan' }], GRILL])), ['auto', null, null, null, 'saucepan', 'previous']);
  // A run of three shares what suits all three; the third doesn't follow a second it can't share with.
  assert.deepEqual(migrated(older([BAKE, ['Bake again', 'oven', 10], GRILL])), ['auto', 'previous', 'previous']);
  assert.deepEqual(migrated(older([['Bake', 'oven', 30, { needs: 'roastingTin' }], ['Bake again', 'oven', 10], ['Brown', 'grill', 6, { needs: 'bakingTray' }]])), ['auto', 'previous', 'auto']);
  // A food's finishing steps are a list of their own: its first never follows a part.
  assert.deepEqual(migrated(older([BAKE], { finish: [['Warm', 'oven', 5], GRILL] })), ['auto', 'auto', 'previous']);
  // A pinned step is never changed, and nor is anything but an oven or grill step.
  assert.deepEqual(migrated(older([BAKE, ['Brown', 'grill', 6, { kitId: 'tin2' }]])), ['auto', 'tin2']);
});

test('schema 4: only the plan\'s own kit counts, and a document that is not whole is left for load() to refuse', () => {
  const BAKE = ['Bake', 'oven', 30, { needs: 'ovenproofDish' }], GRILL = ['Brown', 'grill', 6, { needs: 'ovenproofDish' }];
  const dish = { ...piece('dish', 'ovenproofDish', 'small', 5) };
  assert.deepEqual(migrated(older([BAKE, GRILL], { kit: [...TINS, dish] })), ['auto', 'previous']);
  assert.deepEqual(migrated(older([BAKE, GRILL], { kit: [...TINS, { ...dish, onlyFor: ['another'] }] })), ['auto', 'auto'], 'the dish came with another plan');
  assert.deepEqual(migrated(older([BAKE, GRILL], { kit: [...TINS, dish], more: (d) => { d.plans[0].withoutKit = ['dish']; } })), ['auto', 'auto'], 'this plan does without it');
  for (const broken of [{ plans: 'none' }, { plans: [null, 7] }, { plans: [{ id: 'p', items: 'x' }] }, { plans: [{ id: 'p', items: [{ parts: [{ steps: [null, 'x', { kind: 'oven', kitId: 'auto' }] }], finish: 3 }] }], kit: 'none' }]) {
    const doc = { app: 'mise-en-placid', schema: 3, kitchens: [], kit: [], ...broken };
    assert.equal(MIGRATIONS[3](doc).schema, 4);
    assert.throws(() => load(doc), /damaged|doesn’t look like/);
  }
});

test('schema 4: it changes a copy, keeps what it does not know, and a saved document loads the same twice', () => {
  const was = older([['Bake', 'oven', 30, { glaze: 'honey' }], ['Brown', 'grill', 6]]), before = JSON.stringify(was);
  const doc = load(was);
  assert.equal(JSON.stringify(was), before);
  assert.deepEqual([doc.schema, kitIds(doc.plans[0]), steps(doc.plans[0])[0].glaze], [SCHEMA, ['auto', 'previous'], 'honey']);
  assert.equal(serialize(load(serialize(doc))), serialize(doc));
});

test('schema 4: a document saved before it loads and plans the same: placements, rows and issues', () => {
  const text = fixture('saved-by-schema-3.json'), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(JSON.parse(text).schema, 3);
  const doc = load(text);
  assert.equal(doc.schema, SCHEMA);
  for (const plan of doc.plans) assert.deepEqual(plain(oldSnapshot(doc, plan)), was[plan.id], plan.name);
  // No example plan has two steps with a dish in one part, so the migration changes no step in them.
  const stepsOf = (d) => JSON.stringify(d.plans.map((p) => p.items));
  assert.equal(stepsOf(MIGRATIONS[3](JSON.parse(text))), stepsOf(JSON.parse(text)));
  assert.equal(serialize(load(fixtureText)), serialize(doc), 'expected the prototype\'s v4 export to come to the same document');
});

test('schema 4: an older plan whose dish changed mid-part now keeps to one dish, and nothing else moves', () => {
  // On schema 3 the flatbread moved from its tin to a tray for the nearer grill, and baked under that setup's lower
  // shelf to save moving the racks. The ham, alone in its part, is as it was.
  const { doc } = meal([['Flatbread', '13:00', [['Bake', 'oven', 30, { kitId: 'tin1' }], ['Brown', 'grill', 6]], { cm: 2 }], ['Ham', '13:00', [['Roast', 'oven', 60]], { cm: 9 }]],
    { ovens: [twoRacks(), plainOven('main', 'Main oven', [['Upper', 18], ['Lower', 22]])], kit: [...TINS, ...TRAYS] });
  const before = compute(doc, doc.plans[0], OFF_DAY), loaded = load({ ...plain(doc), schema: 3 }), after = compute(loaded, loaded.plans[0], OFF_DAY);
  const where = (P, id) => { const p = P.place.get(id); return `${p.oven.id}|${p.shelf.id}|${p.kit.id}`; };
  assert.deepEqual(['Bake', 'Brown', 'Roast'].map((id) => where(before, id)), ['top|near-low|tin1', 'top|near-up|tray', 'main|main-upper|tin2']);
  assert.deepEqual(['Bake', 'Brown', 'Roast'].map((id) => where(after, id)), ['top|far-up|tin1', 'top|far-up|tin1', 'main|main-upper|tin2']);
  assert.deepEqual(after.issues, []);
});

/* ---------- loading, adding and copying ---------- */

test('a file with a same-dish step adds its plan as it was, is the same plan when added again, and copies', () => {
  const { doc: file } = meal([['Gratin', '13:00', [['Bake', 'oven', 30, { kitId: 'tin2' }], ['Brown', 'grill', 6, SAME]], { cm: 4 }]]);
  const { doc: here } = meal([['Ham', '12:00', [['Roast', 'oven', 60]], { cm: 9 }]], { kit: [piece('tin1', 'roastingTin', 'large', 7)] });
  file.plans[0].id = 'theirs';
  file.plans[0].name = 'Gratin night';
  const did = addFrom(here, load(serialize(file)));
  assert.deepEqual([did.added.length, did.already], [1, []]);
  const added = here.plans.find((p) => p.name === 'Gratin night'), tin = here.kit.find((x) => x.name === 'tin2');
  assert.deepEqual(kitIds(added), [tin.id, 'previous']);
  const P = compute(here, added, OFF_DAY);
  assert.deepEqual([kitOf(P, 'Bake'), kitOf(P, 'Brown'), bad(P)], [tin.id, tin.id, []]);
  assert.deepEqual(addFrom(here, load(serialize(file))).already, ['Gratin night']);
  assert.deepEqual(kitIds(copyPlan(here, added)), [tin.id, 'previous']);
});
