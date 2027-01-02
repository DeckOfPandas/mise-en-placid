// A part needed for a step of another part of its food, or for one of that step's reminders, rather than for serving.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { compute, timing } from '../../js/model/compute.js';
import { timeBlocks, neededFor } from '../../js/model/schedule.js';
import { atStake, lateForNeed } from '../../js/model/stake.js';
import { setStop } from '../../js/model/progress.js';
import { problems, proposeFix } from '../../js/model/fix.js';
import * as edit from '../../js/model/edit.js';
import { addFrom } from '../../js/model/adding.js';
import { changedSince, printsOf } from '../../js/model/copy.js';
import { isWhole } from '../../js/model/damage.js';
import { load, serialize, MIGRATIONS, SCHEMA } from '../../js/model/store.js';
import { hm, toMin } from '../../js/model/time.js';
import { lateNeedText, stakeText } from '../../js/views/plan.js';
import { columnHTML, cookSlot } from '../../js/views/cook.js';
import { christmas, fixtureText, meal, oldSnapshot, planSnapshot, OFF_DAY } from '../helpers.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

const part = (id, name, steps, more = {}) => ({ id, name, holdMins: 0, readyEarlyMins: 0, heightCm: null, whereToFind: '', madeAheadAs: '', steps, ...more });
const hob = (id, mins) => ({ id, kind: 'hob', label: id, mins, earliestFrom: null, reminders: [], hobZoneId: 'auto', kitId: null });
const hand = (id, mins) => ({ id, kind: 'handsOn', label: id, mins, earliestFrom: null, reminders: [] });

// A ham served at 18:00: prep 13:10, roast 13:30 to 17:30 with a "Glaze" reminder at 15:30 and every 30 minutes
// after, rest 17:30. Its glaze is warmed for 15 minutes, and peas boil for the same course.
function hamDay() {
  const { doc, plan } = meal([
    ['Ham', '18:00', [['Prep', 'handsOn', 20], ['Roast', 'oven', 240, { reminders: [{ id: 'glaze-at', label: 'Glaze', afterMins: 120, everyMins: 30 }, { id: 'never', label: 'Never', afterMins: 240, everyMins: null }] }], ['Rest', 'rest', 30]]],
    ['Peas', '18:00', [['Boil', 'hob', 10]]],
  ], { zones: [{ id: 'h1', name: 'Front left', note: '' }, { id: 'h2', name: 'Front right', note: '' }] });
  const ham = plan.items[0], glaze = part('glaze', 'Glaze', [hob('Warm', 15)], { holdMins: 10 });
  ham.parts[0].name = 'Ham';
  ham.parts.push(glaze);
  const clock = (time) => ({ today: plan.date, minutes: typeof time === 'string' ? toMin(time) : time });
  const at = (time) => compute(doc, plan, time == null ? OFF_DAY : clock(time));
  // "13:10 → 13:30": a part's first start and when it's ready, as planned.
  const times = (id, shift) => { const u = timeBlocks(plan, shift).units.find((x) => x.id === id); return `${hm(u.start)} → ${hm(u.ready)}`; };
  return { doc, plan, ham, glaze, at, times };
}
const need = (stepId, reminderId) => (reminderId ? { stepId, reminderId } : { stepId });

test('1. a part needed for a step\'s start ends at that start', () => {
  const { plan, glaze, times } = hamDay();
  assert.equal(times('glaze'), '17:45 → 18:00', 'needed for serving');
  glaze.neededFor = need('Roast');
  assert.equal(times('glaze'), '13:15 → 13:30');
  const { units } = timeBlocks(plan), u = units.find((x) => x.id === 'glaze');
  assert.deepEqual([hm(u.needed), hm(u.served), u.need.step.id, u.need.reminder, u.need.unit.id], ['13:30', '18:00', 'Roast', null, 'part-Ham']);
  assert.equal(units.find((x) => x.id === 'part-Ham').need, undefined);
  glaze.neededFor = need('Rest');
  assert.equal(times('glaze'), '17:15 → 17:30');
});

test('2. a part needed for a reminder ends at its first time; one that repeats still means its first, and one that never comes means the step\'s start', () => {
  const { ham, glaze, times } = hamDay(), [glazeAt] = ham.parts[0].steps[1].reminders;
  glaze.neededFor = need('Roast', 'glaze-at');
  assert.equal(times('glaze'), '15:15 → 15:30');
  glazeAt.everyMins = null;
  assert.equal(times('glaze'), '15:15 → 15:30', 'once, or every 30 minutes: its first time');
  glazeAt.afterMins = 239;
  assert.equal(times('glaze'), '17:14 → 17:29');
  // The step ends as the reminder would come, so it never comes.
  glaze.neededFor = need('Roast', 'never');
  assert.equal(times('glaze'), '13:15 → 13:30');
});

