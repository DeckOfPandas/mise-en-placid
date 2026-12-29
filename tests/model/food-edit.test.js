// What the Food page's card does to a plan: moving a food, a part or a step, splitting a food into parts, putting an
// open step or part back as it was, and the course a table job is for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as edit from '../../js/model/edit.js';
import { compute, applyPicks } from '../../js/model/compute.js';
import { courseOfJob } from '../../js/model/schedule.js';
import { tick } from '../../js/model/progress.js';
import { toMin } from '../../js/model/time.js';
import { christmas, planOf, itemOf } from '../helpers.js';

const CABBAGE = 'Cabbage with pancetta and chestnuts';
const calm = () => { const doc = christmas(), plan = planOf(doc, 'calm'); return { doc, plan }; };
const names = (list) => list.map((x) => x.name || x.label || x.kind);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a food moves one place up or down the menu, and stops at either end', () => {
  const { plan } = calm(), was = names(plan.items), [turkey, spuds] = plan.items, last = plan.items.at(-1);
  assert.deepEqual([edit.canMove(plan, 'item', turkey.id, -1), edit.canMove(plan, 'item', turkey.id, 1), edit.canMove(plan, 'item', last.id, 1), edit.canMove(plan, 'item', 'gone', 1)], [false, true, false, false]);
  assert.equal(edit.move(plan, 'item', turkey.id, -1), false);
  assert.deepEqual(names(plan.items), was);
  assert.equal(edit.move(plan, 'item', turkey.id, 1), true);
  assert.deepEqual(names(plan.items).slice(0, 3), ['Roast potatoes', 'Turkey', was[2]]);
  assert.equal(plan.items[1], turkey, 'expected the same food, with its id, parts and steps');
  edit.move(plan, 'item', spuds.id, 1);
  edit.move(plan, 'item', spuds.id, -1);
  assert.deepEqual(names(plan.items).slice(0, 2), ['Roast potatoes', 'Turkey']);
});

test('a part moves within its food, and a step within its part: a finishing step never leaves the finishing steps', () => {
  const { plan } = calm(), cabbage = itemOf(plan, CABBAGE), [chestnuts, pancetta, leaves] = cabbage.parts;
  assert.equal(edit.move(plan, 'part', chestnuts.id, 1), true);
  assert.deepEqual(names(cabbage.parts), ['Pancetta', 'Chestnuts', 'Cabbage']);
  assert.deepEqual([edit.canMove(plan, 'part', pancetta.id, -1), edit.canMove(plan, 'part', leaves.id, 1)], [false, false]);
  const [shred, steam] = leaves.steps;
  assert.equal(edit.move(plan, 'step', steam.id, -1), true);
  assert.deepEqual(leaves.steps, [steam, shred]);
  // The first step of a part can't move up into the part before, nor the last down into the next or the finish.
  assert.deepEqual([edit.canMove(plan, 'step', steam.id, -1), edit.canMove(plan, 'step', shred.id, 1), edit.canMove(plan, 'step', chestnuts.steps[0].id, 1)], [false, false, false]);
  const fin = cabbage.finish.steps[0];
  assert.deepEqual([edit.canMove(plan, 'step', fin.id, -1), edit.canMove(plan, 'step', fin.id, 1)], [false, false]);
  edit.addStep(plan, cabbage.id + '~fin');
  assert.equal(edit.move(plan, 'step', fin.id, 1), true);
  assert.equal(cabbage.finish.steps[1], fin);
  assert.equal(cabbage.parts.some((p) => p.steps.includes(fin)), false);
});

