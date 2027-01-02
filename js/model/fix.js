// Placido, please fix this: one proposal, never a list. Each is tried out on a copy of the plan, with the
// clock and the ticks as they are, and offered only if it clears the problem and moves nothing that's begun.
import { toMin, hm } from './time.js';
import { inOven } from './planner.js';
import { t } from '../strings.js';
import { compute, timing, applyPicks, samePlace, sameOnHob } from './compute.js';
import { dueTimes, holdAssumed, sayNotStarted, idOf } from './progress.js';
import { moveCourses } from './schedule.js';
import { byHand, landedInThePast } from './moving.js';
import { snapshot, restore, keepForUndo, restoreFix } from './undo.js';

const PUSH_LIMIT = 180, PUSH_BUDGET = 4000, SHIFT_BUDGET = 3000;

// What's broken, the worst first: the first is the one the broken box shows.
export const problems = (P) => P.issues.filter((i) => i.lvl === 'bad').sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0));
const about = (i) => [...i.ids].sort().join();

function clears(P, after) {
  const [shown] = problems(P), was = new Set(problems(P).filter((i) => !i.late).map(about)), left = problems(after);
  if (after.late.length || !left.every((i) => was.has(about(i)))) return false;
  return !!shown && (shown.late || !left.some((i) => about(i) === about(shown)));
}

// What's ticked or assumed keeps its times, and a step its place; and nothing else is moved into the past.
const keepsThePast = (P, after) => P.jobs.every((a, i) => {
  const b = after.jobs[i];
  return a.any || (a.state === b.state && (a.state === 'notStarted' || (a.start === b.start && a.end === b.end)));
}) && P.blocks.every((a, i) => {
  const b = after.blocks[i];
  if (a.state === 'notStarted') return b.state === 'notStarted' && (P.now == null || b.start >= P.now);
  return a.state === b.state && a.start === b.start && a.end === b.end && samePlace(P.place.get(a.step.id), after.place.get(b.step.id))
    && (a.step.kind !== 'hob' || sameOnHob(P.onHob(a.step), after.onHob(b.step)));
});

// Serving moved with nothing to clear (early.js): no food is late, no step or job is due before now, and no clash is new.
function addsNothing(P, after) {
  const was = new Set(problems(P).map(about)), newlyLate = (list, old) => list.some((x, i) => x.late && !old[i].late);
  return !after.late.length && !newlyLate(after.blocks, P.blocks) && !newlyLate(after.jobs, P.jobs) && problems(after).every((i) => was.has(about(i)));
}

// A copy of the plan with the change made, and what is only assumed held where it is.
function changed(plan, P, change) {
  const tried = structuredClone(plan);
  applyPicks(tried, P.picks);
  holdAssumed(tried, P);
  if (change.servedAt) moveCourses(tried, change.servedAt);
  if (change.unitId) nudgeReady(tried, change.unitId, change.mins);
  return tried;
}

// passes(P, after): what the plan as tried must do, on top of keeping the past.
function tryOut(doc, plan, P, clock, change, budget, passes = clears) {
  const tried = changed(plan, P, change);
  let after = compute(doc, tried, clock, { budget });
  if (!keepsThePast(P, after) || !passes(P, after)) return null;
  // A moment this puts in the past is late, as it would be moved by hand. It moves nothing, so the fix still holds.
  const passed = tried.rehearsalTime == null ? landedInThePast(P, after) : [];
  if (passed.length) {
    sayNotStarted(tried, P.now, passed.map(idOf));
    after = compute(doc, tried, clock, { budget });
  }
  return { plan: tried, P: after };
}