test('3. "ready early" and a shift count back from its moment, and shifting a part moves the parts needed for it', () => {
  const { glaze, times } = hamDay();
  glaze.neededFor = need('Roast', 'glaze-at');
  glaze.readyEarlyMins = 10;
  assert.equal(times('glaze'), '15:05 → 15:20');
  assert.equal(times('glaze', { glaze: 5 }), '15:00 → 15:15');
  assert.equal(times('part-Ham', { glaze: 5 }), '13:10 → 18:00', 'the ham is where it was');
  assert.equal(times('glaze', { 'part-Ham': 20 }), '14:45 → 15:00');
  assert.equal(times('part-Ham', { 'part-Ham': 20 }), '12:50 → 17:40');
});

test('4. moving the step it names moves the part: the serving time, its part\'s "ready early", a step\'s minutes', () => {
  const { plan, ham, glaze, times } = hamDay();
  glaze.neededFor = need('Roast', 'glaze-at');
  plan.courses[0].servedAt = '18:30';
  assert.equal(times('glaze'), '15:45 → 16:00');
  ham.parts[0].readyEarlyMins = 15;
  assert.equal(times('glaze'), '15:30 → 15:45');
  ham.parts[0].steps[2].mins = 45;
  assert.equal(times('glaze'), '15:15 → 15:30', 'a longer rest starts the roast sooner');
  ham.parts[0].steps[0].mins = 60;
  assert.equal(times('glaze'), '15:15 → 15:30', 'the step before the roast moves nothing after it');
  ham.parts[0].steps[1].mins = 250;
  assert.equal(times('glaze'), '15:05 → 15:20', 'a longer roast starts sooner');
});

