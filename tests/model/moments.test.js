// Every row can be ticked: oven on and off, washing up, reminders, "out of the oven" and any-time jobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tick, untick, confirmAll } from '../../js/model/progress.js';
import { planRows, nextStrip, nextHTML, dayHTML, stopsHTML } from '../../js/views/plan.js';
import { hm } from '../../js/model/time.js';
import { realDay } from '../helpers.js';

const extra = (P, type, text) => P.extras.find((x) => x.type === type && (!text || x.text.includes(text)));
const ids = (P) => [...P.extras, ...P.reminders].map((x) => x.id);
const nextTexts = (plan, P) => nextStrip(plan, P).next.map((e) => e.text);

test('each oven, wash and reminder moment has one identity, and it survives the plan moving', () => {
  const { plan, at } = realDay();
  const before = ids(at('09:00'));
  assert.ok(before.length > 10);
  assert.equal(new Set(before).size, before.length, 'expected no two to share one');
  plan.courses[0].servedAt = '14:45';
  plan.courses[1].servedAt = '16:45';
  const after = at('09:00');
  assert.deepEqual(ids(after).sort(), before.sort());
  assert.ok(before.every((id) => !/\d\d:\d\d/.test(id)));
});

test('oven on takes one tap, keeps its real time, and stays ticked when the plan moves', () => {
  const { plan, at } = realDay();
  const on = extra(at('10:08'), 'on', 'Double oven');
  assert.equal(hm(on.at), '10:15');
  assert.equal(tick(plan, at('10:08'), on.id), 'ticked');
  assert.deepEqual(plan.progress[on.id], { state: 'done', startedAt: 608, doneAt: 608 });
  plan.courses[0].servedAt = '14:45';
  const moved = at('10:09').extras.find((x) => x.id === on.id);
  assert.equal(`${moved.state} ${hm(moved.at)}`, 'done 10:08');
  assert.equal(tick(plan, at('10:09'), on.id), 'ask');
});

test('every kind of moment is done in one tap, and a timed job still takes two', () => {
  const { plan, at } = realDay();
  plan.jobs.push({ id: 'toast', name: 'Toast the cook', doneBy: '13:30', mins: 0, note: '' });
  const P = at('13:20');
  const one = [extra(P, 'on').id, extra(P, 'off').id, extra(P, 'wash').id, P.reminders[0].id, 'toast'];
  for (const id of one) {
    plan.progress = {};
    assert.equal(tick(plan, at('13:20'), id, { yes: true }), 'ticked', id);
    assert.equal(plan.progress[id].state, 'done', id);
  }
  const jugs = plan.jobs.find((j) => j.name === 'Fill the water jugs').id;
  tick(plan, at('13:20'), jugs);
  assert.equal(plan.progress[jugs].state, 'started');
});

test('"out of the oven" is the roast done, in one tap, whether or not its start was ticked', () => {
  const { plan, at, block } = realDay();
  const roast = block(at('13:22'), 'Turkey', null, 'oven');
  const out = nextStrip(plan, at('13:22')).next.find((e) => e.text.startsWith('Take the turkey out of'));
  assert.equal(`${out.id} ${out.finish}`, `${roast.step.id} true`);
  tick(plan, at('13:22'), out.id, { finish: out.finish });
  assert.deepEqual(plan.progress[roast.step.id], { state: 'done', startedAt: roast.start, doneAt: 802 });
});

test('a moment stays in the Next lines for five minutes, then is flagged, never lost', () => {
  const { plan, at } = realDay();
  const baste = at('09:00').reminders.find((r) => hm(r.at) === '12:25');
  const label = 'Turkey: baste';
  for (const time of ['12:25', '12:26', '12:29']) assert.ok(nextTexts(plan, at(time)).includes(label), `expected it in Next at ${time}`);
  const strip = nextStrip(plan, at('12:30'));
  assert.ok(!strip.next.some((e) => e.text === label && e.at === baste.at));
  assert.ok(strip.unticked.some((u) => u.id === baste.id));
  tick(plan, at('12:26'), baste.id);
  assert.ok(!nextStrip(plan, at('12:27')).next.some((e) => e.id === baste.id), 'expected a tick to clear it');
  assert.ok(!nextStrip(plan, at('12:40')).unticked.some((u) => u.id === baste.id));
});

test('what is already due does not push out the next two', () => {
  const { plan, at } = realDay();
  const P = at('12:27'), next = nextStrip(plan, P).next;
  assert.ok(next.some((e) => e.at < P.now));
  assert.equal(next.filter((e) => e.at >= P.now).length, 2);
});

