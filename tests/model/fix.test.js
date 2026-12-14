import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { proposeFix, applyFix } from '../../js/model/fix.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, stepOf, at, OFF_DAY } from '../helpers.js';

test('it\'s all gone wrong: Placido serves the main at 14:50 and the pudding at 16:50, and then nothing is late', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong');
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.equal(fix.kind, 'push');
  assert.match(fix.text, /^Serve the main at 14:50, not 14:30\. Pudding moves to 16:50\./);
  applyFix(plan, fix);
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['14:50', '16:50']);
  assert.deepEqual(compute(doc, plan, OFF_DAY).late, [], 'expected nothing late after the fix');
});

test('a plan with only a clash gets "ready earlier", not a new serving time', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  stepOf(plan, 'Roast potatoes').ovenId = 'double';
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.equal(fix.kind, 'shift');
  assert.equal(fix.text, 'Have Turkey ready 10 mins earlier (it holds 30). Everything else fits.');
  applyFix(plan, fix);
  assert.equal(plan.items.find((i) => i.name === 'Turkey').parts[0].readyEarlyMins, 10);
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['14:30', '16:30'], 'expected the serving times untouched');
});

test('the fix never moves a started or done step', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong');
  const before = compute(doc, plan, OFF_DAY);
  const roast = at(plan, 'Turkey')(before), butter = at(plan, 'Turkey', 'Butter, season and stuff the neck')(before);
  applyFix(plan, proposeFix(doc, plan, OFF_DAY));
  const after = compute(doc, plan, OFF_DAY);
  assert.equal(hm(at(plan, 'Turkey')(after).start), hm(roast.start), 'expected the started roast to keep its real start');
  assert.equal(hm(at(plan, 'Turkey', 'Butter, season and stuff the neck')(after).end), hm(butter.end), 'expected the done step to keep its real times');
});
