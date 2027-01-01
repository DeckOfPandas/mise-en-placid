// A roast that will be ready early: when Placido asks, what he offers, when he asks again, and what an answer does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { setStop, setFinish, stepFinish, useRealTime } from '../../js/model/progress.js';
import { earlyOf, askAbout, question, answer, saidOf, hushRests } from '../../js/model/early.js';
import { undoFix, movedBetween, tryServing, timesServing } from '../../js/model/fix.js';
import { load, serialize } from '../../js/model/store.js';
import { isWhole } from '../../js/model/damage.js';
import { hm, toMin as T } from '../../js/model/time.js';
import { roastDay, meal, plainOven } from '../helpers.js';

const span = (b) => `${hm(b.start)}–${hm(b.end)} ${b.state}${b.implicit ? '?' : ''}`;
const times = (P) => P.blocks.map((b) => `${b.step.id} ${hm(b.start)}–${hm(b.end)}`);
const served = (plan) => plan.courses.map((c) => `${c.name} ${c.servedAt}`);
// The turkey going since 10:30, and its finish time set at `now`: what Placido asks then.
function early(options, now = '12:30', finish = '13:05') {
  const d = roastDay(options);
  d.going();
  d.finishAt(now, finish);
  const ask = (time) => { const P = d.at(time); return { P, q: question(d.doc, d.plan, d.clock(time), P) }; };
  const says = (time) => { const { q } = ask(time); return q && saidOf(q, d.plan); };
  const reply = (time, which) => { const { P, q } = ask(time); assert.ok(q, `a question at ${time}`); assert.equal(answer(d.plan, P, q, which), true, `answering ${which} at ${time}`); };
  const checks = (time) => d.at(time).issues.filter((i) => i.lvl === 'warn' && / is ready /.test(i.msg)).map((i) => i.msg);
  return { ...d, ask, says, reply, checks, asked: () => d.plan.progress.Roast.asked };
}

test('14 minutes early asks nothing, and 15 asks', () => {
  const d = early({}, '12:30', '13:16');
  assert.equal(earlyOf(d.at('12:30'), 'Roast'), null);
  assert.equal(d.ask('12:30').q, null);
  assert.equal(d.asked(), undefined, 'and nothing is remembered');
  setFinish(d.plan, d.at('12:30'), 'Roast', T('13:15'));
  assert.equal(d.ask('12:30').q.early, 15);
});

test('a step with cooking after it in its part asks nothing', () => {
  const { doc, plan } = meal([['Ham', '14:30', [['Bake', 'oven', 120], ['Glaze', 'handsOn', 10], ['Rest', 'rest', 20]]]]);
  const clock = { today: plan.date, minutes: T('12:30') }, at = () => compute(doc, plan, clock);
  setStop(plan, at(), 'Bake', 'started');
  assert.equal(setFinish(plan, at(), 'Bake', T('13:30')), true);
  const P = at();
  assert.equal(span(P.blocks.find((b) => b.step.id === 'Bake')), '12:00–13:30 started', 'it shows its estimate');
  assert.equal(earlyOf(P, 'Bake'), null);
  assert.equal(question(doc, plan, clock, P), null);
});

test('25 minutes early gives three answers: rest 70, serve 10 earlier with rest 60, serve 25 earlier with rest 45', () => {
  const d = early(), { P, q } = d.ask('12:30');
  assert.deepEqual([q.early, q.planned, q.most, q.now, q.ideal, q.sit, q.last, q.atMost], [25, 45, 60, 70, true, false, false, null]);
  assert.deepEqual(q.answers.map((x) => [x.kind, x.mins, x.rest]), [['rest', undefined, undefined], ['serve', 10, 60], ['serve', 25, 45]]);
  // The steps that move are counted as his fix counts them.
  const count = (x) => [...movedBetween(P, x.tried.P)].filter(([, by]) => by === -x.mins).length;
  assert.deepEqual(q.answers.slice(1).map((x) => x.steps), [{ n: count(q.answers[1]), mins: 10 }, { n: count(q.answers[2]), mins: 25 }]);
  const n = q.answers[2].steps.n;
  assert.ok(n >= 2, 'the potatoes and the carving at least');
  assert.deepEqual(saidOf(q, d.plan), {
    head: 'The turkey will be ready at about 13:05, 25 mins early.',
    facts: 'It was planned to rest for 45 mins, and in theory holds for up to 60 mins.',
    answers: [
      { which: 'rest', title: 'Rest the turkey for longer than ideal', line: 'Still serve at 14:30. Turkey rests for 70 mins instead of 45.' },
      { which: 10, title: 'Serve 10 mins earlier', line: `Serve at 14:20. Turkey rests for 60 mins instead of 45. ${n} other steps move 10 mins sooner.` },
      { which: 25, title: 'Serve 25 mins earlier', line: `Serve at 14:05. Turkey rests for 45 mins as planned. ${n} other steps move 25 mins sooner.` },
    ],
    later: { label: 'Decide later', line: 'Stays as the first answer for now. I’ll ask again at 12:50, the last chance to serve 25 mins earlier.' },
    ok: null,
  });
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 25] });
});