test('a moment someone says was not done is late, like any other job', () => {
  const { plan, at } = realDay();
  const on = extra(at('13:20'), 'on', 'Double oven');
  assert.equal(on.unconfirmed, true);
  untick(plan, at('13:20'), on.id, 'notStarted');
  const P = at('13:20'), row = planRows(plan, P).find((r) => r.tick === on.id);
  assert.equal(`${row.late} ${row.unconfirmed} ${row.stat}`, 'true false Should have been finished at 10:15');
  assert.equal(nextStrip(plan, P).late[0].text, on.text);
  assert.deepEqual(P.issues.filter((i) => i.lvl === 'bad'), []);
});

test('a step that is over takes its reminders with it', () => {
  const { plan, at, block } = realDay();
  const flagged = (P) => P.reminders.filter((r) => r.unconfirmed && r.block.unit.item.name === 'Turkey').length;
  assert.ok(flagged(at('13:20')) > 0);
  tick(plan, at('13:20'), block(at('13:20'), 'Turkey', null, 'oven').step.id, { finish: true });
  assert.equal(flagged(at('13:20')), 0);
});

test('any-time jobs are ticked in "could do", and catching up leaves them', () => {
  const { plan, at } = realDay();
  const anyJobs = (P) => nextHTML(plan, P).split('class="anyjob"').slice(1).join('');
  const job = plan.jobs.find((j) => j.name === 'Empty the dishwasher');
  assert.match(anyJobs(at('13:20')), new RegExp(`data-act="stop" data-id="${job.id}" data-to="notStarted" aria-pressed="true"`));
  assert.match(anyJobs(at('13:20')), /Empty the dishwasher <span class="cdby">\(any time\)</);
  confirmAll(plan, at('13:20'));
  assert.equal(plan.progress[job.id], undefined, 'expected no time to have passed, so nothing assumed');
  tick(plan, at('13:20'), job.id);
  tick(plan, at('13:30'), job.id);
  assert.deepEqual(plan.progress[job.id], { state: 'done', startedAt: 800, doneAt: 810 });
  assert.match(anyJobs(at('13:30')), new RegExp(`data-act="stop" data-id="${job.id}" data-to="done" aria-pressed="true"`));
});

test('catching up clears every flag: steps, jobs and moments', () => {
  const { plan, at } = realDay();
  confirmAll(plan, at('13:20'));
  assert.deepEqual(nextStrip(plan, at('13:20')).unticked, []);
  assert.deepEqual(planRows(plan, at('13:20')).filter((r) => r.unconfirmed), []);
});

test('every row but a course being served has its stops, and so does each Next line', () => {
  const { plan, at } = realDay();
  const P = at('13:20');
  assert.deepEqual([...new Set(planRows(plan, P).filter((r) => !r.tick).map((r) => r.kind))], ['serve']);
  for (const e of nextStrip(plan, P).next) assert.ok(e.id, e.text);
  // A step coming out of the oven is going: its line's stops say so.
  assert.match(nextHTML(plan, P).split('aria-label="Take the turkey out of the Double oven"')[1], /^>(<button[^>]*>.*?<\/button>)<button[^>]*data-to="started" aria-pressed="true"/);
  assert.ok(dayHTML(plan, P, { planOrder: 'time', planWindow: 'all' }).rows.includes('data-id="heat:'));
  // The lanes have no stops: a bar opens its sheet, and they are there.
  assert.doesNotMatch(dayHTML(plan, P, { planOrder: 'oven', planWindow: 'all' }).rows.split('class="lanes"')[1], /class="stops/);
});

test('a moment has two stops, Not started and Finished: there is no Going for what takes no time', () => {
  const stops = (moment) => [...stopsHTML({ id: 'x', state: 'done', moment }, 'Oven on', 800).matchAll(/data-to="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(stops(true), ['notStarted', 'done']);
  assert.deepEqual(stops(false), ['notStarted', 'started', 'done']);
});

test('a rehearsal assumes moments too, and flags none', () => {
  const { plan, at } = realDay();
  plan.rehearsalTime = 800;
  const P = at('13:20');
  assert.ok(P.extras.some((x) => x.implicit));
  assert.deepEqual(nextStrip(plan, P).unticked, []);
  assert.ok(nextStrip(plan, P).next.every((e) => e.at > 795));
});

test('a reminder marked not done can be ticked from its late line, the only place it shows', () => {
  const { plan, at } = realDay();
  const baste = at('12:40').reminders.find((r) => hm(r.at) === '12:25');
  untick(plan, at('12:40'), baste.id, 'notStarted');
  assert.equal(nextStrip(plan, at('12:40')).late[0].id, baste.id);
  assert.match(nextHTML(plan, at('12:40')), new RegExp(`data-act="stop" data-id="${baste.id}"`));
  tick(plan, at('12:41'), baste.id);
  assert.deepEqual(nextStrip(plan, at('12:41')).late, []);
});