// Serving at other times, { courseId: "HH:MM" }, tried as a fix is: { plan, P } as it would be, or null.
export const tryServing = (doc, plan, P, clock, servedAt, budget) => tryOut(doc, plan, P, clock, { servedAt }, budget, addsNothing);
// Where tryServing() would have the steps: timing()'s blocks for the same copy, with nothing placed, so at a fraction
// of the cost. Whether serving can be then is tryServing()'s to say.
export const timesServing = (plan, P, servedAt) => timing(changed(plan, P, { servedAt }), P.now).blocks;
export const SEARCH_BUDGET = PUSH_BUDGET;

// The proposal: `plan` and `P` are the plan as it would be, for a view to draw before and after.
function offer(plan, P, change, tried) {
  const left = problems(tried.P).length, kind = change.unitId ? 'shift' : 'push';
  const text = change.unitId ? shiftText(P, change) + (left ? '' : t('fix.shiftFits')) : pushText(plan, P, tried) + (left ? '' : t('fix.pushFits'));
  const rest = (change.unitId ? '' : pushRest(plan, P, tried, stepsText(P, tried))) + (left ? t('fix.shiftLeft', { n: left }) : '');
  const head = change.unitId ? shiftText(P, change) : t('fix.push', moves(plan, tried)[0]);
  return { planId: plan.id, kind, change, text: text + (left ? t('fix.shiftLeft', { n: left }) : ''), said: { head, rest: rest.trim() }, ...tried };
}

function shiftText(P, { unitId, mins }) {
  const unit = P.units.find((u) => u.id === unitId);
  return t('fix.shift', { unit: unit.full, mins, hold: unit.holdMins });
}

const moves = (plan, tried) => plan.courses.map((c, i) => ({ course: c.name, old: c.servedAt, at: tried.plan.courses[i].servedAt })).filter((x) => x.old !== x.at);
const pushText = (plan, P, tried) => t('fix.push', moves(plan, tried)[0]) + pushRest(plan, P, tried);

// What moves from one P to another, by id: it hasn't begun, isn't late, and is due at another time.
export function movedBetween(P, next) {
  const was = dueTimes(P), then = dueTimes(next), out = new Map();
  for (const x of [...next.blocks, ...next.extras, ...next.jobs]) {
    const id = idOf(x);
    if (x.state === 'notStarted' && !x.late && was.has(id) && then.has(id) && was.get(id) !== then.get(id)) out.set(id, then.get(id) - was.get(id));
  }
  return out;
}

// How many steps move and by how much, table jobs aside. Not all move by as much, nor at all: one that follows
// something already cooking goes by that.
function stepsText(P, tried) {
  const jobs = new Set(P.jobs.map(idOf)), by = new Map();
  for (const [id, mins] of movedBetween(P, tried.P)) if (!jobs.has(id)) by.set(mins, (by.get(mins) || 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1]).map(([mins, n]) => t(mins > 0 ? 'fix.stepsLater' : 'fix.stepsEarlier', { n, mins: t('fix.minutes', { n: Math.abs(mins) }) })).join('');
}

function pushRest(plan, P, tried, steps = '') {
  const rest = moves(plan, tried).slice(1);
  const moved = [], said = new Set();
  for (const b of P.blocks) {
    if (!inOven(b.step) || b.state !== 'notStarted') continue;
    const a = P.place.get(b.step.id), z = tried.P.place.get(b.step.id);
    if (a && z && a.oven.id !== z.oven.id && !said.has(b.unit.title)) {
      said.add(b.unit.title);
      const oven = z.oven.name.toLowerCase().startsWith('microwave') ? z.oven.name : z.oven.name.toLowerCase();
      moved.push(t('fix.pushMoved', { unit: b.unit.title, verb: t(/s$/.test(b.unit.title) ? 'fix.verbPlural' : 'fix.verbSingular'), oven }));
    }
  }
  const jobs = P.jobs.filter((j, i) => j.state === 'notStarted' && j.job.doneBy !== tried.plan.jobs[i].doneBy).length;
  return rest.map((x) => t('fix.pushOther', x)).join('') + steps + (jobs ? t('fix.pushJobs', { n: jobs }) : '') + moved.slice(0, 2).map((x) => ' ' + x).join('');
}

