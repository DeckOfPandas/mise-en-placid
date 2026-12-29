// On the real day, a step whose time has passed with no tick is taken to have gone to plan, and flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { tick, untick } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { planRows, nextStrip, nextHTML, dayHTML } from '../../js/views/plan.js';
import { realDay } from '../helpers.js';

const states = (P) => Object.fromEntries(P.blocks.map((b) => [b.key, b.state]));
const bad = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);

test('nothing ticked at 13:20 on the calm day: flags, no clashes, nothing late, and the day as planned', () => {
  const { doc, plan, at } = realDay();
  const planned = new Map(at('09:00').blocks.map((b) => [b.key, `${hm(b.start)}–${hm(b.end)}`]));
  const P = at('13:20');
  assert.deepEqual(bad(P), []);
  assert.deepEqual(P.late, []);
  assert.deepEqual(P.blocks.filter((b) => b.late || b.overdue).map((b) => b.key), []);
  for (const b of P.blocks) {
    assert.equal(`${hm(b.start)}–${hm(b.end)}`, planned.get(b.key), `expected ${b.key} to stay where it was planned`);
    const want = b.start >= 800 ? 'notStarted' : b.end <= 800 ? 'done' : 'started';
    assert.equal(b.state, want, b.key);
    assert.equal(b.unconfirmed, want !== 'notStarted', `expected ${b.key} ${want === 'notStarted' ? 'not ' : ''}to be flagged`);
  }
  assert.ok(P.blocks.filter((b) => b.unconfirmed).length > 8, 'expected a list of flags');
  for (const name of ['Open the red so it can breathe', 'Lay the table']) {
    const j = P.jobs.find((x) => x.job.name === name);
    assert.equal(`${j.unconfirmed} ${j.late}`, 'true false', `expected ${name} flagged, not late`);
  }
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['14:30', '16:30']);
  assert.ok(doc);
});

test('a step due this very minute is not flagged yet', () => {
  const { at, block } = realDay();
  const start = block(at('09:00'), 'Roast potatoes').start;
  assert.equal(block(at(start), 'Roast potatoes').state, 'notStarted');
  assert.equal(block(at(start + 1), 'Roast potatoes').unconfirmed, true);
});

test('a tap asks; the answer "Yes" confirms what was assumed, at its planned times, not now', () => {
  const { plan, at, block } = realDay();
  const P = at('13:20'), under = P.blocks.find((b) => b.unconfirmed && b.state === 'started'), over = P.blocks.find((b) => b.unconfirmed && b.state === 'done');
  for (const b of [under, over]) assert.equal(tick(plan, P, b.step.id), 'ask');
  assert.deepEqual(plan.progress, {}, 'expected one tap to confirm nothing');
  assert.equal(tick(plan, P, under.step.id, { yes: true }), 'ticked');
  assert.deepEqual(plan.progress[under.step.id], { state: 'started', startedAt: under.start, doneAt: null });
  assert.equal(tick(plan, P, over.step.id, { yes: true }), 'ticked');
  assert.deepEqual(plan.progress[over.step.id], { state: 'done', startedAt: over.start, doneAt: over.end });
  const after = at('13:20');
  for (const b of [under, over]) {
    const now = after.blocks.find((x) => x.key === b.key);
    assert.equal(`${now.state} ${now.unconfirmed} ${now.start}–${now.end}`, `${b.state} false ${b.start}–${b.end}`);
  }
  assert.equal(block(after, 'Roast potatoes').state, 'done');
});

test('"Not started" makes it late, and only then does the plan move', () => {
  const { plan, at, block } = realDay();
  const P = at('13:20'), b = block(P, 'Roast potatoes', 'Parboil');
  untick(plan, P, b.step.id, 'notStarted');
  const after = at('13:20'), parboil = block(after, 'Roast potatoes', 'Parboil');
  assert.equal(`${parboil.late} ${parboil.state} ${hm(parboil.start)}`, 'true notStarted 13:20');
  const roast = after.blocks.find((x) => x.unit === parboil.unit && x.step.kind === 'oven');
  assert.equal(`${roast.state} ${roast.unconfirmed} ${roast.late}`, 'notStarted false false', 'expected what follows to wait, not to be assumed');
  assert.ok(roast.start > block(P, 'Roast potatoes', null, 'oven').start);
  assert.ok(after.late.some((x) => x.item.name === 'Roast potatoes'));
});

