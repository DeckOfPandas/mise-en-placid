// Loading a file adds its plans. What's already here is never changed by it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFrom, isStarter } from '../../js/model/adding.js';
import { load, serialize, skeleton, skeletonPlan } from '../../js/model/store.js';
import { compute, applyPicks } from '../../js/model/compute.js';
import { addKit } from '../../js/model/kitchens.js';
import { copyPlan, deletePlan } from '../../js/model/edit.js';
import { proposeFix } from '../../js/model/fix.js';
import { kitchenHTML } from '../../js/views/kitchen.js';
import { removeHTML } from '../../js/views/sheet.js';
import { addedHTML } from '../../js/views/backup.js';
import { removalText } from '../../js/views/food.js';
import { christmas, planOf, stepOf, OFF_DAY } from '../helpers.js';

const file = (doc) => load(serialize(doc));
const names = (list) => list.map((x) => x.name);

const planNamed = (doc, name) => doc.plans.find((p) => p.name === name);
// When everything happens, and in what: tins by name and size, because their ids may differ.
const cooks = (doc, plan, clock = OFF_DAY) => {
  const P = compute(doc, plan, clock);
  return [...P.blocks.map((b) => {
    const p = P.place.get(b.step.id), k = p?.kit;
    return `${b.unit.full} ${b.start}–${b.end} ${p ? `${p.oven.name} ${p.shelf.name} ${k.name.replace(/ \(loaded.*$/, '')} ${k.size} ${k.widthCm}x${k.depthCm}x${k.heightCm}` : ''}`;
  }), ...P.extras.map((x) => `${x.at} ${x.type}`), ...P.issues.map((i) => i.msg.replace(/ \(loaded[^)]*\)/g, ''))];
};

// Someone's own data: one plan, their kitchen and their tins.
function mine() {
  const doc = skeleton();
  doc.plans[0].name = 'Sunday lunch';
  doc.kit[0].widthCm = 41;
  return doc;
}

test('loading adds the file\'s plans, with the kitchens and kit they need, and changes nothing here', () => {
  const doc = mine(), was = structuredClone(doc), from = christmas();
  const did = addFrom(doc, file(from));
  assert.deepEqual(names(did.added), names(from.plans));
  assert.deepEqual(names(doc.plans), ['Sunday lunch', ...names(from.plans)]);
  assert.deepEqual(doc.plans[0], was.plans[0]);
  assert.deepEqual(doc.kitchens[0], was.kitchens[0]);
  assert.deepEqual(doc.kit.slice(0, was.kit.length), was.kit);
  assert.deepEqual(did.kitchens, names(from.kitchens));
  assert.equal(doc.currentPlanId, was.currentPlanId, 'expected the open plan to stay open');
  assert.doesNotThrow(() => load(serialize(doc)));
});

test('every added plan cooks as it did where it came from', () => {
  const doc = mine(), from = christmas();
  addFrom(doc, file(from));
  for (const plan of from.plans) {
    assert.deepEqual(cooks(doc, planNamed(doc, plan.name)), cooks(from, plan), plan.name);
  }
});

test('the same file twice adds nothing the second time, even once its plans have been looked at', () => {
  const doc = mine(), from = christmas();
  addFrom(doc, file(from));
  for (const plan of doc.plans) applyPicks(plan, compute(doc, plan, OFF_DAY).picks);
  const size = [doc.plans.length, doc.kitchens.length, doc.kit.length], again = addFrom(doc, file(from));
  assert.deepEqual(again.added, []);
  assert.deepEqual(again.already, names(from.plans));
  assert.deepEqual([doc.plans.length, doc.kitchens.length, doc.kit.length], size);
});

test('a plan that has changed since is added beside the one here, marked as loaded, and only once', () => {
  const doc = christmas(), from = christmas(), was = structuredClone(doc.plans);
  planOf(from, 'calm').courses[0].servedAt = '15:00';
  const did = addFrom(doc, file(from), '16 Dec 18:40');
  const name = planOf(from, 'calm').name;
  assert.deepEqual(names(did.added), [`${name} (loaded 16 Dec 18:40)`]);
  assert.equal(did.already.length, from.plans.length - 1);
  assert.deepEqual(doc.plans.slice(0, was.length), was);
  const added = doc.plans.at(-1);
  assert.notEqual(added.id, 'calm');
  assert.equal(added.courses[0].servedAt, '15:00');
  assert.deepEqual(did.added, [{ id: added.id, name: added.name }]);
  assert.deepEqual(addFrom(doc, file(from)).added, []);
  planOf(from, 'calm').courses[0].servedAt = '15:30';
  assert.deepEqual(names(addFrom(doc, file(from), '16 Dec 18:40').added), [`${name} (loaded 16 Dec 18:40 2)`]);
  planOf(from, 'calm').courses[0].servedAt = '15:45';
  assert.deepEqual(names(addFrom(doc, file(from), '17 Dec 09:00').added), [`${name} (loaded 17 Dec 09:00)`]);
});