test('5. a chain of three: one part for a second, the second for a third, whatever order they are listed in', () => {
  const { plan, ham, glaze, times } = hamDay(), marmalade = part('marmalade', 'Marmalade', [hand('Melt', 5)]);
  glaze.neededFor = need('Roast', 'glaze-at');
  marmalade.neededFor = need('Warm');
  // The last link first in the food, so it is timed before the part it follows is reached.
  ham.parts.unshift(marmalade);
  assert.deepEqual([times('marmalade'), times('glaze'), times('part-Ham')], ['15:10 → 15:15', '15:15 → 15:30', '13:10 → 18:00']);
  glaze.readyEarlyMins = 10;
  assert.equal(times('marmalade'), '15:00 → 15:05', 'the glaze moves, and the marmalade with it');
  // Blocks and units are in the menu's order all the same, numbered as they come.
  const { blocks, units } = timeBlocks(plan);
  assert.deepEqual(blocks.map((b) => b.key), ['marmalade/Melt', 'part-Ham/Prep', 'part-Ham/Roast', 'part-Ham/Rest', 'glaze/Warm', 'part-Peas/Boil']);
  assert.deepEqual(blocks.map((b) => b.n), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(units.map((u) => u.id), ['marmalade', 'part-Ham', 'glaze', 'part-Peas']);
});

test('6. what doesn\'t count is planned as needed for serving, and drawing a page takes it away', () => {
  const serving = (() => { const { doc, plan } = hamDay(); return planSnapshot(doc, plan); })();
  const cases = {
    'another food\'s step': need('Boil'),
    'its own step': need('Warm'),
    'a finishing step': need('Carve'),
    'a step that has gone': need('Baste'),
    'a reminder that has gone': need('Roast', 'turn'),
    'a reminder of another step': need('Rest', 'glaze-at'),
    'null': null, 'a number': 7, 'a word': 'Roast', 'a list': ['Roast'], 'nothing in it': {}, 'a step that is no word': { stepId: 7 }, 'a reminder that is no word': { stepId: 'Roast', reminderId: 7 },
  };
  for (const [name, value] of Object.entries(cases)) {
    const { doc, plan, ham, glaze } = hamDay();
    glaze.neededFor = value;
    assert.equal(neededFor(ham, glaze), null, name);
    ham.finish = { holdMins: 0, readyEarlyMins: 0, steps: [hand('Carve', 0)] };
    ham.finish = name === 'a finishing step' ? ham.finish : null;
    if (name !== 'a finishing step') assert.deepEqual(planSnapshot(doc, plan), serving, name);
    else assert.equal(hm(timeBlocks(plan).units.find((u) => u.id === 'glaze').ready), '18:00', name);
    assert.ok(isWhole(doc), name);
    assert.equal(serialize(load(serialize(doc))), serialize(doc), `${name}: it loads, and is kept until a page is drawn`);
    edit.settleNeeds(plan);
    assert.equal('neededFor' in glaze, false, name);
  }
});

test('6a. a loop counts for none of its parts, and a part needed for one of them still counts', () => {
  const { plan, ham, glaze, times } = hamDay(), marmalade = part('marmalade', 'Marmalade', [hand('Melt', 5)]), brush = part('brush', 'Brush', [hand('Find', 5)]);
  ham.parts.push(marmalade, brush);
  // Two parts, each needed for the other: both are needed for serving.
  glaze.neededFor = need('Melt');
  marmalade.neededFor = need('Warm');
  brush.neededFor = need('Melt');
  assert.deepEqual([times('glaze'), times('marmalade')], ['17:45 → 18:00', '17:55 → 18:00']);
  assert.equal(times('brush'), '17:50 → 17:55', 'needed for the marmalade, which is needed for serving');
  edit.settleNeeds(plan);
  assert.deepEqual([glaze.neededFor, marmalade.neededFor, brush.neededFor], [undefined, undefined, need('Melt')]);
  // Three in a ring.
  glaze.neededFor = need('Melt');
  marmalade.neededFor = need('Find');
  brush.neededFor = need('Warm');
  assert.deepEqual([times('glaze'), times('marmalade'), times('brush')], ['17:45 → 18:00', '17:55 → 18:00', '17:55 → 18:00']);
  // A part whose own "needed for" names nothing breaks no chain through it.
  glaze.neededFor = need('Melt');
  marmalade.neededFor = need('Gone');
  brush.neededFor = need('Warm');
  assert.deepEqual([times('marmalade'), times('glaze'), times('brush')], ['17:55 → 18:00', '17:40 → 17:55', '17:35 → 17:40']);
});

test('6b. an early window that moves the step it names sooner moves the part as far, and nothing is left to check', () => {
  const { plan, ham, glaze, at } = hamDay();
  glaze.neededFor = need('Prep');
  const P = at(null), unit = (X) => X.units.find((u) => u.id === 'glaze');
  assert.deepEqual([hm(unit(P).ready), hm(unit(P).projectedNeeded), P.issues.length], ['13:10', '13:10', 0]);
  // One cook, and shelling the peas takes the same 20 minutes as the ham's prep, which can be done from 12:00.
  plan.items[1].parts[0].steps.unshift(hand('Shell', 20));
  plan.items[1].parts[0].steps[1].mins = 270;
  ham.parts[0].steps[0].earliestFrom = '12:00';
  const moved = at(null), warm = moved.blocks.find((b) => b.step.id === 'Warm');
  assert.equal(hm(moved.blocks.find((b) => b.step.id === 'Prep').start), '12:50');
  assert.deepEqual([hm(unit(moved).needed), hm(unit(moved).ready), hm(unit(moved).start), hm(unit(moved).projectedNeeded)], ['12:50', '12:50', '12:35', '12:50']);
  assert.deepEqual([hm(warm.start), hm(warm.end), checks(moved)], ['12:35', '12:50', []]);
});

test('7. a plan with no part needed for another comes out as it did: the same blocks in the same order, and the same issues', () => {
  const doc = christmas(), was = JSON.parse(fixture('plans-on-schema-1.json'));
  for (const plan of doc.plans) {
    assert.deepEqual(JSON.parse(JSON.stringify(oldSnapshot(doc, plan))), was[plan.id], plan.name);
    // A food's finishing steps come first, then its parts in order, each numbered as it comes.
    const expected = plan.items.flatMap((i) => [...(i.finish?.steps || []).map((s) => `${i.id}~fin/${s.id}`), ...i.parts.flatMap((p) => p.steps.map((s) => `${p.id}/${s.id}`))]);
    const { blocks, units } = timeBlocks(plan);
    assert.deepEqual(blocks.map((b) => b.key), expected, plan.name);
    assert.deepEqual(blocks.map((b) => b.n), expected.map((_, n) => n));
    assert.ok(units.every((u) => !u.need && (u.finish ? u.needed === u.served : u.needed <= u.served)), plan.name);
  }
});

// The glaze needed at 15:30 and nothing else to confirm: the ham has been going since it was due.
function glazeDay(early = 0) {
  const day = hamDay();
  day.glaze.neededFor = need('Roast', 'glaze-at');
  day.glaze.readyEarlyMins = early;
  day.plan.progress = { Prep: { state: 'done', startedAt: 790, doneAt: 810 }, Roast: { state: 'started', startedAt: 810, doneAt: null } };
  return day;
}
const notStarted = (plan, id, time) => { plan.progress[id] = { state: 'notStarted', saidAt: toMin(time) }; };
const checks = (P) => P.issues.filter((i) => i.lvl === 'warn').map((i) => [i.msg, i.ids]);

test('8. on the day, a part that won\'t be ready for its moment is something to check and no late food; the food\'s time ignores it', () => {
  const { plan, ham, at } = glazeDay();
  assert.deepEqual(checks(at('15:20')), [], 'taken as begun when it was due');
  notStarted(plan, 'Warm', '15:20');
  const P = at('15:20');
  assert.deepEqual(checks(P), [
    ['Glaze (for Ham) won’t be ready until 15:35. It’s needed at 15:30 for ham: roast (glaze).', ['glaze/Warm']],
    ['Glaze: warm should have started at 15:15', ['glaze/Warm']],
  ]);
  assert.deepEqual([P.late, problems(P)], [[], []]);
  assert.ok(P.issues.every((i) => !i.late));
  assert.equal(hm(P.itemReady.get(ham.id)), '18:00');
  // Even at 19:00, with the glaze never made, the ham is ready when its own steps are.
  notStarted(plan, 'Warm', '19:00');
  const late = at('19:00');
  assert.deepEqual([late.late.map((l) => l.item.name), hm(late.itemReady.get(ham.id))], [[], '18:00']);
  // Once it's made, however late, there is nothing left to check.
  plan.progress.Warm = { state: 'done', startedAt: 930, doneAt: 945 };
  assert.deepEqual(checks(at('15:50')), []);
  // Off the day nothing is late.
  delete plan.progress.Warm;
  assert.deepEqual(checks(at(null)), []);
});

test('8a. finishing steps don\'t wait for it', () => {
  const { plan, ham, at } = glazeDay();
  // Carving for 10 minutes puts the ham's own steps 10 minutes sooner: in at 13:20, and glazed at 15:20.
  ham.finish = { holdMins: 0, readyEarlyMins: 0, steps: [hand('Carve', 10)] };
  plan.progress = { Prep: { state: 'done', startedAt: 780, doneAt: 800 }, Roast: { state: 'started', startedAt: 800, doneAt: null } };
  const carve = (P) => P.blocks.find((b) => b.step.id === 'Carve');
  assert.equal(hm(carve(at('15:00')).start), '17:50');
  notStarted(plan, 'Warm', '17:45');
  const P = at('17:45');
  assert.deepEqual([hm(carve(P).start), carve(P).state, P.late.length], ['17:50', 'notStarted', 0]);
  assert.equal(hm(P.itemReady.get(ham.id)), '18:00');
  assert.match(checks(P)[0][0], /^Glaze \(for Ham\) won’t be ready until 18:00\. It’s needed at 15:20 for ham: roast \(glaze\)\.$/);
  // With the glaze needed for serving, the same late glaze makes the ham late.
  delete plan.items[0].parts[1].neededFor;
  assert.deepEqual(at('17:45').late.map((l) => [l.item.name, hm(l.ready)]), [['Ham', '18:10']]);
});

test('9. its moment follows the step\'s real start once that is ticked', () => {
  const { plan, at } = glazeDay(), glaze = (P) => P.units.find((u) => u.id === 'glaze');
  assert.deepEqual([hm(glaze(at('14:00')).projectedNeeded), hm(glaze(at('14:00')).needed)], ['15:30', '15:30']);
  plan.progress.Roast.startedAt = 830;
  const P = at('14:00');
  assert.deepEqual([hm(glaze(P).projectedNeeded), hm(glaze(P).needed), hm(glaze(P).projectedReady)], ['15:50', '15:30', '15:30']);
  // Needed later than planned, a glaze begun at 15:30 is in time.
  notStarted(plan, 'Warm', '15:30');
  assert.deepEqual(checks(at('15:30')).map(([msg]) => msg), ['Glaze: warm should have started at 15:15']);
  notStarted(plan, 'Warm', '15:40');
  assert.match(checks(at('15:40'))[0][0], /won’t be ready until 15:55\. It’s needed at 15:50 for ham: roast \(glaze\)\./);
  // Needed for the step's start: the minute the roast really began.
  plan.items[0].parts[1].neededFor = need('Roast');
  assert.equal(hm(glaze(at('14:00')).projectedNeeded), '13:50');
});

test('10. Placido doesn\'t offer to push serving back for it, and nothing else moves', () => {
  const { doc, plan, at } = glazeDay(), clock = { today: plan.date, minutes: toMin('15:20') };
  const before = at('15:20');
  notStarted(plan, 'Warm', '15:20');
  const P = at('15:20');
  assert.deepEqual([P.late.length, problems(P).length], [0, 0]);
  assert.equal(proposeFix(doc, plan, clock, P).kind, 'none');
  const times = (X) => X.blocks.filter((b) => b.unit.id !== 'glaze').map((b) => [b.key, b.start, b.end]);
  assert.deepEqual(times(P), times(before));
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['18:00']);
});

