// A step someone says finished early brings the rest straight after it forward, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { setStop, setWhen, whenOf, dueTimes, confirmAll, notConfirmed } from '../../js/model/progress.js';
import { proposeFix, applyFix, undoFix } from '../../js/model/fix.js';
import { byHand } from '../../js/model/moving.js';
import { setField } from '../../js/model/edit.js';
import { snapshot, restore } from '../../js/model/undo.js';
import { load } from '../../js/model/store.js';
import { isWhole } from '../../js/model/damage.js';
import { hm, toMin as T } from '../../js/model/time.js';
import { OFF_DAY, realDay, meal } from '../helpers.js';

// The calm day. Turkey: roast 10:25 to 13:25, "Rest under foil" to 14:10, then "Carve", a finishing step. It can sit
// for 30 minutes. Bread sauce: "Infuse" 12:25 to 12:45, "Leave to infuse" to 13:45, then "Warm", all in one part.
function day() {
  const d = realDay(), P = d.at('09:00'), id = (...of) => d.block(P, ...of).step.id;
  const ids = { roast: id('Turkey', null, 'oven'), rest: id('Turkey', 'Rest under foil'), carve: id('Turkey', 'Carve'),
    infuse: id('Bread sauce', 'Infuse the milk with onion and cloves'), leave: id('Bread sauce', 'Leave to infuse'), warm: id('Bread sauce', 'Warm, then stir in the crumbs'),
    parboil: id('Roast potatoes', 'Parboil'), mix: id('Stuffing balls', 'Mix and roll'), balls: id('Stuffing balls', null, 'oven') };
  const stop = (time, key, to) => assert.equal(setStop(d.plan, d.at(time), ids[key], to), 'set', `${key} to ${to} at ${time}`);
  const of = (P2, key) => P2.blocks.find((b) => b.step.id === ids[key]);
  // "12:45–14:10 started": when a step is, and how it stands. A "?" marks one that's only assumed.
  const says = (time, key) => { const b = of(d.at(time), key); return `${hm(b.start)}–${hm(b.end)} ${b.state}${b.implicit ? '?' : ''}`; };
  const row = (time, key) => hm(dueTimes(d.at(time)).get(ids[key]));
  const checks = (time, about = 'Turkey') => d.at(time).issues.filter((i) => i.lvl === 'warn' && i.msg.startsWith(about + ' is ready')).map((i) => i.msg);
  // The turkey in at 10:25 and out at `out`, said at those times.
  const roasted = (out) => { stop('10:25', 'roast', 'started'); stop(out, 'roast', 'done'); };
  return { ...d, ids, stop, of, says, row, checks, roasted };
}
// Every step but those named: "key start–end".
const others = (P, ids, but) => P.blocks.filter((b) => !but.some((k) => ids[k] === b.step.id)).map((b) => `${b.key} ${hm(b.start)}–${hm(b.end)}`);

test('the turkey out at 12:45, not 13:25: its rest starts then and ends at 14:10 as it was going to', () => {
  const d = day(), going = day();
  assert.equal(d.says('12:44', 'rest'), '13:25–14:10 notStarted');
  d.roasted('12:45');
  assert.equal(d.says('12:50', 'roast'), '10:25–12:45 done');
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started?');
  assert.equal(d.row('12:50', 'rest'), '12:45', 'the row is at its new time');
  assert.equal(d.says('12:50', 'carve'), '14:10–14:25 notStarted');
  assert.equal(d.of(d.at('12:50'), 'rest').dur, 85);
  assert.equal(d.says('14:11', 'rest'), '12:45–14:10 done?', 'over at the time it was always going to end');
  // Beside the same day with the turkey still in: no other step is at another time.
  going.stop('10:25', 'roast', 'started');
  for (const time of ['12:50', '13:30', '14:20']) assert.deepEqual(others(d.at(time), d.ids, ['roast', 'rest']), others(going.at(time), going.ids, ['roast', 'rest']), `at ${time}`);
});

test('only a rest moves up: a step of any other kind keeps its time', () => {
  const d = day();
  d.stop('12:05', 'mix', 'started');
  d.stop('12:30', 'mix', 'done');
  assert.equal(d.says('12:31', 'mix'), '12:05–12:30 done');
  assert.equal(d.says('12:31', 'balls'), '12:45–13:20 notStarted', 'the oven step after it stays where the plan has it');
  // A rest in the middle of a part moves up, and the step after it stays.
  d.stop('12:25', 'infuse', 'started');
  d.stop('12:35', 'infuse', 'done');
  assert.equal(d.says('12:40', 'leave'), '12:35–13:45 started?');
  assert.equal(d.says('12:40', 'warm'), '13:45–14:00 notStarted');
});

test('a finish corrected to another time takes the rest with it', () => {
  const d = day();
  d.roasted('12:45');
  assert.ok(setWhen(d.plan, d.at('12:50'), d.ids.roast, T('12:30')));
  assert.equal(d.says('12:50', 'rest'), '12:30–14:10 started?');
  assert.equal(d.row('12:50', 'rest'), '12:30');
  // Finished when the plan had it, and then said to have been earlier.
  const later = day();
  later.roasted('13:25');
  assert.equal(later.says('13:31', 'rest'), '13:25–14:10 started?');
  assert.ok(setWhen(later.plan, later.at('13:31'), later.ids.roast, T('13:10')));
  assert.equal(later.says('13:31', 'rest'), '13:10–14:10 started?');
  // And back again: a finish can be put later, up to now.
  assert.ok(setWhen(later.plan, later.at('13:31'), later.ids.roast, T('13:25')));
  assert.equal(later.says('13:31', 'rest'), '13:25–14:10 started?');
  assert.equal(later.row('13:31', 'rest'), '13:25');
});

test('a roast finished on time moves nothing up', () => {
  const d = day();
  d.roasted('13:25');
  assert.equal(d.says('13:26', 'rest'), '13:25–14:10 started?');
  assert.equal(d.row('13:26', 'rest'), '13:25');
  assert.deepEqual(d.checks('13:26'), []);
  assert.equal(d.of(d.at('13:26'), 'rest').until, undefined);
});

test('a step only assumed finished brings nothing forward', () => {
  // Never ticked: taken to have gone to plan.
  const d = day();
  assert.equal(d.says('13:40', 'roast'), '10:25–13:25 done?');
  assert.equal(d.says('13:40', 'rest'), '13:25–14:10 started?');
  // Started early and never ticked as finished: it's assumed to have ended early too, and the rest stays put.
  const early = day();
  early.stop('10:15', 'roast', 'started');
  assert.equal(early.says('13:20', 'roast'), '10:15–13:15 done?');
  assert.equal(early.says('13:20', 'rest'), '13:25–14:10 notStarted');
  assert.equal(early.row('13:20', 'rest'), '13:25');
  // Someone confirms it: now they have said so.
  early.stop('13:20', 'roast', 'done');
  assert.equal(early.says('13:20', 'rest'), '13:15–14:10 started?');
});