test('with the turkey holding for 30 minutes the same case gives two answers, and the first has no "than ideal"', () => {
  const d = early({ hold: 30 }), said = d.says('12:30');
  assert.equal(said.facts, 'It was planned to rest for 45 mins, and in theory holds for up to 75 mins.');
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the turkey for longer', 'Serve 25 mins earlier']);
  assert.equal(said.answers[0].line, 'Still serve at 14:30. Turkey rests for 70 mins instead of 45.');
});

test('the middle answer is offered only as a move of 10 minutes or more, and 10 or more short of the third', () => {
  // 25 minutes early, the turkey waits 70. What it holds decides the move that brings its rest back to that.
  const offers = (hold) => { const d = early({ hold }), { q } = d.ask('12:30'); return { mins: q.answers.map((x) => x.mins), asked: d.asked().offers, title: saidOf(q, d.plan).answers[0].title }; };
  // Holds for 65: a move of 5 would do, and is too small to offer. The first answer still says the rest is long.
  assert.deepEqual(offers(20), { mins: [undefined, 25], asked: [25], title: 'Rest the turkey for longer than ideal' });
  // Holds for 60: a move of 10, the least that is offered.
  assert.deepEqual(offers(15).mins, [undefined, 10, 25]);
  // Holds for 55: a move of 15, which is 10 short of the 25.
  assert.deepEqual(offers(10).mins, [undefined, 15, 25]);
  // Holds for 50: a move of 20, only 5 short of the 25, and too like it to offer beside it.
  assert.deepEqual(offers(5), { mins: [undefined, 25], asked: [25], title: 'Rest the turkey for longer than ideal' });
});

test('he never asks again about an answer that isn’t on offer', () => {
  // Holding for 65, the turkey has one serving answer, the 25. A move of 5 would bring its rest back to what it holds.
  const d = early({ hold: 20 });
  assert.equal(d.says('12:30').later.line, 'Stays as the first answer for now. I’ll ask again at 12:50, the last chance to serve 25 mins earlier.');
  d.reply('12:30', 'later');
  const again = d.says('12:50');
  assert.equal(again.head, 'Last chance to serve 25 mins earlier.');
  assert.deepEqual(again.answers.map((x) => x.title), ['Rest the turkey for longer than ideal', 'Serve 25 mins earlier']);
  assert.equal(again.later.line, 'The 25 mins answer goes, and the turkey rests for longer.');
  d.reply('12:50', 'later');
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [25], later: true, gone: 25 }, 'with no time to ask again at');
  for (const time of ['12:51', '13:00', '13:04', '13:05', '13:10']) assert.equal(d.ask(time).q, null, `nothing at ${time}`);
});

test('a step that can’t start earlier limits the largest move, and the "at most" sentence shows', () => {
  // At 12:58 the potatoes, due in at 13:20, can go in 20 minutes sooner and no more.
  const d = early({}, '12:58'), { q } = d.ask('12:58'), said = saidOf(q, d.plan);
  assert.deepEqual(q.answers.map((x) => x.mins), [undefined, 10, 20]);
  assert.equal(q.atMost, 20);
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 20], atMost: 20 });
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier', 'Serve 20 mins earlier']);
  assert.match(said.answers[2].line, /^Serve at 14:10\. Turkey rests for 50 mins instead of 45\. \d+ other steps move 20 mins sooner\.$/);
  // The potatoes would go in at 13:00, so this first asking is already the last chance for that answer.
  assert.equal(q.last, true);
  assert.equal(said.head, 'Last chance to serve 20 mins earlier.');
  assert.equal(said.facts, 'The turkey will be ready at about 13:05, 25 mins early. It was planned to rest for 45 mins, and in theory holds for up to 60 mins. Other steps can move 20 mins earlier at most.');
  assert.equal(said.later.line, 'The 20 mins answer goes. I’ll ask again at 13:05, the last chance to serve 10 mins earlier.');
});

test('a course never moves to or before the course before it: that limits the move too', () => {
  // A starter at 14:10: the main can move to 14:15 and no earlier.
  const d = early({ starter: '14:10' }), said = d.says('12:30');
  assert.equal(said.head, 'The turkey will be ready at about 13:05, 25 mins early.');
  assert.equal(said.facts, 'It was planned to rest for 45 mins, and in theory holds for up to 60 mins. Other steps can move 15 mins earlier at most.');
  // The move of 10 that would bring the rest back to what the turkey holds is only 5 short of that, so it isn't offered.
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the turkey for longer than ideal', 'Serve 15 mins earlier']);
  assert.equal(said.answers[0].line, 'Still serve the main at 14:30. Turkey rests for 70 mins instead of 45.');
  assert.match(said.answers[1].line, /^Serve the main at 14:15\. Turkey rests for 55 mins instead of 45\. /);
  d.reply('12:30', 15);
  assert.deepEqual(served(d.plan), ['Starter 14:10', 'Main 14:15']);
});

