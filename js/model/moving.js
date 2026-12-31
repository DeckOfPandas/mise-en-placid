// One rule for whatever moves the plan on its own day. What's ticked, or taken to have happened, stays where it
// was; and what hadn't come due can't land in the past and be taken to have happened: nobody has started it.
import { compute, applyPicks } from './compute.js';
import { holdAssumed, sayNotStarted, nowOf, idOf } from './progress.js';

const all = (P) => [...P.blocks, ...P.jobs, ...P.extras, ...P.reminders];

// Steps, jobs and moments taken to have happened in `after` that were still to do in `before`. A step that's new
// counts; an oven or wash moment that's new doesn't, because it may stand for one that was done.
export function landedInThePast(before, after) {
  const was = new Map(all(before).map((x) => [idOf(x), x]));
  return all(after).filter((x) => {
    const old = was.get(idOf(x));
    return x.implicit && !x.unfinished && (old ? old.state === 'notStarted' : !!x.step);
  });
}

// Before a change made by hand, and after it: settle() takes what holdStill() gave. Between them the plan may
// change in any way. itself: the id of a job whose own time is what's changing, so it isn't held.
// In a rehearsal, or on another day, what's only assumed hasn't happened, so the whole plan moves and settle() has
// nothing to do. What someone ticked keeps when it was due, and a rest that a tick started early or brought forward
// keeps when it ends (holdAssumed's `whole`): without them the move would make every finished step early.
export function holdStill(doc, plan, clock, itself = null) {
  const P = compute(doc, plan, clock);
  if (nowOf(plan, clock) == null || plan.rehearsalTime != null) { holdAssumed(plan, P, itself, true); return null; }
  applyPicks(plan, P.picks);
  holdAssumed(plan, P, itself);
  return { plan, clock, P };
}

export function settle(doc, held) {
  if (!held || !doc.plans.includes(held.plan)) return;
  const after = compute(doc, held.plan, held.clock);
  if (after.now != null) sayNotStarted(held.plan, after.now, landedInThePast(held.P, after).map(idOf));
}

export function byHand(doc, plan, clock, change, itself = null) {
  const held = holdStill(doc, plan, clock, itself);
  change();
  settle(doc, held);
}
