// The Next line: the one job nobody has confirmed that keeps the first place, and what hangs on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { atStake } from '../../js/model/stake.js';
import { confirmAll, tick, untick } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { nextHTML, nextStrip } from '../../js/views/plan.js';
import { realDay } from '../helpers.js';

// The calm day with the main at 14:35, so that the turkey is due in at 10:30.
function turkeyDay() {
  const day = realDay();
  day.plan.courses[0].servedAt = '14:35';
  const line = (time) => nextStrip(day.plan, day.at(time)).line;
  return { ...day, line, turkey: day.block(day.at('09:00'), 'Turkey', null, 'oven') };
}

test('a turkey due in at 10:30 with no tick keeps the Next line, with its minutes late growing', () => {
  const { at, plan, line, turkey } = turkeyDay();
  assert.equal(hm(turkey.start), '10:30');
  let last = 0;
  for (const time of ['10:46', '12:00', '13:20', '13:31', '14:00', '15:30']) {
    const x = line(time);
    assert.equal(x?.id, turkey.step.id, `${time}: ${x?.text}`);
    assert.ok(x.stake.mins > last, `${time}: ${x.stake.mins} after ${last}`);
    last = x.stake.mins;
  }
  assert.equal(line('10:46').stake.mins, 11, 'the turkey has 5 minutes to spare');
  assert.match(nextHTML(plan, at('10:46')), /If it hasn’t started, the main will be 11 mins late\./);
});

test('it goes once someone answers, or ticks a later step of the same part', () => {
  for (const answer of [
    ({ plan, at, turkey }) => tick(plan, at('13:40'), turkey.step.id, { yes: true }),
    ({ plan, at, turkey }) => untick(plan, at('13:40'), turkey.step.id, 'notStarted'),
    ({ plan, at, block }) => tick(plan, at('13:40'), block(at('13:40'), 'Turkey', 'Rest under foil').step.id, { yes: true }),
    ({ plan, at }) => confirmAll(plan, at('13:40')),
  ]) {
    const day = turkeyDay();
    assert.equal(day.line('13:40').id, day.turkey.step.id);
    answer(day);
    assert.notEqual(day.line('13:40')?.id, day.turkey.step.id, String(answer));
  }
});

test('the minutes are those "Not started" would give', () => {
  const { doc, plan, at, clock, line, turkey } = turkeyDay();
  for (const time of ['11:15', '13:45']) {
    const { course, mins } = line(time).stake;
    const said = structuredClone(plan);
    untick(said, at(time), turkey.step.id, 'notStarted');
    const late = compute(doc, said, clock(time)).late.filter((x) => x.course.id === course.id);
    assert.equal(mins, Math.max(...late.map((x) => x.ready - x.serve)), time);
  }
});

test('a job with nothing hanging on it keeps the line for 15 minutes and no longer', () => {
  const { plan, at } = realDay();
  const lay = plan.jobs.find((j) => j.name === 'Lay the table'), due = at('09:00').jobs.find((j) => j.job === lay).start;
  for (const it of [...plan.items]) if (it.name !== 'Sprouts') plan.items.splice(plan.items.indexOf(it), 1);
  plan.jobs = [lay];
  const line = (m) => nextStrip(plan, at(m)).line;
  assert.equal(line(due), undefined);
  assert.equal(line(due + 1)?.id, lay.id);
  assert.equal(line(due + 15)?.id, lay.id);
  assert.equal(line(due + 16), undefined);
  assert.equal(line(due + 1).stake, undefined);
});

test('prep holds the line only while it\'s taken as under way, and never from before a later oven or hob step', () => {
  const { at, plan } = realDay();
  for (let m = 600; m < 870; m += 5) {
    const P = at(m), x = atStake(plan, P);
    if (!x) continue;
    const { step } = x, hot = P.blocks.filter((b) => b.unit === step.unit && b.unconfirmed && ['oven', 'hob'].includes(b.step.kind));
    if (['oven', 'hob'].includes(step.step.kind)) assert.equal(step, hot.at(-1), `${hm(m)}: ${step.key}`);
    else assert.equal(step.state, 'started', `${hm(m)}: ${step.key}`);
  }
});

test('nothing is at stake when it would make no course later than it already is', () => {
  const { plan, at, block } = realDay();
  // The turkey hasn't started at all, so the main is hours late whatever happened to the potatoes.
  untick(plan, at('13:20'), block(at('13:20'), 'Turkey', null, 'oven').step.id, 'notStarted');
  const x = atStake(plan, at('13:20'));
  assert.ok(!x || x.course !== plan.courses[0], x?.step.key);
});

test('nothing is asked in a rehearsal, or on another day', () => {
  const { plan, at, doc } = realDay();
  plan.rehearsalTime = 800;
  assert.equal(atStake(plan, at('13:20')), null);
  assert.equal(nextStrip(plan, at('13:20')).line, undefined);
  plan.rehearsalTime = null;
  assert.equal(atStake(plan, compute(doc, plan, { today: '2026-12-14', minutes: 800 })), null);
});
