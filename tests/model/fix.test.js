import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, applyPicks } from '../../js/model/compute.js';
import { proposeFix, applyFix, undoFix, refreshFix, problems } from '../../js/model/fix.js';
import { tick, untick, confirmAll, useRealTime } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { t } from '../../js/strings.js';
import { christmas, planOf, itemOf, stepOf, realDay, OFF_DAY } from '../helpers.js';

const clashes = (P) => P.issues.filter((i) => i.lvl === 'bad').map((i) => i.msg);
const place = (P, b) => { const p = P.place.get(b.step.id); return p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : ''; };

// Everything that has happened, or is taken to have: steps, jobs and moments, with when and where.
const begun = (P) => ({
  ...Object.fromEntries(P.blocks.filter((b) => b.state !== 'notStarted').map((b) => [b.key, `${b.state} ${b.unconfirmed} ${hm(b.start)}–${hm(b.end)} ${place(P, b)}`])),
  ...Object.fromEntries(P.jobs.filter((j) => !j.any && j.state !== 'notStarted').map((j) => [j.job.id, `${j.state} ${j.unconfirmed} ${hm(j.start)}–${hm(j.end)}`])),
  ...Object.fromEntries(P.extras.filter((x) => x.state === 'done').map((x) => [x.id, `${x.unconfirmed} ${hm(x.at)}`])),
});

const drawn = (doc, plan, clock) => { const P = compute(doc, plan, clock); applyPicks(plan, P.picks); return P; };

// Each way a day can be when Placido is asked: [name, kind of fix, doc, plan, clock].
function* days() {
  for (const rehearsing of [false, true]) {
    for (const ticked of ['nothing', 'everything', 'some']) {
      for (const [trouble, kind, times] of [['parboiling not started', 'push', ['13:20', '13:40']], ['clash', 'shift', ['09:00', '12:50']]]) {
        for (const time of times) {
          const { doc, plan, clock, at, block } = realDay();
          const now = clock(time);
          if (rehearsing) plan.rehearsalTime = now.minutes;
          let P = at(time);
          if (ticked === 'everything') {
            for (const x of [...P.blocks, ...P.jobs.filter((j) => !j.any)]) {
              if (x.state !== 'notStarted') plan.progress[x.step?.id ?? x.job.id] = { state: x.state, startedAt: x.start, doneAt: x.state === 'done' ? x.end : null };
            }
            if (rehearsing) { plan.rehearsalProgress = plan.progress; plan.progress = {}; }
          }
          if (ticked === 'some') tick(plan, P, block(P, 'Turkey', 'Butter, season and stuff the neck').step.id);
          const ticks = rehearsing ? plan.rehearsalProgress : plan.progress;
          if (kind === 'push') for (const b of P.blocks.filter((x) => x.unit.item.name === 'Roast potatoes').slice(1)) delete ticks[b.step.id];
          if (kind === 'push') untick(plan, at(time), block(at(time), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
          else if (time === '09:00') stepOf(plan, 'Roast potatoes').ovenId = 'double'; // at 200°C, with the turkey at 160°C
          else {
            Object.assign(stepOf(plan, 'Pigs in blankets'), { ovenId: 'double', tempC: 160 });
            stepOf(plan, 'Sprouts').ovenId = 'double';
            itemOf(plan, 'Pigs in blankets').parts[0].holdMins = 60;
          }
          P = drawn(doc, plan, now);
          yield [`${rehearsing ? 'rehearsing' : 'on the day'}, ${time}, ${trouble}, ${ticked} ticked`, doc, plan, now, P];
        }
      }
    }
  }
}

test('no kind of fix moves anything ticked or assumed, offers what doesn\'t clear the problem, or starts something in the past', () => {
  const seen = { push: 0, shift: 0, none: 0 };
  let fixed = 0;
  for (const [name, doc, plan, clock, P] of days()) {
    assert.ok(problems(P).length, `${name}: expected something to fix`);
    const fix = proposeFix(doc, plan, clock), before = begun(P), todo = P.blocks.filter((b) => b.state === 'notStarted').map((b) => b.key);
    seen[fix.kind]++;
    if (fix.kind === 'none') continue;
    applyFix(plan, fix);
    const after = drawn(doc, plan, clock), now = begun(after);
    // A longer gap can bring an "oven off" that wasn't in the plan before; nothing that was may change.
    for (const id of Object.keys(now)) if (id.startsWith('off:') && !(id in before)) delete now[id];
    assert.deepEqual(now, before, `${name}: ${fix.text}`);
    fixed += Object.keys(before).length;
    for (const key of todo) {
      const b = after.blocks.find((x) => x.key === key);
      assert.ok(b.state === 'notStarted' && b.start >= P.now, `${name}: ${key} now starts in the past`);
    }
    const shown = problems(P)[0];
    if (shown.late) assert.deepEqual(after.late, [], name);
    else assert.ok(!problems(after).some((i) => i.ids.join() === shown.ids.join()), `${name}: still ${shown.msg}`);
    assert.ok(problems(after).length < problems(P).length, name);
  }
  assert.ok(seen.push >= 6 && seen.shift >= 8 && fixed > 100, `expected both kinds of fix over days under way; got ${JSON.stringify(seen)}, ${fixed}`);
});

test('it\'s all gone wrong: Placido serves the main at 14:50 and the pudding at 16:50, and then nothing is late', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong');
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.equal(fix.kind, 'push');
  assert.match(fix.text, /^Serve the main at 14:50, not 14:30\. Pudding moves to 16:50\./);
  applyFix(plan, fix);
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['14:50', '16:50']);
  assert.deepEqual(compute(doc, plan, OFF_DAY).late, [], 'expected nothing late after the fix');
});

