// A part needed for a step follows that step when an early window moves it sooner to fit the cooks there are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { atStake } from '../../js/model/stake.js';
import { byHand } from '../../js/model/moving.js';
import { load, serialize } from '../../js/model/store.js';
import { hm, toMin } from '../../js/model/time.js';
import { stakeText } from '../../js/views/plan.js';
import { meal, planSnapshot, OFF_DAY } from '../helpers.js';

const part = (id, name, steps, more = {}) => ({ id, name, holdMins: 0, readyEarlyMins: 0, heightCm: null, whereToFind: '', madeAheadAs: '', steps, ...more });
const step = (kind) => (id, mins, more = {}) => ({ id, kind, label: id, mins, earliestFrom: null, reminders: [], ...more });
const hand = step('handsOn'), rest = step('rest');

// One cook, and the main at 14:30. Trifle: "Assembled", put together by hand for 20 minutes, from 12:00 at the
// soonest; and "Custard", which chills for 30 minutes and is needed for the assembling. Greens: shredded by hand for
// 20 minutes, so the assembling can't be at 14:10 as well. foods: more of them, as meal() takes them.
function trifleDay(foods = []) {
  const { doc, plan } = meal([
    ['Trifle', '14:30', [['Assemble', 'handsOn', 20, { earliestFrom: '12:00' }]]],
    ['Greens', '14:30', [['Shred', 'handsOn', 20]]],
    ...foods,
  ]);
  const trifle = plan.items[0], greens = plan.items[1], custard = part('custard', 'Custard', [rest('Chill', 30)], { neededFor: { stepId: 'Assemble' } });
  trifle.parts[0].name = 'Assembled';
  trifle.parts.push(custard);
  const clock = (time) => ({ today: plan.date, minutes: toMin(time) });
  const at = (time) => compute(doc, plan, time == null ? OFF_DAY : clock(time));
  return { doc, plan, trifle, greens, assembled: trifle.parts[0], custard, at, clock };
}
// "Chill 13:20–13:50": where each of these steps is, as things stand.
const times = (P, ...ids) => ids.map((id) => { const b = P.blocks.find((x) => x.step.id === id); return `${id} ${hm(b.start)}–${hm(b.end)}`; });
const said = (P) => P.issues.map((i) => i.msg);
const unitOf = (P, id) => P.units.find((u) => u.id === id);

test('the custard follows the assembling it is needed for, and nothing is wrong with the plan', () => {
  const { plan, at } = trifleDay(), P = at(null);
  assert.deepEqual(times(P, 'Shred', 'Assemble', 'Chill'), ['Shred 14:10–14:30', 'Assemble 13:50–14:10', 'Chill 13:20–13:50']);
  assert.deepEqual(P.issues, []);
  // With two cooks nothing moves, and the custard is where it always was.
  plan.cooks = 2;
  assert.deepEqual(times(at(null), 'Shred', 'Assemble', 'Chill'), ['Shred 14:10–14:30', 'Assemble 14:10–14:30', 'Chill 13:40–14:10']);
  assert.deepEqual(at(null).issues, []);
});

test('its unit says when it is needed, ready and started, as the steps now are, with "ready early" counted from there', () => {
  const { custard, at } = trifleDay();
  const fields = (P) => { const u = unitOf(P, 'custard'); return [u.needed, u.ready, u.start, u.projectedNeeded, u.projectedReady, u.served].map(hm); };
  assert.deepEqual(fields(at(null)), ['13:50', '13:50', '13:20', '13:50', '13:50', '14:30']);
  Object.assign(custard, { readyEarlyMins: 10, holdMins: 10 });
  const P = at(null);
  assert.deepEqual(fields(P), ['13:50', '13:40', '13:10', '13:50', '13:40', '14:30']);
  assert.deepEqual([times(P, 'Chill'), said(P)], [['Chill 13:10–13:40'], []]);
  // The step is fitted there: that is its latest start, and where its row is due.
  const chill = P.blocks.find((b) => b.step.id === 'Chill');
  assert.deepEqual([chill.latest, chill.due, chill.dur], [toMin('13:10'), toMin('13:10'), 30]);
});