test('a finish worked out from a later tick brings nothing forward, so a tick never moves its own row', () => {
  const d = day();
  d.stop('13:10', 'rest', 'started');
  assert.deepEqual(d.plan.progress[d.ids.roast], { state: 'done', startedAt: T('10:25'), doneAt: T('13:10'), settled: true });
  assert.equal(d.row('13:10', 'rest'), '13:25', 'the row that was ticked keeps its time');
  // Back to "Not started": nobody said when the roast finished, so the rest is still where the plan has it.
  d.stop('13:12', 'rest', 'notStarted');
  assert.equal(d.says('13:12', 'rest'), '13:25–14:10 notStarted');
  // Once someone says when the roast finished, it counts.
  assert.ok(setWhen(d.plan, d.at('13:12'), d.ids.roast, T('13:05')));
  assert.equal(d.plan.progress[d.ids.roast].settled, undefined);
  assert.equal(d.says('13:12', 'rest'), '13:05–14:10 started?');
});

test('a rest ticked as going before its time lasts until it was due to end, and its row stays put', () => {
  const d = day();
  d.stop('13:10', 'rest', 'started');
  assert.equal(d.says('13:10', 'rest'), '13:10–14:10 started');
  assert.equal(d.row('13:10', 'rest'), '13:25');
  assert.equal(d.says('13:10', 'carve'), '14:10–14:25 notStarted');
  assert.equal(d.says('14:11', 'rest'), '13:10–14:10 done?', 'left alone, it is assumed finished when it was always going to be');
  // Unticked before its time, it is as the plan has it; ticked again, it runs from then to the same end.
  d.stop('13:12', 'rest', 'notStarted');
  assert.equal(d.plan.progress[d.ids.rest], undefined);
  assert.equal(d.says('13:12', 'rest'), '13:25–14:10 notStarted');
  assert.equal(d.row('13:12', 'rest'), '13:25');
  d.stop('13:15', 'rest', 'started');
  assert.equal(d.says('13:15', 'rest'), '13:15–14:10 started');
  assert.equal(d.row('13:15', 'rest'), '13:25');
  // Finished by hand, "as planned" is 14:10; going again, it is still to 14:10.
  d.stop('13:40', 'rest', 'done');
  assert.equal(d.says('13:40', 'rest'), '13:15–13:40 done');
  assert.equal(whenOf(d.plan, d.at('13:40'), d.ids.rest).planned, T('14:10'));
  d.stop('13:41', 'rest', 'started');
  assert.equal(d.says('13:41', 'rest'), '13:15–14:10 started');
  // Its start said to have been earlier still: the end holds.
  assert.ok(setWhen(d.plan, d.at('13:41'), d.ids.rest, T('13:00')));
  assert.equal(d.says('13:41', 'rest'), '13:00–14:10 started');
});

test('a rest ticked as going on time or late is as long as its step says', () => {
  const onTime = day();
  onTime.stop('13:25', 'rest', 'started');
  assert.equal(onTime.says('13:25', 'rest'), '13:25–14:10 started');
  const late = day();
  late.stop('13:28', 'rest', 'notStarted');
  late.stop('13:32', 'rest', 'started');
  assert.equal(late.says('13:32', 'rest'), '13:32–14:17 started');
  assert.equal(late.of(late.at('13:32'), 'rest').until, undefined);
  // Said to be to do after its time and then started: late, so its own 45 minutes.
  const again = day();
  again.stop('13:10', 'rest', 'started');
  again.stop('13:30', 'rest', 'notStarted');
  assert.equal(again.says('13:30', 'rest'), '13:30–14:15 notStarted');
  again.stop('13:33', 'rest', 'started');
  assert.equal(again.says('13:33', 'rest'), '13:33–14:18 started');
  // A roast only assumed finished, with the rest not ticked, brings nothing forward.
  const assumed = day();
  assert.equal(assumed.says('13:20', 'rest'), '13:25–14:10 notStarted');
  assert.equal(assumed.says('13:40', 'rest'), '13:25–14:10 started?');
});

test('a rest ticked as going so early that the food waits too long is worth checking', () => {
  const d = day();
  d.stop('12:45', 'rest', 'started');
  assert.equal(d.says('12:45', 'rest'), '12:45–14:10 started');
  assert.deepEqual(d.checks('12:50'), ['Turkey is ready 40 mins before it\'s needed but only holds for 30']);
  assert.deepEqual(d.at('12:50').issues.find((i) => i.msg.startsWith('Turkey is ready')).ids, [d.of(d.at('12:50'), 'rest').key]);
  assert.deepEqual(d.checks('14:11'), [], 'gone once the rest is over');
  for (const [at, flagged] of [['12:50', true], ['12:51', false], ['13:10', false]]) {
    const x = day();
    x.stop(at, 'rest', 'started');
    assert.equal(x.checks('13:22').length, flagged ? 1 : 0, `going at ${at}`);
  }
  // In the middle of a part it is never flagged, however early.
  const mid = day(), part = mid.plan.items.find((i) => i.name === 'Bread sauce').parts[0];
  part.holdMins = 0;
  part.readyEarlyMins = 0;
  mid.stop('12:30', 'leave', 'started');
  assert.equal(mid.says('12:31', 'leave'), '12:30–14:15 started', 'with nothing to spare its plan is half an hour later, and it still runs to its end');
  assert.deepEqual(mid.checks('12:31', 'Bread sauce'), []);
});

test('the rest ticked by hand keeps its times, and "Not started" and Undo put it back', () => {
  const d = day();
  d.roasted('12:45');
  const was = snapshot(d.plan);
  d.stop('12:50', 'rest', 'started');
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started', 'confirmed at the times it was assumed to have');
  assert.equal(d.row('12:50', 'rest'), '12:45');
  assert.equal(d.says('14:11', 'rest'), '12:45–14:10 done?', 'and it is over when it was going to be');
  // Finished by hand: at that time, and "as planned" is the end it was going to have.
  d.stop('13:50', 'rest', 'done');
  assert.equal(d.says('13:50', 'rest'), '12:45–13:50 done');
  assert.equal(whenOf(d.plan, d.at('13:50'), d.ids.rest).planned, T('14:10'));
  // "Going" again: still going until 14:10.
  d.stop('13:55', 'rest', 'started');
  assert.equal(d.says('13:55', 'rest'), '12:45–14:10 started');
  assert.deepEqual(d.plan.progress[d.ids.rest], { state: 'started', startedAt: T('12:45'), doneAt: null }, 'its time isn’t up, so nobody has had to say it is still going');
  // "Not started": it's late from when it could have started, and takes what's left of the time it had.
  d.stop('13:00', 'rest', 'notStarted');
  const late = d.of(d.at('13:00'), 'rest');
  assert.equal(`${hm(late.start)}–${hm(late.end)} ${late.state} ${late.late} ${hm(late.due)}`, '13:00–14:10 notStarted true 12:45');
  assert.equal(d.says('13:40', 'rest'), '13:40–14:25 notStarted', 'never shorter than the step says');
  restore(d.plan, was);
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started?');
});