test('ids, ticks and where Placido last put a step go with what moved', () => {
  const { doc, plan } = calm(), spuds = itemOf(plan, 'Roast potatoes'), steps = spuds.parts[0].steps, roast = steps.at(-1);
  plan.rehearsalTime = null;
  const at = (time) => ({ today: plan.date, minutes: toMin(time) });
  applyPicks(plan, compute(doc, plan, at('11:50')).picks);
  const placed = roast.lastPlacement;
  assert.ok(placed, 'expected Placido to have placed the roast');
  assert.equal(tick(plan, compute(doc, plan, at('11:50')), steps[0].id, { yes: true }), 'ticked');
  const ticks = plain(plan.progress), ids = steps.map((s) => s.id);
  edit.move(plan, 'step', steps[0].id, 1);
  edit.move(plan, 'item', spuds.id, 1);
  assert.deepEqual(steps.map((s) => s.id), [ids[1], ids[0], ids[2], ids[3]]);
  assert.deepEqual([plain(plan.progress), roast.lastPlacement], [ticks, placed]);
});

test('a ticked step moved after an unticked one keeps its tick, and the plan takes the one now before it as done, not confirmed', () => {
  const { doc, plan } = calm(), [peel, parboil] = itemOf(plan, 'Roast potatoes').parts[0].steps;
  plan.rehearsalTime = null;
  const at = (time) => ({ today: plan.date, minutes: toMin(time) }), of = (P, s) => P.blocks.find((b) => b.step === s);
  tick(plan, compute(doc, plan, at('11:50')), peel.id, { yes: true });
  tick(plan, compute(doc, plan, at('12:05')), peel.id, { finish: true });
  const before = compute(doc, plan, at('12:05'));
  assert.deepEqual([of(before, peel).state, of(before, parboil).state, !!of(before, parboil).implicit], ['done', 'notStarted', false]);
  edit.move(plan, 'step', peel.id, 1);
  const after = compute(doc, plan, at('12:05')), was = of(before, peel), now = of(after, peel), other = of(after, parboil);
  assert.deepEqual([now.state, now.start, now.end], ['done', was.start, was.end], 'expected the ticked step where it was ticked');
  assert.deepEqual([other.state, !!other.implicit, !!other.unconfirmed, other.end <= now.start], ['done', true, true, true]);
  assert.deepEqual(after.issues.filter((i) => i.lvl === 'bad'), []);
});

test('"+ Add a part" gives a food of one part a second, empty one after it, and leaves the first as it was', () => {
  const { plan } = calm(), spuds = itemOf(plan, 'Roast potatoes'), first = spuds.parts[0], was = structuredClone(first);
  const added = edit.addPart(plan, spuds.id);
  assert.deepEqual(spuds.parts, [first, added]);
  assert.deepEqual(first, was, 'expected the steps the food had to be its first part, unchanged');
  assert.deepEqual([added.name, added.steps.length, added.steps[0].label], ['', 1, '']);
  assert.equal(edit.splitParts, undefined, 'expected nothing left of "+ Split into parts"');
});

test('finding a step\'s unit, and a unit\'s food', () => {
  const { plan } = calm(), cabbage = itemOf(plan, CABBAGE);
  assert.equal(edit.unitIdOf(plan, cabbage.parts[1].steps[0].id), cabbage.parts[1].id);
  assert.equal(edit.unitIdOf(plan, cabbage.finish.steps[0].id), cabbage.id + '~fin');
  assert.equal(edit.unitIdOf(plan, 'gone'), null);
  assert.deepEqual([edit.itemOfUnit(plan, cabbage.parts[2].id), edit.itemOfUnit(plan, cabbage.id + '~fin'), edit.itemOfUnit(plan, 'gone')], [cabbage, cabbage, null]);
});

