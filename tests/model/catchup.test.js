// Catching up on ticks, and taking one back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tick, untick, confirmAll } from '../../js/model/progress.js';
import { snapshot, restore } from '../../js/model/undo.js';
import { load, serialize } from '../../js/model/store.js';
import { hm } from '../../js/model/time.js';
import { nextHTML } from '../../js/views/plan.js';
import { realDay } from '../helpers.js';

const CABBAGE = 'Cabbage with pancetta and chestnuts';
const flags = (P) => [...P.blocks, ...P.jobs].filter((x) => x.unconfirmed);
const momentFlags = (P) => [...P.extras, ...P.reminders].filter((x) => x.unconfirmed);
const unitOf = (P, name) => P.blocks.filter((b) => b.unit.title === name);

test('"Everything up to now went to plan" confirms every flag at once, at its planned times', () => {
  const { plan, at } = realDay();
  const P = at('13:20'), assumed = flags(P).map((x) => `${x.state} ${x.start}–${x.end}`);
  assert.equal(confirmAll(plan, P), assumed.length + momentFlags(P).length);
  const after = at('13:20');
  assert.deepEqual([...flags(after), ...momentFlags(after)], []);
  assert.deepEqual(flags(P).map((x) => (x.step ? after.blocks.find((b) => b.key === x.key) : after.jobs.find((j) => j.job === x.job)))
    .map((x) => `${x.state} ${x.start}–${x.end}`), assumed);
  assert.deepEqual(after.issues.filter((i) => i.lvl === 'bad'), []);
});

test('catching up leaves alone what someone has said isn\'t started', () => {
  const { plan, at, block } = realDay();
  const P = at('13:20'), roast = block(P, 'Roast potatoes', null, 'oven');
  untick(plan, P, roast.step.id, 'notStarted');
  confirmAll(plan, at('13:20'));
  assert.equal(block(at('13:20'), 'Roast potatoes', null, 'oven').late, true);
});

test('the button is there only when there is something to confirm', () => {
  const { plan, at } = realDay();
  assert.match(nextHTML(plan, at('13:20')), /data-act="confirmall"/);
  confirmAll(plan, at('13:20'));
  assert.doesNotMatch(nextHTML(plan, at('13:20')), /data-act="confirmall"/);
});

test('ticking a step settles the earlier steps of its part, and nothing else', () => {
  const { plan, at, block } = realDay();
  const P = at('13:20'), roast = block(P, 'Roast potatoes', null, 'oven'), chain = unitOf(P, 'Roast potatoes');
  const before = chain.slice(0, chain.indexOf(roast));
  assert.ok(before.length >= 2);
  tick(plan, P, roast.step.id, { yes: true });
  assert.deepEqual(Object.keys(plan.progress).sort(), chain.slice(0, chain.indexOf(roast) + 1).map((b) => b.step.id).sort());
  for (const b of before) assert.deepEqual(plan.progress[b.step.id], { state: 'done', startedAt: b.start, doneAt: b.end, settled: true }, 'expected the times that were assumed');
});

test('a step ticked ahead of time settles what came before it by then', () => {
  const { plan, at, block } = realDay();
  const P = at('11:00'), parboil = block(P, 'Roast potatoes', 'Parboil'), peel = block(P, 'Roast potatoes');
  tick(plan, P, parboil.step.id);
  assert.equal(plan.progress[peel.step.id].state, 'done');
  assert.ok(plan.progress[peel.step.id].doneAt <= 660, 'expected it over by now');
  const after = at('11:00');
  assert.ok(block(after, 'Roast potatoes').end <= block(after, 'Roast potatoes', 'Parboil').start);
});

test('a step left running is settled when the next one starts', () => {
  const { plan, at, block } = realDay();
  const parboil = block(at('09:00'), 'Roast potatoes', 'Parboil');
  plan.progress[parboil.step.id] = { state: 'started', startedAt: parboil.start, doneAt: null };
  const P = at(parboil.end + 5), next = unitOf(P, 'Roast potatoes')[2];
  tick(plan, P, next.step.id, { yes: true });
  assert.equal(plan.progress[parboil.step.id].state, 'done');
  assert.equal(plan.progress[parboil.step.id].doneAt, next.start);
  assert.equal(at(parboil.end + 5).blocks.some((b) => b.overdue), false);
});

test('ticking one part leaves the others; ticking the finishing step settles them all', () => {
  const { plan, at } = realDay();
  const chestnuts = unitOf(at('14:20'), 'Chestnuts');
  tick(plan, at('14:20'), chestnuts.at(-1).step.id, { yes: true });
  assert.equal(at('14:20').blocks.filter((b) => b.unit.item.name === CABBAGE && b.unconfirmed && !b.unit.finish).length > 0, true, 'expected the other parts still flagged');
  const P = at('14:28'), finish = P.blocks.filter((b) => b.unit.item.name === CABBAGE && b.unit.finish);
  tick(plan, P, finish[0].step.id, { yes: true });
  const parts = at('14:28').blocks.filter((b) => b.unit.item.name === CABBAGE && !b.unit.finish);
  assert.ok(parts.length > 3);
  assert.deepEqual(parts.map((b) => `${b.state} ${b.unconfirmed}`), parts.map(() => 'done false'));
});

test('undo puts back exactly what a tick changed: ticks and places', () => {
  const { plan, at, block } = realDay();
  at('13:20');
  for (const change of [
    (P) => tick(plan, P, block(P, 'Roast potatoes', null, 'oven').step.id, { yes: true }),
    (P) => untick(plan, P, block(P, 'Roast potatoes', 'Parboil').step.id, 'notStarted'),
  ]) {
    const was = structuredClone(plan), P = at('13:20'), before = snapshot(plan);
    change(P);
    at('13:20');
    assert.notDeepEqual(plan.progress, was.progress);
    restore(plan, before);
    assert.deepEqual(plan, was);
  }
  assert.equal(hm(block(at('13:20'), 'Roast potatoes').start), '11:45');
});

test('catching up keeps what undoing it needs in the plan', () => {
  const { doc, plan, at, block } = realDay();
  tick(plan, at('13:20'), block(at('13:20'), 'Turkey', null, 'oven').step.id, { yes: true });
  const was = structuredClone(plan.progress);
  confirmAll(plan, at('13:20'));
  assert.ok(Object.keys(plan.progress).length > 10);
  assert.deepEqual(load(serialize(doc)).plans.find((p) => p.id === plan.id).undoAll, { progress: was, at: 800 });
});

test('undo of a rehearsal tick leaves the real ones alone', () => {
  const { plan, at } = realDay();
  plan.progress = { x: { state: 'done', startedAt: 1, doneAt: 2 } };
  plan.rehearsalTime = 660;
  const P = at('11:00'), before = snapshot(plan);
  tick(plan, P, P.blocks.find((b) => b.state === 'notStarted').step.id);
  restore(plan, before);
  assert.deepEqual(plan.rehearsalProgress, {});
  assert.deepEqual(plan.progress, { x: { state: 'done', startedAt: 1, doneAt: 2 } });
  assert.equal(plan.rehearsalTime, 660);
});
