// Changes made on the Food page. Each takes the document or plan and changes it in place.
import { uid, dropSeconds } from './time.js';
import { skeletonPlan } from './store.js';
import { can, dishBefore, inOven, isPan, modeOf, usesKit, PREVIOUS } from './planner.js';
import { t } from '../strings.js';
import { moveCourses, neededFor } from './schedule.js';

const NUMBERS = new Set(['holdMins', 'readyEarlyMins', 'heightCm', 'mins', 'tempC', 'afterMins', 'everyMins', 'cooks']);
// Blank means "none" for these, not 0.
const BLANK_IS_NULL = new Set(['heightCm', 'everyMins', 'earliestFrom', 'doneBy', 'kitId', 'hobZoneId']);

const TIMES = new Set(['servedAt', 'earliestFrom', 'doneBy']);

const allSteps = (item) => [...item.parts.flatMap((p) => p.steps), ...(item.finish?.steps || [])];

export function findStep(plan, stepId) {
  for (const item of plan.items) {
    for (const list of [...item.parts.map((p) => p.steps), item.finish?.steps || []]) {
      const step = list.find((s) => s.id === stepId);
      if (step) return { item, list, step, index: list.indexOf(step) };
    }
  }
  return {};
}

export function findPart(plan, partId) {
  for (const item of plan.items) {
    const part = item.parts.find((p) => p.id === partId);
    if (part) return { item, part };
  }
  return {};
}

// The unit a step is in: its part's id, or its food's id + '~fin' for a finishing step. And the food a unit is in.
export function unitIdOf(plan, stepId) {
  const { item, list } = findStep(plan, stepId);
  return !item ? null : item.parts.find((p) => p.steps === list)?.id ?? item.id + '~fin';
}
export const itemOfUnit = (plan, unitId) => plan.items.find((i) => i.id + '~fin' === unitId) || findPart(plan, unitId).item || null;
// A food's units, in the order of its tabs: each part, then its finishing steps.
export const unitIdsOf = (item) => [...item.parts.map((p) => p.id), ...(item.finish ? [item.id + '~fin'] : [])];

export const newStep = (kind = 'handsOn') => ({ id: uid('s'), kind, label: '', mins: 10, earliestFrom: null, reminders: [] });

function target(plan, kind, id, stepId) {
  switch (kind) {
    case 'plan': return plan;
    case 'course': return plan.courses.find((c) => c.id === id);
    case 'item': return plan.items.find((i) => i.id === id);
    case 'finish': return plan.items.find((i) => i.id === id)?.finish;
    case 'part': return findPart(plan, id).part;
    case 'step': return findStep(plan, id).step;
    case 'reminder': return findStep(plan, stepId).step?.reminders.find((r) => r.id === id);
    case 'job': return plan.jobs.find((j) => j.id === id);
  }
  return null;
}

const kitMap = (kit) => new Map(kit.map((x) => [x.id, x]));

// A step that becomes one in an oven or on the hob gets what Placido needs to place it. One pinned to an oven that
// can't do what it now asks goes back to his choice. was: the kind it had. One new to an oven or the grill starts in
// the dish of the step before it, if one has a dish (follows). One new to the hob starts on the zone he chooses.
// Straight after a hob step (before: the step before it in its list) it starts in that step's pan: the same piece,
// his choice at least as big, or nothing. After anything else it keeps a pan, frying pan or casserole it names, and
// otherwise cooks in nothing. A tin's size is no pan's, nor a zone an oven: a step that comes to the hob or leaves it
// drops its size and where it was last put.
function rekind(step, kind, kitchen, was, kit, follows, before = null) {
  if ((kind === 'hob') !== (was === 'hob')) { delete step.minSize; delete step.lastPlacement; }
  if (inOven({ kind })) {
    const pinned = kitchen?.ovens?.find((o) => o.id === step.ovenId);
    if (!step.ovenId || (pinned && !can(pinned, modeOf({ kind })))) step.ovenId = 'auto';
  }
  if (usesKit({ kind })) {
    if (!usesKit({ kind: was })) step.kitId = follows ? PREVIOUS : 'auto';
    step.kitId ||= 'auto';
    step.needs ||= 'tinOrTray';
    step.minSize ||= 'small';
  }
  if (kind === 'oven') {
    step.tempC ||= 180;
    step.wantsCrisping ??= false;
  }
  if (kind === 'hob') {
    step.hobZoneId = 'auto';
    const pan = before?.kind === 'hob' ? before : step;
    const piece = kit.find((x) => x.id === pan.kitId);
    step.kitId = pan === before && pan.kitId === 'auto' ? 'auto' : piece && (isPan(piece.kind) || piece.kind === 'casserole') ? piece.id : null;
    if (step.kitId === 'auto') step.minSize = before.minSize || 'small';
  }
}