test('a plan that differs only in its ticks, its rehearsal, or where Placido last put things, isn\'t added, and the ticks here stay', () => {
  const doc = christmas(), from = christmas();
  Object.assign(planOf(from, 'calm'), { rehearsalTime: 700, rehearsalProgress: { a: { state: 'done', startedAt: 1, doneAt: 2 } } });
  stepOf(planOf(from, 'calm'), 'Sprouts').lastPlacement = 'single|up|enamel';
  planOf(from, 'calm').progress = { a: { state: 'done', startedAt: 1, doneAt: 2 } };
  planOf(doc, 'calm').progress = { b: { state: 'started', startedAt: 3, doneAt: null } };
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.added, []);
  assert.equal(did.already.length, 4);
  assert.deepEqual(planOf(doc, 'calm').progress, { b: { state: 'started', startedAt: 3, doneAt: null } });
});

test('a kitchen with the same name but other ovens is added beside the one here, and the plan uses its own', () => {
  const doc = christmas(), from = christmas(), plan = planOf(from, 'calm');
  from.plans = [plan];
  from.currentPlanId = plan.id;
  from.kitchens.find((k) => k.id === plan.kitchenId).ovens[0].widthCm = 60;
  const did = addFrom(doc, file(from));
  assert.equal(did.kitchens.length, 1);
  assert.match(did.kitchens[0], / \(loaded\)$/);
  const added = doc.plans.at(-1), kitchen = doc.kitchens.find((k) => k.id === added.kitchenId);
  assert.equal(kitchen.ovens[0].widthCm, 60);
  assert.notEqual(christmas().kitchens.find((k) => k.id === plan.kitchenId).ovens[0].widthCm, 60);
});

test('kit with the same id but another name is another piece', () => {
  const doc = christmas(), from = christmas(), plan = planOf(from, 'calm');
  from.plans = [plan];
  from.currentPlanId = plan.id;
  plan.name = 'Boxing Day';
  from.kit.find((k) => k.id === 'large').name = 'Grandma’s turkey tin';
  stepOf(plan, 'Turkey').kitId = 'large';
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.kit, ['Grandma’s turkey tin']);
  const id = stepOf(doc.plans.at(-1), 'Turkey').kitId;
  assert.notEqual(id, 'large');
  assert.equal(doc.kit.find((k) => k.id === id).name, 'Grandma’s turkey tin');
});

test('a starter plan nobody has touched gives way to the file, tins and all', () => {
  const doc = skeleton(), from = christmas();
  assert.equal(isStarter(doc), true);
  applyPicks(doc.plans[0], compute(doc, doc.plans[0], OFF_DAY).picks);
  doc.lastDownloaded = '2026-12-16T09:00';
  assert.equal(isStarter(load(serialize(doc))), true, 'expected drawing or downloading it not to count as touching it');
  const did = addFrom(doc, file(from));
  assert.deepEqual(names(did.added), names(from.plans));
  assert.deepEqual(doc.plans, file(from).plans);
  assert.deepEqual(doc.kit, file(from).kit);
  assert.deepEqual(doc.kitchens, file(from).kitchens);
});

test('fields this version doesn\'t know are kept, and a loaded plan has nothing to undo', () => {
  const doc = mine(), from = christmas();
  planOf(from, 'calm').fromTheFuture = { a: 1 };
  planOf(from, 'calm').undo = {};
  addFrom(doc, from);
  const added = doc.plans.find((p) => p.fromTheFuture);
  assert.deepEqual(added.fromTheFuture, { a: 1 });
  assert.equal('undo' in added, false);
});

test('when the data was last downloaded is kept, and a mangled one is dropped', () => {
  const doc = christmas();
  doc.lastDownloaded = '2026-12-16T14:05';
  assert.equal(load(serialize(doc)).lastDownloaded, '2026-12-16T14:05');
  for (const wrong of [{}, 'yesterday', 12, '2026-13-40T99:99']) assert.equal('lastDownloaded' in load({ ...christmas(), lastDownloaded: wrong }), false, String(wrong));
  assert.equal('lastDownloaded' in load(serialize(christmas())), false);
});