test('11. what\'s at stake for its unconfirmed step counts to its moment, and names what it is needed for', () => {
  const stake = (day, time) => { const s = atStake(day.plan, day.at(time)); return s && [s.step.step.id, stakeText(s)]; };
  // Ready 20 minutes early: due at 14:55, with until 15:30 for its 15 minutes.
  const early = glazeDay(20);
  assert.equal(stake(early, '14:55'), null, 'still to do, the minute it is due');
  assert.deepEqual(stake(early, '15:03'), ['Warm', 'If this hasn’t started, start it within 12 mins or it will be late for the ham.']);
  assert.deepEqual(stake(early, '15:14'), ['Warm', 'If this hasn’t started, start it within 1 min or it will be late for the ham.']);
  assert.deepEqual(stake(early, '15:15'), ['Warm', 'If this hasn’t started, start it now or it will be late for the ham.']);
  assert.deepEqual(stake(early, '15:16'), ['Warm', 'If this hasn’t started, it will be 1 min late for the ham.']);
  assert.deepEqual(stake(early, '16:40'), ['Warm', 'If this hasn’t started, it will be 1 hour 25 mins late for the ham.']);
  const s = atStake(early.plan, early.at('15:03'));
  assert.deepEqual([s.course, s.need.step.id, s.need.reminder.id, s.spare, s.late, s.mins], [undefined, 'Roast', 'glaze-at', 12, 0, undefined]);
  // Just in time, it is late from the minute after it was due.
  assert.deepEqual(stake(glazeDay(), '15:20'), ['Warm', 'If this hasn’t started, it will be 5 mins late for the ham.']);
  // Someone answers, and it's settled.
  early.plan.progress.Warm = { state: 'started', startedAt: 895, doneAt: null };
  assert.equal(stake(early, '15:03'), null);
});

