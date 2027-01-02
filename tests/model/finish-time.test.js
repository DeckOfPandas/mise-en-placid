// A finish time on an oven step that's going: the minute the cook expects it to end. It moves the step's own end,
// what leaves the oven with it, and the rest straight after it, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { setStop, finishOf, stepFinish, setFinish, useRealTime, dueTimes } from '../../js/model/progress.js';
import { solve, pickOf } from '../../js/model/planner.js';
import { snapshot, restore } from '../../js/model/undo.js';
import { byHand } from '../../js/model/moving.js';
import { moveCourses } from '../../js/model/schedule.js';
import { load, serialize } from '../../js/model/store.js';
import { isWhole } from '../../js/model/damage.js';
import { hm, toMin as T } from '../../js/model/time.js';
import { readFileSync } from 'node:fs';
import { roastDay } from '../helpers.js';

const span = (b) => `${hm(b.start)}–${hm(b.end)} ${b.state}${b.implicit ? '?' : ''}`;
const places = (P, but = []) => Object.fromEntries(P.blocks.filter((b) => P.place.get(b.step.id) && !but.includes(b.step.id)).map((b) => [b.step.id, pickOf(P.place.get(b.step.id))]));
const times = (P, but) => P.blocks.filter((b) => !but.includes(b.step.id)).map((b) => `${b.step.id} ${hm(b.start)}–${hm(b.end)}`);
const rows = (P, type) => P.extras.filter((x) => x.type === type).map((x) => `${x.id} ${hm(x.at)}`);

test('the plan: turkey out at 13:30, a 45-minute rest, carving at 14:15, the main at 14:30, potatoes in at 13:20', () => {
  const d = roastDay(), P = d.at('09:00');
  assert.deepEqual(times(P, []), ['Carve 14:15–14:30', 'Roast 10:30–13:30', 'Rest 13:30–14:15', 'Roast in hot fat 13:20–14:30']);
  assert.equal(finishOf(P, 'Roast'), null, 'a step that is still to do has no finish time');
});

test('before anyone sets it, the finish time is the step’s own end, as planned', () => {
  const d = roastDay();
  d.going();
  assert.deepEqual(finishOf(d.at('12:30'), 'Roast'), { at: T('13:30'), set: false, planned: T('13:30'), started: T('10:30'), early: 0, least: T('12:30') });
});

test('a finish time moves the step’s end, its "out" moment and the rest’s start, and no other step’s time', () => {
  const d = roastDay(), plain = roastDay();
  d.going(); plain.going();
  d.finishAt('12:30', '13:05');
  const P = d.at('12:30'), was = plain.at('12:30');
  assert.equal(span(d.of(P, 'Roast')), '10:30–13:05 started');
  assert.equal(span(d.of(P, 'Rest')), '13:05–14:15 notStarted', 'the rest starts then, and ends when it was going to');
  assert.equal(d.of(P, 'Rest').dur, 70);
  assert.deepEqual(times(P, ['Roast', 'Rest']), times(was, ['Roast', 'Rest']));
  assert.deepEqual(finishOf(P, 'Roast'), { at: T('13:05'), set: true, planned: T('13:30'), started: T('10:30'), early: 25, least: T('12:30') });
  // Its oven's rows, and its tin to wash, go by the finish time; the other oven's stay.
  const oven = P.place.get('Roast').oven.id, other = P.place.get('Roast in hot fat').oven.id;
  assert.notEqual(oven, other);
  assert.deepEqual(rows(P, 'off').filter((r) => r.includes(`:${oven}:`)), [`off:${oven}:Roast 13:05`]);
  assert.deepEqual(rows(was, 'off').filter((r) => r.includes(`:${oven}:`)), [`off:${oven}:Roast 13:30`]);
  assert.deepEqual(rows(P, 'off').filter((r) => r.includes(`:${other}:`)), rows(was, 'off').filter((r) => r.includes(`:${other}:`)));
  assert.deepEqual(P.extras.filter((x) => !x.id.endsWith(':Roast')).map((x) => `${x.id} ${x.at}`), was.extras.filter((x) => !x.id.endsWith(':Roast')).map((x) => `${x.id} ${x.at}`), 'every other row is where it was');
  assert.equal(hm(dueTimes(P).get('Rest')), '13:05', 'the rest’s row is at its new time');
});

test('the rest never lasts less than its own minutes, and a later time moves what follows as a step that runs over does', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:45');
  const P = d.at('12:30');
  assert.equal(span(d.of(P, 'Roast')), '10:30–13:45 started');
  assert.equal(span(d.of(P, 'Rest')), '13:45–14:30 notStarted');
  assert.equal(span(d.of(P, 'Carve')), '14:30–14:45 notStarted');
  assert.equal(finishOf(P, 'Roast').early, -15);
});

