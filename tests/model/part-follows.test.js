// A part needed for a step follows that step when an early window moves it sooner to fit the cooks there are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { atStake } from '../../js/model/stake.js';
import { byHand } from '../../js/model/moving.js';
import { setStop } from '../../js/model/progress.js';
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

test('fitted again from the start, a part that had already followed follows once, not twice', () => {
  // Toast is buttered by hand for 5 minutes, from 12:00 at the soonest, and its crumbs dry for 10 minutes for that.
  // The buttering is fitted first, at 14:05, and the crumbs follow. Then the pouring is fitted, then the assembling,
  // which the pouring has to follow: so everything is fitted again, with the pouring after the assembling.
  const { plan, assembled, custard, at } = trifleDay([['Toast', '14:30', [['Butter', 'handsOn', 5, { earliestFrom: '12:00' }]]]]);
  plan.items[2].parts.push(part('crumbs', 'Crumbs', [rest('Dry', 10)], { neededFor: { stepId: 'Butter' } }));
  assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  custard.steps.push(hand('Pour', 5, { earliestFrom: '13:00' }));
  const P = at(null), crumbs = unitOf(P, 'crumbs');
  assert.deepEqual(times(P, 'Butter', 'Dry', 'Assemble', 'Pour'), ['Butter 14:05–14:10', 'Dry 13:55–14:05', 'Assemble 13:45–14:05', 'Pour 13:40–13:45']);
  assert.deepEqual([crumbs.needed, crumbs.ready, crumbs.start].map(hm), ['14:05', '14:05', '13:55']);
  assert.deepEqual([hm(unitOf(P, 'custard').needed), said(P)], ['13:55', []]);
});

test('a step that had no wiggle room where it was first fitted isn\'t marked so once it is fitted again elsewhere', () => {
  // Pouring can be done from 14:05, which is where it is first fitted, with no room to spare. Then it follows the
  // assembling to 13:55, before its window: it is fixed there, in the middle of the assembling.
  const { assembled, custard, at } = trifleDay();
  assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  custard.steps.push(hand('Pour', 5, { earliestFrom: '14:05' }));
  const P = at(null), pour = P.blocks.find((b) => b.step.id === 'Pour');
  assert.deepEqual(times(P, 'Assemble', 'Pour'), ['Assemble 13:50–14:10', 'Pour 13:55–14:00']);
  assert.deepEqual([pour.from, !!pour.critical], [null, false]);
  assert.deepEqual(said(P), ['More hands-on jobs at 13:55 than the 1 cook can do: Assembled, Custard']);
});

test('a by-hand step whose window shuts when its part follows is in the way of the steps fitted after it', () => {
  // Pouring, 5 minutes by hand from 14:00 at the soonest, follows the assembling to 13:45 and is fixed there. The
  // bread is sliced by hand from 13:40 to 13:50, or sooner: it has to get out of the pouring's way.
  const { plan, custard, at } = trifleDay([['Bread', '14:30', [['Slice', 'handsOn', 10, { earliestFrom: '12:00' }]]]]);
  Object.assign(plan.items[2].parts[0], { readyEarlyMins: 40, holdMins: 40 });
  custard.steps.push(hand('Pour', 5, { earliestFrom: '14:00' }));
  const P = at(null);
  assert.deepEqual(times(P, 'Assemble', 'Pour', 'Slice'), ['Assemble 13:50–14:10', 'Pour 13:45–13:50', 'Slice 13:35–13:45']);
  assert.deepEqual(said(P), []);
});

