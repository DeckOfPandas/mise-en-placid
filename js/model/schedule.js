// Working backwards from serving times: each step becomes a block {start, end}.
import { toMin, hm, num } from './time.js';
import { t } from '../strings.js';

const hasFinish = (item) => !!(item.finish && item.finish.steps.length);

// A unit is a chain of steps that comes together at once: a part, or an item's finish. Its id is the only thing
// that tells it from another: a food's finishing steps go by the food's name, and so may a part, or another food.
export function unitsOf(plan) {
  const units = [];
  for (const item of plan.items) {
    const multi = item.parts.length > 1 || hasFinish(item);
    for (const part of item.parts) {
      const named = multi && part.name;
      units.push({
        id: part.id, item, part, finish: false,
        title: named ? part.name : item.name,
        full: named && part.name !== item.name ? t('unit.partOf', { part: part.name, item: item.name }) : item.name,
        holdMins: num(part.holdMins), readyEarlyMins: num(part.readyEarlyMins), heightCm: num(part.heightCm),
        steps: part.steps,
      });
    }
    if (hasFinish(item)) {
      const title = t('unit.finish', { item: item.name });
      units.push({
        id: item.id + '~fin', item, part: null, finish: true, title, full: title,
        holdMins: num(item.finish.holdMins), readyEarlyMins: num(item.finish.readyEarlyMins), heightCm: 0,
        steps: item.finish.steps,
      });
    }
  }
  return units;
}

export const courseOf = (plan, id) => plan.courses.find((c) => c.id === id) || plan.courses[0];

// What a part says it's needed for, where that can be found: a step of another part of its food, and one of that
// step's reminders if it names one.
function namedBy(item, part) {
  const want = part.neededFor;
  if (!want || typeof want !== 'object' || typeof want.stepId !== 'string') return null;
  for (const other of item.parts) {
    const step = other === part ? null : other.steps.find((s) => s.id === want.stepId);
    if (!step) continue;
    const reminder = want.reminderId == null ? null : (step.reminders || []).find((r) => r.id === want.reminderId);
    return want.reminderId != null && !reminder ? null : { part: other, step, reminder };
  }
  return null;
}

// Whether following "needed for" from part to part, starting at `from`, comes to `part`.
export function leadsTo(item, from, part) {
  const seen = new Set();
  for (let at = from; at && !seen.has(at); at = namedBy(item, at)?.part) {
    if (at === part) return true;
    seen.add(at);
  }
  return false;
}

// What a part is needed for when that isn't serving: { part, step, reminder }, with reminder null for the step's
// start. Null for serving, and for a neededFor that doesn't count: one that names nothing to be found, or that
// leads from part to part back to this one.
export function neededFor(item, part) {
  const named = namedBy(item, part);
  return named && !leadsTo(item, named.part, part) ? named : null;
}

// The moment a part needed for this step, or for its reminder, is needed: the step's start, or the reminder's first
// time. A reminder that never comes, because the step ends first, means the start.
export function neededAt(block, reminder) {
  const at = block.start + num(reminder?.afterMins);
  return reminder && at < block.end ? at : block.start;
}

// "Ham: roast", or "Ham: roast, at Glaze": what a part is needed for, as its list names it. lower: without the
// part's capitals, for the middle of a sentence.
export function needName({ part, step, reminder }, item, lower = false) {
  const name = part.name || item.name;
  return t(reminder ? 'need.reminder' : 'need.step', { part: lower ? name.toLowerCase() : name, step: step.label || t('step.' + step.kind), label: reminder?.label || t('moment.reminderDefault') });
}

// The course a table job is for: the one it says, or the first served at or after it's done by. Null for an
// any-time job, and for one after the last course.
export function courseOfJob(plan, job) {
  const by = toMin(job.doneBy);
  if (by == null) return null;
  const after = plan.courses.filter((c) => toMin(c.servedAt) >= by).sort((a, b) => toMin(a.servedAt) - toMin(b.servedAt));
  return plan.courses.find((c) => c.id === job.courseId) || after[0] || null;
}