test('a rest that now holds the food too long is worth checking, until it is over', () => {
  const d = day();
  d.roasted('12:45');
  const said = 'Turkey is ready 40 mins before it\'s needed but only holds for 30';
  assert.deepEqual(d.checks('12:50'), [said]);
  assert.deepEqual(d.at('12:50').issues.find((i) => i.msg === said).ids, [d.of(d.at('12:50'), 'rest').key], 'it is the rest’s own row that says so');
  assert.deepEqual(d.checks('14:09'), [said]);
  assert.deepEqual(d.checks('14:11'), [], 'gone once the rest is over');
  d.stop('13:30', 'rest', 'done');
  assert.deepEqual(d.checks('13:30'), [], 'and once someone says it is');
  // 5 minutes over what it can sit for is the least that counts: 35 minutes early, with 30 to sit.
  for (const [out, flagged] of [['12:50', true], ['12:51', false], ['12:55', false], ['13:20', false]]) {
    const x = day();
    x.roasted(out);
    assert.equal(x.checks('13:22').length, flagged ? 1 : 0, `out at ${out}`);
  }
  // Its own "ready early" minutes count too: 20 early and 15 to spare is 35.
  const more = day(), part = more.plan.items.find((i) => i.name === 'Turkey').parts[0];
  part.readyEarlyMins = 15;
  more.stop('10:10', 'roast', 'started');
  more.stop('12:50', 'roast', 'done');
  assert.equal(more.says('12:55', 'rest'), '12:50–13:55 started?');
  assert.deepEqual(more.checks('12:55'), ['Turkey is ready 35 mins before it\'s needed but only holds for 30']);
});

test('a rest in the middle of a part is never flagged for holding too long', () => {
  const d = day(), part = d.plan.items.find((i) => i.name === 'Bread sauce').parts[0];
  part.holdMins = 0;
  part.readyEarlyMins = 0;
  d.stop('12:55', 'infuse', 'started');
  d.stop('13:00', 'infuse', 'done');
  assert.equal(d.says('13:05', 'leave'), '13:00–14:15 started?');
  assert.deepEqual(d.checks('13:05', 'Bread sauce'), []);
});

test('the last of the finishing steps is checked like the last of a part', () => {
  const { doc, plan } = meal([['Pie', '14:00', [['Bake', 'oven', 60]], { finish: [['Glaze', 'handsOn', 10], ['Settle', 'rest', 10]] }]]);
  const clock = (time) => ({ today: plan.date, minutes: T(time) }), at = (time) => compute(doc, plan, clock(time));
  setStop(plan, at('13:40'), 'Glaze', 'started');
  setStop(plan, at('13:44'), 'Glaze', 'done');
  const settle = at('13:45').blocks.find((b) => b.step.id === 'Settle');
  assert.equal(`${hm(settle.start)}–${hm(settle.end)}`, '13:44–14:00');
  assert.deepEqual(at('13:45').issues.filter((i) => i.lvl === 'warn').map((i) => i.msg), ['Pie is ready 6 mins before it\'s needed but only holds for 0']);
});

/* ---------- the meal moves ---------- */

const serveAt = (d, time, at) => byHand(d.doc, d.plan, d.clock(time), () => { setField(d.plan, 'course', 'main', 'servedAt', at); });
// Parboiling said to be not started at `time`, so that the potatoes are late and Placido has something to fix.
function placido(d, time) {
  d.stop(time, 'parboil', 'notStarted');
  const fix = proposeFix(d.doc, d.plan, d.clock(time));
  assert.equal(fix.kind, 'push', 'expected Placido to move the meal');
  applyFix(d.plan, fix, d.at(time));
  return fix;
}

for (const [route, move] of [['by hand', (d, time) => serveAt(d, time, '14:50')], ['by Placido’s fix', placido]]) {
  test(`the meal moved ${route} during the longer rest: it neither stretches nor starts again`, () => {
    const d = day();
    d.roasted('12:45');
    assert.equal(d.says('13:20', 'rest'), '12:45–14:10 started?');
    move(d, '13:20');
    assert.notEqual(d.plan.courses[0].servedAt, '14:30');
    assert.equal(d.says('13:20', 'rest'), '12:45–14:10 started?');
    assert.equal(d.row('13:20', 'rest'), '12:45');
    assert.equal(d.says('13:20', 'roast'), '10:25–12:45 done');
    assert.ok(T(d.says('13:20', 'carve').slice(0, 5)) > T('14:10'), 'the carving moves with the meal');
    assert.equal(d.says('14:11', 'rest'), '12:45–14:10 done?');
    // Confirmed afterwards, it keeps the end it had.
    d.stop('13:25', 'rest', 'started');
    assert.equal(d.says('13:25', 'rest'), '12:45–14:10 started');
    d.stop('13:30', 'rest', 'notStarted');
    d.stop('13:31', 'rest', 'started');
    assert.equal(d.says('13:31', 'rest'), `13:31–${d.says('13:31', 'carve').slice(0, 5)} started`, 'said to be to do and then started afresh, it runs to the end the plan has now');
  });

  test(`the meal moved ${route} with the longer rest confirmed, and after it is over`, () => {
    const d = day();
    d.roasted('12:45');
    d.stop('12:50', 'rest', 'started');
    move(d, '13:20');
    assert.equal(d.says('13:20', 'rest'), '12:45–14:10 started');
    assert.equal(d.plan.progress[d.ids.rest].until, T('14:10'));
    assert.equal(d.says('14:11', 'rest'), '12:45–14:10 done?');
    // The roast's finish corrected after that: the rest's row keeps its time, and its planned end is still 14:10.
    assert.ok(setWhen(d.plan, d.at('13:21'), d.ids.roast, T('12:30')));
    d.stop('13:50', 'rest', 'done');
    assert.equal(d.row('13:50', 'rest'), '12:45');
    assert.equal(whenOf(d.plan, d.at('13:50'), d.ids.rest).planned, T('14:10'));
    const over = day();
    over.roasted('12:45');
    assert.equal(over.says('14:12', 'rest'), '12:45–14:10 done?');
    move(over, '14:12');
    assert.notEqual(over.plan.courses[0].servedAt, '14:30');
    assert.equal(over.says('14:12', 'rest'), '12:45–14:10 done?');
    assert.equal(over.says('14:12', 'roast'), '10:25–12:45 done');
  });
}

