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
  assert.equal(d.says('13:10', 'rest'), '13:10–13:55 started', 'and a rest started by hand keeps its own length');
  // Back to "To do": nobody said when the roast finished, so the rest is still where the plan has it.
  d.stop('13:12', 'rest', 'notStarted');
  assert.equal(d.says('13:12', 'rest'), '13:25–14:10 notStarted');
  // Once someone says when the roast finished, it counts.
  assert.ok(setWhen(d.plan, d.at('13:12'), d.ids.roast, T('13:05')));
  assert.equal(d.plan.progress[d.ids.roast].settled, undefined);
  assert.equal(d.says('13:12', 'rest'), '13:05–14:10 started?');
});

test('the rest ticked by hand keeps its times, and "To do" and Undo put it back', () => {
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
  // "To do": it's late from when it could have started, and takes what's left of the time it had.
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
  assert.deepEqual(at('13:45').issues.filter((i) => i.lvl === 'warn').map((i) => i.msg), ['Pie: finish is ready 6 mins before it\'s needed but only holds for 0']);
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

test('a meal moved earlier takes the longer rest’s end with it, down to the length the step gives', () => {
  const d = day();
  d.roasted('12:45');
  serveAt(d, '13:00', '14:10');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:50 started?');
  serveAt(d, '13:00', '13:30');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:30 started?', 'never shorter than 45 minutes');
  serveAt(d, '13:00', '15:00');
  assert.equal(d.says('13:00', 'rest'), '12:45–13:30 started?', 'and moved later again, it does not stretch');
});

test('undoing Placido’s fix leaves the longer rest as it was', () => {
  const d = day();
  d.roasted('12:45');
  placido(d, '13:20');
  undoFix(d.doc, d.plan, d.clock('13:21'));
  assert.equal(d.plan.courses[0].servedAt, '14:30');
  assert.equal(d.says('13:21', 'rest'), '12:45–14:10 started?');
});

test('"All went to plan" confirms a longer rest at the times it has', () => {
  const d = day();
  d.roasted('12:45');
  assert.ok(notConfirmed(d.at('12:50')).some((x) => x.step?.id === d.ids.rest));
  confirmAll(d.plan, d.at('12:50'));
  assert.deepEqual(d.plan.progress[d.ids.rest], { state: 'started', startedAt: T('12:45'), doneAt: null });
  assert.equal(d.says('12:50', 'rest'), '12:45–14:10 started');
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
