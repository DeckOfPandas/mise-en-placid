// What the meal stands to lose if a job nobody has confirmed hasn't in fact been started.
import { timing } from './compute.js';
import { toMin } from './time.js';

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

// The unconfirmed step that would make the meal latest: { step, course, mins }, or null. It must have mattered
// while it was taken as under way, and it keeps mattering after. Of each part, only the latest step in the oven
// or on the hob counts once it's over: its first step would always look worst, and is settled with the later one.
export function atStake(plan, P) {
  if (P.now == null || plan.rehearsalTime != null) return null;
  const open = P.blocks.filter((b) => b.unconfirmed && !b.unfinished), latest = new Map();
  for (const b of open) if (b.step.kind === 'oven' || b.step.kind === 'hob') latest.set(b.unit, b);
  const asIs = new Map();
  const as = (now) => asIs.get(now) || asIs.set(now, lateness(plan, now)).get(now);
  const found = [];
  for (const b of open) {
    if (latest.get(b.unit) !== b && (latest.has(b.unit) || b.state !== 'started')) continue;
    const underWay = Math.min(P.now, b.end - 1);
    if (underWay <= b.due || !worst(plan, b.step.id, underWay, as(underWay))) continue;
    const x = worst(plan, b.step.id, P.now, as(P.now));
    if (x) found.push({ step: b, ...x });
  }
  return found.sort((a, b) => b.mins - a.mins)[0] || null;
}
