// Everything a page needs for one plan, in the order that matters:
// timing → hands → progress → placing → events. Reads the plan; never changes it.
import { timeBlocks, reminderMoments } from './schedule.js';
import { fitHands } from './hands.js';
import { project, nowOf, projectMoments } from './progress.js';
import { solve, pickOf, inOven, usesKit, kitIsLeft, BUDGET } from './planner.js';
import { placementIssues, heldTooLong, ovenEvents, hobClashes, kitEvents, TURN } from './events.js';

export const kitchenOf = (doc, plan) => doc.kitchens.find((k) => k.id === plan.kitchenId) || doc.kitchens[0];

// The kit a plan can use: all of it, but for what came with other plans, and what a loaded plan didn't have.
export const kitOf = (doc, plan) => doc.kit.filter((x) => (!x.onlyFor || x.onlyFor.includes(plan.id)) && !plan.withoutKit?.includes(x.id));

// When everything happens, and what's late, as things stand at `now`. It needs no kitchen, so it costs very little.
export function timing(plan, now, issue = () => ({})) {
  const { blocks, units } = timeBlocks(plan);
  fitHands(plan, blocks, issue);
  return { blocks, units, ...project(plan, blocks, units, now, issue) };
}

// clock: { today: 'YYYY-MM-DD', minutes }. turn: how long before its food a hot oven is turned up and down, for a
// caller that must plan by other numbers than the app's.
export function compute(doc, plan, clock, { budget = BUDGET, turn = TURN } = {}) {
  const kitchen = kitchenOf(doc, plan), kit = kitOf(doc, plan);
  const byId = (list) => (id) => list.find((x) => x.id === id);
  const oven = byId(kitchen.ovens), hob = byId(kitchen.hobZones), kitById = byId(doc.kit);
  const issues = [];
  const issue = (lvl, msg, ids) => { const i = { lvl, msg, ids }; issues.push(i); return i; };

  const now = nowOf(plan, clock);
  const { blocks, units, late, jobs, itemReady } = timing(plan, now, issue);
  const solution = solve(kitchen, kit, blocks, budget);
  const place = solution.place;

  // Placido's choices to keep as lastPlacement: for steps that leave something to him, and for any that has
  // begun, whose shelf must not change now.
  const picks = {};
  for (const b of blocks) {
    const p = place.get(b.step.id);
    if (inOven(b.step) && p && (b.step.ovenId === 'auto' || (usesKit(b.step) && kitIsLeft(b.step)) || b.state !== 'notStarted')) picks[b.step.id] = pickOf(p);
  }

  const P = { doc, plan, kitchen, kit, oven, hob, kitById, blocks, units, now, late, jobs, itemReady, solution, place, picks, issues, turn };
  placementIssues(P, issue);
  P.reminders = blocks.flatMap(reminderMoments);
  heldTooLong(units, issue);
  P.extras = [...ovenEvents(P, issue)];
  hobClashes(P, issue);
  P.extras.push(...kitEvents(P, issue));
  projectMoments(plan, P);
  return P;
}

export const samePlace = (a, b) => (a && b ? pickOf(a) === pickOf(b) : !a && !b);

// "Keep it here": pin the oven and kit Placido chose for a step. The shelf follows from lastPlacement. A step in the
// same dish as the step before keeps saying so: its dish is already settled.
export function pin(plan, P, stepId) {
  const b = P.blocks.find((x) => x.step.id === stepId), p = P.place.get(stepId);
  if (!b || !p) return;
  b.step.ovenId = p.oven.id;
  if (p.kit && b.step.kitId === 'auto') b.step.kitId = p.kit.id;
}

export function applyPicks(plan, picks) {
  for (const item of plan.items) {
    for (const step of [...item.parts.flatMap((p) => p.steps), ...(item.finish?.steps || [])]) {
      if (picks[step.id]) step.lastPlacement = picks[step.id];
    }
  }
}
