import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saver } from '../../js/model/saving.js';
import { serialize, skeleton, STORAGE_KEY } from '../../js/model/store.js';
import { christmas } from '../helpers.js';

// One browser's storage, counting writes. Every tab in it gets its own saver.
export function browserStorage(text = null) {
  const kept = new Map(text == null ? [] : [[STORAGE_KEY, text]]);
  return { writes: 0, kept, getItem: (k) => kept.get(k) ?? null, setItem(k, v) { this.writes++; kept.set(k, String(v)); } };
}
const named = (storage) => JSON.parse(storage.getItem(STORAGE_KEY)).plans[0].name;

test('nothing is written until something changes', () => {
  const storage = browserStorage(serialize(christmas())), tab = saver(storage), doc = tab.open();
  assert.equal(tab.save(doc), 'same');
  assert.equal(storage.writes, 0);
  doc.plans[0].name = 'Boxing Day';
  assert.equal(tab.save(doc), 'saved');
  assert.equal(tab.save(doc), 'same');
  assert.equal(storage.writes, 1);
});

test('a save in the older layout of the file is not rewritten just for being opened', () => {
  const storage = browserStorage(JSON.stringify(christmas())), tab = saver(storage);
  assert.equal(tab.save(tab.open()), 'same', 'expected spacing alone not to count as a change');
});

test('a fresh browser\'s starter plan is saved', () => {
  const storage = browserStorage(), tab = saver(storage);
  assert.equal(tab.open(), null);
  assert.equal(tab.save(skeleton()), 'saved');
});

test('an older tab never writes over what a newer one saved', () => {
  const storage = browserStorage(serialize(christmas())), old = saver(storage), recent = saver(storage);
  const oldDoc = old.open(), newDoc = recent.open();
  newDoc.plans[0].name = 'Edited in the newer tab';
  recent.save(newDoc);
  assert.equal(old.save(oldDoc), 'same', 'expected an untouched older tab to write nothing');
  oldDoc.plans[0].name = 'Edited in the older tab';
  assert.equal(old.save(oldDoc), 'newer');
  assert.equal(named(storage), 'Edited in the newer tab');
});

test('a tab takes in the other\'s save, keeps its own place, and its next change adds to it', () => {
  const storage = browserStorage(serialize(christmas())), a = saver(storage), b = saver(storage);
  let docA = a.open(); const docB = b.open();
  assert.equal(a.news(docA), null);
  docA.currentPlanId = 'mid';
  docA.ui = { ...docA.ui, planWindow: 'all' };
  docB.plans[0].name = 'From B';
  docB.currentPlanId = 'wrong';
  b.save(docB);
  docA = a.news(docA);
  assert.equal(docA.plans[0].name, 'From B');
  assert.equal(docA.currentPlanId, 'mid', 'expected this tab to stay on its own plan');
  assert.equal(docA.ui.planWindow, 'all');
  assert.equal(a.save(docA), 'same', 'expected taking in a save not to write one, or two tabs would answer each other for ever');
  docA.plans[1].name = 'From A';
  assert.equal(a.save(docA), 'saved');
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)).plans.slice(0, 2).map((p) => p.name), ['From B', 'From A']);
});

test('a tab whose plan was deleted in the other moves to the one that\'s left', () => {
  const storage = browserStorage(serialize(christmas())), a = saver(storage), b = saver(storage);
  const docA = a.open(), docB = b.open();
  docA.currentPlanId = 'mid';
  docB.plans = docB.plans.filter((p) => p.id === 'calm');
  docB.currentPlanId = 'calm';
  b.save(docB);
  assert.equal(a.news(docA).currentPlanId, 'calm');
});

test('a load or a fresh start replaces whatever is there', () => {
  const storage = browserStorage(serialize(christmas())), old = saver(storage), recent = saver(storage);
  old.open(); const newDoc = recent.open();
  newDoc.plans[0].name = 'Newer';
  recent.save(newDoc);
  old.replacing();
  assert.equal(old.save(skeleton()), 'saved');
  assert.equal(named(storage), 'New plan');
});
