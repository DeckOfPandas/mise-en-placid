import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { planRows, timeWindow, nextStrip, dayHTML, nextHTML, kitUsedHTML, mealHTML } from '../../js/views/plan.js';
import { stepSheetHTML } from '../../js/views/sheet.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, OFF_DAY } from '../helpers.js';

const UI = { planOrder: 'time', planWindow: 'near' };

test('every example plan renders its page and every step\'s sheet without errors', () => {
  const doc = christmas();
  for (const plan of doc.plans) {
    const P = compute(doc, plan, OFF_DAY);
    for (const ui of [UI, { planOrder: 'oven', planWindow: 'all' }]) assert.ok(dayHTML(plan, P, ui).rows.length > 1000, `${plan.name}: expected rows`);
    assert.ok(nextHTML(plan, P).length > 0, `${plan.name}: expected a Next strip`);
    assert.match(kitUsedHTML(P), /<li>/, `${plan.name}: expected Kit used to list something`);
    for (const b of P.blocks) assert.ok(stepSheetHTML(P, b.key), `${plan.name}: expected a sheet for ${b.key}`);
  }
});

test('the calm day at 11:00: Next is the basting and the potatoes, and "could do" does not repeat them', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const { late, next, could } = nextStrip(plan, compute(doc, plan, OFF_DAY));
  assert.deepEqual(late, []);
  assert.deepEqual(next.map((e) => `${hm(e.at)} ${e.text}`), ['11:25 Turkey: baste', '11:45 Roast potatoes: peel and cut']);
  // The potatoes' window is open from 11:00, but they are already in Next.
  assert.deepEqual(could.map((b) => `${b.unit.title} by ${hm(b.latest)}`), ['Bread sauce by 12:25', 'Pigs in blankets by 13:00']);
});

test('rows are sorted by start, and "Show next 4 hours" is 240 minutes starting on a half hour', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY), rows = planRows(plan, P);
  for (let i = 1; i < rows.length; i++) assert.ok((rows[i - 1].at ?? rows[i - 1].start) <= (rows[i].at ?? rows[i].start), `row ${i} (${rows[i].title}) is out of order`);
  const { lo, hi } = timeWindow(rows, 660, 'near');
  assert.equal(`${hm(lo)}–${hm(hi)}`, '10:00–14:00', 'expected the window to start at 10:00 (11:00 less an hour)');
});

test('names typed by people are escaped', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  plan.name = '<img src=x onerror=alert(1)>';
  plan.items[0].name = 'Turkey "& friends"';
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(!mealHTML(doc, plan).includes('<img'), 'expected the plan name escaped');
  assert.ok(dayHTML(plan, P, UI).rows.includes('Turkey &quot;&amp; friends&quot;'), 'expected the item name escaped in the rows');
});

test('a hob step with no name is "on the hob", not a question', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const step = plan.items.flatMap((i) => i.parts.flatMap((p) => p.steps)).find((s) => s.kind === 'hob');
  step.label = '';
  const P = compute(doc, plan, OFF_DAY), b = P.blocks.find((x) => x.step === step);
  for (const html of [dayHTML(plan, P, { planOrder: 'time', planWindow: 'all' }).rows, stepSheetHTML(P, b.key).split('<dl')[0]]) {
    assert.match(html, /On the hob/);
    assert.doesNotMatch(html, /Which hob/);
  }
});