test('needed for one of the step\'s reminders, the part follows as far as the step does', () => {
  const { assembled, custard, at } = trifleDay();
  assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Chill'), ['Assemble 13:50–14:10', 'Chill 13:30–14:00']);
  assert.deepEqual([hm(unitOf(P, 'custard').needed), said(P)], ['14:00', []]);
});

test('a part needed for a part that moved moves with it, whatever order they are listed in', () => {
  const { trifle, at } = trifleDay();
  // The vanilla steeps for the custard, and the sugar is weighed for the vanilla: the last link is listed first.
  trifle.parts.unshift(part('sugar', 'Sugar', [rest('Weigh', 5)], { neededFor: { stepId: 'Steep' } }));
  trifle.parts.push(part('vanilla', 'Vanilla', [rest('Steep', 15)], { neededFor: { stepId: 'Chill' } }));
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Chill', 'Steep', 'Weigh'), ['Assemble 13:50–14:10', 'Chill 13:20–13:50', 'Steep 13:05–13:20', 'Weigh 13:00–13:05']);
  assert.deepEqual(['custard', 'vanilla', 'sugar'].map((id) => hm(unitOf(P, id).needed)), ['13:50', '13:20', '13:05']);
  assert.deepEqual(said(P), []);
  assert.deepEqual(P.blocks.map((b) => b.step.id), ['Weigh', 'Assemble', 'Chill', 'Steep', 'Shred'], 'the blocks keep the menu\'s order');
});

test('a part needed for an earlier step, pushed along by the one that moved, follows that step', () => {
  const { assembled, custard, at } = trifleDay();
  // The sponge soaks for 10 minutes before the assembling, and it is the soaking that the custard is needed for.
  assembled.steps.unshift(rest('Soak', 10));
  custard.neededFor = { stepId: 'Soak' };
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Soak', 'Chill'), ['Assemble 13:50–14:10', 'Soak 13:40–13:50', 'Chill 13:10–13:40']);
  assert.deepEqual([hm(unitOf(P, 'custard').needed), said(P)], ['13:40', []]);
  // A step with room before the one that moves isn't pushed, and neither is the part needed for it.
  assembled.readyEarlyMins = 0;
  assembled.steps[1].earliestFrom = '14:05';
  const near = at(null);
  assert.deepEqual(times(near, 'Assemble', 'Soak', 'Chill'), ['Assemble 14:10–14:30', 'Soak 14:00–14:10', 'Chill 13:30–14:00']);
});

test('a by-hand step of a part that follows is counted where it ends up, not where it was', () => {
  const { greens, custard, at } = trifleDay();
  // The greens are washed by hand from 13:50, and the custard is whisked by hand for 10 minutes before it chills:
  // at 13:30, where the assembling fits once the whisking has gone with it.
  greens.parts[0].steps.unshift(hand('Wash', 20));
  custard.steps.unshift(hand('Whisk', 10));
  const P = at(null);
  assert.deepEqual(times(P, 'Wash', 'Shred', 'Assemble', 'Chill', 'Whisk'), ['Wash 13:50–14:10', 'Shred 14:10–14:30', 'Assemble 13:30–13:50', 'Chill 13:00–13:30', 'Whisk 12:50–13:00']);
  assert.deepEqual(said(P), []);
});

// The same, with bread sliced by hand from 12:50 to 13:00: where the whisking would land.
function breadDay() {
  const day = trifleDay([['Bread', '14:30', [['Slice', 'handsOn', 10]]]]);
  day.greens.parts[0].steps.unshift(hand('Wash', 20));
  day.custard.steps.unshift(hand('Whisk', 10));
  Object.assign(day.plan.items[2].parts[0], { readyEarlyMins: 90, holdMins: 90 });
  return day;
}

test('the step moves on to a start that leaves a cook for the by-hand steps that follow it', () => {
  const P = breadDay().at(null);
  assert.deepEqual(times(P, 'Slice', 'Assemble', 'Chill', 'Whisk'), ['Slice 12:50–13:00', 'Assemble 13:20–13:40', 'Chill 12:50–13:20', 'Whisk 12:40–12:50']);
  assert.deepEqual(said(P), []);
});