test('a plan with more than one course names the course, and says where each later one moves to', () => {
  const d = early({ pudding: true }), said = d.says('12:30');
  assert.equal(said.answers[0].line, 'Still serve the main at 14:30. Turkey rests for 70 mins instead of 45.');
  assert.match(said.answers[2].line, /^Serve the main at 14:05\. Pudding moves to 15:05\. Turkey rests for 45 mins as planned\. \d+ other steps move 25 mins sooner\.$/);
  d.reply('12:30', 25);
  assert.deepEqual(served(d.plan), ['Main 14:05', 'Pudding 15:05'], 'every later course moves with it');
});

test('no move passing gives the "can’t be moved" sentence, with and without its last clause', () => {
  // The potatoes go in at 12:32: at 12:30 they can't go in even 5 minutes sooner.
  const d = early({ potatoMins: 118 }), { P, q } = d.ask('12:30');
  assert.equal(q.none, true);
  assert.deepEqual(saidOf(q, d.plan), {
    head: 'The turkey will be ready at about 13:05, 25 mins early.',
    facts: 'Other steps can’t be moved earlier, so the turkey will need to rest for 70 mins rather than 45 mins, which is longer than the ideal maximum of 60 mins.',
    answers: [], later: null, ok: 'OK',
  });
  assert.equal(answer(d.plan, P, q, 'later'), false, 'there is nothing to put off');
  const held = early({ potatoMins: 118, hold: 30 });
  assert.equal(held.says('12:30').facts, 'Other steps can’t be moved earlier, so the turkey will need to rest for 70 mins rather than 45 mins.');
  // He goes on saying so until "OK", and then says no more.
  assert.equal(d.says('12:31').ok, 'OK');
  const before = times(d.at('12:31'));
  d.reply('12:31', 'ok');
  assert.equal(d.ask('12:32').q, null);
  assert.deepEqual(times(d.at('12:31')), before, '"OK" moves nothing');
  assert.equal(d.asked().answer, 'ok');
});

test('"Decide later": he asks again 5 minutes before the first moved step would start, for the largest answer still on offer', () => {
  const d = early();
  d.reply('12:30', 'later');
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 25], later: true, again: T('12:50') });
  assert.equal(d.ask('12:31').q, null);
  assert.equal(d.ask('12:49').q, null);
  const { q } = d.ask('12:50'), said = saidOf(q, d.plan);
  assert.equal(q.last, true);
  assert.equal(q.answers[2].last, T('12:55'), 'the potatoes would go in at 12:55');
  assert.equal(said.head, 'Last chance to serve 25 mins earlier.');
  assert.equal(said.facts, 'The turkey will be ready at about 13:05, 25 mins early. It was planned to rest for 45 mins, and in theory holds for up to 60 mins.');
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier', 'Serve 25 mins earlier']);
  assert.equal(said.later.line, 'The 25 mins answer goes. I’ll ask again at 13:05, the last chance to serve 10 mins earlier.');
  // Asked again, it stays open until it's answered or put off.
  assert.ok(d.ask('12:51').q);
  // Put off again, the 25 minutes answer has gone, though it could still happen for a few minutes more.
  d.reply('12:51', 'later');
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 25], later: true, gone: 25, again: T('13:05') });
  assert.equal(d.ask('12:52').q, null);
  const then = d.says('13:05');
  assert.equal(then.head, 'Last chance to serve 10 mins earlier.');
  assert.deepEqual(then.answers.map((x) => x.title), ['Rest the turkey for longer than ideal', 'Serve 10 mins earlier']);
  assert.equal(then.later.line, 'The 10 mins answer goes, and the turkey rests for longer.');
});

test('an answer that no longer passes drops out, and with none left he doesn’t ask again', () => {
  const d = early();
  assert.deepEqual(d.ask('12:55').q.answers.map((x) => x.mins), [undefined, 10, 25], 'at 12:55 the potatoes can still go in at once');
  assert.deepEqual(d.ask('12:56').q.answers.map((x) => x.mins), [undefined, 10], 'a minute later they can’t, and nothing takes that answer’s place');
  assert.equal(d.says('12:56').head, 'The turkey will be ready at about 13:05, 25 mins early.');
  // Put off with the last answer still to come, then left until that has gone too.
  d.reply('12:56', 'later');
  assert.equal(d.asked().again, T('13:05'));
  const late = early();
  late.reply('12:30', 'later');
  late.plan.progress.Roast.asked.again = T('13:04');
  setFinish(late.plan, late.at('13:00'), 'Roast', T('13:12'));
  assert.equal(late.ask('13:11').q, null, 'at 13:11 the potatoes can’t go in 10 minutes sooner either');
  assert.deepEqual(late.asked(), { at: T('13:05'), offers: [10, 25], later: true }, 'so there is no time left to ask again at');
  assert.equal(late.ask('13:12').q, null);
});

