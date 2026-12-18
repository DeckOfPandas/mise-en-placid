import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, serialize, skeleton, SCHEMA } from '../../js/model/store.js';
import { christmas, fixtureText, planOf, itemOf } from '../helpers.js';

test('a document round-trips through download and load unchanged', () => {
  const doc = christmas();
  assert.deepEqual(load(serialize(doc)), doc);
});

test('the prototype\'s Christmas example (v4) imports as the schema of the day', () => {
  const doc = christmas();
  assert.equal(doc.schema, SCHEMA);
  assert.deepEqual(doc.plans.map((p) => p.name), ['Example: a calm day', 'Example: mid-rehearsal', 'Example: it’s all gone wrong', 'Christmas Day away']);
  const calm = planOf(doc, 'calm');
  assert.equal(calm.items.length, 11, 'expected 11 foods in the calm day');
  const cabbage = itemOf(calm, 'Cabbage with pancetta and chestnuts');
  assert.deepEqual(cabbage.parts.map((p) => p.name), ['Chestnuts', 'Pancetta', 'Cabbage'], 'expected the cabbage to keep its 3 parts');
  assert.equal(cabbage.finish.steps[0].label, 'Toss together with a knob of butter', 'expected the cabbage to keep its finish');
  assert.equal(itemOf(calm, 'Roast potatoes').finish, null, 'expected an item with no finishing steps to have finish: null');

  const sprouts = itemOf(calm, 'Sprouts').parts[0].steps[1];
  assert.deepEqual(sprouts.reminders.map(({ label, afterMins, everyMins }) => ({ label, afterMins, everyMins })), [{ label: 'Shake', afterMins: 12, everyMins: null }],
    'expected a one-off reminder to have everyMins null');
  assert.ok(fixtureText.includes('"who"') && !JSON.stringify(doc).includes('"who"'), 'expected the export\'s who fields to be dropped');
  assert.ok(Array.isArray(doc.kit) && doc.kit.some((k) => k.kind === 'roastingTin') && !doc.kitchens.some((k) => 'kit' in k), 'expected kit as one shared list');
  assert.ok(Array.isArray(doc.kitchens), 'expected kitchens as an array');
  assert.deepEqual(doc.kitchens.map((k) => k.id), ['home', 'away']);
  assert.equal(doc.currentPlanId, 'calm');
});

test('rehearsal ticks import with the new words', () => {
  const mid = planOf(christmas(), 'mid');
  const turkeyRoast = itemOf(mid, 'Turkey').parts[0].steps[1];
  assert.deepEqual(mid.rehearsalProgress[turkeyRoast.id], { state: 'started', startedAt: 630, doneAt: null });
  assert.deepEqual(mid.rehearsalProgress.t1, { state: 'notStarted', startedAt: null, doneAt: null });
  assert.equal(mid.rehearsalTime, 13 * 60 + 20);
});

test('a document from a future schema is refused with a clear message, not half-loaded', () => {
  const future = JSON.stringify({ app: 'mise-en-placid', schema: SCHEMA + 1, plans: [] });
  assert.throws(() => load(future), new RegExp(`newer version of Mise en Placid \\(schema ${SCHEMA + 1}; this version reads up to ${SCHEMA}\\)`));
});

test('unknown fields survive a load and save', () => {
  const doc = christmas();
  doc.futureThing = { keep: true };
  doc.plans[0].items[0].parts[0].steps[0].colour = 'damson';
  const again = load(serialize(doc));
  assert.deepEqual(again.futureThing, { keep: true });
  assert.equal(again.plans[0].items[0].parts[0].steps[0].colour, 'damson');
});

test('a fresh browser gets the skeleton: one plan, roast potatoes, "My kitchen"', () => {
  const doc = skeleton();
  assert.equal(doc.plans.length, 1);
  const plan = doc.plans[0];
  assert.equal(plan.name, 'New plan');
  assert.deepEqual(plan.courses.map((c) => [c.name, c.servedAt]), [['Main', '13:00']]);
  assert.deepEqual(plan.items[0].parts[0].steps.map((s) => [s.label, s.kind, s.mins]),
    [['Peel and cut', 'handsOn', 20], ['Parboil', 'hob', 10], ['Steam-dry', 'rest', 10], ['Roast', 'oven', 50]]);
  assert.deepEqual(plan.jobs.map((j) => [j.name, j.doneBy]), [['Lay the table', '12:45']]);
  assert.equal(doc.kitchens[0].name, 'My kitchen');
  assert.equal(doc.kitchens[0].ovens.length, 1);
  assert.equal(doc.kitchens[0].hobZones.length, 4);
  assert.equal(doc.kit.length, 5);
  assert.equal(plan.kitchenId, doc.kitchens[0].id);
  assert.equal(doc.currentPlanId, plan.id);
});

test('a file that isn\'t a plan is refused and says so', () => {
  assert.throws(() => load('{"hello":1}'), /doesn’t look like a Mise en Placid file/);
  assert.throws(() => load('not json'), /isn’t readable as a saved plan/);
});

test('seconds already saved in a plan are dropped on loading it', () => {
  const doc = christmas(), item = doc.plans[0].items.find((i) => i.finish);
  doc.plans[0].courses[0].servedAt = '14:30:05';
  doc.plans[0].jobs[0].doneBy = '13:00:30';
  item.parts[0].steps[0].earliestFrom = '11:00:01';
  item.finish.steps[0].earliestFrom = '12:00:00';
  const plan = load(doc).plans[0], same = plan.items.find((i) => i.id === item.id);
  assert.deepEqual([plan.courses[0].servedAt, plan.jobs[0].doneBy, same.parts[0].steps[0].earliestFrom, same.finish.steps[0].earliestFrom],
    ['14:30', '13:00', '11:00', '12:00']);
});

test('a file with no record of what was showing opens as a fresh one does', () => {
  const doc = christmas();
  delete doc.ui;
  assert.deepEqual(load(doc).ui, { planOrder: 'time', planWindow: 'near', openItems: {}, kitchenShown: null });
});