test('"Undo changes" puts a step back as it was when it was opened, reminders included, and leaves a reorder alone', () => {
  const { doc, plan } = calm(), turkey = itemOf(plan, 'Turkey'), steps = turkey.parts[0].steps, roast = steps[1], kitchen = doc.kitchens[0];
  const was = edit.kept(plan, 'step', roast.id), before = plain(roast);
  assert.equal(edit.kept(plan, 'step', roast.id), was, 'expected nothing to have changed yet');
  edit.setField(plan, 'step', roast.id, 'label', 'Roast it hard');
  edit.setField(plan, 'step', roast.id, 'kind', 'hob', null, kitchen, doc.kit);
  edit.setField(plan, 'reminder', roast.reminders[0].id, 'label', 'Poke', roast.id);
  edit.addReminder(plan, roast.id);
  edit.remove(plan, 'reminder', roast.reminders[1].id, roast.id);
  roast.lastPlacement = 'double|d-lower|large';
  assert.notEqual(edit.kept(plan, 'step', roast.id), was);
  edit.move(plan, 'step', roast.id, -1);
  edit.putBack(plan, 'step', roast.id, was);
  assert.equal(edit.kept(plan, 'step', roast.id), was);
  assert.deepEqual(plain(roast), { ...before, lastPlacement: 'double|d-lower|large' }, 'expected every field back, and where Placido last put it left alone');
  assert.equal(steps[0], roast, 'expected the step to stay where it was moved to');
  assert.equal('hobZoneId' in roast, false, 'expected what the change of kind added to be gone');
});

test('"Undo changes" puts a part\'s own details back, and not its steps; finishing steps have theirs too', () => {
  const { plan } = calm(), cabbage = itemOf(plan, CABBAGE), part = cabbage.parts[0];
  const was = edit.kept(plan, 'about', part.id), before = plain(part);
  edit.setField(plan, 'part', part.id, 'name', 'Nuts');
  edit.setField(plan, 'part', part.id, 'holdMins', '5');
  edit.setField(plan, 'part', part.id, 'heightCm', '7');
  edit.setField(plan, 'step', part.steps[0].id, 'mins', '45');
  assert.notEqual(edit.kept(plan, 'about', part.id), was);
  edit.move(plan, 'part', part.id, 1);
  edit.putBack(plan, 'about', part.id, was);
  assert.deepEqual([part.name, part.holdMins, part.heightCm, part.steps[0].mins, cabbage.parts[1]], [before.name, before.holdMins, before.heightCm, 45, part]);
  const fin = cabbage.id + '~fin', finWas = edit.kept(plan, 'about', fin);
  edit.setField(plan, 'finish', cabbage.id, 'holdMins', '25');
  assert.notEqual(edit.kept(plan, 'about', fin), finWas);
  edit.putBack(plan, 'about', fin, finWas);
  assert.equal(edit.kept(plan, 'about', fin), finWas);
  // What's gone has nothing to keep: the page closes its editor.
  assert.deepEqual([edit.kept(plan, 'step', 'gone'), edit.kept(plan, 'about', 'gone'), edit.kept(plan, 'about', 'gone~fin')], ['null', 'null', 'null']);
});

test('a table job is for the course it names; left at "Whichever is next", it names none and goes by its time', () => {
  const { plan } = calm(), job = plan.jobs.find((j) => j.name === 'Lay the table'), [main, pud] = plan.courses;
  assert.equal('courseId' in job, false);
  assert.equal(courseOfJob(plan, job), main);
  edit.setField(plan, 'job', job.id, 'courseId', 'pud');
  assert.deepEqual([job.courseId, courseOfJob(plan, job)], ['pud', pud]);
  // It moves with the course it's for, not the one that's next.
  const by = job.doneBy;
  edit.setField(plan, 'course', main.id, 'servedAt', '15:00');
  assert.equal(job.doneBy, by);
  edit.setField(plan, 'course', pud.id, 'servedAt', '17:00');
  assert.equal(toMin(job.doneBy), toMin(by) + 30);
  edit.setField(plan, 'job', job.id, 'courseId', '');
  assert.equal('courseId' in job, false);
  assert.equal(courseOfJob(plan, job), main);
  // A course that goes takes its jobs' choice with it.
  edit.setField(plan, 'job', job.id, 'courseId', 'pud');
  edit.remove(plan, 'course', 'pud');
  assert.equal('courseId' in job, false);
});