// A hob step set to a zone its kitchen doesn't have is Placido's to place: the zone was removed, or the plan moved
// to another kitchen. The planner already takes it so.
export function settleZones(plan, kitchen) {
  const zones = new Set((kitchen?.hobZones || []).map((z) => z.id));
  for (const item of plan.items) for (const s of allSteps(item)) if (s.kind === 'hob' && !zones.has(s.hobZoneId)) s.hobZoneId = 'auto';
}

// A "same dish" step with no dish before it, once a step has moved, gone or changed, is left to Placido again.
export function settleDishes(plan, kit) {
  const byId = kitMap(kit);
  for (const item of plan.items) for (const steps of [...item.parts.map((p) => p.steps), item.finish?.steps || []]) {
    steps.forEach((s, i) => { if (usesKit(s) && s.kitId === PREVIOUS && !dishBefore(steps, i, byId)) s.kitId = 'auto'; });
  }
}

// A part's "needed for" that doesn't count is taken away: the step, reminder or part it names has gone, or it leads
// back to the part. The planner already takes such a part as needed for serving.
export function settleNeeds(plan) {
  for (const item of plan.items) {
    const stale = item.parts.filter((p) => 'neededFor' in p && !neededFor(item, p));
    for (const p of stale) delete p.neededFor;
  }
}

// What a part's "Needed for" list gives for a step, or one of its reminders, and what that says: null for serving.
export const needValue = (stepId, reminderId = null) => JSON.stringify(reminderId == null ? [stepId] : [stepId, reminderId]);
function needOf(raw) {
  let x = raw;
  if (typeof raw === 'string') { try { x = JSON.parse(raw); } catch { return null; } }
  const [stepId, reminderId] = Array.isArray(x) ? x : [x?.stepId, x?.reminderId];
  return typeof stepId !== 'string' ? null : typeof reminderId === 'string' ? { stepId, reminderId } : { stepId };
}

// Sets one field from a form value. stepId: for a reminder. kitchen, kit: the plan's, for a step's kind.
export function setField(plan, kind, id, field, raw, stepId = null, kitchen = null, kit = []) {
  const obj = target(plan, kind, id, stepId);
  if (!obj) return;
  // A job for "whichever course is next" names none: its course is worked out from its time.
  if (kind === 'job' && field === 'courseId' && !String(raw ?? '').trim()) { delete obj.courseId; return; }
  if (kind === 'part' && field === 'neededFor') {
    const need = needOf(raw);
    if (need) obj.neededFor = need; else delete obj.neededFor;
    return;
  }
  // A course is always served at some time: with none, everything for it would be planned for midnight.
  if (field === 'servedAt' && !String(raw).trim()) return;
  let value = raw;
  if (typeof raw === 'string' && BLANK_IS_NULL.has(field) && raw.trim() === '') value = null;
  else if (NUMBERS.has(field)) value = Math.max(0, +raw || 0);
  else if (TIMES.has(field)) value = dropSeconds(raw);
  // A name is one line, however it was typed or pasted.
  if (field === 'name' && typeof value === 'string') value = value.replace(/\s*[\r\n]+\s*/g, ' ').trim();
  if (field === 'everyMins' && !value) value = null;
  if (field === 'cooks') value = Math.max(1, value);
  if (field === 'servedAt') { moveCourses(plan, { [id]: value }); return; }
  const was = obj[field];
  obj[field] = value;
  // "Placido decides" on a hob step: with no zone named, and with a pan at least as big as it says.
  if (kind === 'step' && obj.kind === 'hob' && field === 'hobZoneId') obj.hobZoneId ||= 'auto';
  if (kind === 'step' && obj.kind === 'hob' && field === 'kitId' && value === 'auto') obj.minSize ||= 'small';
  if (kind === 'step' && field === 'kind') {
    const { list, index } = findStep(plan, id);
    rekind(obj, value, kitchen, was, kit, !!dishBefore(list, index, kitMap(kit)), list[index - 1] || null);
  }
}

