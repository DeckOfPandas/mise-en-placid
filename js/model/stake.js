// What the meal stands to lose if a job nobody has confirmed hasn't in fact been started.
import { timing } from './compute.js';
import { toMin } from './time.js';
import { inOven } from './planner.js';

// How late each course would be: { courseId: mins }, with no place for one that's in time.
function lateness(plan, now) {
  const out = {};
  for (const x of timing(plan, now).late) out[x.course?.id] = Math.max(out[x.course?.id] || 0, x.ready - x.serve);
  return out;
}

// As if someone had said "Not started" at `now`.
const without = (plan, id, now) => lateness({ ...plan, progress: { ...plan.progress, [id]: { state: 'notStarted', saidAt: now } } }, now);

// The course it would make latest, of those it would make later than they already are.
function worst(plan, id, now, as) {
  const after = without(plan, id, now);
  return plan.courses.filter((c) => (after[c.id] || 0) > (as[c.id] || 0)).map((course) => ({ course, mins: after[course.id] }))
    .sort((a, b) => b.mins - a.mins || toMin(a.course.servedAt) - toMin(b.course.servedAt))[0];
}

// How long `b` could still wait before its course would be later than `late` minutes: it and all that follows it in
// its food have to fit in what's left. A part needed for another part's step has until then, and only its own steps
// to fit in.
function spare(P, b, course, late, now) {
  const chain = P.blocks.filter((x) => x.unit === b.unit), need = b.unit.need;
  const after = b.unit.finish || need ? [] : P.blocks.filter((x) => x.unit.item === b.unit.item && x.unit.finish);
  const takes = [...chain.slice(chain.indexOf(b)), ...after].reduce((sum, x) => sum + (x.own ?? x.dur), 0);
  return Math.max(0, (need ? b.unit.projectedNeeded : toMin(course.servedAt)) + late - now - takes);
}

// How late a part needed for another part's step is for it, and how late it would be had `b` not started.
const lateFor = (unit) => Math.max(0, unit.projectedReady - unit.projectedNeeded);
const lateWithout = (plan, b, now) => lateFor(timing({ ...plan, progress: { ...plan.progress, [b.step.id]: { state: 'notStarted', saidAt: now } } }, now).units.find((u) => u.id === b.unit.id));

// A step said not to have started, past its time, in a part needed for another part's step: { need, mins } while
// the part would be `mins` late for that step, and null once it wouldn't be. They are the minutes atStake() gave
// for the step before anyone answered.
export function lateForNeed(P, id) {
  const b = P.blocks.find((x) => x.step.id === id && x.late), mins = b?.unit.need ? lateFor(b.unit) : 0;
  return mins > 0 ? { need: b.unit.need, mins } : null;
}

// The unconfirmed step the meal most depends on, or null: { step, course, mins } when its course would be `mins` late if
// it hasn't started, or { step, course, spare, late } when there are `spare` minutes before it would be. late: how late
// the course already is. Of each part, its latest step in an oven (to roast, grill or microwave) or on the hob always counts, until someone answers:
// an earlier one would always look worst, and is settled with the later one. Any other step counts only while it's taken
// as under way and would make a course later than it is. A step of a part needed for another part's step has `need`
// (the unit's) and no course: its minutes count to when that step needs it.
export function atStake(plan, P) {
  if (P.now == null || plan.rehearsalTime != null) return null;
  const open = P.blocks.filter((b) => b.unconfirmed && !b.unfinished && b.dur), latest = new Map();
  for (const b of open) if (inOven(b.step) || b.step.kind === 'hob') latest.set(b.unit, b);
  if (!open.length) return null;
  const as = lateness(plan, P.now), found = [];
  for (const b of open) {
    const hot = latest.get(b.unit) === b;
    if (!hot && (latest.has(b.unit) || b.state !== 'started')) continue;
    const need = b.unit.need;
    if (need) {
      const late = lateFor(b.unit), mins = lateWithout(plan, b, P.now);
      if (mins > late || (hot && late)) found.push({ step: b, need, mins });
      else if (hot) found.push({ step: b, need, late: 0, spare: spare(P, b, null, 0, P.now) });
      continue;
    }
    const x = worst(plan, b.step.id, P.now, as), course = plan.courses.find((c) => c.id === b.unit.item.courseId);
    if (x) found.push({ step: b, ...x });
    else if (hot && toMin(course?.servedAt) != null) found.push({ step: b, course, late: as[course.id] || 0, spare: spare(P, b, course, as[course.id] || 0, P.now) });
  }
  return found.sort((a, b) => (b.mins ?? -b.spare) - (a.mins ?? -a.spare))[0] || null;
}
