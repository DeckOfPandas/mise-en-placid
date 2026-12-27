// Taking back a tick or one of Placido's fixes: everything either can change, as it was.
import { inOven } from './planner.js';

const holders = (plan) => plan.items.flatMap((i) => [...i.parts.map((p) => [p.id, p]), ...(i.finish ? [[i.id + '~fin', i.finish]] : [])]);
// The steps Placido places, and so keeps a lastPlacement for: in an oven, or on the hob.
const placedSteps = (plan) => holders(plan).flatMap(([, h]) => h.steps).filter((s) => inOven(s) || s.kind === 'hob');
const ticks = (plan) => ({ progress: plan.progress || {}, rehearsalProgress: plan.rehearsalProgress || {} });

export const snapshot = (plan) => structuredClone({
  servedAt: Object.fromEntries(plan.courses.map((c) => [c.id, c.servedAt])),
  doneBy: Object.fromEntries(plan.jobs.map((j) => [j.id, j.doneBy])),
  readyEarlyMins: Object.fromEntries(holders(plan).map(([id, h]) => [id, h.readyEarlyMins])),
  placements: Object.fromEntries(placedSteps(plan).map((s) => [s.id, s.lastPlacement ?? null])),
  ...ticks(plan),
});

// but: a Set of steps that stay in the oven, shelf and tin, or on the zone and in the pan, they have now. A step that
// `was` says nothing of stays too.
export function restore(plan, was, but = new Set()) {
  const { servedAt, doneBy = {}, readyEarlyMins, placements, progress, rehearsalProgress } = structuredClone(was);
  for (const c of plan.courses) if (c.id in servedAt) c.servedAt = servedAt[c.id];
  for (const j of plan.jobs) if (j.id in doneBy) j.doneBy = doneBy[j.id];
  for (const [id, h] of holders(plan)) if (id in readyEarlyMins) h.readyEarlyMins = readyEarlyMins[id];
  for (const s of placedSteps(plan)) {
    if (but.has(s.id) || !(s.id in placements)) continue;
    if (placements[s.id]) s.lastPlacement = placements[s.id];
    else delete s.lastPlacement;
  }
  Object.assign(plan, { progress, rehearsalProgress });
}

// A fix's undo outlasts ticks, so it also keeps the ticks as they were just after the fix: `then`.
// due: when each thing it moved was due before it, for rows that say "Was 13:45".
export const keepForUndo = (plan, was, due) => { plan.undo = { ...was, then: structuredClone(ticks(plan)), due }; };

// Puts a fix back, keeping every tick made or taken away since, and the place of anything that has begun since.
export function restoreFix(plan, was) {
  const begun = new Set(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merged = (field) => {
    const now = plan[field] || {}, then = was.then?.[field] || {}, out = {};
    for (const id of new Set([...Object.keys(was[field]), ...Object.keys(now)])) {
      if (same(now[id], then[id])) { if (was[field][id]) out[id] = was[field][id]; continue; }
      if (!now[id]) continue;
      // It goes back to when the plan had it, as the plan does.
      out[id] = was.due?.[id] == null ? now[id] : { ...now[id], due: was.due[id] };
      if (now[id].state !== 'notStarted' && field === (plan.rehearsalTime == null ? 'progress' : 'rehearsalProgress')) begun.add(id);
    }
    return out;
  };
  restore(plan, { ...was, progress: merged('progress'), rehearsalProgress: merged('rehearsalProgress') }, begun);
}