test('a finish time later than the food can absorb raises the usual late food', () => {
  const d = roastDay();
  d.going();
  assert.deepEqual(d.at('12:30').late, []);
  d.finishAt('12:30', '13:45');
  const P = d.at('12:30');
  assert.deepEqual(P.late.map((x) => `${x.item.name} ${hm(x.ready)} for ${hm(x.serve)}`), ['Turkey 14:45 for 14:30']);
  assert.deepEqual(P.issues.filter((i) => i.late).map((i) => i.msg), ['Turkey won’t be ready until 14:45. It’s needed at 14:30.']);
});

test('no other step changes oven, shelf or kit when a finish time is earlier than planned', () => {
  // The sausages want a shelf that crisps, and only the main oven has one. At 200°C they can't share it with the
  // turkey at 160°C, so they are in the small oven: 12:45 to 13:15, and the turkey was to be in until 13:30.
  const d = roastDay({ crisp: true });
  d.going();
  const was = d.at('12:00');
  assert.equal(was.place.get('Sausages').oven.id, 'small');
  d.finishAt('12:00', '12:40');
  const P = d.at('12:00');
  assert.equal(span(d.of(P, 'Roast')), '10:30–12:40 started');
  assert.deepEqual(places(P), places(was));
  // Placing the steps as they now stand would move them: that is what the finish time must not do.
  const afresh = solve(P.kitchen, P.kit, P.blocks).place;
  assert.equal(afresh.get('Sausages').oven.id, 'main');
  // It holds at every time the buttons can reach, and once the time has come.
  for (const at of ['12:05', '12:30', '13:00', '13:25']) {
    setFinish(d.plan, d.at('12:00'), 'Roast', T(at));
    assert.deepEqual(places(d.at('12:00')), places(was), `finishing at ${at}`);
  }
  setFinish(d.plan, d.at('12:00'), 'Roast', T('12:40'));
  assert.equal(span(d.of(d.at('12:41'), 'Roast')), '10:30–12:40 done?');
  assert.deepEqual(places(d.at('12:41')), places(was), 'once the time has come and nobody has said it is out');
});

test('a later finish time places exactly as a step that runs over does', () => {
  // The sausages go in the main oven after the turkey, at 13:35. A turkey still in at 13:50 sends them to the small one.
  const over = roastDay({ crisp: true, sausagesAt: '13:35' }), d = roastDay({ crisp: true, sausagesAt: '13:35' });
  for (const x of [over, d]) { x.plan.rehearsalTime = T('10:30'); x.going(); }
  assert.equal(d.at('13:00').place.get('Sausages').oven.id, 'main');
  // Running over: in a rehearsal a step that's going is still going at 13:50.
  const ran = over.at('13:50');
  assert.equal(span(over.of(ran, 'Roast')), '10:30–13:50 started');
  // The same end, set as a finish time at the same minute.
  setFinish(d.plan, d.at('13:50'), 'Roast', T('13:50'));
  const P = d.at('13:50');
  assert.equal(d.plan.rehearsalProgress.Roast.endsAt, T('13:50'));
  assert.deepEqual(places(P), places(ran));
  assert.deepEqual(times(P, []), times(ran, []));
  // Set ahead of time, the steps are placed as they then stand: the sausages move, as they would for any longer step.
  const early = roastDay({ crisp: true, sausagesAt: '13:35' });
  early.going();
  early.finishAt('12:30', '13:50');
  const Q = early.at('12:30');
  assert.equal(Q.place.get('Sausages').oven.id, 'small');
  assert.deepEqual(places(Q), Object.fromEntries([...solve(Q.kitchen, Q.kit, Q.blocks).place].map(([id, p]) => [id, pickOf(p)])));
});

test('its tin’s washing-up row goes by the finish time', () => {
  const d = roastDay({ pudding: true }), wash = (P) => P.extras.filter((x) => x.type === 'wash').map((x) => `${x.id} ${hm(x.at)}`);
  d.going();
  assert.deepEqual(wash(d.at('12:30')), ['wash:tin1:Roast 13:30']);
  d.finishAt('12:30', '13:05');
  assert.deepEqual(wash(d.at('12:30')), ['wash:tin1:Roast 13:05']);
});

