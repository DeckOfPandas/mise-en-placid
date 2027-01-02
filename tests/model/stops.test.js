// The three stops: a tap on Not started, Going or Finished puts the job there. Then saying when, and what's not confirmed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { setStop, setWhen, whenOf, notConfirmed, confirmAll, idOf, tick, untick } from '../../js/model/progress.js';
import { snapshot, restore } from '../../js/model/undo.js';
import { toMin } from '../../js/model/time.js';
import { OFF_DAY, realDay } from '../helpers.js';

const T = toMin;
// The calm day, and a few of its jobs by name. Trim: sprouts, 13:30 for 15 minutes. Parboil: 12:55 to 13:05.
// Turkey: in the oven 10:25 to 13:25. Heat: "Turn the Single oven on", at 13:00, which takes no time.
function day() {
  const d = realDay(), P = d.at('09:00');
  const ids = {
    trim: d.block(P, 'Sprouts', 'Trim and halve').step.id, parboil: d.block(P, 'Roast potatoes', 'Parboil').step.id,
    dry: d.block(P, 'Roast potatoes', 'Steam-dry and rough up').step.id, turkey: d.block(P, 'Turkey', null, 'oven').step.id,
    heat: P.extras.find((x) => x.text.startsWith('Turn the Single oven on')).id, table: 't1', red: 't2', dishwasher: 't4',
  };
  const stop = (time, id, to) => setStop(d.plan, d.at(time), id, to);
  const now = (time, id) => { const P2 = d.at(time); return [...P2.blocks, ...P2.jobs, ...P2.extras, ...P2.reminders].find((x) => idOf(x) === id); };
  return { ...d, ids, stop, now, ticks: d.plan.progress };
}

/* ---------- a job that is not assumed ---------- */

test('Not started, then a tap on Going: started now', () => {
  const { ids, stop, ticks } = day();
  assert.equal(stop('13:20', ids.trim, 'started'), 'set');
  assert.deepEqual(ticks[ids.trim], { state: 'started', startedAt: T('13:20'), doneAt: null });
});

test('Not started, then a tap on Finished: finished now, with no length', () => {
  const { ids, stop, ticks } = day();
  assert.equal(stop('13:20', ids.trim, 'done'), 'set');
  assert.deepEqual(ticks[ids.trim], { state: 'done', startedAt: T('13:20'), doneAt: T('13:20') });
});

test('Going, then a tap on Finished: finished now, and its start is kept', () => {
  const { ids, stop, ticks } = day();
  stop('13:20', ids.trim, 'started');
  assert.equal(stop('13:31', ids.trim, 'done'), 'set');
  assert.deepEqual(ticks[ids.trim], { state: 'done', startedAt: T('13:20'), doneAt: T('13:31') });
});

test('Finished, then a tap on Going: under way again from its real start', () => {
  const { ids, stop, ticks, now } = day();
  stop('13:20', ids.trim, 'started');
  stop('13:31', ids.trim, 'done');
  assert.equal(stop('13:33', ids.trim, 'started'), 'set');
  assert.deepEqual(ticks[ids.trim], { state: 'started', startedAt: T('13:20'), doneAt: null });
  assert.equal(now('13:34', ids.trim).state, 'started');
});

test('Going or Finished, then a tap on Not started: not started', () => {
  for (const first of ['started', 'done']) {
    const { ids, stop, ticks, now } = day();
    stop('13:20', ids.trim, first);
    assert.equal(stop('13:22', ids.trim, 'notStarted'), 'set');
    assert.equal(ticks[ids.trim], undefined, 'before its time, there is nothing to keep');
    assert.equal(now('13:22', ids.trim).state, 'notStarted');
  }
});

test('Not started, said once the job\'s time has passed, is kept with when it was said: the job is late, not assumed', () => {
  for (const first of ['started', 'done']) {
    const { ids, stop, ticks, now } = day();
    stop('13:32', ids.trim, first);
    stop('13:40', ids.trim, 'notStarted');
    assert.deepEqual(ticks[ids.trim], { state: 'notStarted', saidAt: T('13:40') });
    const b = now('13:50', ids.trim);
    assert.equal(`${b.state} ${b.late} ${b.unconfirmed}`, 'notStarted true false');
  }
});