test('the meal moved before the roast is out: finished early after that, the rest runs to its new end', () => {
  const d = day();
  d.stop('10:25', 'roast', 'started');
  serveAt(d, '12:00', '14:50');
  assert.equal(d.says('12:00', 'rest'), '13:45–14:30 notStarted');
  d.stop('12:45', 'roast', 'done');
  assert.equal(d.says('12:50', 'rest'), '12:45–14:30 started?');
  // Out when it was always going to be, it is not early, whatever the plan has moved to since.
  const onTime = day();
  onTime.stop('10:25', 'roast', 'started');
  serveAt(onTime, '12:00', '14:50');
  onTime.stop('13:25', 'roast', 'done');
  assert.equal(onTime.says('13:26', 'rest'), '13:45–14:30 notStarted');
});

test('a meal moved later makes no finished step look early', () => {
  const d = day();
  d.roasted('13:25');
  d.stop('13:26', 'rest', 'started');
  const before = d.at('13:30').blocks.filter((b) => b.state !== 'notStarted').map((b) => `${b.key} ${hm(b.start)}–${hm(b.end)} ${b.state}`);
  serveAt(d, '13:30', '15:10');
  assert.deepEqual(d.at('13:30').blocks.filter((b) => b.state !== 'notStarted').map((b) => `${b.key} ${hm(b.start)}–${hm(b.end)} ${b.state}`), before);
  // And with nothing confirmed but the roast.
  const bare = day();
  bare.roasted('13:25');
  serveAt(bare, '13:30', '15:10');
  assert.equal(bare.says('13:30', 'rest'), '13:25–14:10 started?');
});

test('a rest that began on time before the meal moved later is not early, even with no end kept on its tick', () => {
  // As a version of the app from before `until` leaves a tick: when it was due, and nothing else.
  const d = day();
  d.plan.progress[d.ids.roast] = { state: 'done', startedAt: T('10:25'), doneAt: T('13:25'), due: T('10:25') };
  d.plan.progress[d.ids.rest] = { state: 'started', startedAt: T('13:25'), doneAt: null, due: T('13:25') };
  d.plan.courses[0].servedAt = '14:50';
  assert.equal(d.says('13:30', 'rest'), '13:25–14:10 started');
  assert.equal(d.row('13:30', 'rest'), '13:25');
});

test('a meal moved earlier takes the longer rest’s end with it, down to the length the step gives', () => {
  const d = day();
  d.roasted('12:45');
  serveAt(d, '13:00', '14:10');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:50 started?');
  serveAt(d, '13:00', '13:30');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:30 started?', 'never shorter than 45 minutes');
  serveAt(d, '13:00', '15:00');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:30 started?', 'and moved later again, it does not stretch');
  // The same for one someone confirmed, and for one ticked as going before its time.
  for (const [name, begin, start] of [['confirmed', (x) => { x.roasted('12:45'); x.stop('12:50', 'rest', 'started'); }, '12:45'], ['ticked early', (x) => x.stop('12:55', 'rest', 'started'), '12:55']]) {
    const x = day();
    begin(x);
    assert.equal(x.says('13:00', 'rest'), `${start}–14:10 started`, name);
    serveAt(x, '13:00', '14:10');
    assert.equal(x.says('13:00', 'rest'), `${start}–13:50 started`, name);
    serveAt(x, '13:00', '15:00');
    assert.equal(x.says('13:00', 'rest'), `${start}–13:50 started`, `${name}: moved later again, it does not stretch`);
    assert.equal(x.row('13:00', 'rest'), name === 'confirmed' ? '12:45' : '13:25');
  }
});

// Each way a rest can have begun early: brought forward and only assumed, brought forward and confirmed, and ticked
// as going by hand. start: when it began.
const BEGUN = [
  ['brought forward', (d) => d.roasted('12:45'), '12:45', '?'],
  ['brought forward and confirmed', (d) => { d.roasted('12:45'); d.stop('12:50', 'rest', 'started'); }, '12:45', ''],
  ['ticked as going early', (d) => d.stop('12:55', 'rest', 'started'), '12:55', ''],
];

for (const [name, begin, start, mark] of BEGUN) {
  test(`undoing Placido’s fix puts the end of a rest ${name} back to what it was`, () => {
    const d = day();
    begin(d);
    const was = d.says('13:20', 'rest'), ticks = structuredClone(d.plan.progress[d.ids.rest] ?? null);
    assert.equal(was, `${start}–14:10 started${mark}`);
    placido(d, '13:20');
    assert.notEqual(d.plan.courses[0].servedAt, '14:30');
    assert.equal(d.says('13:20', 'rest'), was, 'the fix moves the meal and not the rest');
    undoFix(d.doc, d.plan, d.clock('13:21'));
    assert.equal(d.plan.courses[0].servedAt, '14:30');
    assert.equal(d.says('13:21', 'rest'), was);
    assert.deepEqual(d.plan.progress[d.ids.rest] ?? null, ticks, 'its tick is as it was before the fix, with nothing held on it');
  });

  // A meal first moved earlier by hand, which brings the rest's end in; then the fix and its Undo.
  test(`undoing Placido’s fix after the meal was moved earlier: a rest ${name} ends when it did before the fix`, () => {
    const d = day();
    begin(d);
    serveAt(d, '13:00', '14:15');
    const was = d.says('13:20', 'rest');
    assert.equal(was, `${start}–13:55 started${mark}`);
    placido(d, '13:20');
    assert.equal(d.says('13:20', 'rest'), was);
    undoFix(d.doc, d.plan, d.clock('13:21'));
    assert.equal(d.plan.courses[0].servedAt, '14:15');
    assert.equal(d.says('13:21', 'rest'), was);
  });
}

test('undoing Placido’s fix keeps a tick made on the rest since, with the end it had', () => {
  const d = day();
  d.roasted('12:45');
  placido(d, '13:20');
  d.stop('13:22', 'rest', 'started');
  assert.equal(d.says('13:22', 'rest'), '12:45–14:10 started');
  undoFix(d.doc, d.plan, d.clock('13:23'));
  assert.equal(d.plan.courses[0].servedAt, '14:30');
  assert.equal(d.says('13:23', 'rest'), '12:45–14:10 started');
});