test('it moves in 5s, and never goes earlier than now', () => {
  const d = roastDay();
  d.going();
  assert.equal(stepFinish(d.plan, d.at('12:58'), 'Roast', -1), true);
  assert.equal(d.plan.progress.Roast.endsAt, T('13:25'));
  for (let i = 0; i < 5; i++) stepFinish(d.plan, d.at('12:58'), 'Roast', -1);
  assert.equal(d.plan.progress.Roast.endsAt, T('13:00'), '13:25, 13:20, 13:15, 13:10, 13:05, 13:00');
  assert.equal(stepFinish(d.plan, d.at('12:58'), 'Roast', -1), false, '12:55 would be before now');
  assert.equal(d.plan.progress.Roast.endsAt, T('13:00'));
  assert.equal(finishOf(d.at('12:58'), 'Roast').least, T('12:58'));
  assert.equal(setFinish(d.plan, d.at('12:58'), 'Roast', T('12:50')), false, 'nor can it be set there');
  assert.equal(setFinish(d.plan, d.at('12:58'), 'Roast', T('12:58')), true, 'now itself is allowed');
  assert.equal(stepFinish(d.plan, d.at('12:58'), 'Roast', 1), true);
  assert.equal(d.plan.progress.Roast.endsAt, T('13:03'));
});

test('set back to the step’s own end, it is no finish time at all', () => {
  const d = roastDay();
  d.going();
  stepFinish(d.plan, d.at('12:30'), 'Roast', -1);
  assert.equal(finishOf(d.at('12:30'), 'Roast').set, true);
  stepFinish(d.plan, d.at('12:30'), 'Roast', 1);
  assert.equal(finishOf(d.at('12:30'), 'Roast').set, false);
  assert.equal('endsAt' in d.plan.progress.Roast, false);
});

test('only an oven step that is going has one', () => {
  const d = roastDay();
  assert.equal(setFinish(d.plan, d.at('10:00'), 'Roast', T('13:05')), false, 'to do');
  d.going();
  assert.equal(setFinish(d.plan, d.at('12:30'), 'Rest', T('13:05')), false, 'a rest');
  assert.equal(setFinish(d.plan, d.at('12:30'), 'Nothing', T('13:05')), false);
  setStop(d.plan, d.at('13:00'), 'Roast', 'done');
  assert.equal(finishOf(d.at('13:05'), 'Roast'), null, 'finished');
  assert.equal(setFinish(d.plan, d.at('13:05'), 'Roast', T('13:20')), false);
  assert.deepEqual(d.plan.progress.Roast, { state: 'done', startedAt: T('10:30'), doneAt: T('13:00') });
});

test('setting it on a step that is not confirmed confirms it as going, from when it was assumed to start', () => {
  const d = roastDay();
  assert.equal(span(d.of(d.at('12:30'), 'Roast')), '10:30–13:30 started?');
  assert.equal(stepFinish(d.plan, d.at('12:30'), 'Roast', -1), true);
  assert.deepEqual(d.plan.progress.Roast, { state: 'started', startedAt: T('10:30'), doneAt: null, endsAt: T('13:25') });
  assert.equal(span(d.of(d.at('12:30'), 'Roast')), '10:30–13:25 started');
});

test('Finished ends it: what happened takes over', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  setStop(d.plan, d.at('12:58'), 'Roast', 'done');
  assert.deepEqual(d.plan.progress.Roast, { state: 'done', startedAt: T('10:30'), doneAt: T('12:58') });
  assert.equal(span(d.of(d.at('12:59'), 'Rest')), '12:58–14:15 started?');
});

test('Not started clears it, and Undo of either puts it back', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  // Undo puts the plan back as it was before the tap: what cook mode keeps for its Undo line.
  let was = snapshot(d.plan);
  setStop(d.plan, d.at('12:40'), 'Roast', 'notStarted');
  assert.equal(d.plan.progress.Roast?.endsAt, undefined);
  assert.equal(finishOf(d.at('12:40'), 'Roast'), null);
  restore(d.plan, was);
  assert.equal(finishOf(d.at('12:40'), 'Roast').at, T('13:05'));
  was = snapshot(d.plan);
  setStop(d.plan, d.at('12:50'), 'Roast', 'done');
  assert.equal(d.plan.progress.Roast.endsAt, undefined);
  restore(d.plan, was);
  assert.deepEqual(d.plan.progress.Roast, { state: 'started', startedAt: T('10:30'), doneAt: null, endsAt: T('13:05') });
  // Going again after Finished starts from the plan's time: the estimate went with the finish.
  setStop(d.plan, d.at('12:50'), 'Roast', 'done');
  setStop(d.plan, d.at('12:51'), 'Roast', 'started');
  assert.equal(finishOf(d.at('12:51'), 'Roast').set, false);
});

