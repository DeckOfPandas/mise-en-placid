// Changes made on the Food page. Each takes the document or plan and changes it in place.
import { uid, dropSeconds } from './time.js';
import { skeletonPlan } from './store.js';
import { can, inOven, modeOf, usesKit } from './planner.js';
import { t } from '../strings.js';
import { moveCourses } from './schedule.js';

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

// A step that becomes one in an oven or on the hob gets what Placido needs to place it. One pinned to an oven that
// can't do what it now asks goes back to his choice.
function rekind(step, kind, kitchen) {
  if (inOven({ kind })) {
    const pinned = kitchen?.ovens?.find((o) => o.id === step.ovenId);
    if (!step.ovenId || (pinned && !can(pinned, modeOf({ kind })))) step.ovenId = 'auto';
  }
  if (usesKit({ kind })) {
    if (!step.kitId) step.kitId = 'auto';
    step.needs ||= 'tinOrTray';
    step.minSize ||= 'small';
  }
  if (kind === 'oven') {
    step.tempC ||= 180;
    step.wantsCrisping ??= false;
  }
  if (kind === 'hob') {
    step.hobZoneId ||= kitchen?.hobZones?.[0]?.id ?? null;
    if (step.kitId === 'auto') step.kitId = null;
  }
}

// Sets one field from a form value; `extra` is the step id for a reminder, or the kitchen for a step's kind.
export function setField(plan, kind, id, field, raw, stepId = null, kitchen = null) {
  const obj = target(plan, kind, id, stepId);
  if (!obj) return;
  // A course is always served at some time: with none, everything for it would be planned for midnight.
  if (field === 'servedAt' && !String(raw).trim()) return;
  let value = raw;
  if (typeof raw === 'string' && BLANK_IS_NULL.has(field) && raw.trim() === '') value = null;
  else if (NUMBERS.has(field)) value = Math.max(0, +raw || 0);
  else if (TIMES.has(field)) value = dropSeconds(raw);
  if (field === 'everyMins' && !value) value = null;
  if (field === 'cooks') value = Math.max(1, value);
  if (field === 'servedAt') { moveCourses(plan, { [id]: value }); return; }
  obj[field] = value;
  if (kind === 'step' && field === 'kind') rekind(obj, value, kitchen);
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
  step?.reminders.push({ id: uid('r'), label: t('reminder.default'), afterMins: 20, everyMins: null });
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

export function addCourse(plan) {
  plan.courses.push({ id: uid('k'), name: t('course.new'), servedAt: plan.courses.at(-1)?.servedAt || '13:00' });
}

export function addJob(plan) {
  plan.jobs.push({ id: uid('j'), name: t('job.new'), doneBy: null, mins: 5, note: '' });
}

// kind: step, reminder (with stepId), part, item, course, job.
export function remove(plan, kind, id, stepId = null) {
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
      if (step.kitId && step.kitId !== 'auto') {
        const piece = doc.kit.find((k) => k.id === step.kitId);
        if (piece) { step.needs = piece.kind; step.minSize = piece.size; }
        step.kitId = 'auto';
      }
    }
  }
}