test('a serving answer moves the plan and can be undone, and the rest ends earlier with it', () => {
  const d = early(), before = times(d.at('12:30'));
  d.reply('12:30', 25);
  const P = d.at('12:30');
  assert.deepEqual(served(d.plan), ['Main 14:05']);
  assert.deepEqual(times(P), ['Carve 13:50–14:05', 'Roast 10:30–13:05', 'Rest 13:05–13:50', 'Roast in hot fat 12:55–14:05']);
  assert.equal(d.asked().answer, 'serve');
  assert.equal(question(d.doc, d.plan, d.clock('12:31'), d.at('12:31')), null, 'the question is closed');
  // It is in the plan as his fix is: the rows it moved know when they were due, and Undo puts everything back.
  assert.deepEqual(d.plan.undo.servedAt, { 'c14:30': '14:30' });
  assert.equal(hm(d.plan.undo.due.Carve), '14:15');
  undoFix(d.doc, d.plan, d.clock('12:32'));
  assert.deepEqual(served(d.plan), ['Main 14:30']);
  assert.deepEqual(times(d.at('12:32')), before);
  assert.equal(d.plan.undo, undefined);
  assert.deepEqual(d.says('12:32').answers.map((x) => x.which), ['rest', 10, 25], 'and he asks again, as he did');
  // Part of the way: the rest is shorter than it would have been, and longer than planned.
  d.reply('12:32', 10);
  assert.equal(span(d.of(d.at('12:33'), 'Rest')), '13:05–14:05 notStarted');
  assert.equal(span(d.of(d.at('12:33'), 'Carve')), '14:05–14:20 notStarted');
});

test('"Rest longer" moves nothing, and closes the question', () => {
  const d = early(), before = [times(d.at('12:30')), served(d.plan)];
  d.reply('12:30', 'rest');
  assert.deepEqual([times(d.at('12:30')), served(d.plan)], before);
  assert.equal(d.plan.undo, undefined);
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 25], answer: 'rest' });
  for (const time of ['12:31', '12:50', '13:05']) assert.equal(d.ask(time).q, null, `at ${time}`);
});

test('a new question needs the finish time to move 10 minutes or more from the one he asked about', () => {
  const d = early();
  d.reply('12:30', 'rest');
  stepFinish(d.plan, d.at('12:31'), 'Roast', -1);
  assert.equal(d.ask('12:31').q, null, '13:00 is 5 minutes from 13:05');
  stepFinish(d.plan, d.at('12:31'), 'Roast', 1);
  stepFinish(d.plan, d.at('12:31'), 'Roast', 1);
  assert.equal(d.ask('12:31').q, null, 'and so is 13:10');
  stepFinish(d.plan, d.at('12:31'), 'Roast', 1);
  const said = d.says('12:31');
  assert.equal(said.head, 'The turkey will be ready at about 13:15, 15 mins early.');
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the turkey for longer', 'Serve 15 mins earlier']);
  assert.equal(d.asked().answer, undefined);
  // Put off, it is the same: 5 minutes is no new question, 10 is.
  d.reply('12:31', 'later');
  stepFinish(d.plan, d.at('12:32'), 'Roast', -1);
  assert.equal(d.ask('12:32').q, null);
  stepFinish(d.plan, d.at('12:32'), 'Roast', -1);
  assert.equal(d.says('12:32').head, 'The turkey will be ready at about 13:05, 25 mins early.');
  // While his question is open it follows the finish time, whatever the move.
  stepFinish(d.plan, d.at('12:33'), 'Roast', -1);
  assert.equal(d.says('12:33').head, 'The turkey will be ready at about 13:00, 30 mins early.');
  assert.deepEqual(d.asked(), { at: T('13:00'), offers: [15, 30] });
  // A finish time that is no longer early asks nothing.
  setFinish(d.plan, d.at('12:34'), 'Roast', T('13:20'));
  assert.equal(d.ask('12:34').q, null);
});

test('"Resting too long" is quiet once he has asked, and raised where he hasn’t', () => {
  const d = early(), too = ['Turkey is ready 25 mins before it\'s needed but only holds for 15'];
  assert.deepEqual(d.checks('12:30'), too, 'set, and not yet asked about');
  d.ask('12:30');
  assert.deepEqual(d.checks('12:30'), [], 'his question is open');
  d.reply('12:30', 'later');
  assert.deepEqual(d.checks('12:31'), [], 'put off');
  const rest = early();
  rest.reply('12:30', 'rest');
  assert.deepEqual(rest.checks('12:31'), [], 'answered');
  // Still quiet once the turkey is out, at the time he asked about or another.
  setStop(rest.plan, rest.at('13:00'), 'Roast', 'done');
  assert.equal(span(rest.of(rest.at('13:01'), 'Rest')), '13:00–14:15 started?');
  assert.deepEqual(rest.checks('13:01'), []);
  // Where he hasn't asked: a turkey that comes out early with no finish time set, and one set under 15 minutes early.
  const none = roastDay();
  none.going();
  setStop(none.plan, none.at('13:05'), 'Roast', 'done');
  assert.deepEqual(none.at('13:06').issues.filter((i) => / is ready /.test(i.msg)).map((i) => i.msg), too);
  const small = early({ hold: 5 }, '12:30', '13:20');
  assert.equal(small.ask('12:30').q, null);
  assert.deepEqual(small.checks('12:30'), ['Turkey is ready 10 mins before it\'s needed but only holds for 5']);
  // "OK" counts as asked.
  const cant = early({ potatoMins: 118 });
  cant.ask('12:30');
  assert.deepEqual(cant.checks('12:30'), []);
});

