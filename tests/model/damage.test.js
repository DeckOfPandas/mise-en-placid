import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, skeleton, LoadError } from '../../js/model/store.js';
import { isWhole } from '../../js/model/damage.js';
import { compute } from '../../js/model/compute.js';
import { proposeFix } from '../../js/model/fix.js';
import * as edit from '../../js/model/edit.js';
import * as kitchens from '../../js/model/kitchens.js';
import * as views from '../../js/views/plan.js';
import { stepSheetHTML } from '../../js/views/sheet.js';
import { foodHTML } from '../../js/views/food.js';
import { kitchenHTML } from '../../js/views/kitchen.js';
import { christmas } from '../helpers.js';

const ON_THE_DAY = { today: '2026-12-25', minutes: 12 * 60 };

// Everything the pages draw, for every plan. Throws if a page would.
function drawAll(doc) {
  for (const plan of doc.plans) {
    const P = compute(doc, plan, ON_THE_DAY);
    const openItems = Object.fromEntries(plan.items.map((i) => [i.id, true]));
    foodHTML(doc, plan, P, { openItems, openStep: P.blocks[0]?.step.id }, null);
    kitchenHTML(doc, plan);
    views.dayHTML(plan, P, doc.ui);
    views.nextHTML(plan, P); views.mealHTML(doc, plan); views.mealHTML(doc, plan, { dating: true }); views.clashHTML(P); views.kitUsedHTML(P);
    for (const b of P.blocks) stepSheetHTML(P, b.key);
    proposeFix(doc, plan, ON_THE_DAY);
  }
}

// One of everything: a finish, a reminder, ticks, a job with no time, an oven, hob and hands-on step.
function small() {
  const doc = skeleton(), plan = doc.plans[0];
  edit.addStep(plan, plan.items[0].id + '~fin');
  edit.addJob(plan);
  plan.date = ON_THE_DAY.today;
  plan.progress = { [plan.items[0].parts[0].steps[0].id]: { state: 'started', startedAt: 700, doneAt: null } };
  edit.newPlan(doc, plan);
  doc.currentPlanId = plan.id;
  return doc;
}

function* paths(o, at = []) {
  for (const k of Object.keys(o)) {
    yield [...at, k];
    if (o[k] && typeof o[k] === 'object') yield* paths(o[k], [...at, k]);
  }
}

test('whole documents are whole', () => {
  for (const doc of [christmas(), skeleton(), small()]) { assert.ok(isWhole(doc)); drawAll(doc); }
  const empty = skeleton();
  empty.plans[0].items = []; empty.plans[0].jobs = [];
  assert.ok(isWhole(empty), 'expected a plan with nothing on the menu to be fine');
  drawAll(empty);
});

test('whatever one field is broken, the document is refused or every page still draws', () => {
  const base = small(), wrongs = [undefined, null, 5, 'x', [], {}, [null], ['x']];
  let tried = 0, refused = 0;
  const bad = [];
  for (const path of paths(base)) for (const wrong of wrongs) {
    const doc = structuredClone(base), last = path.at(-1), owner = path.slice(0, -1).reduce((o, k) => o[k], doc);
    if (wrong === undefined) { if (Array.isArray(owner)) continue; delete owner[last]; } else owner[last] = wrong;
    tried++;
    let loaded;
    try { loaded = load(doc); } catch (e) {
      if (e instanceof LoadError) { refused++; continue; }
      bad.push(`${path.join('.')} = ${JSON.stringify(wrong)}: load threw ${e.message}`);
      continue;
    }
    try { drawAll(loaded); } catch (e) { bad.push(`${path.join('.')} = ${JSON.stringify(wrong)}: ${e.message}`); }
  }
  assert.ok(tried > 500 && refused > 100, `expected a real sweep, got ${tried} tried and ${refused} refused`);
  assert.deepEqual(bad.slice(0, 40), [], `${bad.length} of ${tried} broke a page`);
});

test('a cut-off file is refused', () => {
  const text = JSON.stringify(christmas());
  for (const n of [0.1, 0.5, 0.99]) assert.throws(() => load(text.slice(0, text.length * n)), LoadError);
});

test('nothing the app itself can do makes a document it would refuse', () => {
  const doc = skeleton(), plan = doc.plans[0], check = (what) => assert.doesNotThrow(() => load(JSON.parse(JSON.stringify(doc))), `after ${what}`);
  const item = edit.addItem(doc, plan), part = edit.addPart(plan, item.id), step = part.steps[0];
  edit.addStep(plan, item.id + '~fin'); edit.addReminder(plan, step.id); edit.addCourse(plan); edit.addJob(plan); edit.copyPlan(doc, plan);
  check('adding one of everything');
  const fields = { plan: ['name', 'date', 'cooks', 'kitchenId'], course: ['name', 'servedAt'], item: ['name', 'courseId', 'serveIn', 'recipeUrl', 'notes'],
    part: ['name', 'holdMins', 'readyEarlyMins', 'heightCm', 'whereToFind', 'madeAheadAs'], step: ['label', 'mins', 'earliestFrom', 'ovenId', 'kitId', 'tempC', 'hobZoneId'],
    reminder: ['label', 'afterMins', 'everyMins'], job: ['name', 'doneBy', 'mins', 'note'] };
  const ids = { plan: plan.id, course: plan.courses[0].id, item: item.id, part: part.id, step: step.id, reminder: step.reminders[0].id, job: plan.jobs[0].id };
  for (const [kind, names] of Object.entries(fields)) for (const field of names) {
    edit.setField(plan, kind, ids[kind], field, '', kind === 'reminder' ? step.id : null);
    check(`clearing a ${kind}'s ${field}`);
  }
  for (const kind of ['oven', 'hob', 'rest', 'handsOn']) { edit.setField(plan, 'step', step.id, 'kind', kind, null, doc.kitchens[0]); check(`making a step ${kind}`); }
  kitchens.newKitchen(doc); kitchens.copyKitchen(doc, 'mine'); kitchens.addOven(doc, 'mine'); kitchens.addShelf(doc, 'mine', 'oven'); kitchens.addHob(doc, 'mine');
  kitchens.addKit(doc, 'pan'); kitchens.addKit(doc, 'tin');
  for (const kind of ['kitchen', 'kit']) { kitchens.setField(doc, 'mine', kind, kind === 'kit' ? 'large' : 'mine', 'name', ''); check(`clearing a ${kind}'s name`); }
  for (const x of [...doc.kit]) kitchens.remove(doc, 'mine', 'kit', x.id);
  kitchens.remove(doc, 'mine', 'oven', 'oven'); kitchens.remove(doc, 'mine', 'kitchen', 'mine');
  for (const i of [...plan.items]) edit.remove(plan, 'item', i.id);
  for (const j of [...plan.jobs]) edit.remove(plan, 'job', j.id);
  check('removing everything that can be removed');
});
