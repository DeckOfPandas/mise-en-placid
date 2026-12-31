// A step ticked as started, whose second tick never comes: on the day it's taken to have finished on time, and flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tick, untick, confirmAll } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { load, serialize } from '../../js/model/store.js';
import { lineHTML, nextStrip, dayHTML } from '../../js/views/plan.js';
import { realDay } from '../helpers.js';

const say = (x) => `${x.state} ${x.unconfirmed} ${x.overdue} ${hm(x.start)}–${hm(x.end)}`;
const times = (P) => P.blocks.map((b) => `${b.key} ${hm(b.start)}–${hm(b.end)}`);

// The parboiling, ticked as started 3 minutes early, and how the day looks at a time.
function parboiling() {
  const day = realDay(), due = day.block(day.at('09:00'), 'Roast potatoes', 'Parboil');
  const from = due.start - 3, to = due.end - 3, id = due.step.id;
  tick(day.plan, day.at(from), id);
  return { ...day, id, from, to, now: (P) => day.block(P, 'Roast potatoes', 'Parboil') };
}

test('it\'s under way until its end, then done at that time and flagged, and nothing after it moves', () => {
  const { at, to, from, now } = parboiling();
  assert.equal(say(now(at(to))), `started false false ${hm(from)}–${hm(to)}`, 'the minute it ends it\'s still to tick');
  const before = times(at(to));
  for (const later of [1, 5, 60]) {
    const P = at(to + later);
    assert.equal(say(now(P)), `done true false ${hm(from)}–${hm(to)}`);
    assert.deepEqual(times(P), before);
    assert.deepEqual(P.late, []);
  }
});

test('stepping on asks, and the answer that it went to plan says it finished when it should have', () => {
  const { plan, at, to, from, id, now } = parboiling();
  const before = structuredClone(plan.progress);
  assert.equal(tick(plan, at(to + 5), id), 'ask');
  assert.deepEqual(plan.progress, before);
  tick(plan, at(to + 5), id, { yes: true });
  assert.deepEqual(plan.progress[id], { state: 'done', startedAt: from, doneAt: to });
  assert.equal(now(at(to + 5)).unconfirmed, false);
});

test('"Still going" makes it run over, and what follows waits, until it\'s ticked', () => {
  const { doc, plan, at, to, from, id, now } = parboiling();
  untick(plan, at(to + 5), id, 'started');
  const P = at(to + 8), b = now(P), chain = P.blocks.filter((x) => x.unit === b.unit), next = chain[chain.indexOf(b) + 1];
  assert.equal(say(b), `started false true ${hm(from)}–${hm(to + 8)}`);
  assert.equal(`${next.state} ${next.start}`, `notStarted ${to + 8}`);
  assert.deepEqual(load(serialize(doc)).plans.find((p) => p.id === plan.id).progress, plan.progress, 'expected it to survive a reload');
  tick(plan, at(to + 9), id);
  assert.deepEqual(plan.progress[id], { state: 'done', startedAt: from, doneAt: to + 9 });
});

test('"Still going" holds for the end it was said about: given longer, the step is due to finish afresh', () => {
  const { plan, at, to, id, now } = parboiling();
  untick(plan, at(to + 2), id, 'started');
  now(at(to + 2)).step.mins += 10;
  assert.equal(now(at(to + 4)).overdue, false);
  assert.equal(now(at(to + 11)).unconfirmed, true);
});

test('"Still going" from the box for a done step runs over too, if its time is up', () => {
  const { plan, at, to, id, now } = parboiling();
  tick(plan, at(to - 2), id);
  untick(plan, at(to - 1), id, 'started');
  assert.equal(now(at(to + 1)).unconfirmed, true, 'said before its end: still due to finish on time');
  tick(plan, at(to + 1), id);
  untick(plan, at(to + 2), id, 'started');
  assert.equal(now(at(to + 3)).overdue, true);
});

test('"Everything up to now went to plan" settles it', () => {
  const { plan, at, to, from, id } = parboiling();
  confirmAll(plan, at(to + 5));
  assert.deepEqual(plan.progress[id], { state: 'done', startedAt: from, doneAt: to, settled: true });
});

test('a table job does the same', () => {
  const { plan, at } = realDay(), table = (P) => P.jobs.find((j) => j.job.name === 'Lay the table');
  const j = table(at('13:00')), mins = j.job.mins;
  tick(plan, at('13:00'), j.job.id);
  assert.equal(say(table(at(780 + mins + 1))), `done true false 13:00–${hm(780 + mins)}`);
  untick(plan, at(780 + mins + 1), j.job.id, 'started');
  assert.equal(table(at(780 + mins + 2)).overdue, true);
});

test('in a rehearsal it still runs over', () => {
  const { plan, at, block } = realDay();
  plan.rehearsalTime = 780;
  const b = block(at(0), 'Roast potatoes', 'Parboil');
  plan.rehearsalProgress[b.step.id] = { state: 'started', startedAt: b.start, doneAt: null };
  plan.rehearsalTime = b.end + 5;
  assert.equal(`${block(at(0), 'Roast potatoes', 'Parboil').overdue} ${block(at(0), 'Roast potatoes', 'Parboil').implicit}`, 'true false');
});

test('its row says "Not confirmed", and its Next line has its stops with Finished chosen, dotted', () => {
  const { plan, at, to, id } = parboiling();
  const P = at(to + 1), line = nextStrip(plan, P).unticked[0];
  assert.equal(`${line.id} ${line.at}`, `${id} ${to}`, 'listed by when it should have finished');
  const row = dayHTML(plan, P, { planOrder: 'time', planWindow: 'all' }).rows.split('<div class="drow').find((r) => r.includes(`data-id="${id}"`));
  const next = lineHTML(line, P.now);
  assert.match(next, new RegExp(`data-id="${id}" data-to="done" aria-pressed="true" aria-label="Finished: not confirmed, assumed finished"><i class="mark m-done on imp"`));
  for (const to2 of ['notStarted', 'started']) assert.match(next, new RegExp(`data-id="${id}" data-to="${to2}" aria-pressed="false"`));
  assert.match(row, /Not confirmed · assumed finished/);
  assert.match(row, new RegExp(`data-id="${id}" data-to="done" aria-pressed="true"`));
});