test('"Not started" said before its time is no more than unticking', () => {
  const { plan, at, block } = realDay();
  const P = at('11:00'), b = block(P, 'Roast potatoes');
  tick(plan, P, b.step.id);
  untick(plan, at('11:01'), b.step.id, 'notStarted');
  assert.equal(plan.progress[b.step.id], undefined);
  assert.equal(block(at('13:20'), 'Roast potatoes').unconfirmed, true, 'expected it flagged later like any other, not late');
});

test('a step after one that really ended late is assumed to follow it, not to overlap it', () => {
  const { plan, at, block } = realDay();
  const P = at('12:00'), peel = block(P, 'Roast potatoes'), [p, q] = P.blocks.filter((b) => b.unit === peel.unit);
  plan.progress[p.step.id] = { state: 'done', startedAt: 750, doneAt: q.start + 10 };
  const next = at(q.start + 12).blocks.find((b) => b.key === q.key);
  assert.equal(`${next.unconfirmed} ${next.start}`, `true ${q.start + 10}`);
});

test('a step somebody says is still going runs over, and what follows waits', () => {
  const { plan, at, block } = realDay();
  const parboil = block(at('09:00'), 'Roast potatoes', 'Parboil');
  plan.progress[parboil.step.id] = { state: 'started', startedAt: parboil.start, doneAt: null, saidAt: parboil.end + 1 };
  const P = at(parboil.end + 5), now = P.blocks.find((b) => b.key === parboil.key), next = P.blocks.filter((b) => b.unit === now.unit)[2];
  assert.equal(`${now.overdue} ${now.unconfirmed}`, 'true false');
  assert.equal(`${next.state} ${next.unconfirmed}`, 'notStarted false');
});

test('a rehearsal assumes the same but flags nothing', () => {
  const { plan, at } = realDay();
  plan.rehearsalTime = 800;
  const P = at('13:20');
  assert.ok(P.blocks.some((b) => b.implicit));
  assert.equal(P.blocks.filter((b) => b.unconfirmed).length + P.jobs.filter((j) => j.unconfirmed).length, 0);
});

test('table jobs: confirmed by a tap, late only once someone says not started', () => {
  const { plan, at } = realDay();
  const job = (P) => P.jobs.find((j) => j.job.name === 'Lay the table');
  const j = job(at('13:20'));
  assert.equal(`${j.state} ${j.unconfirmed} ${hm(j.start)}`, 'started true 13:10');
  untick(plan, at('13:20'), j.job.id, 'notStarted');
  assert.equal(`${job(at('13:20')).late} ${job(at('13:20')).state}`, 'true notStarted');
  tick(plan, at('13:20'), j.job.id);
  assert.equal(`${job(at('13:25')).state} ${hm(job(at('13:25')).start)}`, 'started 13:20');
});

test('each row says "Not confirmed" and has a dotted stop, the band counts them, and the Next line is about one', () => {
  const { plan, at } = realDay();
  const P = at('13:20'), rows = planRows(plan, P), flagged = rows.filter((r) => r.unconfirmed);
  assert.ok(flagged.length > 8);
  const strip = nextStrip(plan, P);
  assert.deepEqual(strip.late, []);
  // A reminder's row is "Order by time"'s own: planRows() has none.
  const reminders = P.reminders.filter((r) => r.unconfirmed).length, all = flagged.length + reminders;
  assert.equal(reminders, 2);
  assert.equal(strip.unticked.length, all);
  const html = nextHTML(plan, P), day = dayHTML(plan, P, { planOrder: 'time', planWindow: 'near' }).rows;
  assert.ok(html.includes(`<b>${strip.unticked.length} not confirmed</b>`), html);
  assert.equal((html.match(/class="nextline/g) || []).length, 1);
  assert.match(html.split('class="nextline')[1], /class="mark m-(started|done) on imp"/);
  assert.equal((day.match(/class="drow [^"]*s-unconfirmed/g) || []).length, all);
  assert.equal((day.match(/class="drow k-reminder s-unconfirmed/g) || []).length, reminders);
  assert.equal((day.match(/Not confirmed · assumed/g) || []).length, all);
  assert.equal((day.match(/class="mark m-\w+ on imp"/g) || []).length, all, 'one dotted stop a row');
  assert.deepEqual(Object.keys(states(P)).length, P.blocks.length);
});