test('where he is about to ask, "Resting too long" is quiet before he has: only for the rest he will ask about', () => {
  const ready = (P) => P.issues.filter((i) => / is ready /.test(i.msg)).map((i) => i.msg);
  const d = early(), P = d.at('12:30'), all = P.issues.length;
  assert.deepEqual(ready(P), ['Turkey is ready 25 mins before it\'s needed but only holds for 15'], 'as Plan has it');
  assert.deepEqual(ready(hushRests(P)), [], 'as cook mode has it, in the 8 seconds before he asks');
  assert.equal(P.issues.length, all - 1, 'and nothing else has gone');
  assert.equal(d.asked(), undefined, 'he has not asked');
  // Under 15 minutes early he won't ask, so it is raised there too.
  const small = early({ hold: 5 }, '12:30', '13:20');
  assert.deepEqual(ready(hushRests(small.at('12:30'))), ['Turkey is ready 10 mins before it\'s needed but only holds for 5']);
  // Nor is a turkey that came out early with no finish time set one he asks about.
  const none = roastDay();
  none.going();
  setStop(none.plan, none.at('13:05'), 'Roast', 'done');
  assert.deepEqual(ready(hushRests(none.at('13:06'))), ['Turkey is ready 25 mins before it\'s needed but only holds for 15']);
});

test('a food with no resting step says "sit", and one whose name is plural says "they"', () => {
  const pies = (name) => {
    const { doc, plan } = meal([[name, '14:30', [['Bake', 'oven', 60]]]]);
    Object.assign(plan.items[0].parts[0], { readyEarlyMins: 20, holdMins: 30 });
    const clock = { today: plan.date, minutes: T('13:15') }, at = () => compute(doc, plan, clock);
    setStop(plan, at(), 'Bake', 'started');
    setFinish(plan, at(), 'Bake', T('13:50'));
    const P = at(), q = question(doc, plan, clock, P);
    return { q, said: saidOf(q, plan) };
  };
  const one = pies('Pie');
  assert.deepEqual([one.q.sit, one.q.planned, one.q.most, one.q.now, one.q.early], [true, 20, 30, 40, 20]);
  assert.equal(one.said.head, 'The pie will be ready at about 13:50, 20 mins early.');
  assert.equal(one.said.facts, 'It was planned to sit for 20 mins, and in theory holds for up to 30 mins.');
  assert.deepEqual(one.said.answers.map((x) => [x.title, x.line.replace(/ \d+ other steps? moves? .*$/, '')]), [
    ['Let the pie sit for longer than ideal', 'Still serve at 14:30. Pie sits for 40 mins instead of 20.'],
    ['Serve 10 mins earlier', 'Serve at 14:20. Pie sits for 30 mins instead of 20.'],
    ['Serve 20 mins earlier', 'Serve at 14:10. Pie sits for 20 mins as planned.'],
  ]);
  const many = pies('Mince pies');
  assert.equal(many.said.head, 'The mince pies will be ready at about 13:50, 20 mins early.');
  assert.equal(many.said.facts, 'They were planned to sit for 20 mins, and in theory hold for up to 30 mins.');
  assert.equal(many.said.answers[0].line, 'Still serve at 14:30. Mince pies sit for 40 mins instead of 20.');
  assert.match(many.said.answers[2].line, /^Serve at 14:10\. Mince pies sit for 20 mins as planned\./);
  // The sentence when serving can't move, for each: at 13:46 nothing can start 5 minutes sooner.
  const stuck = (name) => {
    const { doc, plan } = meal([[name, '14:30', [['Bake', 'oven', 60]]], ['Peas', '14:30', [['Boil', 'hob', 42]]]]);
    Object.assign(plan.items[0].parts[0], { readyEarlyMins: 20, holdMins: 30 });
    const clock = { today: plan.date, minutes: T('13:46') }, at = () => compute(doc, plan, clock);
    setStop(plan, at(), 'Bake', 'started');
    setFinish(plan, at(), 'Bake', T('13:50'));
    return saidOf(question(doc, plan, clock, at()), plan).facts;
  };
  assert.equal(stuck('Pie'), 'Other steps can’t be moved earlier, so the pie will need to sit for 40 mins rather than 20 mins, which is longer than the ideal maximum of 30 mins.');
  assert.equal(stuck('Mince pies'), 'Other steps can’t be moved earlier, so the mince pies will need to sit for 40 mins rather than 20 mins, which is longer than the ideal maximum of 30 mins.');
});