test('a part needed for a step that is pushed only part of the way follows it that far', () => {
  // The sponge is dusted in a moment, by hand, before the assembling, and the custard is needed for that. The dusting
  // is fitted first, at 14:05, and the custard follows 5 minutes. The assembling then goes 20 minutes sooner and
  // pushes the dusting the 15 there are left.
  const { assembled, custard, at } = trifleDay();
  assembled.steps.unshift(hand('Dust', 0, { earliestFrom: '12:00' }));
  custard.neededFor = { stepId: 'Dust' };
  const P = at(null);
  assert.deepEqual(times(P, 'Dust', 'Assemble', 'Chill'), ['Dust 13:50–13:50', 'Assemble 13:50–14:10', 'Chill 13:20–13:50']);
  assert.deepEqual([hm(unitOf(P, 'custard').needed), said(P)], ['13:50', []]);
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

// Two cooks: the assembling is at 14:10, with "Layer" 15 minutes in, and the custard chills for 10 minutes for that:
// 14:15–14:25. With one cook the assembling is fitted at 13:50 and the chilling at 13:55.
function layerDay(cooks) {
  const day = trifleDay();
  day.plan.cooks = cooks;
  day.assembled.steps[0].reminders = [{ id: 'layer', label: 'Layer', afterMins: 15, everyMins: null }];
  day.custard.steps[0].mins = 10;
  day.custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  return day;
}
const chillOf = (P) => { const b = P.blocks.find((x) => x.step.id === 'Chill'), u = unitOf(P, 'custard'); return [b.state, b.late, hm(b.due), hm(b.latest), hm(u.needed), hm(u.ready), hm(u.start)]; };

// The assembling has begun at 14:10 and is going nowhere. Then there is one cook, and the plan would have had it at
// 13:50: the chilling must not go to 13:55 with that, to be late, or taken as begun, at 14:12.
for (const [how, begin] of [
  ['ticked as begun', (day) => setStop(day.plan, day.at('14:10'), 'Assemble', 'started')],
  ['only taken as begun', () => {}],
  ['begun in a rehearsal', (day) => { day.plan.rehearsalTime = toMin('14:10'); setStop(day.plan, day.at(null), 'Assemble', 'started'); }],
]) {
  test(`a part doesn't follow a step that has begun and stays where it is: ${how}`, () => {
    const day = layerDay(2), { doc, plan, clock } = day, rehearsing = how === 'begun in a rehearsal';
    begin(day);
    const now = () => { if (rehearsing) plan.rehearsalTime = toMin('14:12'); return day.at(rehearsing ? null : '14:12'); };
    assert.deepEqual(chillOf(now()), ['notStarted', false, '14:15', '14:15', '14:25', '14:25', '14:15']);
    byHand(doc, plan, rehearsing ? OFF_DAY : clock('14:12'), () => { plan.cooks = 1; });
    const P = now(), assemble = P.blocks.find((b) => b.step.id === 'Assemble');
    assert.deepEqual([assemble.state, times(P, 'Assemble')], ['started', ['Assemble 14:10–14:30']]);
    assert.deepEqual(chillOf(P), ['notStarted', false, '14:15', '14:15', '14:25', '14:25', '14:15']);
    assert.deepEqual([times(P, 'Chill'), hm(unitOf(P, 'custard').projectedNeeded), said(P)], [['Chill 14:15–14:25'], '14:25', []]);
    assert.deepEqual(Object.keys(rehearsing ? plan.rehearsalProgress : plan.progress).includes('Chill'), false, 'nothing is written down for the chilling');
  });
}

test('a part follows a step that has begun as far as the step really went, and no further', () => {
  // One cook all along: the assembling is fitted at 13:50, 20 minutes sooner, and the chilling at 13:55.
  const chilled = (startedAt, tick = startedAt && { state: 'started', startedAt: toMin(startedAt), doneAt: null }) => {
    const { plan, at } = layerDay(1);
    if (tick) plan.progress.Assemble = tick;
    const P = at('14:21');
    return [...times(P, 'Chill'), hm(unitOf(P, 'custard').needed), hm(unitOf(P, 'custard').projectedNeeded)];
  };
  assert.deepEqual(chilled(null), ['Chill 13:55–14:05', '14:05', '14:05'], 'nobody has said: the assembling is taken as begun at 13:50');
  assert.deepEqual(chilled('13:50'), ['Chill 13:55–14:05', '14:05', '14:05'], 'begun where it was fitted');
  assert.deepEqual(chilled('13:40'), ['Chill 13:55–14:05', '14:05', '13:55'], 'begun sooner: the part is where the plan had it');
  assert.deepEqual(chilled('14:00'), ['Chill 14:05–14:15', '14:15', '14:15'], 'begun 10 minutes later: the part is 10 minutes later');
  assert.deepEqual(chilled('14:10'), ['Chill 14:15–14:25', '14:25', '14:25'], 'begun where it was before it was fitted');
  assert.deepEqual(chilled('14:20'), ['Chill 14:15–14:25', '14:25', '14:35'], 'begun later still: the part is never later than it was timed');
  // Said to be still to do at 14:21, it is late and has gone nowhere yet: the part is where the plan has it.
  assert.deepEqual(chilled(null, { state: 'notStarted', saidAt: toMin('14:21') }), ['Chill 13:55–14:05', '14:05', '14:36']);
});

test('a part needed for a part that stays with a begun step stays with it', () => {
  // The vanilla steeps for the custard's chilling, and the sugar is weighed for the steeping.
  const day = layerDay(2), { doc, plan, trifle, at, clock } = day;
  trifle.parts.unshift(part('sugar', 'Sugar', [rest('Weigh', 5)], { neededFor: { stepId: 'Steep' } }));
  trifle.parts.push(part('vanilla', 'Vanilla', [rest('Steep', 15)], { neededFor: { stepId: 'Chill' } }));
  setStop(plan, at('13:10'), 'Assemble', 'started');
  byHand(doc, plan, clock('13:12'), () => { plan.cooks = 1; });
  // Begun an hour early, the assembling went the whole 20 minutes the plan now has it sooner, and so did they all.
  assert.deepEqual(times(at('13:12'), 'Chill', 'Steep', 'Weigh'), ['Chill 13:55–14:05', 'Steep 13:40–13:55', 'Weigh 13:35–13:40']);
  // Begun at 14:00, it went 10 of them.
  plan.progress.Assemble = { state: 'started', startedAt: toMin('14:00'), doneAt: null };
  const P = at('14:02');
  assert.deepEqual(times(P, 'Chill', 'Steep', 'Weigh'), ['Chill 14:05–14:15', 'Steep 13:50–14:05', 'Weigh 13:45–13:50']);
  assert.deepEqual(['custard', 'vanilla', 'sugar'].map((id) => hm(unitOf(P, id).needed)), ['14:15', '14:05', '13:50']);
  // The chilling then begins 15 minutes after that, at 14:20. The vanilla goes back the 10 it had left, to where it
  // was timed, and the sugar with it.
  plan.progress.Chill = { state: 'started', startedAt: toMin('14:20'), doneAt: null };
  const late = at('14:22');
  assert.deepEqual(times(late, 'Chill', 'Steep', 'Weigh'), ['Chill 14:20–14:30', 'Steep 14:00–14:15', 'Weigh 13:55–14:00']);
  assert.deepEqual(['vanilla', 'sugar'].map((id) => hm(unitOf(late, id).needed)), ['14:15', '14:00']);
});

test('time passing with nothing said moves no part: not the step being taken as begun, nor a step before it that is late or runs over', () => {
  // The assembling follows 30 minutes of soaking and has "Layer" 10 minutes in; the custard chills for 30 minutes and
  // is poured by hand for 5, for that. With one cook the assembling is fitted at 13:50, so the custard is 20 sooner.
  const { plan, assembled, custard, at } = trifleDay();
  assembled.steps.unshift(rest('Soak', 30));
  assembled.steps[1].reminders = [{ id: 'layer', label: 'Layer', afterMins: 10, everyMins: null }];
  custard.steps.push(hand('Pour', 5));
  custard.neededFor = { stepId: 'Assemble', reminderId: 'layer' };
  const custardAt = (time) => { const P = at(time); return [...times(P, 'Chill', 'Pour'), hm(unitOf(P, 'custard').needed)]; };
  assert.deepEqual([times(at(null), 'Soak', 'Assemble'), custardAt(null)], [['Soak 13:20–13:50', 'Assemble 13:50–14:10'], ['Chill 13:25–13:55', 'Pour 13:55–14:00', '14:00']]);
  // The soaking is said to be still to do at 13:25. Each minute it isn't begun pushes the assembling a minute later,
  // and the custard stays where it is: nobody has said anything new.
  setStop(plan, at('13:25'), 'Soak', 'notStarted');
  assert.deepEqual(['13:26', '13:34'].map((time) => times(at(time), 'Assemble')[0]), ['Assemble 13:56–14:16', 'Assemble 14:04–14:24']);
  for (const time of ['13:26', '13:30', '13:34']) assert.deepEqual(custardAt(time), ['Chill 13:25–13:55', 'Pour 13:55–14:00', '14:00'], time);
  // Said to be going at 13:35, 15 minutes late: the assembling can't be before 14:05, and the custard is 15 later.
  // It is there before the assembling's time and after it, when the assembling is taken as begun.
  setStop(plan, at('13:35'), 'Soak', 'started');
  for (const time of ['13:36', '13:50', '14:04', '14:05', '14:06', '14:16']) {
    const P = at(time);
    assert.deepEqual(times(P, 'Assemble'), ['Assemble 14:05–14:25'], time);
    assert.equal(P.blocks.find((b) => b.step.id === 'Assemble').state, time > '14:05' ? 'started' : 'notStarted', time);
    assert.deepEqual(custardAt(time), ['Chill 13:40–14:10', 'Pour 14:10–14:15', '14:15'], time);
  }
  // At 14:10 the soaking is said to be going still. It runs over, a minute more each minute, and the assembling
  // waits for it: the custard is where it was.
  setStop(plan, at('14:10'), 'Soak', 'started');
  for (const time of ['14:10', '14:13']) {
    const P = at(time);
    assert.deepEqual([P.blocks.find((b) => b.step.id === 'Soak').overdue, times(P, 'Assemble')], [true, [`Assemble ${time}–${hm(toMin(time) + 20)}`]], time);
    assert.deepEqual(custardAt(time), ['Chill 13:40–14:10', 'Pour 14:10–14:15', '14:15'], time);
  }
});

// One cook, and the main at 14:30. Ham: roasted for 2 hours, with "Glaze" 90 minutes in, then carved by hand for 20
// minutes, from 11:00 at the soonest; and "Glaze", mixed by hand for 10 minutes for that reminder. Greens: shredded
// for the last 20 minutes, so the carving is fitted at 13:50, the roast with it at 11:50, and the mixing at 13:10.
// mix: more for the mixing step. lateRoast(): the roast goes in at 12:10, where it was first timed.
function hamDay(mix = {}, foods = []) {
  const { doc, plan } = meal([
    ['Ham', '14:30', [['Roast', 'oven', 120, { tempC: 160, reminders: [{ id: 'glz', label: 'Glaze', afterMins: 90, everyMins: null }] }], ['Carve', 'handsOn', 20, { earliestFrom: '11:00' }]]],
    ['Greens', '14:30', [['Shred', 'handsOn', 20]]],
    ...foods,
  ]);
  plan.items[0].parts.push(part('glaze', 'Glaze', [hand('Mix', 10, mix)], { neededFor: { stepId: 'Roast', reminderId: 'glz' } }));
  const at = (time) => compute(doc, plan, time == null ? OFF_DAY : { today: plan.date, minutes: toMin(time) });
  const lateRoast = () => { setStop(plan, at('11:55'), 'Roast', 'notStarted'); setStop(plan, at('12:10'), 'Roast', 'started'); };
  return { doc, plan, at, lateRoast };
}
// "13:10 from 13:07 no wiggle room": the mixing's start, the window it is shown with, and whether it is marked.
const mixOf = (P) => { const b = P.blocks.find((x) => x.step.id === 'Mix'); return [hm(b.start), b.from == null ? null : 'from ' + hm(b.from), b.critical ? 'no wiggle room' : null].filter(Boolean).join(' '); };

test('a part put back onto another by-hand step is counted there, and the clash is something to check', () => {
  // A sauce is stirred by hand at 13:30, where the glaze's mixing was timed before the roast moved.
  const sauce = [['Sauce', '14:30', [['Stir', 'handsOn', 10], ['Stand', 'rest', 50]]]];
  const { plan, at, lateRoast } = hamDay({}, sauce);
  assert.deepEqual([times(at(null), 'Roast', 'Carve', 'Mix', 'Stir'), said(at(null))], [['Roast 11:50–13:50', 'Carve 13:50–14:10', 'Mix 13:10–13:20', 'Stir 13:30–13:40'], []]);
  assert.deepEqual(said(at('11:40')), []);
  lateRoast();
  for (const time of ['12:10', '13:00']) {
    const P = at(time);
    assert.deepEqual(times(P, 'Roast', 'Mix', 'Stir'), ['Roast 12:10–14:10', 'Mix 13:30–13:40', 'Stir 13:30–13:40'], time);
    assert.deepEqual(P.issues.map((i) => [i.msg, i.ids]), [['More hands-on jobs at 13:30 than the 1 cook can do: Glaze, Sauce', ['glaze/Mix', 'part-Sauce/Stir']]], time);
  }
  // With a second cook there is nothing to say, and nothing is said twice when it was a clash before as well.
  plan.cooks = 2;
  assert.deepEqual(said(at('12:10')), []);
  const both = hamDay({}, [...sauce, ['Beans', '14:30', [['Trim', 'handsOn', 10], ['Sit', 'rest', 50]]]]);
  both.lateRoast();
  assert.deepEqual(said(both.at('12:10')), ['More hands-on jobs at 13:30 than the 1 cook can do: Glaze, Sauce, Beans']);
});

test('the count there leaves out a step ticked as begun at another time, and one that has no cook where it is', () => {
  const sauce = ['Sauce', '14:30', [['Stir', 'handsOn', 10], ['Stand', 'rest', 50]]];
  // The stirring is ticked as begun at 13:20, and then as finished: it isn't at 13:30 for the mixing to clash with.
  const early = hamDay({}, [sauce]);
  early.lateRoast();
  setStop(early.plan, early.at('13:20'), 'Stir', 'started');
  assert.deepEqual([times(early.at('13:22'), 'Mix', 'Stir'), said(early.at('13:22'))], [['Mix 13:30–13:40', 'Stir 13:20–13:30'], []]);
  setStop(early.plan, early.at('13:28'), 'Stir', 'done');
  assert.deepEqual(said(early.at('13:29')).filter((msg) => /hands/.test(msg)), []);
  // Ticked as begun at 13:30, where the plan has it, it is.
  const onTime = hamDay({}, [sauce]);
  onTime.lateRoast();
  setStop(onTime.plan, onTime.at('13:30'), 'Stir', 'started');
  assert.deepEqual(said(onTime.at('13:31')), ['More hands-on jobs at 13:30 than the 1 cook can do: Glaze, Sauce']);

  // The beans are trimmed for 10 minutes from 14:05 at the soonest, and the cook is shredding: no cook for them, said
  // once, before the roast is late and after. They aren't counted with the shredding as well.
  const short = hamDay({}, [sauce, ['Beans', '14:30', [['Trim', 'handsOn', 10, { earliestFrom: '14:05' }], ['Sit', 'rest', 10]]]]);
  assert.deepEqual(said(short.at(null)), ['Not enough pairs of hands for Beans: trim between 14:05 and 14:10']);
  short.lateRoast();
  assert.deepEqual(said(short.at('12:10')), ['More hands-on jobs at 13:30 than the 1 cook can do: Glaze, Sauce', 'Not enough pairs of hands for Beans: trim between 14:05 and 14:10']);
});

test('what was said of a by-hand step where it was fitted isn\'t said of it once its part is put back', () => {
  // The mixing can start from 13:07: at 13:10 it has no wiggle room. Put back to 13:30, it has 23 minutes of it.
  const tight = hamDay({ earliestFrom: '13:07' });
  assert.deepEqual([mixOf(tight.at(null)), said(tight.at(null))], ['13:10 from 13:07 no wiggle room', ['Glaze: mix has no wiggle room left. It has to start at 13:10 to fit around other hands-on jobs.']]);
  tight.lateRoast();
  assert.deepEqual([mixOf(tight.at('12:10')), said(tight.at('12:10'))], ['13:30 from 13:07', []]);

  // A sauce is stirred from 13:00 to 13:20 and the mixing can start from 13:05: no cook for it at 13:10, and one at 13:30.
  const busy = hamDay({ earliestFrom: '13:05' }, [['Sauce', '14:30', [['Stir', 'handsOn', 20], ['Stand', 'rest', 70]]]]);
  assert.deepEqual([mixOf(busy.at(null)), said(busy.at(null))], ['13:10 from 13:05', ['Not enough pairs of hands for Glaze: mix between 13:05 and 13:10']]);
  busy.lateRoast();
  assert.deepEqual([mixOf(busy.at('12:10')), said(busy.at('12:10'))], ['13:30 from 13:05', []]);

  // With beans trimmed by hand at 13:30 as well, the mixing is counted there, though it had no cook where it was fitted.
  const beans = hamDay({ earliestFrom: '13:05' }, [['Sauce', '14:30', [['Stir', 'handsOn', 20], ['Stand', 'rest', 70]]], ['Beans', '14:30', [['Trim', 'handsOn', 10], ['Sit', 'rest', 50]]]]);
  assert.deepEqual(said(beans.at(null)), ['Not enough pairs of hands for Glaze: mix between 13:05 and 13:10']);
  beans.lateRoast();
  assert.deepEqual(said(beans.at('12:10')), ['More hands-on jobs at 13:30 than the 1 cook can do: Glaze, Beans']);
});

test('a put-back by-hand step is shown with its window again, and has no wiggle room if it has none there', () => {
  // From 13:27 the window is shut at 13:10, where the mixing follows the roast to. Back at 13:30 it is 3 minutes open.
  const { plan, at, lateRoast } = hamDay({ earliestFrom: '13:27' });
  assert.deepEqual([mixOf(at(null)), said(at(null))], ['13:10', []]);
  lateRoast();
  assert.deepEqual([mixOf(at('12:10')), said(at('12:10'))], ['13:30 from 13:27 no wiggle room', ['Glaze: mix has no wiggle room left. It has to start at 13:30 to fit around other hands-on jobs.']]);
  // Ticked as begun at 13:28, there is nothing left to say about when it has to start.
  setStop(plan, at('13:28'), 'Mix', 'started');
  assert.deepEqual([times(at('13:29'), 'Mix'), said(at('13:29'))], [['Mix 13:28–13:38'], []]);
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

// The assembling is said to be still to do at 13:55 and begins at 14:10, 20 minutes after it was fitted: the custard's
// plan goes back 20 with it. before: what is tapped first, as [time, id, stop].
function putBackDay(day, ...before) {
  for (const [time, id, stop] of [...before, ['13:55', 'Assemble', 'notStarted'], ['14:10', 'Assemble', 'started']]) assert.equal(setStop(day.plan, day.at(time), id, stop), 'set', `${time} ${id}`);
  return day;
}
const rowOf = (P, id) => { const b = P.blocks.find((x) => x.step.id === id); return [b.state, b.late, b.unconfirmed, hm(b.due)]; };

test('what is said "Not started" of a step holds wherever its part is put back to: a late tick on the step it is needed for unsays nothing', () => {
  const { plan, at } = trifleDay();
  // 13:25: the chilling, due at 13:20, is still to do.
  setStop(plan, at('13:25'), 'Chill', 'notStarted');
  assert.deepEqual([rowOf(at('13:30'), 'Chill'), said(at('13:30')).at(-1)], [['notStarted', true, false, '13:20'], 'Custard: chill should have started at 13:20']);
  // Put back, it is due at 13:40, after the minute it was said about. It is to do still, and late for 13:40.
  putBackDay({ plan, at });
  for (const [time, ready] of [['14:10', '14:40'], ['14:25', '14:55']]) {
    const P = at(time);
    assert.deepEqual([times(P, 'Assemble'), rowOf(P, 'Chill')], [['Assemble 14:10–14:30'], ['notStarted', true, false, '13:40']], time);
    assert.deepEqual(said(P), [`Custard (for Trifle) won’t be ready until ${ready}. It’s needed at 14:10 for assembled: assemble.`, 'Custard: chill should have started at 13:40'], time);
  }
  assert.deepEqual(plan.progress.Chill, { state: 'notStarted', saidAt: toMin('13:25') }, 'what is written down is as it was');
  // The assembling taken back to "Not started": the custard is where it was fitted again, and the chilling late for that.
  setStop(plan, at('14:26'), 'Assemble', 'notStarted');
  assert.deepEqual(rowOf(at('14:26'), 'Chill'), ['notStarted', true, false, '13:20']);
});

test('it holds from the minute the step was due where it was fitted, and not if it was said before that', () => {
  const chill = (saidAt) => {
    const { plan, at } = trifleDay();
    plan.progress.Chill = { state: 'notStarted', saidAt: toMin(saidAt) };
    return rowOf(at('14:12'), 'Chill');
  };
  // Nothing put back: due at 13:20, as on any plan.
  assert.deepEqual([chill('13:19'), chill('13:20')], [['done', false, true, '13:20'], ['notStarted', true, false, '13:20']]);
  const putBack = (saidAt) => {
    const { plan, at } = trifleDay();
    Object.assign(plan.progress, { Chill: { state: 'notStarted', saidAt: toMin(saidAt) }, Assemble: { state: 'started', startedAt: toMin('14:10'), doneAt: null } });
    return rowOf(at('14:12'), 'Chill');
  };
  // Put back 20 minutes: due at 13:40, and the same minute decides. Said at 13:19 it was said of a step not yet due,
  // which is taken as begun once 13:40 has passed.
  assert.deepEqual([putBack('13:19'), putBack('13:20')], [['done', false, true, '13:40'], ['notStarted', true, false, '13:40']]);
});

test('it holds for a reminder of the step, which is to do and late where the step is put back to', () => {
  const day = trifleDay(), { plan, at } = day, stir = (P) => { const r = P.reminders.find((x) => x.id === 'check:Chill:stir:0'); return [hm(r.at), r.state, r.late, r.unconfirmed]; };
  day.custard.steps[0].reminders = [{ id: 'stir', label: 'Stir', afterMins: 5, everyMins: null }];
  assert.deepEqual(stir(at('13:35')), ['13:25', 'done', false, true], 'taken as done, with the chilling taken as begun');
  putBackDay(day, ['13:35', 'check:Chill:stir:0', 'notStarted']);
  assert.deepEqual([rowOf(at('14:12'), 'Chill'), stir(at('14:12'))], [['done', false, true, '13:40'], ['13:45', 'notStarted', true, false]]);
});

test('it holds for an oven’s row, which is timed from a step of the part', () => {
  // The custard bakes for 30 minutes instead, and the oven is turned on for it 10 minutes before.
  const day = trifleDay([['Sponge', '14:30', [['Bake', 'oven', 30, { tempC: 160 }]]]]), { plan, trifle, at } = day;
  trifle.parts[1] = Object.assign(plan.items.pop().parts[0], { id: 'custard', name: 'Custard', neededFor: { stepId: 'Assemble' } });
  const on = (P) => { const x = P.extras.find((e) => e.type === 'on'); return [x.id, hm(x.at), x.state, x.late, x.unconfirmed]; };
  assert.deepEqual([times(at(null), 'Assemble', 'Bake'), on(at('13:00'))], [['Assemble 13:50–14:10', 'Bake 13:20–13:50'], ['heat:main:Bake', '13:10', 'notStarted', false, false]]);
  assert.deepEqual(on(at('13:20')), ['heat:main:Bake', '13:10', 'done', false, true], 'taken as done');
  putBackDay(day, ['13:20', 'heat:main:Bake', 'notStarted']);
  assert.deepEqual([times(at('14:12'), 'Bake'), on(at('14:12'))], [['Bake 13:40–14:10'], ['heat:main:Bake', '13:30', 'notStarted', true, false]]);
});

test('nor is it unsaid when a step before it in the part is confirmed where it was put back to', () => {
  const day = trifleDay(), { plan, at } = day;
  day.custard.steps.unshift(rest('Warm', 10));
  assert.deepEqual(times(at(null), 'Warm', 'Chill'), ['Warm 13:10–13:20', 'Chill 13:20–13:50']);
  putBackDay(day, ['13:25', 'Chill', 'notStarted']);
  assert.deepEqual([rowOf(at('14:11'), 'Warm'), rowOf(at('14:11'), 'Chill')], [['done', false, true, '13:30'], ['notStarted', true, false, '13:40']]);
  // "Finished", of a step only taken as finished, writes down the times the plan has for it: 13:30 to 13:40.
  setStop(plan, at('14:12'), 'Warm', 'done');
  assert.deepEqual(plan.progress.Warm, { state: 'done', startedAt: toMin('13:30'), doneAt: toMin('13:40') });
  assert.deepEqual([rowOf(at('14:12'), 'Warm'), rowOf(at('14:12'), 'Chill')], [['done', false, false, '13:30'], ['notStarted', true, false, '13:40']]);
});

test('what is at stake for a part that followed counts to the moment it moved to', () => {
  // The custard is warmed on the hob for 30 minutes instead: due at 13:20 for 13:50.
  const { plan, custard, at } = trifleDay();
  custard.steps = [{ id: 'Warm', kind: 'hob', label: 'Warm', mins: 30, earliestFrom: null, reminders: [], hobZoneId: 'auto', kitId: null }];
  const stake = (time) => { const s = atStake(plan, at(time)); return s && [s.step.step.id, stakeText(s)]; };
  assert.equal(stake('13:20'), null, 'still to do, the minute it is due');
  assert.deepEqual(stake('13:25'), ['Warm', 'If this hasn’t started, it will be 5 mins late for the assembled.']);
});