test('a rehearsal keeps its own, and going back to real time clears it', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  d.plan.rehearsalTime = T('10:30');
  assert.equal(span(d.of(d.at('10:30'), 'Roast')), '10:30–13:30 started?', 'the day’s finish time is not the rehearsal’s');
  setStop(d.plan, d.at('10:30'), 'Roast', 'started');
  d.plan.rehearsalTime = T('12:00');
  stepFinish(d.plan, d.at('12:00'), 'Roast', 1);
  assert.equal(d.plan.rehearsalProgress.Roast.endsAt, T('13:35'));
  assert.equal(d.plan.progress.Roast.endsAt, T('13:05'));
  assert.equal(span(d.of(d.at('12:00'), 'Roast')), '10:30–13:35 started');
  // In a rehearsal the rest moves up just the same.
  stepFinish(d.plan, d.at('12:00'), 'Roast', -1);
  for (let i = 0; i < 4; i++) stepFinish(d.plan, d.at('12:00'), 'Roast', -1);
  assert.equal(span(d.of(d.at('12:00'), 'Rest')), '13:10–14:15 notStarted');
  useRealTime(d.plan);
  assert.deepEqual(d.plan.rehearsalProgress, {});
  assert.equal(finishOf(d.at('12:30'), 'Roast').at, T('13:05'));
});

test('once its time comes and nobody has said so, the step is taken as out then, and its rest as begun', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  assert.equal(span(d.of(d.at('13:05'), 'Roast')), '10:30–13:05 started');
  const P = d.at('13:06');
  assert.equal(span(d.of(P, 'Roast')), '10:30–13:05 done?');
  assert.equal(span(d.of(P, 'Rest')), '13:05–14:15 started?');
  // Saying it is finished, as assumed, changes no time.
  setStop(d.plan, P, 'Roast', 'done');
  assert.equal(span(d.of(d.at('13:07'), 'Roast')), '10:30–13:05 done');
  assert.equal(span(d.of(d.at('13:07'), 'Rest')), '13:05–14:15 started?');
});

test('when the plan moves, by hand or by a fix, a step with a finish time keeps it', () => {
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  byHand(d.doc, d.plan, d.clock('12:35'), () => moveCourses(d.plan, { 'c14:30': '14:50' }));
  const P = d.at('12:35');
  assert.equal(span(d.of(P, 'Roast')), '10:30–13:05 started');
  assert.equal(finishOf(P, 'Roast').planned, T('13:30'), 'and it is still compared with the time it was planned for');
  assert.equal(span(d.of(P, 'Rest')), '13:05–14:15 notStarted', 'a rest brought forward is not lengthened by a later meal');
  assert.equal(span(d.of(P, 'Carve')), '14:35–14:50 notStarted');
});

test('an old saved plan loads unchanged, and a plan with a finish time saves and loads', () => {
  const old = readFileSync(new URL('../fixtures/saved-by-schema-6.json', import.meta.url), 'utf8'), doc = load(old);
  const ticks = doc.plans.flatMap((p) => [...Object.values(p.progress), ...Object.values(p.rehearsalProgress)]);
  assert.ok(ticks.length > 5, 'the fixture has ticks');
  assert.equal(ticks.some((x) => 'endsAt' in x || 'asked' in x), false);
  assert.deepEqual(doc.plans.map((p) => [p.progress, p.rehearsalProgress]), JSON.parse(old).plans.map((p) => [p.progress, p.rehearsalProgress]));
  for (const plan of doc.plans) {
    const P = compute(doc, plan, { today: plan.date, minutes: T('12:30') });
    assert.equal(P.blocks.some((b) => b.endsAt != null || b.placeEnd != null), false);
  }
  const d = roastDay();
  d.going();
  d.finishAt('12:30', '13:05');
  const again = load(serialize(d.doc));
  assert.ok(isWhole(again));
  assert.deepEqual(again.plans[0].progress.Roast, { state: 'started', startedAt: T('10:30'), doneAt: null, endsAt: T('13:05') });
  const P = compute(again, again.plans[0], d.clock('12:30'));
  applyPicks(again.plans[0], P.picks);
  assert.equal(span(P.blocks.find((b) => b.step.id === 'Roast')), '10:30–13:05 started');
  // A finish time that isn't a number counts for nothing, and the plan is still whole.
  again.plans[0].progress.Roast.endsAt = 'soon';
  assert.ok(isWhole(again));
  assert.equal(span(compute(again, again.plans[0], d.clock('12:30')).blocks.find((b) => b.step.id === 'Roast')), '10:30–13:30 started');
});