test('one other step: "1 other step moves 10 mins sooner."', () => {
  const { doc, plan } = meal([['Pie', '14:30', [['Bake', 'oven', 60]]], ['Peas', '14:30', [['Boil', 'handsOn', 10]]]]);
  Object.assign(plan.items[0].parts[0], { readyEarlyMins: 20, holdMins: 30 });
  const clock = { today: plan.date, minutes: T('13:15') }, at = () => compute(doc, plan, clock);
  setStop(plan, at(), 'Bake', 'started');
  setFinish(plan, at(), 'Bake', T('13:50'));
  const said = saidOf(question(doc, plan, clock, at()), plan);
  assert.equal(said.answers[1].line, 'Serve at 14:20. Pie sits for 30 mins instead of 20. 1 other step moves 10 mins sooner.');
});

test('what he remembers is saved with the plan, survives a reload, and a rehearsal has its own', () => {
  const d = early();
  d.reply('12:30', 'later');
  const again = load(serialize(d.doc));
  assert.ok(isWhole(again));
  assert.deepEqual(again.plans[0].progress.Roast.asked, { at: T('13:05'), offers: [10, 25], later: true, again: T('12:50') });
  // A rehearsal: its own finish time, its own question, and nothing of it left on going back to real time.
  d.plan.rehearsalTime = T('10:30');
  setStop(d.plan, d.at('10:30'), 'Roast', 'started');
  setFinish(d.plan, d.at('12:30'), 'Roast', T('13:05'));
  const said = d.says('12:30');
  assert.deepEqual(said.answers.map((x) => x.which), ['rest', 10, 25], 'the same question, though the day’s is put off');
  d.reply('12:30', 25);
  assert.deepEqual(served(d.plan), ['Main 14:05']);
  assert.equal(d.plan.rehearsalProgress.Roast.asked.answer, 'serve');
  assert.equal(d.plan.progress.Roast.asked.answer, undefined);
  undoFix(d.doc, d.plan, d.clock('12:30'));
  useRealTime(d.plan);
  assert.deepEqual(d.plan.rehearsalProgress, {});
  assert.deepEqual(d.asked(), { at: T('13:05'), offers: [10, 25], later: true, again: T('12:50') });
});

test('what he remembers that isn’t whole counts for nothing: he asks afresh', () => {
  const d = early();
  for (const junk of ['yes', { at: 'soon' }, { at: T('13:05') }, { at: T('13:05'), offers: 'all' }]) {
    d.plan.progress.Roast.asked = junk;
    assert.ok(isWhole(d.doc) || typeof junk === 'string');
    const P = d.at('12:30');
    assert.doesNotThrow(() => question(d.doc, d.plan, d.clock('12:30'), P), JSON.stringify(junk));
  }
});

// A bird that roasts for 180 minutes and rests for 45, needed for the carving: 15 minutes by hand, from `from` at the
// soonest. The one cook shreds greens for the last 20 minutes, so the carving is fitted at 13:55 and the bird roasts
// 10:10–13:10. It is going from 10:10, and at 12:30 its finish time is set to 12:45: 25 minutes early.
// other: the other food, in place of the greens. early: the minutes the carving is ready before it's served.
function carvedDay(from, { other = ['Greens', '14:30', [['Shred', 'handsOn', 20]]], early: readyEarlyMins = 0, sooner = 25, rest = 45, hold = 15, planned = ['Roast 10:10–13:10', 'Rest 13:10–13:55', 'Carve 13:55–14:10', 'Shred 14:10–14:30'] } = {}) {
  const { doc, plan } = meal([['Turkey', '14:30', [['Roast', 'oven', 180, { tempC: 160 }], ['Rest', 'rest', rest]]], other]);
  const turkey = plan.items[0];
  Object.assign(turkey.parts[0], { id: 'bird', name: 'Bird', holdMins: hold, neededFor: { stepId: 'Carve' } });
  turkey.parts.push({ id: 'carved', name: 'Carved', holdMins: readyEarlyMins, readyEarlyMins, heightCm: null, whereToFind: '', madeAheadAs: '',
    steps: [{ id: 'Carve', kind: 'handsOn', label: 'Carve', mins: 15, earliestFrom: from, reminders: [] }] });
  const clock = (time) => ({ today: plan.date, minutes: typeof time === 'string' ? T(time) : time }), at = (time) => compute(doc, plan, clock(time));
  const waits = (P) => P.blocks.find((b) => b.step.id === 'Carve').start - P.blocks.find((b) => b.step.id === 'Roast').end;
  const roast = T(planned[0].slice(6, 11));
  assert.deepEqual(times(at('09:00')), planned);
  setStop(plan, at(roast), 'Roast', 'started');
  assert.equal(setFinish(plan, at('12:30'), 'Roast', roast + 180 - sooner), true);
  const P = at('12:30'), q = question(doc, plan, clock('12:30'), P);
  return { doc, plan, at, P, q, waits, serve: (q.answers || []).filter((x) => x.kind === 'serve') };
}

// A salad dressed by hand for the last 10 minutes, from 12:00 at the soonest, and the day it makes with carvedDay('14:00').
const SALAD = ['Salad', '14:30', [['Dress', 'handsOn', 10, { earliestFrom: '12:00' }]]], SALAD_DAY = ['Roast 10:20–13:20', 'Rest 13:20–14:05', 'Carve 14:05–14:20', 'Dress 14:20–14:30'];