test('with no such start it takes the first that suits itself, and the clash it leaves is something to check', () => {
  const { plan, assembled, at } = breadDay();
  assembled.steps[0].earliestFrom = '13:25';
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Chill', 'Whisk'), ['Assemble 13:30–13:50', 'Chill 13:00–13:30', 'Whisk 12:50–13:00']);
  assert.deepEqual(P.issues.map((i) => [i.lvl, i.msg, i.ids]), [['warn', 'More hands-on jobs at 12:50 than the 1 cook can do: Custard, Bread', ['custard/Whisk', 'part-Bread/Slice']]]);
  // With a second cook nothing clashes and nothing is said.
  plan.cooks = 2;
  assert.deepEqual(said(at(null)), []);
});

test('a by-hand step that is in the way wherever the step goes moves with it, and their clash is something to check', () => {
  const { assembled, custard, at } = trifleDay();
  // The custard is poured by hand in the 5 minutes before the "Layer" reminder, 10 minutes into the assembling: one
  // cook can't do both, at 14:10 or anywhere else. The assembling still gets out of the shredding's way.
  assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  custard.steps.push(hand('Pour', 5));
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Chill', 'Pour'), ['Assemble 13:50–14:10', 'Chill 13:25–13:55', 'Pour 13:55–14:00']);
  assert.deepEqual(P.issues.map((i) => [i.msg, i.ids]), [['More hands-on jobs at 13:55 than the 1 cook can do: Assembled, Custard', ['part-Trifle/Assemble', 'custard/Pour']]]);
  // With nowhere clear of the shredding in its window either, it stays where it was, and says so.
  assembled.steps[0].earliestFrom = '14:05';
  const stuck = at(null);
  assert.deepEqual(times(stuck, 'Assemble', 'Chill', 'Pour'), ['Assemble 14:10–14:30', 'Chill 13:45–14:15', 'Pour 14:15–14:20']);
  assert.deepEqual(said(stuck), ['More hands-on jobs at 14:15 than the 1 cook can do: Custard, Greens', 'Not enough pairs of hands for Assembled: assemble between 14:05 and 14:10']);
  // A second cook does the pouring, and nothing is left to check.
  assembled.steps[0].earliestFrom = '12:00';
  stuck.plan.cooks = 3;
  assert.deepEqual(said(at(null)), []);
});

test('a by-hand step with a window of its own, in a part that follows, is fitted after the step that moves its part', () => {
  const { assembled, custard, at } = trifleDay();
  // Pouring can be done from 13:00. On its own it would be fitted first, at 14:05, and then have to follow.
  assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  custard.steps.push(hand('Pour', 5, { earliestFrom: '13:00' }));
  const P = at(null), pour = P.blocks.find((b) => b.step.id === 'Pour');
  assert.deepEqual(times(P, 'Assemble', 'Chill', 'Pour'), ['Assemble 13:50–14:10', 'Chill 13:15–13:45', 'Pour 13:45–13:50']);
  assert.deepEqual([hm(unitOf(P, 'custard').needed), hm(unitOf(P, 'custard').ready), hm(pour.from), !!pour.critical, said(P)], ['14:00', '14:00', '13:00', false, []]);
  // Poured from 13:50 at the soonest, it can't follow to 13:45 from where it was first fitted: that is before its
  // window. Fitted afresh from its new latest start, 13:55, it has no cook, and the plan says so.
  custard.steps[1].earliestFrom = '13:50';
  const late = at(null);
  assert.deepEqual(times(late, 'Assemble', 'Chill', 'Pour'), ['Assemble 13:50–14:10', 'Chill 13:25–13:55', 'Pour 13:55–14:00']);
  assert.deepEqual(said(late), ['Not enough pairs of hands for Custard: pour between 13:50 and 13:55']);
  // Needed for the assembling's start instead, and poured from 14:00: once the custard has followed, its latest
  // start is before that, so the window means nothing and the pouring is fixed there.
  custard.neededFor = { stepId: 'Assemble' };
  custard.steps[1].earliestFrom = '14:00';
  const shut = at(null), fixed = shut.blocks.find((b) => b.step.id === 'Pour');
  assert.deepEqual(times(shut, 'Assemble', 'Chill', 'Pour'), ['Assemble 13:50–14:10', 'Chill 13:15–13:45', 'Pour 13:45–13:50']);
  assert.deepEqual([fixed.from, said(shut)], [null, []]);
});

