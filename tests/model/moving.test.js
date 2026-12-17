// One rule for what holds still, whatever moves the plan: Placido's fix, or a change by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { proposeFix, applyFix, refreshFix, nudgeReady } from '../../js/model/fix.js';
import { byHand } from '../../js/model/moving.js';
import { setField, addStep } from '../../js/model/edit.js';
import { tick, untick, confirmAll } from '../../js/model/progress.js';
import { hm, toMin } from '../../js/model/time.js';
import { stepOf, itemOf, realDay } from '../helpers.js';

const place = (P, b) => { const p = P.place.get(b.step.id); return p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : ''; };
const begun = (P) => ({
  ...Object.fromEntries(P.blocks.filter((b) => b.state !== 'notStarted').map((b) => [b.key, `${b.state} ${b.unconfirmed} ${hm(b.start)}–${hm(b.end)} ${place(P, b)}`])),
  ...Object.fromEntries(P.jobs.filter((j) => !j.any && j.state !== 'notStarted').map((j) => [j.job.id, `${j.state} ${j.unconfirmed} ${hm(j.start)}–${hm(j.end)}`])),
  ...Object.fromEntries(P.extras.filter((x) => x.state === 'done').map((x) => [x.id, `${x.unconfirmed} ${hm(x.at)}`])),
});
const drawn = (doc, plan, clock) => { const P = compute(doc, plan, clock); applyPicks(plan, P.picks); return P; };
const serveAt = (plan, time) => setField(plan, 'course', 'main', 'servedAt', time);

// How the day stands at 13:20 when the plan moves. In each the parboiling isn't started, so there's something to fix.
const DAYS = {
  'nothing else ticked': () => {},
  'everything else confirmed': ({ plan, at }) => {
    confirmAll(plan, at('13:20'));
    for (const s of itemOf(plan, 'Roast potatoes').parts[0].steps.slice(1)) delete plan.progress[s.id];
  },
  'the turkey ticked as started, late': ({ plan, at, block }) => { plan.progress[block(at('13:20'), 'Turkey', null, 'oven').step.id] = { state: 'started', startedAt: toMin('10:31'), doneAt: null }; },
  'a step started and never finished': ({ plan, at, block }) => { const b = block(at('13:20'), 'Stuffing balls'); plan.progress[b.step.id] = { state: 'started', startedAt: b.start - 4, doneAt: null }; },
  'a step still going': ({ plan, at, block }) => { const b = block(at('13:20'), 'Bread sauce'); plan.progress[b.step.id] = { state: 'started', startedAt: b.start, doneAt: null, saidAt: toMin('13:19') }; },
};
// Placido's fix, and the same change made by hand.
const ROUTES = {
  'Placido’s fix': ({ doc, plan, clock }) => { const fix = proposeFix(doc, plan, clock('13:20')); assert.equal(fix.kind, 'push'); applyFix(plan, fix); },
  'a serving time changed by hand': ({ doc, plan, clock }) => byHand(doc, plan, clock('13:20'), () => { serveAt(plan, '14:45'); }),
};

for (const [route, move] of Object.entries(ROUTES)) {
  for (const [name, setUp] of Object.entries(DAYS)) {
    test(`${route}, with ${name}: nothing ticked or unconfirmed moves`, () => {
      const day = realDay(), { doc, plan, at, clock, block } = day;
      setUp(day);
      untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
      const P = at('13:20'), before = begun(P), served = plan.courses[0].servedAt;
      assert.ok(Object.keys(before).length > 10);
      move(day);
      assert.notEqual(plan.courses[0].servedAt, served, 'expected the plan to have moved');
      const after = drawn(doc, plan, clock('13:20')), now = begun(after);
      for (const id of Object.keys(now)) if (id.startsWith('off:') && !(id in before)) delete now[id];
      assert.deepEqual(now, before);
      assert.ok(P.blocks.some((b, i) => b.state === 'notStarted' && after.blocks[i].start > b.start), 'expected what hasn\'t started to have moved');
      // And it stays where it was as the clock goes on, and across a second change.
      byHand(doc, plan, clock('13:24'), () => serveAt(plan, '15:10'));
      const later = begun(drawn(doc, plan, clock('13:24')));
      for (const id of Object.keys(before)) if (/^(done)/.test(before[id])) assert.equal(later[id], before[id], id);
    });
  }
}

test('any other change holds them too: nudging, adding a step, a longer one, another course', () => {
  for (const change of [
    (plan) => nudgeReady(plan, itemOf(plan, 'Turkey').parts[0].id, 15),
    (plan) => addStep(plan, itemOf(plan, 'Bread sauce').parts[0].id),
    (plan) => { stepOf(plan, 'Honey-roast carrots').mins += 20; },
    (plan) => { itemOf(plan, 'Stuffing balls').courseId = plan.courses[1].id; },
  ]) {
    const { doc, plan, at, clock } = realDay(), before = begun(at('13:20'));
    byHand(doc, plan, clock('13:20'), () => change(plan));
    const now = begun(drawn(doc, plan, clock('13:20')));
    for (const id of Object.keys(before)) if (!id.includes(':')) assert.equal(now[id], before[id], `${change}: ${id}`);
  }
});

test('a step under way that is itself given longer ends later, from the same start', () => {
  const { doc, plan, at, clock, block } = realDay(), b = block(at('13:20'), 'Turkey', null, 'oven');
  assert.equal(b.unconfirmed, true);
  byHand(doc, plan, clock('13:20'), () => { b.step.mins += 20; });
  const after = block(at('13:20'), 'Turkey', null, 'oven');
  assert.equal(`${after.start} ${after.end}`, `${b.start} ${b.end + 20}`);
});