test('a roast needed for a by-hand step that can start early: each serving answer says the rest the plan then gives', () => {
  // Carved from 13:00 at the soonest, the carving has room to go as far as serving does.
  const open = carvedDay('13:00');
  assert.deepEqual([open.q.now, open.q.planned, open.q.most, open.waits(open.P)], [70, 45, 60, 70]);
  assert.deepEqual(open.serve.map((x) => [x.mins, x.rest, open.waits(x.tried.P)]), [[10, 60, 60], [25, 45, 45]]);
  assert.equal(saidOf(open.q, open.plan).answers[2].line, 'Serve at 14:05. Bird rests for 45 mins as planned. 2 other steps move 25 mins sooner.');
  assert.equal(answer(open.plan, open.P, open.q, 25), true);
  const then = open.at('12:30');
  assert.deepEqual([served(open.plan), open.waits(then), then.issues], [['Course at 14:30 14:05'], 45, []]);
});

test('where that step has no cook once serving moves, the answer still stands, and says the longer rest the plan gives', () => {
  // Carved from 13:40 at the soonest. Served 25 minutes earlier, the shredding fills what is left of that window: the
  // carving goes 5 minutes sooner, not 25, and the bird rests for 65. The move passes, so it is the whole way.
  const shut = carvedDay('13:40');
  assert.deepEqual([shut.q.now, shut.q.planned, shut.q.most, shut.q.atMost], [70, 45, 60, null]);
  assert.deepEqual(shut.serve.map((x) => [x.mins, x.rest, shut.waits(x.tried.P)]), [[10, 60, 60], [25, 65, 65]]);
  const said = saidOf(shut.q, shut.plan);
  assert.equal(said.facts, 'It was planned to rest for 45 mins, and in theory holds for up to 60 mins.');
  assert.deepEqual(said.answers.map((x) => x.title), ['Rest the bird for longer than ideal', 'Serve 10 mins earlier', 'Serve 25 mins earlier']);
  assert.equal(said.answers[2].line, 'Serve at 14:05. Bird rests for 65 mins instead of 45. 1 other step moves 5 mins sooner.');
  assert.equal(answer(shut.plan, shut.P, shut.q, 25), true);
  const then = shut.at('12:30');
  assert.deepEqual([served(shut.plan), shut.waits(then)], [['Course at 14:30 14:05'], 65]);
  assert.deepEqual(then.issues.map((i) => i.msg), ['Not enough pairs of hands for Carved: carve between 13:40 and 13:50']);
});

test('a move that sends that step further than serving goes says the shorter rest, and can be the smallest that is short enough', () => {
  // A starter at 14:00 is ladled by hand from 13:55, and the carving, from 14:05, is done 10 minutes before the main.
  // Served 10 minutes earlier, the carving would land on the ladling and is fitted 15 minutes sooner still: the bird
  // rests for 45 minutes, not 60. Served 5 earlier it rests for 65, more than it holds.
  const d = carvedDay('13:00', { other: ['Soup', '14:00', [['Ladle', 'handsOn', 5]]], early: 10, planned: ['Roast 10:20–13:20', 'Rest 13:20–14:05', 'Carve 14:05–14:20', 'Ladle 13:55–14:00'] });
  assert.deepEqual([d.q.now, d.q.planned, d.q.most, d.q.ideal, d.q.atMost], [70, 45, 60, true, null]);
  assert.deepEqual(d.serve.map((x) => [x.mins, x.rest, d.waits(x.tried.P)]), [[10, 45, 45], [25, 45, 45]]);
  assert.equal(saidOf(d.q, d.plan).answers[1].line, 'Serve the course at 14:30 at 14:20. Bird rests for 45 mins as planned. 1 other step moves 25 mins sooner.');
  assert.equal(answer(d.plan, d.P, d.q, 10), true);
  assert.equal(d.waits(d.at('12:30')), 45);
});

test('the whole way is offered where it works, with the rest the plan gives and no "at most"', () => {
  // The carving can start early from 14:00 and is fitted at 14:05; a salad is dressed by hand for the last 10 minutes,
  // from 12:00 at the soonest. Served 15 minutes or more earlier, the carving's window is shut and it stops being
  // fitted 10 minutes sooner, so the rest comes down 10 less than serving moves: 65, 60 and 55 for 15, 20 and 25.
  const d = carvedDay('14:00', { other: SALAD, planned: SALAD_DAY });
  assert.deepEqual([d.q.now, d.q.planned, d.q.most, d.q.atMost, d.q.none], [70, 45, 60, null, undefined]);
  // 20 minutes is the smallest move the bird holds the rest of, and it is only 5 short of the whole way: not offered.
  assert.deepEqual(d.serve.map((x) => [x.mins, x.rest, d.waits(x.tried.P)]), [[25, 55, 55]]);
  const said = saidOf(d.q, d.plan);
  assert.equal(said.facts, 'It was planned to rest for 45 mins, and in theory holds for up to 60 mins.');
  assert.deepEqual(said.answers.map((x) => x.line), [
    'Still serve at 14:30. Bird rests for 70 mins instead of 45.',
    'Serve at 14:05. Bird rests for 55 mins instead of 45. 1 other step moves 15 mins sooner.',
  ]);
  assert.equal(answer(d.plan, d.P, d.q, 25), true);
  const then = d.at('12:30');
  assert.deepEqual([served(d.plan), d.waits(then), then.issues], [['Course at 14:30 14:05'], 55, []]);
});

