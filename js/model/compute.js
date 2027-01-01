// Everything a page needs for one plan, in the order that matters:
// timing → hands → progress → placing (ovens, then the hob) → events. Reads the plan; never changes it.
import { timeBlocks, reminderMoments } from './schedule.js';
import { fitHands } from './hands.js';
import { project, nowOf, projectMoments, ticksOf } from './progress.js';
import { solve, pickOf, inOven, usesKit, kitIsLeft, hasBegun, BUDGET } from './planner.js';
import { placeHob, hobPickOf, zoneIsLeft } from './hob.js';
import { placementIssues, hobIssues, heldTooLong, ovenEvents, hobClashes, kitEvents, TURN } from './events.js';

export const kitchenOf = (doc, plan) => doc.kitchens.find((k) => k.id === plan.kitchenId) || doc.kitchens[0];

// The kit a plan can use: all of it, but for what came with other plans, and what a loaded plan didn't have.
export const kitOf = (doc, plan) => doc.kit.filter((x) => (!x.onlyFor || x.onlyFor.includes(plan.id)) && !plan.withoutKit?.includes(x.id));

// When everything happens, and what's late, as things stand at `now`. It needs no kitchen, so it costs very little.
const issueOf = (lvl, msg, ids) => ({ lvl, msg, ids });

// What fitting says about the by-hand steps waits until project() has put back the parts whose steps didn't go
// where they were fitted: with any put back, it is said over again for where they ended up. It comes first all the
// same, so a plan with nothing put back reads as if each had spoken in turn. What project() says is made at once and
// listed after it: project() keeps hold of an issue it raises (a block's `tooLong`), so it must be the one listed.
export function timing(plan, now, issue = () => ({})) {
  const { blocks, units } = timeBlocks(plan);
  const fitted = [], projected = [];
  const again = fitHands(plan, blocks, (...said) => { fitted.push(said); }, ticksOf(plan));
  const { late, jobs, itemReady, back } = project(plan, blocks, units, now, (...said) => { const i = issueOf(...said); projected.push(i); return i; });
  for (const said of back.size ? again(back) : fitted) issue(...said);
  for (const i of projected) issue(i.lvl, i.msg, i.ids, i);
  return { blocks, units, late, jobs, itemReady, back };
}

// clock: { today: 'YYYY-MM-DD', minutes }. turn: any of TURN's numbers (turning an oven up and down, setting its
// shelves, a short move), for a caller that must plan by other numbers than the app's.
export function compute(doc, plan, clock, { budget = BUDGET, turn = TURN } = {}) {
  const kitchen = kitchenOf(doc, plan), kit = kitOf(doc, plan);
  const byId = (list) => (id) => list.find((x) => x.id === id);
  const oven = byId(kitchen.ovens), hob = byId(kitchen.hobZones), kitById = byId(doc.kit);
  const issues = [];
  // i: the issue itself, where timing() made it before its turn to be listed.
  const issue = (lvl, msg, ids, i = issueOf(lvl, msg, ids)) => { issues.push(i); return i; };

  const now = nowOf(plan, clock);
  const { blocks, units, late, jobs, itemReady, back } = timing(plan, now, issue);
  // Placing reads an oven step whose finish time is sooner than the plan's as ending when the plan had it: it's given
  // the blocks it was given before the time was set, so no other step changes oven, shelf, zone or kit for it.
  const sooner = blocks.filter((b) => b.placeEnd != null), ends = sooner.map((b) => b.end);
  sooner.forEach((b) => { b.end = b.placeEnd; });
  const solution = solve(kitchen, kit, blocks, budget, turn.move);
  const place = solution.place;
  const hobs = placeHob(kitchen, kit, blocks, { place, piece: kitById });
  sooner.forEach((b, i) => { b.end = ends[i]; });

  // Placido's choices to keep as lastPlacement: for steps that leave something to him, and for any that has
  // begun, whose shelf, zone and pan must not change now.
  const picks = {};
  for (const b of blocks) {
    const s = b.step, p = place.get(s.id), h = hobs.on.get(s.id);
    if (inOven(s) && p && (s.ovenId === 'auto' || (usesKit(s) && kitIsLeft(s)) || hasBegun(b))) picks[s.id] = pickOf(p);
    if (h && (h.zone || h.kit) && (zoneIsLeft(s, kitchen) || s.kitId === 'auto' || hasBegun(b))) picks[s.id] = hobPickOf(h);
  }

  // onHob(step): the zone and the piece of kit a hob step cooks on and in, by hand or by Placido's choice: { zone,
  // kit }, either null where there is none.
  const onHob = (step) => hobs.on.get(step.id) || { zone: null, kit: null };
  const P = { doc, plan, kitchen, kit, oven, hob, kitById, blocks, units, now, late, jobs, itemReady, solution, place, hobs, onHob, picks, issues, turn };
  placementIssues(P, issue);
  hobIssues(P, issue);
  P.reminders = blocks.flatMap(reminderMoments);
  heldTooLong(units, issue);
  P.extras = [...ovenEvents(P, issue)];
  hobClashes(P, issue);
  P.extras.push(...kitEvents(P, issue));
  projectMoments(plan, P, back);
  return P;
}

export const samePlace = (a, b) => (a && b ? pickOf(a) === pickOf(b) : !a && !b);
// The same zone and the same pan: for a hob step, as onHob() gives them.
export const sameOnHob = (a, b) => hobPickOf(a) === hobPickOf(b);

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