// Moves courses to new times, { courseId: "HH:MM" }, and each one's table jobs by as much. A job that's ticked
// or held as it is (see holdAssumed) stays; a rehearsal's ticks don't count, because the day itself still moves.
export function moveCourses(plan, servedAt) {
  const jobs = plan.jobs.map((job) => [job, courseOfJob(plan, job)]), was = new Map(plan.courses.map((c) => [c, toMin(c.servedAt)]));
  for (const c of plan.courses) if (servedAt[c.id]) c.servedAt = servedAt[c.id];
  for (const [job, c] of jobs) {
    const by = c && was.get(c) != null && toMin(c.servedAt) != null ? toMin(c.servedAt) - was.get(c) : 0;
    if (by && !['started', 'done'].includes(plan.progress?.[job.id]?.state)) job.doneBy = hm(Math.max(0, toMin(job.doneBy) + by));
  }
}

// shift: { unitId: extra mins ready early }, for trying out a fix. A part needed for another part's step is timed
// after that part, back from its moment (unit.need: { part, step, reminder, unit, block, unfitted }); blocks and
// units keep the menu's order all the same. That step's block lists the units needed for it (`needing`), for
// fitHands() to move with it; `unfitted` stays the moment as timed here, so `unfitted - unit.needed` is how far
// the part has followed.
export function timeBlocks(plan, shift = {}) {
  const units = unitsOf(plan), blocks = [];
  const chain = (unit, ready) => {
    let end = ready;
    const out = [];
    for (let i = unit.steps.length - 1; i >= 0; i--) {
      const step = unit.steps[i], d = Math.max(0, num(step.mins));
      out.unshift({ unit, step, start: end - d, end, key: unit.id + '/' + step.id });
      end -= d;
    }
    return [out, end];
  };
  for (const item of plan.items) {
    const served = toMin(courseOf(plan, item.courseId)?.servedAt) ?? 0;
    let needed = served;
    const fin = units.find((u) => u.id === item.id + '~fin');
    if (fin) {
      const ready = served - fin.readyEarlyMins - (shift[fin.id] || 0);
      const [bs, start] = chain(fin, ready);
      blocks.push(...bs);
      needed = start;
      Object.assign(fin, { served, needed: served, ready, start });
    }
    const mine = units.filter((u) => u.item === item && !u.finish), timed = new Map();
    const time = (unit) => {
      if (timed.has(unit)) return timed.get(unit);
      const need = neededFor(item, unit.part), block = need && time(mine.find((u) => u.part === need.part)).find((b) => b.step === need.step);
      if (block) { unit.needed = neededAt(block, need.reminder); unit.need = { ...need, unit: block.unit, block, unfitted: unit.needed }; (block.needing ||= []).push(unit); }
      else unit.needed = needed;
      const ready = unit.needed - unit.readyEarlyMins - (shift[unit.id] || 0);
      const [bs, start] = chain(unit, ready);
      Object.assign(unit, { served, ready, start });
      timed.set(unit, bs);
      return bs;
    };
    for (const unit of mine) blocks.push(...time(unit));
  }
  // n: its place in the menu, to order two that start together.
  blocks.forEach((b, n) => { b.n = n; });
  return { blocks, units };
}

// Each reminder is a 5-min moment at start + afterMins, repeating every everyMins until the step ends. Its id
// counts the repeats rather than naming the time, so a tick on it survives the step moving.
export function reminderMoments(block) {
  const out = [];
  for (const reminder of block.step.reminders || []) {
    let n = 0;
    const every = num(reminder.everyMins);
    for (let at = block.start + num(reminder.afterMins); at < block.end; at += every) {
      out.push({ reminder, block, at, end: at + 5, key: `${block.key}#${reminder.id}@${at}`, id: `check:${block.step.id}:${reminder.id}:${n++}` });
      if (!every) break;
    }
  }
  return out;
}