test('the middle answer is the smallest move whose rest the roast holds as the plan gives it, under the same rule as any', () => {
  // The same day, with a bird that holds for 25 minutes, so 70 at the most, ready 40 minutes early: it would rest for
  // 85. Served 15 earlier (85 less 70) it really rests for 80. The smallest move that brings it to 70 is 25, which is
  // 10 or more and 10 or more short of the whole way.
  const d = carvedDay('14:00', { hold: 25, sooner: 40, other: SALAD, planned: SALAD_DAY });
  assert.deepEqual([d.q.now, d.q.most, d.q.atMost], [85, 70, null]);
  assert.deepEqual(d.serve.map((x) => [x.mins, x.rest, d.waits(x.tried.P)]), [[25, 70, 70], [40, 55, 55]]);
  // Ready 30 minutes early it would rest for 75, and the smallest such move is 5: too small to offer.
  const small = carvedDay('14:00', { hold: 25, sooner: 30, other: SALAD, planned: SALAD_DAY });
  assert.deepEqual([small.q.now, small.q.most], [75, 70]);
  assert.deepEqual(small.serve.map((x) => [x.mins, x.rest, small.waits(x.tried.P)]), [[30, 55, 55]]);
});

test('what a move brings the rest to is read from the steps’ times alone, and is the rest of the plan as tried', () => {
  // The same day: every move in 5s, by timesServing() and by tryServing(), which places every oven step as well.
  const d = carvedDay('14:00', { hold: 25, sooner: 40, other: SALAD, planned: SALAD_DAY }), clock = { today: d.plan.date, minutes: T('12:30') };
  const restOf = (blocks) => { const b = blocks.find((x) => x.step.id === 'Roast'); return b.unit.needed - b.end; };
  const moves = [5, 10, 15, 20, 25, 30, 35, 40].map((m) => {
    const servedAt = { [d.plan.courses[0].id]: hm(T('14:30') - m) }, tried = tryServing(d.doc, d.plan, d.P, clock, servedAt);
    return [m, restOf(timesServing(d.plan, d.P, servedAt)), tried && restOf(tried.P.blocks)];
  });
  // The rest doesn't only shorten as serving moves earlier: 10 sooner it is longer than 5 sooner, so every move is read.
  assert.deepEqual(moves, [[5, 80, 80], [10, 85, 85], [15, 80, 80], [20, 75, 75], [25, 70, 70], [30, 65, 65], [35, 60, 60], [40, 55, 55]]);
  // It changes nothing: not the plan, and not what he has written down.
  const frozen = JSON.stringify(d.plan);
  timesServing(d.plan, d.P, { [d.plan.courses[0].id]: '14:05' });
  assert.equal(JSON.stringify(d.plan), frozen);
});

test('a move the roast would rest no less for is no answer', () => {
  // A salad is dressed by hand for the last 25 minutes, so the carving is fitted at 13:50, which is also the soonest
  // it can start. Serving earlier passes, but the carving then has no cook and stays at its latest start, 13:50 or
  // later: the bird rests for 70 minutes or more whatever moves. So he tells, and doesn't ask.
  const d = carvedDay('13:50', { other: ['Salad', '14:30', [['Dress', 'handsOn', 25]]], planned: ['Roast 10:05–13:05', 'Rest 13:05–13:50', 'Carve 13:50–14:05', 'Dress 14:05–14:30'] });
  assert.deepEqual([d.q.now, d.q.none, d.q.answers], [70, true, undefined]);
  assert.equal(saidOf(d.q, d.plan).facts, 'Other steps can’t be moved earlier, so the bird will need to rest for 70 mins rather than 45 mins, which is longer than the ideal maximum of 60 mins.');
});

test('nor is a move that would have that step before the roast is ready', () => {
  // The bird rests for 5 minutes, and a starter at 14:00 is ladled by hand for the 25 minutes before it. Served 10
  // minutes or more earlier, the carving lands on the ladling and is fitted before it, at 13:20: the bird isn't ready
  // until 13:35. Served 5 earlier, the carving is at 14:00 and the bird rests for 25 minutes, not 30.
  const d = carvedDay('13:00', { rest: 5, other: ['Soup', '14:00', [['Ladle', 'handsOn', 25]]], early: 10, planned: ['Roast 11:00–14:00', 'Rest 14:00–14:05', 'Carve 14:05–14:20', 'Ladle 13:35–14:00'] });
  assert.deepEqual([d.q.now, d.q.planned, d.q.atMost], [30, 5, 5]);
  assert.deepEqual(d.serve.map((x) => [x.mins, x.rest, d.waits(x.tried.P)]), [[5, 25, 25]]);
});