test('undoing a tick puts the rest back as it was, whichever tick stretched it', () => {
  // The roast said to be finished early, then that tick undone: the rest is where the plan has it.
  const d = day();
  d.stop('10:25', 'roast', 'started');
  let was = snapshot(d.plan);
  d.stop('12:45', 'roast', 'done');
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started?');
  restore(d.plan, was);
  assert.equal(d.says('12:50', 'rest'), '13:25–14:10 notStarted');
  // The rest ticked as going early, then that tick undone: the roast is no longer settled either.
  const x = day();
  was = snapshot(x.plan);
  x.stop('13:10', 'rest', 'started');
  assert.equal(x.says('13:10', 'rest'), '13:10–14:10 started');
  restore(x.plan, was);
  assert.deepEqual(x.plan.progress, {});
  assert.equal(x.says('13:10', 'rest'), '13:25–14:10 notStarted');
});

test('"All went to plan" confirms a longer rest at the times it has', () => {
  const d = day();
  d.roasted('12:45');
  assert.ok(notConfirmed(d.at('12:50')).some((x) => x.step?.id === d.ids.rest));
  confirmAll(d.plan, d.at('12:50'));
  assert.deepEqual(d.plan.progress[d.ids.rest], { state: 'started', startedAt: T('12:45'), doneAt: null });
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started');
});

// The turkey went in 10 minutes early, at 10:15, and nobody said it came out: at 13:20 it's taken to have, at 13:15.
test('"All went to plan" brings no rest forward, so it leaves nothing to confirm', () => {
  const d = day();
  d.stop('10:15', 'roast', 'started');
  assert.equal(d.says('13:20', 'roast'), '10:15–13:15 done?');
  assert.ok(notConfirmed(d.at('13:20')).length > 1);
  confirmAll(d.plan, d.at('13:20'));
  assert.deepEqual(notConfirmed(d.at('13:20')), []);
  assert.equal(d.says('13:20', 'roast'), '10:15–13:15 done');
  assert.equal(d.says('13:20', 'rest'), '13:25–14:10 notStarted');
  assert.equal(d.row('13:20', 'rest'), '13:25');
  assert.equal(d.plan.progress[d.ids.roast].settled, true);
  // The rest is still to do a minute before its own time.
  assert.equal(d.says('13:24', 'rest'), '13:25–14:10 notStarted');
  // Someone then says when it came out: that does bring the rest forward.
  setWhen(d.plan, d.at('13:21'), d.ids.roast, T('13:10'));
  assert.equal(d.says('13:21', 'rest'), '13:10–14:10 started?');
  // Confirmed by its own stop, not by the button, the same finish is someone saying so.
  const own = day();
  own.stop('10:15', 'roast', 'started');
  own.stop('13:20', 'roast', 'done');
  assert.equal(own.says('13:20', 'roast'), '10:15–13:15 done');
  assert.equal(own.says('13:20', 'rest'), '13:15–14:10 started?');
});

/* ---------- a rehearsal, and a saved plan ---------- */

test('in a rehearsal the rest moves up in the same way, and nothing of the day changes', () => {
  const { doc, plan, ids } = day();
  const at = (time) => { plan.rehearsalTime = T(time); return compute(doc, plan, OFF_DAY); };
  const rest = (P) => { const b = P.blocks.find((x) => x.step.id === ids.rest); return `${hm(b.start)}–${hm(b.end)} ${b.state} ${b.unconfirmed}`; };
  setStop(plan, at('10:25'), ids.roast, 'started');
  setStop(plan, at('12:45'), ids.roast, 'done');
  assert.equal(rest(at('12:45')), '12:45–14:10 started false');
  assert.equal(at('12:45').issues.filter((i) => i.msg.startsWith('Turkey is ready')).length, 1);
  assert.equal(rest(at('14:10')), '12:45–14:10 done false');
  assert.deepEqual(plan.progress, {});
  // Moved by Placido in a rehearsal, it holds as it does on the day.
  setStop(plan, at('13:20'), ids.parboil, 'notStarted');
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.equal(fix.kind, 'push');
  applyFix(plan, fix, at('13:20'));
  assert.equal(rest(at('13:20')), '12:45–14:10 started false');
});

// The calm day with no "now" of its own: in a rehearsal, where `at` sets the time, or on another day, where the ticks
// are the day's own and `at` only looks. move: the main's serving time changed by hand.
function away(rehearsing) {
  const d = day(), { doc, plan, ids } = d;
  const at = (time) => { if (rehearsing) plan.rehearsalTime = T(time); return compute(doc, plan, OFF_DAY); };
  const tick = (time, key, to) => (rehearsing ? assert.equal(setStop(plan, at(time), ids[key], to), 'set') : d.stop(time, key, to));
  const says = (time, key) => { const b = at(time).blocks.find((x) => x.step.id === ids[key]); return `${hm(b.start)}–${hm(b.end)} ${b.state}${b.implicit ? '?' : ''}`; };
  const row = (time, key) => hm(dueTimes(at(time)).get(ids[key]));
  const checks = (time) => at(time).issues.filter((i) => i.lvl === 'warn' && i.msg.startsWith('Turkey is ready')).map((i) => i.msg);
  const move = (to) => byHand(doc, plan, OFF_DAY, () => setField(plan, 'course', 'main', 'servedAt', to));
  return { ...d, at, tick, says, row, checks, move };
}
const HELD_40 = ["Turkey is ready 40 mins before it's needed but only holds for 30"];

for (const [where, rehearsing, going, todo] of [['in a rehearsal', true, 'started?', 'notStarted'], ['on another day', false, 'notStarted', 'notStarted']]) {
  test(`${where}, the meal moved by hand makes no step that finished on time early`, () => {
    const d = away(rehearsing);
    d.tick('10:25', 'roast', 'started');
    d.tick('13:25', 'roast', 'done');
    assert.equal(d.says('13:30', 'rest'), `13:25–14:10 ${going}`);
    // Later: the rest nobody ticked moves with the plan, at its own length, and nothing is said about the turkey.
    d.move('15:10');
    assert.equal(d.says('13:30', 'roast'), '10:25–13:25 done');
    assert.equal(d.says('13:30', 'rest'), `14:05–14:50 ${todo}`);
    assert.deepEqual(d.checks('13:30'), []);
    d.move('14:30');
    assert.equal(d.says('13:30', 'rest'), `13:25–14:10 ${going}`);
    // Earlier: it can't start before the turkey is out, and is no longer for that.
    d.move('14:10');
    assert.equal(d.says('13:30', 'rest'), `13:25–14:10 ${going}`);
    assert.deepEqual(d.checks('13:30'), []);
  });

  test(`${where}, the meal moved by hand neither lengthens nor restarts a rest brought forward`, () => {
    const d = away(rehearsing);
    d.tick('10:25', 'roast', 'started');
    d.tick('12:45', 'roast', 'done');
    assert.equal(d.says('13:00', 'rest'), `12:45–14:10 ${going}`);
    assert.deepEqual(d.checks('13:00'), HELD_40);
    d.move('15:10');
    assert.equal(d.says('13:00', 'rest'), `12:45–14:10 ${going}`);
    assert.deepEqual(d.checks('13:00'), HELD_40, 'still 40 minutes, not 80');
    d.move('14:30');
    assert.equal(d.says('13:00', 'rest'), `12:45–14:10 ${going}`);
    // Earlier, its end comes in with the meal, and doesn't go back out.
    d.move('14:10');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:50 ${going}`);
    d.move('14:30');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:50 ${going}`);
    d.move('15:10');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:50 ${going}`);
  });
}

for (const [where, rehearsing, going] of [['in a rehearsal', true, 'started?'], ['on another day', false, 'notStarted']]) {
  test(`${where}, a rest brought in as far as its own minutes does not grow when the meal moves later again`, () => {
    const d = away(rehearsing);
    d.tick('10:25', 'roast', 'started');
    d.tick('12:45', 'roast', 'done');
    d.at('13:00');
    d.move('14:10');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:50 ${going}`);
    d.move('13:50');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:30 ${going}`, 'its own 45 minutes');
    d.move('14:30');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:30 ${going}`);
    d.move('15:10');
    assert.equal(d.says('13:00', 'rest'), `12:45–13:30 ${going}`);
    assert.deepEqual(d.checks('13:00'), []);
  });
}