test('a plan with only a clash gets "ready earlier", not a new serving time', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  useRealTime(plan); // on another day: nothing has begun
  stepOf(plan, 'Roast potatoes').ovenId = 'double';
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.equal(fix.kind, 'shift');
  assert.equal(fix.text, 'Have Turkey ready 10 mins earlier (it holds for 30). Everything else is fine.');
  applyFix(plan, fix);
  assert.equal(plan.items.find((i) => i.name === 'Turkey').parts[0].readyEarlyMins, 10);
  assert.deepEqual(plan.courses.map((c) => c.servedAt), ['14:30', '16:30'], 'expected the serving times untouched');
});

test('with the turkey already in, the same clash is never mended by moving the turkey', () => {
  for (const rehearsing of [false, true]) {
    const { doc, plan, clock } = realDay();
    if (rehearsing) plan.rehearsalTime = 660;
    stepOf(plan, 'Roast potatoes').ovenId = 'double';
    const P = drawn(doc, plan, clock('11:00')), fix = proposeFix(doc, plan, clock('11:00'));
    assert.ok(clashes(P).length);
    assert.doesNotMatch(fix.text, /Turkey/);
  }
});

test('what was assumed stays where it was after the fix, still flagged, and can still be confirmed', () => {
  const { doc, plan, at, clock, block } = realDay();
  untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
  const turkey = block(at('13:20'), 'Turkey', null, 'oven'), sauce = at('13:20').blocks.find((b) => b.unit.item.name === 'Stuffing balls' && b.state === 'done');
  applyFix(plan, proposeFix(doc, plan, clock('13:20')));
  assert.notEqual(plan.courses[0].servedAt, '14:30');
  const now = block(at('13:21'), 'Turkey', null, 'oven');
  assert.equal(`${now.state} ${now.unconfirmed} ${hm(now.start)}–${hm(now.end)}`, `started true ${hm(turkey.start)}–${hm(turkey.end)}`);
  const later = block(at('13:40'), 'Turkey', null, 'oven');
  assert.equal(`${later.state} ${later.unconfirmed} ${later.overdue} ${hm(later.end)}`, `done true false ${hm(turkey.end)}`, 'expected it to finish as planned, not run over');
  tick(plan, at('13:21'), sauce.step.id, { yes: true });
  assert.deepEqual(plan.progress[sauce.step.id], { state: 'done', startedAt: sauce.start, doneAt: sauce.end, due: sauce.start });
  confirmAll(plan, at('13:21'));
  assert.equal(Object.values(plan.progress).some((x) => x.assumed), false);
});

test('undoing a fix restores serving times, oven, shelf and tin choices, and ticks exactly', () => {
  for (const [name, doc, plan, clock] of days()) {
    const fix = proposeFix(doc, plan, clock);
    if (fix.kind === 'none') continue;
    const was = structuredClone(plan), before = compute(doc, plan, clock);
    applyFix(plan, fix);
    drawn(doc, plan, clock);
    assert.notDeepEqual(plan, was);
    undoFix(doc, plan, clock);
    assert.deepEqual(plan, was, name);
    const after = compute(doc, plan, clock);
    assert.deepEqual(after.blocks.map((b) => `${b.start} ${place(after, b)}`), before.blocks.map((b) => `${b.start} ${place(before, b)}`), name);
  }
});

test('the proposal carries the plan as it would be, and that is exactly what "Make it so" gives', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong'), was = structuredClone(plan);
  const fix = proposeFix(doc, plan, OFF_DAY);
  assert.deepEqual(plan, was, 'expected asking to change nothing');
  assert.equal(fix.plan.courses[0].servedAt, '14:50');
  applyFix(plan, fix);
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual(P.blocks.map((b) => `${b.key} ${b.start} ${place(P, b)}`), fix.P.blocks.map((b) => `${b.key} ${b.start} ${place(fix.P, b)}`));
});

test('a proposal left on screen is checked again as the clock moves, and goes once it wouldn\'t work', () => {
  const { doc, plan, at, clock, block } = realDay();
  untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
  at('13:20');
  const fix = proposeFix(doc, plan, clock('13:20'));
  assert.equal(refreshFix(doc, plan, clock('13:20'), fix).text, fix.text);
  assert.equal(refreshFix(doc, plan, clock('14:10'), fix), null);
});

test('a clash that stays is said to stay', () => {
  const { doc, plan, at, clock, block } = realDay();
  // The gravy and the pancetta are both set to zone 2, and are on the hob together whenever the main is served.
  itemOf(plan, 'Gravy').parts[0].steps.find((s) => s.kind === 'hob').hobZoneId = 'z2';
  stepOf(plan, 'Cabbage with pancetta and chestnuts', 'Fry until crisp').hobZoneId = 'z2';
  untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
  at('13:20');
  const fix = proposeFix(doc, plan, clock('13:20'));
  assert.equal(fix.kind, 'push');
  assert.match(fix.text, /That still leaves 1 clash\.$/);
  assert.ok(!fix.text.includes(t('fix.pushFits').trim()), 'expected nothing said to be fine while a clash is left');
});