export function proposeFix(doc, plan, clock, P = compute(doc, plan, clock)) {
  const none = (key) => { const [head, ...rest] = t(key).split(/(?<=\.) /); return { planId: plan.id, kind: 'none', text: t(key), said: { head, rest: rest.join(' ') } }; };
  // Found with a small budget; what's offered is what the page will draw with the whole of it.
  const settled = (change) => tryOut(doc, plan, P, clock, change);

  if (P.late.length) {
    const from = Math.min(...P.late.map((x) => x.serve));
    for (let d = 5; d <= PUSH_LIMIT; d += 5) {
      const change = { servedAt: Object.fromEntries(plan.courses.filter((c) => toMin(c.servedAt) != null && toMin(c.servedAt) >= from).map((c) => [c.id, hm(toMin(c.servedAt) + d)])) };
      const tried = tryOut(doc, plan, P, clock, change, PUSH_BUDGET) && settled(change);
      if (tried) return offer(plan, P, change, tried);
    }
    return none('fix.pushNone');
  }

  // The smallest "ready earlier" that helps: fewest clashes left, then fewest minutes, then the best fit.
  const involved = new Set(P.issues.filter((i) => i.lvl === 'bad').flatMap((i) => i.ids)), found = [];
  for (const unit of P.units) {
    const mine = P.blocks.filter((b) => b.unit === unit), todo = mine.filter((b) => b.state === 'notStarted');
    if (!todo.some((b) => inOven(b.step)) && !todo.some((b) => involved.has(b.key))) continue;
    for (let mins = 5; mins <= unit.holdMins - unit.readyEarlyMins; mins += 5) {
      const change = { unitId: unit.id, mins }, tried = tryOut(doc, plan, P, clock, change, SHIFT_BUDGET);
      if (tried) { found.push({ change, left: problems(tried.P).length, soft: tried.P.solution.soft }); break; }
    }
  }
  found.sort((a, b) => a.left - b.left || a.change.mins - b.change.mins || a.soft - b.soft);
  for (const { change } of found) {
    const tried = settled(change);
    if (tried) return offer(plan, P, change, tried);
  }
  return none('fix.none');
}

// The same proposal with the clock and the ticks as they are now, or null if it would no longer do.
// P: the plan as computed now, if it has been.
export function refreshFix(doc, plan, clock, fix, P = null) {
  if (fix.kind === 'none') return fix;
  P ||= compute(doc, plan, clock);
  const tried = tryOut(doc, plan, P, clock, fix.change);
  return tried && offer(plan, P, fix.change, tried);
}

// Makes the plan as proposed, and keeps what undoing it needs in the plan, until the plan next changes. P: the plan as
// it was, for when each thing that moves was due.
export function applyFix(plan, fix, P = null) {
  if (!fix.plan) return;
  const old = P && dueTimes(P), due = P && Object.fromEntries([...movedBetween(P, fix.P).keys()].map((id) => [id, old.get(id)]));
  const was = snapshot(plan);
  restore(plan, snapshot(fix.plan));
  holdAssumed(plan, fix.P);
  keepForUndo(plan, was, due);
}

// Undoing it moves the plan too, so what has happened since holds still.
export function undoFix(doc, plan, clock) {
  const was = plan.undo;
  if (!was) return;
  byHand(doc, plan, clock, () => { restoreFix(plan, was); delete plan.undo; });
}

// Have a part (or an item's finish) ready `mins` earlier; never later than just in time.
export function nudgeReady(plan, unitId, mins) {
  const holder = unitId.endsWith('~fin')
    ? plan.items.find((i) => i.id + '~fin' === unitId)?.finish
    : plan.items.flatMap((i) => i.parts).find((p) => p.id === unitId);
  if (holder) holder.readyEarlyMins = Math.max(0, (+holder.readyEarlyMins || 0) + mins);
}