test('in a rehearsal, a rest someone ticked as going keeps its end when the meal is moved by hand: on time, and before its time', () => {
  const on = away(true);
  on.tick('10:25', 'roast', 'started');
  on.tick('13:25', 'roast', 'done');
  on.tick('13:25', 'rest', 'started');
  on.move('15:10');
  assert.equal(on.says('13:30', 'rest'), '13:25–14:10 started');
  assert.deepEqual(on.checks('13:30'), []);
  const early = away(true);
  early.tick('10:25', 'roast', 'started');
  early.tick('13:10', 'rest', 'started');
  assert.equal(early.says('13:15', 'rest'), '13:10–14:10 started');
  early.move('15:10');
  assert.equal(early.says('13:15', 'rest'), '13:10–14:10 started');
  early.move('14:10');
  assert.equal(early.says('13:15', 'rest'), '13:10–13:55 started', 'never less than its own 45 minutes');
});

test('after a move by hand in a rehearsal, a step someone ticked keeps its row’s time, and a step nobody ticked moves with the plan', () => {
  const d = away(true);
  d.tick('10:25', 'roast', 'started');
  assert.deepEqual([d.row('13:00', 'roast'), d.row('13:00', 'infuse'), d.row('13:00', 'parboil'), d.row('13:00', 'rest')], ['10:25', '12:25', '12:55', '13:25']);
  assert.equal(d.says('13:00', 'infuse'), '12:25–12:45 done?');
  d.move('15:10');
  // The turkey's row and its bar are where they were. What nobody ticked is 40 minutes later, begun or not: the
  // infusing that was taken to have finished is to do again.
  assert.equal(d.row('13:00', 'roast'), '10:25');
  assert.equal(d.says('13:00', 'roast'), '10:25–13:25 started');
  assert.deepEqual([d.row('13:00', 'infuse'), d.row('13:00', 'parboil')], ['13:05', '13:35']);
  assert.equal(d.says('13:00', 'infuse'), '13:05–13:25 notStarted');
  // Its rest, which nobody ticked, moves too, at its own length.
  assert.equal(d.says('13:00', 'rest'), '14:05–14:50 notStarted');
  // Only what someone ticked is written down: the turkey, and the step before it that its tick settled.
  assert.deepEqual(Object.values(d.plan.rehearsalProgress).map((x) => [hm(x.due), x.state, !!x.assumed]).sort(), [['10:05', 'done', false], ['10:25', 'started', false]]);
  assert.deepEqual(d.plan.progress, {});
});

/* ---------- the finish changes after the plan has moved ---------- */

// The calm day on its own day or in a rehearsal, with one way in each to tick, to look and to change the plan.
function either(rehearsing) {
  const d = rehearsing ? away(true) : day(), { doc, plan, ids } = d;
  const clock = (time) => (rehearsing ? OFF_DAY : d.clock(time)), tick = rehearsing ? d.tick : d.stop;
  const move = (time, to) => { d.at(time); byHand(doc, plan, clock(time), () => setField(plan, 'course', 'main', 'servedAt', to)); };
  const fix = (time) => { tick(time, 'parboil', 'notStarted'); const f = proposeFix(doc, plan, clock(time)); assert.equal(f.kind, 'push'); applyFix(plan, f, d.at(time)); };
  const when = (time, key, to) => assert.ok(setWhen(plan, d.at(time), ids[key], T(to)), `${key} at ${to}`);
  const kept = () => (rehearsing ? plan.rehearsalProgress : plan.progress)[ids.rest];
  // The rest comes after the roast, for its own 45 minutes: it is not brought forward.
  const ordinary = (time) => {
    const [from, to] = d.says(time, 'rest').slice(0, 11).split('–').map(T), out = T(d.says(time, 'roast').slice(6, 11));
    assert.ok(from >= out, `at ${time} the rest starts ${hm(from)}, and the roast is out ${hm(out)}`);
    assert.equal(to - from, 45, `at ${time} the rest is ${to - from} minutes`);
    assert.equal(d.row(time, 'rest'), hm(Math.max(from, out) === from && d.says(time, 'rest').endsWith('notStarted') ? T(d.row(time, 'rest')) : from));
    assert.deepEqual(d.checks(time), []);
  };
  return { ...d, tick, move, fix, when, kept, ordinary };
}
// What changes the plan at 13:20, and where it leaves an ordinary rest for the turkey.
const CHANGES = [['the meal moved by hand', (w) => w.move('13:20', '15:10'), '14:05–14:50'], ['Placido’s fix', (w) => w.fix('13:20'), '13:35–14:20']];
// The turkey in at 10:25 and out at 12:45, said then, and the plan changed at 13:20 with its rest going.
function changed(rehearsing, change) {
  const w = either(rehearsing);
  w.tick('10:25', 'roast', 'started');
  w.tick('12:45', 'roast', 'done');
  change(w);
  assert.equal(w.says('13:21', 'rest'), '12:45–14:10 started?');
  assert.equal(w.row('13:21', 'rest'), '12:45');
  return w;
}

