// The Next line: the one job nobody has confirmed that keeps the first place, and what hangs on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { atStake } from '../../js/model/stake.js';
import { confirmAll, tick, untick } from '../../js/model/progress.js';
import { timing } from '../../js/model/compute.js';
import { hm } from '../../js/model/time.js';
import { nextHTML, nextStrip } from '../../js/views/plan.js';
import { itemOf, realDay } from '../helpers.js';

// The calm day with the turkey due in at 10:30: its usual 5 minutes to spare put the main at 14:35.
function turkeyDay(spare = 5) {
  const day = realDay();
  day.plan.courses[0].servedAt = hm(870 + spare);
  itemOf(day.plan, 'Turkey').parts[0].readyEarlyMins = spare - 5;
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
  assert.match(nextHTML(plan, at('10:46')), /If this hasn’t started, the main will be 11 mins late\./);
});

test('with 40 minutes to spare it keeps the line from the minute after it was due, counting them down', () => {
  const { at, plan, line, turkey } = turkeyDay(40);
  assert.equal(hm(turkey.start), '10:30');
  assert.notEqual(line('10:30')?.id, turkey.step.id, 'still to do, the minute it is due');
  for (let m = 631; m <= 670; m++) {
    const x = line(m);
    assert.equal(x?.id, turkey.step.id, hm(m));
    assert.deepEqual([x.stake.spare, x.stake.mins], [670 - m, undefined], hm(m));
  }
  assert.deepEqual([line(671).stake.spare, line(671).stake.mins], [undefined, 1]);
  assert.match(nextHTML(plan, at('10:46')), /If this hasn’t started, start it within 24 mins or the main will be late\./);
  assert.match(nextHTML(plan, at('10:50')), /start it within 20 mins or the main will be late\./);
  assert.match(nextHTML(plan, at(670)), /start it now or the main will be late\./);
  assert.match(nextHTML(plan, at(671)), /the main will be 1 min late\./);
});

test('an oven or hob step keeps the line after its own end too, with time to spare', () => {
  const { plan, at, block } = realDay();
  for (const i of [...plan.items]) if (i.name !== 'Stuffing balls') plan.items.splice(plan.items.indexOf(i), 1);
  const roast = block(at('09:00'), 'Stuffing balls', null, 'oven');
  // Held for hours: an hour more than it needs.
  itemOf(plan, 'Stuffing balls').parts[0].readyEarlyMins += 60;
  const due = roast.start - 60, line = (m) => nextStrip(plan, at(m)).line;
  for (const m of [due + 1, due + 16, roast.end - 60, roast.end - 59]) assert.equal(line(m)?.id, roast.step.id, hm(m));
  assert.ok(line(roast.end - 59).stake.spare > 0);
  tick(plan, at(roast.end), roast.step.id, { yes: true });
  assert.equal(line(roast.end)?.stake, undefined);
});

test('the time to spare is right to the minute, and the step shown has the least of it, or is the most late', () => {
  const { plan, at, block } = realDay(), spares = new Set();
  const lateBy = (now, course, progress = plan.progress) => Math.max(0, ...timing({ ...plan, progress }, now).late.filter((l) => l.course === course).map((l) => l.ready - l.serve));
  // By trying each minute: how late its course would be or, below nought, how many minutes it could still wait.
  const rank = (b, now) => {
    const course = plan.courses.find((c) => c.id === b.unit.item.courseId);
    const not = (m) => lateBy(m, course, { ...plan.progress, [b.step.id]: { state: 'notStarted', saidAt: m } });
    if (not(now) > 0) return not(now);
    let wait = 0;
    while (not(now + wait + 1) === 0) wait++;
    return -wait;
  };
  const answer = (now, ...what) => tick(plan, at(now), block(at(now), ...what).step.id, { yes: true });
  for (const [now, ...answered] of [['10:27'], ['12:30', 'Turkey', null, 'oven'], ['12:50', 'Stuffing balls', null, 'oven'], ['13:18', 'Bread sauce', null, 'hob'], ['13:40', 'Roast potatoes', null, 'oven'], ['14:10']]) {
    if (answered.length) answer(now, ...answered);
    const P = at(now), x = atStake(plan, P);
    const hot = P.blocks.filter((b) => b.unconfirmed && !b.unfinished && b.dur && ['oven', 'hob'].includes(b.step.kind));
    const last = hot.filter((b) => b === hot.filter((c) => c.unit === b.unit).at(-1));
    if (!last.length) continue;
    const best = Math.max(...last.map((b) => rank(b, P.now)));
    if (!last.includes(x.step)) { assert.ok(x.mins >= best, now); continue; }
    assert.equal(x.mins ?? -x.spare, best, `${now}: ${x.step.key}`);
    assert.equal(rank(x.step, P.now), best, `${now}: ${x.step.key}`);
    if (x.spare != null) spares.add(x.spare);
  }
  assert.ok(spares.size >= 2, `expected some with time to spare, got ${[...spares]}`);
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

test('prep holds the line only while it\'s assumed under way, and never from before a later oven or hob step', () => {
  const { at, plan } = realDay();
  for (let m = 600; m < 870; m += 5) {
    const P = at(m), x = atStake(plan, P);
    if (!x) continue;
    const { step } = x, hot = P.blocks.filter((b) => b.unit === step.unit && b.unconfirmed && ['oven', 'hob'].includes(b.step.kind));
    if (['oven', 'hob'].includes(step.step.kind)) assert.equal(step, hot.at(-1), `${hm(m)}: ${step.key}`);
    else assert.equal(step.state, 'started', `${hm(m)}: ${step.key}`);
  }
});

test('when the course is already late, it asks about how much later, and prep that adds nothing is left alone', () => {
  const { plan, at, block } = realDay();
  // The turkey hasn't started at all, so the main is hours late whatever happened to the potatoes.
  untick(plan, at('13:20'), block(at('13:20'), 'Turkey', null, 'oven').step.id, 'notStarted');
  const x = atStake(plan, at('13:20'));
  assert.ok(['oven', 'hob'].includes(x.step.step.kind), x.step.key);
  assert.ok(x.spare > 60 && x.late > 60, JSON.stringify([x.spare, x.late]));
  assert.match(nextHTML(plan, at('13:20')), /start it within [^<]* or the main will be even later\./);
});

test('nothing is asked in a rehearsal, or on another day', () => {
  const { plan, at, doc } = realDay();
  plan.rehearsalTime = 800;
  assert.equal(atStake(plan, at('13:20')), null);
  assert.equal(nextStrip(plan, at('13:20')).line, undefined);
  plan.rehearsalTime = null;
  assert.equal(atStake(plan, compute(doc, plan, { today: '2026-12-14', minutes: 800 })), null);
});