test('a tap on the stop already chosen changes nothing', () => {
  const { ids, stop, plan } = day();
  assert.equal(stop('13:20', ids.trim, 'notStarted'), 'same');
  assert.deepEqual(plan.progress, {});
  for (const to of ['started', 'done']) {
    stop('13:21', ids.trim, to);
    const before = structuredClone(plan.progress);
    assert.equal(stop('13:25', ids.trim, to), 'same');
    assert.deepEqual(plan.progress, before);
  }
});

test('a job with no length has no Going: Not started and Finished only', () => {
  const { ids, stop, plan, ticks } = day();
  assert.equal(stop('12:58', ids.heat, 'started'), 'none');
  assert.deepEqual(plan.progress, {});
  assert.equal(stop('12:58', ids.heat, 'done'), 'set');
  assert.equal(`${ticks[ids.heat].state} ${ticks[ids.heat].doneAt}`, `done ${T('12:58')}`);
  assert.equal(stop('12:59', ids.heat, 'notStarted'), 'set');
  assert.equal(ticks[ids.heat], undefined);
});

test('a job for any time takes all three stops, and is never assumed', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(stop('13:20', ids.dishwasher, 'started'), 'set');
  assert.equal(stop('13:25', ids.dishwasher, 'started'), 'same');
  assert.equal(stop('13:30', ids.dishwasher, 'done'), 'set');
  assert.deepEqual(ticks[ids.dishwasher], { state: 'done', startedAt: T('13:20'), doneAt: T('13:30') });
  assert.equal(stop('13:31', ids.dishwasher, 'notStarted'), 'set');
  assert.equal(now('13:31', ids.dishwasher).state, 'notStarted');
});

test('with no now, a plan on another day outside a rehearsal, no stop does anything', () => {
  const { doc, plan, ids } = day();
  for (const to of ['notStarted', 'started', 'done']) assert.equal(setStop(plan, compute(doc, plan, OFF_DAY), ids.trim, to), 'none');
  assert.deepEqual(plan.progress, {});
});

test('a stop that is not one of the three, or a job that is not there, does nothing', () => {
  const { ids, stop, plan } = day();
  assert.equal(stop('13:20', ids.trim, 'next'), 'none');
  assert.equal(stop('13:20', 'nothing', 'done'), 'none');
  assert.deepEqual(plan.progress, {});
});

/* ---------- a job that is assumed: the dotted stop ---------- */

test('assumed started, then a tap on Going, the dotted stop: confirmed at its planned times', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(`${now('13:20', ids.turkey).state} ${now('13:20', ids.turkey).implicit}`, 'started true');
  assert.equal(stop('13:20', ids.turkey, 'started'), 'set');
  assert.deepEqual(ticks[ids.turkey], { state: 'started', startedAt: T('10:25'), doneAt: null });
  assert.equal(now('13:20', ids.turkey).unconfirmed, false);
});

test('assumed started, then a tap on Finished: finished now, from its planned start', () => {
  const { ids, stop, ticks } = day();
  assert.equal(stop('13:20', ids.turkey, 'done'), 'set');
  assert.deepEqual(ticks[ids.turkey], { state: 'done', startedAt: T('10:25'), doneAt: T('13:20') });
});

test('assumed started, then a tap on Not started: not started, so it is late', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(stop('13:20', ids.turkey, 'notStarted'), 'set');
  assert.deepEqual(ticks[ids.turkey], { state: 'notStarted', saidAt: T('13:20') });
  const b = now('13:21', ids.turkey);
  assert.equal(`${b.state} ${b.late} ${b.unconfirmed}`, 'notStarted true false');
});

