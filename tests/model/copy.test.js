// What has changed since the last copy: the fingerprints kept at a download, and what they are compared with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY_KEY, changedSince, printsOf } from '../../js/model/copy.js';
import { load, serialize, skeleton, STORAGE_KEY } from '../../js/model/store.js';
import { copyPlan, deletePlan } from '../../js/model/edit.js';
import { christmas, planOf } from '../helpers.js';

// The example just after a download: the document, and what the browser kept beside it.
function copied() {
  const doc = christmas();
  doc.lastDownloaded = '2026-12-18T16:40';
  return { doc, kept: JSON.parse(JSON.stringify(printsOf(doc))) };
}

const NOTHING = { plans: [], kitchen: false };

test('the fingerprints have a key of their own beside the plans, and nothing of them is in the file', () => {
  assert.equal(COPY_KEY, 'mise-en-placid.last-copy');
  assert.notEqual(COPY_KEY, STORAGE_KEY);
  const { doc, kept } = copied();
  assert.deepEqual(Object.keys(kept), ['at', 'plans', 'kitchen']);
  assert.deepEqual(Object.keys(kept.plans), doc.plans.map((p) => p.id));
  const file = serialize(doc);
  for (const print of [...Object.values(kept.plans), kept.kitchen]) {
    assert.match(print, /^[0-9a-f]{16}$/);
    assert.ok(!file.includes(print), 'expected no fingerprint in the saved file');
  }
  assert.deepEqual(Object.keys(JSON.parse(file)).sort(), [...Object.keys(JSON.parse(serialize(christmas()))), 'lastDownloaded'].sort(), 'the file has no new field');
});

test('nothing has changed straight after a download, or after the file has been saved and read again', () => {
  const { doc, kept } = copied();
  assert.deepEqual(changedSince(doc, kept), NOTHING);
  assert.deepEqual(changedSince(load(serialize(doc)), kept), NOTHING);
});

test('a changed plan is named, and only that plan', () => {
  const { doc, kept } = copied();
  planOf(doc, 'calm').courses[0].servedAt = '15:15';
  assert.deepEqual(changedSince(doc, kept), { plans: ['Example: a calm day'], kitchen: false });
  planOf(doc, 'wrong').items[0].name = 'Goose';
  assert.deepEqual(changedSince(doc, kept), { plans: ['Example: a calm day', 'Example: it’s all gone wrong'], kitchen: false });
});

test('ticks, a rehearsal’s ticks and time, and the undo a tick leaves are not changes', () => {
  const { doc, kept } = copied(), plan = planOf(doc, 'calm'), step = plan.items[0].parts[0].steps[0].id;
  plan.progress = { [step]: { status: 'done', start: 600, end: 640 } };
  plan.rehearsalProgress = { [step]: { status: 'started', start: 600 } };
  plan.rehearsalTime = plan.rehearsalTime == null ? 700 : null;
  plan.undo = { was: {}, words: 'undo.ticked' };
  plan.undoAll = { was: {} };
  assert.deepEqual(changedSince(doc, kept), NOTHING);
});

test('which page, plan or kitchen is showing is not a change', () => {
  const { doc, kept } = copied();
  doc.currentPlanId = 'wrong';
  doc.ui = { ...doc.ui, kitchenShown: 'away', planOrder: 'oven', openItems: { x: true } };
  assert.deepEqual(changedSince(doc, kept), NOTHING);
});

test('a plan added since counts as changed; a plan removed doesn’t', () => {
  const { doc, kept } = copied(), before = doc.plans.length;
  copyPlan(doc, planOf(doc, 'calm'));
  assert.equal(doc.plans.length, before + 1);
  const added = doc.plans.find((p) => !(p.id in kept.plans));
  assert.deepEqual(changedSince(doc, kept).plans, [added.name]);
  const gone = copied();
  deletePlan(gone.doc, 'mid');
  assert.equal(gone.doc.plans.length, before - 1);
  assert.deepEqual(changedSince(gone.doc, gone.kept).plans, []);
});

test('a kitchen or a piece of kit that changed is told apart from the plans', () => {
  const kitchen = copied();
  kitchen.doc.kitchens[0].name = 'Home, with the new oven';
  assert.deepEqual(changedSince(kitchen.doc, kitchen.kept), { plans: [], kitchen: true });
  const kit = copied();
  kit.doc.kit.push({ ...kit.doc.kit[0], id: 'another', name: 'Another tin' });
  assert.deepEqual(changedSince(kit.doc, kit.kept), { plans: [], kitchen: true });
  // Which plans a tin came with moves as plans come and go: nothing was done to the tin.
  const came = copied();
  came.doc.kit[0].onlyFor = ['calm'];
  assert.deepEqual(changedSince(came.doc, came.kept), NOTHING);
});

test('with a date but nothing kept to compare, or what was kept is of another copy, there is nothing to say', () => {
  const { doc, kept } = copied();
  const found = [null, undefined, 'x', 7, [], {}, { at: doc.lastDownloaded }, { at: doc.lastDownloaded, plans: {} }, { at: doc.lastDownloaded, plans: null, kitchen: 'x' },
    { ...kept, at: '2026-12-17T09:00' }, { ...kept, kitchen: 5 }];
  for (const one of found) assert.equal(changedSince(doc, one), null, JSON.stringify(one));
  // A browser that has never made a copy has nothing either.
  assert.equal(changedSince(skeleton(), printsOf(skeleton())), null);
});
