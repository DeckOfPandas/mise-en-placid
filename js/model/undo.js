// Taking back a tick or one of Placido's fixes: everything either can change, as it was.

const holders = (plan) => plan.items.flatMap((i) => [...i.parts.map((p) => [p.id, p]), ...(i.finish ? [[i.id + '~fin', i.finish]] : [])]);
const ovenSteps = (plan) => holders(plan).flatMap(([, h]) => h.steps).filter((s) => s.kind === 'oven');

export const snapshot = (plan) => structuredClone({
  servedAt: Object.fromEntries(plan.courses.map((c) => [c.id, c.servedAt])),
  readyEarlyMins: Object.fromEntries(holders(plan).map(([id, h]) => [id, h.readyEarlyMins])),
  placements: Object.fromEntries(ovenSteps(plan).map((s) => [s.id, s.lastPlacement ?? null])),
  progress: plan.progress || {}, rehearsalProgress: plan.rehearsalProgress || {},
});

export function restore(plan, was) {
  const { servedAt, readyEarlyMins, placements, progress, rehearsalProgress } = structuredClone(was);
  for (const c of plan.courses) if (c.id in servedAt) c.servedAt = servedAt[c.id];
  for (const [id, h] of holders(plan)) if (id in readyEarlyMins) h.readyEarlyMins = readyEarlyMins[id];
  for (const s of ovenSteps(plan)) {
    if (placements[s.id]) s.lastPlacement = placements[s.id];
    else delete s.lastPlacement;
  }
  Object.assign(plan, { progress, rehearsalProgress });
}