// ownerId is a part's id, or an item's id + '~fin' for its finishing steps.
export function addStep(plan, ownerId) {
  const step = newStep();
  if (ownerId.endsWith('~fin')) {
    const item = plan.items.find((i) => i.id + '~fin' === ownerId);
    item.finish ||= { holdMins: 10, readyEarlyMins: 0, steps: [] };
    item.finish.steps.push(step);
  } else findPart(plan, ownerId).part?.steps.push(step);
  return step;
}

export function addReminder(plan, stepId) {
  const { step } = findStep(plan, stepId);
  const reminder = { id: uid('r'), label: t('reminder.default'), afterMins: 20, everyMins: null };
  step?.reminders.push(reminder);
  return reminder;
}

export function addPart(plan, itemId) {
  const part = { id: uid('c'), name: '', holdMins: 0, readyEarlyMins: 0, heightCm: null, whereToFind: '', madeAheadAs: '', steps: [newStep()] };
  plan.items.find((i) => i.id === itemId)?.parts.push(part);
  return part;
}

export function addItem(doc, plan) {
  const item = { id: uid('i'), name: t('item.new'), courseId: plan.courses[0]?.id, serveIn: '', recipeUrl: '', notes: '', finish: null, parts: [] };
  plan.items.push(item);
  addPart(plan, item.id).holdMins = 15;
  (doc.ui.openItems ||= {})[item.id] = true;
  return item;
}

// The list a food, part or step is in, and where: a step stays in its part, and finishing steps in theirs.
function placeOf(plan, kind, id) {
  const list = kind === 'item' ? plan.items : kind === 'part' ? findPart(plan, id).item?.parts : findStep(plan, id).list;
  return { list, index: list ? list.findIndex((x) => x.id === id) : -1 };
}
export const canMove = (plan, kind, id, by) => { const { list, index } = placeOf(plan, kind, id); return index >= 0 && index + by >= 0 && index + by < list.length; };

// Moves a food in the menu, a part in its food or a step in its part one place: by -1 or 1. Its id goes with it, so
// its ticks and where Placido last put it do too.
export function move(plan, kind, id, by) {
  if (!canMove(plan, kind, id, by)) return false;
  const { list, index } = placeOf(plan, kind, id);
  list.splice(index + by, 0, ...list.splice(index, 1));
  return true;
}

// The parts needed for a step, or for one of its reminders, or for any step of a part: [{ item, part }].
export const neededBy = (plan, { stepId = null, reminderId = null, partId = null }) => plan.items.flatMap((item) => item.parts.map((part) => ({ item, part, need: neededFor(item, part) }))
  .filter(({ need }) => need && (partId != null ? need.part.id === partId : need.step.id === stepId && (reminderId == null || need.reminder?.id === reminderId))));

// What "Undo changes" puts back: a step with its reminders, or a part's own details (or the finishing steps'), not
// its steps. id: a step's or a part's, or a food's + '~fin'. Where Placido last put a step isn't a change to undo.
// With a step goes what each part needed for it, or for one of its reminders, said (neededBy: [[partId, neededFor]]):
// removing the reminder takes that away, and it comes back with the reminder where it counts again.
const unitOf = (plan, id) => (id.endsWith('~fin') ? plan.items.find((i) => i.id + '~fin' === id)?.finish : findPart(plan, id).part);
const own = (kind, x) => { if (!x) return null; const { steps, lastPlacement, ...rest } = x; return kind === 'step' ? { steps, ...rest } : rest; };
export function kept(plan, kind, id) {
  if (kind !== 'step') return JSON.stringify(own(kind, unitOf(plan, id)));
  const { step } = findStep(plan, id), needs = step ? neededBy(plan, { stepId: id }).map(({ part }) => [part.id, part.neededFor]) : [];
  return JSON.stringify(step ? { ...own(kind, step), ...(needs.length && { neededBy: needs }) } : null);
}
export function putBack(plan, kind, id, was) {
  const x = kind === 'step' ? findStep(plan, id).step : unitOf(plan, id);
  if (!x || !was) return;
  const { neededBy: needs = [], ...fields } = JSON.parse(was);
  for (const k of Object.keys(own(kind, x))) delete x[k];
  Object.assign(x, fields);
  if (kind !== 'step') return;
  for (const [partId, need] of needs) {
    const { item, part } = findPart(plan, partId);
    if (!part) continue;
    const now = part.neededFor;
    part.neededFor = need;
    if (neededFor(item, part)) continue;
    if (now === undefined) delete part.neededFor; else part.neededFor = now;
  }
}