test('assumed finished, then a tap on Finished, the dotted stop: confirmed at its planned times', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(`${now('13:20', ids.parboil).state} ${now('13:20', ids.parboil).implicit}`, 'done true');
  assert.equal(stop('13:20', ids.parboil, 'done'), 'set');
  assert.deepEqual(ticks[ids.parboil], { state: 'done', startedAt: T('12:55'), doneAt: T('13:05') });
  assert.equal(now('13:20', ids.parboil).unconfirmed, false);
});

test('assumed finished, then a tap on Going: still going, so it runs over', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(stop('13:20', ids.parboil, 'started'), 'set');
  assert.deepEqual(ticks[ids.parboil], { state: 'started', startedAt: T('12:55'), doneAt: null, saidAt: T('13:20') });
  const b = now('13:22', ids.parboil);
  assert.equal(`${b.state} ${b.overdue} ${b.unconfirmed}`, 'started true false');
});

test('assumed finished, then a tap on Not started: not started', () => {
  const { ids, stop, ticks, now } = day();
  assert.equal(stop('13:20', ids.parboil, 'notStarted'), 'set');
  assert.deepEqual(ticks[ids.parboil], { state: 'notStarted', saidAt: T('13:20') });
  assert.equal(now('13:21', ids.parboil).late, true);
});

test('a job with no length, assumed finished: Finished confirms it, and Not started says it was not done', () => {
  const a = day();
  assert.equal(`${a.now('13:20', a.ids.heat).state} ${a.now('13:20', a.ids.heat).implicit}`, 'done true');
  assert.equal(a.stop('13:20', a.ids.heat, 'done'), 'set');
  assert.deepEqual(a.ticks[a.ids.heat], { state: 'done', startedAt: T('13:05'), doneAt: T('13:05') });
  assert.equal(a.now('13:20', a.ids.heat).unconfirmed, false);

  const b = day();
  assert.equal(b.stop('13:20', b.ids.heat, 'notStarted'), 'set');
  assert.deepEqual(b.ticks[b.ids.heat], { state: 'notStarted', saidAt: T('13:20') });
  assert.equal(`${b.now('13:21', b.ids.heat).state} ${b.now('13:21', b.ids.heat).late}`, 'notStarted true');
});

test('a step ticked as started and assumed finished is a job assumed finished', () => {
  const made = () => { const d = day(); d.stop('12:52', d.ids.parboil, 'started'); return d; };
  const a = made(), was = a.now('13:10', a.ids.parboil);
  assert.equal(`${was.state} ${was.implicit} ${was.unfinished}`, 'done true true');
  assert.equal(a.stop('13:10', a.ids.parboil, 'done'), 'set');
  assert.deepEqual(a.ticks[a.ids.parboil], { state: 'done', startedAt: T('12:52'), doneAt: T('13:02') }, 'confirmed: it ended when it should have');

  const b = made();
  assert.equal(b.stop('13:10', b.ids.parboil, 'started'), 'set');
  assert.deepEqual(b.ticks[b.ids.parboil], { state: 'started', startedAt: T('12:52'), doneAt: null, saidAt: T('13:10') }, 'still going');
  assert.equal(b.now('13:12', b.ids.parboil).overdue, true);

  const c = made();
  assert.equal(c.stop('13:10', c.ids.parboil, 'notStarted'), 'set');
  assert.deepEqual(c.ticks[c.ids.parboil], { state: 'notStarted', saidAt: T('13:10') });
});

/* ---------- what a tap must not break ---------- */

test('a tap on a later step settles the earlier steps of the same part', () => {
  const { ids, stop, ticks, at, block } = day();
  stop('13:08', ids.dry, 'started');
  assert.deepEqual(ticks[ids.parboil], { state: 'done', startedAt: T('12:55'), doneAt: T('13:05'), settled: true });
  const peel = block(at('13:08'), 'Roast potatoes', 'Peel and cut');
  assert.equal(`${peel.state} ${peel.unconfirmed}`, 'done false');
});

