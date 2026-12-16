import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { foodHTML, removalText } from '../../js/views/food.js';
import { christmas, planOf, itemOf, OFF_DAY } from '../helpers.js';

test('every example plan renders with every item open and each step opened in turn', () => {
  const doc = christmas();
  for (const plan of doc.plans) {
    const P = compute(doc, plan, OFF_DAY);
    const openItems = Object.fromEntries(plan.items.map((i) => [i.id, true]));
    for (const b of P.blocks) {
      const html = foodHTML(doc, plan, P, { openItems, openStep: b.step.id }, null);
      assert.match(html, /class="open"/, `${plan.name}: expected ${b.key} open for editing`);
    }
  }
});

test('a removal names the step, its part and its item, and says what else goes', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), cabbage = itemOf(plan, 'Cabbage with pancetta and chestnuts');
  assert.ok(cabbage.parts.length > 1, 'expected the example\'s cabbage to have parts');
  const part = cabbage.parts.find((p) => p.name), step = part.steps[0];
  assert.equal(removalText(doc, plan, 'step', step.id).what, `step 1 (“${step.label}”) from ${part.name}`);
  const r = removalText(doc, plan, 'part', part.id);
  assert.equal(r.what, `the ${part.name} part of ${cabbage.name}`);
  assert.ok(r.note, 'expected a part\'s removal to say its steps go too');
});

test('time fields never offer seconds', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY), openItems = Object.fromEntries(plan.items.map((i) => [i.id, true]));
  const times = foodHTML(doc, plan, P, { openItems, openStep: P.blocks[0].step.id }, null).match(/<input[^>]*type="time"[^>]*>/g);
  assert.ok(times?.length > 2, 'expected serving, step and job times on the page');
  for (const x of times) assert.match(x, /step="60"/);
});