test('any change at all keeps the starter plan, and with it the starter kitchen and kit', () => {
  for (const change of [(d) => { d.plans[0].items[0].parts[0].steps[0].mins = 25; }, (d) => { d.plans[0].date = '2026-12-25'; }, (d) => { d.plans[0].progress = { a: { state: 'done' } }; },
    (d) => { const p = skeletonPlan(d.kitchens[0]); p.name = 'Mine'; d.plans.push(p); }]) {
    const doc = skeleton();
    change(doc);
    const was = structuredClone(doc);
    addFrom(doc, christmas());
    assert.equal(doc.plans.length, was.plans.length + christmas().plans.length, String(change));
    assert.deepEqual([doc.kitchens[0], doc.kit.slice(0, 5), doc.currentPlanId], [was.kitchens[0], was.kit, was.currentPlanId]);
  }
});

test('an untouched starter kitchen or piece of kit gives way on its own; one that\'s been changed stays', () => {
  const doc = skeleton(), from = christmas();
  doc.kitchens[0].ovens[0].widthCm = 50;
  doc.kit[0].widthCm = 41;
  const [kitchen, tin] = structuredClone([doc.kitchens[0], doc.kit[0]]);
  addFrom(doc, file(from));
  assert.deepEqual(names(doc.plans), names(from.plans));
  assert.deepEqual(names(doc.kitchens), [kitchen.name, ...names(from.kitchens)]);
  assert.deepEqual(doc.kit[0], tin);
  assert.equal(doc.kit.length, 1 + from.kit.length);
  assert.equal(doc.kit.some((x) => x.onlyFor), false, 'nobody else\'s plan to keep it from');
  assert.equal(doc.currentPlanId, from.currentPlanId);
  for (const plan of from.plans) assert.deepEqual(cooks(doc, planNamed(doc, plan.name)), cooks(from, plan), plan.name);
});

// A loaded plan comes out as it did where it came from.
const RESIZED = {
  '2cm narrower': (k) => { if (k.widthCm) k.widthCm -= 2; },
  '6cm narrower': (k) => { if (k.widthCm) k.widthCm -= 6; },
  'taller': (k) => { if (k.heightCm) k.heightCm += 3; },
  'another size': (k) => { k.size = { small: 'medium', medium: 'large', large: 'medium' }[k.size]; },
  'never needing a wash': (k) => { k.noWash = true; },
};

test('exported and loaded into a fresh browser, the example comes out the same', () => {
  const doc = skeleton(), from = christmas();
  addFrom(doc, file(from));
  for (const plan of from.plans) assert.deepEqual(cooks(doc, planNamed(doc, plan.name)), cooks(from, plan), plan.name);
});

for (const [name, resize] of Object.entries(RESIZED)) {
  test(`loaded beside kit with the same names but ${name}, it comes out the same, and so do the plans already here`, () => {
    const doc = christmas(), from = christmas();
    doc.kit.forEach(resize);
    for (const plan of doc.plans) { plan.name += ' mine'; applyPicks(plan, compute(doc, plan, OFF_DAY).picks); }
    const was = structuredClone(doc), before = doc.plans.map((p) => cooks(doc, p)), n = doc.plans.length;
    const did = addFrom(doc, file(from), '16 Dec 18:40');
    assert.equal(did.added.length, 4);
    for (const plan of from.plans) assert.deepEqual(cooks(doc, planNamed(doc, plan.name)), cooks(from, plan), plan.name);
    assert.deepEqual(doc.plans.slice(0, n).map((p) => cooks(doc, p)), before);
    assert.deepEqual([doc.plans.slice(0, n), doc.kit.slice(0, was.kit.length)], [was.plans, was.kit]);
    assert.ok(did.kit.length && did.kit.every((x) => / \(loaded\)$/.test(x)));

    const size = [doc.plans.length, doc.kitchens.length, doc.kit.length], again = addFrom(doc, file(from), '17 Dec 09:00');
    assert.deepEqual([again.added, again.kitchens, again.kit], [[], [], []], 'expected a second load to add nothing');
    assert.deepEqual([doc.plans.length, doc.kitchens.length, doc.kit.length], size);
    assert.deepEqual(load(serialize(doc)), doc, 'expected it all to survive a reload');
  });
}

test('the same plan with tins of another size is a different plan', () => {
  const doc = christmas(), from = christmas();
  doc.kit.forEach(RESIZED['2cm narrower']);
  const did = addFrom(doc, file(from), '16 Dec 18:40');
  assert.ok(did.added.some((p) => p.name === `${planOf(from, 'calm').name} (loaded 16 Dec 18:40)`));
  assert.deepEqual(addFrom(doc, file(from), '16 Dec 18:41').added, []);
});