test('moved by hand into the past, a step that hadn\'t come due is not started and late, not assumed', () => {
  const { doc, plan, at, clock } = realDay();
  const P = at('13:20'), todo = P.blocks.filter((b) => b.state === 'notStarted').map((b) => b.key), flagged = P.blocks.filter((b) => b.unconfirmed).map((b) => b.key);
  byHand(doc, plan, clock('13:20'), () => serveAt(plan, '13:55'));
  const after = at('13:20');
  for (const b of after.blocks.filter((x) => todo.includes(x.key))) assert.equal(`${b.state} ${b.start >= 800}`, 'notStarted true', b.key);
  assert.ok(after.blocks.filter((b) => b.late).length >= 2, 'expected some late');
  assert.ok(after.late.length, 'expected the plan to say the main won\'t be ready');
  assert.deepEqual(after.blocks.filter((b) => b.unconfirmed).map((b) => b.key), flagged);
  const late = after.blocks.filter((b) => b.late).map((b) => b.key);
  confirmAll(plan, after);
  assert.deepEqual(at('13:20').blocks.filter((b) => b.late).map((b) => b.key), late, 'expected "Everything up to now went to plan" to leave them');
});

test('a table job or an oven moved into the past is late too', () => {
  const { doc, plan, at, clock } = realDay();
  const P = at('13:20'), j = P.jobs.find((x) => !x.any && x.state === 'notStarted');
  byHand(doc, plan, clock('13:20'), () => setField(plan, 'job', j.job.id, 'doneBy', '13:00'));
  assert.equal(at('13:20').jobs.find((x) => x.job === j.job).late, true);
  const heat = at('13:20').extras.find((x) => x.type === 'on' || x.type === 'change' ? x.state === 'notStarted' : false);
  byHand(doc, plan, clock('13:20'), () => { doc.plans.find((p) => p === plan).items.forEach((i) => i.parts.forEach((p) => p.steps.forEach((s) => { if (heat.id.endsWith(':' + s.id)) nudgeReady(plan, p.id, 60); }))); });
  const now = at('13:20').extras.find((x) => x.id === heat.id);
  if (now && now.due + 5 <= 800) assert.equal(`${now.late} ${now.unconfirmed}`, 'true false');
});

test('moved back again, they are due afresh', () => {
  const { doc, plan, at, clock } = realDay();
  const was = at('13:20').blocks.map((b) => `${b.key} ${b.state} ${b.late} ${b.start}`);
  byHand(doc, plan, clock('13:20'), () => serveAt(plan, '13:55'));
  at('13:20');
  byHand(doc, plan, clock('13:20'), () => serveAt(plan, '14:30'));
  assert.deepEqual(at('13:20').blocks.map((b) => `${b.key} ${b.state} ${b.late} ${b.start}`), was);
});

test('a job\'s own time changed by hand is taken at its word', () => {
  const { doc, plan, at, clock } = realDay();
  const j = at('13:20').jobs.find((x) => x.job.name === 'Open the red so it can breathe');
  assert.equal(j.unconfirmed, true);
  byHand(doc, plan, clock('13:20'), () => serveAt(plan, '14:45'));
  byHand(doc, plan, clock('13:20'), () => setField(plan, 'job', j.job.id, 'doneBy', '14:00'), j.job.id);
  const now = at('13:20').jobs.find((x) => x.job.id === j.job.id);
  assert.equal(`${now.state} ${hm(now.by)}`, 'notStarted 14:00');
});

test('off the day and in a rehearsal, a change by hand replans the day, and writes no ticks', () => {
  for (const rehearsing of [false, true]) {
    const { doc, plan } = realDay(), off = { today: '2026-12-14', minutes: 1140 };
    if (rehearsing) plan.rehearsalTime = 800;
    byHand(doc, plan, off, () => serveAt(plan, '15:00'));
    assert.deepEqual([plan.progress, plan.rehearsalProgress], [{}, {}]);
  }
});

test('Placido never offers a "ready earlier" that would start something in the past', () => {
  const { doc, plan, at, clock } = realDay();
  Object.assign(stepOf(plan, 'Pigs in blankets'), { ovenId: 'double', tempC: 160 });
  stepOf(plan, 'Sprouts').ovenId = 'double';
  itemOf(plan, 'Pigs in blankets').parts[0].holdMins = 60;
  let offered = 0;
  for (let m = 770; m < 860; m += 5) {
    const P = at(m), fix = proposeFix(doc, plan, clock(m));
    if (fix.kind === 'none') continue;
    offered++;
    for (const [i, b] of P.blocks.entries()) if (b.state === 'notStarted') assert.ok(fix.P.blocks[i].state === 'notStarted' && (fix.P.blocks[i].due >= m || b.late), `${hm(m)} ${b.key}`);
    assert.equal(refreshFix(doc, plan, clock(m + 180), fix), null);
  }
  assert.ok(offered > 2);
});

test('an answer about a step that was assumed still holds after a change', () => {
  const { doc, plan, at, clock, block } = realDay();
  byHand(doc, plan, clock('13:20'), () => serveAt(plan, '14:45'));
  const b = block(at('13:20'), 'Turkey', null, 'oven');
  tick(plan, at('13:20'), b.step.id, { yes: true });
  assert.deepEqual(plan.progress[b.step.id], { state: 'started', startedAt: b.start, doneAt: null, due: 625 });
});