export function addCourse(plan) {
  const course = { id: uid('k'), name: t('course.new'), servedAt: plan.courses.at(-1)?.servedAt || '13:00' };
  plan.courses.push(course);
  return course;
}

export function addJob(plan) {
  const job = { id: uid('j'), name: t('job.new'), doneBy: null, mins: 5, note: '' };
  plan.jobs.push(job);
  return job;
}

// kind: step, reminder (with stepId), part, finish (every finishing step of the food with this id), item, course, job.
export function remove(plan, kind, id, stepId = null) {
  if (kind === 'finish') {
    const item = plan.items.find((i) => i.id === id);
    if (item) item.finish = null;
  }
  if (kind === 'step') {
    const { item, list, index } = findStep(plan, id);
    if (!list) return;
    list.splice(index, 1);
    if (item.finish && !item.finish.steps.length) item.finish = null;
  }
  if (kind === 'reminder') {
    const { step } = findStep(plan, stepId);
    if (step) step.reminders = step.reminders.filter((r) => r.id !== id);
  }
  if (kind === 'part') {
    const { item } = findPart(plan, id);
    if (item && item.parts.length > 1) item.parts = item.parts.filter((p) => p.id !== id);
  }
  if (kind === 'item') plan.items = plan.items.filter((i) => i.id !== id);
  if (kind === 'course' && plan.courses.length > 1) {
    plan.courses = plan.courses.filter((c) => c.id !== id);
    for (const item of plan.items) if (item.courseId === id) item.courseId = plan.courses[0].id;
    for (const job of plan.jobs) if (job.courseId === id) delete job.courseId;
  }
  if (kind === 'job') plan.jobs = plan.jobs.filter((j) => j.id !== id);
}

export function newPlan(doc, plan) {
  const kitchen = doc.kitchens.find((k) => k.id === plan?.kitchenId) || doc.kitchens[0];
  const fresh = skeletonPlan(kitchen);
  doc.plans.push(fresh);
  doc.currentPlanId = fresh.id;
  doc.ui.openItems = { [fresh.items[0].id]: true };
  return fresh;
}

export function copyPlan(doc, plan) {
  const copy = structuredClone(plan);
  delete copy.undo;
  delete copy.undoAll;
  Object.assign(copy, { id: uid('p'), name: t('plan.copyName', { name: plan.name }), progress: {}, rehearsalProgress: {}, rehearsalTime: null });
  doc.plans.push(copy);
  for (const x of doc.kit) if (x.onlyFor?.includes(plan.id)) x.onlyFor.push(copy.id);
  doc.currentPlanId = copy.id;
  return copy;
}

// Kit that came with a plan, and that no other plan uses: it goes when the plan does.
export const kitOnlyFor = (doc, planId) => doc.kit.filter((x) => x.onlyFor?.includes(planId) && x.onlyFor.every((id) => id === planId));

export function deletePlan(doc, planId) {
  if (doc.plans.length < 2) return;
  const going = kitOnlyFor(doc, planId);
  doc.plans = doc.plans.filter((p) => p.id !== planId);
  doc.kit = doc.kit.filter((x) => !going.includes(x));
  for (const x of doc.kit) if (x.onlyFor) x.onlyFor = x.onlyFor.filter((id) => id !== planId);
  if (!doc.plans.some((p) => p.id === doc.currentPlanId)) doc.currentPlanId = doc.plans[0].id;
}

// Unpins every step that's in an oven; a pinned piece of kit becomes the kind and size the step needs.
export function letPlacidoChoose(doc, plan) {
  for (const item of plan.items) {
    for (const step of allSteps(item)) {
      if (!inOven(step)) continue;
      step.ovenId = 'auto';
      if (!usesKit(step)) continue;
      if (step.kitId && step.kitId !== 'auto' && step.kitId !== PREVIOUS) {
        const piece = doc.kit.find((k) => k.id === step.kitId);
        if (piece) { step.needs = piece.kind; step.minSize = piece.size; }
        step.kitId = 'auto';
      }
    }
  }
}