test('Placido has the same choices on the day, so his fix is the same', () => {
  const doc = christmas(), from = christmas();
  doc.kit.forEach(RESIZED['6cm narrower']);
  addFrom(doc, file(from), '16 Dec 18:40');
  const wrong = doc.plans.find((p) => p.name.startsWith(planOf(from, 'wrong').name) && p.name.includes('loaded'));
  assert.equal(proposeFix(doc, wrong, OFF_DAY).text, proposeFix(from, planOf(from, 'wrong'), OFF_DAY).text);
});

test('two tins alike in the file are still two here', () => {
  const doc = christmas(), from = christmas();
  from.kit.push({ ...structuredClone(from.kit[0]), id: 'twin' });
  for (const p of from.plans) p.name += ' again';
  assert.equal(addFrom(doc, file(from)).kit.length, 1);
  assert.equal(addFrom(doc, file(from)).kit.length, 0);
});

test('kit bought later is for every plan; a copied plan keeps its kit; kit goes with the last plan that used it', () => {
  const doc = mine(), from = christmas();
  from.plans = [planOf(from, 'calm')];
  const [{ id }] = addFrom(doc, file(from)).added, own = () => doc.kit.filter((x) => x.onlyFor);
  addKit(doc, 'tin');
  const plan = planOf(doc, id), P = (p) => compute(doc, p, OFF_DAY), bought = doc.kit.at(-1);
  assert.ok(P(plan).kit.includes(bought) && P(doc.plans[0]).kit.includes(bought));
  const copy = copyPlan(doc, plan), n = own().length;
  assert.deepEqual(cooks(doc, copy), cooks(doc, plan));
  deletePlan(doc, id);
  assert.equal(own().length, n);
  deletePlan(doc, copy.id);
  assert.equal(own().length, 0);
});

test('the Kitchen page says which plans use a piece only some of them do', () => {
  const doc = mine(), from = christmas();
  from.plans = [planOf(from, 'calm')];
  addFrom(doc, file(from));
  const html = kitchenHTML(doc, doc.plans[0]), [, kit] = html.split('class="kit-title"');
  assert.equal((kit.match(/Only Example: a calm day uses this\./g) || []).length, doc.kit.filter((x) => x.onlyFor).length);
  assert.ok((kit.match(/uses this\./g) || []).length < doc.kit.length);
});

test('damaged lists of plans or kit are dropped', () => {
  const doc = christmas();
  doc.kit[0].onlyFor = 'calm';
  doc.plans[0].withoutKit = [1];
  const again = load(serialize(doc));
  assert.deepEqual(['onlyFor' in again.kit[0], 'withoutKit' in again.plans[0]], [false, false]);
});

test('Back up says what was added, with a way to switch to each, and what was skipped', () => {
  const html = addedHTML({ added: [{ id: 'a', name: 'Lunch <1>' }, { id: 'b', name: 'Tea' }], already: ['Supper'], kitchens: [], kit: ['Tin'] });
  assert.match(html, /Lunch &lt;1&gt;\s*<button[^>]*data-act="switchto" data-id="a"/);
  assert.equal((html.match(/>Switch to this plan</g) || []).length, 2);
  assert.match(html, /Already here, so not added: Supper\./);
});

test('the box that confirms removing a plan names the kit that goes with it, and only that', () => {
  const doc = mine(), from = christmas();
  // Tins named as the file's are: the large one is a different tin with the same name, the medium one the same tin.
  doc.kit.find((x) => x.id === 'large').name = 'Large roasting tin';
  doc.kit.find((x) => x.id === 'medium').name = 'Medium roasting tin';
  from.plans = [planOf(from, 'calm')];
  from.kit = from.kit.slice(0, 3);
  const [{ id }] = addFrom(doc, file(from)).added, ask = (p) => removalText(doc, doc.plans[0], 'plan', p).note;
  assert.deepEqual(names(doc.kit.filter((x) => x.onlyFor)), ['Large roasting tin (loaded)', 'Small roasting tin']);
  assert.match(removeHTML(removalText(doc, doc.plans[0], 'plan', id)), /Only this plan uses Large roasting tin \(loaded\) and Small roasting tin, so they go too\./);
  assert.doesNotMatch(ask(doc.plans[0].id), /Only this plan/);
  const copy = copyPlan(doc, planOf(doc, id));
  assert.doesNotMatch(ask(id), /Only this plan/, 'the copy still uses it');
  deletePlan(doc, id);
  doc.kit = doc.kit.filter((x) => x.name !== 'Small roasting tin');
  assert.match(ask(copy.id), /Only this plan uses Large roasting tin \(loaded\), so it goes too\./);
  const going = doc.kit.filter((x) => x.onlyFor);
  deletePlan(doc, copy.id);
  assert.equal(going.length === 1 && going.every((x) => !doc.kit.includes(x)), true, 'expected what was named to go');
});