for (const rehearsing of [false, true]) for (const [what, change, plain] of CHANGES) {
  const where = `${rehearsing ? 'in a rehearsal' : 'on the day'}, after ${what}`;

  test(`${where}: a hold writes down only when a rest brought forward was to end, never where it starts`, () => {
    const w = changed(rehearsing, change);
    assert.deepEqual(w.kept(), { state: 'notStarted', assumed: true, until: T('14:10') });
    assert.equal(isWhole(w.doc), true);
  });

  test(`${where}: the roast put back to "Going" takes its rest back, and finished again the rest comes after it`, () => {
    const w = changed(rehearsing, change);
    w.tick('13:22', 'roast', 'started');
    assert.equal(w.says('13:23', 'roast'), '10:25–13:25 started');
    assert.equal(w.says('13:23', 'rest'), `${plain} notStarted`);
    assert.equal(w.row('13:23', 'rest'), plain.slice(0, 5));
    // Never finished again: as the day goes on the rest is never before the roast is out, or taken to be.
    for (const time of ['13:23', '13:30', '13:40', '14:06', '14:30']) w.ordinary(time);
    // Finished again, ten minutes later than it was due: nothing is brought forward.
    w.tick('13:35', 'roast', 'done');
    assert.equal(w.says('13:36', 'roast'), `10:25–${rehearsing ? '13:35' : '13:25'} done`, 'on the day a job taken to be finished is confirmed at its planned time');
    for (const time of ['13:36', '14:06', '14:30']) w.ordinary(time);
    assert.equal(w.says('13:36', 'rest').slice(0, 11), plain);
  });

  test(`${where}: the roast put back to "Not started" takes its rest back`, () => {
    const w = changed(rehearsing, change);
    w.tick('13:22', 'roast', 'notStarted');
    assert.equal(w.says('13:23', 'roast'), '13:23–16:23 notStarted');
    assert.equal(w.says('13:23', 'rest'), '16:23–17:08 notStarted');
    assert.equal(w.row('13:23', 'rest'), '16:23');
  });

  test(`${where}: the finish corrected later or earlier takes the rest with it, and the rest still ends when it was going to`, () => {
    for (const [to, mins] of [['13:10', []], ['12:30', ["Turkey is ready 55 mins before it's needed but only holds for 30"]], ['13:20', []]]) {
      const w = changed(rehearsing, change);
      w.when('13:21', 'roast', to);
      assert.equal(w.says('13:21', 'roast'), `10:25–${to} done`);
      assert.equal(w.says('13:21', 'rest'), `${to}–14:10 started?`);
      assert.equal(w.row('13:21', 'rest'), to);
      assert.deepEqual(w.checks('13:21'), mins);
      assert.equal(w.says('14:11', 'rest'), `${to}–14:10 done?`);
    }
    // Corrected to after it was due: the rest is not brought forward. Corrected back: it is, to the end it had.
    const w = changed(rehearsing, change);
    w.when('13:45', 'roast', '13:40');
    w.ordinary('13:45');
    w.when('13:46', 'roast', '12:50');
    assert.equal(w.says('13:46', 'rest'), '12:50–14:10 started?');
  });

  test(`${where}: put back and finished early again, the rest starts then and keeps the end that was written down`, () => {
    const w = changed(rehearsing, change);
    w.tick('13:22', 'roast', 'started');
    w.tick('13:24', 'roast', 'done');
    assert.equal(w.says('13:25', 'roast'), '10:25–13:24 done');
    assert.equal(w.says('13:25', 'rest'), '13:24–14:10 started?');
    assert.equal(w.row('13:25', 'rest'), '13:24');
  });

  test(`${where}: a rest someone ticked keeps its own tick when the roast is put back`, () => {
    const w = either(rehearsing);
    w.tick('10:25', 'roast', 'started');
    w.tick('12:45', 'roast', 'done');
    w.tick('12:50', 'rest', 'started');
    change(w);
    assert.equal(w.says('13:21', 'rest'), '12:45–14:10 started');
    w.tick('13:22', 'roast', 'started');
    assert.equal(w.says('13:23', 'rest'), '12:45–14:10 started');
    assert.equal(w.row('13:23', 'rest'), '12:45', 'the row it had when the plan moved');
    assert.equal(w.kept().assumed, undefined);
    // Ticked after the plan moved, it keeps its times and the written end too; its row is where the plan has it.
    const after = changed(rehearsing, change);
    after.tick('13:22', 'rest', 'started');
    assert.deepEqual(after.kept(), { state: 'started', startedAt: T('12:45'), doneAt: null, until: T('14:10') });
    after.tick('13:24', 'roast', 'started');
    assert.equal(after.says('13:25', 'rest'), '12:45–14:10 started');
    assert.equal(after.row('13:25', 'rest'), plain.slice(0, 5));
  });
}

test('a rest held where it was when the meal moved follows a finish given early afterwards', () => {
  // On the day the rest was going, so the move left it where it was: 13:25 to 14:10.
  const w = either(false);
  w.tick('10:25', 'roast', 'started');
  w.tick('13:25', 'roast', 'done');
  w.move('13:30', '15:10');
  assert.equal(w.says('13:31', 'rest'), '13:25–14:10 started?');
  assert.equal(w.kept().startedAt, T('13:25'));
  w.when('13:32', 'roast', '13:00');
  assert.equal(w.says('13:32', 'rest'), '13:00–14:10 started?');
  assert.equal(w.row('13:32', 'rest'), '13:00');
  // Corrected back to when it was due, the rest is where the move left it.
  w.when('13:33', 'roast', '13:25');
  assert.equal(w.says('13:33', 'rest'), '13:25–14:10 started?');
  // In a rehearsal the rest moved with the plan, so it ends when the plan now has it.
  const r = either(true);
  r.tick('10:25', 'roast', 'started');
  r.tick('13:25', 'roast', 'done');
  r.move('13:30', '15:10');
  assert.equal(r.says('13:31', 'rest'), '14:05–14:50 notStarted');
  r.when('13:32', 'roast', '13:00');
  assert.equal(r.says('13:32', 'rest'), '13:00–14:50 started?');
});

test('Placido’s fix undone after the finish has changed: the written end goes, and the rest still goes by the finish', () => {
  for (const rehearsing of [false, true]) {
    for (const [then, rest] of [[(w) => w.when('13:22', 'roast', '13:10'), '13:10–14:10'], [(w) => { w.tick('13:22', 'roast', 'started'); w.tick('13:24', 'roast', 'done'); }, '13:24–14:10']]) {
      const w = changed(rehearsing, CHANGES[1][1]);
      then(w);
      assert.equal(w.says('13:25', 'rest'), `${rest} started?`);
      w.at('13:26');
      undoFix(w.doc, w.plan, rehearsing ? OFF_DAY : w.clock('13:26'));
      assert.equal(w.plan.courses.find((c) => c.id === 'main').servedAt, '14:30');
      assert.equal(w.kept(), undefined, 'the tick the fix wrote is as it was before the fix: not there');
      assert.equal(w.says('13:26', 'rest'), `${rest} started?`);
      assert.equal(w.row('13:26', 'rest'), rest.slice(0, 5));
    }
  }
});