test('11a. it takes its place among the other steps at stake by the same minutes, and a part needed for serving reads as before', () => {
  const stake = (day, time) => { const s = atStake(day.plan, day.at(time)); return s && [s.step.step.id, stakeText(s)]; };
  // The roast, with nobody to say it's in, would make the course far later than the glaze would be for the ham.
  const day = glazeDay();
  delete day.plan.progress.Roast;
  assert.deepEqual(stake(day, '15:20'), ['Roast', 'If this hasn’t started, the course at 18:00 will be 1 hour 50 mins late.']);
  // The peas, due at 17:50 for 18:00, against a glaze now needed for the rest at 17:30, due at 17:15.
  const two = glazeDay();
  two.glaze.neededFor = need('Rest');
  two.plan.progress.Roast = { state: 'done', startedAt: 810, doneAt: 1050 };
  two.plan.progress.Rest = { state: 'started', startedAt: 1050, doneAt: null };
  assert.deepEqual(stake(two, '17:52'), ['Warm', 'If this hasn’t started, it will be 37 mins late for the ham.']);
  two.plan.progress.Warm = { state: 'done', startedAt: 1035, doneAt: 1050 };
  assert.deepEqual(stake(two, '17:52'), ['Boil', 'If this hasn’t started, the course at 18:00 will be 2 mins late.']);
  // The same glaze needed for serving counts to the course.
  const serving = glazeDay();
  delete serving.glaze.neededFor;
  serving.plan.progress.Roast = { state: 'done', startedAt: 810, doneAt: 1050 };
  serving.plan.progress.Rest = { state: 'started', startedAt: 1050, doneAt: null };
  assert.deepEqual(stake(serving, '17:46'), ['Warm', 'If this hasn’t started, the course at 18:00 will be 1 min late.']);
  assert.deepEqual(stake(serving, '17:50'), ['Warm', 'If this hasn’t started, the course at 18:00 will be 5 mins late.']);
});

// The late card in cook mode's column: its title, and its line of detail as it is in the page.
const lateCard = (plan, P) => { const m = columnHTML(plan, P).match(/<div [^>]*class="latecard lateband">.*?<h3>([^<]*)<\/h3>(<p class="d">[^<]*<\/p>)/s); return m && [m[1], m[2]]; };