test('in a rehearsal the stops write the rehearsal\'s ticks, and nothing is assumed there', () => {
  const { doc, plan, ids } = day();
  plan.rehearsalTime = T('13:20');
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual(notConfirmed(P), []);
  assert.equal(setStop(plan, P, ids.trim, 'started'), 'set');
  assert.deepEqual(plan.rehearsalProgress[ids.trim], { state: 'started', startedAt: T('13:20'), doneAt: null });
  assert.deepEqual(plan.progress, {});
});

test('Undo puts back the state and the times together', () => {
  const { ids, stop, plan, at } = day();
  stop('13:20', ids.trim, 'started');
  const was = snapshot(plan), before = structuredClone(plan.progress);
  stop('13:31', ids.trim, 'done');
  setWhen(plan, at('13:31'), ids.trim, T('13:27'));
  restore(plan, was);
  assert.deepEqual(plan.progress, before);
});

/* ---------- saying when ---------- */

test('the "when" line is for a job someone ticked as going or finished: its time, and the plan\'s', () => {
  const { ids, stop, plan, at } = day();
  assert.equal(whenOf(plan, at('13:40'), ids.trim), null, 'to do');
  assert.equal(whenOf(plan, at('13:40'), ids.turkey), null, 'only assumed');
  stop('13:32', ids.trim, 'notStarted');
  assert.equal(whenOf(plan, at('13:40'), ids.trim), null, 'said to be to do');
  stop('13:40', ids.trim, 'started');
  assert.deepEqual(whenOf(plan, at('13:40'), ids.trim), { state: 'started', at: T('13:40'), planned: T('13:30') });
  stop('13:52', ids.trim, 'done');
  assert.deepEqual(whenOf(plan, at('13:52'), ids.trim), { state: 'done', at: T('13:52'), planned: T('13:45') }, 'a finish was planned for its start plus its length');
  stop('13:53', ids.trim, 'notStarted');
  assert.equal(whenOf(plan, at('13:53'), ids.trim), null);
});

test('each "earlier" moves the start back again, and the plan follows it', () => {
  const { ids, stop, plan, at, now, ticks } = day();
  stop('13:32', ids.trim, 'notStarted');
  stop('13:40', ids.trim, 'started');
  assert.equal(now('13:40', ids.trim).end, T('13:55'));
  for (const [by, want] of [[5, '13:35'], [15, '13:20'], [5, '13:15']]) {
    const P = at('13:40');
    assert.equal(setWhen(plan, P, ids.trim, whenOf(plan, P, ids.trim).at - by), true);
    assert.equal(ticks[ids.trim].startedAt, T(want));
    assert.equal(whenOf(plan, at('13:40'), ids.trim).at, T(want));
  }
  const b = now('13:28', ids.trim);
  assert.equal(`${b.state} ${b.start} ${b.end}`, `started ${T('13:15')} ${T('13:30')}`);
});

test('"as planned" sets a start to when the job was due, and a finish to that plus its length', () => {
  const { ids, stop, plan, at, ticks } = day();
  stop('13:32', ids.trim, 'notStarted');
  stop('13:40', ids.trim, 'started');
  let P = at('13:40');
  setWhen(plan, P, ids.trim, whenOf(plan, P, ids.trim).planned);
  assert.deepEqual(ticks[ids.trim], { state: 'started', startedAt: T('13:30'), doneAt: null });
  stop('13:52', ids.trim, 'done');
  P = at('13:52');
  setWhen(plan, P, ids.trim, whenOf(plan, P, ids.trim).planned);
  assert.deepEqual(ticks[ids.trim], { state: 'done', startedAt: T('13:30'), doneAt: T('13:45') });
});

test('a start is never later than now, and neither is a finish', () => {
  const { ids, stop, plan, at, ticks } = day();
  stop('13:20', ids.trim, 'started');
  setWhen(plan, at('13:20'), ids.trim, T('13:10'));
  setWhen(plan, at('13:20'), ids.trim, T('13:50'));
  assert.equal(ticks[ids.trim].startedAt, T('13:20'));
  stop('13:26', ids.trim, 'done');
  setWhen(plan, at('13:26'), ids.trim, T('14:00'));
  assert.equal(ticks[ids.trim].doneAt, T('13:26'));
});