test('the end written down for a rest brought forward comes down only with the meal, whatever the finish is corrected to', () => {
  for (const rehearsing of [false, true]) {
    const w = either(rehearsing);
    w.tick('10:25', 'roast', 'started');
    w.tick('12:45', 'roast', 'done');
    // Brought in to its own 45 minutes, and the meal later again.
    for (const to of ['14:10', '13:50', '14:30']) w.move('13:00', to);
    assert.equal(w.says('13:00', 'rest'), '12:45–13:30 started?');
    assert.equal(w.kept().until, T('13:30'));
    // The finish put later: the rest has its own minutes from then, which end after the end written down.
    w.when('13:01', 'roast', '13:00');
    assert.equal(w.says('13:01', 'rest'), '13:00–13:45 started?');
    w.move('13:02', '15:10');
    assert.equal(w.says('13:02', 'rest'), '13:00–13:45 started?');
    assert.equal(w.kept().until, T('13:30'), 'a hold does not take the later end for the one to keep');
    w.when('13:03', 'roast', '12:45');
    assert.equal(w.says('13:03', 'rest'), '12:45–13:30 started?');
  }
});

test('a rest ticked on time and held by a move is no longer when the finish before it is then put earlier', () => {
  for (const rehearsing of [false, true]) {
    const w = either(rehearsing);
    w.tick('10:25', 'roast', 'started');
    w.tick('13:25', 'roast', 'done');
    w.tick('13:26', 'rest', 'started');
    w.move('13:30', '15:10');
    // It was no longer rest, so its tick keeps no end.
    assert.deepEqual(w.kept(), { state: 'started', startedAt: T('13:25'), doneAt: null, due: T('13:25') });
    assert.equal(w.at('13:30').blocks.find((b) => b.step.id === w.ids.rest).until, undefined);
    w.when('13:32', 'roast', '13:00');
    assert.equal(w.says('13:32', 'roast'), '10:25–13:00 done');
    assert.equal(w.says('13:32', 'rest'), '13:25–14:10 started', 'not to 14:50, where the plan now ends it');
    assert.equal(w.row('13:32', 'rest'), '13:25');
    assert.deepEqual(w.checks('13:32'), []);
    w.move('13:34', '15:40');
    assert.equal(w.says('13:34', 'rest'), '13:25–14:10 started');
  }
});

test('the rest follows the finish through "All went to plan", a tick on a later step and the rest’s own tick', () => {
  // The rest confirmed by the button after the move is a tick of its own from then on.
  const all = changed(false, CHANGES[0][1]);
  confirmAll(all.plan, all.at('13:21'));
  assert.deepEqual(all.kept(), { state: 'started', startedAt: T('12:45'), doneAt: null, until: T('14:10') });
  all.tick('13:22', 'roast', 'started');
  assert.equal(all.says('13:23', 'rest'), '12:45–14:10 started');
  // Carving ticked: the rest before it is settled at the times it had, and the roast keeps its own tick.
  for (const rehearsing of [false, true]) {
    const w = changed(rehearsing, CHANGES[0][1]);
    w.tick('13:50', 'carve', 'started');
    assert.equal(w.says('13:51', 'rest'), '12:45–13:50 done');
    assert.equal(w.says('13:51', 'roast'), '10:25–12:45 done');
    assert.equal(w.kept().settled, true);
  }
});

test('in a rehearsal, after the meal is moved by hand the rows of a ticked step’s oven stay with it', () => {
  const d = away(true), rows = (time) => { const P = d.at(time), due = dueTimes(P); return new Map(P.extras.map((x) => [x.id, hm(due.get(x.id))])); };
  d.tick('10:25', 'roast', 'started');
  d.tick('12:05', 'mix', 'started');
  d.tick('12:30', 'mix', 'done');
  d.tick('12:45', 'balls', 'started');
  const before = rows('12:50'), mine = (id) => [d.ids.roast, d.ids.balls].some((s) => id.endsWith(s));
  assert.equal(before.get(`heat:double:${d.ids.roast}`), '10:15');
  assert.equal(before.get(`heat:combi:${d.ids.balls}`), '12:35');
  assert.equal(before.get(`wash:small:${d.ids.balls}`), '13:20');
  const basting = (time) => d.at(time).reminders.filter((r) => r.block.step.id === d.ids.roast).map((r) => [hm(r.at), hm(r.due)]);
  assert.deepEqual(basting('12:50'), [['11:25', '11:25'], ['12:25', '12:25']]);
  d.move('16:30');
  assert.deepEqual(basting('12:50'), [['11:25', '11:25'], ['12:25', '12:25']], 'its reminders stay with it too');
  const after = rows('12:50');
  // Turn on, and the tin to wash: each where it was, beside its step. Every other moment has gone with the plan.
  assert.deepEqual([d.row('12:50', 'roast'), d.row('12:50', 'balls')], ['10:25', '12:45']);
  for (const [id, at] of before) if (mine(id)) assert.equal(after.get(id), at, id); else assert.ok(T(after.get(id)) - T(at) >= 100, `${id}: ${at} to ${after.get(id)}`);
  assert.ok([...before.keys()].filter((id) => !mine(id)).length > 3);
  // On the day they stay too.
  const day2 = day(), look = (time) => { const P = day2.at(time), due = dueTimes(P); return hm(due.get(`heat:double:${day2.ids.roast}`)); };
  day2.stop('10:25', 'roast', 'started');
  serveAt(day2, '11:00', '16:30');
  assert.deepEqual([look('11:00'), day2.row('11:00', 'roast')], ['10:15', '10:25']);
  // And a "turn on" only taken to have happened keeps its row, though its step has yet to begin and moves.
  const e = day();
  serveAt(e, '10:20', '15:30');
  assert.equal(hm(dueTimes(e.at('10:20')).get(`heat:double:${e.ids.roast}`)), '10:15');
  assert.equal(e.row('10:20', 'roast'), '11:25');
});

test('a plan saved with a longer rest loads as it was, and a tick that is not whole is refused', () => {
  const d = day();
  d.roasted('12:45');
  d.stop('12:50', 'rest', 'started');
  d.stop('13:10', 'leave', 'started');
  serveAt(d, '13:20', '14:50');
  assert.equal(d.plan.progress[d.ids.rest].until, T('14:10'));
  assert.equal(d.plan.progress[d.ids.infuse].settled, true);
  const again = load(JSON.stringify(d.doc)), plan = again.plans.find((p) => p.id === d.plan.id);
  assert.deepEqual(plan.progress, d.plan.progress);
  const rest = compute(again, plan, d.clock('13:20')).blocks.find((b) => b.step.id === d.ids.rest);
  assert.equal(`${hm(rest.start)}–${hm(rest.end)}`, '12:45–14:10');
  const broken = structuredClone(d.doc);
  broken.plans.find((p) => p.id === d.plan.id).progress[d.ids.rest].until = [850];
  assert.equal(isWhole(broken), false);
});