test('11b. answered "Not started", the late card says what it will be late for, in the Next card\'s minutes and with its name', () => {
  const day = glazeDay(), twin = glazeDay(), { plan, at } = day;
  // Nobody has answered: the Next card.
  assert.equal(stakeText(atStake(plan, at('15:20'))), 'If this hasn’t started, it will be 5 mins late for the ham.');
  assert.equal(lateForNeed(at('15:20'), 'Warm'), null, 'not late until someone says it has not started');
  notStarted(plan, 'Warm', '15:20');
  assert.deepEqual(lateCard(plan, at('15:20')), ['Glaze: warm', '<p class="d">Should have started 15:15. This will be 5 mins late for the ham.</p>']);
  // At every minute after, the same minutes and the same name as the Next card of the same day with no answer.
  for (const time of ['15:20', '15:21', '15:40', '16:40', '17:20']) {
    const asked = atStake(twin.plan, twin.at(time)), late = lateForNeed(at(time), 'Warm');
    assert.deepEqual([late.mins, late.need.unit.title, late.need.step.id], [asked.mins, asked.need.unit.title, asked.need.step.id], time);
    assert.equal(lateNeedText(late), stakeText(asked).replace('If this hasn’t started, it', 'This'), time);
  }
  assert.equal(lateCard(plan, at('16:40'))[1], '<p class="d">Should have started 15:15. This will be 1 hour 25 mins late for the ham.</p>');
  // On Plan the late band is as it was.
  assert.equal(cookSlot(plan, at('15:20')).lates[0].stake, 'This will be 5 mins late for the ham.');
});