test('a finish is never before its start: moved before it, it takes the start with it', () => {
  const { ids, stop, plan, at, ticks } = day();
  stop('13:20', ids.trim, 'started');
  stop('13:40', ids.trim, 'done');
  setWhen(plan, at('13:40'), ids.trim, T('13:25'));
  assert.deepEqual(ticks[ids.trim], { state: 'done', startedAt: T('13:20'), doneAt: T('13:25') }, 'after its start, the start stays');
  setWhen(plan, at('13:40'), ids.trim, T('13:10'));
  assert.deepEqual(ticks[ids.trim], { state: 'done', startedAt: T('13:10'), doneAt: T('13:10') });
});

test('a job with no length has only a finish time', () => {
  const { ids, stop, plan, at, ticks, now } = day();
  stop('13:02', ids.heat, 'done');
  assert.deepEqual(whenOf(plan, at('13:02'), ids.heat), { state: 'done', at: T('13:02'), planned: T('13:05') });
  setWhen(plan, at('13:02'), ids.heat, T('12:57'));
  assert.equal(`${ticks[ids.heat].startedAt} ${ticks[ids.heat].doneAt}`, `${T('12:57')} ${T('12:57')}`);
  assert.equal(now('13:02', ids.heat).at, T('12:57'));
});

test('a job for any time has no planned time to offer', () => {
  const { ids, stop, plan, at, ticks } = day();
  stop('13:20', ids.dishwasher, 'started');
  assert.deepEqual(whenOf(plan, at('13:20'), ids.dishwasher), { state: 'started', at: T('13:20'), planned: null });
  setWhen(plan, at('13:20'), ids.dishwasher, T('13:05'));
  assert.equal(ticks[ids.dishwasher].startedAt, T('13:05'));
});

test('a start moved back takes the end of the step before it back too, so the two never overlap', () => {
  const { ids, stop, plan, at, ticks } = day();
  stop('13:00', ids.parboil, 'notStarted');
  stop('13:20', ids.dry, 'started');
  assert.deepEqual(ticks[ids.parboil], { state: 'done', startedAt: T('13:20'), doneAt: T('13:20'), settled: true }, 'settled when the next step began');
  setWhen(plan, at('13:20'), ids.dry, T('13:10'));
  assert.equal(ticks[ids.dry].startedAt, T('13:10'));
  assert.deepEqual(ticks[ids.parboil], { state: 'done', startedAt: T('13:10'), doneAt: T('13:10'), settled: true });
});

test('there is no "when" to set for a job that is to do or only assumed, or with no now', () => {
  const { doc, ids, stop, plan, at } = day();
  assert.equal(setWhen(plan, at('13:20'), ids.trim, T('13:00')), false);
  assert.equal(setWhen(plan, at('13:20'), ids.turkey, T('10:00')), false);
  assert.deepEqual(plan.progress, {});
  stop('13:20', ids.trim, 'started');
  const before = structuredClone(plan.progress);
  assert.equal(setWhen(plan, compute(doc, plan, OFF_DAY), ids.trim, T('13:00')), false);
  assert.equal(setWhen(plan, at('13:20'), ids.trim, NaN), false);
  assert.deepEqual(plan.progress, before);
});

test('a time Placido\'s fix wrote down for an assumed job is not one someone gave: it has no "when"', () => {
  const { ids, plan, at } = day();
  plan.progress[ids.turkey] = { state: 'started', startedAt: T('10:25'), doneAt: T('13:25'), assumed: true, due: T('10:25') };
  assert.equal(whenOf(plan, at('13:20'), ids.turkey), null);
});

/* ---------- not confirmed ---------- */

const names = (P) => notConfirmed(P).map((x) => (x.step ? `${x.unit.item.name}: ${x.step.label || x.step.kind}` : x.job?.name ?? x.text));