test('a plan is worked out the same every time, and after it is saved and loaded', () => {
  for (const day of [trifleDay(), breadDay()]) {
    const first = planSnapshot(day.doc, day.plan);
    for (let n = 0; n < 3; n++) assert.deepEqual(planSnapshot(day.doc, day.plan), first);
    const again = load(serialize(day.doc));
    assert.deepEqual(planSnapshot(again, again.plans[0]), first);
  }
});

test('on the day and in a rehearsal, a step that has begun stays where it is', () => {
  for (const rehearsing of [false, true]) {
    const { doc, plan, at, clock } = trifleDay(), ticks = rehearsing ? plan.rehearsalProgress : plan.progress;
    const now = (time) => { if (rehearsing) plan.rehearsalTime = toMin(time); return at(rehearsing ? null : time); };
    assert.deepEqual([times(now('13:10'), 'Chill'), said(now('13:10'))], [['Chill 13:20–13:50'], []], 'not yet due');
    // Begun late, at 13:35: it keeps its own times, and won't be ready for the assembling at 13:50.
    ticks.Chill = { state: 'started', startedAt: toMin('13:35'), doneAt: null };
    const P = now('13:40');
    assert.deepEqual(times(P, 'Chill', 'Assemble'), ['Chill 13:35–14:05', 'Assemble 13:50–14:10']);
    assert.deepEqual(said(P), ['Custard (for Trifle) won’t be ready until 14:05. It’s needed at 13:50 for assembled: assemble.']);
    // A second cook puts the assembling back at 14:10. The chilling doesn't go back with it.
    byHand(doc, plan, rehearsing ? OFF_DAY : clock('13:40'), () => { plan.cooks = 2; });
    const two = now('13:40');
    assert.deepEqual(times(two, 'Chill', 'Assemble'), ['Chill 13:35–14:05', 'Assemble 14:10–14:30']);
    assert.deepEqual(said(two), []);
  }
});

test('a step that hasn\'t begun is late only once its new time has passed and someone says it is still to do', () => {
  const { plan, at } = trifleDay();
  const chill = (P) => { const b = P.blocks.find((x) => x.step.id === 'Chill'); return [b.state, b.late, b.unconfirmed, hm(b.due)]; };
  assert.deepEqual([chill(at('13:20')), said(at('13:20'))], [['notStarted', false, false, '13:20'], []], 'the minute it falls due');
  assert.deepEqual([chill(at('13:30')), said(at('13:30'))], [['started', false, true, '13:20'], []], 'taken as begun at 13:20, and not late');
  // Said to be still to do before it was due: that isn't late either.
  plan.progress.Chill = { state: 'notStarted', saidAt: toMin('13:15') };
  assert.deepEqual(chill(at('13:18')), ['notStarted', false, false, '13:20']);
  plan.progress.Chill = { state: 'notStarted', saidAt: toMin('13:30') };
  assert.deepEqual(chill(at('13:30')), ['notStarted', true, false, '13:20']);
  assert.deepEqual(said(at('13:30')), ['Custard (for Trifle) won’t be ready until 14:00. It’s needed at 13:50 for assembled: assemble.', 'Custard: chill should have started at 13:20']);
});

test('what is at stake for a part that followed counts to the moment it moved to', () => {
  // The custard is warmed on the hob for 30 minutes instead: due at 13:20 for 13:50.
  const { plan, custard, at } = trifleDay();
  custard.steps = [{ id: 'Warm', kind: 'hob', label: 'Warm', mins: 30, earliestFrom: null, reminders: [], hobZoneId: 'auto', kitId: null }];
  const stake = (time) => { const s = atStake(plan, at(time)); return s && [s.step.step.id, stakeText(s)]; };
  assert.equal(stake('13:20'), null, 'still to do, the minute it is due');
  assert.deepEqual(stake('13:25'), ['Warm', 'If it hasn’t started, it will be 5 mins late for the assembled.']);
});