test('11c. the late card says it only for such a part, only for a step still to do, only while it would be late, and no band says it', () => {
  // Ready 20 minutes early, due at 14:55 and needed at 15:30: late to start, and still in time for the ham.
  const early = glazeDay(20);
  notStarted(early.plan, 'Warm', '15:03');
  assert.deepEqual(lateCard(early.plan, early.at('15:03')), ['Glaze: warm', '<p class="d">Should have started 14:55.</p>']);
  assert.equal(lateForNeed(early.at('15:15'), 'Warm'), null, 'started this minute, it is just in time');
  assert.equal(lateCard(early.plan, early.at('15:16'))[1], '<p class="d">Should have started 14:55. This will be 1 min late for the ham.</p>');
  // Needed later than planned, because the roast went in late: in time again, and the sentence goes.
  early.plan.progress.Roast.startedAt = 840;
  assert.deepEqual(cookSlot(early.plan, early.at('15:16')).lates.map((l) => [l.id, l.says, l.stake]), [['Warm', 'Should have started 14:55', '']]);
  // The same glaze needed for serving: late to start, and it says no more.
  const serving = glazeDay();
  delete serving.glaze.neededFor;
  notStarted(serving.plan, 'Warm', '17:50');
  assert.equal(lateForNeed(serving.at('17:50'), 'Warm'), null);
  // Going, and not finished when it should be: that is another sentence, and it has no second one.
  const going = glazeDay();
  going.plan.progress.Warm = { state: 'started', startedAt: 915, doneAt: null };
  assert.equal(setStop(going.plan, going.at('15:40'), 'Warm', 'started'), 'set');
  const over = going.at('15:40'), slot = cookSlot(going.plan, over);
  assert.deepEqual(slot.lates.map((l) => [l.id, l.over, l.stake]), [['Warm', true, '']]);
  assert.match(lateCard(going.plan, over)[1], /^<p class="d">[^<]*15:30\.<\/p>$/);
  // Two late jobs are one-line bands: no card, and no detail.
  const two = glazeDay();
  two.plan.jobs.push({ id: 'table', name: 'Lay the table', doneBy: '15:00', mins: 10 });
  notStarted(two.plan, 'Warm', '15:20');
  notStarted(two.plan, 'table', '15:20');
  const html = columnHTML(two.plan, two.at('15:20'));
  assert.deepEqual([(html.match(/class="latecard/g) || []).length, (html.match(/class="ckband lateband"/g) || []).length], [0, 2]);
  assert.doesNotMatch(html, /This will be|Should have started/);
  assert.equal(cookSlot(two.plan, two.at('15:20')).blocks.filter((b) => b.late).every((b) => !b.card), true);
});

test('12. editing: setting it, back to "Serving", and removing the step, the reminder or the part it names', () => {
  const set = (plan, raw) => edit.setField(plan, 'part', 'glaze', 'neededFor', raw);
  const { plan, ham, glaze, times } = hamDay();
  set(plan, edit.needValue('Roast'));
  assert.deepEqual(glaze.neededFor, { stepId: 'Roast' });
  set(plan, edit.needValue('Roast', 'glaze-at'));
  assert.deepEqual(glaze.neededFor, { stepId: 'Roast', reminderId: 'glaze-at' });
  assert.equal(times('glaze'), '15:15 → 15:30');
  set(plan, '');
  assert.equal('neededFor' in glaze, false, '"Serving" is said by saying nothing');
  for (const odd of ['{', '7', 'null', '[]', '[7]']) { set(plan, odd); assert.equal('neededFor' in glaze, false, odd); }
  set(plan, { stepId: 'Rest' });
  assert.deepEqual(glaze.neededFor, { stepId: 'Rest' });

  // Removing what it names: the planner takes it as needed for serving at once, and drawing a page takes it away.
  const removals = { reminder: (p) => edit.remove(p, 'reminder', 'glaze-at', 'Roast'), step: (p) => edit.remove(p, 'step', 'Roast'), part: (p) => edit.remove(p, 'part', 'part-Ham') };
  for (const [what, remove] of Object.entries(removals)) {
    const day = hamDay();
    set(day.plan, edit.needValue('Roast', 'glaze-at'));
    remove(day.plan);
    assert.equal(neededFor(day.ham, day.glaze), null, what);
    assert.equal(day.times('glaze'), '17:45 → 18:00', what);
    edit.settleNeeds(day.plan);
    assert.equal('neededFor' in day.glaze, false, what);
  }
  // A step keeps its id when it moves, so the part follows it.
  set(plan, edit.needValue('Roast', 'glaze-at'));
  edit.move(plan, 'step', 'Roast', -1);
  assert.deepEqual(ham.parts[0].steps.map((s) => s.id), ['Roast', 'Prep', 'Rest']);
  assert.equal(times('glaze'), '14:55 → 15:10');
  edit.settleNeeds(plan);
  assert.deepEqual(glaze.neededFor, { stepId: 'Roast', reminderId: 'glaze-at' });
});

test('12a. "Undo changes" puts it back, a copy of the plan keeps it, and so does a plan loaded beside one with its id', () => {
  const { doc, plan, glaze, times } = hamDay();
  const serving = edit.kept(plan, 'about', 'glaze');
  edit.setField(plan, 'part', 'glaze', 'neededFor', edit.needValue('Roast', 'glaze-at'));
  const set = edit.kept(plan, 'about', 'glaze');
  assert.notEqual(set, serving);
  edit.putBack(plan, 'about', 'glaze', serving);
  assert.equal('neededFor' in glaze, false);
  edit.putBack(plan, 'about', 'glaze', set);
  assert.deepEqual(glaze.neededFor, { stepId: 'Roast', reminderId: 'glaze-at' });

  const copy = edit.copyPlan(doc, plan), unit = (p) => timeBlocks(p).units.find((u) => u.id === 'glaze');
  assert.deepEqual([hm(unit(copy).ready), unit(copy).need.step.id], ['15:30', 'Roast']);
  // The same file loaded where a plan has its id, and differs: it goes in beside it, with an id of its own.
  const here = load(serialize(doc)), file = load(serialize(doc));
  here.plans.length = 1;
  file.plans.length = 1;
  here.plans[0].courses[0].servedAt = '19:00';
  const did = addFrom(here, file, '27 Dec 10:00');
  assert.equal(did.added.length, 1);
  const added = here.plans.find((p) => p.id === did.added[0].id);
  assert.notEqual(added.id, 'p');
  assert.deepEqual([hm(unit(added).ready), unit(added).need.reminder.id], ['15:30', 'glaze-at']);
  assert.equal(times('glaze'), '15:15 → 15:30');
});

test('12c. "Undo changes" on a step puts back every "needed for" that named it or one of its reminders when it was opened, where it counts again', () => {
  const { plan, ham, glaze, times } = hamDay(), marmalade = part('marmalade', 'Marmalade', [hand('Melt', 5)]);
  ham.parts.push(marmalade);
  glaze.neededFor = need('Roast', 'glaze-at');
  marmalade.neededFor = need('Roast');
  const was = edit.kept(plan, 'step', 'Roast');
  assert.deepEqual(JSON.parse(was).neededBy, [['glaze', need('Roast', 'glaze-at')], ['marmalade', need('Roast')]]);
  assert.equal('neededBy' in JSON.parse(edit.kept(plan, 'step', 'Rest')), false, 'a step nothing is needed for is kept as it always was');
  // The reminder is removed, and the next draw takes the glaze's "needed for" away. The marmalade's names the step.
  edit.remove(plan, 'reminder', 'glaze-at', 'Roast');
  edit.settleNeeds(plan);
  assert.deepEqual([glaze.neededFor, marmalade.neededFor, times('glaze')], [undefined, need('Roast'), '17:45 → 18:00']);
  assert.notEqual(edit.kept(plan, 'step', 'Roast'), was, 'there is something to undo');
  edit.putBack(plan, 'step', 'Roast', was);
  assert.deepEqual(ham.parts[0].steps[1].reminders.map((r) => r.id), ['glaze-at', 'never']);
  assert.deepEqual([glaze.neededFor, marmalade.neededFor, times('glaze')], [need('Roast', 'glaze-at'), need('Roast'), '15:15 → 15:30']);
  assert.equal(edit.kept(plan, 'step', 'Roast'), was, 'and nothing left to undo');
  assert.equal('neededBy' in ham.parts[0].steps[1], false, 'the step itself gains no field');
  // Put back by hand, with the same id, the reminder alone leaves the glaze on serving until "Undo changes".
  edit.remove(plan, 'reminder', 'glaze-at', 'Roast');
  edit.settleNeeds(plan);
  ham.parts[0].steps[1].reminders.unshift({ id: 'glaze-at', label: 'Glaze', afterMins: 120, everyMins: 30 });
  assert.notEqual(edit.kept(plan, 'step', 'Roast'), was);
  edit.putBack(plan, 'step', 'Roast', was);
  assert.deepEqual(glaze.neededFor, need('Roast', 'glaze-at'));
});

test('12d. what "Undo changes" would put back is left out where it no longer counts', () => {
  const day = hamDay(), { plan, ham, glaze } = day;
  glaze.neededFor = need('Roast', 'glaze-at');
  const was = edit.kept(plan, 'step', 'Roast');
  edit.remove(plan, 'reminder', 'glaze-at', 'Roast');
  edit.settleNeeds(plan);
  // Meanwhile the ham has come to be needed for the glaze: putting the glaze's back would make a loop.
  ham.parts[0].neededFor = need('Warm');
  edit.putBack(plan, 'step', 'Roast', was);
  assert.deepEqual([glaze.neededFor, ham.parts[0].neededFor], [undefined, need('Warm')]);
  assert.equal(neededFor(ham, ham.parts[0]).step.id, 'Warm');
  // A part that has gone is passed over.
  const gone = hamDay();
  gone.glaze.neededFor = need('Roast');
  const kept = edit.kept(gone.plan, 'step', 'Roast');
  edit.remove(gone.plan, 'part', 'glaze');
  edit.putBack(gone.plan, 'step', 'Roast', kept);
  assert.deepEqual(gone.ham.parts.map((p) => p.id), ['part-Ham']);
});

test('12b. a change to it is a change to the plan since the last copy; one that doesn\'t count is none', () => {
  const { doc, plan, glaze } = hamDay();
  doc.lastDownloaded = '2026-12-20T10:00';
  const kept = printsOf(doc);
  assert.deepEqual(changedSince(doc, kept).plans, []);
  glaze.neededFor = need('Roast');
  assert.deepEqual(changedSince(doc, kept).plans, [plan.name]);
  glaze.neededFor = need('Roast', 'glaze-at');
  const withReminder = printsOf(doc);
  glaze.neededFor = need('Roast');
  assert.deepEqual(changedSince(doc, withReminder).plans, [plan.name]);
  // The page would take this one away, so it is no change.
  glaze.neededFor = need('Gone');
  assert.deepEqual(changedSince(doc, kept).plans, []);
});

test('13. schema 7: the migration changes only the number, and what schema 6 saved loads and plans the same', () => {
  const text = fixture('saved-by-schema-6.json'), before = JSON.parse(text), frozen = structuredClone(before);
  assert.equal(before.schema, 6);
  assert.equal(SCHEMA, 7);
  const out = MIGRATIONS[6](before);
  assert.deepEqual(before, frozen, 'expected the migration to leave what it was given alone');
  assert.deepEqual(out, { ...before, schema: 7 });
  assert.equal(MIGRATIONS[6]({ app: 'mise-en-placid', schema: 6, plans: 'none' }).plans, 'none');
  assert.throws(() => load(JSON.stringify({ ...before, plans: 'none' })), /damaged|can’t be read|cannot be read|doesn’t look like/i);

  const doc = load(text), was = JSON.parse(fixture('plans-on-schema-1.json'));
  assert.equal(doc.schema, SCHEMA);
  assert.deepEqual(doc.plans.map((p) => p.id), Object.keys(was));
  for (const plan of doc.plans) assert.deepEqual(JSON.parse(JSON.stringify(oldSnapshot(doc, plan))), was[plan.id], plan.name);
  assert.ok(doc.plans.every((p) => p.items.every((i) => i.parts.every((c) => !('neededFor' in c)))));
  const again = serialize(doc);
  assert.equal(serialize(load(again)), again, 'expected saving it again to change nothing');
  assert.equal(serialize(load(fixtureText)), again, 'expected the prototype\'s v4 export to come to the same document');
  assert.deepEqual({ ...JSON.parse(again), schema: 6 }, before, 'nothing but the number differs from what schema 6 saved');
});

test('13a. a plan with a part needed for another saves and loads as it is', () => {
  const { doc, glaze } = hamDay();
  glaze.neededFor = need('Roast', 'glaze-at');
  const text = serialize(doc), back = load(text);
  assert.deepEqual(back.plans[0].items[0].parts[1].neededFor, { stepId: 'Roast', reminderId: 'glaze-at' });
  assert.equal(serialize(back), text);
  assert.deepEqual(timing(back.plans[0], null).units.map((u) => [u.id, hm(u.ready)]), [['part-Ham', '18:00'], ['glaze', '15:30'], ['part-Peas', '18:00']]);
});