test('not confirmed at 13:20 with nothing ticked: every step, job, oven moment and reminder whose time has passed', () => {
  const { at } = day(), got = names(at('13:20'));
  for (const want of ['Turkey: oven', 'Roast potatoes: Parboil', 'Pigs in blankets: Wrap in bacon', 'Lay the table', 'Open the red so it can breathe', 'Turn the Single oven on to 200°C fan', 'Turkey: baste']) {
    assert.ok(got.includes(want), `expected ${want} among ${got.join(' | ')}`);
  }
  assert.equal(got.filter((n) => n === 'Turkey: baste').length, 2, 'both reminders so far');
  assert.ok(!got.includes('Sprouts: Trim and halve'), 'what is still to come is not in it');
  assert.ok(!got.includes('Empty the dishwasher'), 'a job for any time is never assumed');
});

test('a job assumed finished stays not confirmed, however long ago, until it is confirmed or answered', () => {
  for (const [answer, late] of [['done', false], ['started', false], ['notStarted', true]]) {
    const { ids, stop, at, now } = day();
    for (const time of ['13:01', '13:20', '14:20', '16:00', '23:00']) {
      assert.ok(notConfirmed(at(time)).some((x) => idOf(x) === ids.red), `expected it still there at ${time}`);
      assert.equal(`${now(time, ids.red).state} ${now(time, ids.red).implicit}`, 'done true');
    }
    stop('16:00', ids.red, answer);
    assert.ok(!notConfirmed(at('16:00')).some((x) => idOf(x) === ids.red), `expected "${answer}" to take it out`);
    assert.equal(now('16:01', ids.red).late, late);
  }
});

test('a job assumed started stays not confirmed until then too, and becomes assumed finished at its end', () => {
  const { ids, at, now, stop } = day();
  assert.equal(now('13:20', ids.table).state, 'started');
  assert.equal(now('13:40', ids.table).state, 'done');
  for (const time of ['13:20', '13:40', '15:00']) assert.ok(notConfirmed(at(time)).some((x) => idOf(x) === ids.table));
  stop('15:00', ids.table, 'done');
  assert.ok(!notConfirmed(at('15:00')).some((x) => idOf(x) === ids.table));
});

test('a reminder not confirmed stays when its step is only assumed over: the step confirmed takes it with it', () => {
  const { ids, at, stop } = day();
  const bastes = (time) => notConfirmed(at(time)).filter((x) => x.reminder && x.block.step.id === ids.turkey).map((x) => x.due);
  // The turkey is in the oven until 13:25, with a reminder to baste at 11:25 and at 12:25.
  for (const time of ['13:20', '13:25', '13:40', '18:00']) assert.deepEqual(bastes(time), [T('11:25'), T('12:25')], time);
  stop('13:40', at('13:40').reminders.find((x) => x.block.step.id === ids.turkey).id, 'done');
  assert.deepEqual(bastes('13:40'), [T('12:25')], 'expected one confirmed to leave by itself');
  stop('13:40', ids.turkey, 'done');
  assert.deepEqual(bastes('13:40'), []);
  assert.ok(at('13:40').reminders.filter((x) => x.block.step.id === ids.turkey).every((x) => x.state === 'done' && !x.implicit));
});

test('"All of them went to plan" confirms every one, and its undo puts them all back', () => {
  const { plan, at } = day(), P = at('13:20'), n = notConfirmed(P).length;
  assert.ok(n > 10);
  assert.equal(confirmAll(plan, P), n);
  assert.deepEqual(notConfirmed(at('13:20')), []);
  plan.progress = plan.undoAll.progress;
  assert.equal(notConfirmed(at('13:20')).length, n);
});

test('the steps the stops are built on still step on, and ask where they cannot', () => {
  const { ids, plan, at } = day();
  assert.equal(tick(plan, at('13:20'), ids.trim), 'ticked');
  assert.equal(tick(plan, at('13:21'), ids.trim), 'ticked');
  assert.equal(tick(plan, at('13:22'), ids.trim), 'ask');
  assert.equal(tick(plan, at('13:22'), ids.turkey), 'ask');
  untick(plan, at('13:22'), ids.trim, 'started');
  assert.equal(plan.progress[ids.trim].state, 'started');
});
